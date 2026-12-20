import type {
  AIPlanPreferences,
  DayOfWeek,
  GeoPoint,
  IntercityOption,
  ItineraryItem,
  POI,
  Trip,
  TripDay,
} from '../types';
import { searchGlobalPlace } from './freeApi';

function haversineKm(a: GeoPoint, b: GeoPoint): number {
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

export function getDayOfWeekFromIso(isoDate: string): DayOfWeek {
  const d = new Date(`${isoDate}T12:00:00`);
  return (Number.isNaN(d.getTime()) ? 0 : d.getDay()) as DayOfWeek;
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface DayAuditResult {
  closedConflicts: { itemId: string; poiName: string; closedNote: string }[];
  totalDistanceKm: number;
  optimizedDistanceKm: number;
  canOptimizeOrder: boolean;
}

export function auditTripDay(day: TripDay, poiMap: Map<string, POI>): DayAuditResult {
  const dow = getDayOfWeekFromIso(day.date);
  const closedConflicts: DayAuditResult['closedConflicts'] = [];

  const coordsList: GeoPoint[] = [];
  day.items.forEach((item) => {
    const poi = poiMap.get(item.poiId);
    if (!poi) return;
    coordsList.push(poi.coords);
    if (poi.closedDays.includes(dow)) {
      closedConflicts.push({
        itemId: item.id,
        poiName: poi.name.zh,
        closedNote: poi.closedNote || '该日期撞上常规休馆日，建议调换日期',
      });
    }
  });

  const calcTotal = (pts: GeoPoint[]) => {
    let sum = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      sum += haversineKm(pts[i], pts[i + 1]);
    }
    return Number(sum.toFixed(2));
  };

  const totalDistanceKm = calcTotal(coordsList);
  const optimizedItems = optimizeDayItemsOrder(day.items, poiMap);
  const optCoords = optimizedItems
    .map((it) => poiMap.get(it.poiId)?.coords)
    .filter((c): c is GeoPoint => Boolean(c));
  const optimizedDistanceKm = calcTotal(optCoords);

  return {
    closedConflicts,
    totalDistanceKm,
    optimizedDistanceKm,
    canOptimizeOrder: day.items.length >= 3 && totalDistanceKm - optimizedDistanceKm >= 0.4,
  };
}

/** 固定起点，按最近邻贪心算法顺路重排当日行程，消除折返绕路 */
export function optimizeDayItemsOrder(items: ItineraryItem[], poiMap: Map<string, POI>): ItineraryItem[] {
  if (items.length <= 2) return items;
  const remaining = [...items];
  const result: ItineraryItem[] = [remaining.shift()!];

  while (remaining.length > 0) {
    const lastPoi = poiMap.get(result[result.length - 1].poiId);
    if (!lastPoi) {
      result.push(remaining.shift()!);
      continue;
    }
    let bestIdx = 0;
    let bestDist = Infinity;
    remaining.forEach((cand, idx) => {
      const p = poiMap.get(cand.poiId);
      const dist = p ? haversineKm(lastPoi.coords, p.coords) : Infinity;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    result.push(remaining.splice(bestIdx, 1)[0]);
  }

  // 重新顺延时间槽
  const baseTimes = items.map((i) => ({ startTime: i.startTime, endTime: i.endTime }));
  return result.map((item, idx) => ({
    ...item,
    order: idx,
    startTime: baseTimes[idx]?.startTime ?? item.startTime,
    endTime: baseTimes[idx]?.endTime ?? item.endTime,
  }));
}

export function estimateLegDistanceKm(a?: POI, b?: POI): number | null {
  if (!a || !b) return null;
  return Number(haversineKm(a.coords, b.coords).toFixed(1));
}

// 内置热门城市示范点池（0 成本离线/无 Key 自动规划使用）
const BUILTIN_CITY_PACKS: Record<
  string,
  {
    country: string;
    spots: { zh: string; en: string; lat: number; lng: number; cat: POI['category']; tag: string; food?: boolean }[];
  }
> = {
  东京: {
    country: '日本',
    spots: [
      { zh: '浅草寺 & 仲见世通', en: 'Senso-ji Temple', lat: 35.7148, lng: 139.7967, cat: 'attraction', tag: '地标必去' },
      { zh: '涩谷 SKY 展望台', en: 'Shibuya Sky', lat: 35.6585, lng: 139.7022, cat: 'attraction', tag: '日落绝景' },
      { zh: '筑地场外市场海鲜丼', en: 'Tsukiji Outer Market', lat: 35.6655, lng: 139.7707, cat: 'food', tag: '本地口碑美食', food: true },
      { zh: '银座篝 鸡白汤拉面', en: 'Ginza Kagari Ramen', lat: 35.6716, lng: 139.7614, cat: 'food', tag: '米其林必比登', food: true },
      { zh: '新宿格拉斯丽酒店', en: 'Hotel Gracery Shinjuku', lat: 35.6955, lng: 139.7019, cat: 'hotel', tag: '交通零换乘' },
    ],
  },
  奈良: {
    country: '日本',
    spots: [
      { zh: '奈良公园 & 东大寺', en: 'Nara Park & Todai-ji', lat: 34.6851, lng: 135.8430, cat: 'attraction', tag: '小鹿与世界遗产' },
      { zh: '春日大社', en: 'Kasuga Taisha', lat: 34.6814, lng: 135.8484, cat: 'attraction', tag: '千盏石灯笼' },
      { zh: '志津香 奈良釜饭', en: 'Shizuka Kamameshi', lat: 34.6836, lng: 135.8332, cat: 'food', tag: '小红书高赞必吃', food: true },
    ],
  },
  神户: {
    country: '日本',
    spots: [
      { zh: '北野异人馆街', en: 'Kitano Ijinkan', lat: 34.7011, lng: 135.1897, cat: 'attraction', tag: '西洋复古建筑' },
      { zh: '神户港美利坚公园', en: 'Kobe Harborland', lat: 34.6815, lng: 135.1867, cat: 'attraction', tag: '海滨夜景' },
      { zh: 'Steakland 神户牛午市', en: 'Steakland Kobe', lat: 34.6939, lng: 135.1924, cat: 'food', tag: '高性价比和牛', food: true },
    ],
  },
  首尔: {
    country: '韩国',
    spots: [
      { zh: '景福宫 & 北村韩屋村', en: 'Gyeongbokgung Palace', lat: 37.5796, lng: 126.9770, cat: 'attraction', tag: '历史地标' },
      { zh: '圣水洞买手店与咖啡街', en: 'Seongsu-dong', lat: 37.5445, lng: 127.0560, cat: 'shop', tag: '潮流必逛' },
      { zh: '广藏市场绿豆煎饼', en: 'Gwangjang Market', lat: 37.5701, lng: 126.9996, cat: 'food', tag: 'Netflix/Naver高分', food: true },
      { zh: '明洞 L7 乐天酒店', en: 'L7 Myeongdong', lat: 37.5610, lng: 126.9863, cat: 'hotel', tag: '极致性价比' },
    ],
  },
  曼谷: {
    country: '泰国',
    spots: [
      { zh: '大皇宫 & 郑王庙', en: 'Wat Arun & Grand Palace', lat: 13.7437, lng: 100.4889, cat: 'attraction', tag: '湄南河轮渡必去' },
      { zh: '朱拉隆功大学美食街', en: 'Banthat Thong Road', lat: 13.7429, lng: 100.5232, cat: 'food', tag: '必比登云集', food: true },
      { zh: 'ICONSIAM 暹罗天地', en: 'ICONSIAM', lat: 13.7267, lng: 100.5105, cat: 'shop', tag: '室内水上市场·雨天友好' },
    ],
  },
};

function readByokLlmConfig(): { provider: string; apiKey: string; model: string } | null {
  try {
    const raw = localStorage.getItem('wayfarer_settings_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { llmProvider?: string; llmApiKey?: string; llmModel?: string };
    if (!parsed.llmApiKey?.trim()) return null;
    return {
      provider: parsed.llmProvider || 'gemini',
      apiKey: parsed.llmApiKey.trim(),
      model: parsed.llmModel || (parsed.llmProvider === 'deepseek' ? 'deepseek-chat' : parsed.llmProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.0-flash'),
    };
  } catch {
    return null;
  }
}

export interface GeneratedPlanOutput {
  trip: Trip;
  newPois: POI[];
  engineUsed: 'byok_llm' | 'local_smart_engine';
}

export async function generateSmartTripPlan(
  prefs: AIPlanPreferences,
  existingPois: POI[]
): Promise<GeneratedPlanOutput> {
  const byok = readByokLlmConfig();
  if (byok) {
    try {
      const llmRes = await tryGenerateViaByokLlm(prefs, byok);
      if (llmRes) return llmRes;
    } catch {
      // BYOK 调用失败或跨域限制时自动平滑降级到本地智能引擎，确保 100% 可用
    }
  }

  return generateViaLocalSmartEngine(prefs, existingPois);
}

async function tryGenerateViaByokLlm(
  prefs: AIPlanPreferences,
  cfg: { provider: string; apiKey: string; model: string }
): Promise<GeneratedPlanOutput | null> {
  const citySummary = prefs.cities.map((c) => `${c.name}${c.days}天`).join(' → ');
  const prompt = `你是资深旅行规划师。请为「${citySummary}」（${prefs.startDate}出发，${prefs.travelers}人，预算偏好：${prefs.budgetStyle}，兴趣：${prefs.interests.join('、')}）输出严格 JSON（不要 markdown 代码块），结构：
{"title":"行程标题","pois":[{"id":"poi-ai-1","city":"城市","country":"国家","category":"attraction|food|hotel|shop","zh":"中文名","en":"English Name","lat":35.0,"lng":135.0,"address":"地址","hours":"09:00-18:00","highlight":"推荐理由与必点菜/必看点","costJpy":2000}],"days":[{"dayIndex":0,"city":"城市","themeTitle":"主题","items":[{"startTime":"09:30","endTime":"11:30","poiId":"poi-ai-1","note":"贴士"}]}]}`;

  let text = '';
  if (cfg.provider === 'gemini') {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${cfg.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  } else {
    const endpoint =
      cfg.provider === 'deepseek'
        ? 'https://api.deepseek.com/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    text = data?.choices?.[0]?.message?.content ?? '';
  }

  if (!text) return null;
  const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(cleaned) as {
    title: string;
    pois: Array<{
      id: string;
      city: string;
      country: string;
      category: POI['category'];
      zh: string;
      en: string;
      lat: number;
      lng: number;
      address: string;
      hours: string;
      highlight: string;
      costJpy?: number;
    }>;
    days: Array<{
      dayIndex: number;
      city: string;
      themeTitle: string;
      items: Array<{ startTime: string; endTime: string; poiId: string; note?: string }>;
    }>;
  };

  const tripId = `trip-ai-${Date.now()}`;
  const newPois: POI[] = (parsed.pois || []).map((p, idx) => ({
    id: `${tripId}-${p.id || idx}`,
    city: p.city,
    country: p.country || '目的地',
    category: p.category || 'attraction',
    name: { zh: p.zh, en: p.en || p.zh },
    coords: { lat: Number(p.lat) || 35.0, lng: Number(p.lng) || 135.7 },
    address: p.address || p.city,
    images: ['https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800&q=80'],
    tags: ['AI 严选', ...prefs.interests.slice(0, 2)],
    isBookmarked: true,
    openingHoursText: p.hours || '09:00 - 18:00',
    closedDays: [],
    ratings: [{ platform: 'google', label: 'AI 口碑严选 4.6', score: 4.6, maxScore: 5, isLocalBias: true }],
    highlights: [p.highlight || '高口碑必去地标'],
    pitfallWarnings: ['出发前请核对当日最新营业状态'],
    foodInfo:
      p.category === 'food'
        ? {
            avgCostPerPerson: { amount: p.costJpy || 2200, currency: 'JPY' },
            avgQueueMinutes: 20,
            menu: [{ nameZh: '招牌推荐套餐', price: { amount: p.costJpy || 2200, currency: 'JPY' }, isSignature: true }],
            socialPosts: [],
          }
        : undefined,
  }));

  const idLookup = new Map((parsed.pois || []).map((p, idx) => [p.id, `${tripId}-${p.id || idx}`]));
  const totalDays = parsed.days.length;
  const days: TripDay[] = parsed.days.map((d, dIdx) => ({
    dayIndex: dIdx,
    date: addDaysIso(prefs.startDate, dIdx),
    city: d.city,
    themeTitle: d.themeTitle,
    items: d.items.map((it, iIdx) => ({
      id: `${tripId}-d${dIdx}-i${iIdx}`,
      dayIndex: dIdx,
      order: iIdx,
      startTime: it.startTime || '09:30',
      endTime: it.endTime || '11:30',
      poiId: idLookup.get(it.poiId) ?? newPois[0]?.id ?? '',
      note: it.note,
    })),
  }));

  const trip: Trip = {
    id: tripId,
    title: parsed.title || `${citySummary} AI 高性价比定制线`,
    startDate: prefs.startDate,
    endDate: addDaysIso(prefs.startDate, Math.max(0, totalDays - 1)),
    travelers: prefs.travelers,
    baseCurrency: 'CNY',
    localCurrency: 'JPY',
    preferences: prefs,
    intercityOptions: buildAutoIntercity(prefs.cities),
    recommendedHotelIds: newPois.filter((p) => p.category === 'hotel').map((p) => p.id),
    days,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  return { trip, newPois, engineUsed: 'byok_llm' };
}

function buildAutoIntercity(cities: { name: string; days: number }[]): IntercityOption[] {
  const list: IntercityOption[] = [];
  for (let i = 0; i < cities.length - 1; i++) {
    const from = cities[i].name;
    const to = cities[i + 1].name;
    list.push(
      {
        id: `ic-${i}-val`,
        fromCity: from,
        toCity: to,
        carrier: `${from} → ${to} 城际特快/高铁（性价比推荐）`,
        mode: 'train_hsr',
        durationMin: 95,
        priceRange: { min: { amount: 4200, currency: 'JPY' }, max: { amount: 6800, currency: 'JPY' } },
        badge: 'best_value',
        platforms: ['jr_east', 'trip', 'rome2rio', 'omio'],
      },
      {
        id: `ic-${i}-fast`,
        fromCity: from,
        toCity: to,
        carrier: `${from} → ${to} 新干线/直飞快线`,
        mode: 'train_hsr',
        durationMin: 55,
        priceRange: { min: { amount: 9800, currency: 'JPY' }, max: { amount: 14500, currency: 'JPY' } },
        badge: 'fastest',
        platforms: ['trip', 'google_flights', 'skyscanner'],
      }
    );
  }
  return list;
}

async function generateViaLocalSmartEngine(
  prefs: AIPlanPreferences,
  existingPois: POI[]
): Promise<GeneratedPlanOutput> {
  const tripId = `trip-smart-${Date.now()}`;
  const newPois: POI[] = [];
  const days: TripDay[] = [];
  let runningDayIndex = 0;

  for (const citySpec of prefs.cities) {
    const cityName = citySpec.name.trim();
    const matchedExisting = existingPois.filter((p) => p.city.includes(cityName) || cityName.includes(p.city));
    const cityPois: POI[] = [...matchedExisting];

    if (cityPois.length < 3) {
      const pack = BUILTIN_CITY_PACKS[cityName];
      if (pack) {
        pack.spots.forEach((s, idx) => {
          const poi: POI = {
            id: `${tripId}-${cityName}-${idx}`,
            city: cityName,
            country: pack.country,
            category: s.cat,
            name: { zh: s.zh, en: s.en },
            coords: { lat: s.lat, lng: s.lng },
            address: `${cityName} 核心片区`,
            images: ['https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=800&q=80'],
            tags: [s.tag, 'AI 顺路推荐'],
            isBookmarked: true,
            openingHoursText: s.cat === 'hotel' ? '入住 15:00 / 退房 11:00' : '09:30 - 20:30',
            closedDays: [],
            ratings: [
              { platform: 'google', label: 'Google 4.5', score: 4.5, maxScore: 5, isLocalBias: true },
              { platform: 'xiaohongshu', label: '小红书高口碑', badge: s.tag, isLocalBias: false },
            ],
            highlights: [`${s.tag}，地理位置顺路且口碑稳定`],
            pitfallWarnings: ['建议避开周末中午 12:00-13:30 高峰时段'],
            foodInfo: s.food
              ? {
                  avgCostPerPerson: { amount: 2100, currency: 'JPY' },
                  avgQueueMinutes: 20,
                  menu: [{ nameZh: '全网强推招牌菜', price: { amount: 1850, currency: 'JPY' }, isSignature: true }],
                  socialPosts: [],
                }
              : undefined,
            hotelInfo:
              s.cat === 'hotel'
                ? {
                    amenities: {
                      elevator: true,
                      laundry: true,
                      luggageStorage: true,
                      airConditioning: true,
                      nearestSubwayMeters: 300,
                      nearestSubwayName: `${cityName}中心站`,
                      checkInTime: '15:00',
                      checkOutTime: '11:00',
                    },
                    avgCommuteMinutes: 15,
                    smartTag: s.tag,
                    quotes: [
                      { platform: 'agoda', pricePerNight: { amount: 17800, currency: 'JPY' }, updatedAt: prefs.startDate },
                      { platform: 'booking', pricePerNight: { amount: 19200, currency: 'JPY' }, updatedAt: prefs.startDate },
                    ],
                  }
                : undefined,
          };
          newPois.push(poi);
          cityPois.push(poi);
        });
      } else {
        // 全球任意未知城市：通过免费 Nominatim 实时定位生成核心节点
        let baseCoords: GeoPoint = { lat: 35.6762, lng: 139.6503 };
        try {
          const geo = await searchGlobalPlace(cityName);
          if (geo[0]) baseCoords = { lat: geo[0].lat, lng: geo[0].lng };
        } catch {
          // 离线降级
        }
        const templates = [
          { suffix: '老城地标广场', cat: 'attraction' as const, dLat: 0, dLng: 0, tag: '城市必去' },
          { suffix: '本地必比登口碑餐厅', cat: 'food' as const, dLat: 0.008, dLng: 0.006, tag: '本地人强推' },
          { suffix: '中心地铁枢纽精选酒店', cat: 'hotel' as const, dLat: -0.006, dLng: 0.005, tag: '极致性价比' },
          { suffix: '特色文创买手与手信街', cat: 'shop' as const, dLat: 0.004, dLng: -0.007, tag: '雨天友好' },
        ];
        templates.forEach((t, idx) => {
          const poi: POI = {
            id: `${tripId}-geo-${cityName}-${idx}`,
            city: cityName,
            country: '全球探索',
            category: t.cat,
            name: { zh: `${cityName} · ${t.suffix}`, en: `${cityName} ${t.suffix}` },
            coords: { lat: baseCoords.lat + t.dLat, lng: baseCoords.lng + t.dLng },
            address: `${cityName} 市中心片区`,
            images: ['https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800&q=80'],
            tags: [t.tag, 'Nominatim 实时落点'],
            isBookmarked: true,
            openingHoursText: '09:00 - 21:00',
            closedDays: [],
            ratings: [{ platform: 'google', label: '推荐坐标 4.5', score: 4.5, maxScore: 5, isLocalBias: true }],
            highlights: [`已基于 ${cityName} 真实经纬度生成，可在行程台自由替换为具体店铺`],
            pitfallWarnings: ['建议点击详情页内的 Google Maps / 小红书直达按钮核对最新口碑'],
          };
          newPois.push(poi);
          cityPois.push(poi);
        });
      }
    }

    const indoorBackup = cityPois.find((p) => p.category === 'shop' || p.category === 'food');
    for (let d = 0; d < citySpec.days; d++) {
      const sliceSize = Math.max(2, Math.min(4, Math.ceil(cityPois.length / citySpec.days)));
      const dayPois: POI[] = [];
      for (let k = 0; k < sliceSize; k++) {
        dayPois.push(cityPois[(d * sliceSize + k) % cityPois.length]);
      }
      const slots = ['09:30', '12:00', '14:30', '18:00'];
      const rawItems: ItineraryItem[] = dayPois.map((p, idx) => ({
        id: `${tripId}-d${runningDayIndex}-i${idx}`,
        dayIndex: runningDayIndex,
        order: idx,
        startTime: slots[idx] ?? '19:30',
        endTime: slots[idx + 1] ?? '21:00',
        poiId: p.id,
        rainyDayBackupPoiId: p.category === 'attraction' ? indoorBackup?.id : undefined,
        note: p.category === 'food' ? '高口碑必吃站，建议错峰入座' : '按地理位置顺路排布',
      }));

      const poiMap = new Map(cityPois.map((p) => [p.id, p]));
      days.push({
        dayIndex: runningDayIndex,
        date: addDaysIso(prefs.startDate, runningDayIndex),
        city: cityName,
        themeTitle: `${cityName} 第 ${d + 1} 天 · 顺路精华与口碑美食`,
        items: optimizeDayItemsOrder(rawItems, poiMap),
      });
      runningDayIndex++;
    }
  }

  const label = prefs.cities.map((c) => `${c.name}${c.days}日`).join('+');
  const trip: Trip = {
    id: tripId,
    title: `${label} 高性价比口碑线`,
    startDate: prefs.startDate,
    endDate: addDaysIso(prefs.startDate, Math.max(0, runningDayIndex - 1)),
    travelers: prefs.travelers,
    baseCurrency: 'CNY',
    localCurrency: 'JPY',
    preferences: prefs,
    intercityOptions: buildAutoIntercity(prefs.cities),
    recommendedHotelIds: [...existingPois, ...newPois]
      .filter((p) => p.category === 'hotel')
      .slice(0, 4)
      .map((p) => p.id),
    days,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  return { trip, newPois, engineUsed: 'local_smart_engine' };
}
