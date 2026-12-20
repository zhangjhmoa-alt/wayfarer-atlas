import type { CurrencyCode } from '../types';

export interface GeocodeResult {
  placeId: string;
  displayName: string;
  shortName: string;
  lat: number;
  lng: number;
  type: string;
}

export async function searchGlobalPlace(query: string): Promise<GeocodeResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=zh-CN,en&q=${encodeURIComponent(trimmed)}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error('地理编码请求失败');
  const data = (await res.json()) as Array<{
    place_id: number;
    display_name: string;
    name?: string;
    lat: string;
    lon: string;
    type: string;
  }>;
  return data.map((item) => ({
    placeId: String(item.place_id),
    displayName: item.display_name,
    shortName: item.name || item.display_name.split(',')[0],
    lat: Number(item.lat),
    lng: Number(item.lon),
    type: item.type,
  }));
}

const FALLBACK_RATES_TO_CNY: Record<CurrencyCode, number> = {
  CNY: 1,
  JPY: 0.048,
  USD: 7.24,
  EUR: 7.85,
  GBP: 9.18,
  KRW: 0.0052,
  THB: 0.21,
  HKD: 0.93,
  SGD: 5.42,
};

let cachedRates: Record<CurrencyCode, number> | null = null;

export async function getExchangeRatesToCNY(): Promise<Record<CurrencyCode, number>> {
  if (cachedRates) return cachedRates;
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=CNY');
    if (!res.ok) return FALLBACK_RATES_TO_CNY;
    const json = (await res.json()) as { rates?: Record<string, number> };
    if (!json.rates) return FALLBACK_RATES_TO_CNY;

    const merged = { ...FALLBACK_RATES_TO_CNY };
    (Object.keys(FALLBACK_RATES_TO_CNY) as CurrencyCode[]).forEach((code) => {
      if (code !== 'CNY' && json.rates?.[code]) {
        merged[code] = Number((1 / json.rates[code]).toFixed(5));
      }
    });
    cachedRates = merged;
    return merged;
  } catch {
    return FALLBACK_RATES_TO_CNY;
  }
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const symbols: Record<CurrencyCode, string> = {
    CNY: '¥',
    JPY: '¥',
    USD: '$',
    EUR: '€',
    GBP: '£',
    KRW: '₩',
    THB: '฿',
    HKD: 'HK$',
    SGD: 'S$',
  };
  return `${symbols[currency]}${amount.toLocaleString()} ${currency === 'JPY' ? 'JPY' : ''}`.trim();
}
