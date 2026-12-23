import type {
  CurrencyCode,
  GeoPoint,
  POI,
  TimeValidationWarning,
  TransitLineDetail,
  TransitOption,
  TurnStep,
} from '../types';
import { findLayer1RailOption, fetchLayer2OverpassTransitStops } from './freeTransitService';
import {
  fetchAmapRealTransitOptions,
  fetchHereRealTransitOptions,
  readNavigationApiKeys,
} from './realTransitApiService';

export const INTERCITY_MIN_DISTANCE_KM = 35;

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function normalizeCityName(city: string): string {
  return city
    .trim()
    .replace(/市$|府$|都$|县$/g, '')
    .toLowerCase();
}

/** 严格城际边界校验：同城或直线距离 < 35km 严禁触发跨城比价 */
export function evaluateIntercityEligibility(
  origin: POI,
  dest: POI
): { eligible: boolean; straightKm: number; reason: string } {
  const straightKm = Number(Math.max(0.1, haversineKm(origin.coords, dest.coords)).toFixed(1));
  const c1 = normalizeCityName(origin.city || '');
  const c2 = normalizeCityName(dest.city || '');
  const sameCity = Boolean(c1 && c2 && (c1 === c2 || c1.includes(c2) || c2.includes(c1)));

  if (sameCity) {
    return {
      eligible: false,
      straightKm,
      reason: `起终点均位于「${dest.city || origin.city}」同城范围内（直线约 ${straightKm} km），仅展示市内交通方案`,
    };
  }
  if (straightKm < INTERCITY_MIN_DISTANCE_KM) {
    return {
      eligible: false,
      straightKm,
      reason: `两地直线距离仅 ${straightKm} km（不足 ${INTERCITY_MIN_DISTANCE_KM} km 城际阈值），仅展示市内/近郊交通`,
    };
  }
  return {
    eligible: true,
    straightKm,
    reason: `跨城路线（${origin.city} → ${dest.city}，直线约 ${straightKm} km）`,
  };
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function validateTransitOption(
  option: Omit<TransitOption, 'warnings'>,
  departureTime: string,
  withLargeLuggage: boolean
): TimeValidationWarning[] {
  const warnings: TimeValidationWarning[] = [];
  const depMin = parseTimeToMinutes(departureTime);
  const arrMin = depMin + option.durationMin;
  const firstMin = parseTimeToMinutes(option.firstDeparture);
  const lastMin = parseTimeToMinutes(option.lastDeparture);

  if (option.mode !== 'walk' && option.mode !== 'bike' && option.mode !== 'taxi_drive') {
    if (depMin < firstMin) {
      warnings.push({
        severity: 'warning',
        code: 'BEFORE_FIRST_TRAIN',
        message: `早于常规首班参考时间（约 ${option.firstDeparture}），建议核对官网时刻或改乘打车`,
      });
    }
    if (depMin > lastMin || arrMin > lastMin + 25) {
      warnings.push({
        severity: 'danger',
        code: 'PAST_LAST_TRAIN',
        message: `风险：出发或换乘可能晚于末班参考时间（约 ${option.lastDeparture}），请核对官网或改乘打车`,
      });
    }
  }

  if (option.minTransferBufferMin !== undefined && option.minTransferBufferMin < 5) {
    warnings.push({
      severity: 'warning',
      code: 'TIGHT_TRANSFER',
      message: `换乘缓冲估算仅 ${option.minTransferBufferMin} 分钟（不足 5 分钟），不熟悉站台易误车`,
    });
  }

  if (withLargeLuggage && !option.hasElevatorAccess) {
    warnings.push({
      severity: 'warning',
      code: 'NO_ELEVATOR_LUGGAGE',
      message: '携带大件行李建议避开此路线（部分出入口/公交无电梯或空间狭窄）',
    });
  }

  if (
    (option.mode === 'bus' || option.mode === 'taxi_drive') &&
    ((depMin >= 465 && depMin <= 555) || (depMin >= 1035 && depMin <= 1140))
  ) {
    warnings.push({
      severity: 'info',
      code: 'PEAK_CONGESTION',
      message: '当前处于早晚高峰时段，地面交通耗时可能增加 20%-35%',
    });
  }

  return warnings;
}

interface OsrmRawStep {
  name?: string;
  ref?: string;
  distance: number;
  duration: number;
  maneuver: {
    type: string;
    modifier?: string;
    exit?: number;
    location: [number, number];
  };
}

interface OsrmRouteResult {
  distanceKm: number;
  durationMin: number;
  polyline: [number, number][];
  turnSteps: TurnStep[];
}

function formatDistanceZh(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} 公里`;
  return `${Math.max(10, Math.round(meters))} 米`;
}

function formatOsrmStepZh(step: OsrmRawStep, modeLabel: string): TurnStep {
  const street = step.name?.trim() || step.ref?.trim() || '前方道路';
  const dist = Math.round(step.distance);
  const distText = formatDistanceZh(dist);
  const { type, modifier, exit } = step.maneuver;

  const modMap: Record<string, string> = {
    left: '左转',
    right: '右转',
    'sharp left': '向左急转',
    'sharp right': '向右急转',
    'slight left': '向左前方微转',
    'slight right': '向右前方微转',
    straight: '直行',
    uturn: '掉头',
  };
  const turnText = modifier ? modMap[modifier] || '继续前行' : '直行';

  let instruction = '';
  if (type === 'depart') {
    instruction = `从起点沿 ${street} ${modeLabel} ${distText}`;
  } else if (type === 'arrive') {
    instruction = `抵达目的地（${street === '前方道路' ? '终点就在前方' : street}）`;
  } else if (type === 'roundabout' || type === 'rotary') {
    const exitNo = exit ? `第 ${exit} 出口` : '出口';
    instruction = `进入环岛，从${exitNo}驶出进入 ${street}，前行 ${distText}`;
  } else if (type === 'fork') {
    instruction = `在岔路口${turnText}进入 ${street}，前行 ${distText}`;
  } else if (type === 'merge') {
    instruction = `并入 ${street}，前行 ${distText}`;
  } else if (type === 'new name' || type === 'continue') {
    instruction = `沿 ${street} 继续${modeLabel} ${distText}`;
  } else {
    instruction = `在路口${turnText}进入 ${street}，${modeLabel} ${distText}`;
  }

  return {
    instruction,
    streetName: street,
    distanceMeters: dist,
    durationSec: Math.round(step.duration),
    maneuverType: type,
    modifier,
    location: [step.maneuver.location[1], step.maneuver.location[0]],
  };
}

async function fetchOsrmProfile(
  origin: GeoPoint,
  dest: GeoPoint,
  profile: 'driving' | 'foot' | 'cycling'
): Promise<OsrmRouteResult | null> {
  try {
    const url = `https://router.project-osrm.org/route/v1/${profile}/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson&steps=true`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      routes?: Array<{
        distance: number;
        duration: number;
        geometry: { coordinates: [number, number][] };
        legs?: Array<{ steps?: OsrmRawStep[] }>;
      }>;
    };
    const route = data.routes?.[0];
    if (!route) return null;
    const modeVerb = profile === 'foot' ? '步行' : profile === 'cycling' ? '骑行' : '行驶';
    const rawSteps = route.legs?.[0]?.steps ?? [];
    const turnSteps = rawSteps
      .filter((s) => s.distance >= 8 || s.maneuver.type === 'arrive' || s.maneuver.type === 'depart')
      .map((s) => formatOsrmStepZh(s, modeVerb));

    return {
      distanceKm: Number((route.distance / 1000).toFixed(2)),
      durationMin: Math.max(2, Math.round(route.duration / 60)),
      polyline: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      turnSteps,
    };
  } catch {
    return null;
  }
}

