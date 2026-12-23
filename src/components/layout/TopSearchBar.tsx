import React, { useRef, useState } from 'react';
import {
  Search,
  X,
  Route,
  Footprints,
  Loader2,
  BookOpen,
  Settings,
  Navigation,
  Sparkles,
  Check,
  EyeOff,
  CalendarPlus,
  RefreshCw,
  AlertCircle,
  MoreHorizontal,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { searchSmartPlace, type SmartPlaceHit } from '../../services/geoRegionService';
import { fetchOverpassNearbyPois } from '../../services/freeEnrichmentService';
import { useAppStore, MY_LOCATION_POI_ID, type MapCategoryFilter } from '../../stores/useAppStore';
import { db } from '../../db/schema';
import type { POI } from '../../types';

const FILTER_CHIPS: { key: MapCategoryFilter; label: string }[] = [
  { key: 'all', label: '全部显示' },
  { key: 'none', label: '全部不选' },
  { key: 'bookmarked', label: '收藏' },
  { key: 'attraction', label: '景点' },
  { key: 'food', label: '美食' },
  { key: 'hotel', label: '酒店' },
  { key: 'shop', label: '购物' },
];

interface TopSearchBarProps {
  onOpenSettings: () => void;
}

export const TopSearchBar: React.FC<TopSearchBarProps> = ({ onOpenSettings }) => {
  const {
    categoryFilter,
    setCategoryFilter,
    showPlannedTrack,
    showRealityTrack,
    showMemoryAnchors,
    togglePlannedTrack,
    toggleRealityTrack,
    toggleMemoryAnchors,
    flyTo,
    setMapPanelMode,
    setSelectedPoiId,
    openRouteBetween,
    routeOriginPoiId,
    activeTripId,
    selectedDayIndex,
    userLocation,
    mapCamera,
  } = useAppStore();

  const activeTrip = useLiveQuery(() => db.trips.get(activeTripId), [activeTripId]);
  const localPois = useLiveQuery(() => db.pois.toArray(), []) ?? [];

  const [query, setQuery] = useState('');
  const [searchingTerm, setSearchingTerm] = useState('');
  const [searchScope, setSearchScope] = useState<'trip_nearby' | 'global'>('trip_nearby');
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchedOnce, setSearchedOnce] = useState(false);
  const [results, setResults] = useState<SmartPlaceHit[]>([]);
  const [importedId, setImportedId] = useState<string | null>(null);
  const [addedTripId, setAddedTripId] = useState<string | null>(null);
  const [targetDayIdx, setTargetDayIdx] = useState<number>(selectedDayIndex);
  const [secondaryMenuId, setSecondaryMenuId] = useState<string | null>(null);
  const [refreshingNearby, setRefreshingNearby] = useState(false);
  const [nearbyToast, setNearbyToast] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  const runSearch = async (rawQuery: string, overrideScope?: 'trip_nearby' | 'global') => {
    const q = rawQuery.trim();
    if (!q) return;
    const activeScope = overrideScope ?? searchScope;
    const seq = ++requestSeqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    // 发起新检索立即清空旧结果，彻底杜绝加载期间误点旧地点加入行程
    setResults([]);
    setSearchingTerm(q);
    setLoading(true);
    setSearchError(null);
    setSearchedOnce(true);

    const timeoutId = window.setTimeout(() => controller.abort(), 8000);

    try {
      // 1) 本地核验库模糊/别名/中英混合检索（零延迟优先）
      const qLow = q.toLowerCase();
      const center = userLocation ?? mapCamera.center;
      const localMatches: SmartPlaceHit[] = localPois
        .filter((p) => {
          const hay = `${p.name.zh} ${p.name.en} ${p.name.local ?? ''} ${p.city} ${p.country} ${p.address} ${p.tags.join(' ')}`.toLowerCase();
          return hay.includes(qLow);
        })
        .slice(0, 6)
        .map((p) => {
          const dLat = p.coords.lat - center.lat;
          const dLng = p.coords.lng - center.lng;
          const approxKm = Number((Math.hypot(dLat * 111, dLng * 95)).toFixed(1));
          return {
            placeId: `local-${p.id}`,
            shortName: p.name.zh,
            address: `${p.name.en} · ${p.address}`,
            city: `${p.country ? `${p.country}·` : ''}${p.city}`,
            lat: p.coords.lat,
            lng: p.coords.lng,
            distanceKm: approxKm,
            sourceLabel: '本地核验库',
            placeType:
              p.category === 'transit_hub'
                ? '车站/枢纽'
                : p.category === 'food'
                ? '美食'
                : p.category === 'hotel'
                ? '酒店'
                : p.category === 'shop'
                ? '购物'
                : '景点',
          };
        });

      // 2) 在线全球/中国大陆搜索
      let remoteMatches: SmartPlaceHit[] = [];
      const tripCities = activeTrip
        ? Array.from(new Set(activeTrip.days.map((d) => d.city).filter(Boolean)))
        : [];
      try {
        remoteMatches = await searchSmartPlace(q, center, {
          signal: controller.signal,
          scope: activeScope,
          tripCities,
        });
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (controller.signal.aborted) {
          setSearchError('在线地理编码请求超时，以下仅展示本地核验库匹配结果。');
        } else if (localMatches.length === 0) {
          setSearchError(err instanceof Error ? err.message : '搜索服务暂时不可用，请重试。');
        }
      }

      // 3) 去重合并（按名称+近似坐标）
      const merged: SmartPlaceHit[] = [...localMatches];
      const seen = new Set(localMatches.map((m) => m.shortName.toLowerCase()));
      for (const r of remoteMatches) {
        const key = r.shortName.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(r);
        }
      }
      if (seq !== requestSeqRef.current) return;
      setResults(merged.slice(0, 10));
    } finally {
      window.clearTimeout(timeoutId);
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(query);
  };

  const handleRefreshNearbyLive = async () => {
    setRefreshingNearby(true);
    setNearbyToast(null);
    try {
      const center = mapCamera.center;
      const livePois = await fetchOverpassNearbyPois(center, 1500, '当前视野周边', '');
      if (livePois.length > 0) {
        await db.pois.bulkPut(livePois);
        if (categoryFilter === 'none') setCategoryFilter('all');
        setNearbyToast(`已从 OpenStreetMap 实时刷新 ${livePois.length} 个周边地点`);
      } else {
        setNearbyToast('当前视野 1.5km 内暂无更多 OSM 标注点，可放大或平移地图再试');
      }
    } catch {
      setNearbyToast('Overpass 实时接口繁忙或网络受限，请稍后重试');
    } finally {
      setRefreshingNearby(false);
      setTimeout(() => setNearbyToast(null), 4000);
    }
  };

  const ensurePoiFromHit = async (hit: SmartPlaceHit): Promise<POI> => {
    if (hit.placeId.startsWith('local-')) {
      const rawId = hit.placeId.replace(/^local-/, '');
      const found = await db.pois.get(rawId);
      if (found) return found;
    }
    const id = `poi-search-${hit.placeId}`;
    const existing = await db.pois.get(id);
    if (existing) return existing;
    const created: POI = {
      id,
      city: hit.city || '目的地',
      country: '',
      category: 'attraction',
      name: { zh: hit.shortName, en: hit.shortName },
      coords: { lat: hit.lat, lng: hit.lng },
      address: hit.address,
      images: [],
      tags: [hit.sourceLabel],
      isBookmarked: false,
      openingHoursText: '营业时间待核实（可点外部平台查看）',
      closedDays: [],
      ratings: [],
      highlights: [hit.address],
      pitfallWarnings: [],
      dataProvenance: {
        credibility: 'live',
        sourceLabel: hit.sourceLabel,
        updatedAt: new Date().toTimeString().slice(0, 5),
      },
    };
    await db.pois.put(created);
    return created;
  };

  const handleInspectHit = async (hit: SmartPlaceHit) => {
    const poi = await ensurePoiFromHit(hit);
    setSelectedPoiId(poi.id);
    flyTo(poi.coords, 15);
    setResults([]);
  };

  const handleNavigateHit = async (hit: SmartPlaceHit) => {
    const poi = await ensurePoiFromHit(hit);
    const originId = userLocation ? MY_LOCATION_POI_ID : routeOriginPoiId;
    openRouteBetween(originId, poi.id);
    flyTo(poi.coords, 15);
    setResults([]);
  };

  const handleAddToTrip = async (hit: SmartPlaceHit) => {
    if (!activeTrip) return;
    const poi = await ensurePoiFromHit(hit);
    const safeDayIdx = Math.min(Math.max(0, targetDayIdx), Math.max(0, activeTrip.days.length - 1));
    const updatedDays = activeTrip.days.map((d, idx) => {
      if (idx !== safeDayIdx) return d;
      const nextOrder = d.items.length;
      const lastEnd = d.items[d.items.length - 1]?.endTime || '14:00';
      const [h, m] = lastEnd.split(':').map(Number);
      const startTotal = (h || 14) * 60 + (m || 0) + 30;
      const endTotal = startTotal + 90;
      const fmt = (mins: number) =>
        `${String(Math.min(23, Math.floor(mins / 60))).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
      return {
        ...d,
        items: [
          ...d.items,
          {
            id: `item-map-${Date.now()}`,
            dayIndex: idx,
            order: nextOrder,
            startTime: fmt(startTotal),
            endTime: fmt(endTotal),
            durationMin: 90,
            poiId: poi.id,
            note: '从地图搜索加入行程',
          },
        ],
      };
    });
    await db.trips.update(activeTrip.id, { days: updatedDays, updatedAt: Date.now() });
    setAddedTripId(hit.placeId);
    setTimeout(() => setAddedTripId(null), 2200);
  };

  const handleQuickImportFootprint = async (hit: SmartPlaceHit, style: 'straight' | 'curved') => {
    await db.footprints.put({
      id: `fp-map-${Date.now()}`,
      tripId: activeTripId,
      dayIndex: selectedDayIndex,
      title: hit.shortName,
      coords: { lat: hit.lat, lng: hit.lng },
      timestamp: Date.now(),
      category: 'other',
      actualTransportMode: style === 'curved' ? 'special' : 'walk',
      quickTags: [style === 'curved' ? '弧线直连导入' : '地图一键导入'],
      comment: hit.address,
      mediaIds: [],
      connectionStyle: style,
    });
    flyTo({ lat: hit.lat, lng: hit.lng }, 15);
    setImportedId(hit.placeId);
    setSecondaryMenuId(null);
    setTimeout(() => setImportedId(null), 2000);
  };

  return (
    <div className="absolute top-0 left-0 right-0 z-[520] safe-pt px-3 pt-3 sm:pt-3 pointer-events-none">
      <div className="max-w-xl mx-auto pointer-events-auto space-y-2">
        <form
          onSubmit={handleSearch}
          className="liquid-glass flex items-center gap-2 rounded-full px-3.5 py-2"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 text-[#1E3A4C] animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-slate-500 shrink-0" />
          )}
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜全球/大陆景点、美食、车站（如：外滩、KLCC、大阪城）"
            className="w-full bg-transparent text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setSearchedOnce(false);
                setSearchError(null);
              }}
              className="p-1 text-slate-400 hover:text-slate-700"
              aria-label="清空搜索"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={handleRefreshNearbyLive}
            disabled={refreshingNearby}
            className="px-2.5 py-1.5 rounded-full bg-[#2E6F68]/10 hover:bg-[#2E6F68]/20 text-xs font-semibold text-[#2E6F68] flex items-center gap-1 shrink-0 transition"
            title="从 OpenStreetMap 免费实时刷新当前视野周边地点与营业时间"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingNearby ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">刷新周边</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedPoiId(null);
              setMapPanelMode('browse', true);
            }}
            className="px-2.5 py-1.5 rounded-full bg-[#1E3A4C]/10 hover:bg-[#1E3A4C]/15 text-xs font-semibold text-[#1E3A4C] flex items-center gap-1 shrink-0 transition"
            title="打开攻略库"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">攻略</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="p-1.5 rounded-full hover:bg-[#1E3A4C]/10 text-slate-600 shrink-0 transition"
            title="BYOK 设置与同步"
          >
            <Settings className="w-4 h-4" />
          </button>
        </form>

        {nearbyToast && (
          <div className="liquid-glass-pill rounded-xl px-3 py-1.5 text-xs font-medium text-[#2E6F68] flex items-center justify-between">
            <span>{nearbyToast}</span>
            <button type="button" onClick={() => setNearbyToast(null)} className="p-0.5">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {loading && (
          <div className="liquid-glass rounded-2xl px-3.5 py-2.5 text-xs text-[var(--wf-ink)] flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 font-semibold">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--wf-primary)] shrink-0" />
              正在检索「{searchingTerm}」（{searchScope === 'trip_nearby' ? '本行程附近优先' : '全球范围'}）...
            </span>
          </div>
        )}

        {searchError && (
          <div className="liquid-glass rounded-2xl px-3.5 py-2.5 text-xs text-[#B83B32] flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {searchError}
            </span>
            <button
              type="button"
              onClick={() => runSearch(query)}
              className="px-2.5 py-1 rounded-lg bg-[#1E3A4C] text-white font-semibold shrink-0"
            >
              重试
            </button>
          </div>
        )}

        {searchedOnce && !loading && results.length === 0 && !searchError && (
          <div className="liquid-glass rounded-2xl px-4 py-3 text-xs text-slate-600 space-y-1.5">
            <div className="font-semibold text-slate-800">未找到「{query}」的精准匹配</div>
            <div>建议尝试：输入城市名 + 地标（如“上海 武康大楼”、“吉隆坡 双子塔”、“大阪城”），或点击右侧「刷新周边」加载实时 OSM 数据。</div>
          </div>
        )}

        {results.length > 0 && (
          <div className="liquid-glass rounded-2xl divide-y divide-[#1E3A4C]/10 max-h-80 overflow-y-auto">
            <div className="px-3.5 py-2 bg-white/80 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-600 font-semibold">检索范围：</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSearchScope('trip_nearby');
                    if (query.trim()) runSearch(query, 'trip_nearby');
                  }}
                  className={`px-2.5 py-1 rounded-full font-bold transition ${
                    searchScope === 'trip_nearby'
                      ? 'bg-[var(--wf-primary)] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  本行程附近
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchScope('global');
                    if (query.trim()) runSearch(query, 'global');
                  }}
                  className={`px-2.5 py-1 rounded-full font-bold transition ${
                    searchScope === 'global'
                      ? 'bg-[var(--wf-primary)] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  全球范围
                </button>
              </div>
            </div>
            {activeTrip && activeTrip.days.length > 0 && (
              <div className="px-3.5 py-2 bg-[#F9F7F2]/90 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 font-medium">快速加入行程目标天数：</span>
                <select
                  value={targetDayIdx}
                  onChange={(e) => setTargetDayIdx(Number(e.target.value))}
                  className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#1E3A4C]"
                >
                  {activeTrip.days.map((d, idx) => (
                    <option key={d.dayIndex} value={idx}>
                      Day {idx + 1} · {d.city}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {results.map((r) => (
              <div key={r.placeId} className="px-3.5 py-2.5 hover:bg-white/70 transition space-y-2">
                <button
                  type="button"
                  onClick={() => handleInspectHit(r)}
                  className="w-full text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-bold text-slate-900 truncate">{r.shortName}</span>
                    <span className="text-xs font-mono tabular-nums-cn text-slate-500 shrink-0">
                      {r.city ? `${r.city} · ` : ''}
                      {r.distanceKm !== undefined ? `${r.distanceKm} km` : ''}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-xs text-slate-500 truncate">{r.address}</span>
                    <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#1E3A4C]/8 text-[#1E3A4C] shrink-0">
                      {r.sourceLabel}
                    </span>
                  </div>
                </button>

                {/* 主决策三动作：查看详情 / 加入行程 / 去这里 */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleInspectHit(r)}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-800 text-xs font-semibold hover:border-[#1E3A4C]/40"
                  >
                    查看详情
                  </button>
                  {activeTrip && (
                    <button
                      type="button"
                      onClick={() => handleAddToTrip(r)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#2E6F68] text-white text-xs font-semibold flex items-center gap-1"
                    >
                      {addedTripId === r.placeId ? (
                        <>
                          <Check className="w-3.5 h-3.5" /> 已加至 Day {targetDayIdx + 1}
                        </>
                      ) : (
                        <>
                          <CalendarPlus className="w-3.5 h-3.5" /> 加入行程(D{targetDayIdx + 1})
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleNavigateHit(r)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1E3A4C] text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <Navigation className="w-3.5 h-3.5" /> 去这里
                  </button>
                  <button
                    type="button"
                    onClick={() => setSecondaryMenuId((cur) => (cur === r.placeId ? null : r.placeId))}
                    className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium flex items-center gap-1"
                    title="更多操作（导入足迹）"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  </button>
                </div>

                {secondaryMenuId === r.placeId && (
                  <div className="rounded-xl bg-[#F9F7F2] border border-[#1E3A4C]/10 p-2 space-y-1.5">
                    <div className="text-[11px] text-slate-500">
                      导入真实足迹（仅记录足迹，不改动原定计划）
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleQuickImportFootprint(r, 'straight')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-1"
                      >
                        {importedId === r.placeId ? <Check className="w-3 h-3" /> : <Footprints className="w-3 h-3" />}
                        直连导入足迹
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickImportFootprint(r, 'curved')}
                        className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold"
                      >
                        弧线导入足迹
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {FILTER_CHIPS.map((chip) => (
            <button
              key={chip.key}
              onClick={() => setCategoryFilter(chip.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1 transition ${
                categoryFilter === chip.key
                  ? chip.key === 'none'
                    ? 'bg-[#B83B32] text-white shadow-sm'
                    : 'bg-[#1E3A4C] text-white shadow-sm'
                  : 'liquid-glass-pill text-slate-700 hover:bg-white'
              }`}
            >
              {chip.key === 'none' && <EyeOff className="w-3 h-3" />}
              {chip.label}
            </button>
          ))}

          <button
            onClick={togglePlannedTrack}
            className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1 transition ${
              showPlannedTrack ? 'bg-[#1E3A4C] text-white shadow-sm' : 'liquid-glass-pill text-slate-600'
            }`}
          >
            <Route className="w-3 h-3" />
            计划线
          </button>

          <button
            onClick={toggleRealityTrack}
            className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1 transition ${
              showRealityTrack ? 'bg-[#2E6F68] text-white shadow-sm' : 'liquid-glass-pill text-slate-600'
            }`}
          >
            <Footprints className="w-3 h-3" />
            真实轨
          </button>

          <button
            onClick={toggleMemoryAnchors}
            className={`px-2.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap flex items-center gap-1 transition ${
              showMemoryAnchors ? 'bg-[#B83B32] text-white shadow-sm' : 'liquid-glass-pill text-slate-600'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            回忆锚点
          </button>
        </div>
      </div>
    </div>
  );
};
