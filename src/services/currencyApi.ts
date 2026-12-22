export {
  POPULAR_CURRENCIES,
  CURRENCY_META_MAP,
  convertCurrencyAmount as convertAmount,
  type CurrencyMeta,
} from './exchangeRateService';
import {
  getExchangeRateSnapshot,
  type ExchangeRateSnapshot,
} from './exchangeRateService';

export interface ExchangeRateBundle {
  base: 'USD';
  rates: Record<string, number>;
  updatedAt: string;
  isOfflineFallback: boolean;
  sourceLabel: string;
  credibility: ExchangeRateSnapshot['credibility'];
}

export async function fetchGlobalExchangeRates(forceRefresh = false): Promise<ExchangeRateBundle> {
  const snap = await getExchangeRateSnapshot(forceRefresh);
  return {
    base: snap.base,
    rates: snap.ratesFromUsd,
    updatedAt: snap.updatedAt,
    isOfflineFallback: snap.isOfflineFallback,
    sourceLabel: snap.sourceLabel,
    credibility: snap.credibility,
  };
}
