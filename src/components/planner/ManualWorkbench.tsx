import React, { useMemo, useState } from 'react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Sparkles,
  GripVertical,
  Navigation,
  AlertTriangle,
  Wand2,
  CloudRain,
  Plus,
  Trash2,
  Search,
  Loader2,
  Utensils,
} from 'lucide-react';
import type { ItineraryItem, POI, Trip } from '../../types';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';
import {
  auditTripDay,
  estimateLegDistanceKm,
  optimizeDayItemsOrder,
} from '../../services/plannerEngine';
import { searchGlobalPlace, type GeocodeResult } from '../../services/freeApi';

interface SortableItemProps {
  item: ItineraryItem;
  poi: POI;
  nextPoi: POI | null;
  hasClosedConflict: boolean;
  onSelectPoi: (poi: POI) => void;
  onOpenRoute: (originId: string, destId: string) => void;
  onUpdateTime: (itemId: string, startTime: string) => void;
  onDelete: (itemId: string) => void;
  onToggleRainyBackup?: (itemId: string) => void;
  backupPoiName?: string;
}

const SortableItineraryCard: React.FC<SortableItemProps> = ({
  item,
  poi,
  nextPoi,
  hasClosedConflict,
  onSelectPoi,
  onOpenRoute,
  onUpdateTime,
  onDelete,
  onToggleRainyBackup,
  backupPoiName,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : undefined,
  };

  const legKm = estimateLegDistanceKm(poi, nextPoi ?? undefined);

  return (
    <div ref={setNodeRef} style={style} className="space-y-1">
      <div
        className={`p-2.5 rounded-2xl bg-white border transition ${
          hasClosedConflict
            ? 'border-rose-400 bg-rose-50/40'
            : isDragging
            ? 'border-indigo-500 shadow-lg'
            : 'border-slate-200/90'
        }`}
      >
        <div className="flex items-start gap-2">
          {/* 触摸/鼠标拖拽手柄 */}
          <button
            {...attributes}
            {...listeners}
            className="p-1 text-slate-400 hover:text-indigo-600 cursor-grab active:cursor-grabbing touch-none mt-0.5"
            title="按住拖拽调整顺序"
          >
            <GripVertical className="w-4 h-4" />
          </button>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <input
                  type="time"
                  value={item.startTime}
                  onChange={(e) => onUpdateTime(item.id, e.target.value)}
                  className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded-lg w-[72px] shrink-0"
                />
                <button
                  onClick={() => onSelectPoi(poi)}
                  className="text-xs font-bold text-slate-900 hover:text-indigo-600 truncate text-left"
                >
                  {poi.name.zh}
                </button>
              </div>
              <button
                onClick={() => onDelete(item.id)}
                className="p-1 text-slate-300 hover:text-rose-500 shrink-0"
                title="移除节点"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
              <span>{poi.openingHoursText}</span>
              {poi.ratings[0] && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                  {poi.ratings[0].label}
                </span>
              )}
            </div>

            {item.note && <p className="text-[11px] text-slate-600">{item.note}</p>}

            {hasClosedConflict && (
              <div className="text-[11px] font-semibold text-rose-700 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                闭馆冲突：{poi.closedNote || '当日可能闭馆'}
              </div>
            )}

            {backupPoiName && onToggleRainyBackup && (
              <button
                onClick={() => onToggleRainyBackup(item.id)}
                className="mt-1 px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-[11px] font-medium text-sky-700 inline-flex items-center gap-1"
              >
                <CloudRain className="w-3 h-3" />
                切换雨天备选：{backupPoiName}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 两点间自动联动全交通路由卡片 */}
      {nextPoi && (
        <div className="pl-7 py-0.5 flex items-center">
          <button
            onClick={() => onOpenRoute(poi.id, nextPoi.id)}
            className="px-2.5 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 text-[11px] font-semibold text-indigo-700 flex items-center gap-1.5 transition"
          >
            <Navigation className="w-3 h-3 shrink-0" />
            <span className="truncate">
              {legKm !== null ? `约 ${legKm}km · ` : ''}
              查看如何到达 {nextPoi.name.zh}（8 方式对比）
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

interface ManualWorkbenchProps {
  trips: Trip[];
  activeTrip?: Trip;
  pois: POI[];
  onOpenAIPlanner: () => void;
}

export const ManualWorkbench: React.FC<ManualWorkbenchProps> = ({
  trips,
  activeTrip,
  pois,
  onOpenAIPlanner,
}) => {
  const {
    setActiveTripId,
    selectedDayIndex,
    setSelectedDayIndex,
    setSelectedPoiId,
    setActiveTab,
    flyTo,
    openRouteBetween,
  } = useAppStore();

  const [addingMode, setAddingMode] = useState(false);
  const [pickPoiId, setPickPoiId] = useState('');
  const [newTime, setNewTime] = useState('15:00');
  const [geoQuery, setGeoQuery] = useState('');
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoHits, setGeoHits] = useState<GeocodeResult[]>([]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 5 } })
  );

  const poiMap = useMemo(() => new Map(pois.map((p) => [p.id, p])), [pois]);

  if (!activeTrip) return null;

  const safeDayIndex = Math.min(selectedDayIndex, Math.max(0, activeTrip.days.length - 1));
  const currentDay = activeTrip.days[safeDayIndex];
  const audit = currentDay ? auditTripDay(currentDay, poiMap) : null;
  const conflictIds = new Set(audit?.closedConflicts.map((c) => c.itemId) ?? []);

  const nearbyFoods = pois.filter(
    (p) => p.category === 'food' && (!currentDay?.city || currentDay.city.includes(p.city) || p.city.includes(currentDay.city))
  );

  const persistDayItems = async (updatedItems: ItineraryItem[]) => {
    const newDays = activeTrip.days.map((d, idx) =>
      idx === safeDayIndex ? { ...d, items: updatedItems } : d
    );
    await db.trips.update(activeTrip.id, { days: newDays, updatedAt: Date.now() });
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !currentDay) return;
    const oldIndex = currentDay.items.findIndex((i) => i.id === active.id);
    const newIndex = currentDay.items.findIndex((i) => i.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(currentDay.items, oldIndex, newIndex).map((item, idx) => ({
      ...item,
      order: idx,
    }));
    await persistDayItems(reordered);
  };

  const handleOptimizeRoute = async () => {
    if (!currentDay) return;
    const opt = optimizeDayItemsOrder(currentDay.items, poiMap);
    await persistDayItems(opt);
  };

  const handleToggleRainyBackup = async (itemId: string) => {
    if (!currentDay) return;
    const updated = currentDay.items.map((it) => {
      if (it.id !== itemId || !it.rainyDayBackupPoiId) return it;
      return {
        ...it,
        poiId: it.rainyDayBackupPoiId,
        rainyDayBackupPoiId: it.poiId,
        note: '已切换至雨天室内备选（再次点击可还原）',
      };
    });
    await persistDayItems(updated);
  };

  const handleAddExistingPoi = async () => {
    if (!pickPoiId || !currentDay) return;
    const newItem: ItineraryItem = {
      id: `item-${Date.now()}`,
      dayIndex: safeDayIndex,
      order: currentDay.items.length,
      startTime: newTime,
      endTime: newTime,
      poiId: pickPoiId,
      note: '手动添加，已自动联动交通与百科',
    };
    await persistDayItems([...currentDay.items, newItem]);
    setAddingMode(false);
    setPickPoiId('');
  };

  const handleGlobalSearchAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!geoQuery.trim()) return;
    setGeoLoading(true);
    try {
      const res = await searchGlobalPlace(geoQuery);
      setGeoHits(res);
    } finally {
      setGeoLoading(false);
    }
  };

  const handleConfirmGeoHit = async (hit: GeocodeResult) => {
    if (!currentDay) return;
    const newPoi: POI = {
      id: `poi-custom-${Date.now()}`,
      city: currentDay.city.split('→')[0].trim() || '自定义',
      country: '全球',
      category: 'attraction',
      name: { zh: hit.shortName, en: hit.shortName },
      coords: { lat: hit.lat, lng: hit.lng },
      address: hit.displayName,
      images: ['https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800&q=80'],
      tags: ['手动添加', '自动补全坐标'],
      isBookmarked: true,
      openingHoursText: '09:00 - 18:00（点击谷歌地图核对实时营业时间）',
      closedDays: [],
      ratings: [{ platform: 'google', label: '已落图坐标', isLocalBias: true }],
      highlights: ['已自动接入全交通 8 方式路线与周边美食推荐'],
      pitfallWarnings: [],
    };
    await db.pois.put(newPoi);
    const newItem: ItineraryItem = {
      id: `item-${Date.now()}`,
      dayIndex: safeDayIndex,
      order: currentDay.items.length,
      startTime: newTime,
      endTime: newTime,
      poiId: newPoi.id,
      note: '全球搜索自动补全落点',
    };
    await persistDayItems([...currentDay.items, newItem]);
    flyTo(newPoi.coords, 14);
    setGeoHits([]);
    setGeoQuery('');
    setAddingMode(false);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* 顶部行程切换 + AI 规划入口 */}
      <div className="flex items-center justify-between gap-2">
        <select
          value={activeTrip.id}
          onChange={(e) => {
            setActiveTripId(e.target.value);
            setSelectedDayIndex(0);
          }}
          className="flex-1 min-w-0 px-3 py-2 rounded-2xl bg-slate-100 text-xs font-bold text-slate-900 truncate"
        >
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        <button
          onClick={onOpenAIPlanner}
          className="px-3 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 shrink-0 shadow-sm transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
          AI 规划
        </button>
      </div>

      {/* 按天切换横向条 */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {activeTrip.days.map((d) => (
          <button
            key={d.dayIndex}
            onClick={() => setSelectedDayIndex(d.dayIndex)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition ${
              d.dayIndex === safeDayIndex
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            Day {d.dayIndex + 1} · {d.city}
          </button>
        ))}
      </div>

      {currentDay && audit && (
        <div className="space-y-3">
          {/* 当天概览与智能顺路优化栏 */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-900">{currentDay.themeTitle}</div>
                <div className="text-[11px] text-slate-500">
                  {currentDay.date} · 预计总跨度 {audit.totalDistanceKm} km · 按住左侧 ⋮⋮ 可拖拽排序
                </div>
              </div>
              <button
                onClick={() => setAddingMode((v) => !v)}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-indigo-600 flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> 加地点
              </button>
            </div>

            {audit.canOptimizeOrder && (
              <button
                onClick={handleOptimizeRoute}
                className="w-full py-2 px-3 rounded-xl bg-amber-100 hover:bg-amber-200/80 text-amber-950 text-xs font-bold flex items-center justify-center gap-1.5 transition"
              >
                <Wand2 className="w-3.5 h-3.5" />
                检测到动线绕路：一键顺路优化（可省 {(audit.totalDistanceKm - audit.optimizedDistanceKm).toFixed(1)} km）
              </button>
            )}

            {audit.closedConflicts.length > 0 && (
              <div className="p-2 rounded-xl bg-rose-100 text-rose-800 text-[11px] font-semibold">
                ⚠️ 发现 {audit.closedConflicts.length} 处闭馆日冲突，请查看下方标红卡片并调换日期。
              </div>
            )}
          </div>

          {/* 手动添加地点（本地库 + 全球搜索自动补全） */}
          {addingMode && (
            <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-indigo-900">到达时间</span>
                <input
                  type="time"
                  value={newTime}
                  onChange={(e) => setNewTime(e.target.value)}
                  className="px-2 py-1 rounded-xl bg-white border border-slate-200 text-xs font-mono font-bold"
                />
              </div>

              <div className="flex gap-1.5">
                <select
                  value={pickPoiId}
                  onChange={(e) => setPickPoiId(e.target.value)}
                  className="flex-1 px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                >
                  <option value="">从已有攻略库快速选择...</option>
                  {pois.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.city}] {p.name.zh}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleAddExistingPoi}
                  className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                >
                  加入
                </button>
              </div>

              <form onSubmit={handleGlobalSearchAdd} className="space-y-1.5">
                <div className="flex gap-1.5">
                  <input
                    value={geoQuery}
                    onChange={(e) => setGeoQuery(e.target.value)}
                    placeholder="或搜全球任意新地点（如 奈良公园 / 浅草寺）..."
                    className="flex-1 px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1"
                  >
                    {geoLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                    搜全球
                  </button>
                </div>
                {geoHits.length > 0 && (
                  <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-40 overflow-y-auto">
                    {geoHits.map((h) => (
                      <button
                        type="button"
                        key={h.placeId}
                        onClick={() => handleConfirmGeoHit(h)}
                        className="w-full text-left px-2.5 py-2 hover:bg-indigo-50 text-xs"
                      >
                        <div className="font-semibold text-slate-900 truncate">+ {h.shortName}</div>
                        <div className="text-[10px] text-slate-500 truncate">{h.displayName}</div>
                      </button>
                    ))}
                  </div>
                )}
              </form>
            </div>
          )}

          {/* 拖拽排序时间轴 */}
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={currentDay.items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-1.5">
                {currentDay.items.map((item, idx) => {
                  const poi = poiMap.get(item.poiId);
                  const nextItem = currentDay.items[idx + 1];
                  const nextPoi = nextItem ? poiMap.get(nextItem.poiId) ?? null : null;
                  const backupPoi = item.rainyDayBackupPoiId ? poiMap.get(item.rainyDayBackupPoiId) : undefined;
                  if (!poi) return null;

                  return (
                    <SortableItineraryCard
                      key={item.id}
                      item={item}
                      poi={poi}
                      nextPoi={nextPoi}
                      hasClosedConflict={conflictIds.has(item.id)}
                      backupPoiName={backupPoi?.name.zh}
                      onToggleRainyBackup={handleToggleRainyBackup}
                      onSelectPoi={(p) => {
                        setSelectedPoiId(p.id);
                        setActiveTab('explore');
                        flyTo(p.coords, 15);
                      }}
                      onOpenRoute={openRouteBetween}
                      onUpdateTime={(id, startTime) => {
                        const updated = currentDay.items.map((it) =>
                          it.id === id ? { ...it, startTime } : it
                        );
                        persistDayItems(updated);
                      }}
                      onDelete={(id) => {
                        const updated = currentDay.items.filter((it) => it.id !== id);
                        persistDayItems(updated);
                      }}
                    />
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>

          {/* 当日周边必吃美食联动推荐 */}
          {nearbyFoods.length > 0 && (
            <div className="p-3 rounded-2xl bg-orange-50/60 border border-orange-200/80 space-y-2">
              <div className="text-xs font-bold text-orange-900 flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5" />
                当日顺路必吃美食（点击一键加入行程）
              </div>
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {nearbyFoods.map((f) => (
                  <button
                    key={f.id}
                    onClick={async () => {
                      const newItem: ItineraryItem = {
                        id: `item-food-${Date.now()}`,
                        dayIndex: safeDayIndex,
                        order: currentDay.items.length,
                        startTime: '12:30',
                        endTime: '14:00',
                        poiId: f.id,
                        note: '口碑必吃美食',
                      };
                      await persistDayItems([...currentDay.items, newItem]);
                    }}
                    className="px-3 py-2 rounded-xl bg-white border border-orange-200 text-left shrink-0 hover:border-orange-400 transition"
                  >
                    <div className="text-xs font-bold text-slate-900">+ {f.name.zh}</div>
                    <div className="text-[10px] text-orange-700">{f.tags[0]}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
