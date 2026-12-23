import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  FolderPlus,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  AIPlanPreferences,
  MobilityPreference,
  POI,
  Trip,
  TripPace,
} from '../../types';
import { db } from '../../db/schema';
import {
  estimateTripBudgetCny,
  generateSmartTripPlan,
  getDefaultFutureDate,
  type GeneratedPlanOutput,
} from '../../services/plannerEngine';
import { matchPolicyForTrip } from '../../data/visaPolicies';
import { useAppStore } from '../../stores/useAppStore';
import { CredibilityBadge } from '../common/CredibilityBadge';

interface AIPlannerModalProps {
  existingPois: POI[];
  activeTrip?: Trip;
  jpyToCny: number;
  onClose: () => void;
}

const INTEREST_OPTIONS = [
  '米其林/必比登美食',
  '小红书高赞机位',
  '世界遗产古迹',
  '购物退税',
  '自然慢游',
  '小众咖啡馆',
];

const PACE_OPTIONS: { value: TripPace; label: string; desc: string }[] = [
  { value: 'relaxed', label: '悠闲慢游', desc: '10:00出发 · 充裕缓冲' },
  { value: 'balanced', label: '经典均衡', desc: '09:30出发 · 2景+2正餐' },
  { value: 'packed', label: '高密特种兵', desc: '08:30出发 · 每日3景' },
];

const MOBILITY_OPTIONS: { value: MobilityPreference; label: string }[] = [
  { value: 'standard', label: '常规出行（步行+公交均衡）' },
  { value: 'less_walking', label: '少步行 / 无障碍友好（优先电梯与短距离换乘）' },
  { value: 'family_elderly', label: '亲子 / 老人同行（午间预留休整，避开暴走）' },
  { value: 'transit_first', label: '公共交通优先（地铁/JR 串联为主）' },
  { value: 'taxi_first', label: '打车省力优先（点对点直达）' },
];

function extractCitiesFromTrip(trip?: Trip): { name: string; days: number }[] {
  if (!trip) return [{ name: '上海', days: 3 }];
  if (trip.preferences?.cities?.length) {
    return trip.preferences.cities.map((c) => ({ name: c.name, days: c.days }));
  }
  const grouped: { name: string; days: number }[] = [];
  for (const d of trip.days) {
    const cityName = (d.city || '').trim() || '目的地';
    const last = grouped[grouped.length - 1];
    if (last && last.name === cityName) {
      last.days += 1;
    } else {
      grouped.push({ name: cityName, days: 1 });
    }
  }
  return grouped.length > 0 ? grouped : [{ name: trip.title.replace(/游|行程|自由行/g, '').trim() || '上海', days: Math.max(1, trip.days.length) }];
}

