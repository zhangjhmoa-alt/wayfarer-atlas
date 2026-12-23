import { create } from 'zustand';
import type {
  ActiveNavigationState,
  AppTab,
  ExternalPreviewTarget,
  GeoPoint,
  MapLayerStyle,
  MapPanelMode,
  PoiCategory,
  TransitOption,
  Trip,
  TripsSubTab,
} from '../types';
import { SEED_TRIP_ID } from '../db/seedKansai';

export const MY_LOCATION_POI_ID = '__MY_LOCATION__';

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

export type MapCategoryFilter = PoiCategory | 'all' | 'bookmarked' | 'none';

interface AppState {
  activeTab: AppTab;
  mapPanelMode: MapPanelMode;
  tripsSubTab: TripsSubTab;
  activeTripId: string;
  selectedPoiId: string | null;
  selectedDayIndex: number;
  categoryFilter: MapCategoryFilter;
  mapLayer: MapLayerStyle;
  showPlannedTrack: boolean;
  showRealityTrack: boolean;
  showMemoryAnchors: boolean;
  memoryCategoryFilter: string;
  pickingMemoryLocation: boolean;
  pendingMemoryCoords: GeoPoint | null;

  mapCamera: MapCameraTarget;
  userLocation: GeoPoint | null;
  userHeading: number | null;
  isTrackingGps: boolean;

  isDrawerOpen: boolean;
  sheetSnap: 'collapsed' | 'half' | 'full';
  isRightPanelOpen: boolean;

  routeOriginPoiId: string;
  routeDestPoiId: string;
  departureTime: string;
  withLargeLuggage: boolean;
  activeRouteOverlay: ActiveRouteOverlay | null;

  activeNavigation: ActiveNavigationState | null;
  externalPreview: ExternalPreviewTarget | null;

  setActiveTab: (tab: AppTab, openPanel?: boolean) => void;
  setMapPanelMode: (mode: MapPanelMode, openPanel?: boolean) => void;
  setTripsSubTab: (sub: TripsSubTab) => void;
  undoTripSnapshot: {
    tripId: string;
    previousTrip: Trip;
    reason: string;
    createdAt: number;
  } | null;
  setUndoTripSnapshot: (
    snap: {
      tripId: string;
      previousTrip: Trip;
      reason: string;
      createdAt: number;
    } | null
  ) => void;
  clearUndoTripSnapshot: () => void;
  setActiveTripId: (id: string) => void;
  setSelectedPoiId: (id: string | null) => void;
  setSelectedDayIndex: (day: number) => void;
  setCategoryFilter: (cat: MapCategoryFilter) => void;
  setMapLayer: (layer: MapLayerStyle) => void;
  togglePlannedTrack: () => void;
  toggleRealityTrack: () => void;
  toggleMemoryAnchors: () => void;
  setMemoryCategoryFilter: (catId: string) => void;
  setPickingMemoryLocation: (picking: boolean) => void;
  setPendingMemoryCoords: (coords: GeoPoint | null) => void;
  flyTo: (center: GeoPoint, zoom?: number) => void;
  setUserLocation: (loc: GeoPoint | null) => void;
  setUserHeading: (heading: number | null) => void;
  setTrackingGps: (tracking: boolean) => void;
  setDrawerOpen: (open: boolean) => void;
  setSheetSnap: (snap: 'collapsed' | 'half' | 'full') => void;
  setRightPanelOpen: (open: boolean) => void;
  toggleRightPanel: () => void;
  openRouteBetween: (originId: string, destId: string) => void;
  setRouteOriginPoiId: (id: string) => void;
  setRouteDestPoiId: (id: string) => void;
  setDepartureTime: (t: string) => void;
  setWithLargeLuggage: (v: boolean) => void;
  setActiveRouteOverlay: (overlay: ActiveRouteOverlay | null) => void;

  startNavigation: (
    option: TransitOption,
    originName: string,
    destName: string,
    destCoords: GeoPoint
  ) => void;
  stopNavigation: () => void;
  setNavStepIndex: (idx: number) => void;
  toggleNavVoice: () => void;
  openExternalPreview: (target: ExternalPreviewTarget) => void;
  closeExternalPreview: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'map',
  mapPanelMode: 'browse',
  tripsSubTab: 'planner',
  activeTripId: SEED_TRIP_ID,
  selectedPoiId: null,
  selectedDayIndex: 0,
  categoryFilter: 'all',
  mapLayer: 'standard',
  showPlannedTrack: true,
  showRealityTrack: true,
  showMemoryAnchors: true,
  memoryCategoryFilter: 'all',
  pickingMemoryLocation: false,
  pendingMemoryCoords: null,

  mapCamera: {
    center: { lat: 34.835, lng: 135.635 },
    zoom: 10,
    nonce: 0,
  },
  userLocation: null,
  userHeading: null,
  isTrackingGps: false,

  isDrawerOpen: false,
  sheetSnap: 'half',
  isRightPanelOpen: false,

  routeOriginPoiId: 'poi-cross-osaka',
  routeDestPoiId: 'poi-osaka-castle',
  departureTime: '09:30',
  withLargeLuggage: false,
  activeRouteOverlay: null,

