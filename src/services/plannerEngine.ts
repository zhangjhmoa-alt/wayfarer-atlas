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

export function getDefaultFutureDate(offsetDays = 14): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseClockToMin(hhmm?: string): number {
  if (!hhmm || !hhmm.includes(':')) return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/** 强制由 endTime - startTime 实时公式计算停留分钟数，杜绝手写矛盾 */
export function calcDurationMinutes(startTime: string, endTime: string): number {
  const start = parseClockToMin(startTime);
  const end = parseClockToMin(endTime);
  if (end > start) return end - start;
  if (end < start && start > 0 && end > 0) return end + 24 * 60 - start;
  return 60;
}

/** 严格餐次时间窗校验：早餐 06:30-10:30、午餐 11:00-14:30、晚餐 17:00-21:30 */
export function resolveMealSlotByTime(startTime: string): 'breakfast' | 'lunch' | 'dinner' | undefined {
  const m = parseClockToMin(startTime);
  if (m >= 390 && m <= 630) return 'breakfast';
  if (m >= 660 && m <= 870) return 'lunch';
  if (m >= 1020 && m <= 1290) return 'dinner';
  return undefined;
}

export function normalizeItineraryItem(item: ItineraryItem): ItineraryItem {
  const durationMin = calcDurationMinutes(item.startTime, item.endTime);
  const validatedMeal = item.mealSlot ? resolveMealSlotByTime(item.startTime) : undefined;
  return {
    ...item,
    durationMin,
    mealSlot: validatedMeal,
  };
}

export interface DayScheduleConflict {
  itemId: string;
  type: 'time_overlap' | 'meal_window' | 'tight_transit';
  message: string;
}

export function detectDayScheduleConflicts(day: TripDay, poiMap: Map<string, POI>): DayScheduleConflict[] {
  const conflicts: DayScheduleConflict[] = [];
  const sorted = [...day.items].sort((a, b) => a.order - b.order);

  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];
    const endM = parseClockToMin(cur.endTime);

    if (cur.mealSlot) {
      const valid = resolveMealSlotByTime(cur.startTime);
      if (valid !== cur.mealSlot) {
        conflicts.push({
          itemId: cur.id,
          type: 'meal_window',
          message: `餐次时间窗异常：${cur.startTime} 不在对应正餐时段（早 06:30-10:30 / 午 11:00-14:30 / 晚 17:00-21:30）`,
        });
      }
    }

    if (i < sorted.length - 1) {
      const next = sorted[i + 1];
      const nextStartM = parseClockToMin(next.startTime);
      if (endM > nextStartM) {
        conflicts.push({
          itemId: next.id,
          type: 'time_overlap',
          message: `时间重叠：上一站结束于 ${cur.endTime}，但本站开始于 ${next.startTime}`,
        });
      } else {
        const gapMin = nextStartM - endM;
        const p1 = poiMap.get(cur.poiId);
        const p2 = poiMap.get(next.poiId);
        if (p1 && p2) {
          const km = haversineKm(p1.coords, p2.coords);
          const minNeeded = Math.round(km * 4 + 8);
          if (km >= 2.5 && gapMin < minNeeded) {
            conflicts.push({
              itemId: next.id,
              type: 'tight_transit',
              message: `衔接偏紧：两站直线约 ${km.toFixed(1)} km，预留仅 ${gapMin} 分钟（建议 ≥ ${minNeeded} 分钟）`,
            });
          }
        }
      }
    }
  }
  return conflicts;
}

export interface DayAuditResult {
  closedConflicts: { itemId: string; poiName: string; closedNote: string }[];
  scheduleConflicts: DayScheduleConflict[];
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
    scheduleConflicts: detectDayScheduleConflicts(day, poiMap),
    totalDistanceKm,
    optimizedDistanceKm,
    canOptimizeOrder: day.items.length >= 3 && totalDistanceKm - optimizedDistanceKm >= 0.4,
  };
}

