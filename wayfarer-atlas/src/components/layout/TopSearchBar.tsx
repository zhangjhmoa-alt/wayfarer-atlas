import React, { useState } from 'react';
import { Search, X, Route, Footprints, Loader2, BookOpen, Settings } from 'lucide-react';
import { searchGlobalPlace, type GeocodeResult } from '../../services/freeApi';
import { useAppStore } from '../../stores/useAppStore';
import type { PoiCategory } from '../../types';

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
    togglePlannedTrack,
    toggleRealityTrack,
    flyTo,
    setActiveTab,
    setSelectedPoiId,
  } = useAppStore();

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<GeocodeResult[]>([]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const res = await searchGlobalPlace(query);
      setResults(res);
    } finally {
      setLoading(false);
    }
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
            placeholder="搜索全球地点、景点、车站..."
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

          {/* 二级入口：按需打开全景攻略库，不再常驻遮挡首页地图 */}
          <button
            type="button"
            onClick={() => {
              setSelectedPoiId(null);
              setActiveTab('explore', true);
            }}
            className="px-2.5 py-1 rounded-full bg-slate-900/5 hover:bg-slate-900/10 text-[11px] font-semibold text-slate-700 flex items-center gap-1 shrink-0 transition"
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
          <div className="glass-panel rounded-2xl divide-y divide-slate-200/60 max-h-60 overflow-y-auto">
            {results.map((r) => (
              <button
                key={r.placeId}
                onClick={() => {
                  flyTo({ lat: r.lat, lng: r.lng }, 15);
                  setResults([]);
                }}
                className="w-full text-left px-4 py-2.5 hover:bg-blue-50/70 transition"
              >
                <div className="text-sm font-semibold text-slate-900 truncate">{r.shortName}</div>
                <div className="text-xs text-slate-500 truncate">{r.displayName}</div>
              </button>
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
              showPlannedTrack
                ? 'bg-blue-600 text-white shadow-sm'
                : 'glass-pill text-slate-600'
            }`}
          >
            <Route className="w-3 h-3" />
            计划线
          </button>

          <button
            onClick={toggleRealityTrack}
            className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap flex items-center gap-1 transition ${
              showRealityTrack
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'glass-pill text-slate-600'
            }`}
          >
            <Footprints className="w-3 h-3" />
            真实轨
          </button>
        </div>
      </div>
    </div>
  );
};
