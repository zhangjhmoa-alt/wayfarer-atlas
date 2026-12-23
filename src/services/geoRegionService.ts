import type { GeoPoint, MapLayerStyle } from '../types';
import { haversineKm } from './routeValidator';

const PI = Math.PI;
const A = 6378245.0;
const EE = 0.00669342162296594323;

/** 判断坐标是否位于中国大陆（不含港澳台与海外）粗略包围盒 */
export function isInsideChinaMainland(lat: number, lng: number): boolean {
  if (lng < 73.5 || lng > 135.1 || lat < 18.1 || lat > 53.6) return false;
  // 排除台湾本岛区域
  if (lng >= 119.5 && lng <= 122.2 && lat >= 21.8 && lat <= 25.4) return false;
  return true;
}

function transformLat(x: number, y: number): number {
  let ret =
    -100.0 +
    2.0 * x +
    3.0 * y +
    0.2 * y * y +
    0.1 * x * y +
    0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * PI) + 40.0 * Math.sin((y / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * PI) + 320 * Math.sin((y * PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret =
    300.0 +
    x +
    2.0 * y +
    0.1 * x * x +
    0.1 * x * y +
    0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * PI) + 40.0 * Math.sin((x / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * PI) + 300.0 * Math.sin((x / 30.0) * PI)) * 2.0) / 3.0;
  return ret;
}

/** WGS-84 (GPS/OSM) -> GCJ-02 (高德/腾讯火星坐标) */
export function wgs84ToGcj02(pt: GeoPoint): GeoPoint {
  if (!isInsideChinaMainland(pt.lat, pt.lng)) return pt;
  let dLat = transformLat(pt.lng - 105.0, pt.lat - 35.0);
  let dLng = transformLng(pt.lng - 105.0, pt.lat - 35.0);
  const radLat = (pt.lat / 180.0) * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((A * (1 - EE)) / (magic * sqrtMagic)) * PI);
  dLng = (dLng * 180.0) / ((A / sqrtMagic) * Math.cos(radLat) * PI);
  return { lat: Number((pt.lat + dLat).toFixed(6)), lng: Number((pt.lng + dLng).toFixed(6)) };
}

/** GCJ-02 -> WGS-84 迭代反算（误差 < 0.5 米） */
export function gcj02ToWgs84(pt: GeoPoint): GeoPoint {
  if (!isInsideChinaMainland(pt.lat, pt.lng)) return pt;
  const g = wgs84ToGcj02(pt);
  const dLat = g.lat - pt.lat;
  const dLng = g.lng - pt.lng;
  return { lat: Number((pt.lat - dLat).toFixed(6)), lng: Number((pt.lng - dLng).toFixed(6)) };
}

export function toDisplayLatLng(pt: GeoPoint, usesGcj02: boolean): [number, number] {
  const c = usesGcj02 ? wgs84ToGcj02(pt) : pt;
  return [c.lat, c.lng];
}

export function fromDisplayLatLng(lat: number, lng: number, usesGcj02: boolean): GeoPoint {
  const raw = { lat, lng };
  return usesGcj02 ? gcj02ToWgs84(raw) : raw;
}

export interface TileLayerMeta {
  url: string;
  labelUrl?: string;
  subdomains?: string;
  attribution: string;
  label: string;
  usesGcj02: boolean;
  muted?: boolean;
  maxNativeZoom: number;
  fallbackTo: MapLayerStyle;
}

export const TILE_LAYERS: Record<MapLayerStyle, TileLayerMeta> = {
  standard: {
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png',
    subdomains: 'abcd',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    label: '全球极速底图',
    usesGcj02: false,
    muted: true,
    maxNativeZoom: 19,
    fallbackTo: 'china_gaode',
  },
  china_gaode: {
    url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=2&style=8&x={x}&y={y}&z={z}',
    subdomains: '1234',
    attribution: '&copy; 高德地图 (GCJ-02 自动纠偏)',
    label: '中国大陆高清',
    usesGcj02: true,
    muted: true,
    maxNativeZoom: 18,
    fallbackTo: 'standard',
  },
  terrain: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    label: 'OSM 街道',
    usesGcj02: false,
    muted: true,
    maxNativeZoom: 19,
    fallbackTo: 'china_gaode',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    labelUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri World Imagery',
    label: '卫星实景',
    usesGcj02: false,
    muted: false,
    maxNativeZoom: 17,
    fallbackTo: 'standard',
  },
  dark: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    labelUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri Dark Canvas',
    label: '暗夜极简',
    usesGcj02: false,
    muted: false,
    maxNativeZoom: 16,
    fallbackTo: 'standard',
  },
};

