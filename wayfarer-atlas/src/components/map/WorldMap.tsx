import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { LocateFixed, Layers, Navigation } from 'lucide-react';
import type { FootprintRecord, MapLayerStyle, POI, PoiCategory, Trip } from '../../types';
import { useAppStore } from '../../stores/useAppStore';

/**
 * 100% 永久免 API Key、绝不出现 API key required 白屏的高清底图配置
 * 默认采用 Esri World Street Map（Apple Maps 风格清晰柔和配色 + Retina 渲染）
 */
const TILE_CONFIG: Record<
  MapLayerStyle,
  { url: string; labelUrl?: string; attribution: string; label: string }
> = {
  standard: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri & OpenStreetMap contributors',
    label: '高清标准',
  },
  terrain: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    label: 'OSM 街道',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    labelUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri World Imagery',
    label: '卫星实景',
  },
  dark: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    labelUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri Dark Canvas',
    label: '暗夜极简',
  },
};

const CATEGORY_STYLE: Record<PoiCategory, { bg: string; emoji: string }> = {
  attraction: { bg: '#2563eb', emoji: '⛩️' },
  food: { bg: '#ea580c', emoji: '🍜' },
  shop: { bg: '#db2777', emoji: '🛍️' },
  hotel: { bg: '#7c3aed', emoji: '🏨' },
  transit_hub: { bg: '#059669', emoji: '🚄' },
};

function createPoiIcon(category: PoiCategory, isSelected: boolean, isBookmarked: boolean) {
  const { bg, emoji } = CATEGORY_STYLE[category];
  const size = isSelected ? 40 : 32;
  const ring = isSelected
    ? '0 0 0 5px rgba(37,99,235,0.28), 0 6px 18px rgba(15,23,42,0.28)'
    : '0 4px 12px rgba(15,23,42,0.24)';
  const star = isBookmarked
    ? `<span style="position:absolute;top:-4px;right:-4px;font-size:10px;line-height:1">⭐</span>`
    : '';

  return L.divIcon({
    className: 'wayfarer-marker-wrapper',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2.5px solid #ffffff;box-shadow:${ring};display:flex;align-items:center;justify-content:center;font-size:${isSelected ? 18 : 14}px;transition:transform 0.2s cubic-bezier(0.22,1,0.36,1);">${emoji}${star}</div>`,
  });
}

function CameraController() {
  const map = useMap();
  const mapCamera = useAppStore((s) => s.mapCamera);
  const activeRouteOverlay = useAppStore((s) => s.activeRouteOverlay);

  useEffect(() => {
    if (mapCamera.nonce === 0) return;
    map.flyTo([mapCamera.center.lat, mapCamera.center.lng], mapCamera.zoom, {
      duration: 0.7,
    });
  }, [map, mapCamera]);

  useEffect(() => {
    if (activeRouteOverlay && activeRouteOverlay.polyline.length >= 2) {
      const bounds = L.latLngBounds(activeRouteOverlay.polyline);
      map.fitBounds(bounds, { padding: [70, 70], maxZoom: 15, animate: true });
    }
  }, [map, activeRouteOverlay]);

  return null;
}

interface WorldMapProps {
  pois: POI[];
  trip?: Trip;
  footprints: FootprintRecord[];
}

