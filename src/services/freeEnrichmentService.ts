import type { GeoPoint, POI, PoiCategory } from '../types';

export interface DailyWeatherForecast {
  date: string;
  tempMin: number;
  tempMax: number;
  precipProbMax: number;
  weatherCode: number;
  summaryZh: string;
  isRainyRisk: boolean;
}

export interface WeatherForecastResult {
  days: DailyWeatherForecast[];
  sourceLabel: string;
  updatedAt: string;
}

export interface WikiEnrichmentResult {
  title: string;
  extract: string;
  thumbnailUrl?: string;
  pageUrl?: string;
  lang: 'zh' | 'en';
  sourceLabel: string;
}

const WEATHER_CACHE_PREFIX = 'wa_meteo_v4_';
const WIKI_CACHE_PREFIX = 'wa_wiki_v4_';
const OVERPASS_CACHE_PREFIX = 'wa_overpass_v4_';

function describeWmoCode(code: number): string {
  if (code === 0) return '晴朗';
  if (code <= 3) return '多云';
  if (code === 45 || code === 48) return '有雾';
  if (code >= 51 && code <= 57) return '毛毛雨';
  if (code >= 61 && code <= 67) return '降雨';
  if (code >= 71 && code <= 77) return '降雪';
  if (code >= 80 && code <= 82) return '阵雨';
  if (code >= 95) return '雷阵雨';
  return '阴/多云';
}

/** Open-Meteo 免费免 Key 实时天气与未来 7 天降水概率 */
export async function fetchOpenMeteoForecast(
  coords: GeoPoint,
  signal?: AbortSignal
): Promise<WeatherForecastResult | null> {
  const cacheKey = `${WEATHER_CACHE_PREFIX}${coords.lat.toFixed(2)}_${coords.lng.toFixed(2)}`;
  try {
    const cachedRaw = sessionStorage.getItem(cacheKey);
    if (cachedRaw) {
      const parsed = JSON.parse(cachedRaw) as WeatherForecastResult & { ts: number };
      if (Date.now() - parsed.ts < 1000 * 60 * 30) {
        return {
          days: parsed.days,
          sourceLabel: parsed.sourceLabel,
          updatedAt: parsed.updatedAt,
        };
      }
    }
  } catch {
    // 忽略缓存读取失败
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat.toFixed(4)}&longitude=${coords.lng.toFixed(4)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`;
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      daily?: {
        time?: string[];
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
      };
    };
    const dates = data.daily?.time ?? [];
    if (!dates.length) return null;

    const days: DailyWeatherForecast[] = dates.map((date, idx) => {
      const code = data.daily?.weather_code?.[idx] ?? 2;
      const prob = data.daily?.precipitation_probability_max?.[idx] ?? 0;
      const min = Math.round(data.daily?.temperature_2m_min?.[idx] ?? 18);
      const max = Math.round(data.daily?.temperature_2m_max?.[idx] ?? 26);
      return {
        date,
        tempMin: min,
        tempMax: max,
        precipProbMax: prob,
        weatherCode: code,
        summaryZh: describeWmoCode(code),
        isRainyRisk: prob >= 50 || (code >= 51 && code <= 99),
      };
    });

    const updatedAt = new Date().toTimeString().slice(0, 5);
    const result: WeatherForecastResult = {
      days,
      sourceLabel: 'Open-Meteo 实时天气',
      updatedAt,
    };
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ ...result, ts: Date.now() }));
    } catch {
      // 忽略
    }
    return result;
  } catch {
    return null;
  }
}

/** Wikipedia / Wikimedia REST API 免费实景图与简介（zh 优先，自动回退 en） */
export async function fetchWikiLandmarkSummary(
  titleZh: string,
  titleEn?: string,
  signal?: AbortSignal
): Promise<WikiEnrichmentResult | null> {
  const key = `${WIKI_CACHE_PREFIX}${titleZh}_${titleEn ?? ''}`;
  try {
    const cached = sessionStorage.getItem(key);
    if (cached) return JSON.parse(cached) as WikiEnrichmentResult;
  } catch {
    // 忽略
  }

  const tryLang = async (lang: 'zh' | 'en', title: string): Promise<WikiEnrichmentResult | null> => {
    const clean = title.trim();
    if (!clean) return null;
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(clean)}`;
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      title?: string;
      extract?: string;
      thumbnail?: { source?: string };
      content_urls?: { desktop?: { page?: string } };
      type?: string;
    };
    if (json.type === 'disambiguation' || !json.extract) return null;
    return {
      title: json.title || clean,
      extract: json.extract,
      thumbnailUrl: json.thumbnail?.source,
      pageUrl: json.content_urls?.desktop?.page,
      lang,
      sourceLabel: lang === 'zh' ? '维基百科中文 (Wikimedia)' : 'Wikipedia EN (Wikimedia)',
    };
  };

  try {
    const zh = await tryLang('zh', titleZh);
    const result = zh ?? (titleEn ? await tryLang('en', titleEn) : null);
    if (result) {
      try {
        sessionStorage.setItem(key, JSON.stringify(result));
      } catch {
        // 忽略
      }
    }
    return result;
  } catch {
    return null;
  }
}

