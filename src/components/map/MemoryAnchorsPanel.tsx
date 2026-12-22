import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Camera,
  Crosshair,
  Eye,
  EyeOff,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { db } from '../../db/schema';
import { saveMediaFiles } from '../../db/mediaStorage';
import { useAppStore } from '../../stores/useAppStore';
import type { MediaAsset, MemoryAnchor, MemoryCategoryPreset } from '../../types';

const CAT_STORAGE_KEY = 'wayfarer_memory_categories_v3';

export const DEFAULT_MEMORY_CATEGORIES: MemoryCategoryPreset[] = [
  { id: 'scenic', label: '绝美机位', color: '#e11d48', emoji: '📸' },
  { id: 'food', label: '美食瞬间', color: '#ea580c', emoji: '🍜' },
  { id: 'hidden_gem', label: '宝藏小店', color: '#7c3aed', emoji: '💎' },
  { id: 'story', label: '旅行感悟', color: '#0284c7', emoji: '✍️' },
];

const COLOR_SWATCHES = ['#e11d48', '#ea580c', '#d97706', '#059669', '#0284c7', '#7c3aed', '#db2777'];

function loadCategories(): MemoryCategoryPreset[] {
  try {
    const raw = localStorage.getItem(CAT_STORAGE_KEY);
    if (!raw) return DEFAULT_MEMORY_CATEGORIES;
    const parsed = JSON.parse(raw) as MemoryCategoryPreset[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_MEMORY_CATEGORIES;
  } catch {
    return DEFAULT_MEMORY_CATEGORIES;
  }
}

const AnchorThumbs: React.FC<{ mediaIds: string[] }> = ({ mediaIds }) => {
  const assets =
    useLiveQuery(
      () =>
        mediaIds.length
          ? db.mediaAssets.where('id').anyOf(mediaIds).toArray()
          : Promise.resolve([] as MediaAsset[]),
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
        <img
          key={a.id}
          src={urls[a.id]}
          alt="回忆照片"
          className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
        />
      ))}
    </div>
  );
};

interface MemoryAnchorsPanelProps {
  anchors: MemoryAnchor[];
}