/** 生成两点之间的平滑二次贝塞尔曲线（适用于渡轮、缆车、飞机等特色交通单点直连/弧线导入） */
export function buildCurvedArc(a: GeoPoint, b: GeoPoint, segments = 18): [number, number][] {
  const midLat = (a.lat + b.lat) / 2;
  const midLng = (a.lng + b.lng) / 2;
  const dx = b.lng - a.lng;
  const dy = b.lat - a.lat;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const offset = Math.min(0.25, dist * 0.22);
  const ctrlLat = midLat + (dx >= 0 ? offset : -offset) * 0.65;
  const ctrlLng = midLng - (dy >= 0 ? offset : -offset) * 0.65;

  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const inv = 1 - t;
    const lat = inv * inv * a.lat + 2 * inv * t * ctrlLat + t * t * b.lat;
    const lng = inv * inv * a.lng + 2 * inv * t * ctrlLng + t * t * b.lng;
    pts.push([lat, lng]);
  }
  return pts;
}

export interface SmartPlaceHit {
  placeId: string;
  shortName: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  distanceKm?: number;
  sourceLabel: string;
  placeType?: string;
}

function readAmapKey(): string {
  try {
    const raw = localStorage.getItem('wayfarer_settings_v1');
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { amapApiKey?: string };
    return parsed.amapApiKey?.trim() || '';
  } catch {
    return '';
  }
}

/** 去重算法：移除同名同城或距离 < 120 米的重复搜索结果 */
export function deduplicateSearchHits(hits: SmartPlaceHit[]): SmartPlaceHit[] {
  const unique: SmartPlaceHit[] = [];
  for (const h of hits) {
    const normName = h.shortName.trim().toLowerCase();
    const dup = unique.some((u) => {
      const sameName = u.shortName.trim().toLowerCase() === normName;
      const close = haversineKm({ lat: u.lat, lng: u.lng }, { lat: h.lat, lng: h.lng }) < 0.12;
      return (sameName && u.city === h.city) || (sameName && close);
    });
    if (!dup) unique.push(h);
  }
  return unique;
}

const CROSS_LANG_ALIASES: Record<string, string[]> = {
  京都站: ['京都駅', 'Kyoto Station'],
  大阪站: ['大阪駅', 'Osaka Station'],
  新大阪站: ['新大阪駅', 'Shin-Osaka Station'],
  难波站: ['難波駅', 'Namba Station'],
  梅田站: ['梅田駅', 'Umeda Station'],
  关西机场: ['関西国際空港', 'Kansai International Airport'],
  关西国际机场: ['関西国際空港', 'Kansai International Airport'],
  清水寺: ['清水寺', 'Kiyomizu-dera'],
  伏见稻荷: ['伏見稲荷大社', 'Fushimi Inari'],
  东京站: ['東京駅', 'Tokyo Station'],
  新宿站: ['新宿駅', 'Shinjuku Station'],
  涩谷站: ['渋谷駅', 'Shibuya Station'],
  成田机场: ['成田国際空港', 'Narita Airport'],
  羽田机场: ['羽田空港', 'Haneda Airport'],
  双子塔: ['Petronas Twin Towers', 'KLCC'],
  吉隆坡中央车站: ['KL Sentral', 'Kuala Lumpur Sentral'],
  黑风洞: ['Batu Caves'],
  茨厂街: ['Petaling Street'],
};

function expandSearchQueries(raw: string, refCenter?: GeoPoint): string[] {
  const q = raw.trim();
  const list = [q];
  for (const [k, aliases] of Object.entries(CROSS_LANG_ALIASES)) {
    if (q.includes(k)) {
      list.push(...aliases);
    }
  }
  const nearJapan =
    refCenter && refCenter.lat >= 24 && refCenter.lat <= 46 && refCenter.lng >= 122 && refCenter.lng <= 146;
  if (nearJapan && q.endsWith('站') && !list.some((x) => x.endsWith('駅'))) {
    list.push(q.slice(0, -1) + '駅');
  }
  return Array.from(new Set(list)).slice(0, 2);
}

function mapOsmPlaceType(cls?: string, type?: string): string {
  const c = (cls || '').toLowerCase();
  const t = (type || '').toLowerCase();
  if (c === 'railway' || t.includes('station') || t === 'subway_entrance') return '车站';
  if (c === 'aeroway' || t === 'aerodrome') return '机场';
  if (c === 'tourism' || t === 'attraction' || t === 'museum' || t === 'temple') return '景点';
  if (t === 'restaurant' || t === 'cafe' || t === 'fast_food' || t === 'food_court') return '美食';
  if (t === 'hotel' || t === 'hostel' || t === 'guest_house') return '酒店';
  if (c === 'shop' || t === 'mall' || t === 'department_store') return '购物';
  if (t === 'hospital' || t === 'clinic') return '医院';
  if (c === 'highway') return '道路';
  if (c === 'waterway' || t === 'river') return '水系';
  return '地点';
}

export interface SmartSearchOptions {
  signal?: AbortSignal;
  scope?: 'trip_nearby' | 'global';
  tripCities?: string[];
}

