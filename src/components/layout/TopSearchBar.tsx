import React, { useState } from 'react';
import { Search, X, Route, Footprints, Loader2 } from 'lucide-react';
import { searchGlobalPlace, type GeocodeResult } from '../../services/freeApi';
import { useAppStore } from '../../stores/useAppStore';
import type { PoiCategory } from '../../types';

const FILTER_CHIPS: { key: PoiCategory | 'all' | 'bookmarked'; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'bookmarked', label: '⭐ 收藏' },
  { key: 'attraction', label: '⛩️ 景点' },
  { key: 'food', label: '🍜 美食' },
  { key: 'hotel', label: '🏨 酒店' },
  { key: 'shop', label: '🛍️ 购物' },
];

export const TopSearchBar: React.FC = () => {
  const {
    categoryFilter,
    setCategoryFilter,
    showPlannedTrack,
    showRealityTrack,
    togglePlannedTrack,
    toggleRealityTrack,
    flyTo,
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
      <div className="max-w-xl mx-auto pointer-events-auto space-y-2">
        <form
          onSubmit={handleSearch}
          className="flex items-center gap-2 bg-white/95 backdrop-blur-md rounded-2xl shadow-lg border border-slate-200/80 px-3.5 py-2.5"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
          )}
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索全球中英文地点、景点、车站..."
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
        </form>

        {results.length > 0 && (
          <div className="bg-white/95 backdrop-blur rounded-2xl shadow-xl border border-slate-200 divide-y divide-slate-100 max-h-60 overflow-y-auto">
            {results.map((r) => (
              <button
                key={r.placeId}
                onClick={() => {
                  flyTo({ lat: r.lat, lng: r.lng }, 15);
                  setResults([]);
                }}
                className="w-full text-left px-3.5 py-2.5 hover:bg-indigo-50 transition"
              >
                <div className="text-sm font-medium text-slate-800 truncate">{r.shortName}</div>
                <div className="text-xs text-slate-500 truncate">{r.displayName}</div>
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {FILTER_CHIPS.map((chip) => (
            <button
              key={chip.key}
              onClick={() => setCategoryFilter(chip.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shadow-sm border transition ${
                categoryFilter === chip.key
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white/90 text-slate-700 border-slate-200/80'
              }`}
            >
              {chip.label}
            </button>
          ))}

          <button
            onClick={togglePlannedTrack}
            className={`px-2.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shadow-sm border flex items-center gap-1 transition ${
              showPlannedTrack
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white/90 text-slate-600 border-slate-200'
            }`}
          >
            <Route className="w-3.5 h-3.5" />
            计划线
          </button>

          <button
            onClick={toggleRealityTrack}
            className={`px-2.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shadow-sm border flex items-center gap-1 transition ${
              showRealityTrack
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white/90 text-slate-600 border-slate-200'
            }`}
          >
            <Footprints className="w-3.5 h-3.5" />
            真实轨
          </button>
        </div>
      </div>
    </div>
  );
};