export const MemoryAnchorsPanel: React.FC<MemoryAnchorsPanelProps> = ({ anchors }) => {
  const {
    activeTripId,
    showMemoryAnchors,
    toggleMemoryAnchors,
    memoryCategoryFilter,
    setMemoryCategoryFilter,
    pickingMemoryLocation,
    setPickingMemoryLocation,
    pendingMemoryCoords,
    setPendingMemoryCoords,
    userLocation,
    mapCamera,
    flyTo,
  } = useAppStore();

  const [categories, setCategories] = useState<MemoryCategoryPreset[]>(loadCategories);
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [catId, setCatId] = useState(categories[0]?.id ?? 'scenic');
  const [files, setFiles] = useState<File[]>([]);

  // 自定义分类表单
  const [addingCat, setAddingCat] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatColor, setNewCatColor] = useState(COLOR_SWATCHES[3]);

  useEffect(() => {
    if (pendingMemoryCoords) {
      setShowAddForm(true);
    }
  }, [pendingMemoryCoords]);

  const targetCoords = pendingMemoryCoords ?? userLocation ?? mapCamera.center;

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatLabel.trim()) return;
    const next: MemoryCategoryPreset[] = [
      ...categories,
      {
        id: `cat-${Date.now()}`,
        label: newCatLabel.trim(),
        color: newCatColor,
        emoji: '📍',
      },
    ];
    setCategories(next);
    try {
      localStorage.setItem(CAT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 忽略存储限制
    }
    setCatId(next[next.length - 1].id);
    setNewCatLabel('');
    setAddingCat(false);
  };

  const handleSaveAnchor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const cat = categories.find((c) => c.id === catId) ?? categories[0];
    const anchorId = `mem-${Date.now()}`;
    const mediaIds = files.length > 0 ? await saveMediaFiles(anchorId, files) : [];

    const record: MemoryAnchor = {
      id: anchorId,
      tripId: activeTripId,
      title: title.trim(),
      comment: comment.trim(),
      coords: targetCoords,
      categoryId: cat.id,
      categoryLabel: cat.label,
      color: cat.color,
      emoji: cat.emoji,
      date: new Date().toISOString().slice(0, 10),
      mediaIds,
      createdAt: Date.now(),
    };

    await db.memoryAnchors.put(record);
    flyTo(record.coords, 15);
    setTitle('');
    setComment('');
    setFiles([]);
    setPendingMemoryCoords(null);
    setPickingMemoryLocation(false);
    setShowAddForm(false);
  };

  const handleDeleteAnchor = async (a: MemoryAnchor) => {
    await db.memoryAnchors.delete(a.id);
    if (a.mediaIds.length > 0) {
      await db.mediaAssets.bulkDelete(a.mediaIds);
    }
  };

  const filtered =
    memoryCategoryFilter === 'all'
      ? anchors
      : anchors.filter((a) => a.categoryId === memoryCategoryFilter);

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-rose-500" />
            回忆锚点图层 ({anchors.length})
          </h2>
          <p className="text-[11px] text-slate-500">在地图钉下照片、感言与自定义色标，离线永久保存</p>
        </div>
        <button
          type="button"
          onClick={toggleMemoryAnchors}
          className={`px-2.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1 min-h-[40px] transition ${
            showMemoryAnchors
              ? 'bg-rose-50 border-rose-200 text-rose-700'
              : 'bg-slate-100 border-slate-200 text-slate-500'
          }`}
        >
          {showMemoryAnchors ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          {showMemoryAnchors ? '图层开启' : '已隐藏'}
        </button>
      </div>

      {/* 快捷新建 & 地图选点 */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="py-2.5 px-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 min-h-[44px] transition"
        >
          <Plus className="w-4 h-4" />
          钉下回忆锚点
        </button>
        <button
          type="button"
          onClick={() => {
            setPickingMemoryLocation(!pickingMemoryLocation);
            setShowAddForm(true);
          }}
          className={`py-2.5 px-3 rounded-2xl text-xs font-bold border flex items-center justify-center gap-1.5 min-h-[44px] transition ${
            pickingMemoryLocation
              ? 'bg-rose-600 text-white border-rose-600'
              : 'bg-white text-slate-700 border-slate-200 hover:border-rose-300'
          }`}
        >
          <Crosshair className="w-4 h-4" />
          {pickingMemoryLocation ? '请在地图点选位置...' : '地图点击选点'}
        </button>
      </div>

      {/* 分类色标筛选 */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setMemoryCategoryFilter('all')}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition ${
            memoryCategoryFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-600 border-slate-200'
          }`}
        >
          全部 ({anchors.length})
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setMemoryCategoryFilter(c.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border flex items-center gap-1 transition ${
              memoryCategoryFilter === c.id
                ? 'text-white border-transparent shadow-sm'
                : 'bg-white text-slate-700 border-slate-200'
            }`}
            style={memoryCategoryFilter === c.id ? { backgroundColor: c.color } : undefined}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
            {c.label}
          </button>
        ))}
      </div>

      {/* 新增回忆锚点表单 */}
      {showAddForm && (
        <form
          onSubmit={handleSaveAnchor}
          className="p-3.5 rounded-2xl bg-rose-50/60 border border-rose-200/80 space-y-2.5"
        >
          <div className="flex items-center justify-between text-[11px] text-rose-900">
            <span className="font-bold">新回忆锚点坐标</span>
            <span className="font-mono">
              {targetCoords.lat.toFixed(4)}, {targetCoords.lng.toFixed(4)}
            </span>
          </div>

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="回忆标题（如：鸭川日落前的橘子汽水）"
            className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium"
            required
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-600">选择颜色分类</span>
              <button
                type="button"
                onClick={() => setAddingCat((v) => !v)}
                className="text-[11px] font-bold text-rose-600 hover:underline"
              >
                + 自定义分类色标
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCatId(c.id)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition ${
                    catId === c.id ? 'text-white border-transparent shadow-sm' : 'bg-white text-slate-700 border-slate-200'
                  }`}
                  style={catId === c.id ? { backgroundColor: c.color } : undefined}
                >
                  {c.emoji} {c.label}
                </button>
              ))}
            </div>
          </div>

          {addingCat && (
            <div className="p-2.5 rounded-xl bg-white border border-rose-200 space-y-2">
              <div className="flex gap-1.5">
                <input
                  value={newCatLabel}
                  onChange={(e) => setNewCatLabel(e.target.value)}
                  placeholder="新分类名（如：咖啡馆）"
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSaveCategory}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                >
                  添加
                </button>
              </div>
              <div className="flex gap-1.5">
                {COLOR_SWATCHES.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setNewCatColor(col)}
                    className={`w-6 h-6 rounded-full border-2 ${
                      newCatColor === col ? 'border-slate-900 scale-110' : 'border-white'
                    }`}
                    style={{ backgroundColor: col }}
                  />
                ))}
              </div>
            </div>
          )}

          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={2}
            placeholder="写下此刻的感受或避坑提示..."
            className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
          />

          <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-dashed border-rose-300 text-xs text-rose-700 cursor-pointer">
            <span className="flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5" />
              {files.length > 0 ? `已选 ${files.length} 张照片（本地 IndexedDB 存原图）` : '附加回忆照片（选填）'}
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
          </label>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
          >
            保存回忆锚点到地图
          </button>
        </form>
      )}

      {/* 锚点列表 */}
      {filtered.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-1">
          <MapPin className="w-6 h-6 text-slate-300 mx-auto" />
          <div className="text-xs font-semibold text-slate-600">还没有回忆锚点</div>
          <div className="text-[11px] text-slate-400">点击上方「地图点击选点」即可在任意位置钉下专属回忆</div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered
            .slice()
            .sort((a, b) => b.createdAt - a.createdAt)
            .map((a) => (
              <div
                key={a.id}
                onClick={() => flyTo(a.coords, 16)}
                className="p-3 rounded-2xl bg-white border border-slate-200 hover:border-rose-300 cursor-pointer transition space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white shrink-0"
                        style={{ backgroundColor: a.color }}
                      >
                        {a.emoji} {a.categoryLabel}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">{a.date}</span>
                    </div>
                    <div className="text-xs font-bold text-slate-900 mt-1 truncate">{a.title}</div>
                  </div>
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      handleDeleteAnchor(a);
                    }}
                    className="p-1.5 text-slate-300 hover:text-rose-500"
                    title="删除锚点"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {a.comment && <p className="text-[11px] text-slate-600 leading-relaxed">{a.comment}</p>}
                <AnchorThumbs mediaIds={a.mediaIds} />
              </div>
            ))}
        </div>
      )}
    </div>
  );
};
