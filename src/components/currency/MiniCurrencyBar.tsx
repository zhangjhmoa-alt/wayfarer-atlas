import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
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
  /** 保留可选属性签名以兼容调用方，V4 起彻底移除浮动「切为XXX」智能切换按钮，100% 尊重用户手动选择 */
  suggestedLocalCurrency?: CurrencyCode;
}

export const MiniCurrencyBar: React.FC<MiniCurrencyBarProps> = () => {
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

  return (
    <div className="pointer-events-auto w-full max-w-md mx-auto">
      <div className="liquid-glass rounded-2xl overflow-hidden transition-all duration-300">
        {/* 极简常驻单行栏：无任何浮动切币种提示，严格记忆用户手动货币对 */}
        <div className="px-3.5 py-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="text-[13px] font-bold text-[#1E3A4C] flex items-center gap-1 shrink-0 hover:text-[#2E6F68] transition"
            title="点击展开手动切换币种"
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
            className="w-20 sm:w-24 px-2.5 py-1 rounded-xl bg-white/80 border border-[#1E3A4C]/15 text-[13px] font-mono tabular-nums-cn font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1E3A4C]/30"
          />

          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={handleSwap}
            className="p-1.5 rounded-xl hover:bg-[#1E3A4C]/10 text-slate-600 hover:text-[#1E3A4C] transition shrink-0"
            title="互换币种"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </motion.button>

          <div className="flex-1 min-w-0 flex items-center justify-end gap-1">
            <span className="text-[14px] font-mono tabular-nums-cn font-black text-[var(--wf-primary)] whitespace-nowrap">
              {toMeta.symbol}
              {formattedOut}
            </span>
            <span className="text-[11px] font-semibold text-slate-500 shrink-0">{toCode}</span>
          </div>

          {/* 桌面/平板展示完整徽章；手机端用 6px 状态点，避免遮挡右侧换算金额 */}
          <span className="hidden sm:inline-flex shrink-0">
            <CredibilityBadge level={snapshot.credibility} compact />
          </span>
          <span
            className={`sm:hidden w-2 h-2 rounded-full shrink-0 ${
              snapshot.credibility === 'live' ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
            title={snapshot.credibility === 'live' ? '实时汇率接口' : '缓存/参考汇率'}
          />

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="p-1.5 rounded-lg hover:bg-[#1E3A4C]/10 text-slate-500 shrink-0"
            aria-label="展开汇率设置"
          >
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>

        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="overflow-hidden"
            >
              <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#1E3A4C]/10 space-y-2.5 bg-[#F9F7F2]/80">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-slate-600">原币种</span>
                    <select
                      value={fromCode}
                      onChange={(e) => setFromCode(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-[13px] font-semibold text-slate-800"
                    >
                      {POPULAR_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.flag} {c.code} · {c.nameZh}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-slate-600">目标币种</span>
                    <select
                      value={toCode}
                      onChange={(e) => setToCode(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-[13px] font-semibold text-slate-800"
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
                      className={`px-3 py-1 rounded-lg text-xs font-mono tabular-nums-cn font-semibold border transition shrink-0 ${
                        amountStr === preset
                          ? 'bg-[#1E3A4C] text-white border-[#1E3A4C]'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-[#1E3A4C]/40'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span className="font-mono tabular-nums-cn">
                      1 {fromCode} ≈ {unitRate.toFixed(4)} {toCode}
                    </span>
                    <CredibilityBadge
                      level={snapshot.credibility}
                      sourceLabel={snapshot.sourceLabel}
                      updatedAt={snapshot.updatedAt}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleRefresh}
                    className="flex items-center gap-1 text-[#1E3A4C] font-semibold hover:underline shrink-0"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    刷新
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
