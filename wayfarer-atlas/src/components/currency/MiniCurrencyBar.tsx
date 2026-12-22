import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronDown, ChevronUp, Search, WifiOff } from 'lucide-react';
import {
  convertCurrencyAmount,
  fetchGlobalExchangeRates,
  formatConvertedNumber,
  getCurrencyZhName,
  loadFxPreferences,
  POPULAR_CURRENCIES,
  saveFxPreferences,
  type FxSnapshot,
} from '../../services/currencyApi';

const QUICK_AMOUNTS = ['100', '500', '1000', '5000', '10000'];

export const MiniCurrencyBar: React.FC = () => {
  const initial = useMemo(() => loadFxPreferences(), []);
  const [fromCode, setFromCode] = useState(initial.fromCode);
  const [toCode, setToCode] = useState(initial.toCode);
  const [amountText, setAmountText] = useState(initial.amountText);
  const [activeSide, setActiveSide] = useState<'from' | 'to'>('from');
  const [expanded, setExpanded] = useState(false);
  const [pickingSide, setPickingSide] = useState<'from' | 'to' | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [snapshot, setSnapshot] = useState<FxSnapshot | null>(null);

  useEffect(() => {
    fetchGlobalExchangeRates().then(setSnapshot);
  }, []);

  useEffect(() => {
    saveFxPreferences({ fromCode, toCode, amountText });
  }, [fromCode, toCode, amountText]);

  const rates = snapshot?.rates ?? { USD: 1, CNY: 7.24, JPY: 151.5 };
  const numericInput = Number(amountText) || 0;

  const fromDisplay =
    activeSide === 'from'
      ? amountText
      : formatConvertedNumber(convertCurrencyAmount(numericInput, toCode, fromCode, rates));

  const toDisplay =
    activeSide === 'to'
      ? amountText
      : formatConvertedNumber(convertCurrencyAmount(numericInput, fromCode, toCode, rates));

  const unitRate = formatConvertedNumber(convertCurrencyAmount(100, fromCode, toCode, rates));

  const allCurrencyCodes = useMemo(() => {
    const popularSet = new Set(POPULAR_CURRENCIES.map((c) => c.code));
    const others = Object.keys(rates)
      .filter((code) => !popularSet.has(code))
      .sort()
      .map((code) => ({ code, nameZh: code, symbol: code }));
    return [...POPULAR_CURRENCIES, ...others];
  }, [rates]);

  const filteredCurrencies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return allCurrencyCodes.slice(0, 30);
    return allCurrencyCodes
      .filter((c) => c.code.toLowerCase().includes(q) || c.nameZh.toLowerCase().includes(q))
      .slice(0, 40);
  }, [allCurrencyCodes, searchTerm]);

  const handleSwap = () => {
    setFromCode(toCode);
    setToCode(fromCode);
    setActiveSide('from');
  };

  return (
    <div className="w-full max-w-md mx-auto pointer-events-auto">
      {/* 展开面板：快捷金额 + 160+ 币种检索 */}
      {expanded && (
        <div className="mb-2 glass-panel rounded-2xl p-3 space-y-2.5 spring-transition">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>
              实时参考：100 {fromCode} ≈ <strong className="text-slate-900">{unitRate} {toCode}</strong>
            </span>
            <span className="flex items-center gap-1">
              {snapshot?.isCachedFallback && <WifiOff className="w-3 h-3 text-amber-500" />}
              {snapshot?.updatedAt ?? '加载中'}
            </span>
          </div>

          {/* 快捷金额 */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => {
                  setActiveSide('from');
                  setAmountText(amt);
                }}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition ${
                  amountText === amt && activeSide === 'from'
                    ? 'bg-zinc-900 text-white'
                    : 'bg-slate-100/90 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                {amt}
              </button>
            ))}
          </div>

          {/* 币种选择器 */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPickingSide(pickingSide === 'from' ? null : 'from')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border text-left transition ${
                pickingSide === 'from'
                  ? 'border-blue-500 bg-blue-50/70 text-blue-700'
                  : 'border-slate-200/80 bg-white/70 text-slate-800'
              }`}
            >
              源：{fromCode} · {getCurrencyZhName(fromCode)}
            </button>
            <button
              type="button"
              onClick={() => setPickingSide(pickingSide === 'to' ? null : 'to')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border text-left transition ${
                pickingSide === 'to'
                  ? 'border-blue-500 bg-blue-50/70 text-blue-700'
                  : 'border-slate-200/80 bg-white/70 text-slate-800'
              }`}
            >
              目标：{toCode} · {getCurrencyZhName(toCode)}
            </button>
          </div>

          {pickingSide && (
            <div className="space-y-1.5 pt-1 border-t border-slate-200/70">
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100/80">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="搜索全球 160+ 货币（如 JPY / 欧元 / THB）"
                  className="w-full bg-transparent text-xs text-slate-800 focus:outline-none"
                />
              </div>
              <div className="max-h-36 overflow-y-auto grid grid-cols-2 gap-1 pr-0.5">
                {filteredCurrencies.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      if (pickingSide === 'from') setFromCode(c.code);
                      else setToCode(c.code);
                      setPickingSide(null);
                      setSearchTerm('');
                    }}
                    className="px-2 py-1.5 rounded-lg text-left text-[11px] hover:bg-blue-50 flex items-center justify-between transition"
                  >
                    <span className="font-bold text-slate-900">{c.code}</span>
                    <span className="text-slate-500 truncate ml-1">{c.nameZh}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 默认超紧凑胶囊形迷你汇率条 */}
      <div className="glass-pill rounded-full px-2.5 py-1.5 flex items-center gap-1.5">
        <div className="flex items-center gap-1 flex-1 min-w-0 bg-slate-100/70 rounded-full px-2.5 py-1">
          <input
            type="number"
            inputMode="decimal"
            value={fromDisplay}
            onFocus={() => {
              setActiveSide('from');
              setAmountText(fromDisplay);
            }}
            onChange={(e) => {
              setActiveSide('from');
              setAmountText(e.target.value);
            }}
            className="w-full min-w-0 bg-transparent text-xs font-bold text-slate-900 text-right focus:outline-none"
            aria-label="源货币金额"
          />
          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setPickingSide('from');
            }}
            className="text-[11px] font-bold text-blue-600 shrink-0"
          >
            {fromCode}
          </button>
        </div>

        <button
          type="button"
          onClick={handleSwap}
          className="p-1.5 rounded-full hover:bg-slate-200/70 text-slate-600 active:scale-90 transition shrink-0"
          title="互换币种"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-1 flex-1 min-w-0 bg-slate-100/70 rounded-full px-2.5 py-1">
          <input
            type="number"
            inputMode="decimal"
            value={toDisplay}
            onFocus={() => {
              setActiveSide('to');
              setAmountText(toDisplay);
            }}
            onChange={(e) => {
              setActiveSide('to');
              setAmountText(e.target.value);
            }}
            className="w-full min-w-0 bg-transparent text-xs font-bold text-slate-900 text-right focus:outline-none"
            aria-label="目标货币金额"
          />
          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setPickingSide('to');
            }}
            className="text-[11px] font-bold text-emerald-600 shrink-0"
          >
            {toCode}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setExpanded((v) => !v);
            if (expanded) setPickingSide(null);
          }}
          className="p-1.5 rounded-full hover:bg-slate-200/70 text-slate-500 shrink-0"
          title="展开汇率与币种切换"
        >
          {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
};
