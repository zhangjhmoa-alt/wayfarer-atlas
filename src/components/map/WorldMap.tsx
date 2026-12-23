import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { LocateFixed, Layers, Navigation, Sparkles, Info, X, Plus, Minus } from 'lucide-react';
import type { FootprintRecord, MapLayerStyle, MemoryAnchor, POI, PoiCategory, Trip } from '../../types';
import { useAppStore, MY_LOCATION_POI_ID } from '../../stores/useAppStore';
import { db } from '../../db/schema';
import { useDeviceLayout } from '../../hooks/useDeviceLayout';
import {
  TILE_LAYERS,
  buildCurvedArc,
  fromDisplayLatLng,
  isInsideChinaMainland,
  toDisplayLatLng,
} from '../../services/geoRegionService';

const CATEGORY_STYLE: Record<PoiCategory, { bg: string; emoji: string }> = {
  attraction: { bg: '#2563eb', emoji: '⛩️' },
  food: { bg: '#ea580c', emoji: '🍜' },
  shop: { bg: '#db2777', emoji: '🛍️' },
  hotel: { bg: '#7c3aed', emoji: '🏨' },
  transit_hub: { bg: '#059669', emoji: '🚄' },
};

// 图标实例缓存，避免每次 React 重渲染重建近百个 Leaflet Marker DOM 节点（彻底消除拖动卡顿）
const poiIconCache = new Map<string, L.DivIcon>();
const anchorIconCache = new Map<string, L.DivIcon>();

function createPoiIcon(category: PoiCategory, isSelected: boolean, isBookmarked: boolean) {
  const cacheKey = `${category}-${isSelected ? 1 : 0}-${isBookmarked ? 1 : 0}`;
  const cached = poiIconCache.get(cacheKey);
  if (cached) return cached;

  const { bg, emoji } = CATEGORY_STYLE[category];
  const size = isSelected ? 40 : 32;
  const ring = isSelected
    ? '0 0 0 5px rgba(37,99,235,0.28), 0 6px 18px rgba(15,23,42,0.28)'
    : '0 4px 12px rgba(15,23,42,0.24)';
  const star = isBookmarked
    ? `<span style="position:absolute;top:-4px;right:-4px;font-size:10px;line-height:1">⭐</span>`
    : '';

  const icon = L.divIcon({
    className: 'wayfarer-marker-wrapper',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2.5px solid #ffffff;box-shadow:${ring};display:flex;align-items:center;justify-content:center;font-size:${isSelected ? 18 : 14}px;">${emoji}${star}</div>`,
  });
  poiIconCache.set(cacheKey, icon);
  return icon;
}

function createMemoryAnchorIcon(color: string, emoji: string) {
  const cacheKey = `${color}-${emoji}`;
  const cached = anchorIconCache.get(cacheKey);
  if (cached) return cached;
  const icon = L.divIcon({
    className: 'wayfarer-marker-wrapper',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div style="width:30px;height:30px;border-radius:10px;transform:rotate(45deg);background:${color};border:2px solid #ffffff;box-shadow:0 4px 12px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(-45deg);font-size:13px;">${emoji}</span></div>`,
  });
  anchorIconCache.set(cacheKey, icon);
  return icon;
}

function createUserLocationIcon(heading: number | null) {
  const cone =
    heading !== null && !Number.isNaN(heading)
      ? `<div style="position:absolute;inset:-8px;transform:rotate(${heading}deg);display:flex;justify-content:center;pointer-events:none;">
          <div style="width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;border-bottom:18px solid rgba(37,99,235,0.45);margin-top:-6px;"></div>
         </div>`
      : '';
  return L.divIcon({
    className: 'wayfarer-marker-wrapper',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div style="position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center;">
      ${cone}
      <span class="gps-pulse-ring" style="position:absolute;width:26px;height:26px;border-radius:9999px;background:rgba(37,99,235,0.32);"></span>
      <span style="position:relative;width:15px;height:15px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(15,23,42,0.38);"></span>
    </div>`,
  });
}

