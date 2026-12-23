import React, { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Camera,
  Check,
  CheckCircle2,
  Download,
  FileText,
  Footprints,
  LocateFixed,
  Mic,
  Pencil,
  Plus,
  Receipt,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../../db/schema';
import { saveMediaFiles } from '../../db/mediaStorage';
import { exportStandaloneHtmlJournal, exportTimelinePng } from '../../services/exportService';
import { formatMoney } from '../../services/freeApi';
import type { ExchangeRateSnapshot } from '../../services/exchangeRateService';
import { CredibilityBadge } from '../common/CredibilityBadge';
import { useAppStore } from '../../stores/useAppStore';
import { FootprintLocationPicker } from './FootprintLocationPicker';
import type {
  CurrencyCode,
  ExpenseCategory,
  ExpenseEntry,
  FootprintRecord,
  MediaAsset,
  POI,
  TransportMode,
  Trip,
} from '../../types';

const CATEGORY_LABEL: Record<ExpenseCategory, { label: string; color: string }> = {
  transit: { label: '交通出行', color: 'bg-sky-500' },
  hotel: { label: '住宿酒店', color: 'bg-violet-500' },
  food: { label: '餐饮美食', color: 'bg-orange-500' },
  ticket: { label: '门票体验', color: 'bg-indigo-500' },
  shopping: { label: '购物手信', color: 'bg-pink-500' },
  other: { label: '其他支出', color: 'bg-slate-500' },
};

const QUICK_TAGS = ['必二刷', '排队值得', '性价比炸裂', '避雷慎入', '带行李友好', '出片神机位'];

interface MediaThumbListProps {
  mediaIds: string[];
  onPreview: (asset: MediaAsset) => void;
}

const MediaThumbList: React.FC<MediaThumbListProps> = ({ mediaIds, onPreview }) => {
  const assets =
    useLiveQuery(
      () => (mediaIds.length ? db.mediaAssets.where('id').anyOf(mediaIds).toArray() : Promise.resolve([] as MediaAsset[])),
      [mediaIds.join(',')]
    ) ?? [];
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const created: Record<string, string> = {};
    assets.forEach((a) => {
      created[a.id] = URL.createObjectURL(a.thumbnailBlob);
    });
    setUrls(created);
    return () => {
      Object.values(created).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [assets]);

  if (assets.length === 0) return null;

  return (
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-1">
      {assets.map((a) => (
        <button
          key={a.id}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPreview(a);
          }}
          className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 shrink-0 bg-slate-900"
        >
          {urls[a.id] && <img src={urls[a.id]} alt="media" className="w-full h-full object-cover" />}
          {a.kind === 'video' && (
            <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/70 text-[9px] text-white font-bold">
              VIDEO
            </span>
          )}
        </button>
      ))}
    </div>
  );
};

interface FootprintHubProps {
  trip?: Trip;
  pois?: POI[];
  footprints: FootprintRecord[];
  expenses: ExpenseEntry[];
  ratesToCny: Record<CurrencyCode, number>;
  fxSnapshot?: ExchangeRateSnapshot;
}

