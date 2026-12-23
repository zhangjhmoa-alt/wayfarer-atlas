import type { CurrencyCode, DataCredibility } from '../types';

export interface CurrencyMeta {
  code: string;
  nameZh: string;
  symbol: string;
  flag: string;
}

export const POPULAR_CURRENCIES: CurrencyMeta[] = [
  { code: 'CNY', nameZh: '人民币', symbol: '¥', flag: '🇨🇳' },
  { code: 'JPY', nameZh: '日元', symbol: '¥', flag: '🇯🇵' },
  { code: 'MYR', nameZh: '马来西亚林吉特', symbol: 'RM', flag: '🇲🇾' },
  { code: 'USD', nameZh: '美元', symbol: '$', flag: '🇺🇸' },
  { code: 'EUR', nameZh: '欧元', symbol: '€', flag: '🇪🇺' },
  { code: 'GBP', nameZh: '英镑', symbol: '£', flag: '🇬🇧' },
  { code: 'HKD', nameZh: '港币', symbol: 'HK$', flag: '🇭🇰' },
  { code: 'KRW', nameZh: '韩元', symbol: '₩', flag: '🇰🇷' },
  { code: 'THB', nameZh: '泰铢', symbol: '฿', flag: '🇹🇭' },
  { code: 'SGD', nameZh: '新加坡元', symbol: 'S$', flag: '🇸🇬' },
  { code: 'AUD', nameZh: '澳元', symbol: 'A$', flag: '🇦🇺' },
  { code: 'CAD', nameZh: '加元', symbol: 'C$', flag: '🇨🇦' },
  { code: 'CHF', nameZh: '瑞士法郎', symbol: 'CHF', flag: '🇨🇭' },
  { code: 'TWD', nameZh: '新台币', symbol: 'NT$', flag: '🇹🇼' },
  { code: 'VND', nameZh: '越南盾', symbol: '₫', flag: '🇻🇳' },
  { code: 'NZD', nameZh: '新西兰元', symbol: 'NZ$', flag: '🇳🇿' },
  { code: 'MOP', nameZh: '澳门元', symbol: 'MOP$', flag: '🇲🇴' },
];

export const CURRENCY_META_MAP: Record<string, CurrencyMeta> = Object.fromEntries(
  POPULAR_CURRENCIES.map((c) => [c.code, c])
);

const CACHE_KEY = 'wayfarer_fx_unified_v3';
const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 小时

const FALLBACK_RATES_FROM_USD: Record<string, number> = {
  USD: 1,
  CNY: 7.24,
  JPY: 154.0,
  EUR: 0.92,
  GBP: 0.79,
  HKD: 7.78,
  KRW: 1390,
  THB: 34.4,
  SGD: 1.34,
  AUD: 1.54,
  CAD: 1.4,
  CHF: 0.88,
  TWD: 32.4,
  MYR: 4.46,
  VND: 25350,
  NZD: 1.69,
  MOP: 8.02,
};

export interface ExchangeRateSnapshot {
  base: 'USD';
  ratesFromUsd: Record<string, number>;
  ratesToCny: Record<CurrencyCode, number>;
  credibility: DataCredibility;
  sourceLabel: string;
  updatedAt: string;
  fetchedAtMs: number;
  isOfflineFallback: boolean;
}

const SUPPORTED_APP_CURRENCIES: CurrencyCode[] = [
  'CNY',
  'JPY',
  'USD',
  'EUR',
  'GBP',
  'KRW',
  'THB',
  'HKD',
  'SGD',
  'MYR',
];

function deriveRatesToCny(ratesFromUsd: Record<string, number>): Record<CurrencyCode, number> {
  const usdToCny = ratesFromUsd.CNY || FALLBACK_RATES_FROM_USD.CNY;
  const result = {} as Record<CurrencyCode, number>;
  SUPPORTED_APP_CURRENCIES.forEach((code) => {
    if (code === 'CNY') {
      result.CNY = 1;
    } else {
      const perUsd = ratesFromUsd[code] || FALLBACK_RATES_FROM_USD[code] || 1;
      result[code] = Number((usdToCny / perUsd).toFixed(6));
    }
  });
  return result;
}

