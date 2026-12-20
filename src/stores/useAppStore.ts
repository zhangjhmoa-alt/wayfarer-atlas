import { create } from 'zustand';
import type { AppTab, GeoPoint, MapLayerStyle, PoiCategory } from '../types';
import { SEED_TRIP_ID } from '../db/seedKansai';

interface MapCameraTarget {
  center: GeoPoint;
  zoom: number;
  nonce: number;
}

interface ActiveRouteOverlay {
  polyline: [number, number][];
  label: string;
  color: string;
}

interface AppState {
  activeTab: AppTab;
  activeTripId: string;
  selectedPoiId: string | null;
  selectedDayIndex: number;
  categoryFilter: PoiCategory | 'all' | 'bookmarked';
  mapLayer: MapLayerStyle;
  showPlannedTrack: boolean;
  showRealityTrack: boolean;
  mapCamera: MapCameraTarget;
  userLocation: GeoPoint | null;
  sheetSnap: 'collapsed' | 'half' | 'full';
  isRightPanelOpen: boolean;

  // 阶段 2：全交通路由状态
  routeOriginPoiId: string;
  routeDestPoiId: string;
  departureTime: string;
  withLargeLuggage: boolean;
  activeRouteOverlay: ActiveRouteOverlay | null;

  setActiveTab: (tab: AppTab) => void;
  setActiveTripId: (id: string) => void;
  setSelectedPoiId: (id: string | null) => void;
  setSelectedDayIndex: (day: number) => void;
  setCategoryFilter: (cat: PoiCategory | 'all' | 'bookmarked') => void;
  setMapLayer: (layer: MapLayerStyle) => void;
  togglePlannedTrack: () => void;
  toggleRealityTrack: () => void;
  flyTo: (center: GeoPoint, zoom?: number) => void;
  setUserLocation: (loc: GeoPoint | null) => void;
  setSheetSnap: (snap: 'collapsed' | 'half' | 'full') => void;
  toggleRightPanel: () => void;
  openRouteBetween: (originId: string, destId: string) => void;
  setRouteOriginPoiId: (id: string) => void;
  setRouteDestPoiId: (id: string) => void;
  setDepartureTime: (t: string) => void;
  setWithLargeLuggage: (v: boolean) => void;
  setActiveRouteOverlay: (overlay: ActiveRouteOverlay | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'explore',
  activeTripId: SEED_TRIP_ID,
  selectedPoiId: null,
  selectedDayIndex: 0,
  categoryFilter: 'all',
  mapLayer: 'standard',
  showPlannedTrack: true,
  showRealityTrack: true,
  mapCamera: {
    center: { lat: 34.835, lng: 135.635 },
    zoom: 10,
    nonce: 0,
  },
  userLocation: null,
  sheetSnap: 'half',
  isRightPanelOpen: true,

  routeOriginPoiId: 'poi-cross-osaka',
  routeDestPoiId: 'poi-osaka-castle',
  departureTime: '09:30',
  withLargeLuggage: false,
  activeRouteOverlay: null,

  setActiveTab: (activeTab) => set({ activeTab, isRightPanelOpen: true }),
  setActiveTripId: (activeTripId) => set({ activeTripId }),
  setSelectedPoiId: (selectedPoiId) =>
    set((s) => ({
      selectedPoiId,
      sheetSnap: selectedPoiId ? 'half' : s.sheetSnap,
      isRightPanelOpen: true,
    })),
  setSelectedDayIndex: (selectedDayIndex) => set({ selectedDayIndex }),
  setCategoryFilter: (categoryFilter) => set({ categoryFilter }),
  setMapLayer: (mapLayer) => set({ mapLayer }),
  togglePlannedTrack: () => set((s) => ({ showPlannedTrack: !s.showPlannedTrack })),
  toggleRealityTrack: () => set((s) => ({ showRealityTrack: !s.showRealityTrack })),
  flyTo: (center, zoom = 15) =>
    set((s) => ({ mapCamera: { center, zoom, nonce: s.mapCamera.nonce + 1 } })),
  setUserLocation: (userLocation) => set({ userLocation }),
  setSheetSnap: (sheetSnap) => set({ sheetSnap }),
  toggleRightPanel: () => set((s) => ({ isRightPanelOpen: !s.isRightPanelOpen })),
  openRouteBetween: (originId, destId) =>
    set({
      routeOriginPoiId: originId,
      routeDestPoiId: destId,
      activeTab: 'routing',
      sheetSnap: 'half',
      isRightPanelOpen: true,
    }),
  setRouteOriginPoiId: (routeOriginPoiId) => set({ routeOriginPoiId }),
  setRouteDestPoiId: (routeDestPoiId) => set({ routeDestPoiId }),
  setDepartureTime: (departureTime) => set({ departureTime }),
  setWithLargeLuggage: (withLargeLuggage) => set({ withLargeLuggage }),
  setActiveRouteOverlay: (activeRouteOverlay) => set({ activeRouteOverlay }),
}));
