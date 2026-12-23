import type {
  CurrencyCode,
  GeoPoint,
  POI,
  TransitLineDetail,
  TransitOption,
  TurnStep,
} from '../types';
import { gcj02ToWgs84, isInsideChinaMainland, wgs84ToGcj02 } from './geoRegionService';
import type { LlmProviderId } from '../stores/useSettingsStore';

interface StoredKeys {
  amapApiKey: string;
  hereApiKey: string;
  googleMapsApiKey: string;
}

export function readNavigationApiKeys(): StoredKeys {
  try {
    const raw = localStorage.getItem('wayfarer_settings_v1');
    if (!raw) return { amapApiKey: '', hereApiKey: '', googleMapsApiKey: '' };
    const parsed = JSON.parse(raw) as Partial<StoredKeys>;
    return {
      amapApiKey: parsed.amapApiKey?.trim() || '',
      hereApiKey: parsed.hereApiKey?.trim() || '',
      googleMapsApiKey: parsed.googleMapsApiKey?.trim() || '',
    };
  } catch {
    return { amapApiKey: '', hereApiKey: '', googleMapsApiKey: '' };
  }
}

function parseAmapPolyline(polylineStr: string): [number, number][] {
  if (!polylineStr) return [];
  const pts: [number, number][] = [];
  for (const seg of polylineStr.split(';')) {
    const [lngS, latS] = seg.split(',');
    const lng = Number(lngS);
    const lat = Number(latS);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      const wgs = gcj02ToWgs84({ lat, lng });
      pts.push([wgs.lat, wgs.lng]);
    }
  }
  return pts;
}

/**
 * 1) 高德 Web 服务 API（中国大陆真实公交/地铁/驾车/步行/骑行）
 */
