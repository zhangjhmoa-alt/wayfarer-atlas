import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { LocateFixed, Layers } from 'lucide-react';
import type { FootprintRecord, MapLayerStyle, POI, PoiCategory, Trip } from '../../types';
import { useAppStore } from '../../stores/useAppStore';

const TILE_CONFIG: Record<MapLayerStyle, { url: string; attribution: string; label: string }> = {
  standard: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    label: '标准',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri World Imagery',
    label: '卫星',
  },
  terrain: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; OpenTopoMap',
    label: '地形',
  },
  dark: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    label: '深色',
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
  const ring = isSelected ? '0 0 0 4px rgba(79,70,229,0.35)' : '0 3px 8px rgba(15,23,42,0.35)';
  const star = isBookmarked
    ? `<span style="position:absolute;top:-4px;right:-4px;font-size:11px;line-height:1">⭐</span>`
    : '';

  return L.divIcon({
    className: 'wayfarer-marker-wrapper',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2.5px solid #ffffff;box-shadow:${ring};display:flex;align-items:center;justify-content:center;font-size:${isSelected ? 18 : 14}px;transition:transform 0.15s;">${emoji}${star}</div>`,
  });
}

function CameraController() {
  const map = useMap();
  const mapCamera = useAppStore((s) => s.mapCamera);
  const activeRouteOverlay = useAppStore((s) => s.activeRouteOverlay);

  useEffect(() => {
    if (mapCamera.nonce === 0) return;
    map.flyTo([mapCamera.center.lat, mapCamera.center.lng], mapCamera.zoom, {
      duration: 0.75,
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

  return (
    <div className="relative w-full h-full">
      <MapContainer
        center={[mapCamera.center.lat, mapCamera.center.lng]}
        zoom={mapCamera.zoom}
        zoomControl={false}
        className="w-full h-full z-0"
      >
        <TileLayer
          key={mapLayer}
          url={TILE_CONFIG[mapLayer].url}
          attribution={TILE_CONFIG[mapLayer].attribution}
        />
        <CameraController />

        {plannedLine.length >= 2 && (
          <Polyline
            positions={plannedLine}
            pathOptions={{ color: '#4f46e5', weight: 3, dashArray: '8 8', opacity: 0.7 }}
          />
        )}

        {realityLine.length >= 2 && (
          <Polyline
            positions={realityLine}
            pathOptions={{ color: '#10b981', weight: 4, opacity: 0.9 }}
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
                setActiveTab('explore');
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
              iconSize: [20, 20],
              iconAnchor: [10, 10],
              html: `<div style="width:18px;height:18px;border-radius:9999px;background:#0ea5e9;border:3px solid #fff;box-shadow:0 0 0 6px rgba(14,165,233,0.3);"></div>`,
            })}
          />
        )}
      </MapContainer>

      {activeRouteOverlay && (
        <div className="absolute left-3 top-28 z-[500] bg-slate-900/90 text-white text-xs px-3 py-1.5 rounded-full shadow-lg backdrop-blur flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full" style={{ background: activeRouteOverlay.color }} />
          <span className="max-w-[200px] truncate">{activeRouteOverlay.label}</span>
        </div>
      )}

      <div className="absolute right-3 top-28 z-[500] flex flex-col gap-2">
        <div className="relative">
          <button
            onClick={() => setLayerMenuOpen((v) => !v)}
            className="w-10 h-10 rounded-2xl bg-white/95 backdrop-blur shadow-lg border border-slate-200 flex items-center justify-center text-slate-700 active:scale-95 transition"
            aria-label="切换底图"
          >
            <Layers className="w-5 h-5" />
          </button>
          {layerMenuOpen && (
            <div className="absolute right-12 top-0 bg-white/95 backdrop-blur rounded-2xl shadow-xl border border-slate-200 p-1.5 flex gap-1">
              {(Object.keys(TILE_CONFIG) as MapLayerStyle[]).map((style) => (
                <button
                  key={style}
                  onClick={() => {
                    setMapLayer(style);
                    setLayerMenuOpen(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                    mapLayer === style
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {TILE_CONFIG[style].label}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          onClick={handleLocateMe}
          className="w-10 h-10 rounded-2xl bg-white/95 backdrop-blur shadow-lg border border-slate-200 flex items-center justify-center text-indigo-600 active:scale-95 transition"
          aria-label="定位当前位置"
        >
          <LocateFixed className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};

