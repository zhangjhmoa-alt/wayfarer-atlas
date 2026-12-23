import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
  Pencil,
  Check,
  Building2,
  SlidersHorizontal,
  BookmarkPlus,
  Undo2,
  Clock,
  ChevronDown,
  ChevronUp,
  Pin,
  Sun,
} from 'lucide-react';
import type { AIPlanPreferences, ItineraryItem, POI, TransportMode, Trip, TripDay } from '../../types';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';
import {
  addDaysIso,
  auditTripDay,
  autoShiftDaySchedule,
  calcDurationMinutes,
  estimateLegDistanceKm,
  optimizeDayItemsOrder,
  resolveMealSlotByTime,
  type DayScheduleConflict,
} from '../../services/plannerEngine';
import { CredibilityBadge } from '../common/CredibilityBadge';
import { fetchOpenMeteoForecast, type DailyWeatherForecast } from '../../services/freeEnrichmentService';
import { searchGlobalPlace, type GeocodeResult } from '../../services/freeApi';
import {
  buildPoiFromNearbyFood,
  fetchNearbyFoodRecommendations,
  type NearbyFoodSuggestion,
} from '../../services/nearbyFoodService';

const TRANSIT_MODE_OPTIONS: { value: TransportMode; label: string }[] = [
  { value: 'subway', label: '🚇 地铁' },
  { value: 'train_hsr', label: '🚄 火车/高铁' },
  { value: 'bus', label: '🚌 公交车' },
  { value: 'walk', label: '🚶 步行' },
  { value: 'taxi_drive', label: '🚕 打车/自驾' },
  { value: 'bike', label: '🚲 骑行' },
  { value: 'light_rail', label: '🚋 轻轨' },
  { value: 'special', label: '⛴️ 特色交通' },
];

interface SortableItemProps {
  item: ItineraryItem;
  poi: POI;
  poiMap: Map<string, POI>;
  allPois: POI[];
  nextPoi: POI | null;
  totalDays: number;
  currentDayIndex: number;
  currentCity: string;
  hasClosedConflict: boolean;
  isRainyDay?: boolean;
  itemConflicts: DayScheduleConflict[];
  onSelectPoi: (poi: POI) => void;
  onOpenRoute: (originId: string, destId: string) => void;
  onUpdateItem: (itemId: string, patch: Partial<ItineraryItem>) => void;
  onMoveToDay: (itemId: string, targetDayIdx: number) => void;
  onInsertNearbyFood: (afterItemId: string, food: NearbyFoodSuggestion) => Promise<void>;
  onDelete: (itemId: string) => void;
  onToggleRainyBackup?: (itemId: string) => void;
  backupPoiName?: string;
}

