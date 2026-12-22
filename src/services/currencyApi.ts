export interface FxSnapshot {
  base: string;
  rates: Record<string, number>;
  updatedAt: string;
  isCachedFallback: boolean;
}

const FX_CACHE_KEY = 'wayfarer_fx_cache_v2';
const FX_PREFS_KEY = 'wayfarer_fx_prefs_v2';

export interface FxPreferences {
  fromCode: string;
  toCode: string;
  amountText: string;
}

export const POPULAR_CURRENCIES: { code: string; nameZh: string; symbol: string }[] = [
  { code: 'CNY', nameZh: '人民币', symbol: '¥' },
  { code: 'JPY', nameZh: '日元', symbol: '¥' },
  { code: 'USD', nameZh: '美元', symbol: '$' },
  { code: 'EUR', nameZh: '欧元', symbol: '€' },
  { code: 'HKD', nameZh: '港币', symbol: 'HK$' },
  { code: 'KRW', nameZh: '韩元', symbol: '₩' },
  { code: 'THB', nameZh: '泰铢', symbol: '฿' },
  { code: 'GBP', nameZh: '英镑', symbol: '£' },
  { code: 'SGD', nameZh: '新加坡元', symbol: 'S$' },
  { code: 'TWD', nameZh: '新台币', symbol: 'NT$' },
  { code: 'AUD', nameZh: '澳元', symbol: 'A$' },
  { code: 'CAD', nameZh: '加元', symbol: 'C$' },
  { code: 'MYR', nameZh: '马来西亚林吉特', symbol: 'RM' },
  { code: 'VND', nameZh: '越南盾', symbol: '₫' },
  { code: 'CHF', nameZh: '瑞士法郎', symbol: 'CHF' },
  { code: 'NZD', nameZh: '新西兰元', symbol: 'NZ$' },
  { code: 'IDR', nameZh: '印尼盾', symbol: 'Rp' },
  { code: 'PHP', nameZh: '菲律宾比索', symbol: '₱' },
  { code: 'AED', nameZh: '阿联酋迪拉姆', symbol: 'AED' },
  { code: 'MOP', nameZh: '澳门元', symbol: 'MOP$' },
];

const BUILTIN_USD_RATES: Record<string, number> = {
  USD: 1,
  CNY: 7.24,
  JPY: 151.5,
  EUR: 0.92,
  HKD: 7.78,
  KRW: 1385,
  THB: 34.4,
  GBP: 0.79,
  SGD: 1.34,
  TWD: 32.3,
  AUD: 1.54,
  CAD: 1.39,
  MYR: 4.42,
  VND: 25300,
  CHF: 0.88,
  NZD: 1.68,
  IDR: 15800,
  PHP: 58.2,
  AED: 3.67,
  MOP: 8.01,
};

export function loadFxPreferences(): FxPreferences {
  try {
    const raw = localStorage.getItem(FX_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FxPreferences>;
      if (parsed.fromCode && parsed.toCode) {
        return {
          fromCode: parsed.fromCode,
          toCode: parsed.toCode,
          amountText: parsed.amountText ?? '1000',
        };
      }
    }
  } catch {
    // ignore
  }
  return { fromCode: 'JPY', toCode: 'CNY', amountText: '1000' };
}

export function saveFxPreferences(prefs: FxPreferences): void {
  try {
    localStorage.setItem(FX_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export async function fetchGlobalExchangeRates(): Promise<FxSnapshot> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as {
        result?: string;
        time_last_update_utc?: string;
        rates?: Record<string, number>;
      };
      if (json.result === 'success' && json.rates) {
        const snapshot: FxSnapshot = {
          base: 'USD',
          rates: json.rates,
          updatedAt: json.time_last_update_utc
            ? new Date(json.time_last_update_utc).toLocaleDateString('zh-CN')
            : new Date().toLocaleDateString('zh-CN'),
          isCachedFallback: false,
        };
        try {
          localStorage.setItem(FX_CACHE_KEY, JSON.stringify(snapshot));
        } catch {
          // ignore
        }
        return snapshot;
      }
    }
  } catch {
    // offline or network error -> read localStorage cache
  }

  try {
    const cached = localStorage.getItem(FX_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as FxSnapshot;
      return { ...parsed, isCachedFallback: true };
    }
  } catch {
    // ignore
  }

  return {
    base: 'USD',
    rates: BUILTIN_USD_RATES,
    updatedAt: '离线参考',
    isCachedFallback: true,
  };
}

export function convertCurrencyAmount(
  amount: number,
  fromCode: string,
  toCode: string,
  usdRates: Record<string, number>
): number {
  if (!Number.isFinite(amount) || amount === 0) return 0;
  const fromRate = usdRates[fromCode] ?? 1;
  const toRate = usdRates[toCode] ?? 1;
  return (amount / fromRate) * toRate;
}

export function formatConvertedNumber(val: number): string {
  if (!Number.isFinite(val)) return '0';
  if (Math.abs(val) >= 1000) return val.toFixed(1).replace(/\.0$/, '');
  if (Math.abs(val) >= 1) return val.toFixed(2).replace(/\.00$/, '');
  return val.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
}

export function getCurrencyZhName(code: string): string {
  return POPULAR_CURRENCIES.find((c) => c.code === code)?.nameZh ?? code;
}
