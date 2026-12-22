import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FolderPlus,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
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
import { useAppStore } from '../../stores/useAppStore';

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

export const AIPlannerModal: React.FC<AIPlannerModalProps> = ({
  existingPois,
  activeTrip,
  jpyToCny,
  onClose,
}) => {
  const { setActiveTripId, setSelectedDayIndex, setUndoTripSnapshot, flyTo } = useAppStore();

  const [cities, setCities] = useState<{ name: string; days: number }[]>([
    { name: '东京', days: 2 },
    { name: '京都', days: 2 },
    { name: '大阪', days: 1 },
  ]);
  const [startDate, setStartDate] = useState(() => getDefaultFutureDate(14));
  const [travelers, setTravelers] = useState(activeTrip?.travelers ?? 2);
  const [budgetStyle, setBudgetStyle] =
    useState<AIPlanPreferences['budgetStyle']>('value_with_must_haves');
  const [budgetCapStr, setBudgetCapStr] = useState<string>('');
  const [pace, setPace] = useState<TripPace>('balanced');
  const [mobility, setMobility] = useState<MobilityPreference>('standard');
  const [interests, setInterests] = useState<string[]>([
    '米其林/必比登美食',
    '小红书高赞机位',
    '世界遗产古迹',
  ]);
  const [withLargeLuggage, setWithLargeLuggage] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [previewPlan, setPreviewPlan] = useState<GeneratedPlanOutput | null>(null);
  const [applying, setApplying] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const toggleInterest = (tag: string) => {
    setInterests((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const addCityRow = () => setCities((prev) => [...prev, { name: '奈良', days: 1 }]);
  const removeCityRow = (idx: number) => setCities((prev) => prev.filter((_, i) => i !== idx));

  const mergedPoiMap = useMemo(() => {
    const map = new Map<string, POI>();
    existingPois.forEach((p) => map.set(p.id, p));
    previewPlan?.newPois.forEach((p) => map.set(p.id, p));
    return map;
  }, [existingPois, previewPlan]);

  const previewBudget = useMemo(() => {
    if (!previewPlan) return null;
    return estimateTripBudgetCny(
      previewPlan.trip,
      [...existingPois, ...previewPlan.newPois],
      jpyToCny
    );
  }, [previewPlan, existingPois, jpyToCny]);

  const budgetCapNum = Number(budgetCapStr) > 0 ? Number(budgetCapStr) : undefined;

  const handleGeneratePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    const validCities = cities.filter((c) => c.name.trim() && c.days > 0);
    if (validCities.length === 0) return;
    setGenerating(true);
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

  const handleApplyPlan = async (mode: 'overwrite_active' | 'create_new') => {
    if (!previewPlan) return;
    setApplying(true);
    try {
      if (previewPlan.newPois.length > 0) {
        await db.pois.bulkPut(previewPlan.newPois);
      }

      if (mode === 'overwrite_active' && activeTrip) {
        // 保存撤销快照，支持在行程工作台一键还原
        setUndoTripSnapshot({
          tripId: activeTrip.id,
          previousTrip: JSON.parse(JSON.stringify(activeTrip)) as Trip,
          reason: `AI 智能覆写为「${previewPlan.trip.title}」`,
          createdAt: Date.now(),
        });
        const mergedTrip: Trip = {
          ...previewPlan.trip,
          id: activeTrip.id,
          isDemo: false,
          createdAt: activeTrip.createdAt,
          updatedAt: Date.now(),
        };
        await db.trips.put(mergedTrip);
        setActiveTripId(activeTrip.id);
        setSelectedDayIndex(0);
        setResultMsg('已覆写当前行程档案（工作台顶部支持一键撤销还原）！');
      } else {
        await db.trips.put(previewPlan.trip);
        setActiveTripId(previewPlan.trip.id);
        setSelectedDayIndex(0);
        setResultMsg(`已新建旅行档案「${previewPlan.trip.title}」并一键落图！`);
      }

      const firstPoiId = previewPlan.trip.days[0]?.items[0]?.poiId;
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
  const previewStopsCount = previewPlan
    ? previewPlan.trip.days.reduce((sum, d) => sum + d.items.length, 0)
    : 0;

  return (
    <div className="fixed inset-0 z-[900] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {previewPlan ? 'AI 方案预览与差异确认' : 'AI 智能约束规划'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {previewPlan
                  ? '核对预算、节奏与每日节点后，选择覆写（支持撤销）或存为新档案'
                  : '支持预算上限、节奏与体力约束 · 先预览再决定是否应用'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ==================== Step 1: 约束配置表单 ==================== */}
        {!previewPlan && (
          <form onSubmit={handleGeneratePreview} className="p-5 overflow-y-auto space-y-4">
            {/* 多城串联 */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">目的地串联（支持单城或多城）</label>
                <button
                  type="button"
                  onClick={addCityRow}
                  className="text-xs font-semibold text-indigo-600 flex items-center gap-0.5"
                >
                  <Plus className="w-3.5 h-3.5" /> 加一站城市
                </button>
              </div>
              <div className="space-y-1.5">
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
                      placeholder="城市名，如 东京 / 京都 / 巴黎"
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium"
                    />
                    <input
                      type="number"
                      min={1}
                      max={14}
                      value={c.days}
                      onChange={(e) =>
                        setCities((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, days: Number(e.target.value) || 1 } : row
                          )
                        )
                      }
                      className="w-16 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-center"
                    />
                    <span className="text-xs text-slate-500">天</span>
                    {cities.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeCityRow(idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 日期、人数与预算上限 */}
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-xs font-bold text-slate-700">出发日期</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-bold text-slate-700">出行人数</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={travelers}
                  onChange={(e) => setTravelers(Number(e.target.value) || 1)}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-bold text-slate-700">预算上限 (¥)</span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={budgetCapStr}
                  onChange={(e) => setBudgetCapStr(e.target.value)}
                  placeholder="留空不限"
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                />
              </label>
            </div>

            {/* 行程节奏 */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700">行程节奏强度</span>
              <div className="grid grid-cols-3 gap-1.5">
                {PACE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPace(opt.value)}
                    className={`p-2 rounded-xl border text-left transition ${
                      pace === opt.value
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        pace === opt.value ? 'text-indigo-100' : 'text-slate-500'
                      }`}
                    >
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* 预算风格与体力/无障碍约束 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-700">消费档次策略</span>
                <select
                  value={budgetStyle}
                  onChange={(e) => setBudgetStyle(e.target.value as AIPlanPreferences['budgetStyle'])}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium"
                >
                  <option value="value_with_must_haves">高性价比优先（必吃必去不受限）</option>
                  <option value="budget">极致省钱背包客</option>
                  <option value="comfort">舒适品质均衡</option>
                  <option value="luxury">轻奢体验优先</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-bold text-slate-700">体力与交通约束</span>
                <select
                  value={mobility}
                  onChange={(e) => setMobility(e.target.value as MobilityPreference)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium"
                >
                  {MOBILITY_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* 兴趣标签 */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-700">兴趣标签</span>
              <div className="flex flex-wrap gap-1.5">
                {INTEREST_OPTIONS.map((tag) => (
                  <button
                    type="button"
                    key={tag}
                    onClick={() => toggleInterest(tag)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border transition ${
                      interests.includes(tag)
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={withLargeLuggage}
                onChange={(e) => setWithLargeLuggage(e.target.checked)}
                className="rounded text-indigo-600"
              />
              携带大件行李（优先避开无电梯换乘与暴走动线）
            </label>

            <button
              type="submit"
              disabled={generating}
              className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-lg disabled:opacity-60 transition"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  正在按约束生成方案预览...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  生成方案预览与预算核对
                </>
              )}
            </button>
          </form>
        )}

        {/* ==================== Step 2: 方案预览与差异对比 ==================== */}
        {previewPlan && previewBudget && (
          <div className="p-5 overflow-y-auto space-y-4">
            {/* 摘要与引擎标识 */}
            <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900">{previewPlan.trip.title}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {previewPlan.trip.startDate} ~ {previewPlan.trip.endDate} ·{' '}
                    {previewPlan.trip.days.length} 天 · {previewStopsCount} 个节点 ·{' '}
                    {previewPlan.trip.travelers} 人
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-white border border-indigo-200 text-[10px] font-bold text-indigo-700 shrink-0">
                  {previewPlan.engineUsed === 'byok_llm' ? 'BYOK 大模型' : '本地智能引擎'}
                </span>
              </div>

              {/* 预算估算 vs 上限 */}
              <div
                className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                  budgetCapNum && previewBudget.totalCny > budgetCapNum
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-white border-indigo-100 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>预估总花销（住宿+餐饮+门票+市内交通）</span>
                  <span className="text-sm">≈ ¥{previewBudget.totalCny.toLocaleString()}</span>
                </div>
                <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>住宿 ¥{previewBudget.hotelCny}</span>
                  <span>餐饮 ¥{previewBudget.foodCny}</span>
                  <span>门票 ¥{previewBudget.attractionCny}</span>
                  <span>交通 ¥{previewBudget.transitCny}</span>
                </div>
                {budgetCapNum && (
                  <div className="text-[11px] font-semibold flex items-center gap-1 pt-0.5">
                    {previewBudget.totalCny > budgetCapNum ? (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>
                          超出设定上限 ¥{budgetCapNum.toLocaleString()} 约 ¥
                          {(previewBudget.totalCny - budgetCapNum).toLocaleString()}（可切换更经济酒店或返回调整）
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="text-emerald-700">
                          符合预算上限 ¥{budgetCapNum.toLocaleString()}（余量 ¥
                          {(budgetCapNum - previewBudget.totalCny).toLocaleString()}）
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 与当前行程的差异对比（Diff） */}
            {activeTrip && (
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                <div className="font-bold text-slate-800">与当前行程「{activeTrip.title}」对比</div>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-xl bg-white border border-slate-200">
                    <div className="text-slate-400">当前档案</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {activeTrip.days.length} 天 · {activeStopsCount} 个节点
                    </div>
                  </div>
                  <div className="p-2 rounded-xl bg-indigo-50/70 border border-indigo-200">
                    <div className="text-indigo-600">新生成方案</div>
                    <div className="font-bold text-indigo-950 mt-0.5">
                      {previewPlan.trip.days.length} 天 · {previewStopsCount} 个节点（+
                      {previewPlan.newPois.length} 新地点）
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 每日节点预览 */}
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {previewPlan.trip.days.map((d) => (
                <div
                  key={d.dayIndex}
                  className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1"
                >
                  <div className="text-xs font-bold text-slate-900">
                    Day {d.dayIndex + 1} · {d.city}（{d.date}）
                  </div>
                  <div className="space-y-0.5">
                    {d.items.map((it) => {
                      const p = mergedPoiMap.get(it.poiId);
                      return (
                        <div key={it.id} className="text-[11px] text-slate-600 flex items-center gap-1.5">
                          <span className="font-mono text-indigo-600 shrink-0">
                            {it.startTime}-{it.endTime}
                          </span>
                          <span className="truncate">{it.customTitle || p?.name.zh || it.poiId}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {resultMsg && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{resultMsg}</span>
              </div>
            )}

            {/* 确认操作区 */}
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                {activeTrip && (
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => handleApplyPlan('overwrite_active')}
                    className="py-2.5 px-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    覆盖当前行程（可撤销）
                  </button>
                )}
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => handleApplyPlan('create_new')}
                  className={`${
                    activeTrip ? '' : 'col-span-2'
                  } py-2.5 px-3 rounded-2xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-60 transition`}
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  存为新旅行档案
                </button>
              </div>
              <button
                type="button"
                disabled={applying}
                onClick={() => setPreviewPlan(null)}
                className="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> 返回调整约束条件
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