export const WorldMap: React.FC<WorldMapProps> = ({ pois, trip, footprints }) => {
  const {
    mapLayer,
    setMapLayer,
    selectedPoiId,
    setSelectedPoiId,
    setActiveTab,
    categoryFilter,
    showPlannedTrack,
    showRealityTrack,
    mapCamera,
    flyTo,
    userLocation,
    setUserLocation,
    activeRouteOverlay,
  } = useAppStore();

  const [layerMenuOpen, setLayerMenuOpen] = React.useState(false);

  const visiblePois = useMemo(() => {
    if (categoryFilter === 'all') return pois;
    if (categoryFilter === 'bookmarked') return pois.filter((p) => p.isBookmarked);
    return pois.filter((p) => p.category === categoryFilter);
  }, [pois, categoryFilter]);

  const plannedLine = useMemo<[number, number][]>(() => {
    if (!trip || !showPlannedTrack) return [];
    const poiMap = new Map(pois.map((p) => [p.id, p]));
    const pts: [number, number][] = [];
    trip.days.forEach((day) => {
      day.items.forEach((item) => {
        const poi = poiMap.get(item.poiId);
        if (poi) pts.push([poi.coords.lat, poi.coords.lng]);
      });
    });
    return pts;
  }, [trip, pois, showPlannedTrack]);

  const realityLine = useMemo<[number, number][]>(() => {
    if (!showRealityTrack) return [];
    return [...footprints]
      .sort((a, b) => a.timestamp - b.timestamp)
      .map((f) => [f.coords.lat, f.coords.lng]);
  }, [footprints, showRealityTrack]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(pt);
        flyTo(pt, 15);
      },
      () => {
        flyTo({ lat: 34.6698, lng: 135.5011 }, 14);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const layerCfg = TILE_CONFIG[mapLayer];

  return (
    <div className="relative w-full h-full">
      <MapContainer
        center={[mapCamera.center.lat, mapCamera.center.lng]}
        zoom={mapCamera.zoom}
        zoomControl={false}
        className="w-full h-full z-0"
      >
        <TileLayer
          key={`base-${mapLayer}`}
          url={layerCfg.url}
          attribution={layerCfg.attribution}
          detectRetina={true}
          maxZoom={19}
        />
        {layerCfg.labelUrl && (
          <TileLayer
            key={`label-${mapLayer}`}
            url={layerCfg.labelUrl}
            detectRetina={true}
            maxZoom={19}
          />
        )}
        <CameraController />

        {plannedLine.length >= 2 && (
          <Polyline
            positions={plannedLine}
            pathOptions={{ color: '#2563eb', weight: 3, dashArray: '7 7', opacity: 0.72 }}
          />
        )}

        {realityLine.length >= 2 && (
          <Polyline
            positions={realityLine}
            pathOptions={{ color: '#10b981', weight: 4, opacity: 0.92 }}
          />
        )}

        {activeRouteOverlay && activeRouteOverlay.polyline.length >= 2 && (
          <Polyline
            positions={activeRouteOverlay.polyline}
            pathOptions={{ color: activeRouteOverlay.color, weight: 6, opacity: 0.95 }}
          />
        )}

        {visiblePois.map((poi) => (
          <Marker
            key={poi.id}
            position={[poi.coords.lat, poi.coords.lng]}
            icon={createPoiIcon(poi.category, selectedPoiId === poi.id, poi.isBookmarked)}
            eventHandlers={{
              click: () => {
                setSelectedPoiId(poi.id);
                setActiveTab('explore', true);
                flyTo(poi.coords, 15);
              },
            }}
          >
            <Popup>
              <div className="text-xs font-semibold text-slate-900">{poi.name.zh}</div>
              <div className="text-[11px] text-slate-500">{poi.name.en}</div>
            </Popup>
          </Marker>
        ))}

        {userLocation && (
          <Marker
            position={[userLocation.lat, userLocation.lng]}
            icon={L.divIcon({
              className: 'wayfarer-marker-wrapper',
              iconSize: [28, 28],
              iconAnchor: [14, 14],
              html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
                <span class="gps-pulse-ring" style="position:absolute;width:24px;height:24px;border-radius:9999px;background:rgba(37,99,235,0.35);"></span>
                <span style="position:relative;width:15px;height:15px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.35);"></span>
              </div>`,
            })}
          />
        )}
      </MapContainer>

      {activeRouteOverlay && (
        <div className="absolute left-3 top-28 z-[500] glass-pill text-slate-900 text-xs font-semibold px-3.5 py-1.5 rounded-full flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: activeRouteOverlay.color }} />
          <span className="max-w-[200px] truncate">{activeRouteOverlay.label}</span>
        </div>
      )}

      {/* 右侧垂直快捷毛玻璃工具组（定位、图层、快速导航） */}
      <div className="absolute right-3 top-28 z-[500] glass-panel rounded-2xl p-1 flex flex-col gap-1">
        <div className="relative">
          <button
            onClick={() => setLayerMenuOpen((v) => !v)}
            className="w-10 h-10 rounded-xl hover:bg-slate-900/5 flex items-center justify-center text-slate-700 active:scale-95 transition"
            aria-label="切换底图"
            title="切换高清底图"
          >
            <Layers className="w-[18px] h-[18px]" />
          </button>
          {layerMenuOpen && (
            <div className="absolute right-12 top-0 glass-panel rounded-2xl p-1.5 flex gap-1">
              {(Object.keys(TILE_CONFIG) as MapLayerStyle[]).map((style) => (
                <button
                  key={style}
                  onClick={() => {
                    setMapLayer(style);
                    setLayerMenuOpen(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                    mapLayer === style
                      ? 'bg-zinc-900 text-white'
                      : 'text-slate-700 hover:bg-slate-900/5'
                  }`}
                >
                  {TILE_CONFIG[style].label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="h-[1px] bg-slate-200/70 mx-2" />

        <button
          onClick={handleLocateMe}
          className="w-10 h-10 rounded-xl hover:bg-slate-900/5 flex items-center justify-center text-blue-600 active:scale-95 transition"
          aria-label="回到我的位置"
          title="回到我的位置"
        >
          <LocateFixed className="w-[18px] h-[18px]" />
        </button>

        <div className="h-[1px] bg-slate-200/70 mx-2" />

        <button
          onClick={() => setActiveTab('routing', true)}
          className="w-10 h-10 rounded-xl hover:bg-slate-900/5 flex items-center justify-center text-slate-700 active:scale-95 transition"
          aria-label="全交通路线规划"
          title="路线规划与导航"
        >
          <Navigation className="w-[18px] h-[18px]" />
        </button>
      </div>
    </div>
  );
};