function MapInteractionBridge({ usesGcj02 }: { usesGcj02: boolean }) {
  const map = useMap();
  const { isSplitScreen } = useDeviceLayout();
  const mapCamera = useAppStore((s) => s.mapCamera);
  const activeRouteOverlay = useAppStore((s) => s.activeRouteOverlay);
  const activeNavigation = useAppStore((s) => s.activeNavigation);
  const userLocation = useAppStore((s) => s.userLocation);
  const isRightPanelOpen = useAppStore((s) => s.isRightPanelOpen);
  const isDrawerOpen = useAppStore((s) => s.isDrawerOpen);
  const pickingMemoryLocation = useAppStore((s) => s.pickingMemoryLocation);
  const setPendingMemoryCoords = useAppStore((s) => s.setPendingMemoryCoords);
  const setPickingMemoryLocation = useAppStore((s) => s.setPickingMemoryLocation);
  const setMapPanelMode = useAppStore((s) => s.setMapPanelMode);

  useMapEvents({
    click(e) {
      if (!pickingMemoryLocation) return;
      const wgs = fromDisplayLatLng(e.latlng.lat, e.latlng.lng, usesGcj02);
      setPendingMemoryCoords(wgs);
      setPickingMemoryLocation(false);
      setMapPanelMode('memories', true);
    },
  });

  // 避让侧边栏/底部抽屉的动态边距计算
  const getSafePadding = (): { topLeft: [number, number]; bottomRight: [number, number] } => {
    if (isSplitScreen) {
      return {
        topLeft: [48, 96],
        bottomRight: [isRightPanelOpen ? 70 : 48, 86],
      };
    }
    return {
      topLeft: [32, 112],
      bottomRight: [32, isDrawerOpen ? 300 : 120],
    };
  };

  useEffect(() => {
    if (mapCamera.nonce === 0) return;
    const target = toDisplayLatLng(mapCamera.center, usesGcj02);
    map.flyTo(target, mapCamera.zoom, { duration: 0.65 });
  }, [map, mapCamera, usesGcj02]);

  useEffect(() => {
    if (activeNavigation) return;
    if (activeRouteOverlay && activeRouteOverlay.polyline.length >= 2) {
      const converted = activeRouteOverlay.polyline.map(([lat, lng]) =>
        toDisplayLatLng({ lat, lng }, usesGcj02)
      );
      const bounds = L.latLngBounds(converted);
      const pad = getSafePadding();
      map.fitBounds(bounds, {
        paddingTopLeft: pad.topLeft,
        paddingBottomRight: pad.bottomRight,
        maxZoom: 15,
        animate: true,
      });
    }
  }, [map, activeRouteOverlay, activeNavigation, usesGcj02, isSplitScreen, isRightPanelOpen, isDrawerOpen]);

  useEffect(() => {
    if (!activeNavigation) return;
    const step = activeNavigation.option.turnSteps?.[activeNavigation.currentStepIndex];
    if (step) {
      const pt = toDisplayLatLng({ lat: step.location[0], lng: step.location[1] }, usesGcj02);
      map.flyTo(pt, 17, { duration: 0.6 });
    } else if (userLocation) {
      map.flyTo(toDisplayLatLng(userLocation, usesGcj02), 17, { duration: 0.6 });
    }
  }, [map, activeNavigation?.currentStepIndex, Boolean(activeNavigation), usesGcj02]);

  // 修复移动端/平板端容器尺寸变化或旋转后地图大片空白问题
  useEffect(() => {
    const container = map.getContainer();
    const refresh = () => {
      window.requestAnimationFrame(() => {
        try {
          map.invalidateSize({ animate: false });
        } catch {
          // ignore
        }
      });
    };
    const t1 = window.setTimeout(refresh, 180);
    const t2 = window.setTimeout(refresh, 650);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(refresh);
      ro.observe(container);
    }
    window.addEventListener('orientationchange', refresh);
    window.addEventListener('resize', refresh);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      ro?.disconnect();
      window.removeEventListener('orientationchange', refresh);
      window.removeEventListener('resize', refresh);
    };
  }, [map]);

  // 监听来自右侧 + / - 按钮的缩放指令
  useEffect(() => {
    const onZoomDelta = (ev: Event) => {
      const delta = (ev as CustomEvent<number>).detail;
      if (delta > 0) map.zoomIn(1);
      else if (delta < 0) map.zoomOut(1);
    };
    window.addEventListener('wayfarer:map-zoom', onZoomDelta);
    return () => window.removeEventListener('wayfarer:map-zoom', onZoomDelta);
  }, [map]);

  return null;
}

interface WorldMapProps {
  pois: POI[];
  trip?: Trip;
  footprints: FootprintRecord[];
  memoryAnchors: MemoryAnchor[];
}