function interpolateLine(a: GeoPoint, b: GeoPoint, curveOffset = 0): [number, number][] {
  const midLat = (a.lat + b.lat) / 2 + curveOffset;
  const midLng = (a.lng + b.lng) / 2 - curveOffset * 0.6;
  return [
    [a.lat, a.lng],
    [midLat, midLng],
    [b.lat, b.lng],
  ];
}

function buildFallbackTurnSteps(origin: POI, dest: POI, distKm: number, verb: string): TurnStep[] {
  const halfMeters = Math.max(120, Math.round((distKm * 1000) / 2));
  return [
    {
      instruction: `实时路网接口暂不可用，以下为直线估算：从 ${origin.name.zh} 朝 ${dest.name.zh} 方向${verb}约 ${formatDistanceZh(halfMeters * 2)}`,
      streetName: '估算方向（建议打开官方地图导航）',
      distanceMeters: halfMeters * 2,
      durationSec: Math.round((halfMeters * 2 / 80) * 60),
      maneuverType: 'depart',
      modifier: 'straight',
      location: [origin.coords.lat, origin.coords.lng],
    },
    {
      instruction: `抵达目的地 ${dest.name.zh}`,
      streetName: dest.name.zh,
      distanceMeters: 0,
      durationSec: 0,
      maneuverType: 'arrive',
      location: [dest.coords.lat, dest.coords.lng],
    },
  ];
}