export async function fetchAmapRealTransitOptions(
  origin: POI,
  dest: POI,
  amapKey: string
): Promise<Omit<TransitOption, 'warnings'>[] | null> {
  if (!amapKey) return null;
  if (!isInsideChinaMainland(origin.coords.lat, origin.coords.lng) || !isInsideChinaMainland(dest.coords.lat, dest.coords.lng)) {
    return null;
  }

  const oGcj = wgs84ToGcj02(origin.coords);
  const dGcj = wgs84ToGcj02(dest.coords);
  const oParam = `${oGcj.lng.toFixed(6)},${oGcj.lat.toFixed(6)}`;
  const dParam = `${dGcj.lng.toFixed(6)},${dGcj.lat.toFixed(6)}`;
  const city = encodeURIComponent(origin.city || dest.city || '上海');
  const cityd = encodeURIComponent(dest.city || origin.city || '上海');
  const nowStr = new Date().toTimeString().slice(0, 5);
  const amapNavBase = `https://uri.amap.com/navigation?from=${origin.coords.lng},${origin.coords.lat},${encodeURIComponent(origin.name.zh)}&to=${dest.coords.lng},${dest.coords.lat},${encodeURIComponent(dest.name.zh)}&coordinate=wgs84&callnative=1`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);

  try {
    const [transitRes, driveRes, walkRes, bikeRes] = await Promise.all([
      fetch(
        `https://restapi.amap.com/v3/direction/transit/integrated?key=${encodeURIComponent(amapKey)}&origin=${oParam}&destination=${dParam}&city=${city}&cityd=${cityd}&strategy=0&nightflag=1`,
        { signal: controller.signal }
      ).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(
        `https://restapi.amap.com/v3/direction/driving?key=${encodeURIComponent(amapKey)}&origin=${oParam}&destination=${dParam}&extensions=base&strategy=10`,
        { signal: controller.signal }
      ).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(
        `https://restapi.amap.com/v3/direction/walking?key=${encodeURIComponent(amapKey)}&origin=${oParam}&destination=${dParam}`,
        { signal: controller.signal }
      ).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(
        `https://restapi.amap.com/v4/direction/bicycling?key=${encodeURIComponent(amapKey)}&origin=${oParam}&destination=${dParam}`,
        { signal: controller.signal }
      ).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    clearTimeout(timer);

    const results: Omit<TransitOption, 'warnings'>[] = [];

    // 1. 真实公交/地铁方案
    const transits = transitRes?.status === '1' ? transitRes?.route?.transits : null;
    if (Array.isArray(transits) && transits.length > 0) {
      const top = transits[0];
      const durationMin = Math.max(5, Math.round(Number(top.duration || 1200) / 60));
      const distanceKm = Number((Number(top.distance || 2000) / 1000).toFixed(2));
      const walkM = Math.round(Number(top.walking_distance || 350));
      const costNum = Math.max(2, Math.round(Number(top.cost || 4)));

      const lineNames: string[] = [];
      let boardName = `${origin.name.zh} 附近站`;
      let alightName = `${dest.name.zh} 附近站`;
      let totalStops = 0;
      const steps: string[] = [];
      const poly: [number, number][] = [];
      let isBusOnly = true;

      for (const seg of top.segments || []) {
        if (seg.walking?.distance && Number(seg.walking.distance) > 30) {
          steps.push(`步行约 ${Math.round(Number(seg.walking.distance))} 米`);
          for (const ws of seg.walking.steps || []) {
            poly.push(...parseAmapPolyline(ws.polyline || ''));
          }
        }
        const buslines = seg.bus?.buslines || [];
        if (buslines.length > 0) {
          const bl = buslines[0];
          const bName = String(bl.name || '市内公交/地铁');
          if (bName.includes('地铁') || bName.includes('号线') || bName.includes('轨交')) {
            isBusOnly = false;
          }
          lineNames.push(bName);
          if (lineNames.length === 1 && bl.departure_stop?.name) {
            boardName = String(bl.departure_stop.name);
          }
          if (bl.arrival_stop?.name) {
            alightName = String(bl.arrival_stop.name);
          }
          const viaCount = Number(bl.via_num || 0) + 1;
          totalStops += viaCount;
          steps.push(
            `在 ${bl.departure_stop?.name || '上车站'} 搭乘 ${bName}（共 ${viaCount} 站）至 ${bl.arrival_stop?.name || '下车站'}`
          );
          poly.push(...parseAmapPolyline(bl.polyline || ''));
        }
      }

      const combinedLine = lineNames.join(' → ') || '高德实时公交/地铁';
      const lineDetail: TransitLineDetail = {
        lineNameZh: combinedLine,
        lineNameEn: combinedLine,
        directionZh: `往 ${alightName} 方向`,
        directionEn: `Towards ${alightName}`,
        boardStop: { nameZh: boardName, nameEn: boardName },
        alightStop: { nameZh: alightName, nameEn: alightName },
        intermediateStops: [],
        totalStops: Math.max(1, totalStops),
      };

      results.push({
        id: 'opt-subway-amap',
        mode: isBusOnly ? 'bus' : 'subway',
        modeLabel: `${combinedLine}（高德实时）`,
        durationMin,
        distanceKm,
        walkDistanceMeters: walkM,
        transfers: Math.max(0, lineNames.length - 1),
        estimatedCost: { amount: costNum, currency: 'CNY' },
        frequencyMin: 5,
        nextDepartureText: `高德实时换乘方案 · 步行约 ${walkM} 米`,
        firstDeparture: '05:30',
        lastDeparture: '23:15',
        hasElevatorAccess: !isBusOnly,
        polyline: poly.length >= 2 ? poly : [[origin.coords.lat, origin.coords.lng], [dest.coords.lat, dest.coords.lng]],
        lineDetail,
        credibility: 'live',
        sourceLabel: '高德实时导航 API',
        updatedAt: nowStr,
        officialQueryUrl: `${amapNavBase}&mode=bus`,
        steps: steps.length ? steps : [`搭乘 ${combinedLine} 前往 ${dest.name.zh}`],
      });
    }

    // 2. 真实驾车 / 打车方案（含高德实时打车预估价）
    const drivePath = driveRes?.status === '1' ? driveRes?.route?.paths?.[0] : null;
    if (drivePath) {
      const durationMin = Math.max(3, Math.round(Number(drivePath.duration || 600) / 60));
      const distanceKm = Number((Number(drivePath.distance || 1500) / 1000).toFixed(2));
      const taxiCost = Math.max(
        14,
        Math.round(Number(driveRes?.route?.taxi_cost || 14 + Math.max(0, distanceKm - 3) * 2.7))
      );
      const poly: [number, number][] = [];
      const turnSteps: TurnStep[] = [];
      for (const s of drivePath.steps || []) {
        const pts = parseAmapPolyline(s.polyline || '');
        poly.push(...pts);
        turnSteps.push({
          instruction: String(s.instruction || '沿道路前行'),
          streetName: String(s.road || '前方道路'),
          distanceMeters: Math.round(Number(s.distance || 100)),
          durationSec: Math.round(Number(s.duration || 30)),
          maneuverType: 'continue',
          location: pts[0] ?? [origin.coords.lat, origin.coords.lng],
        });
      }
      results.push({
        id: 'opt-taxi-amap',
        mode: 'taxi_drive',
        modeLabel: '打车 / 自驾（高德实时路况）',
        durationMin,
        distanceKm,
        walkDistanceMeters: 20,
        transfers: 0,
        estimatedCost: { amount: taxiCost, currency: 'CNY' },
        frequencyMin: 2,
        nextDepartureText: `高德实时路况 · 预估打车 ¥${taxiCost}`,
        firstDeparture: '00:00',
        lastDeparture: '23:59',
        hasElevatorAccess: true,
        polyline: poly.length >= 2 ? poly : [[origin.coords.lat, origin.coords.lng], [dest.coords.lat, dest.coords.lng]],
        credibility: 'live',
        sourceLabel: '高德实时导航 API',
        updatedAt: nowStr,
        officialQueryUrl: `${amapNavBase}&mode=car`,
        turnSteps,
        steps: turnSteps.slice(0, 8).map((t) => t.instruction),
      });
    }

    // 3. 真实骑行方案
    const bikePath = bikeRes?.errcode === 0 ? bikeRes?.data?.paths?.[0] : null;
    if (bikePath) {
      const durationMin = Math.max(3, Math.round(Number(bikePath.duration || 600) / 60));
      const distanceKm = Number((Number(bikePath.distance || 1200) / 1000).toFixed(2));
      const poly: [number, number][] = [];
      const steps: string[] = [];
      for (const s of bikePath.steps || []) {
        poly.push(...parseAmapPolyline(s.polyline || ''));
        if (s.instruction) steps.push(String(s.instruction));
      }
      results.push({
        id: 'opt-bike-amap',
        mode: 'bike',
        modeLabel: '骑行 / 共享单车（高德实时）',
        durationMin,
        distanceKm,
        walkDistanceMeters: 30,
        transfers: 0,
        estimatedCost: { amount: Math.max(2, Math.ceil(durationMin / 15) * 2), currency: 'CNY' },
        firstDeparture: '00:00',
        lastDeparture: '23:59',
        hasElevatorAccess: false,
        polyline: poly.length >= 2 ? poly : [[origin.coords.lat, origin.coords.lng], [dest.coords.lat, dest.coords.lng]],
        credibility: 'live',
        sourceLabel: '高德实时导航 API',
        updatedAt: nowStr,
        officialQueryUrl: `${amapNavBase}&mode=ride`,
        steps: steps.slice(0, 8),
      });
    }

    // 4. 真实步行方案
    const walkPath = walkRes?.status === '1' ? walkRes?.route?.paths?.[0] : null;
    if (walkPath) {
      const durationMin = Math.max(2, Math.round(Number(walkPath.duration || 300) / 60));
      const distanceKm = Number((Number(walkPath.distance || 400) / 1000).toFixed(2));
      const poly: [number, number][] = [];
      const steps: string[] = [];
      for (const s of walkPath.steps || []) {
        poly.push(...parseAmapPolyline(s.polyline || ''));
        if (s.instruction) steps.push(String(s.instruction));
      }
      results.push({
        id: 'opt-walk-amap',
        mode: 'walk',
        modeLabel: '全程步行（高德实时）',
        durationMin,
        distanceKm,
        walkDistanceMeters: Math.round(distanceKm * 1000),
        transfers: 0,
        estimatedCost: { amount: 0, currency: 'CNY' },
        firstDeparture: '00:00',
        lastDeparture: '23:59',
        hasElevatorAccess: true,
        polyline: poly.length >= 2 ? poly : [[origin.coords.lat, origin.coords.lng], [dest.coords.lat, dest.coords.lng]],
        credibility: 'live',
        sourceLabel: '高德实时导航 API',
        updatedAt: nowStr,
        officialQueryUrl: `${amapNavBase}&mode=walk`,
        steps: steps.slice(0, 8),
      });
    }

    return results.length > 0 ? results : null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

/**
 * 2) HERE Public Transit v8 + Routing v8 API（全球免代理、浏览器 CORS 直连）
 */
export async function fetchHereRealTransitOptions(
  origin: POI,
  dest: POI,
  hereKey: string,
  currency: CurrencyCode
): Promise<Omit<TransitOption, 'warnings'>[] | null> {
  if (!hereKey) return null;
  const oStr = `${origin.coords.lat},${origin.coords.lng}`;
  const dStr = `${dest.coords.lat},${dest.coords.lng}`;
  const nowStr = new Date().toTimeString().slice(0, 5);
  const gMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${origin.coords.lat},${origin.coords.lng}&destination=${dest.coords.lat},${dest.coords.lng}&travelmode=transit`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);

  try {
    const [transitRes, carRes] = await Promise.all([
      fetch(
        `https://transit.router.hereapi.com/v8/routes?origin=${oStr}&destination=${dStr}&return=travelSummary,intermediate&apiKey=${encodeURIComponent(hereKey)}`,
        { signal: controller.signal }
      ).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch(
        `https://router.hereapi.com/v8/routes?transportMode=car&origin=${oStr}&destination=${dStr}&return=summary&apiKey=${encodeURIComponent(hereKey)}`,
        { signal: controller.signal }
      ).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    clearTimeout(timer);

    const results: Omit<TransitOption, 'warnings'>[] = [];
    const route0 = transitRes?.routes?.[0];
    if (route0 && Array.isArray(route0.sections) && route0.sections.length > 0) {
      let totalSec = 0;
      let totalDistM = 0;
      let walkM = 0;
      const lines: string[] = [];
      const steps: string[] = [];
      let boardName = origin.name.zh;
      let alightName = dest.name.zh;
      let stopsCount = 0;

      for (const sec of route0.sections) {
        const dur = Number(sec.travelSummary?.duration || 0);
        const dist = Number(sec.travelSummary?.length || 0);
        totalSec += dur;
        totalDistM += dist;
        if (sec.type === 'pedestrian') {
          walkM += dist;
          if (dist > 40) steps.push(`步行约 ${Math.round(dist)} 米`);
        } else if (sec.type === 'transit') {
          const lineName = sec.transport?.shortName || sec.transport?.name || '公共交通';
          const depStop = sec.departure?.place?.name || '出发站';
          const arrStop = sec.arrival?.place?.name || '到达站';
          const depTime = sec.departure?.time ? String(sec.departure.time).slice(11, 16) : '';
          if (lines.length === 0) boardName = depStop;
          alightName = arrStop;
          lines.push(lineName);
          const intermediate = Array.isArray(sec.intermediateStops) ? sec.intermediateStops.length : 2;
          stopsCount += intermediate + 1;
          steps.push(
            `${depTime ? `[${depTime}] ` : ''}在 ${depStop} 搭乘 ${lineName} → ${arrStop}（约 ${Math.max(1, Math.round(dur / 60))} 分钟）`
          );
        }
      }

      const label = lines.join(' → ') || 'HERE 实时公交/轨交';
      results.push({
        id: 'opt-subway-here',
        mode: 'subway',
        modeLabel: `${label}（HERE 实时时刻）`,
        durationMin: Math.max(5, Math.round(totalSec / 60)),
        distanceKm: Number((totalDistM / 1000).toFixed(2)),
        walkDistanceMeters: Math.round(walkM),
        transfers: Math.max(0, lines.length - 1),
        estimatedCost: { amount: currency === 'JPY' ? 240 : currency === 'MYR' ? 4 : 5, currency },
        frequencyMin: 6,
        nextDepartureText: `HERE 实时班次 · 共 ${Math.max(1, stopsCount)} 站`,
        firstDeparture: '05:30',
        lastDeparture: '23:30',
        hasElevatorAccess: true,
        polyline: [
          [origin.coords.lat, origin.coords.lng],
          [dest.coords.lat, dest.coords.lng],
        ],
        lineDetail: {
          lineNameZh: label,
          lineNameEn: label,
          directionZh: `往 ${alightName} 方向`,
          directionEn: `Towards ${alightName}`,
          boardStop: { nameZh: boardName, nameEn: boardName },
          alightStop: { nameZh: alightName, nameEn: alightName },
          intermediateStops: [],
          totalStops: Math.max(1, stopsCount),
        },
        credibility: 'live',
        sourceLabel: 'HERE 实时交通 API',
        updatedAt: nowStr,
        officialQueryUrl: gMapsUrl,
        steps,
      });
    }

    const carSec = carRes?.routes?.[0]?.sections?.[0];
    if (carSec?.summary) {
      const durMin = Math.max(3, Math.round(Number(carSec.summary.duration || 600) / 60));
      const distKm = Number((Number(carSec.summary.length || 1500) / 1000).toFixed(2));
      results.push({
        id: 'opt-taxi-here',
        mode: 'taxi_drive',
        modeLabel: '打车 / 自驾（HERE 实时路况）',
        durationMin: durMin,
        distanceKm: distKm,
        walkDistanceMeters: 25,
        transfers: 0,
        estimatedCost: {
          amount:
            currency === 'JPY'
              ? Math.round(500 + Math.max(0, distKm - 1.3) * 340)
              : currency === 'MYR'
              ? Math.round(6 + distKm * 2.2)
              : Math.round(14 + distKm * 2.8),
          currency,
        },
        frequencyMin: 3,
        nextDepartureText: 'HERE 实时交通路况计算',
        firstDeparture: '00:00',
        lastDeparture: '23:59',
        hasElevatorAccess: true,
        polyline: [
          [origin.coords.lat, origin.coords.lng],
          [dest.coords.lat, dest.coords.lng],
        ],
        credibility: 'live',
        sourceLabel: 'HERE 实时交通 API',
        updatedAt: nowStr,
        officialQueryUrl: gMapsUrl.replace('travelmode=transit', 'travelmode=driving'),
        steps: [`沿 HERE 实时推荐道路行驶约 ${distKm} 公里，预计 ${durMin} 分钟抵达 ${dest.name.zh}`],
      });
    }

    return results.length > 0 ? results : null;
  } catch {
    clearTimeout(timer);
    return null;
  }
}

/**
 * 3) 一键测试各 API Key 连通性（供设置中心使用）
 */
export async function testAmapApiKey(key: string): Promise<{ ok: boolean; message: string }> {
  if (!key.trim()) return { ok: false, message: '请先填入高德 Web 服务 Key' };
  try {
    const res = await fetch(
      `https://restapi.amap.com/v3/geocode/geo?key=${encodeURIComponent(key.trim())}&address=${encodeURIComponent('上海市人民广场')}`
    );
    const json = (await res.json()) as { status?: string; info?: string };
    if (json.status === '1') {
      return { ok: true, message: '高德 Web 服务 API 连通成功，国内实时公交/地铁/打车导航已激活！' };
    }
    return { ok: false, message: `高德返回错误：${json.info || 'Key 无效或未勾选 Web 服务平台'}` };
  } catch {
    return { ok: false, message: '网络请求失败，请检查网络连接' };
  }
}

export async function testHereApiKey(key: string): Promise<{ ok: boolean; message: string }> {
  if (!key.trim()) return { ok: false, message: '请先填入 HERE API Key' };
  try {
    const res = await fetch(
      `https://router.hereapi.com/v8/routes?transportMode=car&origin=35.6812,139.7671&destination=35.6580,139.7016&return=summary&apiKey=${encodeURIComponent(key.trim())}`
    );
    if (res.ok) {
      return { ok: true, message: 'HERE Routing & Transit API 连通成功，海外实时公交与路况已激活！' };
    }
    return { ok: false, message: `HERE 返回状态 ${res.status}，请确认 Key 已启用 Routing & Transit API` };
  } catch {
    return { ok: false, message: '网络请求失败，请检查网络连接' };
  }
}

export function normalizeOpenAiEndpoint(rawUrl?: string): string {
  const cleaned = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!cleaned) return 'https://api.openai.com/v1/chat/completions';
  if (cleaned.endsWith('/chat/completions')) return cleaned;
  if (cleaned.endsWith('/v1') || cleaned.endsWith('/v4') || cleaned.endsWith('/compatible-mode/v1')) {
    return `${cleaned}/chat/completions`;
  }
  return `${cleaned}/v1/chat/completions`;
}