export const AIPlannerModal: React.FC<AIPlannerModalProps> = ({
  existingPois,
  activeTrip,
  jpyToCny,
  onClose,
}) => {
  const { setActiveTripId, setSelectedDayIndex, setUndoTripSnapshot, flyTo } = useAppStore();

  // P0 修复：默认严格继承当前活跃行程的目的地、起止日期、天数与人数；仅在用户主动点「独立探索/新建方案」时切为空白新方案
  const [isNewExploreMode, setIsNewExploreMode] = useState(!activeTrip);
  const [cities, setCities] = useState<{ name: string; days: number }[]>(() =>
    extractCitiesFromTrip(activeTrip)
  );
  const [startDate, setStartDate] = useState(
    () => activeTrip?.startDate || getDefaultFutureDate(14)
  );
  const [travelers, setTravelers] = useState(activeTrip?.travelers ?? 2);
  const [budgetStyle, setBudgetStyle] = useState<AIPlanPreferences['budgetStyle']>(
    activeTrip?.preferences?.budgetStyle ?? 'value_with_must_haves'
  );
  const [budgetCapStr, setBudgetCapStr] = useState<string>(
    activeTrip?.preferences?.budgetCapCny ? String(activeTrip.preferences.budgetCapCny) : ''
  );
  const [pace, setPace] = useState<TripPace>(activeTrip?.preferences?.pace ?? 'balanced');
  const [mobility, setMobility] = useState<MobilityPreference>(
    activeTrip?.preferences?.mobility ?? 'standard'
  );
  const [interests, setInterests] = useState<string[]>(
    activeTrip?.preferences?.interests?.length
      ? activeTrip.preferences.interests
      : ['米其林/必比登美食', '小红书高赞机位', '世界遗产古迹']
  );
  const [withLargeLuggage, setWithLargeLuggage] = useState(
    activeTrip?.preferences?.withLargeLuggage ?? true
  );
  const [generating, setGenerating] = useState(false);
  const [previewPlan, setPreviewPlan] = useState<GeneratedPlanOutput | null>(null);
  const [excludedItemIds, setExcludedItemIds] = useState<Set<string>>(new Set());
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const switchToInheritActive = () => {
    setIsNewExploreMode(false);
    setCities(extractCitiesFromTrip(activeTrip));
    setStartDate(activeTrip?.startDate || getDefaultFutureDate(14));
    setTravelers(activeTrip?.travelers ?? 2);
  };

  const switchToFreshExplore = () => {
    setIsNewExploreMode(true);
    setCities([{ name: '', days: 3 }]);
    setStartDate(getDefaultFutureDate(14));
  };

  const toggleInterest = (tag: string) => {
    setInterests((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const addCityRow = () => setCities((prev) => [...prev, { name: '', days: 1 }]);
  const removeCityRow = (idx: number) => setCities((prev) => prev.filter((_, i) => i !== idx));

  const mergedPoiMap = useMemo(() => {
    const map = new Map<string, POI>();
    existingPois.forEach((p) => map.set(p.id, p));
    previewPlan?.newPois.forEach((p) => map.set(p.id, p));
    return map;
  }, [existingPois, previewPlan]);

  // 根据勾选状态过滤后的预览行程
  const filteredPreviewTrip = useMemo<Trip | null>(() => {
    if (!previewPlan) return null;
    return {
      ...previewPlan.trip,
      days: previewPlan.trip.days.map((d) => ({
        ...d,
        items: d.items
          .filter((it) => !excludedItemIds.has(it.id))
          .map((it, idx) => ({ ...it, order: idx })),
      })),
    };
  }, [previewPlan, excludedItemIds]);

  const previewBudget = useMemo(() => {
    if (!filteredPreviewTrip || !previewPlan) return null;
    return estimateTripBudgetCny(
      filteredPreviewTrip,
      [...existingPois, ...previewPlan.newPois],
      jpyToCny
    );
  }, [filteredPreviewTrip, previewPlan, existingPois, jpyToCny]);

  const budgetCapNum = Number(budgetCapStr) > 0 ? Number(budgetCapStr) : undefined;

  // 跨国家或大幅日期变动校验（决定默认推荐动作是否为「另存为新档案」）
  const overwriteRiskInfo = useMemo(() => {
    if (!activeTrip || !previewPlan) {
      return { isHighRisk: false, reasons: [] as string[] };
    }
    const reasons: string[] = [];
    const activeCountry = matchPolicyForTrip(
      `${activeTrip.title} ${activeTrip.days.map((d) => d.city).join(' ')}`
    ).countryZh;
    const nextCountry = matchPolicyForTrip(
      `${previewPlan.trip.title} ${previewPlan.trip.days.map((d) => d.city).join(' ')}`
    ).countryZh;
    if (activeCountry !== nextCountry) {
      reasons.push(`跨国家变动：当前行程为「${activeCountry}」，新方案为「${nextCountry}」`);
    }
    if (activeTrip.startDate && previewPlan.trip.startDate) {
      const diffDays = Math.abs(
        (new Date(previewPlan.trip.startDate).getTime() - new Date(activeTrip.startDate).getTime()) /
          (1000 * 60 * 60 * 24)
      );
      if (diffDays >= 3) {
        reasons.push(`出发日期跨度 ${Math.round(diffDays)} 天（${activeTrip.startDate} → ${previewPlan.trip.startDate}）`);
      }
    }
    if (Math.abs(activeTrip.days.length - previewPlan.trip.days.length) >= 2) {
      reasons.push(`行程天数变化（${activeTrip.days.length} 天 → ${previewPlan.trip.days.length} 天）`);
    }
    return { isHighRisk: reasons.length > 0 || isNewExploreMode, reasons };
  }, [activeTrip, previewPlan, isNewExploreMode]);

  const handleGeneratePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    const validCities = cities.filter((c) => c.name.trim() && c.days > 0);
    if (validCities.length === 0) return;
    setGenerating(true);
    setExcludedItemIds(new Set());
    setExpandedItemId(null);
    try {
      const res = await generateSmartTripPlan(
        {
          cities: validCities,
          startDate,
          travelers,
          budgetStyle,
          budgetCapCny: budgetCapNum,
          pace,
          mobility,
          interests,
          withLargeLuggage,
        },
        existingPois
      );
      setPreviewPlan(res);
    } finally {
      setGenerating(false);
    }
  };

  const toggleItemChecked = (itemId: string) => {
    setExcludedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  const handleApplyPlan = async (mode: 'overwrite_active' | 'create_new') => {
    if (!previewPlan || !filteredPreviewTrip) return;
    setApplying(true);
    try {
      if (previewPlan.newPois.length > 0) {
        await db.pois.bulkPut(previewPlan.newPois);
      }

      if (mode === 'overwrite_active' && activeTrip) {
        setUndoTripSnapshot({
          tripId: activeTrip.id,
          previousTrip: JSON.parse(JSON.stringify(activeTrip)) as Trip,
          reason: `AI 智能覆写为「${filteredPreviewTrip.title}」`,
          createdAt: Date.now(),
        });
        const mergedTrip: Trip = {
          ...filteredPreviewTrip,
          id: activeTrip.id,
          isDemo: false,
          createdAt: activeTrip.createdAt,
          updatedAt: Date.now(),
        };
        await db.trips.put(mergedTrip);
        setActiveTripId(activeTrip.id);
        setSelectedDayIndex(0);
        setResultMsg('已覆写当前行程档案（工作台顶部保留一键撤销快照）！');
      } else {
        await db.trips.put(filteredPreviewTrip);
        setActiveTripId(filteredPreviewTrip.id);
        setSelectedDayIndex(0);
        setResultMsg(`已另存为新旅行档案「${filteredPreviewTrip.title}」并同步地图！`);
      }

      const firstPoiId = filteredPreviewTrip.days[0]?.items[0]?.poiId;
      const firstPoi = mergedPoiMap.get(firstPoiId ?? '');
      if (firstPoi) flyTo(firstPoi.coords, 11);

      setTimeout(() => onClose(), 900);
    } finally {
      setApplying(false);
    }
  };

  const activeStopsCount = activeTrip
    ? activeTrip.days.reduce((sum, d) => sum + d.items.length, 0)
    : 0;
  const previewStopsCount = filteredPreviewTrip
    ? filteredPreviewTrip.days.reduce((sum, d) => sum + d.items.length, 0)
    : 0;

  return (
    <div className="fixed inset-0 z-[900] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-xl bg-[#F9F7F2] rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden border border-white/60">
        <div className="px-5 py-4 border-b border-[#1E3A4C]/12 bg-white/85 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#1E3A4C] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-serif-cn text-[16px] font-bold text-[#1E3A4C] truncate">
                  {previewPlan ? 'AI 方案预览与安全写入确认' : 'AI 智能约束规划'}
                </h3>
                {isNewExploreMode && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold shrink-0">
                    新方案
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate">
                {previewPlan
                  ? '逐项勾选确认后写入，跨国家变动默认另存为新档案'
                  : activeTrip && !isNewExploreMode
                  ? `已自动继承当前行程「${activeTrip.title}」的日期与目的地`
                  : '独立探索空白模式 · 不会自动改动您现有行程'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ==================== Step 1: 约束配置表单 ==================== */}
        {!previewPlan && (
          <form onSubmit={handleGeneratePreview} className="p-5 overflow-y-auto space-y-4">
            {/* 模式切换：继承当前行程 vs 独立探索/新建方案 */}
            {activeTrip && (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#1E3A4C]/8">
                <button
                  type="button"
                  onClick={switchToInheritActive}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                    !isNewExploreMode ? 'bg-white text-[#1E3A4C] shadow-sm' : 'text-slate-600'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" /> 继承当前行程
                </button>
                <button
                  type="button"
                  onClick={switchToFreshExplore}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                    isNewExploreMode ? 'bg-white text-amber-800 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  <FolderPlus className="w-3.5 h-3.5" /> 独立探索 / 新建方案
                </button>
              </div>
            )}

            {/* 多城串联 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[13px] font-bold text-slate-800">目的地串联（支持单城或多城）</label>
                <button
                  type="button"
                  onClick={addCityRow}
                  className="text-xs font-semibold text-[#1E3A4C] flex items-center gap-0.5 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> 加一站城市
                </button>
              </div>
              <div className="space-y-2">
                {cities.map((c, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-xs font-mono text-slate-400 w-5">{idx + 1}.</span>
                    <input
                      value={c.name}
                      onChange={(e) =>
                        setCities((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                        )
                      }
                      placeholder="城市名，如 上海 / 吉隆坡 / 槟城 / 大阪"
                      className="flex-1 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-[13px] font-medium"
                      required
                    />
                    <input
                      type="number"
                      min={1}
                      max={14}
                      value={c.days}
                      onChange={(e) =>
                        setCities((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, days: Math.max(1, Number(e.target.value)) } : row
                          )
                        )
                      }
                      className="w-16 px-2.5 py-2.5 rounded-xl bg-white border border-slate-200 text-[13px] font-mono tabular-nums-cn text-center"
                    />
                    <span className="text-xs text-slate-500">天</span>
                    {cities.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeCityRow(idx)}
                        className="p-2 text-slate-400 hover:text-[#B83B32]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-bold text-slate-700">出发日期</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-[13px] tabular-nums-cn"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-bold text-slate-700">出行人数</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={travelers}
                  onChange={(e) => setTravelers(Math.max(1, Number(e.target.value)))}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-[13px] tabular-nums-cn"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-bold text-slate-700">消费档位</span>
                <select
                  value={budgetStyle}
                  onChange={(e) => setBudgetStyle(e.target.value as AIPlanPreferences['budgetStyle'])}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-[13px]"
                >
                  <option value="budget">经济实用</option>
                  <option value="value_with_must_haves">高性价比 + 精华必体验</option>
                  <option value="comfort">品质舒适</option>
                  <option value="luxury">轻奢享受</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-xs font-bold text-slate-700">当地预算上限（CNY，选填）</span>
                <input
                  type="number"
                  min={0}
                  placeholder="不含大交通，如 6000"
                  value={budgetCapStr}
                  onChange={(e) => setBudgetCapStr(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-[13px] tabular-nums-cn"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700">行程节奏</span>
              <div className="grid grid-cols-3 gap-2">
                {PACE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPace(opt.value)}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      pace === opt.value
                        ? 'bg-[#1E3A4C] text-white border-[#1E3A4C]'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#1E3A4C]/40'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className={`text-[11px] mt-0.5 ${pace === opt.value ? 'text-white/80' : 'text-slate-500'}`}>
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700">出行偏好与体力约束</span>
              <select
                value={mobility}
                onChange={(e) => setMobility(e.target.value as MobilityPreference)}
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-[13px]"
              >
                {MOBILITY_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700">兴趣标签</span>
              <div className="flex flex-wrap gap-1.5">
                {INTEREST_OPTIONS.map((tag) => {
                  const active = interests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterest(tag)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                        active
                          ? 'bg-[#2E6F68] text-white border-[#2E6F68]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={withLargeLuggage}
                onChange={(e) => setWithLargeLuggage(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>携带大件行李（优先电梯换乘与酒店寄存缓冲）</span>
            </label>

            <button
              type="submit"
              disabled={generating}
              className="w-full py-3 rounded-2xl bg-[#1E3A4C] hover:bg-[#162d3b] text-white text-[14px] font-bold flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> 正在生成可审阅方案...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" /> 生成方案预览（先核对再决定是否保存）
                </>
              )}
            </button>
          </form>
        )}

        {/* ==================== Step 2: 差异预览、诚实预算与逐项勾选 ==================== */}
        {previewPlan && filteredPreviewTrip && (
          <div className="p-5 overflow-y-auto space-y-4">
            {resultMsg && (
              <div className="p-3 rounded-2xl bg-[#2E6F68]/12 border border-[#2E6F68]/30 text-[#1E3A4C] text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#2E6F68] shrink-0" />
                <span>{resultMsg}</span>
              </div>
            )}

            {/* 跨国家 / 大幅日期覆盖保护警示 */}
            {overwriteRiskInfo.isHighRisk && activeTrip && (
              <div className="p-3.5 rounded-2xl bg-[#B83B32]/8 border border-[#B83B32]/30 space-y-1.5 text-xs text-[#7f1d1d]">
                <div className="font-bold flex items-center gap-1.5 text-[#B83B32]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>检测到关键差异，已将「另存为新档案」设为默认推荐动作</span>
                </div>
                {overwriteRiskInfo.reasons.map((r, i) => (
                  <div key={i}>• {r}</div>
                ))}
              </div>
            )}

            {/* 方案汇总与口径透明解释 */}
            <div className="p-3.5 rounded-2xl bg-white border border-[#1E3A4C]/12 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-serif-cn text-[16px] font-bold text-[#1E3A4C]">
                  {filteredPreviewTrip.title}
                </div>
                <CredibilityBadge
                  level={previewPlan.source === 'llm' ? 'estimated' : 'estimated'}
                  sourceLabel={previewPlan.source === 'llm' ? 'AI 模型参考建议' : '本地核验规则引擎'}
                  updatedAt={filteredPreviewTrip.startDate}
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-xl bg-[#F9F7F2]">
                  <div className="text-[15px] font-black tabular-nums-cn text-[#1E3A4C]">
                    {filteredPreviewTrip.days.length} 天
                  </div>
                  <div className="text-[11px] text-slate-500">日程天数</div>
                </div>
                <div className="p-2 rounded-xl bg-[#F9F7F2]">
                  <div className="text-[15px] font-black tabular-nums-cn text-[#1E3A4C]">
                    {previewStopsCount} 个节点
                  </div>
                  <div className="text-[11px] text-slate-500">已勾选日程条目</div>
                </div>
                <div className="p-2 rounded-xl bg-[#F9F7F2]">
                  <div className="text-[15px] font-black tabular-nums-cn text-[#2E6F68]">
                    +{previewPlan.newPois.length} 新地点
                  </div>
                  <div className="text-[11px] text-slate-500">同步地图备选库</div>
                </div>
              </div>

              <div className="text-[11px] text-slate-500 flex items-start gap-1.5 leading-relaxed">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#1E3A4C]" />
                <span>
                  口径说明：<strong>节点</strong> = 行程时间轴中的日程条目数；<strong>新地点</strong> = 同步写入地图备选库中的去重 POI 数。以下方案仅供参考，营业时间与票价请以官方实时为准。
                </span>
              </div>
            </div>

            {/* 诚实预算区间卡片（明示包含项与不含项） */}
            {previewBudget && (
              <div className="p-3.5 rounded-2xl bg-white border border-amber-200/80 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    当地预算参考区间（{travelers} 人 · CNY · 基准日 {startDate}）
                  </span>
                  <span className="font-mono tabular-nums-cn font-black text-[15px] text-[#1E3A4C]">
                    ¥{Math.round(previewBudget.totalCny * 0.88).toLocaleString()} ~ ¥
                    {Math.round(previewBudget.totalCny * 1.18).toLocaleString()}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 text-[11px] text-slate-600 tabular-nums-cn">
                  <div className="bg-[#F9F7F2] rounded-lg px-2 py-1">
                    住宿 ¥{previewBudget.hotelCny.toLocaleString()}
                  </div>
                  <div className="bg-[#F9F7F2] rounded-lg px-2 py-1">
                    餐饮 ¥{previewBudget.foodCny.toLocaleString()}
                  </div>
                  <div className="bg-[#F9F7F2] rounded-lg px-2 py-1">
                    门票 ¥{previewBudget.ticketCny.toLocaleString()}
                  </div>
                  <div className="bg-[#F9F7F2] rounded-lg px-2 py-1">
                    市内交通 ¥{previewBudget.transitCny.toLocaleString()}
                  </div>
                </div>
                <div className="text-[11px] text-slate-500 leading-relaxed">
                  <strong>包含：</strong>当地住宿、餐饮、景点门票与市内交通估算。
                  <strong className="text-[#B83B32] ml-1">不含：</strong>国际往返机票、签证费、保险及个人购物（未知项记为待核实）。
                </div>
              </div>
            )}

            {/* 每日逐项勾选 + 点击查看理由与来源 */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-slate-700">
                逐项核对（取消勾选可剔除不想要的节点，点击条目可展开推荐依据）
              </div>
              {previewPlan.trip.days.map((day) => (
                <div
                  key={day.dayIndex}
                  className="p-3 rounded-2xl bg-white border border-slate-200 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-[#1E3A4C]">
                    <span>
                      Day {day.dayIndex + 1} · {day.city} · {day.date}
                    </span>
                    <span className="text-slate-500 font-normal">{day.themeTitle}</span>
                  </div>
                  <div className="space-y-1.5">
                    {day.items.map((item) => {
                      const poi = mergedPoiMap.get(item.poiId);
                      const checked = !excludedItemIds.has(item.id);
                      const isExp = expandedItemId === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-2 transition ${
                            checked
                              ? 'border-slate-200 bg-[#F9F7F2]/60'
                              : 'border-dashed border-slate-200 bg-slate-50 opacity-55'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleItemChecked(item.id)}
                              className="w-4 h-4 rounded accent-[#1E3A4C]"
                            />
                            <span className="text-xs font-mono tabular-nums-cn text-[#1E3A4C] font-bold shrink-0">
                              {item.startTime}
                            </span>
                            <button
                              type="button"
                              onClick={() => setExpandedItemId(isExp ? null : item.id)}
                              className="flex-1 text-left text-[13px] font-semibold text-slate-900 truncate flex items-center justify-between gap-1"
                            >
                              <span className="truncate">{item.customTitle || poi?.name.zh || item.poiId}</span>
                              {isExp ? (
                                <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              )}
                            </button>
                          </div>
                          <AnimatePresence initial={false}>
                            {isExp && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                className="overflow-hidden"
                              >
                                <div className="pt-2 mt-2 border-t border-slate-200/70 text-xs text-slate-600 space-y-1 pl-6">
                                  <div>
                                    推荐依据：{item.rationale || item.note || poi?.highlights?.[0] || '顺路动线与开放时间匹配'}
                                  </div>
                                  <div>
                                    营业与来源：{poi?.openingHoursText || '待核实'} ·{' '}
                                    {poi?.dataProvenance?.sourceLabel || '规则引擎匹配'}
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* 底部安全写入按钮组：高风险时「另存为新档案」为主推荐按钮 */}
            <div className="pt-2 border-t border-[#1E3A4C]/12 space-y-2">
              {activeTrip && (
                <div className="text-[11px] text-slate-500">
                  若选择覆写，当前行程「{activeTrip.title}」（共 {activeTrip.days.length} 天 {activeStopsCount} 个节点）将被替换，系统会自动保留一键撤销快照。
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewPlan(null)}
                  className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> 修改条件
                </button>

                <button
                  type="button"
                  disabled={applying}
                  onClick={() => handleApplyPlan('create_new')}
                  className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                    overwriteRiskInfo.isHighRisk || !activeTrip
                      ? 'bg-[#1E3A4C] hover:bg-[#162d3b] text-white shadow-sm'
                      : 'bg-white border border-[#1E3A4C]/30 text-[#1E3A4C] hover:bg-[#1E3A4C]/5'
                  }`}
                >
                  <FolderPlus className="w-4 h-4" />
                  {overwriteRiskInfo.isHighRisk ? '推荐：另存为新档案' : '另存为新档案'}
                </button>

                {activeTrip && (
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => handleApplyPlan('overwrite_active')}
                    className={`py-2.5 px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      overwriteRiskInfo.isHighRisk
                        ? 'bg-white border border-[#B83B32]/40 text-[#B83B32] hover:bg-[#B83B32]/5'
                        : 'bg-[#2E6F68] hover:bg-[#245953] text-white'
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> 覆写当前行程
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