function buildGoogleTransitUrl(origin: GeoPoint, dest: GeoPoint): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${dest.lat},${dest.lng}&travelmode=transit`;
}

/** 根据真实地理坐标/地标匹配可信的参考站台，彻底杜绝 M16 梅田张冠李戴为大阪城等错误 */
function resolveOsakaVerifiedTransit(origin: POI, dest: POI): {
  subway: TransitLineDetail;
  train_hsr: TransitLineDetail;
} | null {
  const destText = `${dest.name.zh} ${dest.name.en} ${dest.id}`.toLowerCase();
  const originText = `${origin.name.zh} ${origin.name.en} ${origin.id}`.toLowerCase();

  const isDestOsakaCastle = /大阪城|osaka castle|osakajokoen/.test(destText);
  const isOriginNambaArea = /难波|道顿堀|心斋桥|美津之|黑门|cross hotel|namba|shinsaibashi/.test(originText);
  const isDestUmeda = /梅田|umeda/.test(destText);

  if (isDestOsakaCastle) {
    return {
      subway: {
        lineNameZh: isOriginNambaArea
          ? '大阪 Metro 御堂筋线 → 中央线（本町换乘）'
          : '大阪 Metro 中央线 / 谷町线',
        lineNameEn: isOriginNambaArea
          ? 'Osaka Metro Midosuji Line → Chuo Line (Transfer at Honmachi)'
          : 'Osaka Metro Chuo Line / Tanimachi Line',
        directionZh: '往 谷町四丁目(C18/T23) / 森之宫(C19/N20) 方向',
        directionEn: 'Towards Tanimachi 4-chome (C18/T23) / Morinomiya (C19/N20)',
        boardStop: isOriginNambaArea
          ? { nameZh: '难波站 (M20)', nameEn: 'Namba Station (M20)', exitHint: '乘坐御堂筋线往梅田方向 2 站至本町换乘中央线' }
          : { nameZh: `${origin.name.zh} 附近地铁站`, nameEn: `Nearest Metro to ${origin.name.en}` },
        intermediateStops: isOriginNambaArea
          ? [
              { nameZh: '心斋桥站 (M19)', nameEn: 'Shinsaibashi Station (M19)' },
              { nameZh: '本町站 (M18 / C16 · 换乘中央线往长田方向)', nameEn: 'Honmachi Station (M18 → C16 Transfer)' },
              { nameZh: '堺筋本町站 (C17)', nameEn: 'Sakaisuji-Hommachi Station (C17)' },
            ]
          : [{ nameZh: '可乘谷町线至天满桥(T22)或中央线至森之宫(C19)', nameEn: 'Via Temmabashi (T22) or Morinomiya (C19)' }],
        alightStop: {
          nameZh: '谷町四丁目站 (C18/T23) · 备选：森之宫站 (C19/N20) / 天满桥站 (T22)',
          nameEn: 'Tanimachi 4-chome (C18/T23) / Morinomiya (C19/N20) / Temmabashi (T22)',
          exitHint: '1B 或 9 号出口步行约 10-15 分钟至天守阁；带行李优先森之宫 3-B 出口直梯',
        },
        totalStops: isOriginNambaArea ? 4 : 3,
      },
      train_hsr: {
        lineNameZh: 'JR 大阪环状线（外环/内环）',
        lineNameEn: 'JR Osaka Loop Line',
        directionZh: '往 大阪城公园站 / 森之宫站 方向',
        directionEn: 'Towards Osakajokoen / Morinomiya Station',
        boardStop: {
          nameZh: 'JR 难波 / 天王寺 / 大阪站（按出发地就近换乘环状线）',
          nameEn: 'JR Osaka Loop Line Transfer Hub',
        },
        intermediateStops: [
          { nameZh: '鹤桥站', nameEn: 'Tsuruhashi Station' },
          { nameZh: '森之宫站（大阪城南侧入口）', nameEn: 'Morinomiya Station' },
        ],
        alightStop: {
          nameZh: 'JR 大阪城公园站（备选：JR 森之宫站）',
          nameEn: 'JR Osakajokoen Station (Alt: JR Morinomiya)',
          exitHint: '南口出站穿过大阪城公园步行约 15 分钟至天守阁',
        },
        totalStops: 3,
      },
    };
  }

  if (isDestUmeda && isOriginNambaArea) {
    return {
      subway: {
        lineNameZh: '大阪 Metro 御堂筋线',
        lineNameEn: 'Osaka Metro Midosuji Line',
        directionZh: '往 梅田(M16) / 新大阪 / 箕面萱野 方向',
        directionEn: 'Bound for Umeda (M16) / Shin-Osaka',
        boardStop: { nameZh: '难波站 (M20)', nameEn: 'Namba Station (M20)', exitHint: '北改札口方向' },
        intermediateStops: [
          { nameZh: '心斋桥站 (M19)', nameEn: 'Shinsaibashi Station (M19)' },
          { nameZh: '本町站 (M18)', nameEn: 'Honmachi Station (M18)' },
          { nameZh: '淀屋桥站 (M17)', nameEn: 'Yodoyabashi Station (M17)' },
        ],
        alightStop: {
          nameZh: '梅田站 (M16)',
          nameEn: 'Umeda Station (M16)',
          exitHint: '北改札口出站步行约 8-10 分钟至梅田蓝天大厦',
        },
        totalStops: 4,
      },
      train_hsr: {
        lineNameZh: 'JR 大和路线 → 大阪环状线',
        lineNameEn: 'JR Yamatoji Line → Osaka Loop Line',
        directionZh: '往 JR 大阪站 方向',
        directionEn: 'Bound for JR Osaka Station',
        boardStop: { nameZh: 'JR 难波站', nameEn: 'JR Namba Station' },
        intermediateStops: [{ nameZh: '今宫 / 新今宫站（换乘环状线）', nameEn: 'Shin-Imamiya Transfer' }],
        alightStop: { nameZh: 'JR 大阪站', nameEn: 'JR Osaka Station', exitHint: '中央北口出站' },
        totalStops: 4,
      },
    };
  }

  return null;
}

function buildReferenceTransitDetails(
  origin: POI,
  dest: POI,
  isIntercity: boolean
): Record<'subway' | 'train_hsr' | 'bus' | 'light_rail' | 'special', TransitLineDetail> {
  const isKyotoDest = dest.city.includes('京都') || dest.name.en.toLowerCase().includes('kyoto');
  const isNaraDest = dest.city.includes('奈良') || dest.name.en.toLowerCase().includes('nara');

  if (isIntercity) {
    const destHubZh = isKyotoDest ? '京都河原町站 / 京都站' : isNaraDest ? '近铁奈良站' : `${dest.city}中心枢纽站`;
    const destHubEn = isKyotoDest ? 'Kyoto-Kawaramachi / Kyoto Station' : isNaraDest ? 'Kintetsu-Nara Station' : `${dest.city} Central Hub`;

    return {
      subway: {
        lineNameZh: isNaraDest ? '近铁奈良线（参考线路）' : isKyotoDest ? '阪急京都本线（参考线路）' : '城际私铁/轨道快线（估算）',
        lineNameEn: isNaraDest ? 'Kintetsu Nara Line (Ref)' : isKyotoDest ? 'Hankyu Kyoto Main Line (Ref)' : 'Intercity Rail (Estimated)',
        directionZh: `往 ${destHubZh} 方向（具体车次请查实时时刻表）`,
        directionEn: `Towards ${destHubEn} (Check live timetable)`,
        boardStop: { nameZh: `${origin.city}中心枢纽站`, nameEn: `${origin.city} Central Hub` },
        intermediateStops: [{ nameZh: '途经主要停靠站以当日实际快慢车种为准', nameEn: 'Intermediate stops depend on express/local service' }],
        alightStop: { nameZh: destHubZh, nameEn: destHubEn },
        totalStops: isNaraDest ? 5 : 8,
      },
      train_hsr: {
        lineNameZh: isKyotoDest ? 'JR 京都线 新快速（参考线路）' : `${origin.city}→${dest.city} 城际铁路/高铁（估算）`,
        lineNameEn: isKyotoDest ? 'JR Kyoto Line Special Rapid (Ref)' : 'Intercity Train / HSR (Estimated)',
        directionZh: `往 ${dest.city} 方向（具体班次以官网实时为准）`,
        directionEn: `Towards ${dest.city} (Verify live schedule)`,
        boardStop: { nameZh: `JR ${origin.city}站 / 城际火车站`, nameEn: `${origin.city} Rail Station` },
        intermediateStops: isKyotoDest
          ? [
              { nameZh: '新大阪站', nameEn: 'Shin-Osaka Station' },
              { nameZh: '高槻站', nameEn: 'Takatsuki Station' },
            ]
          : [{ nameZh: '中间停靠站以实时购票页为准', nameEn: 'See official booking page for stops' }],
        alightStop: { nameZh: `JR ${dest.city}站 / 目的地火车站`, nameEn: `${dest.city} Rail Station` },
        totalStops: 3,
      },
      bus: {
        lineNameZh: `${origin.city}—${dest.city} 城际高速巴士（估算）`,
        lineNameEn: `${origin.city}–${dest.city} Highway Bus (Ref)`,
        directionZh: `往 ${dest.city} 巴士总站`,
        directionEn: `Towards ${dest.city} Bus Terminal`,
        boardStop: { nameZh: `${origin.city}长途巴士总站`, nameEn: `${origin.city} Bus Terminal` },
        intermediateStops: [{ nameZh: '高速直达或经停主要枢纽', nameEn: 'Highway express / major hubs' }],
        alightStop: { nameZh: `${dest.city}站前巴士总站`, nameEn: `${dest.city} Station Bus Terminal` },
        totalStops: 2,
      },
      light_rail: {
        lineNameZh: isKyotoDest ? '京阪本线等区域私铁（参考）' : '区域轻轨/市郊电车（估算）',
        lineNameEn: isKyotoDest ? 'Keihan Main Line (Ref)' : 'Regional Light Rail (Ref)',
        directionZh: `往 ${dest.city} 方向`,
        directionEn: `Towards ${dest.city}`,
        boardStop: { nameZh: `${origin.city}私铁始发站`, nameEn: `${origin.city} Private Rail Hub` },
        intermediateStops: [{ nameZh: '停靠站以当日运行图为准', nameEn: 'Check live service map' }],
        alightStop: { nameZh: `${dest.city}私铁枢纽站`, nameEn: `${dest.city} Private Rail Hub` },
        totalStops: 5,
      },
      special: {
        lineNameZh: isKyotoDest ? 'JR 特急 HARUKA 等指定席特快（参考）' : '观光专列 / 特色交通（估算）',
        lineNameEn: isKyotoDest ? 'JR Limited Express HARUKA (Ref)' : 'Scenic Express / Special Transit (Ref)',
        directionZh: `往 ${dest.city} 方向（需核对当日发车表）`,
        directionEn: `Towards ${dest.city} (Verify timetable)`,
        boardStop: { nameZh: `${origin.city}特快乘车枢纽`, nameEn: `${origin.city} Express Hub` },
        intermediateStops: [{ nameZh: '部分班次仅停主要大站', nameEn: 'Limited stops' }],
        alightStop: { nameZh: `${dest.city}中心站`, nameEn: `${dest.city} Station` },
        totalStops: 2,
      },
    };
  }

  // 同城参考方案：优先使用经过地理核验的精确站名，其他城市不编造虚假站号/车次
  const verifiedOsaka = resolveOsakaVerifiedTransit(origin, dest);
  const inKyoto = origin.city.includes('京都') || dest.city.includes('京都');
  const cityLabel = dest.city || origin.city || '当地';

  return {
    subway: verifiedOsaka?.subway ?? {
      lineNameZh: inKyoto ? '京都市营地铁（无实时接口，参考估算）' : `${cityLabel}市内地铁（参考估算）`,
      lineNameEn: inKyoto ? 'Kyoto Municipal Subway (Estimated)' : `${cityLabel} Metro (Estimated)`,
      directionZh: `往 ${dest.name.zh} 方向（请通过官方地图核对具体换乘站与出口）`,
      directionEn: `Towards ${dest.name.en} (Verify exact line on live map)`,
      boardStop: { nameZh: `${origin.name.zh} 周边地铁站`, nameEn: `Metro near ${origin.name.en}` },
      intermediateStops: [{ nameZh: '未接入实时公交 API，不编造中间站与车次号', nameEn: 'No live transit API connected' }],
      alightStop: { nameZh: `${dest.name.zh} 周边地铁站`, nameEn: `Metro near ${dest.name.en}` },
      totalStops: Math.max(2, Math.round(haversineKm(origin.coords, dest.coords) * 0.9)),
    },
    train_hsr: verifiedOsaka?.train_hsr ?? {
      lineNameZh: inKyoto ? 'JR 京都市内线 / 私铁（参考估算）' : `${cityLabel}市域铁路（参考估算）`,
      lineNameEn: inKyoto ? 'JR Kyoto Local / Private Rail (Estimated)' : `${cityLabel} Urban Rail (Estimated)`,
      directionZh: `往 ${dest.name.zh} 方向`,
      directionEn: `Towards ${dest.name.en}`,
      boardStop: { nameZh: `${origin.name.zh} 附近铁路站`, nameEn: `Rail Station near ${origin.name.en}` },
      intermediateStops: [{ nameZh: '具体班次与站台请以实时查询链接为准', nameEn: 'Check live timetable via link below' }],
      alightStop: { nameZh: `${dest.name.zh} 附近铁路站`, nameEn: `Rail Station near ${dest.name.en}` },
      totalStops: Math.max(2, Math.round(haversineKm(origin.coords, dest.coords) * 0.6)),
    },
    bus: {
      lineNameZh: `${cityLabel}市内公交（参考估算）`,
      lineNameEn: `${cityLabel} City Bus (Estimated)`,
      directionZh: `往 ${dest.name.zh} 方向（具体路号请以实时地图为准）`,
      directionEn: `Towards ${dest.name.en} (Verify bus route no. live)`,
      boardStop: { nameZh: `${origin.name.zh} 附近公交站`, nameEn: `Bus stop near ${origin.name.en}` },
      intermediateStops: [{ nameZh: '未接入实时公交班次 API，不虚构路号与到站倒计时', nameEn: 'No live bus schedule API' }],
      alightStop: { nameZh: `${dest.name.zh} 附近公交站`, nameEn: `Bus stop near ${dest.name.en}` },
      totalStops: Math.max(3, Math.round(haversineKm(origin.coords, dest.coords) * 1.4)),
    },
    light_rail: {
      lineNameZh: inKyoto ? '京都路面电车/私铁（参考估算）' : `${cityLabel}轻轨/有轨电车（参考估算）`,
      lineNameEn: inKyoto ? 'Kyoto Tram / Private Rail (Ref)' : `${cityLabel} Light Rail (Ref)`,
      directionZh: `往 ${dest.name.zh} 方向`,
      directionEn: `Towards ${dest.name.en}`,
      boardStop: { nameZh: `${origin.name.zh} 附近电车站`, nameEn: `Tram stop near ${origin.name.en}` },
      intermediateStops: [{ nameZh: '以当地实际电车线路覆盖为准', nameEn: 'Subject to local tram coverage' }],
      alightStop: { nameZh: `${dest.name.zh} 附近电车站`, nameEn: `Tram stop near ${dest.name.en}` },
      totalStops: 3,
    },
    special: {
      lineNameZh: inKyoto ? '观光巴士 / 特色接驳（参考估算）' : '水上巴士 / 观光接驳（参考估算）',
      lineNameEn: 'Sightseeing Bus / River Cruise (Estimated)',
      directionZh: '按景区码头/观光站点运行，需核对当日班次',
      directionEn: 'Operates on fixed sightseeing piers/stops',
      boardStop: { nameZh: `${origin.city}观光站点`, nameEn: `${origin.city} Sightseeing Stop` },
      intermediateStops: [{ nameZh: '受季节与天气影响，请先查官网实时班次', nameEn: 'Verify live operation online' }],
      alightStop: { nameZh: `${dest.name.zh} 附近观光站`, nameEn: `Sightseeing stop near ${dest.name.en}` },
      totalStops: 2,
    },
  };
}

export async function computeAllTransitOptions(
  origin: POI,
  dest: POI,
  departureTime: string,
  withLargeLuggage: boolean,
  currency: CurrencyCode = 'JPY'
): Promise<TransitOption[]> {
  const intercityCheck = evaluateIntercityEligibility(origin, dest);
  const straightKm = Math.max(0.25, intercityCheck.straightKm);
  const roadKmEst = Number((straightKm * 1.28).toFixed(2));
  const isIntercity = intercityCheck.eligible;
  const nowStr = new Date().toTimeString().slice(0, 5);
  const googleTransitUrl = buildGoogleTransitUrl(origin.coords, dest.coords);

  // 优先调用用户已配置的真实实时导航 API（国内高德 Web API / 海外 HERE Transit & Routing API）
  const navKeys = readNavigationApiKeys();
  const [amapRealOpts, hereRealOpts] = await Promise.all([
    navKeys.amapApiKey ? fetchAmapRealTransitOptions(origin, dest, navKeys.amapApiKey) : Promise.resolve(null),
    !navKeys.amapApiKey && navKeys.hereApiKey
      ? fetchHereRealTransitOptions(origin, dest, navKeys.hereApiKey, currency)
      : navKeys.hereApiKey
      ? fetchHereRealTransitOptions(origin, dest, navKeys.hereApiKey, currency)
      : Promise.resolve(null),
  ]);
  const realApiOpts = amapRealOpts ?? hereRealOpts;

  // Layer 1：内置核心城市（上海/吉隆坡/大阪/京都）真实轨交拓扑 Dijkstra 寻路
  const layer1Subway = !isIntercity ? findLayer1RailOption(origin, dest, departureTime) : null;

  // 并行请求 OSRM 真实路网与 Layer 2 Overpass 全球周边真实公交/轨交站点
  const [driveOsrm, walkOsrm, bikeOsrm, layer2Stops] = await Promise.all([
    fetchOsrmProfile(origin.coords, dest.coords, 'driving'),
    straightKm <= 15 ? fetchOsrmProfile(origin.coords, dest.coords, 'foot') : Promise.resolve(null),
    straightKm <= 25 ? fetchOsrmProfile(origin.coords, dest.coords, 'cycling') : Promise.resolve(null),
    !layer1Subway ? fetchLayer2OverpassTransitStops(origin.coords, dest.coords) : Promise.resolve(null),
  ]);

  const driveKm = driveOsrm?.distanceKm ?? roadKmEst;
  const driveMin = driveOsrm?.durationMin ?? Math.max(6, Math.round((driveKm / (isIntercity ? 52 : 24)) * 60));
  const walkKm = walkOsrm?.distanceKm ?? Number((straightKm * 1.22).toFixed(2));
  const walkMin = walkOsrm?.durationMin ?? Math.max(4, Math.round((walkKm / 4.5) * 60));
  const bikeKm = bikeOsrm?.distanceKm ?? walkKm;
  const bikeMin = bikeOsrm?.durationMin ?? Math.max(3, Math.round((bikeKm / 14) * 60));

  const taxiFareJpy = Math.round(500 + Math.max(0, driveKm - 1.3) * 340);
  const subwayFareJpy = isIntercity
    ? Math.round(580 + straightKm * 8)
    : Math.min(390, Math.max(190, Math.round(180 + straightKm * 22)));
  const busFareJpy = isIntercity ? Math.round(900 + straightKm * 12) : 230;
  const hsrFareJpy = isIntercity ? 1450 : 240;

  const lines = buildReferenceTransitDetails(origin, dest, isIntercity);
  if (layer2Stops) {
    if (layer2Stops.originStopName) {
      lines.subway.boardStop = {
        ...lines.subway.boardStop,
        nameZh: layer2Stops.originStopName,
        nameEn: layer2Stops.originStopName,
      };
    }
    if (layer2Stops.destStopName) {
      lines.subway.alightStop = {
        ...lines.subway.alightStop,
        nameZh: layer2Stops.destStopName,
        nameEn: layer2Stops.destStopName,
      };
    }
    if (layer2Stops.routeRefs.length > 0) {
      lines.subway.lineNameZh = `周边实测公交/轨交（${layer2Stops.routeRefs.slice(0, 3).join(' / ')}路等）`;
    }
  }
  const driveTurns = driveOsrm?.turnSteps?.length
    ? driveOsrm.turnSteps
    : buildFallbackTurnSteps(origin, dest, driveKm, '行驶');
  const walkTurns = walkOsrm?.turnSteps?.length
    ? walkOsrm.turnSteps
    : buildFallbackTurnSteps(origin, dest, walkKm, '步行');
  const bikeTurns = bikeOsrm?.turnSteps?.length
    ? bikeOsrm.turnSteps
    : buildFallbackTurnSteps(origin, dest, bikeKm, '骑行');

  const transitFallbackReason =
    '纯静态前端未接入付费实时公交/GTFS 接口，此处展示基于真实地理坐标的参考线路与估算耗时/票价，请点击下方官方链接核对实时发车班次。';

  const fallbackSubwayOption: Omit<TransitOption, 'warnings'> = {
      id: 'opt-subway',
      mode: 'subway',
      modeLabel: `${lines.subway.lineNameZh}`,
      durationMin: Math.max(8, Math.round((straightKm / (isIntercity ? 38 : 24)) * 60) + 10),
      distanceKm: Number((straightKm * 1.15).toFixed(2)),
      walkDistanceMeters: 520,
      transfers: isIntercity ? 1 : straightKm > 3.5 ? 1 : 0,
      estimatedCost: { amount: subwayFareJpy, currency },
      frequencyMin: 6,
      nextDepartureText: '常规间隔约 5-8 分（以实时站牌为准）',
      firstDeparture: '05:25',
      lastDeparture: '23:45',
      hasElevatorAccess: true,
      minTransferBufferMin: isIntercity ? 6 : 8,
      polyline: driveOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0.004),
      lineDetail: lines.subway,
      credibility: layer2Stops ? 'live' : 'estimated',
      sourceLabel: layer2Stops ? 'OpenStreetMap 实时路网' : '地理站台模型估算',
      updatedAt: nowStr,
      fallbackReason: transitFallbackReason,
      officialQueryUrl: googleTransitUrl,
      turnSteps: [
        {
          instruction: `步行前往 ${lines.subway.boardStop.nameZh} (${lines.subway.boardStop.nameEn})`,
          streetName: lines.subway.boardStop.nameZh,
          distanceMeters: 280,
          durationSec: 210,
          maneuverType: 'depart',
          location: [origin.coords.lat, origin.coords.lng],
        },
        {
          instruction: `参考线路：${lines.subway.lineNameZh}，${lines.subway.directionZh}`,
          streetName: lines.subway.lineNameZh,
          distanceMeters: Math.round(straightKm * 1000),
          durationSec: Math.round((straightKm / 28) * 3600),
          maneuverType: 'continue',
          location: [(origin.coords.lat + dest.coords.lat) / 2, (origin.coords.lng + dest.coords.lng) / 2],
        },
        {
          instruction: `在 ${lines.subway.alightStop.nameZh} 下车，步行前往 ${dest.name.zh}`,
          streetName: lines.subway.alightStop.nameZh,
          distanceMeters: 240,
          durationSec: 180,
          maneuverType: 'arrive',
          location: [dest.coords.lat, dest.coords.lng],
        },
      ],
      steps: [
        `前往 ${lines.subway.boardStop.nameZh} (${lines.subway.boardStop.nameEn})`,
        `参考搭乘 ${lines.subway.lineNameZh}（${lines.subway.directionZh}）`,
        `${lines.subway.alightStop.nameZh} 下车，${lines.subway.alightStop.exitHint ?? '按站内指示步行抵达'}`,
      ],
    };

  const rawOptions: Omit<TransitOption, 'warnings'>[] = [
    layer1Subway ?? fallbackSubwayOption,
    {
      id: 'opt-train-hsr',
      mode: 'train_hsr',
      modeLabel: `${lines.train_hsr.lineNameZh}`,
      durationMin: isIntercity
        ? Math.max(18, Math.round((straightKm / 65) * 60) + 8)
        : Math.max(9, Math.round((straightKm / 32) * 60) + 8),
      distanceKm: Number((straightKm * 1.12).toFixed(2)),
      walkDistanceMeters: 680,
      transfers: isIntercity ? 1 : 0,
      estimatedCost: { amount: isIntercity ? 580 : hsrFareJpy, currency },
      frequencyMin: 12,
      nextDepartureText: '具体班次请查官方实时时刻表',
      firstDeparture: '05:30',
      lastDeparture: '23:50',
      hasElevatorAccess: true,
      minTransferBufferMin: 6,
      polyline: interpolateLine(origin.coords, dest.coords, -0.006),
      lineDetail: lines.train_hsr,
      credibility: 'estimated',
      sourceLabel: '铁路距离估算',
      updatedAt: nowStr,
      fallbackReason: transitFallbackReason,
      officialQueryUrl: googleTransitUrl,
      turnSteps: [
        {
          instruction: `前往 ${lines.train_hsr.boardStop.nameZh}`,
          streetName: lines.train_hsr.boardStop.nameZh,
          distanceMeters: 350,
          durationSec: 260,
          maneuverType: 'depart',
          location: [origin.coords.lat, origin.coords.lng],
        },
        {
          instruction: `参考搭乘 ${lines.train_hsr.lineNameZh}，${lines.train_hsr.directionZh}`,
          streetName: lines.train_hsr.lineNameZh,
          distanceMeters: Math.round(straightKm * 1000),
          durationSec: Math.round((straightKm / 50) * 3600),
          maneuverType: 'continue',
          location: [(origin.coords.lat + dest.coords.lat) / 2, (origin.coords.lng + dest.coords.lng) / 2],
        },
        {
          instruction: `在 ${lines.train_hsr.alightStop.nameZh} 下车，前往 ${dest.name.zh}`,
          streetName: lines.train_hsr.alightStop.nameZh,
          distanceMeters: 330,
          durationSec: 240,
          maneuverType: 'arrive',
          location: [dest.coords.lat, dest.coords.lng],
        },
      ],
      steps: [
        `前往 ${lines.train_hsr.boardStop.nameZh}`,
        `参考搭乘 ${lines.train_hsr.lineNameZh}`,
        `${lines.train_hsr.alightStop.nameZh} 出站步行至 ${dest.name.zh}`,
      ],
    },
    {
      id: 'opt-bus',
      mode: 'bus',
      modeLabel: `${lines.bus.lineNameZh}`,
      durationMin: Math.max(12, Math.round(driveMin * 1.35) + 6),
      distanceKm: driveKm,
      walkDistanceMeters: 260,
      transfers: 0,
      estimatedCost: { amount: busFareJpy, currency },
      frequencyMin: 12,
      nextDepartureText: '请查官方公交实时到站',
      firstDeparture: '06:00',
      lastDeparture: '22:30',
      hasElevatorAccess: false,
      polyline: driveOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0.002),
      lineDetail: lines.bus,
      credibility: 'estimated',
      sourceLabel: '地面道路估算',
      updatedAt: nowStr,
      fallbackReason: transitFallbackReason,
      officialQueryUrl: googleTransitUrl,
      turnSteps: driveTurns,
      steps: [
        `步行至 ${lines.bus.boardStop.nameZh}`,
        `参考乘坐市内公交（具体路号请以实时地图查询结果为准）`,
        `在 ${lines.bus.alightStop.nameZh} 下车步行抵达`,
      ],
    },
    {
      id: 'opt-light-rail',
      mode: 'light_rail',
      modeLabel: `${lines.light_rail.lineNameZh}`,
      durationMin: Math.max(14, Math.round((straightKm / 18) * 60) + 10),
      distanceKm: Number((straightKm * 1.2).toFixed(2)),
      walkDistanceMeters: 420,
      transfers: 1,
      estimatedCost: { amount: 250, currency },
      frequencyMin: 12,
      nextDepartureText: '以当地电车运行时刻为准',
      firstDeparture: '06:10',
      lastDeparture: '23:10',
      hasElevatorAccess: false,
      minTransferBufferMin: 7,
      polyline: interpolateLine(origin.coords, dest.coords, 0.008),
      lineDetail: lines.light_rail,
      credibility: 'estimated',
      sourceLabel: '轻轨参考估算',
      updatedAt: nowStr,
      fallbackReason: transitFallbackReason,
      officialQueryUrl: googleTransitUrl,
      turnSteps: walkTurns,
      steps: [
        `前往 ${lines.light_rail.boardStop.nameZh}`,
        `参考乘坐 ${lines.light_rail.lineNameZh}`,
        `${lines.light_rail.alightStop.nameZh} 下车步行抵达 ${dest.name.zh}`,
      ],
    },
    {
      id: 'opt-special',
      mode: 'special',
      modeLabel: `${lines.special.lineNameZh}`,
      durationMin: Math.max(18, Math.round((straightKm / 24) * 60) + 12),
      distanceKm: Number((straightKm * 1.25).toFixed(2)),
      walkDistanceMeters: 480,
      transfers: 0,
      estimatedCost: { amount: isIntercity ? 1450 : 1200, currency },
      frequencyMin: 30,
      nextDepartureText: '观光班次请查当日官网',
      firstDeparture: '09:00',
      lastDeparture: '19:30',
      hasElevatorAccess: true,
      polyline: interpolateLine(origin.coords, dest.coords, -0.01),
      lineDetail: lines.special,
      credibility: 'estimated',
      sourceLabel: '特色交通参考估算',
      updatedAt: nowStr,
      fallbackReason: transitFallbackReason,
      officialQueryUrl: googleTransitUrl,
      turnSteps: driveTurns,
      steps: [
        `前往 ${lines.special.boardStop.nameZh}`,
        `参考搭乘 ${lines.special.lineNameZh}`,
        `抵达 ${lines.special.alightStop.nameZh} 前往 ${dest.name.zh}`,
      ],
    },
    {
      id: 'opt-taxi',
      mode: 'taxi_drive',
      modeLabel: driveOsrm ? '打车 / 自驾（OSRM 实时路网）' : '打车 / 自驾（离线距离估算）',
      durationMin: driveMin,
      distanceKm: driveKm,
      walkDistanceMeters: 30,
      transfers: 0,
      estimatedCost: { amount: taxiFareJpy, currency },
      frequencyMin: 3,
      nextDepartureText: '打车费用为起步价+里程估算',
      firstDeparture: '00:00',
      lastDeparture: '23:59',
      hasElevatorAccess: true,
      polyline: driveOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0),
      credibility: driveOsrm ? 'live' : 'estimated',
      sourceLabel: driveOsrm ? 'OSRM 实时路网' : '直线距离估算',
      updatedAt: nowStr,
      fallbackReason: driveOsrm ? undefined : 'OSRM 公共路由接口暂未响应，已回退至直线距离估算，请使用外部地图核对实时路况。',
      officialQueryUrl: googleTransitUrl.replace('travelmode=transit', 'travelmode=driving'),
      turnSteps: driveTurns,
      steps: driveTurns.map((t) => t.instruction),
    },
    {
      id: 'opt-bike',
      mode: 'bike',
      modeLabel: bikeOsrm ? '骑行 / 共享电单车（OSRM 实时路网）' : '骑行 / 共享电单车（距离估算）',
      durationMin: bikeMin,
      distanceKm: bikeKm,
      walkDistanceMeters: 50,
      transfers: 0,
      estimatedCost: { amount: Math.min(800, Math.max(200, Math.round(bikeMin * 18))), currency },
      firstDeparture: '00:00',
      lastDeparture: '23:59',
      hasElevatorAccess: false,
      polyline: bikeOsrm?.polyline ?? walkOsrm?.polyline ?? driveOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0),
      credibility: bikeOsrm ? 'live' : 'estimated',
      sourceLabel: bikeOsrm ? 'OSRM 骑行路网' : '距离估算',
      updatedAt: nowStr,
      fallbackReason: bikeOsrm ? undefined : '骑行实时路网暂不可用或超过 25km，已按常规均速估算。',
      officialQueryUrl: googleTransitUrl.replace('travelmode=transit', 'travelmode=bicycling'),
      turnSteps: bikeTurns,
      steps: bikeTurns.map((t) => t.instruction),
    },
    {
      id: 'opt-walk',
      mode: 'walk',
      modeLabel: walkOsrm ? '全程步行（OSRM 实时步行路网）' : '全程步行（距离估算）',
      durationMin: walkMin,
      distanceKm: walkKm,
      walkDistanceMeters: Math.round(walkKm * 1000),
      transfers: 0,
      estimatedCost: { amount: 0, currency },
      firstDeparture: '00:00',
      lastDeparture: '23:59',
      hasElevatorAccess: true,
      polyline: walkOsrm?.polyline ?? interpolateLine(origin.coords, dest.coords, 0),
      credibility: walkOsrm ? 'live' : 'estimated',
      sourceLabel: walkOsrm ? 'OSRM 步行路网' : '距离估算',
      updatedAt: nowStr,
      fallbackReason: walkOsrm ? undefined : '步行实时路网暂不可用或超过 15km，已按 4.5 km/h 步行速度估算。',
      officialQueryUrl: googleTransitUrl.replace('travelmode=transit', 'travelmode=walking'),
      turnSteps: walkTurns,
      steps: walkTurns.map((t) => t.instruction),
    },
  ];

  // 若真实 API 返回了实时方案，按 mode 替换对应的估算项，确保真实导航优先且不丢失其余方式
  const mergedOptions = rawOptions.map((fallbackOpt) => {
    if (!realApiOpts || realApiOpts.length === 0) return fallbackOpt;
    const realMatch = realApiOpts.find((r) => r.mode === fallbackOpt.mode);
    return realMatch ?? fallbackOpt;
  });

  return mergedOptions.map((opt) => ({
    ...opt,
    warnings: validateTransitOption(opt, departureTime, withLargeLuggage),
  }));
}