interface OverpassElement {
  id: number;
  type: 'node' | 'way';
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function classifyOverpassCategory(tags: Record<string, string>): PoiCategory {
  if (tags.tourism === 'hotel' || tags.tourism === 'hostel' || tags.tourism === 'guest_house') {
    return 'hotel';
  }
  if (tags.amenity === 'restaurant' || tags.amenity === 'cafe' || tags.amenity === 'fast_food') {
    return 'food';
  }
  if (tags.shop) {
    return 'shop';
  }
  return 'attraction';
}

/** OpenStreetMap Overpass API 免费实时查询当前视野周边 POI 与实时营业时间 */
export async function fetchOverpassNearbyPois(
  center: GeoPoint,
  radiusMeters = 1200,
  cityHint = '周边区域',
  countryHint = '',
  signal?: AbortSignal
): Promise<POI[]> {
  const cacheKey = `${OVERPASS_CACHE_PREFIX}${center.lat.toFixed(3)}_${center.lng.toFixed(3)}_${radiusMeters}`;
  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as { ts: number; pois: POI[] };
      if (Date.now() - parsed.ts < 1000 * 60 * 10) return parsed.pois;
    }
  } catch {
    // 忽略
  }

  const query = `[out:json][timeout:10];
(
  node["tourism"~"attraction|museum|viewpoint|hotel"]["name"](around:${radiusMeters},${center.lat},${center.lng});
  node["amenity"~"restaurant|cafe"]["name"](around:${radiusMeters},${center.lat},${center.lng});
  node["shop"~"mall|department_store"]["name"](around:${radiusMeters},${center.lat},${center.lng});
);
out body 24;`;

  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: `data=${encodeURIComponent(query)}`,
    signal,
  });
  if (!res.ok) throw new Error('Overpass 实时接口响应异常');

  const data = (await res.json()) as { elements?: OverpassElement[] };
  const nowStr = new Date().toTimeString().slice(0, 5);
  const seenNames = new Set<string>();
  const pois: POI[] = [];

  for (const el of data.elements ?? []) {
    const tags = el.tags ?? {};
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    const nameZh = tags['name:zh'] || tags['name:zh-Hans'] || tags.name || '';
    const nameEn = tags['name:en'] || tags.int_name || tags.name || nameZh;
    if (!lat || !lng || !nameZh || seenNames.has(nameZh.toLowerCase())) continue;
    seenNames.add(nameZh.toLowerCase());

    const category = classifyOverpassCategory(tags);
    const addr =
      [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ') ||
      tags['addr:full'] ||
      `${cityHint}周边`;

    pois.push({
      id: `osm-live-${el.id}`,
      city: tags['addr:city'] || cityHint,
      country: countryHint || '当地',
      category,
      name: {
        zh: nameZh,
        en: nameEn,
        local: tags.name !== nameZh ? tags.name : undefined,
      },
      coords: { lat, lng },
      address: addr,
      images: [],
      tags: [
        'OSM 实时刷新',
        tags.cuisine ? `风味:${tags.cuisine}` : category === 'hotel' ? '住宿' : category === 'food' ? '餐饮' : '地标',
      ],
      isBookmarked: false,
      openingHoursText: tags.opening_hours || '营业时间待核实（可点外部平台查看）',
      closedDays: [],
      ratings: [],
      highlights: [
        tags.opening_hours ? `OSM 标注营业时间：${tags.opening_hours}` : '来自 OpenStreetMap 实时周边检索',
      ],
      pitfallWarnings: ['免费开源地图数据，出发前建议结合高德/Google 地图确认实时营业状态。'],
      dataProvenance: {
        credibility: 'live',
        sourceLabel: 'OpenStreetMap Overpass 实时',
        updatedAt: nowStr,
      },
    });
  }

  try {
    sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), pois }));
  } catch {
    // 忽略
  }
  return pois;
}
