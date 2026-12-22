import React, { useMemo, useState } from 'react';
import {
  BookmarkCheck,
  CheckSquare,
  RotateCcw,
  Square,
  Star,
  Trash2,
  Wand2,
} from 'lucide-react';
import { db } from '../../db/schema';
import type { PackingItem, Trip } from '../../types';

const GROUP_LABEL: Record<PackingItem['group'], string> = {
  documents: '证件与保单',
  transit_money: '交通卡与现金',
  electronics: '电子与充电',
  clothing: '衣物鞋帽',
  medicine: '常备药品',
};

const ESSENTIALS_STORAGE_KEY = 'wayfarer_packing_essentials_v2';

interface EssentialTemplate {
  id: string;
  group: PackingItem['group'];
  label: string;
}

const DEFAULT_ESSENTIALS: EssentialTemplate[] = [
  { id: 'ess-1', group: 'documents', label: '护照原件（有效期 > 6个月）+ 首页照片备份' },
  { id: 'ess-2', group: 'documents', label: '纸质往返机票与酒店确认单备份' },
  { id: 'ess-3', group: 'transit_money', label: 'Visa / Mastercard 芯片信用卡 + 少量当地现金' },
  { id: 'ess-4', group: 'electronics', label: '全球通用转换插头 + 多口氮化镓快充头' },
  { id: 'ess-5', group: 'electronics', label: '10000mAh 充电宝（随身登机）+ 数据线' },
  { id: 'ess-6', group: 'electronics', label: '手机挂绳 / eSIM 漫游开通确认' },
  { id: 'ess-7', group: 'medicine', label: '常备药（布洛芬/蒙脱石散/创可贴/晕车药）' },
  { id: 'ess-8', group: 'clothing', label: '晴雨两用超轻折叠伞 + 暴走舒适运动鞋' },
];