  activeNavigation: null,
  externalPreview: null,
  undoTripSnapshot: null,

  setActiveTab: (activeTab, openPanel = true) =>
    set({
      activeTab,
      isDrawerOpen: openPanel,
      isRightPanelOpen: openPanel,
      sheetSnap: openPanel ? 'half' : 'collapsed',
    }),
  setMapPanelMode: (mapPanelMode, openPanel = true) =>
    set({
      activeTab: 'map',
      mapPanelMode,
      isDrawerOpen: openPanel,
      isRightPanelOpen: openPanel,
      sheetSnap: openPanel ? 'half' : 'collapsed',
    }),
  setTripsSubTab: (tripsSubTab) => set({ tripsSubTab }),
  setUndoTripSnapshot: (undoTripSnapshot) => set({ undoTripSnapshot }),
  clearUndoTripSnapshot: () => set({ undoTripSnapshot: null }),
  setActiveTripId: (activeTripId) => set({ activeTripId }),
  setSelectedPoiId: (selectedPoiId) =>
    set((s) => ({
      selectedPoiId,
      activeTab: selectedPoiId ? 'map' : s.activeTab,
      mapPanelMode: selectedPoiId ? 'poi' : s.mapPanelMode === 'poi' ? 'browse' : s.mapPanelMode,
      isDrawerOpen: selectedPoiId ? true : s.isDrawerOpen,
      isRightPanelOpen: selectedPoiId ? true : s.isRightPanelOpen,
      sheetSnap: selectedPoiId ? 'half' : s.sheetSnap,
    })),
  setSelectedDayIndex: (selectedDayIndex) => set({ selectedDayIndex }),
  setCategoryFilter: (categoryFilter) => set({ categoryFilter }),
  setMapLayer: (mapLayer) => set({ mapLayer }),
  togglePlannedTrack: () => set((s) => ({ showPlannedTrack: !s.showPlannedTrack })),
  toggleRealityTrack: () => set((s) => ({ showRealityTrack: !s.showRealityTrack })),
  toggleMemoryAnchors: () => set((s) => ({ showMemoryAnchors: !s.showMemoryAnchors })),
  setMemoryCategoryFilter: (memoryCategoryFilter) => set({ memoryCategoryFilter }),
  setPickingMemoryLocation: (pickingMemoryLocation) => set({ pickingMemoryLocation }),
  setPendingMemoryCoords: (pendingMemoryCoords) => set({ pendingMemoryCoords }),
  flyTo: (center, zoom = 15) =>
    set((s) => ({ mapCamera: { center, zoom, nonce: s.mapCamera.nonce + 1 } })),
  setUserLocation: (userLocation) => set({ userLocation }),
  setUserHeading: (userHeading) => set({ userHeading }),
  setTrackingGps: (isTrackingGps) => set({ isTrackingGps }),
  setDrawerOpen: (isDrawerOpen) => set({ isDrawerOpen }),
  setSheetSnap: (sheetSnap) => set({ sheetSnap }),
  setRightPanelOpen: (isRightPanelOpen) => set({ isRightPanelOpen }),
  toggleRightPanel: () => set((s) => ({ isRightPanelOpen: !s.isRightPanelOpen })),
  openRouteBetween: (originId, destId) =>
    set({
      routeOriginPoiId: originId,
      routeDestPoiId: destId,
      activeTab: 'map',
      mapPanelMode: 'route',
      isDrawerOpen: true,
      isRightPanelOpen: true,
      sheetSnap: 'half',
    }),
  setRouteOriginPoiId: (routeOriginPoiId) => set({ routeOriginPoiId }),
  setRouteDestPoiId: (routeDestPoiId) => set({ routeDestPoiId }),
  setDepartureTime: (departureTime) => set({ departureTime }),
  setWithLargeLuggage: (withLargeLuggage) => set({ withLargeLuggage }),
  setActiveRouteOverlay: (activeRouteOverlay) => set({ activeRouteOverlay }),

  startNavigation: (option, originName, destName, destCoords) =>
    set({
      activeNavigation: {
        option,
        originName,
        destName,
        destCoords,
        currentStepIndex: 0,
        voiceEnabled: true,
      },
      isTrackingGps: true,
      isDrawerOpen: false,
      isRightPanelOpen: false,
      activeRouteOverlay: option.polyline
        ? {
            polyline: option.polyline,
            label: `导航中：${destName}`,
            color: '#1E3A4C',
          }
        : null,
    }),
  stopNavigation: () =>
    set({
      activeNavigation: null,
    }),
  setNavStepIndex: (idx) =>
    set((s) =>
      s.activeNavigation
        ? {
            activeNavigation: {
              ...s.activeNavigation,
              currentStepIndex: Math.max(0, idx),
            },
          }
        : s
    ),
  toggleNavVoice: () =>
    set((s) =>
      s.activeNavigation
        ? {
            activeNavigation: {
              ...s.activeNavigation,
              voiceEnabled: !s.activeNavigation.voiceEnabled,
            },
          }
        : s
    ),
  openExternalPreview: (externalPreview) => set({ externalPreview }),
  closeExternalPreview: () => set({ externalPreview: null }),
}));
