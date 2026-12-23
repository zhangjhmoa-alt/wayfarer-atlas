import type { CurrencyCode } from '../types';
import { getExchangeRateSnapshot } from './exchangeRateService';

export interface GeocodeResult {
  placeId: string;
  displayName: string;
  shortName: string;
  localName?: string;
  cityOrDistrict?: string;
  lat: number;
  lng: number;
  type: string;
  sourceLabel?: string;
}

export async function searchGlobalPlace(
  query: string,
  signal?: AbortSignal
): Promise<GeocodeResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&accept-language=zh-CN,en&q=${encodeURIComponent(trimmed)}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!res.ok) throw new Error('地理编码请求失败');
  const data = (await res.json()) as Array<{
    place_id: number;
    display_name: string;
    name?: string;
    lat: string;
    lon: string;
    type: string;
    address?: {
      city?: string;
      town?: string;
      county?: string;
      state?: string;
      suburb?: string;
      country?: string;
    };
  }>;
  return data.map((item) => {
    const cityPart =
      item.address?.city ||
      item.address?.town ||
      item.address?.county ||
      item.address?.state ||
      '';
    const districtPart = item.address?.suburb || '';
    const cityOrDistrict = [cityPart, districtPart].filter(Boolean).join(' · ') || item.address?.country || '';
    return {
      placeId: String(item.place_id),
      displayName: item.display_name,
      shortName: item.name || item.display_name.split(',')[0],
      cityOrDistrict,
      lat: Number(item.lat),
      lng: Number(item.lon),
      type: item.type,
      sourceLabel: 'OpenStreetMap Nominatim',
    };
  });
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
    MYR: 'RM',
  };
  const suffix = currency === 'JPY' ? ' JPY' : currency === 'MYR' ? ' MYR' : '';
  return `${symbols[currency]}${amount.toLocaleString()}${suffix}`.trim();
}
