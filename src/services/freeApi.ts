import type { CurrencyCode } from '../types';
import { getExchangeRateSnapshot } from './exchangeRateService';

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

export async function getExchangeRatesToCNY(): Promise<Record<CurrencyCode, number>> {
  const snap = await getExchangeRateSnapshot();
  return snap.ratesToCny;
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