function loadEssentialsLibrary(): EssentialTemplate[] {
  try {
    const raw = localStorage.getItem(ESSENTIALS_STORAGE_KEY);
    if (!raw) return DEFAULT_ESSENTIALS;
    const parsed = JSON.parse(raw) as EssentialTemplate[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_ESSENTIALS;
  } catch {
    return DEFAULT_ESSENTIALS;
  }
}

interface TripPackingPanelProps {
  trip?: Trip;
  packingItems: PackingItem[];
}

export const TripPackingPanel: React.FC<TripPackingPanelProps> = ({ trip, packingItems }) => {
  const [season, setSeason] = useState<'spring' | 'summer' | 'autumn' | 'winter'>('spring');
  const [groupFilter, setGroupFilter] = useState<PackingItem['group'] | 'all'>('all');
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemGroup, setNewItemGroup] = useState<PackingItem['group']>('clothing');
  const [essentials, setEssentials] = useState<EssentialTemplate[]>(loadEssentialsLibrary);
  const [quickLibOpen, setQuickLibOpen] = useState(false);
  const [selectedEssIds, setSelectedEssIds] = useState<string[]>([]);
  const [newEssLabel, setNewEssLabel] = useState('');
  const [newEssGroup, setNewEssGroup] = useState<PackingItem['group']>('documents');

  const persistEssentials = (next: EssentialTemplate[]) => {
    setEssentials(next);
    try {
      localStorage.setItem(ESSENTIALS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 忽略存储配额限制
    }
  };

  const filteredItems = useMemo(() => {
    if (groupFilter === 'all') return packingItems;
    return packingItems.filter((item) => item.group === groupFilter);
  }, [packingItems, groupFilter]);

  if (!trip) return null;

  const checkedCount = packingItems.filter((i) => i.checked).length;
  const packingPct = packingItems.length ? Math.round((checkedCount / packingItems.length) * 100) : 0;

  const handleGenerateSmartPacking = async () => {
    const daysCount = Math.max(1, trip.days.length);
    const seasonItems: Record<typeof season, { label: string; reason: string }> = {
      spring: { label: `防风薄外套 + ${daysCount}套换洗衣物`, reason: '春季早晚温差大' },
      summer: { label: `高倍防晒霜 + 便携小风扇 + ${daysCount}套透气夏装`, reason: '夏季户外暴走防晒' },
      autumn: { label: `针织开衫/风衣 + 折叠伞 + ${daysCount}套换洗衣物`, reason: '秋季舒适但偶有阵雨' },
      winter: { label: `保暖羽绒服 + 围巾手套 + 暖宝宝`, reason: '冬季防寒保暖' },
    };

    const existingLabels = new Set(packingItems.map((i) => i.label.trim()));
    const rawCandidates: PackingItem[] = [
      {
        id: `pk-gen-1-${Date.now()}`,
        tripId: trip.id,
        group: 'clothing',
        label: seasonItems[season].label,
        checked: false,
        reason: seasonItems[season].reason,
      },
      {
        id: `pk-gen-2-${Date.now()}`,
        tripId: trip.id,
        group: 'electronics',
        label: '全球通用转换插头 + 10000mAh 充电宝（随身登机）',
        checked: false,
        reason: `行程共 ${daysCount} 天，导航拍照耗电高`,
      },
      {
        id: `pk-gen-3-${Date.now()}`,
        tripId: trip.id,
        group: 'documents',
        label: '境外旅行险保单电子版 + 紧急联系人备份',
        checked: false,
        reason: '可在工具箱离线电子票夹同步留存',
      },
    ];
    const candidates = rawCandidates.filter((c) => !existingLabels.has(c.label.trim()));

    if (candidates.length > 0) {
      await db.packingItems.bulkPut(candidates);
    }
  };

  const handleResetChecked = async () => {
    const checkedItems = packingItems.filter((i) => i.checked);
    if (checkedItems.length === 0) return;
    await db.packingItems.bulkPut(checkedItems.map((i) => ({ ...i, checked: false })));
  };

  const handleAddPackingItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemLabel.trim()) return;
    await db.packingItems.put({
      id: `pk-${Date.now()}`,
      tripId: trip.id,
      group: newItemGroup,
      label: newItemLabel.trim(),
      checked: false,
    });
    setNewItemLabel('');
  };

  const handleBatchImportEssentials = async () => {
    const targets =
      selectedEssIds.length > 0
        ? essentials.filter((e) => selectedEssIds.includes(e.id))
        : essentials;
    const existingLabels = new Set(packingItems.map((i) => i.label.trim()));
    const toInsert: PackingItem[] = targets
      .filter((t) => !existingLabels.has(t.label.trim()))
      .map((t, idx) => ({
        id: `pk-ess-${Date.now()}-${idx}`,
        tripId: trip.id,
        group: t.group,
        label: t.label,
        checked: false,
        reason: '来自全局常用物品快捷库',
      }));
    if (toInsert.length > 0) {
      await db.packingItems.bulkPut(toInsert);
    }
    setSelectedEssIds([]);
    setQuickLibOpen(false);
  };

  const handleAddEssentialTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEssLabel.trim()) return;
    const next = [
      ...essentials,
      { id: `ess-${Date.now()}`, group: newEssGroup, label: newEssLabel.trim() },
    ];
    persistEssentials(next);
    setNewEssLabel('');
  };

  const handleSaveItemToEssentials = (item: PackingItem) => {
    if (essentials.some((e) => e.label.trim() === item.label.trim())) return;
    persistEssentials([
      ...essentials,
      { id: `ess-${Date.now()}`, group: item.group, label: item.label },
    ]);
  };

  return (
    <div className="space-y-3 pb-6">
      {/* 进度与快捷操作卡 */}
      <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-indigo-950">
          <span>
            本行程专属行李 · 已打包 {checkedCount} / {packingItems.length} 项
          </span>
          <div className="flex items-center gap-2">
            <span>{packingPct}%</span>
            {checkedCount > 0 && (
              <button
                type="button"
                onClick={handleResetChecked}
                className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-0.5"
                title="重置全部为未勾选"
              >
                <RotateCcw className="w-3 h-3" /> 重置
              </button>
            )}
          </div>
        </div>
        <div className="h-2 rounded-full bg-white overflow-hidden">
          <div className="h-full bg-indigo-600 transition-all" style={{ width: `${packingPct}%` }} />
        </div>
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          <select
            value={season}
            onChange={(e) => setSeason(e.target.value as typeof season)}
            className="px-2 py-1.5 rounded-xl bg-white border border-indigo-200 text-xs font-medium"
          >
            <option value="spring">春季</option>
            <option value="summer">夏季</option>
            <option value="autumn">秋季</option>
            <option value="winter">冬季</option>
          </select>
          <button
            type="button"
            onClick={handleGenerateSmartPacking}
            className="flex-1 py-1.5 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1 transition"
          >
            <Wand2 className="w-3.5 h-3.5" />
            按天数+季节补齐
          </button>
          <button
            type="button"
            onClick={() => setQuickLibOpen((v) => !v)}
            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1 transition ${
              quickLibOpen
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-indigo-700 border-indigo-200'
            }`}
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
            常用物品库 ({essentials.length})
          </button>
        </div>
      </div>

      {/* 全局常用物品快捷库 */}
      {quickLibOpen && (
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900">全局常用物品快捷库（跨行程永久复用）</span>
            <button
              type="button"
              onClick={handleBatchImportEssentials}
              className="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition"
            >
              {selectedEssIds.length > 0
                ? `导入已选 (${selectedEssIds.length})`
                : '一键全部导入本行程'}
            </button>
          </div>

          <div className="space-y-1 max-h-44 overflow-y-auto">
            {essentials.map((ess) => {
              const checked = selectedEssIds.includes(ess.id);
              return (
                <div
                  key={ess.id}
                  onClick={() =>
                    setSelectedEssIds((prev) =>
                      prev.includes(ess.id) ? prev.filter((id) => id !== ess.id) : [...prev, ess.id]
                    )
                  }
                  className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2 cursor-pointer text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {checked ? (
                      <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                    )}
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 shrink-0">
                      {GROUP_LABEL[ess.group]}
                    </span>
                    <span className="truncate text-slate-800">{ess.label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      persistEssentials(essentials.filter((x) => x.id !== ess.id));
                    }}
                    className="text-slate-300 hover:text-rose-500 p-0.5 shrink-0"
                    title="从常用库删除"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddEssentialTemplate} className="flex gap-1.5 pt-1">
            <select
              value={newEssGroup}
              onChange={(e) => setNewEssGroup(e.target.value as PackingItem['group'])}
              className="px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px]"
            >
              {(Object.keys(GROUP_LABEL) as PackingItem['group'][]).map((g) => (
                <option key={g} value={g}>
                  {GROUP_LABEL[g]}
                </option>
              ))}
            </select>
            <input
              value={newEssLabel}
              onChange={(e) => setNewEssLabel(e.target.value)}
              placeholder="新增常备物品至全局快捷库..."
              className="flex-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
            />
            <button type="submit" className="px-2.5 py-1.5 rounded-xl bg-zinc-900 text-white text-xs font-bold">
              存入库
            </button>
          </form>
        </div>
      )}

      {/* 分类筛选条 */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setGroupFilter('all')}
          className={`px-2.5 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap border transition ${
            groupFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          全部 ({packingItems.length})
        </button>
        {(Object.keys(GROUP_LABEL) as PackingItem['group'][]).map((g) => {
          const count = packingItems.filter((i) => i.group === g).length;
          return (
            <button
              key={g}
              type="button"
              onClick={() => setGroupFilter(g)}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap border transition ${
                groupFilter === g
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {GROUP_LABEL[g]} ({count})
            </button>
          );
        })}
      </div>

      {/* 手动新增物品 */}
      <form onSubmit={handleAddPackingItem} className="flex gap-1.5">
        <select
          value={newItemGroup}
          onChange={(e) => setNewItemGroup(e.target.value as PackingItem['group'])}
          className="px-2 py-2 rounded-xl bg-slate-100 text-xs"
        >
          {(Object.keys(GROUP_LABEL) as PackingItem['group'][]).map((g) => (
            <option key={g} value={g}>
              {GROUP_LABEL[g]}
            </option>
          ))}
        </select>
        <input
          value={newItemLabel}
          onChange={(e) => setNewItemLabel(e.target.value)}
          placeholder="新增本行程专属物品..."
          className="flex-1 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
        />
        <button type="submit" className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
          添加
        </button>
      </form>

      {/* 行李清单列表 */}
      {filteredItems.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-1.5">
          <div className="text-xs font-semibold text-slate-700">当前分类暂无行李项</div>
          <div className="text-[11px] text-slate-500">可点击上方「常用物品库」一键导入，或手动添加本行程物品</div>
        </div>
      ) : (
        <div className="space-y-1.5">
          {filteredItems.map((item) => {
            const inEssentials = essentials.some((e) => e.label.trim() === item.label.trim());
            return (
              <div
                key={item.id}
                onClick={() => db.packingItems.update(item.id, { checked: !item.checked })}
                className={`p-3 rounded-2xl border flex items-start justify-between gap-2 cursor-pointer transition ${
                  item.checked ? 'bg-slate-50 border-slate-200 opacity-65' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {item.checked ? (
                    <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-medium">
                        {GROUP_LABEL[item.group]}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          item.checked ? 'line-through text-slate-500' : 'text-slate-900'
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>
                    {item.reason && <div className="text-[11px] text-slate-500 mt-0.5">{item.reason}</div>}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!inEssentials && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSaveItemToEssentials(item);
                      }}
                      className="p-1 text-slate-300 hover:text-amber-500"
                      title="收藏至全局常用物品库"
                    >
                      <Star className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      db.packingItems.delete(item.id);
                    }}
                    className="p-1 text-slate-300 hover:text-rose-500"
                    title="删除该项"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