export const WorldMap: React.FC<WorldMapProps> = ({ pois, trip, footprints, memoryAnchors }) => {
  const {
    mapLayer,
    setMapLayer,
    selectedPoiId,
    setSelectedPoiId,
    setMapPanelMode,
    categoryFilter,
    showPlannedTrack,
    showRealityTrack,
    showMemoryAnchors,
    memoryCategoryFilter,
    pickingMemoryLocation,
    mapCamera,
    flyTo,
    userLocation,
    userHeading,
    isTrackingGps,
    setUserLocation,
    setUserHeading,
    setTrackingGps,
    activeRouteOverlay,
    activeNavigation,
    openRouteBetween,
    routeOriginPoiId,
    activeTripId,
    selectedDayIndex,
  } = useAppStore();

  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const tileErrCountRef = useRef(0);
  const [tileState, setTileState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [tileReloadNonce, setTileReloadNonce] = useState(0);
  const [popupDayIdx, setPopupDayIdx] = useState(0);
  const [popupFeedback, setPopupFeedback] = useState<string | null>(null);

  const handlePopupAddToTrip = async (poi: POI) => {
    if (!trip) return;
    const safeDay = Math.min(Math.max(0, popupDayIdx), Math.max(0, trip.days.length - 1));
    const updatedDays = trip.days.map((d, idx) => {
      if (idx !== safeDay) return d;
      const lastEnd = d.items[d.items.length - 1]?.endTime || '14:00';
      const [h, m] = lastEnd.split(':').map(Number);
      const startM = (h || 14) * 60 + (m || 0) + 30;
      const endM = startM + (poi.attractionInfo?.suggestedDurationMin || 90);
      const fmt = (mins: number) =>
        `${String(Math.min(23, Math.floor(mins / 60))).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
      return {
        ...d,
        items: [
          ...d.items,
          {
            id: `item-pop-${Date.now()}`,
            dayIndex: idx,
            order: d.items.length,
            startTime: fmt(startM),
            endTime: fmt(endM),
            durationMin: poi.attractionInfo?.suggestedDurationMin || 90,
            poiId: poi.id,
            note: '从地图弹窗加入行程',
          },
        ],
      };
    });
    await db.trips.update(trip.id, { days: updatedDays, updatedAt: Date.now() });
    setPopupFeedback(`已加入 Day ${safeDay + 1}`);
    setTimeout(() => setPopupFeedback(null), 2000);
  };

  const handlePopupImportFootprint = async (poi: POI, style: 'straight' | 'curved') => {
    await db.footprints.put({
      id: `fp-pop-${Date.now()}`,
      tripId: activeTripId,
      dayIndex: selectedDayIndex,
      title: poi.name.zh,
      coords: poi.coords,
      timestamp: Date.now(),
      category: poi.category === 'food' ? 'food' : poi.category === 'hotel' ? 'hotel' : 'ticket',
      actualTransportMode: style === 'curved' ? 'special' : 'walk',
      quickTags: [style === 'curved' ? '地图弧线足迹' : '地图直连足迹'],
      comment: poi.address,
      mediaIds: [],
      connectionStyle: style,
    });
    setPopupFeedback('已记录足迹（不改动计划）');
    setTimeout(() => setPopupFeedback(null), 2000);
  };

  const layerCfg = TILE_LAYERS[mapLayer];
  const usesGcj02 = layerCfg.usesGcj02;

  // 若进入中国大陆视野且当前为默认海外底图，提供温和建议（不强制打断）
  const inChinaMainland = isInsideChinaMainland(mapCamera.center.lat, mapCamera.center.lng);

  // 开启实时 GPS 追踪（watchPosition）
  useEffect(() => {
    if (!isTrackingGps || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        if (pos.coords.heading !== null && !Number.isNaN(pos.coords.heading)) {
          setUserHeading(pos.coords.heading);
        }
      },
      () => {
        // 定位权限被拒或不可用时静默保留上次坐标
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [isTrackingGps, setUserLocation, setUserHeading]);

  const handleTileError = () => {
    tileErrCountRef.current += 1;
    if (tileErrCountRef.current >= 4) {
      setTileState('error');
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (tileErrCountRef.current >= 10) {
      tileErrCountRef.current = 0;
      const nextLayer = layerCfg.fallbackTo;
      setMapLayer(nextLayer);
      setFallbackNotice(`当前底图连接受阻，已自动切换至「${TILE_LAYERS[nextLayer].label}」`);
      setTimeout(() => setFallbackNotice(null), 4500);
    }
  };

  const handleRetryTiles = () => {
    tileErrCountRef.current = 0;
    setTileState('loading');
    setTileReloadNonce((n) => n + 1);
  };

  const visiblePois = useMemo(() => {
    if (categoryFilter === 'none') return [];
    if (categoryFilter === 'all') return pois;
    if (categoryFilter === 'bookmarked') return pois.filter((p) => p.isBookmarked);
    return pois.filter((p) => p.category === categoryFilter);
  }, [pois, categoryFilter]);

  const visibleAnchors = useMemo(() => {
    if (!showMemoryAnchors) return [];
    if (memoryCategoryFilter === 'all') return memoryAnchors;
    return memoryAnchors.filter((a) => a.categoryId === memoryCategoryFilter);
  }, [memoryAnchors, showMemoryAnchors, memoryCategoryFilter]);

  const plannedLine = useMemo<[number, number][]>(() => {
    if (!trip || !showPlannedTrack) return [];
    const poiMap = new Map(pois.map((p) => [p.id, p]));
    const pts: [number, number][] = [];
    trip.days.forEach((day) => {
      day.items.forEach((item) => {
        const poi = poiMap.get(item.poiId);
        if (poi) pts.push(toDisplayLatLng(poi.coords, usesGcj02));
      });
    });
    return pts;
  }, [trip, pois, showPlannedTrack, usesGcj02]);

  // 双模式真实足迹渲染：模式 A 贴合道路 polyline + 模式 B 直连/弧线
  const realitySegments = useMemo(() => {
    if (!showRealityTrack || footprints.length === 0) return [];
    const sorted = [...footprints].sort((a, b) => a.timestamp - b.timestamp);
    const segs: { id: string; points: [number, number][]; dashed?: boolean; color: string }[] = [];

    sorted.forEach((fp, idx) => {
      if (fp.routePolyline && fp.routePolyline.length >= 2) {
        segs.push({
          id: `road-${fp.id}`,
          points: fp.routePolyline.map(([lat, lng]) => toDisplayLatLng({ lat, lng }, usesGcj02)),
          color: '#059669',
        });
      } else if (idx > 0) {
        const prev = sorted[idx - 1];
        if (fp.connectionStyle === 'curved') {
          const arc = buildCurvedArc(prev.coords, fp.coords).map(([lat, lng]) =>
            toDisplayLatLng({ lat, lng }, usesGcj02)
          );
          segs.push({ id: `arc-${fp.id}`, points: arc, dashed: true, color: '#0d9488' });
        } else {
          segs.push({
            id: `str-${fp.id}`,
            points: [
              toDisplayLatLng(prev.coords, usesGcj02),
              toDisplayLatLng(fp.coords, usesGcj02),
            ],
            color: '#10b981',
          });
        }
      }
    });
    return segs;
  }, [footprints, showRealityTrack, usesGcj02]);

  const handleLocateMe = () => {
    setTrackingGps(true);
    if (!navigator.geolocation) {
      flyTo({ lat: 34.6698, lng: 135.5011 }, 15);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(pt);
        if (pos.coords.heading !== null && !Number.isNaN(pos.coords.heading)) {
          setUserHeading(pos.coords.heading);
        }
        if (isInsideChinaMainland(pt.lat, pt.lng) && mapLayer === 'standard') {
          setMapLayer('china_gaode');
        }
        flyTo(pt, 16);
      },
      () => {
        const fallback = userLocation ?? { lat: 34.6698, lng: 135.5011 };
        setUserLocation(fallback);
        flyTo(fallback, 15);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const currentNavStep = activeNavigation?.option.turnSteps?.[activeNavigation.currentStepIndex];

  return (
    <div className={`relative w-full h-full ${pickingMemoryLocation ? 'cursor-crosshair' : ''}`}>
      <MapContainer
        center={toDisplayLatLng(mapCamera.center, usesGcj02)}
        zoom={mapCamera.zoom}
        minZoom={2}
        maxZoom={20}
        preferCanvas={true}
        inertia={true}
        inertiaDeceleration={3000}
        wheelDebounceTime={40}
        zoomControl={false}
        touchZoom={true}
        scrollWheelZoom={true}
        doubleClickZoom={true}
        bounceAtZoomLimits={false}
        className={`w-full h-full z-0 ${layerCfg.muted ? 'wayfarer-muted-tiles' : ''}`}
      >
        <TileLayer
          key={`base-${mapLayer}-${tileReloadNonce}`}
          url={layerCfg.url}
          subdomains={layerCfg.subdomains ?? 'abc'}
          attribution={layerCfg.attribution}
          detectRetina={false}
          maxNativeZoom={layerCfg.maxNativeZoom}
          maxZoom={20}
          keepBuffer={4}
          updateWhenIdle={false}
          eventHandlers={{
            loading: () => setTileState('loading'),
            load: () => {
              tileErrCountRef.current = 0;
              setTileState('loaded');
            },
            tileerror: handleTileError,
          }}
        />
        {layerCfg.labelUrl && (
          <TileLayer
            key={`label-${mapLayer}`}
            url={layerCfg.labelUrl}
            detectRetina={false}
            maxNativeZoom={layerCfg.maxNativeZoom}
            maxZoom={20}
          />
        )}
        <MapInteractionBridge usesGcj02={usesGcj02} />

        {!activeNavigation && plannedLine.length >= 2 && (
          <Polyline
            positions={plannedLine}
            pathOptions={{ color: '#2563eb', weight: 3, dashArray: '7 7', opacity: 0.72 }}
          />
        )}

        {!activeNavigation &&
          realitySegments.map((seg) => (
            <Polyline
              key={seg.id}
              positions={seg.points}
              pathOptions={{
                color: seg.color,
                weight: 4,
                opacity: 0.9,
                dashArray: seg.dashed ? '6 6' : undefined,
              }}
            />
          ))}

        {activeRouteOverlay && activeRouteOverlay.polyline.length >= 2 && (
          <Polyline
            positions={activeRouteOverlay.polyline.map(([lat, lng]) =>
              toDisplayLatLng({ lat, lng }, usesGcj02)
            )}
            pathOptions={{
              color: activeRouteOverlay.color,
              weight: 6,
              opacity: 0.95,
              lineCap: 'round',
              lineJoin: 'round',
            }}
          />
        )}

        {visiblePois.map((poi) => (
          <Marker
            key={poi.id}
            position={toDisplayLatLng(poi.coords, usesGcj02)}
            icon={createPoiIcon(poi.category, selectedPoiId === poi.id, poi.isBookmarked)}
            eventHandlers={{
              click: () => {
                setSelectedPoiId(poi.id);
                flyTo(poi.coords, 15);
              },
            }}
          >
            <Popup>
              <div className="min-w-[215px] space-y-2 p-0.5">
                <div>
                  <div className="font-bold text-slate-900 text-[13px] leading-snug">{poi.name.zh}</div>
                  <div className="text-xs text-slate-500 truncate">{poi.name.en} · {poi.city}</div>
                </div>
                {popupFeedback && (
                  <div className="text-xs font-semibold text-[#2E6F68] bg-[#2E6F68]/10 px-2 py-1 rounded-lg">
                    {popupFeedback}
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedPoiId(poi.id)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 text-xs font-semibold"
                  >
                    查看详情
                  </button>
                  <button
                    type="button"
                    onClick={() => openRouteBetween(userLocation ? MY_LOCATION_POI_ID : routeOriginPoiId, poi.id)}
                    className="px-2.5 py-1 rounded-lg bg-[#1E3A4C] text-white text-xs font-semibold"
                  >
                    去这里
                  </button>
                </div>
                {trip && trip.days.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={popupDayIdx}
                      onChange={(e) => setPopupDayIdx(Number(e.target.value))}
                      className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700"
                    >
                      {trip.days.map((d, idx) => (
                        <option key={d.dayIndex} value={idx}>
                          Day {idx + 1}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handlePopupAddToTrip(poi)}
                      className="flex-1 px-2 py-1 rounded-lg bg-[#2E6F68] text-white text-xs font-semibold"
                    >
                      加入行程
                    </button>
                  </div>
                )}
                <div className="pt-1.5 border-t border-slate-200/70 space-y-1">
                  <div className="text-[11px] text-slate-400">仅记录足迹，不改动原定计划</div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePopupImportFootprint(poi, 'straight')}
                      className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[11px] font-medium"
                    >
                      导入足迹(直连)
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePopupImportFootprint(poi, 'curved')}
                      className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 text-[11px] font-medium"
                    >
                      弧线足迹
                    </button>
                  </div>
                </div>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* 回忆锚点图层 */}
        {!activeNavigation &&
          visibleAnchors.map((a) => (
            <Marker
              key={a.id}
              position={toDisplayLatLng(a.coords, usesGcj02)}
              icon={createMemoryAnchorIcon(a.color, a.emoji)}
              eventHandlers={{
                click: () => {
                  setMapPanelMode('memories', true);
                },
              }}
            >
              <Popup>
                <div className="min-w-[150px] space-y-1">
                  <div className="text-[10px] font-bold" style={{ color: a.color }}>
                    {a.emoji} {a.categoryLabel} · {a.date}
                  </div>
                  <div className="font-bold text-slate-900 text-xs">{a.title}</div>
                  {a.comment && <div className="text-[11px] text-slate-600">{a.comment}</div>}
                </div>
              </Popup>
            </Marker>
          ))}

        {userLocation && (
          <Marker
            position={toDisplayLatLng(userLocation, usesGcj02)}
            icon={createUserLocationIcon(userHeading)}
          >
            <Popup>
              <div className="text-xs font-bold text-blue-700">我的实时位置（GPS）</div>
              <div className="text-[10px] text-slate-500 font-mono">
                WGS-84: {userLocation.lat.toFixed(5)}, {userLocation.lng.toFixed(5)}
              </div>
            </Popup>
          </Marker>
        )}

        {activeNavigation && currentNavStep && (
          <Marker
            position={toDisplayLatLng(
              { lat: currentNavStep.location[0], lng: currentNavStep.location[1] },
              usesGcj02
            )}
            icon={L.divIcon({
              className: 'wayfarer-marker-wrapper',
              iconSize: [24, 24],
              iconAnchor: [12, 12],
              html: `<div style="width:24px;height:24px;border-radius:9999px;background:#f59e0b;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.35);"></div>`,
            })}
          />
        )}
      </MapContainer>

      {/* 底图降级或中国大陆坐标系切换提示 */}
      {tileState === 'error' && !activeNavigation && (
        <div className="absolute top-[118px] left-1/2 -translate-x-1/2 z-[540] max-w-[92vw] px-3 py-2 rounded-2xl bg-slate-900/92 text-white text-xs shadow-xl flex flex-wrap items-center justify-center gap-1.5 backdrop-blur-md">
          <span className="font-semibold">底图加载缓慢或受阻</span>
          <button
            type="button"
            onClick={handleRetryTiles}
            className="px-2 py-0.5 rounded-lg bg-white text-slate-900 font-bold"
          >
            重试
          </button>
          <button
            type="button"
            onClick={() => {
              tileErrCountRef.current = 0;
              setTileState('loading');
              setMapLayer(mapLayer === 'china_gaode' ? 'standard' : 'china_gaode');
            }}
            className="px-2 py-0.5 rounded-lg bg-amber-400 text-slate-950 font-bold"
          >
            切{mapLayer === 'china_gaode' ? '全球底图' : '高德高清'}
          </button>
          <button
            type="button"
            onClick={() => {
              tileErrCountRef.current = 0;
              setTileState('loading');
              setMapLayer('terrain');
            }}
            className="px-2 py-0.5 rounded-lg bg-white/15 text-white font-semibold"
          >
            切 OSM
          </button>
        </div>
      )}

      {fallbackNotice && (
        <div className="absolute top-[112px] left-1/2 -translate-x-1/2 z-[520] px-3 py-1.5 rounded-full bg-slate-900/90 text-white text-[11px] font-semibold shadow-lg">
          {fallbackNotice}
        </div>
      )}

      {!activeNavigation && inChinaMainland && mapLayer !== 'china_gaode' && !fallbackNotice && (
        <button
          type="button"
          onClick={() => setMapLayer('china_gaode')}
          className="absolute top-[112px] left-1/2 -translate-x-1/2 z-[510] px-3 py-1.5 rounded-full liquid-glass-pill text-[11px] font-bold text-blue-700 hover:bg-white transition"
        >
          检测到中国大陆区域 · 一键切为高清纠偏底图
        </button>
      )}

      {pickingMemoryLocation && (
        <div className="absolute top-[112px] left-1/2 -translate-x-1/2 z-[530] px-3.5 py-2 rounded-full bg-rose-600 text-white text-xs font-bold shadow-lg flex items-center gap-2">
          <span>轻点地图任意位置钉下回忆锚点</span>
        </div>
      )}

      {/* 右侧垂直极简毛玻璃快捷工具组（所有点击区 >= 44px） */}
      {!activeNavigation && (
        <div className="absolute right-3 top-[148px] z-[460] flex flex-col gap-2">
          <div className="liquid-glass-pill rounded-2xl flex flex-col overflow-hidden">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('wayfarer:map-zoom', { detail: 1 }))}
              className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-700 hover:text-[var(--wf-primary)] active:bg-black/5 transition border-b border-black/10"
              title="放大地图"
              aria-label="放大地图"
            >
              <Plus className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('wayfarer:map-zoom', { detail: -1 }))}
              className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-700 hover:text-[var(--wf-primary)] active:bg-black/5 transition"
              title="缩小地图"
              aria-label="缩小地图"
            >
              <Minus className="w-[18px] h-[18px]" />
            </button>
          </div>
          <button
            type="button"
            onClick={handleLocateMe}
            className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl liquid-glass-pill flex items-center justify-center transition active:scale-95 ${
              isTrackingGps ? 'text-blue-600 ring-2 ring-blue-500/40' : 'text-slate-700 hover:text-blue-600'
            }`}
            title="回到我的实时 GPS 位置"
            aria-label="定位"
          >
            <LocateFixed className="w-[19px] h-[19px]" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setLayerMenuOpen((v) => !v)}
              className={`w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl liquid-glass-pill flex items-center justify-center transition active:scale-95 ${
                layerMenuOpen ? 'text-blue-600 ring-2 ring-blue-500/40' : 'text-slate-700 hover:text-blue-600'
              }`}
              title="切换高清底图图层"
              aria-label="图层"
            >
              <Layers className="w-[19px] h-[19px]" />
            </button>
            {layerMenuOpen && (
              <div className="absolute right-13 top-0 liquid-glass rounded-2xl p-1.5 flex flex-col gap-1 min-w-[126px]">
                {(['standard', 'china_gaode', 'terrain', 'satellite', 'dark'] as MapLayerStyle[]).map((styleKey) => (
                  <button
                    key={styleKey}
                    type="button"
                    onClick={() => {
                      tileErrCountRef.current = 0;
                      setMapLayer(styleKey);
                      setLayerMenuOpen(false);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold text-left transition ${
                      mapLayer === styleKey
                        ? 'bg-zinc-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {TILE_LAYERS[styleKey].label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMapPanelMode('route', true)}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl liquid-glass-pill flex items-center justify-center text-slate-700 hover:text-blue-600 transition active:scale-95"
            title="地图内置路线规划与逐向导航"
            aria-label="路线与导航"
          >
            <Navigation className="w-[19px] h-[19px]" />
          </button>

          <button
            type="button"
            onClick={() => setMapPanelMode('memories', true)}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl liquid-glass-pill flex items-center justify-center text-rose-600 hover:bg-rose-50 transition active:scale-95"
            title="回忆锚点图层管理"
            aria-label="回忆锚点"
          >
            <Sparkles className="w-[19px] h-[19px]" />
          </button>

          {/* 可折叠地图图例 */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setLegendOpen((v) => !v)}
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl liquid-glass-pill flex items-center justify-center text-slate-600 hover:text-slate-900 transition active:scale-95"
              title="地图图例"
              aria-label="图例"
            >
              {legendOpen ? <X className="w-4 h-4" /> : <Info className="w-4 h-4" />}
            </button>
            {legendOpen && (
              <div className="absolute right-13 bottom-0 liquid-glass rounded-2xl p-3 min-w-[168px] space-y-2 text-[11px] text-slate-700">
                <div className="font-bold text-slate-900">地图图例</div>
                <div className="flex items-center gap-2">
                  <span className="w-5 border-t-2 border-dashed border-blue-600" />
                  <span>计划行程动线</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-5 border-t-[3px] border-emerald-600" />
                  <span>真实足迹（贴路/直连）</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-5 border-t-2 border-dashed border-teal-600" />
                  <span>特色交通（弧线连接）</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm rotate-45 bg-rose-500 inline-block ml-1" />
                  <span>回忆锚点</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