/** 顺路重排当日非餐次景点，锚定餐次时间窗（杜绝把午餐移到晚间或把晚餐移到中午），并用公式实时重算 durationMin */
export function optimizeDayItemsOrder(items: ItineraryItem[], poiMap: Map<string, POI>): ItineraryItem[] {
  if (items.length <= 2) {
    return items.map((it, idx) => normalizeItineraryItem({ ...it, order: idx }));
  }

  const mealIndices = new Set<number>();
  const nonMealSlots: number[] = [];
  const nonMealItems: ItineraryItem[] = [];

  items.forEach((it, idx) => {
    if (it.mealSlot) {
      mealIndices.add(idx);
    } else {
      nonMealSlots.push(idx);
      nonMealItems.push(it);
    }
  });

  if (nonMealItems.length <= 1) {
    return items.map((it, idx) => normalizeItineraryItem({ ...it, order: idx }));
  }

  const remaining = [...nonMealItems];
  const orderedNonMeals: ItineraryItem[] = [remaining.shift()!];

  while (remaining.length > 0) {
    const lastPoi = poiMap.get(orderedNonMeals[orderedNonMeals.length - 1].poiId);
    if (!lastPoi) {
      orderedNonMeals.push(remaining.shift()!);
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
    orderedNonMeals.push(remaining.splice(bestIdx, 1)[0]);
  }

  const baseTimes = items.map((i) => ({ startTime: i.startTime, endTime: i.endTime }));
  const merged: ItineraryItem[] = [...items];
  nonMealSlots.forEach((slotIdx, i) => {
    merged[slotIdx] = orderedNonMeals[i];
  });

  return merged.map((item, idx) => {
    const startTime = mealIndices.has(idx) ? item.startTime : baseTimes[idx]?.startTime ?? item.startTime;
    const endTime = mealIndices.has(idx) ? item.endTime : baseTimes[idx]?.endTime ?? item.endTime;
    return normalizeItineraryItem({
      ...item,
      order: idx,
      startTime,
      endTime,
    });
  });
}


export function formatMinToClock(totalMin: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, Math.round(totalMin)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** 一键自动顺延当日排期：消除时间重叠与过紧衔接，保持每站停留时长不变 */
export function autoShiftDaySchedule(
  items: ItineraryItem[],
  poiMap: Map<string, POI>
): ItineraryItem[] {
  if (items.length <= 1) {
    return items.map((it, idx) => normalizeItineraryItem({ ...it, order: idx }));
  }
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const result: ItineraryItem[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const cur = sorted[i];
    const dur = calcDurationMinutes(cur.startTime, cur.endTime);
    if (i === 0) {
      result.push(normalizeItineraryItem({ ...cur, order: 0 }));
      continue;
    }
    const prev = result[i - 1];
    const prevEnd = parseClockToMin(prev.endTime);
    const curStart = parseClockToMin(cur.startTime);
    const p1 = poiMap.get(prev.poiId);
    const p2 = poiMap.get(cur.poiId);
    const km = p1 && p2 ? haversineKm(p1.coords, p2.coords) : 0;
    const minBuffer = km >= 2.5 ? Math.round(km * 4 + 10) : 15;

    if (curStart < prevEnd + minBuffer) {
      const shiftedStart = Math.min(22 * 60, prevEnd + minBuffer);
      const shiftedEnd = Math.min(23 * 60 + 45, shiftedStart + dur);
      result.push(
        normalizeItineraryItem({
          ...cur,
          order: i,
          startTime: formatMinToClock(shiftedStart),
          endTime: formatMinToClock(shiftedEnd),
        })
      );
    } else {
      result.push(normalizeItineraryItem({ ...cur, order: i }));
    }
  }
  return result;
}

export interface TripBudgetEstimate {
  totalCny: number;
  hotelCny: number;
  foodCny: number;
  attractionCny: number;
  transitCny: number;
}

/** 按当前汇率估算行程总花销（住宿 + 餐饮 + 门票 + 市内交通） */
export function estimateTripBudgetCny(
  trip: Trip,
  allPois: POI[],
  jpyToCny = 0.048
): TripBudgetEstimate {
  const poiMap = new Map(allPois.map((p) => [p.id, p]));
  const travelers = Math.max(1, trip.travelers || 1);
  const rooms = Math.max(1, Math.ceil(travelers / 2));

  let hotelCny = 0;
  let foodCny = 0;
  let attractionCny = 0;
  let transitCny = 0;

  const toCny = (amount: number, currency?: string) => {
    if (!currency || currency === 'CNY') return amount;
    if (currency === 'JPY') return amount * jpyToCny;
    if (currency === 'USD') return amount * 7.25;
    if (currency === 'EUR') return amount * 7.85;
    if (currency === 'KRW') return amount * 0.0053;
    return amount * jpyToCny;
  };

  trip.days.forEach((day, idx) => {
    // 住宿按前 N-1 晚估算（若仅 1 天则不计住宿或按 0 晚）
    if (idx < Math.max(1, trip.days.length - 1)) {
      const chosenHotelId =
        trip.selectedCityHotels?.[day.city] ?? trip.cityHotelChoices?.[day.city]?.[0];
      const hotelPoi = chosenHotelId ? poiMap.get(chosenHotelId) : undefined;
      const quote = hotelPoi?.hotelInfo?.quotes?.[0]?.pricePerNight;
      if (quote) {
        hotelCny += toCny(quote.amount, quote.currency) * rooms;
      } else {
        hotelCny += 750 * rooms;
      }
    }

    // 市内交通每日估算
    transitCny += 65 * travelers;

    day.items.forEach((item) => {
      if (item.estimatedCostCny && item.estimatedCostCny > 0) {
        foodCny += item.estimatedCostCny;
        return;
      }
      const poi = poiMap.get(item.poiId);
      if (!poi) return;
      if (poi.category === 'food' && poi.foodInfo?.avgCostPerPerson) {
        foodCny +=
          toCny(poi.foodInfo.avgCostPerPerson.amount, poi.foodInfo.avgCostPerPerson.currency) *
          travelers;
      } else if (poi.category === 'attraction' && poi.attractionInfo?.ticketPrice) {
        attractionCny +=
          toCny(poi.attractionInfo.ticketPrice.amount, poi.attractionInfo.ticketPrice.currency) *
          travelers;
      }
    });
  });

  const rHotel = Math.round(hotelCny);
  const rFood = Math.round(foodCny);
  const rAttr = Math.round(attractionCny);
  const rTransit = Math.round(transitCny);
  return {
    totalCny: rHotel + rFood + rAttr + rTransit,
    hotelCny: rHotel,
    foodCny: rFood,
    attractionCny: rAttr,
    transitCny: rTransit,
  };
}

export function estimateLegDistanceKm(a?: POI, b?: POI): number | null {
  if (!a || !b) return null;
  return Number(haversineKm(a.coords, b.coords).toFixed(1));
}

interface CitySpotSeed {
  zh: string;
  en: string;
  lat: number;
  lng: number;
  cat: POI['category'];
  tag: string;
  costJpy?: number;
  signature?: string;
}

// 升级版城市核心地标 + 3 选美食 + 3 选酒店池（覆盖核心地标与溢出备选池）
const BUILTIN_CITY_PACKS: Record<string, { country: string; spots: CitySpotSeed[] }> = {
  东京: {
    country: '日本',
    spots: [
      { zh: '浅草寺 & 仲见世通', en: 'Senso-ji Temple', lat: 35.7148, lng: 139.7967, cat: 'attraction', tag: '经典必去地标' },
      { zh: '涩谷 SKY 展望台', en: 'Shibuya Sky', lat: 35.6585, lng: 139.7022, cat: 'attraction', tag: '日落绝景机位' },
      { zh: '明治神宫 & 原宿表参道', en: 'Meiji Jingu Shrine', lat: 35.6764, lng: 139.6993, cat: 'attraction', tag: '都市森林神社' },
      { zh: '东京塔 & 芝公园', en: 'Tokyo Tower', lat: 35.6586, lng: 139.7454, cat: 'attraction', tag: '经典夜景地标' },
      { zh: 'teamLab Planets 丰洲', en: 'teamLab Planets', lat: 35.6491, lng: 139.7898, cat: 'attraction', tag: '沉浸式艺术展·雨天友好' },
      { zh: '上野公园 & 东京国立博物馆', en: 'Ueno Park', lat: 35.7153, lng: 139.7745, cat: 'attraction', tag: '文化艺术备选' },
      { zh: '筑地场外市场海鲜丼', en: 'Tsukiji Outer Market', lat: 35.6655, lng: 139.7707, cat: 'food', tag: '本地口碑早餐', costJpy: 2400, signature: '海胆金枪鱼三色丼' },
      { zh: '银座篝 鸡白汤拉面', en: 'Ginza Kagari Ramen', lat: 35.6716, lng: 139.7614, cat: 'food', tag: '米其林必比登', costJpy: 1600, signature: '松露鸡白汤荞麦面' },
      { zh: '叙叙苑 晴空塔景烧肉', en: 'Jojoen Yakiniku', lat: 35.7101, lng: 139.8107, cat: 'food', tag: '午市超高性价比', costJpy: 3800, signature: '午市和牛拼盘定食' },
      { zh: '浅草今半 百年寿喜烧', en: 'Asakusa Imahan', lat: 35.7128, lng: 139.7932, cat: 'food', tag: '百年老铺必吃', costJpy: 6800, signature: '特上黑毛和牛寿喜烧' },
      { zh: '新宿格拉斯丽酒店', en: 'Hotel Gracery Shinjuku', lat: 35.6955, lng: 139.7019, cat: 'hotel', tag: '交通枢纽零换乘', costJpy: 21000 },
      { zh: '浅草东武酒店', en: 'Asakusa Tobu Hotel', lat: 35.7119, lng: 139.7975, cat: 'hotel', tag: '超高性价比首选', costJpy: 15800 },
      { zh: '银座三井花园普米尔', en: 'Mitsui Garden Ginza Premier', lat: 35.6675, lng: 139.7634, cat: 'hotel', tag: '轻奢高空塔景', costJpy: 34000 },
    ],
  },
  京都: {
    country: '日本',
    spots: [
      { zh: '清水寺 & 二年坂三年坂', en: 'Kiyomizu-dera Temple', lat: 34.9949, lng: 135.7850, cat: 'attraction', tag: '世界遗产必去' },
      { zh: '伏见稻荷大社千本鸟居', en: 'Fushimi Inari Taisha', lat: 34.9671, lng: 135.7727, cat: 'attraction', tag: '24h开放地标' },
      { zh: '岚山竹林 & 渡月桥', en: 'Arashiyama Bamboo Grove', lat: 35.0170, lng: 135.6713, cat: 'attraction', tag: '自然山水精华' },
      { zh: '金阁寺（鹿苑寺）', en: 'Kinkaku-ji', lat: 35.0394, lng: 135.7292, cat: 'attraction', tag: '经典金箔阁楼' },
      { zh: '祇园花见小路 & 鸭川', en: 'Gion & Kamogawa', lat: 35.0037, lng: 135.7750, cat: 'attraction', tag: '傍晚散步绝佳' },
      { zh: '永观堂 / 南禅寺', en: 'Nanzen-ji Temple', lat: 35.0112, lng: 135.7937, cat: 'attraction', tag: '小众清幽备选' },
      { zh: '京都胜牛 炸牛排', en: 'Gyukatsu Kyoto Katsugyu', lat: 35.0038, lng: 135.7690, cat: 'food', tag: '本地人常去', costJpy: 2100, signature: '半熟沙朗炸牛排定食' },
      { zh: '弘烧肉 先斗町店', en: 'Yakiniku Hiro Pontocho', lat: 35.0063, lng: 135.7711, cat: 'food', tag: '鸭川夜景和牛', costJpy: 5200, signature: '京之肉厚切拼盘' },
      { zh: '中村藤吉 京都站抹茶', en: 'Nakamura Tokichi', lat: 34.9858, lng: 135.7588, cat: 'food', tag: '宇治抹茶名店', costJpy: 1500, signature: '生茶果冻抹茶芭菲' },
      { zh: '京都站格兰比亚大酒店', en: 'Hotel Granvia Kyoto', lat: 34.9856, lng: 135.7595, cat: 'hotel', tag: '车站上盖零步行', costJpy: 24000 },
      { zh: '四条河原町 Sequence 酒店', en: 'sequence KYOTO GOJO', lat: 34.9963, lng: 135.7597, cat: 'hotel', tag: '设计感高性价比', costJpy: 14500 },
      { zh: '京都柏悦 / 东山精品町屋', en: 'Higashiyama Boutique Machiya', lat: 34.9990, lng: 135.7805, cat: 'hotel', tag: '轻奢古韵体验', costJpy: 46000 },
    ],
  },
  大阪: {
    country: '日本',
    spots: [
      { zh: '大阪城天守阁', en: 'Osaka Castle', lat: 34.6873, lng: 135.5262, cat: 'attraction', tag: '历史地标必去' },
      { zh: '道顿堀 & 心斋桥筋', en: 'Dotonbori & Shinsaibashi', lat: 34.6687, lng: 135.5013, cat: 'attraction', tag: '美食夜景核心' },
      { zh: '梅田蓝天大厦空中庭园', en: 'Umeda Sky Building', lat: 34.7052, lng: 135.4897, cat: 'attraction', tag: '360° 城市夜景' },
      { zh: '日本环球影城 USJ', en: 'Universal Studios Japan', lat: 34.6654, lng: 135.4323, cat: 'attraction', tag: '全天主题乐园' },
      { zh: '通天阁 & 新世界', en: 'Tsutenkaku & Shinsekai', lat: 34.6525, lng: 135.5063, cat: 'attraction', tag: '昭和复古备选' },
      { zh: '蟹道乐 道顿堀本店', en: 'Kani Doraku Honten', lat: 34.6689, lng: 135.5019, cat: 'food', tag: '招牌帝王蟹怀石', costJpy: 5500, signature: '午市松叶蟹全宴' },
      { zh: '美津之 大阪烧', en: 'Mizuno Okonomiyaki', lat: 34.6684, lng: 135.5028, cat: 'food', tag: '米其林必比登', costJpy: 1700, signature: '山药泥海鲜大阪烧' },
      { zh: '黑门市场现烤和牛海鲜', en: 'Kuromon Ichiba Market', lat: 34.6655, lng: 135.5065, cat: 'food', tag: '逛吃必打卡', costJpy: 2600, signature: '现烤帆立贝 + 神户牛串' },
      { zh: '难波十字酒店 Cross Hotel', en: 'Cross Hotel Osaka', lat: 34.6698, lng: 135.5011, cat: 'hotel', tag: '道顿堀步行1分钟', costJpy: 22500 },
      { zh: '心斋桥相铁 Fresa Inn', en: 'Sotetsu Fresa Inn Shinsaibashi', lat: 34.6744, lng: 135.5022, cat: 'hotel', tag: '极致性价比', costJpy: 12800 },
      { zh: '大阪康莱德酒店', en: 'Conrad Osaka', lat: 34.6937, lng: 135.4937, cat: 'hotel', tag: '云端轻奢全景', costJpy: 52000 },
    ],
  },
  奈良: {
    country: '日本',
    spots: [
      { zh: '奈良公园 & 东大寺', en: 'Nara Park & Todai-ji', lat: 34.6851, lng: 135.8430, cat: 'attraction', tag: '小鹿与世界遗产' },
      { zh: '春日大社', en: 'Kasuga Taisha', lat: 34.6814, lng: 135.8484, cat: 'attraction', tag: '千盏石灯笼' },
      { zh: '若草山日落草坪', en: 'Mount Wakakusa', lat: 34.6911, lng: 135.8536, cat: 'attraction', tag: '绝美俯瞰备选' },
      { zh: '志津香 奈良釜饭', en: 'Shizuka Kamameshi', lat: 34.6836, lng: 135.8332, cat: 'food', tag: '小红书高赞必吃', costJpy: 1900, signature: '奈良七种釜饭' },
      { zh: '中谷堂 现捣艾草麻薯', en: 'Nakatanidou Mochi', lat: 34.6816, lng: 135.8294, cat: 'food', tag: '高速捣麻薯名店', costJpy: 600, signature: '热乎红豆艾草麻薯' },
      { zh: '面闘庵 福袋乌冬面', en: 'Mentouan Udon', lat: 34.6812, lng: 135.8299, cat: 'food', tag: '网红创意乌冬', costJpy: 1300, signature: '豆皮福袋乌冬面' },
      { zh: '奈良 JW 万豪酒店', en: 'JW Marriott Nara', lat: 34.6850, lng: 135.8050, cat: 'hotel', tag: '轻奢度假首选', costJpy: 38000 },
      { zh: '近铁奈良站前皮亚扎酒店', en: 'Piazza Hotel Nara', lat: 34.6810, lng: 135.8185, cat: 'hotel', tag: '交通便利性价比', costJpy: 13500 },
      { zh: '奈良百年历史饭店 Nara Hotel', en: 'Nara Hotel', lat: 34.6801, lng: 135.8336, cat: 'hotel', tag: '皇室复古风', costJpy: 29000 },
    ],
  },
  首尔: {
    country: '韩国',
    spots: [
      { zh: '景福宫 & 北村韩屋村', en: 'Gyeongbokgung Palace', lat: 37.5796, lng: 126.9770, cat: 'attraction', tag: '历史地标必去' },
      { zh: '圣水洞买手店与咖啡街', en: 'Seongsu-dong', lat: 37.5445, lng: 127.0560, cat: 'shop', tag: '潮流必逛' },
      { zh: 'N 首尔塔南山夜景', en: 'N Seoul Tower', lat: 37.5512, lng: 126.9882, cat: 'attraction', tag: '浪漫夜景地标' },
      { zh: '汉南洞设计师街区', en: 'Hannam-dong', lat: 37.5347, lng: 127.0025, cat: 'shop', tag: '时髦备选街区' },
      { zh: '广藏市场绿豆煎饼', en: 'Gwangjang Market', lat: 37.5701, lng: 126.9996, cat: 'food', tag: 'Netflix/Naver高分', costJpy: 1400, signature: '生拌牛肉 + 绿豆煎饼' },
      { zh: '土俗村参鸡汤', en: 'Tosokchon Samgyetang', lat: 37.5776, lng: 126.9715, cat: 'food', tag: '景福宫旁老字号', costJpy: 2100, signature: '乌骨鸡人参鸡汤' },
      { zh: '陈玉华一只鸡', en: 'Jin Ok-hwa Dakhanmari', lat: 37.5705, lng: 127.0059, cat: 'food', tag: '东大门必吃排队长龙', costJpy: 1800, signature: '蒜香鸡汤锅 + 年糕' },
      { zh: '明洞 L7 乐天酒店', en: 'L7 Myeongdong', lat: 37.5610, lng: 126.9863, cat: 'hotel', tag: '极致性价比', costJpy: 16500 },
      { zh: '弘大 RYSE 傲途格精选', en: 'RYSE Autograph Collection', lat: 37.5540, lng: 126.9207, cat: 'hotel', tag: '潮流夜生活中心', costJpy: 24500 },
      { zh: '首尔四季酒店', en: 'Four Seasons Seoul', lat: 37.5706, lng: 126.9754, cat: 'hotel', tag: '顶级轻奢体验', costJpy: 58000 },
    ],
  },
};

function readByokLlmConfig(): { provider: string; apiKey: string; model: string; baseUrl?: string; authHeader?: 'bearer' | 'x-api-key' } | null {
  try {
    const raw = localStorage.getItem('wayfarer_settings_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      llmProvider?: string;
      llmApiKey?: string;
      llmModel?: string;
      llmBaseUrl?: string;
      llmAuthHeader?: 'bearer' | 'x-api-key';
    };
    if (!parsed.llmApiKey?.trim()) return null;
    const p = parsed.llmProvider || 'deepseek';
    const defaultModelMap: Record<string, string> = {
      gemini: 'gemini-2.0-flash',
      deepseek: 'deepseek-chat',
      qwen: 'qwen-plus',
      zhipu: 'glm-4-flash',
      openai: 'gpt-4o-mini',
      openrouter: 'google/gemini-2.0-flash-001',
      custom: 'gpt-4o-mini',
    };
    return {
      provider: p,
      apiKey: parsed.llmApiKey.trim(),
      model: parsed.llmModel?.trim() || defaultModelMap[p] || 'deepseek-chat',
      baseUrl: parsed.llmBaseUrl?.trim() || undefined,
      authHeader: parsed.llmAuthHeader || 'bearer',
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
      // BYOK 异常时自动平滑降级到本地双阶段智能引擎
    }
  }

  return generateViaLocalSmartEngine(prefs, existingPois);
}

async function tryGenerateViaByokLlm(
  prefs: AIPlanPreferences,
  cfg: { provider: string; apiKey: string; model: string; baseUrl?: string; authHeader?: 'bearer' | 'x-api-key' }
): Promise<GeneratedPlanOutput | null> {
  const citySummary = prefs.cities.map((c) => `${c.name}${c.days}天`).join(' → ');
  const constraintText = [prefs.budgetCapCny ? `总预算上限约¥${prefs.budgetCapCny}` : '', prefs.pace ? `节奏:${prefs.pace}` : '', prefs.mobility ? `出行约束:${prefs.mobility}` : ''].filter(Boolean).join('，');
  const prompt = `你是资深双阶段旅行规划师。请为「${citySummary}」（${prefs.startDate}出发，${prefs.travelers}人，预算偏好：${prefs.budgetStyle}${constraintText ? `，${constraintText}` : ''}，兴趣：${prefs.interests.join('、')}）完成两阶段编排并输出严格 JSON（不要 markdown 代码块）：
1) 尽量覆盖每城核心必去地标，放不进正日程的优质景点放入 backupPoiIds；
2) 每顿正餐提供 3 个可选餐厅 ID（alternativePoiIds）；
3) 每座城市提供 3 个不同档次的可选酒店（category="hotel"）。
JSON 结构：
{"title":"行程标题","pois":[{"id":"p1","city":"城市","country":"国家","category":"attraction|food|hotel|shop","zh":"中文名","en":"English Name","lat":35.0,"lng":135.0,"address":"地址","hours":"09:00-18:00","highlight":"推荐理由","costJpy":2000}],"backupPoiIds":["p9"],"days":[{"dayIndex":0,"city":"城市","themeTitle":"主题","items":[{"startTime":"09:30","endTime":"11:30","poiId":"p1","mealSlot":"lunch","alternativePoiIds":["p2","p3","p4"],"note":"贴士"}]}]}`;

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
    const endpointMap: Record<string, string> = {
      deepseek: 'https://api.deepseek.com/v1/chat/completions',
      qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      zhipu: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      openai: 'https://api.openai.com/v1/chat/completions',
      openrouter: 'https://openrouter.ai/api/v1/chat/completions',
      custom: (() => {
        const u = (cfg.baseUrl || '').trim().replace(/\/+$/, '');
        if (!u) return 'https://api.openai.com/v1/chat/completions';
        if (u.endsWith('/chat/completions')) return u;
        if (u.endsWith('/v1') || u.endsWith('/v4')) return `${u}/chat/completions`;
        return `${u}/v1/chat/completions`;
      })(),
    };
    const endpoint = endpointMap[cfg.provider] || cfg.baseUrl || 'https://api.openai.com/v1/chat/completions';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers:
        cfg.authHeader === 'x-api-key'
          ? { 'Content-Type': 'application/json', 'x-api-key': cfg.apiKey }
          : { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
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
    backupPoiIds?: string[];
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
      items: Array<{
        startTime: string;
        endTime: string;
        poiId: string;
        mealSlot?: 'lunch' | 'dinner';
        alternativePoiIds?: string[];
        note?: string;
      }>;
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
    tags: ['AI 双阶段严选', ...prefs.interests.slice(0, 2)],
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
    hotelInfo:
      p.category === 'hotel'
        ? {
            amenities: {
              elevator: true,
              laundry: true,
              luggageStorage: true,
              airConditioning: true,
              nearestSubwayMeters: 320,
              nearestSubwayName: `${p.city}中心站`,
              checkInTime: '15:00',
              checkOutTime: '11:00',
            },
            avgCommuteMinutes: 15,
            smartTag: 'AI 3选精选',
            quotes: [{ platform: 'agoda', pricePerNight: { amount: p.costJpy || 19000, currency: 'JPY' }, updatedAt: prefs.startDate }],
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
    items: d.items.map((it, iIdx) =>
      normalizeItineraryItem({
        id: `${tripId}-d${dIdx}-i${iIdx}`,
        dayIndex: dIdx,
        order: iIdx,
        startTime: it.startTime || '09:30',
        endTime: it.endTime || '11:30',
        poiId: idLookup.get(it.poiId) ?? newPois[0]?.id ?? '',
        mealSlot: it.mealSlot,
        alternativePoiIds: it.alternativePoiIds
          ?.map((rawId) => idLookup.get(rawId))
          .filter((x): x is string => Boolean(x)),
        note: it.note,
      })
    ),
  }));

  const cityHotelChoices: Record<string, string[]> = {};
  const selectedCityHotels: Record<string, string> = {};
  newPois
    .filter((p) => p.category === 'hotel')
    .forEach((h) => {
      if (!cityHotelChoices[h.city]) cityHotelChoices[h.city] = [];
      if (cityHotelChoices[h.city].length < 3) cityHotelChoices[h.city].push(h.id);
      if (!selectedCityHotels[h.city]) selectedCityHotels[h.city] = h.id;
    });

  const backupAttractionIds = (parsed.backupPoiIds ?? [])
    .map((rawId) => idLookup.get(rawId))
    .filter((x): x is string => Boolean(x));

  const trip: Trip = {
    id: tripId,
    title: parsed.title || `${citySummary} AI 双阶段定制线`,
    startDate: prefs.startDate,
    endDate: addDaysIso(prefs.startDate, Math.max(0, totalDays - 1)),
    travelers: prefs.travelers,
    baseCurrency: 'CNY',
    localCurrency: 'JPY',
    preferences: prefs,
    intercityOptions: buildAutoIntercity(prefs.cities),
    recommendedHotelIds: newPois.filter((p) => p.category === 'hotel').map((p) => p.id),
    backupAttractionIds,
    cityHotelChoices,
    selectedCityHotels,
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
  const backupAttractionIds: string[] = [];
  const cityHotelChoices: Record<string, string[]> = {};
  const selectedCityHotels: Record<string, string> = {};
  let runningDayIndex = 0;

  for (const citySpec of prefs.cities) {
    const cityName = citySpec.name.trim();
    const matchedExisting = existingPois.filter(
      (p) => p.city.includes(cityName) || cityName.includes(p.city)
    );
    const cityPois: POI[] = [...matchedExisting];

    const pack = BUILTIN_CITY_PACKS[cityName];
    if (pack) {
      pack.spots.forEach((s, idx) => {
        if (cityPois.some((ep) => ep.name.zh === s.zh)) return;
        const poi: POI = {
          id: `${tripId}-${cityName}-${idx}`,
          city: cityName,
          country: pack.country,
          category: s.cat,
          name: { zh: s.zh, en: s.en },
          coords: { lat: s.lat, lng: s.lng },
          address: `${cityName} 核心片区`,
          images: ['https://images.unsplash.com/photo-1503899036084-c55cdd92da26?w=800&q=80'],
          tags: [s.tag, '双阶段AI严选'],
          isBookmarked: true,
          openingHoursText: s.cat === 'hotel' ? '入住 15:00 / 退房 11:00' : '09:30 - 20:30',
          closedDays: [],
          ratings: [
            { platform: 'google', label: 'Google 4.6', score: 4.6, maxScore: 5, isLocalBias: true },
            { platform: 'xiaohongshu', label: '小红书高口碑', badge: s.tag, isLocalBias: false },
          ],
          highlights: [`${s.tag}，地理位置顺路且口碑稳定`],
          pitfallWarnings: ['建议避开周末中午 12:00-13:30 高峰时段'],
          foodInfo:
            s.cat === 'food'
              ? {
                  avgCostPerPerson: { amount: s.costJpy || 2100, currency: 'JPY' },
                  avgQueueMinutes: 20,
                  menu: [
                    {
                      nameZh: s.signature || '全网强推招牌菜',
                      price: { amount: s.costJpy || 1850, currency: 'JPY' },
                      isSignature: true,
                    },
                  ],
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
                    nearestSubwayMeters: 280,
                    nearestSubwayName: `${cityName}中心站`,
                    checkInTime: '15:00',
                    checkOutTime: '11:00',
                  },
                  avgCommuteMinutes: 14,
                  smartTag: s.tag,
                  quotes: [
                    { platform: 'agoda', pricePerNight: { amount: s.costJpy || 17800, currency: 'JPY' }, updatedAt: prefs.startDate },
                    { platform: 'booking', pricePerNight: { amount: Math.round((s.costJpy || 17800) * 1.08), currency: 'JPY' }, updatedAt: prefs.startDate },
                  ],
                }
              : undefined,
        };
        newPois.push(poi);
        cityPois.push(poi);
      });
    } else if (cityPois.length < 4) {
      // 全球任意城市：实时定位 + 生成核心地标、3家备选餐厅、3家备选酒店
      let baseCoords: GeoPoint = { lat: 35.6762, lng: 139.6503 };
      try {
        const geo = await searchGlobalPlace(cityName);
        if (geo[0]) baseCoords = { lat: geo[0].lat, lng: geo[0].lng };
      } catch {
        // 离线降级
      }
      const templates: CitySpotSeed[] = [
        { zh: `${cityName} 老城核心地标`, en: `${cityName} Old Town`, lat: baseCoords.lat, lng: baseCoords.lng, cat: 'attraction', tag: '必去核心' },
        { zh: `${cityName} 艺术博物馆`, en: `${cityName} Museum`, lat: baseCoords.lat + 0.009, lng: baseCoords.lng + 0.005, cat: 'attraction', tag: '文化地标' },
        { zh: `${cityName} 城市全景展望点`, en: `${cityName} Viewpoint`, lat: baseCoords.lat - 0.007, lng: baseCoords.lng + 0.008, cat: 'attraction', tag: '日落备选' },
        { zh: `${cityName} 本地必比登风味馆`, en: `${cityName} Local Bistro`, lat: baseCoords.lat + 0.004, lng: baseCoords.lng - 0.005, cat: 'food', tag: '本地口碑', costJpy: 1900, signature: '当地招牌主菜' },
        { zh: `${cityName} 老街人气小吃集市`, en: `${cityName} Food Market`, lat: baseCoords.lat - 0.004, lng: baseCoords.lng - 0.004, cat: 'food', tag: '平价高分', costJpy: 1200, signature: '必吃街头小吃拼盘' },
        { zh: `${cityName} 主厨景致餐厅`, en: `${cityName} View Restaurant`, lat: baseCoords.lat + 0.006, lng: baseCoords.lng + 0.009, cat: 'food', tag: '品质正餐', costJpy: 4200, signature: '主厨晚市套餐' },
        { zh: `${cityName} 中心枢纽商务酒店`, en: `${cityName} Central Hotel`, lat: baseCoords.lat - 0.005, lng: baseCoords.lng + 0.004, cat: 'hotel', tag: '交通零换乘', costJpy: 19000 },
        { zh: `${cityName} 精选设计民宿酒店`, en: `${cityName} Boutique Inn`, lat: baseCoords.lat + 0.003, lng: baseCoords.lng - 0.008, cat: 'hotel', tag: '高性价比', costJpy: 13000 },
        { zh: `${cityName} 地标轻奢五星酒店`, en: `${cityName} Grand Luxury`, lat: baseCoords.lat + 0.01, lng: baseCoords.lng - 0.002, cat: 'hotel', tag: '轻奢体验', costJpy: 42000 },
      ];
      templates.forEach((t, idx) => {
        const poi: POI = {
          id: `${tripId}-geo-${cityName}-${idx}`,
          city: cityName,
          country: '全球探索',
          category: t.cat,
          name: { zh: t.zh, en: t.en },
          coords: { lat: t.lat, lng: t.lng },
          address: `${cityName} 市中心片区`,
          images: ['https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800&q=80'],
          tags: [t.tag, 'Nominatim 实时落点'],
          isBookmarked: true,
          openingHoursText: t.cat === 'hotel' ? '入住 15:00 / 退房 11:00' : '09:30 - 21:00',
          closedDays: [],
          ratings: [{ platform: 'google', label: '推荐坐标 4.5', score: 4.5, maxScore: 5, isLocalBias: true }],
          highlights: [`已基于 ${cityName} 真实经纬度生成`],
          pitfallWarnings: ['出发前可在详情页核对实时营业时间'],
          foodInfo:
            t.cat === 'food'
              ? {
                  avgCostPerPerson: { amount: t.costJpy || 1800, currency: 'JPY' },
                  avgQueueMinutes: 15,
                  menu: [{ nameZh: t.signature || '招牌套餐', price: { amount: t.costJpy || 1800, currency: 'JPY' }, isSignature: true }],
                  socialPosts: [],
                }
              : undefined,
          hotelInfo:
            t.cat === 'hotel'
              ? {
                  amenities: {
                    elevator: true,
                    laundry: true,
                    luggageStorage: true,
                    airConditioning: true,
                    nearestSubwayMeters: 300,
                    nearestSubwayName: `${cityName}地铁站`,
                    checkInTime: '15:00',
                    checkOutTime: '11:00',
                  },
                  avgCommuteMinutes: 15,
                  smartTag: t.tag,
                  quotes: [{ platform: 'agoda', pricePerNight: { amount: t.costJpy || 18000, currency: 'JPY' }, updatedAt: prefs.startDate }],
                }
              : undefined,
        };
        newPois.push(poi);
        cityPois.push(poi);
      });
    }

    // 阶段 1：分离景点、餐厅、酒店（每城 3 选酒店）
    const attractions = cityPois.filter((p) => p.category === 'attraction' || p.category === 'shop');
    const foods = cityPois.filter((p) => p.category === 'food');
    const hotels = cityPois.filter((p) => p.category === 'hotel');

    if (hotels.length > 0) {
      const sortedHotels = [...hotels].sort((a, b) => {
        const pa = a.hotelInfo?.quotes[0]?.pricePerNight.amount ?? 18000;
        const pb = b.hotelInfo?.quotes[0]?.pricePerNight.amount ?? 18000;
        if (prefs.budgetStyle === 'luxury') return pb - pa;
        if (prefs.budgetStyle === 'budget' || (prefs.budgetCapCny && prefs.budgetCapCny < 8000)) {
          return pa - pb;
        }
        return 0;
      });
      cityHotelChoices[cityName] = sortedHotels.slice(0, 3).map((h) => h.id);
      selectedCityHotels[cityName] = sortedHotels[0].id;
    }

    const foodOptionIds = foods.slice(0, 3).map((f) => f.id);
    const indoorBackup = cityPois.find((p) => p.category === 'shop' || p.category === 'food');
    const usedAttractionIds = new Set<string>();

    // 阶段 2：按天编排（响应节奏 relaxed/balanced/packed 与体力约束）
    const pace = prefs.pace ?? 'balanced';
    const morningStart = pace === 'relaxed' ? '10:00' : pace === 'packed' ? '08:30' : '09:30';
    const morningEnd = pace === 'relaxed' ? '11:45' : pace === 'packed' ? '11:15' : '11:45';
    const mobilityHint =
      prefs.mobility === 'less_walking'
        ? ' · 少步行/无障碍友好，优先电梯出口'
        : prefs.mobility === 'family_elderly'
        ? ' · 亲子/老人友好，节奏舒缓'
        : prefs.mobility === 'taxi_first'
        ? ' · 建议点对点打车直达省力'
        : '';

    let attrCursor = 0;
    for (let d = 0; d < citySpec.days; d++) {
      const rawItems: ItineraryItem[] = [];
      const dayAttr1 = attractions[attrCursor % Math.max(1, attractions.length)];
      if (dayAttr1) {
        usedAttractionIds.add(dayAttr1.id);
        attrCursor++;
        rawItems.push({
          id: `${tripId}-d${runningDayIndex}-i0`,
          dayIndex: runningDayIndex,
          order: 0,
          startTime: morningStart,
          endTime: morningEnd,
          durationMin: calcDurationMinutes(morningStart, morningEnd),
          poiId: dayAttr1.id,
          rainyDayBackupPoiId: indoorBackup?.id,
          note: `上午核心地标，避开正午高峰${mobilityHint}`,
        });
      }

      if (foods.length > 0) {
        const lunchPoi = foods[d % foods.length];
        rawItems.push({
          id: `${tripId}-d${runningDayIndex}-lunch`,
          dayIndex: runningDayIndex,
          order: 1,
          startTime: '12:15',
          endTime: '13:45',
          durationMin: calcDurationMinutes('12:15', '13:45'),
          poiId: lunchPoi.id,
          mealSlot: 'lunch',
          alternativePoiIds: foodOptionIds,
          note: '午餐已配备 3 家口碑备选，可点击卡片一键切换',
        });
      }

      const dayAttr2 = attractions[attrCursor % Math.max(1, attractions.length)];
      if (dayAttr2 && dayAttr2.id !== dayAttr1?.id) {
        usedAttractionIds.add(dayAttr2.id);
        attrCursor++;
        rawItems.push({
          id: `${tripId}-d${runningDayIndex}-i2`,
          dayIndex: runningDayIndex,
          order: 2,
          startTime: '14:30',
          endTime: '17:30',
          durationMin: calcDurationMinutes('14:30', '17:30'),
          poiId: dayAttr2.id,
          rainyDayBackupPoiId: indoorBackup?.id,
          note: '下午顺路片区游览',
        });
      }

      if (pace === 'packed' && attractions.length >= 3) {
        const dayAttr3 = attractions[attrCursor % attractions.length];
        if (dayAttr3 && dayAttr3.id !== dayAttr1?.id && dayAttr3.id !== dayAttr2?.id) {
          usedAttractionIds.add(dayAttr3.id);
          attrCursor++;
          rawItems.push({
            id: `${tripId}-d${runningDayIndex}-i2b`,
            dayIndex: runningDayIndex,
            order: 3,
            startTime: '17:45',
            endTime: '18:45',
            durationMin: calcDurationMinutes('17:45', '18:45'),
            poiId: dayAttr3.id,
            rainyDayBackupPoiId: indoorBackup?.id,
            note: `特种兵加站：傍晚顺路打卡${mobilityHint}`,
          });
        }
      }

      if (foods.length > 0) {
        const dinnerStart = pace === 'packed' ? '19:15' : '18:30';
        const dinnerEnd = pace === 'packed' ? '20:45' : '20:15';
        const dinnerPoi = foods[(d + 1) % foods.length];
        rawItems.push({
          id: `${tripId}-d${runningDayIndex}-dinner`,
          dayIndex: runningDayIndex,
          order: rawItems.length,
          startTime: dinnerStart,
          endTime: dinnerEnd,
          durationMin: calcDurationMinutes(dinnerStart, dinnerEnd),
          poiId: dinnerPoi.id,
          mealSlot: 'dinner',
          alternativePoiIds: foodOptionIds,
          note: '晚餐已配备 3 家精选备选，支持自由切换',
        });
      }

      const poiMap = new Map(cityPois.map((p) => [p.id, p]));
      days.push({
        dayIndex: runningDayIndex,
        date: addDaysIso(prefs.startDate, runningDayIndex),
        city: cityName,
        themeTitle: `${cityName} 第 ${d + 1} 天 · 核心地标与 3 选美食`,
        items: optimizeDayItemsOrder(rawItems, poiMap),
      });
      runningDayIndex++;
    }

    // 溢出核心地标全部进入「备选景点池」
    attractions.forEach((a) => {
      if (!usedAttractionIds.has(a.id) && !backupAttractionIds.includes(a.id)) {
        backupAttractionIds.push(a.id);
      }
    });
  }

  const label = prefs.cities.map((c) => `${c.name}${c.days}日`).join('+');
  const trip: Trip = {
    id: tripId,
    title: `${label} 双阶段严选行程`,
    startDate: prefs.startDate,
    endDate: addDaysIso(prefs.startDate, Math.max(0, runningDayIndex - 1)),
    travelers: prefs.travelers,
    baseCurrency: 'CNY',
    localCurrency: 'JPY',
    preferences: prefs,
    intercityOptions: buildAutoIntercity(prefs.cities),
    recommendedHotelIds: Object.values(cityHotelChoices).flat(),
    backupAttractionIds,
    cityHotelChoices,
    selectedCityHotels,
    days,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  return { trip, newPois, engineUsed: 'local_smart_engine' };
}
