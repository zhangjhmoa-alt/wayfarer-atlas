import React, { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, useMapEvents } from 'react-leaflet';
import { Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import { searchGlobalPlace } from '../../services/freeApi';
import type { GeoPoint } from '../../types';

interface AutocompleteCandidate {
  id: string;
  name: string;
  subtitle: string;
  lat: number;
  lng: number;
}

async function searchAutocompletePlaces(query: string): Promise<AutocompleteCandidate[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  // 首选免费免 Key 的 Photon 自动补全接口，超时或异常自动降级到 Nominatim
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}&limit=6`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        features?: Array<{
          geometry: { coordinates: [number, number] };
          properties: {
            osm_id?: number;
            name?: string;
            city?: string;
            country?: string;
            street?: string;
          };
        }>;
      };
      const hits: AutocompleteCandidate[] = (data.features ?? [])
        .filter((f) => f.properties?.name || f.properties?.street)
        .map((f, idx) => ({
          id: `ph-${f.properties.osm_id ?? idx}-${idx}`,
          name: f.properties.name || f.properties.street || trimmed,
          subtitle: [f.properties.street, f.properties.city, f.properties.country]
            .filter(Boolean)
            .join(' · '),
          lat: Number(f.geometry.coordinates[1].toFixed(5)),
          lng: Number(f.geometry.coordinates[0].toFixed(5)),
        }));
      if (hits.length > 0) return hits;
    }
  } catch {
    // 降级到 Nominatim
  }

  try {
    const nom = await searchGlobalPlace(trimmed);
    return nom.map((n) => ({
      id: `nom-${n.placeId}`,
      name: n.shortName,
      subtitle: n.displayName,
      lat: Number(n.lat.toFixed(5)),
      lng: Number(n.lng.toFixed(5)),
    }));
  } catch {
    return [];
  }
}

async function reverseGeocode(pt: GeoPoint): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=zh-CN,en&lat=${pt.lat}&lon=${pt.lng}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return `${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}`;
    const data = (await res.json()) as { name?: string; display_name?: string };
    return data.name || data.display_name?.split(',')[0] || `${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}`;
  } catch {
    return `${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)}`;
  }
}

const CrosshairMoveWatcher: React.FC<{ onCenterChange: (pt: GeoPoint) => void }> = ({
  onCenterChange,
}) => {
  useMapEvents({
    moveend: (e) => {
      const c = e.target.getCenter();
      onCenterChange({ lat: Number(c.lat.toFixed(5)), lng: Number(c.lng.toFixed(5)) });
    },
  });
  return null;
};

interface FootprintLocationPickerProps {
  coords: GeoPoint;
  onSelectLocation: (pt: GeoPoint, resolvedName?: string) => void;
}

export const FootprintLocationPicker: React.FC<FootprintLocationPickerProps> = ({
  coords,
  onSelectLocation,
}) => {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<AutocompleteCandidate[]>([]);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [draftCenter, setDraftCenter] = useState<GeoPoint>(coords);
  const [resolvedLabel, setResolvedLabel] = useState('');
  const [reversing, setReversing] = useState(false);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    debounceRef.current = window.setTimeout(async () => {
      setLoading(true);
      try {
        const hits = await searchAutocompletePlaces(query);
        setResults(hits);
      } finally {
        setLoading(false);
      }
    }, 350);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query]);

  const handleMapCenterMoved = async (pt: GeoPoint) => {
    setDraftCenter(pt);
    setReversing(true);
    try {
      const name = await reverseGeocode(pt);
      setResolvedLabel(name);
    } finally {
      setReversing(false);
    }
  };

  return (
    <div className="space-y-2">
      {/* 模式 1：实时搜索自动补全 + 模式 2 地图十字准星入口 */}
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜地点自动补全坐标（如 鸭川 / 浅草 / 咖啡馆）..."
            className="w-full pl-8 pr-7 py-2 rounded-xl bg-white border border-slate-200 text-xs"
          />
          {loading && (
            <Loader2 className="w-3.5 h-3.5 text-emerald-600 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setDraftCenter(coords);
            setResolvedLabel('');
            setMapPickerOpen(true);
          }}
          className="px-2.5 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-700 text-[11px] font-bold flex items-center gap-1 shrink-0 hover:bg-emerald-50 transition"
          title="在地图上拖动十字准星精准选点"
        >
          <Crosshair className="w-3.5 h-3.5" />
          地图选点
        </button>
      </div>

      {/* 自动补全下拉候选 */}
      {results.length > 0 && (
        <div className="bg-white rounded-xl border border-emerald-200 divide-y divide-slate-100 max-h-40 overflow-y-auto shadow-sm">
          {results.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectLocation({ lat: item.lat, lng: item.lng }, item.name);
                setQuery('');
                setResults([]);
              }}
              className="w-full text-left px-3 py-2 hover:bg-emerald-50 flex items-start gap-2 transition"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">{item.name}</div>
                <div className="text-[10px] text-slate-500 truncate">
                  {item.subtitle || `${item.lat}, ${item.lng}`}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* 模式 2：交互式十字准星地图选点弹窗 */}
      {mapPickerOpen && (
        <div className="fixed inset-0 z-[960] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl border border-slate-200 flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-slate-900">拖动地图 · 十字准星精准选点</div>
                <div className="text-[11px] text-slate-500">松手后自动反查当前位置地名</div>
              </div>
              <button
                type="button"
                onClick={() => setMapPickerOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative w-full h-72">
              <MapContainer
                center={[draftCenter.lat, draftCenter.lng]}
                zoom={15}
                zoomControl={false}
                className="w-full h-full z-0"
              >
                <TileLayer
                  url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
                  detectRetina={true}
                  maxZoom={19}
                />
                <CrosshairMoveWatcher onCenterChange={handleMapCenterMoved} />
              </MapContainer>

              {/* 固定居中十字准星 */}
              <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center">
                <div className="relative flex flex-col items-center -mt-4">
                  <div className="w-8 h-8 rounded-full bg-rose-600/20 border-2 border-rose-600 flex items-center justify-center">
                    <div className="w-2 h-2 rounded-full bg-rose-600" />
                  </div>
                  <div className="w-0.5 h-3 bg-rose-600" />
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 space-y-2.5">
              <div className="text-xs text-slate-700 flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 truncate">
                  {reversing ? '正在反查当前地名...' : resolvedLabel || '拖动地图选择打卡位置'}
                </span>
                <span className="font-mono text-[10px] text-slate-500 shrink-0">
                  {draftCenter.lat.toFixed(5)}, {draftCenter.lng.toFixed(5)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectLocation(draftCenter, resolvedLabel || undefined);
                  setMapPickerOpen(false);
                }}
                className="w-full py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
              >
                确认使用此坐标与地名
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
