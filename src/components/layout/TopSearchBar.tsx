import React, { useState } from 'react';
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
} from 'lucide-react';
import { searchSmartPlace, type SmartPlaceHit } from '../../services/geoRegionService';
import { useAppStore, MY_LOCATION_POI_ID } from '../../stores/useAppStore';
import { db } from '../../db/schema';
import type { POI, PoiCategory } from '../../types';

const FILTER_CHIPS: { key: PoiCategory | 'all' | 'bookmarked'; label: string }[] = [
  { key: 'all', label: '全部' },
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

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SmartPlaceHit[]>([]);
  const [importedId, setImportedId] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const res = await searchSmartPlace(query, userLocation ?? mapCamera.center);
      setResults(res);
    } finally {
      setLoading(false);
    }
  };

  const ensurePoiFromHit = async (hit: SmartPlaceHit): Promise<POI> => {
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
      openingHoursText: '营业时间请以实地/官方为准',
      closedDays: [],
      ratings: [],
      highlights: [hit.address],
      pitfallWarnings: [],
    };
    await db.pois.put(created);
    return created;
  };

  const handleNavigateHit = async (hit: SmartPlaceHit) => {
    const poi = await ensurePoiFromHit(hit);
    const originId = userLocation ? MY_LOCATION_POI_ID : routeOriginPoiId;
    openRouteBetween(originId, poi.id);
    flyTo(poi.coords, 15);
    setResults([]);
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
    setTimeout(() => setImportedId(null), 2000);
  };

  return (
    <div className="absolute top-0 left-0 right-0 z-[500] safe-pt px-3 pointer-events-none">
      <div className="max-w-lg mx-auto pointer-events-auto space-y-2">
        <form
          onSubmit={handleSearch}
          className="glass-panel flex items-center gap-2 rounded-full px-3.5 py-2"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
          )}
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索全球 / 中国大陆地点、景点、车站..."
            className="w-full bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
              }}
              className="p-1 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setSelectedPoiId(null);
              setMapPanelMode('browse', true);
            }}
            className="px-2.5 py-1.5 rounded-full bg-slate-900/5 hover:bg-slate-900/10 text-[11px] font-semibold text-slate-700 flex items-center gap-1 shrink-0 transition"
            title="打开攻略库"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">攻略</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="p-1.5 rounded-full hover:bg-slate-900/10 text-slate-600 shrink-0 transition"
            title="BYOK 设置与同步"
          >
            <Settings className="w-4 h-4" />
          </button>
        </form>

        {results.length > 0 && (
          <div className="glass-panel rounded-2xl divide-y divide-slate-200/60 max-h-72 overflow-y-auto">
            {results.map((r) => (
              <div key={r.placeId} className="px-3.5 py-2.5 hover:bg-blue-50/50 transition space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    flyTo({ lat: r.lat, lng: r.lng }, 15);
                    setResults([]);
                  }}
                  className="w-full text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 truncate">{r.shortName}</span>
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {r.city ? `${r.city} · ` : ''}
                      {r.distanceKm !== undefined ? `${r.distanceKm} km` : r.sourceLabel}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 truncate">{r.address}</div>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleNavigateHit(r)}
                    className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold flex items-center gap-1"
                  >
                    <Navigation className="w-3 h-3" /> 去这里
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickImportFootprint(r, 'straight')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold flex items-center gap-1"
                  >
                    {importedId === r.placeId ? <Check className="w-3 h-3" /> : <Footprints className="w-3 h-3" />}
                    {importedId === r.placeId ? '已入足迹' : '导入足迹(直连)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickImportFootprint(r, 'curved')}
                    className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 text-[11px] font-bold"
                  >
                    弧线导入
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {FILTER_CHIPS.map((chip) => (
            <button
              key={chip.key}
              onClick={() => setCategoryFilter(chip.key)}
              className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition ${
                categoryFilter === chip.key
                  ? 'bg-zinc-900 text-white shadow-sm'
                  : 'glass-pill text-slate-700 hover:bg-white'
              }`}
            >
              {chip.label}
            </button>
          ))}

          <button
            onClick={togglePlannedTrack}
            className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap flex items-center gap-1 transition ${
              showPlannedTrack ? 'bg-blue-600 text-white shadow-sm' : 'glass-pill text-slate-600'
            }`}
          >
            <Route className="w-3 h-3" />
            计划线
          </button>

          <button
            onClick={toggleRealityTrack}
            className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap flex items-center gap-1 transition ${
              showRealityTrack ? 'bg-emerald-600 text-white shadow-sm' : 'glass-pill text-slate-600'
            }`}
          >
            <Footprints className="w-3 h-3" />
            真实轨
          </button>

          <button
            onClick={toggleMemoryAnchors}
            className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap flex items-center gap-1 transition ${
              showMemoryAnchors ? 'bg-rose-500 text-white shadow-sm' : 'glass-pill text-slate-600'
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
