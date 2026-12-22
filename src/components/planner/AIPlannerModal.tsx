import React, { useState } from 'react';
import { Sparkles, Plus, Trash2, X, Loader2, CheckCircle2 } from 'lucide-react';
import type { AIPlanPreferences, POI } from '../../types';
import { db } from '../../db/schema';
import { generateSmartTripPlan, getDefaultFutureDate } from '../../services/plannerEngine';
import { useAppStore } from '../../stores/useAppStore';

interface AIPlannerModalProps {
  existingPois: POI[];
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

export const AIPlannerModal: React.FC<AIPlannerModalProps> = ({ existingPois, onClose }) => {
  const { setActiveTripId, flyTo } = useAppStore();

  const [cities, setCities] = useState<{ name: string; days: number }[]>([
    { name: '东京', days: 2 },
    { name: '京都', days: 2 },
    { name: '大阪', days: 1 },
  ]);
  const [startDate, setStartDate] = useState(() => getDefaultFutureDate(14));
  const [travelers, setTravelers] = useState(2);
  const [budgetStyle, setBudgetStyle] =
    useState<AIPlanPreferences['budgetStyle']>('value_with_must_haves');
  const [interests, setInterests] = useState<string[]>(['米其林/必比登美食', '小红书高赞机位', '世界遗产古迹']);
  const [withLargeLuggage, setWithLargeLuggage] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  const toggleInterest = (tag: string) => {
    setInterests((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const addCityRow = () => setCities((prev) => [...prev, { name: '奈良', days: 1 }]);
  const removeCityRow = (idx: number) => setCities((prev) => prev.filter((_, i) => i !== idx));

  const handleGenerate = async (e: React.FormEvent) => {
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
          interests,
          withLargeLuggage,
        },
        existingPois
      );
      if (res.newPois.length > 0) {
        await db.pois.bulkPut(res.newPois);
      }
      await db.trips.put(res.trip);
      setActiveTripId(res.trip.id);

      const firstPoiId = res.trip.days[0]?.items[0]?.poiId;
      const firstPoi = [...existingPois, ...res.newPois].find((p) => p.id === firstPoiId);
      if (firstPoi) flyTo(firstPoi.coords, 11);

      setResultMsg(
        `已通过${res.engineUsed === 'byok_llm' ? ' BYOK 大模型' : '本地 0 成本智能引擎'}生成「${res.trip.title}」并一键落图！`
      );
      setTimeout(() => onClose(), 1100);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[900] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">模式 A：AI 智能自动规划</h3>
              <p className="text-[11px] text-slate-500">无 Key 0 成本可用 · 填入 BYOK Key 自动升级大模型</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleGenerate} className="p-5 overflow-y-auto space-y-4">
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
                        prev.map((row, i) => (i === idx ? { ...row, days: Number(e.target.value) || 1 } : row))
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

          {/* 日期与人数 */}
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs font-bold text-slate-700">出发日期</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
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
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </label>
          </div>

          {/* 预算策略 */}
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">预算与口碑策略</span>
            <select
              value={budgetStyle}
              onChange={(e) => setBudgetStyle(e.target.value as AIPlanPreferences['budgetStyle'])}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium"
            >
              <option value="value_with_must_haves">高性价比优先（但全网强推必吃/必去不受价限）</option>
              <option value="budget">极致省钱背包客</option>
              <option value="comfort">舒适品质均衡</option>
              <option value="luxury">轻奢体验优先</option>
            </select>
          </label>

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
            携带大件行李（自动优先避开无电梯换乘与暴走动线）
          </label>

          {resultMsg && (
            <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{resultMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={generating}
            className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-lg disabled:opacity-60 transition"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                正在编排顺路动线并落图...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                一键生成结构化方案并落图
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