const SortableItineraryCard: React.FC<SortableItemProps> = ({
  item,
  poi,
  poiMap,
  allPois,
  nextPoi,
  totalDays,
  currentDayIndex,
  currentCity,
  hasClosedConflict,
  isRainyDay = false,
  itemConflicts,
  onSelectPoi,
  onOpenRoute,
  onUpdateItem,
  onMoveToDay,
  onInsertNearbyFood,
  onDelete,
  onToggleRainyBackup,
  backupPoiName,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(item.customTitle ?? poi.name.zh);
  const [startDraft, setStartDraft] = useState(item.startTime);
  const [endDraft, setEndDraft] = useState(item.endTime);
  const [costDraft, setCostDraft] = useState(String(item.estimatedCostCny ?? ''));
  const [modeDraft, setModeDraft] = useState<TransportMode>(item.selectedTransitMode ?? 'subway');
  const [noteDraft, setNoteDraft] = useState(item.note ?? '');

  const [foodDrawerOpen, setFoodDrawerOpen] = useState(false);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyList, setNearbyList] = useState<NearbyFoodSuggestion[]>([]);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 50 : undefined,
  };

  const legKm = estimateLegDistanceKm(poi, nextPoi ?? undefined);

  const computedDurationMin = calcDurationMinutes(item.startTime, item.endTime);
  const draftDurationMin = calcDurationMinutes(startDraft, endDraft);

  const handleSaveInline = () => {
    onUpdateItem(item.id, {
      customTitle: titleDraft.trim() && titleDraft.trim() !== poi.name.zh ? titleDraft.trim() : undefined,
      startTime: startDraft,
      endTime: endDraft,
      durationMin: draftDurationMin,
      mealSlot: item.mealSlot ? resolveMealSlotByTime(startDraft) : undefined,
      estimatedCostCny: costDraft.trim() ? Number(costDraft) : undefined,
      selectedTransitMode: modeDraft,
      note: noteDraft.trim() || undefined,
    });
    setEditing(false);
  };

  const handleToggleNearbyFood = async () => {
    const nextOpen = !foodDrawerOpen;
    setFoodDrawerOpen(nextOpen);
    if (nextOpen && nearbyList.length === 0) {
      setNearbyLoading(true);
      try {
        const res = await fetchNearbyFoodRecommendations(poi.coords, currentCity, allPois);
        setNearbyList(res);
      } finally {
        setNearbyLoading(false);
      }
    }
  };

  const mealChoices = (item.alternativePoiIds ?? [])
    .map((id) => poiMap.get(id))
    .filter((p): p is POI => Boolean(p));

  return (
    <div ref={setNodeRef} style={style} className="space-y-1">
      <div
        className={`p-3.5 rounded-2xl liquid-glass-card border transition ${
          hasClosedConflict
            ? 'border-[#B83B32]/60 bg-rose-50/50'
            : itemConflicts.length > 0
            ? 'border-amber-400 bg-amber-50/40'
            : isDragging
            ? 'border-[#1E3A4C] shadow-xl'
            : item.isLocked
            ? 'border-[#2E6F68]/40'
            : 'border-[#1E3A4C]/12'
        }`}
      >
        <div className="flex items-start gap-2">
          <button
            {...attributes}
            {...listeners}
            className="p-1.5 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-[#1E3A4C] cursor-grab active:cursor-grabbing touch-none"
            title="按住拖拽调整顺序"
          >
            <GripVertical className="w-4 h-4" />
          </button>

          <div className="flex-1 min-w-0 space-y-2">
            {/* 默认折叠极简 4 要素行：时间+时长 / 17px加粗标题+状态标签 / 费用标签 / 展开按钮 */}
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="flex-1 min-w-0 text-left space-y-1"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[13px] font-mono tabular-nums-cn font-bold text-[#1E3A4C] bg-[#1E3A4C]/10 px-2 py-0.5 rounded-lg shrink-0">
                    {item.startTime}
                    {item.endTime ? `–${item.endTime}` : ''} · {computedDurationMin}分
                  </span>
                  {item.isLocked && (
                    <span className="px-2 py-0.5 rounded-full bg-[#2E6F68]/12 text-[#2E6F68] text-xs font-semibold">
                      已锁定
                    </span>
                  )}
                  {poi.attractionInfo?.bookingDifficulty === 'must_book_weeks_ahead' && (
                    <span className="px-2 py-0.5 rounded-full bg-[#B83B32]/12 text-[#B83B32] text-xs font-semibold">
                      需预约
                    </span>
                  )}
                  {isRainyDay && backupPoiName && (
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-xs font-semibold">
                      雨天预警
                    </span>
                  )}
                  {item.estimatedCostCny !== undefined ? (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 text-xs font-semibold tabular-nums-cn">
                      ¥{item.estimatedCostCny}
                    </span>
                  ) : poi.attractionInfo?.ticketPrice.amount === 0 ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                      免费
                    </span>
                  ) : null}
                </div>

                <div className="text-[17px] font-bold text-slate-900 leading-snug truncate">
                  {item.customTitle || poi.name.zh}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl hover:bg-[#1E3A4C]/8 text-slate-500 flex items-center justify-center shrink-0"
                aria-label={expanded ? '收起详情' : '展开详情'}
              >
                {expanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
              </button>
            </div>

            <AnimatePresence initial={false}>
              {(expanded || editing || foodDrawerOpen || hasClosedConflict || itemConflicts.length > 0) && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                  className="overflow-hidden space-y-2 pt-1.5 border-t border-[#1E3A4C]/10"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-600">
                    <span className="truncate">{poi.openingHoursText}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectPoi(poi)}
                        className="px-2.5 py-1 rounded-lg bg-[#1E3A4C]/10 text-[#1E3A4C] text-xs font-semibold"
                      >
                        详情
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateItem(item.id, { isLocked: !item.isLocked })}
                        className={`p-1.5 rounded-lg transition ${
                          item.isLocked
                            ? 'bg-[#2E6F68] text-white'
                            : 'text-slate-500 hover:bg-slate-100'
                        }`}
                        title={item.isLocked ? '取消锁定' : '锁定为必去节点'}
                      >
                        <Pin className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleNearbyFood}
                        className={`p-1.5 rounded-lg transition ${
                          foodDrawerOpen ? 'bg-orange-100 text-orange-700' : 'text-slate-500 hover:text-orange-600'
                        }`}
                        title="查看此站附近美食推荐"
                      >
                        <Utensils className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing((v) => !v)}
                        className={`p-1.5 rounded-lg transition ${
                          editing ? 'bg-[#1E3A4C] text-white' : 'text-slate-500 hover:text-[#1E3A4C]'
                        }`}
                        title="全字段内联编辑"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        className="p-1.5 text-slate-400 hover:text-[#B83B32]"
                        title="移除节点"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

            {/* 每餐 3 选快速切换器 */}
            {mealChoices.length > 1 && (
              <div className="p-2 rounded-xl bg-orange-50/70 border border-orange-200/80 space-y-1.5">
                <div className="text-[10px] font-bold text-orange-800">
                  {item.mealSlot === 'dinner' ? '🍽️ 晚餐 3 选一（点击一键切换）' : '🍱 午餐 3 选一（点击一键切换）'}
                </div>
                <div className="flex flex-wrap gap-1">
                  {mealChoices.map((choice) => {
                    const active = choice.id === item.poiId;
                    return (
                      <button
                        key={choice.id}
                        onClick={() =>
                          onUpdateItem(item.id, {
                            poiId: choice.id,
                            customTitle: undefined,
                          })
                        }
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition ${
                          active
                            ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                            : 'bg-white text-slate-700 border-orange-200 hover:bg-orange-100/60'
                        }`}
                      >
                        {choice.name.zh}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {item.note && !editing && <p className="text-[11px] text-slate-600">{item.note}</p>}

            {hasClosedConflict && (
              <div className="text-[11px] font-semibold text-rose-700 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                闭馆冲突：{poi.closedNote || '当日可能闭馆'}
              </div>
            )}

            {itemConflicts.length > 0 && (
              <div className="space-y-1">
                {itemConflicts.map((c, cIdx) => (
                  <div
                    key={cIdx}
                    className="text-[11px] font-semibold text-amber-800 bg-amber-100/70 px-2 py-1 rounded-lg flex items-center gap-1"
                  >
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>{c.message}</span>
                  </div>
                ))}
              </div>
            )}

            {backupPoiName && onToggleRainyBackup && (
              <button
                onClick={() => onToggleRainyBackup(item.id)}
                className="px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-[11px] font-medium text-sky-700 inline-flex items-center gap-1"
              >
                <CloudRain className="w-3 h-3" />
                切换雨天备选：{backupPoiName}
              </button>
            )}

            {/* 全字段无损内联编辑面板 */}
            {editing && (
              <div className="mt-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <input
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  placeholder="自定义节点标题"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 font-semibold"
                />
                <div className="grid grid-cols-3 gap-1.5">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-500">开始</span>
                    <input
                      type="time"
                      value={startDraft}
                      onChange={(e) => setStartDraft(e.target.value)}
                      className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 font-mono"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-500">结束</span>
                    <input
                      type="time"
                      value={endDraft}
                      onChange={(e) => setEndDraft(e.target.value)}
                      className="w-full px-2 py-1 rounded-lg bg-white border border-slate-200 font-mono"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-500">停留(分)</span>
                    <div className="w-full px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 font-mono">
                      {draftDurationMin} 分
                    </div>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={modeDraft}
                    onChange={(e) => setModeDraft(e.target.value as TransportMode)}
                    className="px-2 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                  >
                    {TRANSIT_MODE_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={costDraft}
                    onChange={(e) => setCostDraft(e.target.value)}
                    placeholder="预估花费 (CNY)"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                  />
                </div>

                <textarea
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  rows={2}
                  placeholder="行程备注 / 预约码 / 避坑贴士..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                />

                <div className="flex items-center justify-between gap-2 pt-1">
                  {totalDays > 1 ? (
                    <select
                      value={currentDayIndex}
                      onChange={(e) => {
                        const target = Number(e.target.value);
                        if (target !== currentDayIndex) {
                          onMoveToDay(item.id, target);
                          setEditing(false);
                        }
                      }}
                      className="px-2 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700"
                    >
                      {Array.from({ length: totalDays }).map((_, idx) => (
                        <option key={idx} value={idx}>
                          {idx === currentDayIndex ? `当前：Day ${idx + 1}` : `跨天移至 Day ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span />
                  )}
                  <button
                    onClick={handleSaveInline}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> 保存修改
                  </button>
                </div>
              </div>
            )}

            {/* 此站附近美食推荐展开区 */}
            {foodDrawerOpen && (
              <div className="mt-2 p-2.5 rounded-xl bg-orange-50/70 border border-orange-200 space-y-2">
                <div className="text-[11px] font-bold text-orange-900 flex items-center justify-between">
                  <span>🍜 「{poi.name.zh}」附近口碑美食</span>
                  <span className="text-[10px] font-normal text-orange-700">支持一键插入此站之后</span>
                </div>
                {nearbyLoading ? (
                  <div className="py-2 flex items-center gap-1.5 text-[11px] text-orange-700">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    正在检索周边餐厅与招牌菜...
                  </div>
                ) : nearbyList.length === 0 ? (
                  <div className="text-[11px] text-slate-500">暂未检索到附近餐厅，可点击上方“加地点”全球搜店</div>
                ) : (
                  <div className="space-y-1.5">
                    {nearbyList.slice(0, 4).map((f) => (
                      <div
                        key={f.id}
                        className="p-2 rounded-xl bg-white border border-orange-100 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">{f.nameZh}</div>
                          <div className="text-[10px] text-slate-500">
                            距 {f.distanceMeters}m · {f.cuisineTag} · 人均约 ¥{Math.round(f.avgCostJpy * 0.048)} · {f.ratingText}
                          </div>
                          <div className="text-[10px] text-orange-700 truncate mt-0.5">
                            招牌：{f.signatureDishes.join(' / ')}
                          </div>
                        </div>
                        <button
                          onClick={async () => {
                            await onInsertNearbyFood(item.id, f);
                            setFoodDrawerOpen(false);
                          }}
                          className="px-2 py-1 rounded-lg bg-orange-600 text-white text-[10px] font-bold shrink-0"
                        >
                          + 插入
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* 两点间自动联动全交通路由胶囊 */}
      {nextPoi && (
        <div className="pl-7 py-0.5 flex items-center">
          <button
            onClick={() => onOpenRoute(poi.id, nextPoi.id)}
            className="px-2.5 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 text-[11px] font-semibold text-indigo-700 flex items-center gap-1.5 transition"
          >
            <Navigation className="w-3 h-3 shrink-0" />
            <span className="truncate">
              {legKm !== null ? `约 ${legKm}km · ` : ''}
              查看如何到达 {nextPoi.name.zh}（8 方式/导航）
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

interface ManualWorkbenchProps {
  activeTrip?: Trip;
  pois: POI[];
  onOpenAIPlanner: () => void;
}

export const ManualWorkbench: React.FC<ManualWorkbenchProps> = ({
  activeTrip,
  pois,
  onOpenAIPlanner,
}) => {
  const {
    selectedDayIndex,
    setSelectedDayIndex,
    setSelectedPoiId,
    setActiveTab,
    flyTo,
    openRouteBetween,
    undoTripSnapshot,
    clearUndoTripSnapshot,
  } = useAppStore();

  const [addingMode, setAddingMode] = useState(false);
  const [editingTripMeta, setEditingTripMeta] = useState(false);
  const [pickPoiId, setPickPoiId] = useState('');
  const [newTime, setNewTime] = useState('15:00');
  const [geoQuery, setGeoQuery] = useState('');
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoHits, setGeoHits] = useState<GeocodeResult[]>([]);

  // 行程级无损二次编辑草稿
  const [tripTitleDraft, setTripTitleDraft] = useState('');
  const [tripStartDraft, setTripStartDraft] = useState('');
  const [tripTravelersDraft, setTripTravelersDraft] = useState(2);
  const [tripBudgetDraft, setTripBudgetDraft] =
    useState<AIPlanPreferences['budgetStyle']>('value_with_must_haves');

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
  const scheduleConflictsByItem = new Map<string, DayScheduleConflict[]>();
  (audit?.scheduleConflicts ?? []).forEach((c) => {
    const arr = scheduleConflictsByItem.get(c.itemId) ?? [];
    arr.push(c);
    scheduleConflictsByItem.set(c.itemId, arr);
  });

  const handleUndoOverwrite = async () => {
    if (!undoTripSnapshot || undoTripSnapshot.tripId !== activeTrip.id) return;
    await db.trips.put({
      ...undoTripSnapshot.previousTrip,
      updatedAt: Date.now(),
    });
    clearUndoTripSnapshot();
    setSelectedDayIndex(0);
  };

  const handleAutoShiftConflicts = async () => {
    if (!currentDay) return;
    const shifted = autoShiftDaySchedule(currentDay.items, poiMap);
    await persistDayItems(shifted);
  };

  const openTripMetaEditor = () => {
    setTripTitleDraft(activeTrip.title);
    setTripStartDraft(activeTrip.startDate);
    setTripTravelersDraft(activeTrip.travelers);
    setTripBudgetDraft(activeTrip.preferences?.budgetStyle ?? 'value_with_must_haves');
    setEditingTripMeta((v) => !v);
  };

  const handleSaveTripMeta = async () => {
    const start = tripStartDraft || activeTrip.startDate;
    const updatedDays: TripDay[] = activeTrip.days.map((d, idx) => ({
      ...d,
      dayIndex: idx,
      date: addDaysIso(start, idx),
    }));
    await db.trips.update(activeTrip.id, {
      title: tripTitleDraft.trim() || activeTrip.title,
      startDate: start,
      endDate: addDaysIso(start, Math.max(0, updatedDays.length - 1)),
      travelers: Math.max(1, tripTravelersDraft),
      preferences: activeTrip.preferences
        ? { ...activeTrip.preferences, startDate: start, travelers: tripTravelersDraft, budgetStyle: tripBudgetDraft }
        : undefined,
      days: updatedDays,
      updatedAt: Date.now(),
    });
    setEditingTripMeta(false);
  };

  const persistDays = async (newDays: TripDay[]) => {
    const normalized = newDays.map((d, idx) => ({
      ...d,
      dayIndex: idx,
      date: addDaysIso(activeTrip.startDate, idx),
      items: d.items.map((it, iIdx) => ({ ...it, dayIndex: idx, order: iIdx })),
    }));
    await db.trips.update(activeTrip.id, {
      days: normalized,
      endDate: addDaysIso(activeTrip.startDate, Math.max(0, normalized.length - 1)),
      updatedAt: Date.now(),
    });
  };

  const persistDayItems = async (updatedItems: ItineraryItem[]) => {
    const newDays = activeTrip.days.map((d, idx) =>
      idx === safeDayIndex ? { ...d, items: updatedItems } : d
    );
    await persistDays(newDays);
  };

  const handleAddDay = async () => {
    const nextIdx = activeTrip.days.length;
    const prevCity = activeTrip.days[nextIdx - 1]?.city || '自由探索';
    const newDay: TripDay = {
      dayIndex: nextIdx,
      date: addDaysIso(activeTrip.startDate, nextIdx),
      city: prevCity,
      themeTitle: `${prevCity} 第 ${nextIdx + 1} 天 · 自由安排`,
      items: [],
    };
    await persistDays([...activeTrip.days, newDay]);
    setSelectedDayIndex(nextIdx);
  };

  const handleDeleteCurrentDay = async () => {
    if (activeTrip.days.length <= 1) return;
    const remaining = activeTrip.days.filter((_, idx) => idx !== safeDayIndex);
    await persistDays(remaining);
    setSelectedDayIndex(Math.max(0, safeDayIndex - 1));
  };

  const handleUpdateDayHeader = async (patch: Partial<Pick<TripDay, 'city' | 'themeTitle'>>) => {
    const newDays = activeTrip.days.map((d, idx) => (idx === safeDayIndex ? { ...d, ...patch } : d));
    await persistDays(newDays);
  };

  const handleMoveItemToDay = async (itemId: string, targetDayIdx: number) => {
    if (!currentDay || targetDayIdx === safeDayIndex) return;
    const moving = currentDay.items.find((i) => i.id === itemId);
    if (!moving) return;
    const newDays = activeTrip.days.map((d, idx) => {
      if (idx === safeDayIndex) {
        return { ...d, items: d.items.filter((i) => i.id !== itemId) };
      }
      if (idx === targetDayIdx) {
        return { ...d, items: [...d.items, { ...moving, dayIndex: targetDayIdx }] };
      }
      return d;
    });
    await persistDays(newDays);
  };

  const handleInsertNearbyFood = async (afterItemId: string, food: NearbyFoodSuggestion) => {
    if (!currentDay) return;
    let poiId = food.existingPoiId;
    if (!poiId) {
      const created = buildPoiFromNearbyFood(food, currentDay.city);
      await db.pois.put(created);
      poiId = created.id;
    }
    const idx = currentDay.items.findIndex((i) => i.id === afterItemId);
    const newItem: ItineraryItem = {
      id: `item-food-${Date.now()}`,
      dayIndex: safeDayIndex,
      order: idx + 1,
      startTime: '12:30',
      endTime: '14:00',
      durationMin: 90,
      poiId,
      note: `附近口碑美食 · 招牌：${food.signatureDishes[0] ?? '主厨推荐'}`,
    };
    const nextItems = [...currentDay.items];
    nextItems.splice(idx + 1, 0, newItem);
    await persistDayItems(nextItems);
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
      durationMin: 90,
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
      openingHoursText: '09:00 - 18:00（点击详情核对实时营业时间）',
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
      durationMin: 90,
      poiId: newPoi.id,
      note: '全球搜索自动补全落点',
    };
    await persistDayItems([...currentDay.items, newItem]);
    flyTo(newPoi.coords, 14);
    setGeoHits([]);
    setGeoQuery('');
    setAddingMode(false);
  };

  const [weatherByDate, setWeatherByDate] = useState<Record<string, DailyWeatherForecast>>({});
  const firstDayCoords = useMemo(() => {
    const firstPoiId = currentDay?.items[0]?.poiId;
    return firstPoiId ? poiMap.get(firstPoiId)?.coords : undefined;
  }, [currentDay?.items, poiMap]);

  useEffect(() => {
    if (!firstDayCoords) return;
    let cancelled = false;
    fetchOpenMeteoForecast(firstDayCoords).then((res) => {
      if (cancelled || !res) return;
      const map: Record<string, DailyWeatherForecast> = {};
      res.days.forEach((d) => {
        map[d.date] = d;
      });
      setWeatherByDate(map);
    });
    return () => {
      cancelled = true;
    };
  }, [firstDayCoords?.lat, firstDayCoords?.lng]);

  const currentDayWeather = currentDay?.date ? weatherByDate[currentDay.date] : undefined;

  const currentCityHotels =
    (currentDay && activeTrip.cityHotelChoices?.[currentDay.city])
      ?.map((id) => poiMap.get(id))
      .filter((p): p is POI => Boolean(p)) ?? [];

  const backupAttractions = (activeTrip.backupAttractionIds ?? [])
    .map((id) => poiMap.get(id))
    .filter((p): p is POI => Boolean(p));

  return (
    <div className="space-y-4 pb-6">
      {/* AI 覆写一键撤销条 */}
      {undoTripSnapshot && undoTripSnapshot.tripId === activeTrip.id && (
        <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <div className="font-bold text-indigo-950 truncate">{undoTripSnapshot.reason}</div>
            <div className="text-[11px] text-indigo-700">若不满意新方案，可随时一键还原旧日程</div>
          </div>
          <button
            type="button"
            onClick={handleUndoOverwrite}
            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 shrink-0 transition"
          >
            <Undo2 className="w-3.5 h-3.5" /> 撤销覆写
          </button>
        </div>
      )}

      {/* 顶部行程参数编辑 + AI 智能约束规划入口 */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            onClick={openTripMetaEditor}
            className={`px-3 py-2 rounded-2xl border text-xs font-semibold flex items-center gap-1.5 transition shrink-0 ${
              editingTripMeta
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
            title="无损编辑行程标题/日期/人数/预算"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            编辑参数
          </button>
          {activeTrip.preferences?.budgetCapCny && (
            <span className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900 truncate">
              预算上限 ¥{activeTrip.preferences.budgetCapCny.toLocaleString()}
            </span>
          )}
        </div>
        <button
          onClick={onOpenAIPlanner}
          className="px-3.5 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 shrink-0 shadow-sm transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
          AI 约束规划
        </button>
      </div>

      {activeTrip.isDemo && (
        <div className="px-3 py-2 rounded-2xl bg-violet-50/80 border border-violet-200/80 flex items-center justify-between gap-2 text-[11px] text-violet-900">
          <span>当前为预置示范行程（日期已动态生成为未来日期，可直接编辑或新建个人行程）</span>
          <CredibilityBadge level="demo" compact />
        </div>
      )}

      {currentDayWeather && (
        <div
          className={`px-3.5 py-2 rounded-2xl border flex items-center justify-between gap-2 text-xs ${
            currentDayWeather.isRainyRisk
              ? 'bg-sky-50 border-sky-200 text-sky-900'
              : 'bg-white/85 border-[#1E3A4C]/12 text-slate-700'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {currentDayWeather.isRainyRisk ? (
              <CloudRain className="w-4 h-4 text-sky-600 shrink-0" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500 shrink-0" />
            )}
            <span className="font-semibold truncate">
              {currentDay?.date} {currentDayWeather.summaryZh} {currentDayWeather.tempMin}–{currentDayWeather.tempMax}°C · 降水概率 {currentDayWeather.precipProbMax}%
            </span>
          </div>
          <CredibilityBadge level="live" sourceLabel="Open-Meteo" compact />
        </div>
      )}

      {/* 行程总控无损编辑抽屉 */}
      {editingTripMeta && (
        <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
          <div className="font-bold text-slate-900">编辑已保存行程参数（无损保留日程）</div>
          <input
            value={tripTitleDraft}
            onChange={(e) => setTripTitleDraft(e.target.value)}
            placeholder="行程总标题"
            className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-semibold"
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="text-[10px] text-slate-500">出发日期（自动顺延每天）</span>
              <input
                type="date"
                value={tripStartDraft}
                onChange={(e) => setTripStartDraft(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
              />
            </label>
            <label className="space-y-0.5">
              <span className="text-[10px] text-slate-500">出行人数</span>
              <input
                type="number"
                min={1}
                max={20}
                value={tripTravelersDraft}
                onChange={(e) => setTripTravelersDraft(Number(e.target.value) || 1)}
                className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
              />
            </label>
          </div>
          <select
            value={tripBudgetDraft}
            onChange={(e) => setTripBudgetDraft(e.target.value as AIPlanPreferences['budgetStyle'])}
            className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
          >
            <option value="value_with_must_haves">高性价比优先（必吃必去不受价限）</option>
            <option value="budget">极致省钱背包客</option>
            <option value="comfort">舒适品质均衡</option>
            <option value="luxury">轻奢体验优先</option>
          </select>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setEditingTripMeta(false)}
              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600"
            >
              取消
            </button>
            <button
              onClick={handleSaveTripMeta}
              className="px-3.5 py-1.5 rounded-xl bg-zinc-900 text-white font-bold"
            >
              应用修改
            </button>
          </div>
        </div>
      )}

      {/* 按天切换横向条 + 一键增天 */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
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
        <button
          onClick={handleAddDay}
          className="px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-0.5 shrink-0"
          title="增加一天行程"
        >
          <Plus className="w-3.5 h-3.5" /> 加一天
        </button>
      </div>

      {currentDay && audit && (
        <div className="space-y-3">
          {/* 当天概览（支持直接修改城市与主题 + 删除当天） */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-1.5">
                  <input
                    value={currentDay.city}
                    onChange={(e) => handleUpdateDayHeader({ city: e.target.value })}
                    className="w-20 px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-indigo-700"
                    title="编辑当日城市"
                  />
                  <input
                    value={currentDay.themeTitle}
                    onChange={(e) => handleUpdateDayHeader({ themeTitle: e.target.value })}
                    className="flex-1 min-w-0 px-2 py-0.5 rounded-lg bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-slate-200 text-xs font-bold text-slate-900"
                    title="编辑当日主题"
                  />
                </div>
                <div className="text-[11px] text-slate-500">
                  {currentDay.date} · 预计总跨度 {audit.totalDistanceKm} km · 点击铅笔全字段编辑
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => setAddingMode((v) => !v)}
                  className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-indigo-600 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> 加地点
                </button>
                {activeTrip.days.length > 1 && (
                  <button
                    onClick={handleDeleteCurrentDay}
                    className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-400 hover:text-rose-600"
                    title="删除当天"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {audit.canOptimizeOrder && (
              <button
                onClick={handleOptimizeRoute}
                className="w-full py-2 px-3 rounded-xl bg-amber-100 hover:bg-amber-200/80 text-amber-950 text-xs font-bold flex items-center justify-center gap-1.5 transition"
              >
                <Wand2 className="w-3.5 h-3.5" />
                局部重算当日动线：一键顺路优化（省 {(audit.totalDistanceKm - audit.optimizedDistanceKm).toFixed(1)} km）
              </button>
            )}

            {audit.scheduleConflicts.length > 0 && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-300 space-y-2 text-xs text-amber-900">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    检测到 {audit.scheduleConflicts.length} 项时间/衔接冲突预警
                  </div>
                  <button
                    type="button"
                    onClick={handleAutoShiftConflicts}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold shrink-0 transition"
                  >
                    自动顺延修复
                  </button>
                </div>
                {audit.scheduleConflicts.map((c, idx) => (
                  <div key={`${c.itemId}-${idx}`} className="text-[11px]">• {c.message}</div>
                ))}
              </div>
            )}

      {audit.closedConflicts.length > 0 && (
              <div className="p-2 rounded-xl bg-rose-100 text-rose-800 text-[11px] font-semibold">
                ⚠️ 发现 {audit.closedConflicts.length} 处闭馆日冲突，请点击编辑将其跨天移至其他日期。
              </div>
            )}
          </div>

          {/* 每城酒店 3 选卡片（双阶段 AI 引擎产物） */}
          {currentCityHotels.length > 0 && (
            <div className="p-3 rounded-2xl bg-violet-50/60 border border-violet-200/80 space-y-2">
              <div className="text-xs font-bold text-violet-900 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                {currentDay.city} 精选酒店 3 选（点击切换入住）
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {currentCityHotels.map((h) => {
                  const chosen = activeTrip.selectedCityHotels?.[currentDay.city] === h.id;
                  const minQuote = h.hotelInfo?.quotes[0]?.pricePerNight.amount;
                  return (
                    <div
                      key={h.id}
                      className={`p-2 rounded-xl border flex items-center justify-between gap-2 transition ${
                        chosen ? 'bg-white border-violet-500 shadow-xs' : 'bg-white/75 border-violet-100'
                      }`}
                    >
                      <button
                        onClick={() => {
                          setSelectedPoiId(h.id);
                          setActiveTab('map', true);
                          flyTo(h.coords, 15);
                        }}
                        className="min-w-0 text-left flex-1"
                      >
                        <div className="text-xs font-bold text-slate-900 truncate">{h.name.zh}</div>
                        <div className="text-[10px] text-slate-500">
                          {h.hotelInfo?.smartTag || h.tags[0]}
                          {minQuote ? ` · 约 ¥${Math.round(minQuote * 0.048)}/晚` : ''}
                        </div>
                      </button>
                      <button
                        onClick={async () => {
                          await db.trips.update(activeTrip.id, {
                            selectedCityHotels: {
                              ...(activeTrip.selectedCityHotels ?? {}),
                              [currentDay.city]: h.id,
                            },
                            updatedAt: Date.now(),
                          });
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                          chosen ? 'bg-violet-600 text-white' : 'bg-violet-100 text-violet-800'
                        }`}
                      >
                        {chosen ? '已选入住' : '选这家'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 手动添加地点 */}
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

          {/* 拖拽排序 + 全字段内联编辑时间轴 */}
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
                      poiMap={poiMap}
                      allPois={pois}
                      nextPoi={nextPoi}
                      totalDays={activeTrip.days.length}
                      currentDayIndex={safeDayIndex}
                      currentCity={currentDay.city}
                      hasClosedConflict={conflictIds.has(item.id)}
                      itemConflicts={scheduleConflictsByItem.get(item.id) ?? []}
                      backupPoiName={backupPoi?.name.zh}
                      onToggleRainyBackup={handleToggleRainyBackup}
                      onSelectPoi={(p) => {
                        setSelectedPoiId(p.id);
                        setActiveTab('map', true);
                        flyTo(p.coords, 15);
                      }}
                      onOpenRoute={openRouteBetween}
                      onUpdateItem={(id, patch) => {
                        const updated = currentDay.items.map((it) =>
                          it.id === id ? { ...it, ...patch } : it
                        );
                        persistDayItems(updated);
                      }}
                      onMoveToDay={handleMoveItemToDay}
                      onInsertNearbyFood={handleInsertNearbyFood}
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

          {/* 备选景点池（AI 规划溢出地标，一键排入当日） */}
          {backupAttractions.length > 0 && (
            <div className="p-3 rounded-2xl bg-sky-50/70 border border-sky-200/80 space-y-2">
              <div className="text-xs font-bold text-sky-900 flex items-center gap-1.5">
                <BookmarkPlus className="w-3.5 h-3.5" />
                备选景点池（未排入但值得去 · 一键加入今日）
              </div>
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {backupAttractions.map((b) => (
                  <button
                    key={b.id}
                    onClick={async () => {
                      const newItem: ItineraryItem = {
                        id: `item-backup-${Date.now()}`,
                        dayIndex: safeDayIndex,
                        order: currentDay.items.length,
                        startTime: '16:00',
                        endTime: '17:30',
                        durationMin: 90,
                        poiId: b.id,
                        note: '从备选景点池加入',
                      };
                      await persistDayItems([...currentDay.items, newItem]);
                    }}
                    className="px-3 py-2 rounded-xl bg-white border border-sky-200 text-left shrink-0 hover:border-sky-400 transition"
                  >
                    <div className="text-xs font-bold text-slate-900">+ {b.name.zh}</div>
                    <div className="text-[10px] text-sky-700">{b.city} · {b.tags[0]}</div>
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
