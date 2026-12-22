import type { GeoPoint, POI } from '../types';
import { haversineKm } from './routeValidator';

export interface NearbyFoodSuggestion {
  id: string;
  nameZh: string;
  nameEn: string;
  distanceMeters: number;
  cuisineTag: string;
  ratingText: string;
  avgCostJpy: number;
  signatureDishes: string[];
  reviewSummary: string;
  coords: GeoPoint;
  existingPoiId?: string;
}

const overpassCache = new Map<string, NearbyFoodSuggestion[]>();

export async function fetchNearbyFoodRecommendations(
  center: GeoPoint,
  city: string,
  allPois: POI[]
): Promise<NearbyFoodSuggestion[]> {
  // 1. 先从本地已收录口碑美食库筛选（优先距离近或同城）
  const localFoods: NearbyFoodSuggestion[] = allPois
    .filter((p) => p.category === 'food')
    .map((p) => {
      const distM = Math.round(haversineKm(center, p.coords) * 1000);
      return {
        id: `local-${p.id}`,
        nameZh: p.name.zh,
        nameEn: p.name.en,
        distanceMeters: distM,
        cuisineTag: p.tags[0] || '口碑美食',
        ratingText: p.ratings[0]?.label || '高口碑 4.5',
        avgCostJpy: p.foodInfo?.avgCostPerPerson.amount ?? 1800,
        signatureDishes:
          p.foodInfo?.menu.slice(0, 2).map((m) => m.nameZh) ?? ['店内招牌套餐'],
        reviewSummary: p.highlights[0] || '本地与游客双重好评',
        coords: p.coords,
        existingPoiId: p.id,
      };
    })
    .filter((f) => f.distanceMeters <= 4500 || allPois.find((p) => p.id === f.existingPoiId)?.city === city)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 4);

  // 2. 尝试调用免费免 Key 的 OpenStreetMap Overpass API 获取 800m 内真实餐厅
  const cacheKey = `${center.lat.toFixed(3)},${center.lng.toFixed(3)}`;
  if (overpassCache.has(cacheKey)) {
    return mergeFoodLists(localFoods, overpassCache.get(cacheKey)!);
  }

  try {
    const query = `[out:json][timeout:6];(node["amenity"~"restaurant|cafe|fast_food"]["name"](around:800,${center.lat},${center.lng}););out 8;`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return localFoods;

    const json = (await res.json()) as {
      elements?: Array<{
        id: number;
        lat: number;
        lon: number;
        tags?: Record<string, string>;
      }>;
    };

    const osmList: NearbyFoodSuggestion[] = (json.elements ?? [])
      .filter((el) => el.tags?.name)
      .map((el) => {
        const name = el.tags?.['name:zh'] || el.tags?.name || '周边餐厅';
        const nameEn = el.tags?.['name:en'] || el.tags?.name || name;
        const cuisine = el.tags?.cuisine || (el.tags?.amenity === 'cafe' ? '咖啡轻食' : '地道餐馆');
        const distM = Math.round(haversineKm(center, { lat: el.lat, lng: el.lon }) * 1000);
        return {
          id: `osm-food-${el.id}`,
          nameZh: name,
          nameEn,
          distanceMeters: distM,
          cuisineTag: cuisine.replace(/;/g, ' · '),
          ratingText: 'OSM 实景周边餐厅',
          avgCostJpy: el.tags?.amenity === 'cafe' ? 950 : 1800,
          signatureDishes: [el.tags?.amenity === 'cafe' ? '手冲咖啡 / 甜点' : '当日主厨推荐菜'],
          reviewSummary: `距当前地点约 ${distM} 米，步行 ${Math.max(1, Math.round(distM / 75))} 分钟可达`,
          coords: { lat: el.lat, lng: el.lon },
        };
      })
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .slice(0, 5);

    overpassCache.set(cacheKey, osmList);
    return mergeFoodLists(localFoods, osmList);
  } catch {
    return localFoods;
  }
}

function mergeFoodLists(
  local: NearbyFoodSuggestion[],
  osm: NearbyFoodSuggestion[]
): NearbyFoodSuggestion[] {
  const seen = new Set(local.map((x) => x.nameZh.toLowerCase()));
  const merged = [...local];
  for (const item of osm) {
    if (!seen.has(item.nameZh.toLowerCase())) {
      seen.add(item.nameZh.toLowerCase());
      merged.push(item);
    }
  }
  return merged.slice(0, 6);
}

export function buildPoiFromNearbyFood(item: NearbyFoodSuggestion, city: string): POI {
  return {
    id: `poi-food-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    city,
    country: '探索目的地',
    category: 'food',
    name: { zh: item.nameZh, en: item.nameEn },
    coords: item.coords,
    address: `${city} 周边约 ${item.distanceMeters}m`,
    images: ['https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800&q=80'],
    tags: [item.cuisineTag, '附近美食推荐'],
    isBookmarked: true,
    openingHoursText: '11:00 - 21:30（建议到店前核对）',
    closedDays: [],
    ratings: [{ platform: 'google', label: item.ratingText, score: 4.4, maxScore: 5, isLocalBias: true }],
    highlights: [item.reviewSummary],
    pitfallWarnings: ['热门时段建议提前 15 分钟到达'],
    foodInfo: {
      avgCostPerPerson: { amount: item.avgCostJpy, currency: 'JPY' },
      avgQueueMinutes: 15,
      menu: item.signatureDishes.map((dish) => ({
        nameZh: dish,
        price: { amount: Math.round(item.avgCostJpy * 0.8), currency: 'JPY' },
        isSignature: true,
      })),
      socialPosts: [],
    },
  };
}