/** 全球与中国大陆智能地点搜索（支持跨语言别名、本行程附近优先排序、AbortSignal 取消与去重） */
export async function searchSmartPlace(
  query: string,
  refCenter?: GeoPoint,
  options?: SmartSearchOptions
): Promise<SmartPlaceHit[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const signal = options?.signal;
  const scope = options?.scope ?? 'trip_nearby';
  const tripCities = (options?.tripCities ?? []).map((c) => c.toLowerCase());

  const amapKey = readAmapKey();
  const looksChina =
    /[一-龥]/.test(trimmed) &&
    (refCenter ? isInsideChinaMainland(refCenter.lat, refCenter.lng) : true);

  // 1. 尝试 BYOK 高德 Web API
  if (amapKey && looksChina) {
    try {
      const url = `https://restapi.amap.com/v3/place/text?key=${encodeURIComponent(amapKey)}&keywords=${encodeURIComponent(trimmed)}&offset=8&page=1&extensions=base`;
      const res = await fetch(url, { signal });
      if (res.ok) {
        const json = (await res.json()) as {
          status?: string;
          pois?: Array<{
            id: string;
            name: string;
            type?: string;
            cityname?: string;
            adname?: string;
            address?: string | string[];
            location?: string;
          }>;
        };
        if (json.status === '1' && Array.isArray(json.pois) && json.pois.length > 0) {
          const hits: SmartPlaceHit[] = json.pois
            .filter((p) => p.location && p.location.includes(','))
            .map((p) => {
              const [lngStr, latStr] = p.location!.split(',');
              const wgs = gcj02ToWgs84({ lat: Number(latStr), lng: Number(lngStr) });
              const addr = Array.isArray(p.address) ? p.address.join(' ') : p.address || '';
              const rawType = (p.type || '').split(';')[0] || '地点';
              return {
                placeId: `amap-${p.id}`,
                shortName: p.name,
                city: p.cityname || p.adname || '中国大陆',
                address: `${p.cityname || ''}${p.adname || ''} ${addr}`.trim(),
                lat: wgs.lat,
                lng: wgs.lng,
                distanceKm: refCenter
                  ? Number(haversineKm(refCenter, wgs).toFixed(1))
                  : undefined,
                sourceLabel: '高德实时',
                placeType: rawType,
              };
            });
          return deduplicateSearchHits(hits);
        }
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
    }
  }

  // 2. 免 Key 全球 Nominatim 搜索（支持中日英别名扩展 + 本行程 viewbox 偏置 + 类型标注）
  const expandedQueries = expandSearchQueries(trimmed, refCenter);
  const viewboxParam =
    scope === 'trip_nearby' && refCenter
      ? `&viewbox=${(refCenter.lng - 1.6).toFixed(4)},${(refCenter.lat + 1.4).toFixed(4)},${(refCenter.lng + 1.6).toFixed(4)},${(refCenter.lat - 1.4).toFixed(4)}`
      : '';

  const rawLists = await Promise.all(
    expandedQueries.map(async (qItem) => {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&accept-language=zh-CN,ja,en${viewboxParam}&q=${encodeURIComponent(qItem)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' }, signal });
      if (!res.ok) return [];
      return (await res.json()) as Array<{
        place_id: number;
        display_name: string;
        name?: string;
        class?: string;
        type?: string;
        lat: string;
        lon: string;
        address?: {
          city?: string;
          town?: string;
          county?: string;
          state?: string;
          country?: string;
          road?: string;
        };
      }>;
    })
  );

  const flat = rawLists.flat();
  const wantsStation = /站|駅|station/i.test(trimmed);

  const scored = flat.map((item) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    const city =
      item.address?.city ||
      item.address?.town ||
      item.address?.county ||
      item.address?.state ||
      item.address?.country ||
      '';
    const placeType = mapOsmPlaceType(item.class, item.type);
    const dist = refCenter ? Number(haversineKm(refCenter, { lat, lng }).toFixed(1)) : undefined;

    let score = 0;
    const shortName = item.name || item.display_name.split(',')[0];
    if (expandedQueries.some((eq) => shortName.toLowerCase() === eq.toLowerCase())) score += 50;
    if (wantsStation && placeType === '车站') score += 45;
    if (wantsStation && (placeType === '道路' || placeType === '水系' || placeType === '医院')) score -= 35;
    if (tripCities.some((tc) => city.toLowerCase().includes(tc) || item.display_name.toLowerCase().includes(tc))) {
      score += 35;
    }
    if (dist !== undefined) {
      if (dist <= 30) score += 35;
      else if (dist <= 120) score += 20;
      else if (dist > 600 && scope === 'trip_nearby') score -= 30;
    }

    const hit: SmartPlaceHit = {
      placeId: `osm-${item.place_id}`,
      shortName,
      city,
      address: item.display_name,
      lat,
      lng,
      distanceKm: dist,
      sourceLabel: 'OpenStreetMap',
      placeType,
    };
    return { hit, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return deduplicateSearchHits(scored.map((s) => s.hit));
}