function formatShortTime(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${min}`;
}

function buildFallbackSnapshot(): ExchangeRateSnapshot {
  const ratesFromUsd = { ...FALLBACK_RATES_FROM_USD };
  return {
    base: 'USD',
    ratesFromUsd,
    ratesToCny: deriveRatesToCny(ratesFromUsd),
    credibility: 'estimated',
    sourceLabel: '离线兜底参考汇率',
    updatedAt: '离线参考',
    fetchedAtMs: 0,
    isOfflineFallback: true,
  };
}

function readCachedSnapshot(): ExchangeRateSnapshot | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExchangeRateSnapshot;
    if (!parsed?.ratesFromUsd?.CNY || !parsed?.ratesFromUsd?.JPY) return null;
    return {
      ...parsed,
      ratesToCny: deriveRatesToCny(parsed.ratesFromUsd),
    };
  } catch {
    return null;
  }
}

let currentSnapshot: ExchangeRateSnapshot = readCachedSnapshot() ?? buildFallbackSnapshot();
let inflightPromise: Promise<ExchangeRateSnapshot> | null = null;
const listeners = new Set<(snap: ExchangeRateSnapshot) => void>();

function notifyListeners(snap: ExchangeRateSnapshot) {
  currentSnapshot = snap;
  listeners.forEach((fn) => fn(snap));
}

export function getCachedExchangeRateSnapshot(): ExchangeRateSnapshot {
  return currentSnapshot;
}

export function subscribeExchangeRates(listener: (snap: ExchangeRateSnapshot) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function fetchFromOpenErApi(): Promise<ExchangeRateSnapshot | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      result?: string;
      time_last_update_utc?: string;
      rates?: Record<string, number>;
    };
    if (data.result !== 'success' || !data.rates?.CNY) return null;
    const merged = { ...FALLBACK_RATES_FROM_USD, ...data.rates };
    const now = Date.now();
    return {
      base: 'USD',
      ratesFromUsd: merged,
      ratesToCny: deriveRatesToCny(merged),
      credibility: 'live',
      sourceLabel: 'ExchangeRate-API',
      updatedAt: formatShortTime(now),
      fetchedAtMs: now,
      isOfflineFallback: false,
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function fetchFromFrankfurter(): Promise<ExchangeRateSnapshot | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch('https://api.frankfurter.app/latest?from=USD', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { date?: string; rates?: Record<string, number> };
    if (!data.rates?.CNY) return null;
    const merged = { ...FALLBACK_RATES_FROM_USD, USD: 1, ...data.rates };
    const now = Date.now();
    return {
      base: 'USD',
      ratesFromUsd: merged,
      ratesToCny: deriveRatesToCny(merged),
      credibility: 'live',
      sourceLabel: 'Frankfurter (ECB)',
      updatedAt: data.date || formatShortTime(now),
      fetchedAtMs: now,
      isOfflineFallback: false,
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

export async function getExchangeRateSnapshot(forceRefresh = false): Promise<ExchangeRateSnapshot> {
  const cached = readCachedSnapshot();
  if (!forceRefresh && cached && !cached.isOfflineFallback && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS) {
    if (currentSnapshot.fetchedAtMs !== cached.fetchedAtMs) {
      notifyListeners(cached);
    }
    return cached;
  }

  if (inflightPromise && !forceRefresh) return inflightPromise;

  inflightPromise = (async () => {
    const live = (await fetchFromOpenErApi()) ?? (await fetchFromFrankfurter());
    if (live) {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(live));
      } catch {
        // 忽略存储配额限制
      }
      notifyListeners(live);
      return live;
    }

    if (cached) {
      const staleSnap: ExchangeRateSnapshot = {
        ...cached,
        credibility: 'estimated',
        sourceLabel: `${cached.sourceLabel}（离线缓存）`,
        isOfflineFallback: true,
      };
      notifyListeners(staleSnap);
      return staleSnap;
    }

    const fallback = buildFallbackSnapshot();
    notifyListeners(fallback);
    return fallback;
  })();

  try {
    return await inflightPromise;
  } finally {
    inflightPromise = null;
  }
}

export function convertCurrencyAmount(
  amount: number,
  from: string,
  to: string,
  ratesFromUsd: Record<string, number>
): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return amount;
  const rFrom = ratesFromUsd[from] ?? FALLBACK_RATES_FROM_USD[from];
  const rTo = ratesFromUsd[to] ?? FALLBACK_RATES_FROM_USD[to];
  if (!rFrom || !rTo) return 0;
  return (amount / rFrom) * rTo;
}

export function convertToCny(
  amount: number,
  currency: CurrencyCode,
  snapshot: ExchangeRateSnapshot = currentSnapshot
): number {
  if (!Number.isFinite(amount)) return 0;
  if (currency === 'CNY') return Number(amount.toFixed(2));
  const rate = snapshot.ratesToCny[currency] ?? 1;
  return Number((amount * rate).toFixed(2));
}

export function inferCurrencyByCountryOrCity(text: string): CurrencyCode {
  if (/马来西亚|吉隆坡|槟城|马六甲|亚庇|沙巴|仙本那|兰卡威|malaysia|kuala lumpur|penang|melaka|malacca|kota kinabalu/i.test(text)) {
    return 'MYR';
  }
  if (/日本|大阪|京都|东京|奈良|札幌|冲绳|福冈|osaka|kyoto|tokyo|japan/i.test(text)) return 'JPY';
  if (/韩国|首尔|釜山|济州|seoul|korea/i.test(text)) return 'KRW';
  if (/泰国|曼谷|清迈|普吉|thailand|bangkok/i.test(text)) return 'THB';
  if (/新加坡|singapore/i.test(text)) return 'SGD';
  if (/香港|hong kong/i.test(text)) return 'HKD';
  if (/英国|伦敦|uk|london/i.test(text)) return 'GBP';
  if (/法国|巴黎|德国|意大利|西班牙|瑞士|欧洲|paris|rome|europe/i.test(text)) return 'EUR';
  if (/美国|纽约|洛杉矶|旧金山|usa|new york/i.test(text)) return 'USD';
  return 'CNY';
}