export const FootprintHub: React.FC<FootprintHubProps> = ({
  trip,
  pois = [],
  footprints,
  expenses,
  ratesToCny,
  fxSnapshot,
}) => {
  const [showLiveRateRefId, setShowLiveRateRefId] = useState<string | null>(null);
  const {
    flyTo,
    showPlannedTrack,
    showRealityTrack,
    togglePlannedTrack,
    toggleRealityTrack,
    userLocation,
    setUserLocation,
  } = useAppStore();

  const [subTab, setSubTab] = useState<'log' | 'ledger' | 'export'>('log');
  const [showForm, setShowForm] = useState(false);
  const [editingFpId, setEditingFpId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDayIndex, setEditDayIndex] = useState(0);
  const [editConnStyle, setEditConnStyle] = useState<'road' | 'straight' | 'curved'>('straight');
  const [editComment, setEditComment] = useState('');

  // 打卡表单状态
  const [title, setTitle] = useState('');
  const [dayIndex, setDayIndex] = useState(0);
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [transportMode, setTransportMode] = useState<TransportMode>('subway');
  const [amountStr, setAmountStr] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('JPY');
  const [dishesStr, setDishesStr] = useState('');
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [verdict, setVerdict] = useState<'red_list' | 'neutral' | 'black_list'>('red_list');
  const [selectedTags, setSelectedTags] = useState<string[]>(['性价比炸裂']);
  const [comment, setComment] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>(
    userLocation ?? { lat: 34.6698, lng: 135.5011 }
  );
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [gpsStatus, setGpsStatus] = useState('');
  const [listening, setListening] = useState(false);

  // 独立记账表单状态
  const [expTitle, setExpTitle] = useState('');
  const [expCat, setExpCat] = useState<ExpenseCategory>('shopping');
  const [expAmount, setExpAmount] = useState('');
  const [expCurr, setExpCurr] = useState<CurrencyCode>('JPY');

  // 媒体原图/原视频弹窗
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // 导出状态
  const exportCardRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!previewAsset) {
      setPreviewUrl(null);
      return;
    }
    const u = URL.createObjectURL(previewAsset.fileBlob);
    setPreviewUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [previewAsset]);

  if (!trip) return null;

  const sortedFootprints = [...footprints].sort((a, b) => b.timestamp - a.timestamp);
  const poiMap = new Map(pois.map((p) => [p.id, p]));
  const plannedStops = trip.days.flatMap((d) =>
    d.items
      .map((it) => ({
        item: it,
        dayIndex: d.dayIndex,
        poi: poiMap.get(it.poiId),
      }))
      .filter((x): x is { item: typeof x.item; dayIndex: number; poi: POI } => Boolean(x.poi))
  );
  const visitedPlannedIds = new Set(
    footprints.map((f) => f.plannedItemId).filter((id): id is string => Boolean(id))
  );
  const unvisitedPlanned = plannedStops.filter(
    (ps) =>
      !visitedPlannedIds.has(ps.item.id) &&
      !footprints.some((f) => f.title.includes(ps.poi.name.zh))
  );
  const visitedCount = plannedStops.length - unvisitedPlanned.length;
  const planCompletionPct = plannedStops.length
    ? Math.round((visitedCount / plannedStops.length) * 100)
    : 0;

  const handleQuickCheckinPlanned = async (ps: { item: { id: string; customTitle?: string }; dayIndex: number; poi: POI }) => {
    const fp: FootprintRecord = {
      id: `fp-plan-${Date.now()}`,
      tripId: trip.id,
      dayIndex: ps.dayIndex,
      plannedItemId: ps.item.id,
      title: ps.item.customTitle || ps.poi.name.zh,
      coords: ps.poi.coords,
      timestamp: Date.now(),
      category: ps.poi.category === 'food' ? 'food' : ps.poi.category === 'hotel' ? 'hotel' : ps.poi.category === 'shop' ? 'shopping' : 'ticket',
      personalRating: 5,
      verdict: 'red_list',
      quickTags: ['计划打卡'],
      comment: '从当前行程计划一键打卡转入真实足迹',
      mediaIds: [],
      connectionStyle: 'straight',
    };
    await db.footprints.put(fp);
    flyTo(ps.poi.coords, 15);
  };

  const handleStartEditFootprint = (fp: FootprintRecord) => {
    setEditingFpId(fp.id);
    setEditTitle(fp.title);
    setEditDayIndex(fp.dayIndex);
    setEditConnStyle(fp.connectionStyle ?? (fp.routePolyline?.length ? 'road' : 'straight'));
    setEditComment(fp.comment);
  };

  const handleSaveEditFootprint = async (fpId: string) => {
    await db.footprints.update(fpId, {
      title: editTitle.trim() || '未命名足迹',
      dayIndex: editDayIndex,
      connectionStyle: editConnStyle,
      comment: editComment.trim(),
    });
    setEditingFpId(null);
  };

  const handleLocateGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('当前浏览器不支持定位，已使用默认坐标');
      return;
    }
    setGpsStatus('正在获取 GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = { lat: Number(pos.coords.latitude.toFixed(5)), lng: Number(pos.coords.longitude.toFixed(5)) };
        setCoords(pt);
        setUserLocation(pt);
        flyTo(pt, 15);
        setGpsStatus(`已锁定当前 GPS (${pt.lat}, ${pt.lng})`);
      },
      () => {
        setGpsStatus('定位未授权，已使用当前行程中心坐标');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert('当前浏览器暂不支持语音转文字，请直接使用键盘或 iOS 系统听写输入。');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'zh-CN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => {
      const text = ev.results?.[0]?.[0]?.transcript ?? '';
      if (text) setComment((prev) => (prev ? `${prev} ${text}` : text));
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleSaveFootprint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const fpId = `fp-${Date.now()}`;
    const mediaIds = pendingFiles.length > 0 ? await saveMediaFiles(fpId, pendingFiles) : [];
    const amountNum = Number(amountStr);
    const hasSpend = amountNum > 0;

    const record: FootprintRecord = {
      id: fpId,
      tripId: trip.id,
      dayIndex,
      title: title.trim(),
      coords,
      timestamp: Date.now(),
      category,
      actualTransportMode: transportMode,
      actualSpend: hasSpend ? { amount: amountNum, currency } : undefined,
      orderedDishes: dishesStr
        .split(/[,，、]/)
        .map((s) => s.trim())
        .filter(Boolean),
      personalRating: rating,
      verdict,
      quickTags: selectedTags,
      comment: comment.trim(),
      mediaIds,
    };

    await db.footprints.put(record);

    if (hasSpend) {
      const rate = ratesToCny[currency] ?? 1;
      const entry: ExpenseEntry = {
        id: `exp-${Date.now()}`,
        tripId: trip.id,
        footprintId: fpId,
        date: new Date().toISOString().slice(0, 10),
        title: title.trim(),
        category,
        amount: { amount: amountNum, currency },
        cnyEquivalent: Math.round(amountNum * rate),
        splitCount: trip.travelers,
        lockedRateToCny: rate,
        rateSource: fxSnapshot?.sourceLabel ?? '统一汇率源',
        rateLockedAt: fxSnapshot?.updatedAt ?? new Date().toISOString().slice(0, 10),
      };
      await db.expenses.put(entry);
    }

    flyTo(coords, 15);
    setTitle('');
    setAmountStr('');
    setDishesStr('');
    setComment('');
    setPendingFiles([]);
    setShowForm(false);
  };

  const handleDeleteFootprint = async (fp: FootprintRecord) => {
    await db.footprints.delete(fp.id);
    if (fp.mediaIds.length > 0) {
      await db.mediaAssets.bulkDelete(fp.mediaIds);
    }
    const linked = await db.expenses.where('footprintId').equals(fp.id).toArray();
    if (linked.length > 0) {
      await db.expenses.bulkDelete(linked.map((l) => l.id));
    }
  };

  const handleAddStandaloneExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(expAmount);
    if (!expTitle.trim() || !num || num <= 0) return;
    const rate = ratesToCny[expCurr] ?? 1;
    await db.expenses.put({
      id: `exp-${Date.now()}`,
      tripId: trip.id,
      date: new Date().toISOString().slice(0, 10),
      title: expTitle.trim(),
      category: expCat,
      amount: { amount: num, currency: expCurr },
      cnyEquivalent: Math.round(num * rate),
      splitCount: trip.travelers,
      lockedRateToCny: rate,
      rateSource: fxSnapshot?.sourceLabel ?? '统一汇率源',
      rateLockedAt: fxSnapshot?.updatedAt ?? new Date().toISOString().slice(0, 10),
    });
    setExpTitle('');
    setExpAmount('');
  };

  // 账本聚合计算
  const totalCny = expenses.reduce((s, e) => s + e.cnyEquivalent, 0);
  const perPersonCny = Math.round(totalCny / Math.max(1, trip.travelers));
  const byCategory = (Object.keys(CATEGORY_LABEL) as ExpenseCategory[]).map((cat) => {
    const sumCny = expenses.filter((e) => e.category === cat).reduce((s, e) => s + e.cnyEquivalent, 0);
    return { cat, sumCny, pct: totalCny > 0 ? Math.round((sumCny / totalCny) * 100) : 0 };
  });

  return (
    <div className="space-y-4 pb-6">
      {/* Plan vs Reality 双轨控制栏 */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">真实足迹与影音账本</h2>
          <p className="text-[11px] text-slate-500">蓝色虚线 = 原计划 · 绿色实线 = 真实走过的轨</p>
        </div>
        <button
          onClick={() => {
            setSubTab('log');
            setShowForm((v) => !v);
          }}
          className="px-3 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 shrink-0 shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          打卡记录
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={togglePlannedTrack}
          className={`flex-1 py-1.5 rounded-xl text-xs font-semibold border transition ${
            showPlannedTrack ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-white border-slate-200 text-slate-500'
          }`}
        >
          {showPlannedTrack ? '✓ 显示计划虚线' : '显示计划虚线'}
        </button>
        <button
          onClick={toggleRealityTrack}
          className={`flex-1 py-1.5 rounded-xl text-xs font-semibold border transition ${
            showRealityTrack ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-white border-slate-200 text-slate-500'
          }`}
        >
          {showRealityTrack ? '✓ 显示真实实线' : '显示真实实线'}
        </button>
      </div>

      {/* 子标签 */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-2xl">
        <button
          onClick={() => setSubTab('log')}
          className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
            subTab === 'log' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <Footprints className="w-3.5 h-3.5" /> 足迹 ({footprints.length})
        </button>
        <button
          onClick={() => setSubTab('ledger')}
          className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
            subTab === 'ledger' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" /> 账本 ¥{totalCny}
        </button>
        <button
          onClick={() => setSubTab('export')}
          className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
            subTab === 'export' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <Download className="w-3.5 h-3.5" /> 长图/游记
        </button>
      </div>

      {/* ==================== Tab 1: 真实足迹录入与时间轴 ==================== */}
      {subTab === 'log' && (
        <div className="space-y-3">
          {/* 计划路线 vs 真实足迹联动对比卡 */}
          {plannedStops.length > 0 && (
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                <span>计划 vs 真实进度：已打卡 {visitedCount} / {plannedStops.length} 站</span>
                <span className="text-emerald-700">{planCompletionPct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${planCompletionPct}%` }}
                />
              </div>
              {unvisitedPlanned.length > 0 && (
                <div className="space-y-1 pt-0.5">
                  <div className="text-[10px] text-slate-500">待打卡计划站点（点击一键转入真实足迹）：</div>
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {unvisitedPlanned.slice(0, 6).map((ps) => (
                      <button
                        key={ps.item.id}
                        type="button"
                        onClick={() => handleQuickCheckinPlanned(ps)}
                        className="px-2.5 py-1 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-[11px] font-semibold text-slate-700 whitespace-nowrap shrink-0 transition"
                      >
                        + Day{ps.dayIndex + 1} {ps.item.customTitle || ps.poi.name.zh}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {showForm && (
            <form
              onSubmit={handleSaveFootprint}
              className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-900">新增真实打卡 / 消费 / 影音存档</span>
                <button
                  type="button"
                  onClick={handleLocateGps}
                  className="px-2.5 py-1 rounded-xl bg-white border border-emerald-300 text-[11px] font-bold text-emerald-700 flex items-center gap-1"
                >
                  <LocateFixed className="w-3.5 h-3.5" /> GPS 一键定位
                </button>
              </div>
              {gpsStatus && <div className="text-[11px] text-emerald-800">{gpsStatus}</div>}

              {/* 双模精准选点：实时自动补全 + 交互式十字准星地图反查 */}
              <FootprintLocationPicker
                coords={coords}
                onSelectLocation={(pt, resolvedName) => {
                  setCoords(pt);
                  flyTo(pt, 15);
                  if (resolvedName && !title.trim()) {
                    setTitle(resolvedName);
                  }
                  setGpsStatus(`已锁定选点：${resolvedName || '自定义坐标'} (${pt.lat}, ${pt.lng})`);
                }}
              />

              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="打卡地点或路段标题（如：临时拐进鸭川小众咖啡馆）"
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium"
                required
              />

              <div className="grid grid-cols-3 gap-1.5">
                <select
                  value={dayIndex}
                  onChange={(e) => setDayIndex(Number(e.target.value))}
                  className="px-2 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                >
                  {trip.days.map((d) => (
                    <option key={d.dayIndex} value={d.dayIndex}>
                      Day {d.dayIndex + 1}
                    </option>
                  ))}
                </select>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="px-2 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                >
                  {(Object.keys(CATEGORY_LABEL) as ExpenseCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {CATEGORY_LABEL[k].label}
                    </option>
                  ))}
                </select>
                <select
                  value={transportMode}
                  onChange={(e) => setTransportMode(e.target.value as TransportMode)}
                  className="px-2 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                >
                  <option value="walk">步行</option>
                  <option value="subway">地铁</option>
                  <option value="train_hsr">火车/JR</option>
                  <option value="bus">公交</option>
                  <option value="taxi_drive">打车</option>
                  <option value="bike">骑行</option>
                  <option value="special">特色交通</option>
                </select>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="number"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  placeholder="实付金额（自动入账本，可留空）"
                  className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold"
                >
                  <option value="JPY">JPY</option>
                  <option value="CNY">CNY</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="KRW">KRW</option>
                  <option value="THB">THB</option>
                </select>
              </div>

              {category === 'food' && (
                <input
                  value={dishesStr}
                  onChange={(e) => setDishesStr(e.target.value)}
                  placeholder="实点菜品（逗号分隔，如：山药烧, 抹茶芭菲）"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                />
              )}

              {/* 星级 & 红黑榜 */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-0.5">
                  {([1, 2, 3, 4, 5] as const).map((n) => (
                    <button key={n} type="button" onClick={() => setRating(n)} className="p-0.5">
                      <Star
                        className={`w-4 h-4 ${
                          n <= rating ? 'text-amber-500 fill-amber-500' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setVerdict('red_list')}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-0.5 ${
                      verdict === 'red_list' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600'
                    }`}
                  >
                    <ThumbsUp className="w-3 h-3" /> 红榜
                  </button>
                  <button
                    type="button"
                    onClick={() => setVerdict('black_list')}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold flex items-center gap-0.5 ${
                      verdict === 'black_list' ? 'bg-rose-600 text-white' : 'bg-white text-slate-600'
                    }`}
                  >
                    <ThumbsDown className="w-3 h-3" /> 黑榜
                  </button>
                </div>
              </div>

              {/* 快捷标签 */}
              <div className="flex flex-wrap gap-1">
                {QUICK_TAGS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() =>
                      setSelectedTags((prev) =>
                        prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
                      )
                    }
                    className={`px-2 py-0.5 rounded-lg text-[11px] border ${
                      selectedTags.includes(t)
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              {/* 短评 + 语音转文字 */}
              <div className="relative">
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={2}
                  placeholder="写下真实体验或避雷短评..."
                  className="w-full px-3 py-2 pr-10 rounded-xl bg-white border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  onClick={handleVoiceInput}
                  className={`absolute right-2 bottom-2 p-1.5 rounded-lg ${
                    listening ? 'bg-rose-500 text-white animate-pulse' : 'bg-slate-100 text-slate-600'
                  }`}
                  title="语音转文字"
                >
                  <Mic className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 批量照片/短视频/票据上传 */}
              <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-dashed border-emerald-400 cursor-pointer">
                <span className="text-xs text-emerald-800 font-medium flex items-center gap-1.5">
                  <Camera className="w-4 h-4" />
                  {pendingFiles.length > 0
                    ? `已选择 ${pendingFiles.length} 个照片/视频（自动压缩缩略图）`
                    : '从相册批量添加照片 / 短视频 / 票据截图'}
                </span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) setPendingFiles(Array.from(e.target.files));
                  }}
                />
              </label>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                保存足迹至本地 IndexedDB
              </button>
            </form>
          )}

          {sortedFootprints.map((fp) => (
            <div
              key={fp.id}
              onClick={() => flyTo(fp.coords, 15)}
              className="p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 space-y-2 cursor-pointer transition"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      Day {fp.dayIndex + 1}
                    </span>
                    {fp.verdict === 'red_list' && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                        红榜强推
                      </span>
                    )}
                    {fp.verdict === 'black_list' && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-white">
                        黑榜避雷
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">{fp.title}</h3>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {fp.actualSpend && (
                    <span className="text-xs font-bold text-emerald-700">
                      {formatMoney(fp.actualSpend.amount, fp.actualSpend.currency)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (editingFpId === fp.id) {
                        setEditingFpId(null);
                      } else {
                        handleStartEditFootprint(fp);
                      }
                    }}
                    className="p-1 text-slate-300 hover:text-indigo-600"
                    title="编辑足迹"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteFootprint(fp);
                    }}
                    className="p-1 text-slate-300 hover:text-rose-500"
                    title="删除足迹"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {editingFpId === fp.id && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs"
                >
                  <input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 font-semibold"
                    placeholder="足迹标题"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={editDayIndex}
                      onChange={(e) => setEditDayIndex(Number(e.target.value))}
                      className="px-2 py-1.5 rounded-lg bg-white border border-slate-200"
                    >
                      {trip.days.map((d) => (
                        <option key={d.dayIndex} value={d.dayIndex}>
                          Day {d.dayIndex + 1}
                        </option>
                      ))}
                    </select>
                    <select
                      value={editConnStyle}
                      onChange={(e) =>
                        setEditConnStyle(e.target.value as 'road' | 'straight' | 'curved')
                      }
                      className="px-2 py-1.5 rounded-lg bg-white border border-slate-200"
                    >
                      <option value="straight">直连轨迹</option>
                      <option value="curved">弧线轨迹（船/航班）</option>
                      <option value="road">贴路折线</option>
                    </select>
                  </div>
                  <textarea
                    value={editComment}
                    onChange={(e) => setEditComment(e.target.value)}
                    rows={2}
                    placeholder="编辑体验短评..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingFpId(null)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveEditFootprint(fp.id)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> 保存
                    </button>
                  </div>
                </div>
              )}

              {fp.orderedDishes && fp.orderedDishes.length > 0 && (
                <div className="text-[11px] text-orange-800 bg-orange-50 px-2.5 py-1 rounded-xl">
                  实点：{fp.orderedDishes.join(' · ')}
                </div>
              )}

              {fp.comment && <p className="text-xs text-slate-600 leading-relaxed">{fp.comment}</p>}

              <MediaThumbList mediaIds={fp.mediaIds} onPreview={setPreviewAsset} />
            </div>
          ))}
        </div>
      )}

      {/* ==================== Tab 2: 多币种与人民币旅行账本 ==================== */}
      {subTab === 'ledger' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3.5 rounded-2xl bg-slate-900 text-white">
              <div className="text-[11px] text-slate-400">总支出（折合人民币）</div>
              <div className="text-xl font-black mt-0.5">¥{totalCny.toLocaleString()}</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-indigo-600 text-white">
              <div className="text-[11px] text-indigo-200">人均花销（{trip.travelers} 人分摊）</div>
              <div className="text-xl font-black mt-0.5">¥{perPersonCny.toLocaleString()}</div>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="text-xs font-bold text-slate-700">分项支出占比</div>
            {byCategory
              .filter((c) => c.sumCny > 0)
              .map(({ cat, sumCny, pct }) => (
                <div key={cat} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-700 font-medium">{CATEGORY_LABEL[cat].label}</span>
                    <span className="font-bold text-slate-900">
                      ¥{sumCny.toLocaleString()} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div className={`h-full ${CATEGORY_LABEL[cat].color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              ))}
          </div>

          <form
            onSubmit={handleAddStandaloneExpense}
            className="p-3 rounded-2xl bg-white border border-slate-200 space-y-2"
          >
            <div className="text-xs font-bold text-slate-700">快速记一笔（机票/酒店/购物）</div>
            <div className="flex gap-1.5">
              <input
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="消费项目"
                className="flex-1 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
              <select
                value={expCat}
                onChange={(e) => setExpCat(e.target.value as ExpenseCategory)}
                className="px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              >
                {(Object.keys(CATEGORY_LABEL) as ExpenseCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_LABEL[k].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-1.5">
              <input
                type="number"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="金额"
                className="flex-1 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
              <select
                value={expCurr}
                onChange={(e) => setExpCurr(e.target.value as CurrencyCode)}
                className="px-2 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold"
              >
                <option value="JPY">JPY</option>
                <option value="CNY">CNY</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold"
              >
                记账
              </button>
            </div>
          </form>

          {fxSnapshot && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600">
              <span>账本与底部汇率条共用统一汇率源</span>
              <CredibilityBadge
                level={fxSnapshot.credibility}
                source={fxSnapshot.sourceLabel}
                updatedAt={fxSnapshot.updatedAt}
              />
            </div>
          )}

          <div className="space-y-1.5">
            {expenses.map((e) => {
              const liveRate = ratesToCny[e.amount.currency] ?? 1;
              const liveRefCny = Number((e.amount.amount * liveRate).toFixed(2));
              const isExpanded = showLiveRateRefId === e.id;
              return (
                <div
                  key={e.id}
                  onClick={() => setShowLiveRateRefId(isExpanded ? null : e.id)}
                  className="px-3 py-2.5 rounded-xl bg-white border border-slate-200 space-y-1 text-xs cursor-pointer hover:border-indigo-300 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{e.title}</div>
                      <div className="text-[11px] text-slate-400">
                        {e.date} · {CATEGORY_LABEL[e.category].label} · {formatMoney(e.amount.amount, e.amount.currency)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div className="font-bold text-slate-900">¥{e.cnyEquivalent}</div>
                        {e.amount.currency !== 'CNY' && (
                          <div className="text-[10px] text-indigo-600">
                            实时参考 ¥{liveRefCny}
                          </div>
                        )}
                      </div>
                      <button
                        onClick={(ev) => {
                          ev.stopPropagation();
                          db.expenses.delete(e.id);
                        }}
                        className="text-slate-300 hover:text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {isExpanded && e.amount.currency !== 'CNY' && (
                    <div className="pt-1.5 border-t border-slate-100 text-[10px] text-slate-500 flex flex-wrap items-center justify-between gap-1">
                      <span>
                        记账锁定汇率：{e.lockedRateToCny ? e.lockedRateToCny.toFixed(5) : (e.cnyEquivalent / Math.max(1, e.amount.amount)).toFixed(5)}
                        {e.rateSource ? `（${e.rateSource}）` : ''}
                      </span>
                      <span className="text-indigo-700 font-semibold">
                        按今日实时汇率参考：¥{liveRefCny}（1 {e.amount.currency} ≈ ¥{liveRate.toFixed(5)}）
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== Tab 3: 时间轴长图 & 独立 HTML 游记导出 ==================== */}
      {subTab === 'export' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={exporting}
              onClick={async () => {
                if (!exportCardRef.current) return;
                setExporting(true);
                try {
                  await exportTimelinePng(exportCardRef.current, `${trip.title}_足迹长图.png`);
                } finally {
                  setExporting(false);
                }
              }}
              className="py-2.5 px-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
            >
              <Download className="w-4 h-4" />
              {exporting ? '生成中...' : '导出足迹长图 PNG'}
            </button>
            <button
              onClick={() => exportStandaloneHtmlJournal(trip, footprints, expenses)}
              className="py-2.5 px-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <FileText className="w-4 h-4" />
              导出独立 HTML 游记
            </button>
          </div>

          {/* 可视化长图渲染区 */}
          <div
            ref={exportCardRef}
            className="p-4 rounded-3xl bg-gradient-to-b from-slate-900 via-slate-900 to-indigo-950 text-white space-y-4"
          >
            <div>
              <div className="text-[10px] tracking-widest uppercase text-indigo-300">WAYFARER ATLAS · 真实足迹长图</div>
              <h3 className="text-base font-black mt-1">{trip.title}</h3>
              <div className="text-xs text-slate-300 mt-0.5">
                {trip.startDate} ~ {trip.endDate} · 共打卡 {footprints.length} 站 · 人均 ¥{perPersonCny}
              </div>
            </div>

            <div className="space-y-2.5 border-l-2 border-emerald-400/60 pl-3">
              {[...footprints]
                .sort((a, b) => a.timestamp - b.timestamp)
                .map((fp) => (
                  <div key={fp.id} className="p-3 rounded-2xl bg-white/10 backdrop-blur space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>Day {fp.dayIndex + 1} · {fp.title}</span>
                      {fp.actualSpend && (
                        <span className="text-emerald-300">
                          {formatMoney(fp.actualSpend.amount, fp.actualSpend.currency)}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-200">{fp.comment}</p>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* 原图/短视频全屏预览弹窗 */}
      {previewAsset && previewUrl && (
        <div
          onClick={() => setPreviewAsset(null)}
          className="fixed inset-0 z-[950] bg-black/90 flex items-center justify-center p-4"
        >
          <button
            onClick={() => setPreviewAsset(null)}
            className="absolute top-6 right-5 p-2 rounded-full bg-white/20 text-white"
          >
            <X className="w-5 h-5" />
          </button>
          {previewAsset.kind === 'video' ? (
            <video
              src={previewUrl}
              controls
              autoPlay
              playsInline
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85dvh] rounded-2xl"
            />
          ) : (
            <img
              src={previewUrl}
              alt="full"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85dvh] rounded-2xl object-contain"
            />
          )}
        </div>
      )}
    </div>
  );
};