export async function testLlmApiKey(
  provider: LlmProviderId,
  apiKey: string,
  model: string,
  customBaseUrl?: string,
  authHeader: 'bearer' | 'x-api-key' = 'bearer'
): Promise<{ ok: boolean; message: string }> {
  if (!apiKey.trim()) return { ok: false, message: '请先填入大模型 API Key' };
  try {
    if (provider === 'gemini') {
      const m = model.trim() || 'gemini-2.0-flash';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: '回复OK' }] }] }),
        }
      );
      if (res.ok) return { ok: true, message: `Google Gemini (${m}) 连通成功！` };
      return { ok: false, message: `Gemini 返回状态 ${res.status}，请核对 Key 与模型名（且需可访问 Google 网络）` };
    }

    const baseMap: Record<Exclude<LlmProviderId, 'gemini'>, string> = {
      deepseek: 'https://api.deepseek.com/v1/chat/completions',
      qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      zhipu: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      openai: 'https://api.openai.com/v1/chat/completions',
      openrouter: 'https://openrouter.ai/api/v1/chat/completions',
      custom: normalizeOpenAiEndpoint(customBaseUrl),
    };
    const endpoint = baseMap[provider];
    const res = await fetch(endpoint, {
      method: 'POST',
      headers:
        authHeader === 'x-api-key'
          ? { 'Content-Type': 'application/json', 'x-api-key': apiKey.trim() }
          : { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey.trim()}` },
      body: JSON.stringify({
        model: model.trim() || 'deepseek-chat',
        messages: [{ role: 'user', content: 'hi' }],
        max_tokens: 8,
      }),
    });
    if (res.ok) return { ok: true, message: `大模型 (${model}) 连通成功，AI 规划将使用该模型！` };
    return { ok: false, message: `接口返回状态 ${res.status}，请检查 Key、余额或模型名称` };
  } catch {
    return { ok: false, message: '请求失败（可能是网络不可达或目标接口限制浏览器跨域）' };
  }
}
