import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, ChevronDown, ChevronUp, RefreshCw, Sparkles } from 'lucide-react';
import {
  CURRENCY_META_MAP,
  POPULAR_CURRENCIES,
  convertCurrencyAmount,
  getCachedExchangeRateSnapshot,
  getExchangeRateSnapshot,
  subscribeExchangeRates,
  type ExchangeRateSnapshot,
} from '../../services/exchangeRateService';
import { CredibilityBadge } from '../common/CredibilityBadge';
import type { CurrencyCode } from '../../types';

const PREF_KEY = 'wayfarer_currency_bar_pref_v2';

function loadPref(): { from: string; to: string; amount: string } {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // 忽略解析异常
  }
  return { from: 'JPY', to: 'CNY', amount: '1000' };
}

interface MiniCurrencyBarProps {
  suggestedLocalCurrency?: CurrencyCode;
}

export const MiniCurrencyBar: React.FC<MiniCurrencyBarProps> = ({ suggestedLocalCurrency }) => {
  const initial = loadPref();
  const [fromCode, setFromCode] = useState(initial.from);
  const [toCode, setToCode] = useState(initial.to);
  const [amountStr, setAmountStr] = useState(initial.amount);
  const [expanded, setExpanded] = useState(false);
  const [snapshot, setSnapshot] = useState<ExchangeRateSnapshot>(() => getCachedExchangeRateSnapshot());
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const unsub = subscribeExchangeRates(setSnapshot);
    getExchangeRateSnapshot().then(setSnapshot);
    return unsub;
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ from: fromCode, to: toCode, amount: amountStr }));
    } catch {
      // 忽略存储异常
    }
  }, [fromCode, toCode, amountStr]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const fresh = await getExchangeRateSnapshot(true);
      setSnapshot(fresh);
    } finally {
      setRefreshing(false);
    }
  };

  const handleSwap = () => {
    setFromCode(toCode);
    setToCode(fromCode);
  };

  const numericAmount = Number(amountStr) || 0;
  const converted = convertCurrencyAmount(numericAmount, fromCode, toCode, snapshot.ratesFromUsd);
  const formattedOut =
    converted >= 1000
      ? converted.toLocaleString(undefined, { maximumFractionDigits: 1 })
      : converted.toLocaleString(undefined, { maximumFractionDigits: 2 });

  const fromMeta = CURRENCY_META_MAP[fromCode] ?? { code: fromCode, nameZh: fromCode, symbol: '', flag: '💱' };
  const toMeta = CURRENCY_META_MAP[toCode] ?? { code: toCode, nameZh: toCode, symbol: '', flag: '💱' };

  const unitRate = convertCurrencyAmount(1, fromCode, toCode, snapshot.ratesFromUsd);
  const showLocalSuggestion =
    Boolean(suggestedLocalCurrency) &&
    suggestedLocalCurrency !== 'CNY' &&
    suggestedLocalCurrency !== fromCode &&
    suggestedLocalCurrency !== toCode;

  return (
    <div className="pointer-events-auto w-full max-w-md mx-auto">
      <div className="rounded-2xl bg-white/88 backdrop-blur-xl border border-slate-200/80 shadow-[0_8px_30px_rgb(15,23,42,0.08)] overflow-hidden transition-all duration-300">
        {/* 极简常驻单行栏 */}
        <div className="px-3 py-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-bold text-slate-700 flex items-center gap-1 shrink-0 hover:text-blue-600 transition"
            title="展开切换币种"
          >
            <span>{fromMeta.flag}</span>
            <span>{fromCode}</span>
          </button>

          <input
            type="number"
            inputMode="decimal"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            aria-label="原币金额"
            className="w-20 sm:w-24 px-2 py-1 rounded-xl bg-slate-100/90 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />

          <button
            type="button"
            onClick={handleSwap}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500 hover:text-blue-600 transition shrink-0"
            title="互换币种"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>

          <div className="flex-1 min-w-0 flex items-center justify-end gap-1.5">
            <span className="text-xs font-mono font-black text-blue-700 truncate">
              {toMeta.symbol}
              {formattedOut}
            </span>
            <span className="text-[11px] font-semibold text-slate-500 shrink-0">{toCode}</span>
          </div>

          <CredibilityBadge level={snapshot.credibility} compact />

          {showLocalSuggestion && suggestedLocalCurrency && (
            <button
              type="button"
              onClick={() => {
                setFromCode(suggestedLocalCurrency);
                setToCode('CNY');
              }}
              className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px] font-bold flex items-center gap-0.5 shrink-0 transition"
              title={`切换为当前目的地币种 ${suggestedLocalCurrency}`}
            >
              <Sparkles className="w-2.5 h-2.5" />
              切为{suggestedLocalCurrency}
            </button>
          )}

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 shrink-0"
            aria-label="展开汇率设置"
          >
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>

        {/* 展开后的币种选择与快捷金额区 */}
        {expanded && (
          <div className="px-3 pb-3 pt-2 border-t border-slate-100 space-y-2.5 bg-slate-50/60">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] font-semibold text-slate-500">原币种</span>
                <select
                  value={fromCode}
                  onChange={(e) => setFromCode(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  {POPULAR_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.code} · {c.nameZh}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] font-semibold text-slate-500">目标币种</span>
                <select
                  value={toCode}
                  onChange={(e) => setToCode(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  {POPULAR_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.code} · {c.nameZh}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {['100', '500', '1000', '5000', '10000'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmountStr(preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition shrink-0 ${
                    amountStr === preset
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span className="font-mono">
                  1 {fromCode} ≈ {unitRate.toFixed(4)} {toCode}
                </span>
                <CredibilityBadge
                  level={snapshot.credibility}
                  source={snapshot.sourceLabel}
                  updatedAt={snapshot.updatedAt}
                />
              </div>
              <button
                type="button"
                onClick={handleRefresh}
                className="flex items-center gap-1 text-blue-600 font-semibold hover:underline shrink-0"
              >
                <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
                刷新
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
