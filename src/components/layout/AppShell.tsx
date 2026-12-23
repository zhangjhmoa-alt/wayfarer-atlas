import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  PanelRightClose,
  PanelRightOpen,
  Settings,
  Star,
  WifiOff,
  X,
  Navigation,
  Sparkles,
  BookOpen,
  Briefcase,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';
import { useDeviceLayout } from '../../hooks/useDeviceLayout';
import { useOfflineStatus } from '../../hooks/useOfflineStatus';
import { WorldMap } from '../map/WorldMap';
import { TopSearchBar } from './TopSearchBar';
import { BottomSheet } from './BottomSheet';
import { MiniCurrencyBar } from '../currency/MiniCurrencyBar';
import { PoiDetailSheet } from '../guide/PoiDetailSheet';
import { RouteComparePanel } from '../routing/RouteComparePanel';
import { MemoryAnchorsPanel } from '../map/MemoryAnchorsPanel';
import { ManualWorkbench } from '../planner/ManualWorkbench';
import { AIPlannerModal } from '../planner/AIPlannerModal';
import { TripArchiveHeader } from '../planner/TripArchiveHeader';
import { TripPackingPanel } from '../planner/TripPackingPanel';
import { FootprintHub } from '../footprint/FootprintHub';
import { ToolkitHub } from '../toolkit/ToolkitHub';
import { SettingsModal } from '../settings/SettingsModal';
import { NavigationOverlay } from '../routing/NavigationOverlay';
import { ExternalPlatformDrawer } from '../common/ExternalPlatformDrawer';
import { ContextSourceBanner } from '../common/ContextSourceBanner';
import { ThemeSkinSwitcher } from '../common/ThemeSkinSwitcher';
import { applyThemeSkinToDocument, useSettingsStore } from '../../stores/useSettingsStore';
import {
  CinnabarSealIcon,
  ScrollItineraryIcon,
  SiNanCompassIcon,
} from '../common/NeoChineseIcons';
import {
  getCachedExchangeRateSnapshot,
  getExchangeRateSnapshot,
  subscribeExchangeRates,
  type ExchangeRateSnapshot,
} from '../../services/exchangeRateService';
import type { AppTab } from '../../types';

// 极简三栏顶层架构：地图 / 行程 / 工具箱（新中式自定义图标）
const NAV_ITEMS: { key: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'map', label: '地图', icon: SiNanCompassIcon },
  { key: 'trips', label: '行程', icon: ScrollItineraryIcon },
  { key: 'toolbox', label: '工具箱', icon: Briefcase },
];

export const AppShell: React.FC = () => {
  const { isSplitScreen } = useDeviceLayout();
  const isOffline = useOfflineStatus();
  const {
    activeTab,
    setActiveTab,
    mapPanelMode,
    setMapPanelMode,
    tripsSubTab,
    activeTripId,
    selectedPoiId,
    setSelectedPoiId,
    flyTo,
    isDrawerOpen,
    isRightPanelOpen,
    setRightPanelOpen,
    toggleRightPanel,
    setActiveRouteOverlay,
    activeNavigation,
    mapCamera,
  } = useAppStore();

  const [fxSnapshot, setFxSnapshot] = useState<ExchangeRateSnapshot>(() =>
    getCachedExchangeRateSnapshot()
  );
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const themeSkin = useSettingsStore((s) => s.settings.themeSkin);
  useEffect(() => {
    applyThemeSkinToDocument(themeSkin);
  }, [themeSkin]);

  useEffect(() => {
    const unsub = subscribeExchangeRates(setFxSnapshot);
    getExchangeRateSnapshot().then(setFxSnapshot);
    return unsub;
  }, []);

  const ratesToCny = fxSnapshot.ratesToCny;
  const jpyToCny = ratesToCny.JPY;

  const pois = useLiveQuery(() => db.pois.toArray(), []) ?? [];
  const trips = useLiveQuery(() => db.trips.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const trip = trips.find((t) => t.id === activeTripId) ?? trips[0];
  const footprints =
    useLiveQuery(
      () => db.footprints.where('tripId').equals(activeTripId).toArray(),
      [activeTripId]
    ) ?? [];
  const expenses =
    useLiveQuery(
      () => db.expenses.where('tripId').equals(activeTripId).toArray(),
      [activeTripId]
    ) ?? [];
  const tickets =
    useLiveQuery(
      () => db.tickets.where('tripId').equals(activeTripId).toArray(),
      [activeTripId]
    ) ?? [];
  const packingItems =
    useLiveQuery(
      () => db.packingItems.where('tripId').equals(activeTripId).toArray(),
      [activeTripId]
    ) ?? [];
  const memoryAnchors = useLiveQuery(() => db.memoryAnchors.toArray(), []) ?? [];

  const selectedPoi = pois.find((p) => p.id === selectedPoiId) ?? null;

  const handleTabChange = (tab: AppTab) => {
    if (tab === 'map') {
      setActiveTab('map', false);
      setSelectedPoiId(null);
      setActiveRouteOverlay(null);
      return;
    }
    setActiveTab(tab, true);
    setActiveRouteOverlay(null);
  };

  const renderPanelContent = () => {
    if (activeTab === 'map') {
      return (
        <div className="space-y-3">
          {/* 地图内置功能切换条：攻略 / 路线导航 / 回忆锚点 */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#1E3A4C]/8 rounded-2xl pr-8">
            <button
              type="button"
              onClick={() => {
                setSelectedPoiId(null);
                setMapPanelMode('browse', true);
              }}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                mapPanelMode === 'browse' || mapPanelMode === 'poi'
                  ? 'bg-white text-[#1E3A4C] shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" /> 攻略
            </button>
            <button
              type="button"
              onClick={() => setMapPanelMode('route', true)}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                mapPanelMode === 'route' ? 'bg-white text-[#1E3A4C] shadow-sm' : 'text-slate-600'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" /> 路线导航
            </button>
            <button
              type="button"
              onClick={() => setMapPanelMode('memories', true)}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                mapPanelMode === 'memories' ? 'bg-white text-[#B83B32] shadow-sm' : 'text-slate-600'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> 回忆 ({memoryAnchors.length})
            </button>
          </div>

          <ContextSourceBanner
            compact
            source={selectedPoi ? 'manual_select' : 'map_viewport'}
            label={
              selectedPoi
                ? `${selectedPoi.city} · ${selectedPoi.name.zh}`
                : `地图视野 (${mapCamera.center.lat.toFixed(2)}, ${mapCamera.center.lng.toFixed(2)})`
            }
            sublabel={trip ? `活跃行程：${trip.title}` : undefined}
          />

          {mapPanelMode === 'route' && (
            <RouteComparePanel pois={pois} trip={trip} jpyToCny={jpyToCny} />
          )}

          {mapPanelMode === 'memories' && <MemoryAnchorsPanel anchors={memoryAnchors} />}

          {(mapPanelMode === 'poi' || mapPanelMode === 'browse') &&
            (selectedPoi ? (
              <PoiDetailSheet poi={selectedPoi} allPois={pois} jpyToCny={jpyToCny} />
            ) : (
              <div className="space-y-3 pb-6">
                <div>
                  <h2 className="font-serif-cn text-lg font-bold text-[#1E3A4C]">
                    行者核验攻略库 ({pois.length})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    涵盖上海、马来西亚、日本关西等真实核验地点 · 点击联动地图或规划路线
                  </p>
                </div>
                <div className="space-y-2.5">
                  {pois.map((poi) => (
                    <motion.button
                      whileTap={{ scale: 0.985 }}
                      key={poi.id}
                      onClick={() => {
                        setSelectedPoiId(poi.id);
                        flyTo(poi.coords, 15);
                      }}
                      className="w-full text-left p-3.5 rounded-2xl liquid-glass-card hover:border-[#1E3A4C]/30 flex gap-3 transition"
                    >
                      {poi.images[0] && (
                        <img
                          src={poi.images[0]}
                          alt={poi.name.zh}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                          className="w-16 h-16 rounded-xl object-cover shrink-0 bg-slate-200"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[15px] text-slate-900 truncate">
                            {poi.name.zh}
                          </span>
                          {poi.isBookmarked && (
                            <Star className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {poi.country ? `${poi.country} · ` : ''}
                          {poi.city} · {poi.openingHoursText}
                        </div>
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {poi.tags.slice(0, 3).map((t) => (
                            <span
                              key={t}
                              className="px-2 py-0.5 rounded-md bg-[#F9F7F2] text-xs text-slate-600 border border-[#1E3A4C]/10"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    </motion.button>
                  ))}
                </div>
              </div>
            ))}
        </div>
      );
    }

    if (activeTab === 'trips') {
      return (
        <div className="space-y-3">
          {trip && (
            <ContextSourceBanner
              compact
              source="active_trip"
              label={trip.title}
              sublabel={`${trip.startDate} · ${trip.days.length} 天`}
            />
          )}

          <TripArchiveHeader
            trips={trips}
            activeTrip={trip}
            footprintCount={footprints.length}
            packingItems={packingItems}
          />

          {tripsSubTab === 'planner' && (
            <ManualWorkbench
              activeTrip={trip}
              pois={pois}
              onOpenAIPlanner={() => setAiModalOpen(true)}
            />
          )}
          {tripsSubTab === 'footprint' && (
            <FootprintHub
              trip={trip}
              pois={pois}
              footprints={footprints}
              expenses={expenses}
              ratesToCny={ratesToCny}
              fxSnapshot={fxSnapshot}
            />
          )}
          {tripsSubTab === 'packing' && (
            <TripPackingPanel trip={trip} packingItems={packingItems} />
          )}
        </div>
      );
    }

    return (
      <ToolkitHub
        trip={trip}
        trips={trips}
        tickets={tickets}
        onOpenSettings={() => setSettingsOpen(true)}
      />
    );
  };

  return (
    <>
      {isOffline && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-[900] px-3.5 py-1.5 rounded-full bg-amber-600 text-white text-xs font-bold shadow-lg flex items-center gap-1.5">
          <WifiOff className="w-3.5 h-3.5" /> 离线模式 · 本地行程、生存卡、票夹与汇率缓存可用
        </div>
      )}

      {isSplitScreen ? (
        <div className="h-dvh w-screen flex wf-bg-canvas overflow-hidden">
          {/* iPad/桌面 极简左侧三栏 Liquid Glass 侧栏 + 朱砂印章「行」 */}
          <aside className="w-[76px] wf-nav-shell flex flex-col items-center py-5 gap-2 border-r shrink-0 z-[700]">
            <div className="flex flex-col items-center gap-1 mb-3" title="行者图志 · Wayfarer Atlas">
              <CinnabarSealIcon className="w-10 h-10 drop-shadow-sm" />
              <span className="font-serif-cn text-[11px] font-bold tracking-widest opacity-90">
                行者
              </span>
            </div>

            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active =
                activeTab === key &&
                (key === 'map'
                  ? !isRightPanelOpen || mapPanelMode !== 'browse' || Boolean(selectedPoi)
                  : isRightPanelOpen);
              return (
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  key={key}
                  onClick={() => handleTabChange(key)}
                  className={`relative w-14 min-h-[52px] px-2 py-2 rounded-2xl flex flex-col items-center justify-center gap-1 transition ${
                    active ? 'text-white' : 'wf-nav-item hover:bg-black/10'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-2xl wf-nav-item-active-desktop shadow-md -z-10"
                    />
                  )}
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">{label}</span>
                </motion.button>
              );
            })}

            <div className="mt-auto flex flex-col gap-2 items-center">
              <ThemeSkinSwitcher compact />
              <button
                onClick={() => setSettingsOpen(true)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl hover:bg-black/10 wf-nav-item flex items-center justify-center transition"
                title="皮肤主题、API 获取指南与同步"
              >
                <Settings className="w-[18px] h-[18px]" />
              </button>
              <button
                onClick={toggleRightPanel}
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl hover:bg-black/10 wf-nav-item flex items-center justify-center transition"
                title="展开/收起右侧面板"
              >
                {isRightPanelOpen ? (
                  <PanelRightClose className="w-[18px] h-[18px]" />
                ) : (
                  <PanelRightOpen className="w-[18px] h-[18px]" />
                )}
              </button>
            </div>
          </aside>

          {/* 中间全屏沉浸式大地图 + 底部悬浮迷你汇率条 */}
          <main className="flex-1 min-w-0 relative h-full">
            {!activeNavigation && <TopSearchBar onOpenSettings={() => setSettingsOpen(true)} />}
            <WorldMap
              pois={pois}
              trip={trip}
              footprints={footprints}
              memoryAnchors={memoryAnchors}
            />
            {!activeNavigation && (
              <div className="absolute bottom-4 left-4 right-4 z-[520] pointer-events-none">
                <MiniCurrencyBar />
              </div>
            )}
          </main>

          {/* 右侧按需平滑展开的 Liquid Glass 分屏面板（1024px 视口自适应不挤压） */}
          <section
            className={`h-full wf-bg-canvas backdrop-blur-2xl border-l border-[var(--wf-glass-border)] overflow-y-auto shrink-0 z-[650] transition-all duration-300 ${
              isRightPanelOpen
                ? 'w-[380px] lg:w-[420px] xl:w-[448px] p-4 lg:p-5 opacity-100'
                : 'w-0 p-0 opacity-0 border-l-0 overflow-hidden'
            }`}
          >
            {isRightPanelOpen && (
              <div className="relative min-w-0 wf-mountain-header"><div className="wf-lattice-divider mb-3 rounded-full" />
                <button
                  onClick={() => setRightPanelOpen(false)}
                  className="absolute right-0 top-0 p-2 rounded-full hover:bg-[#1E3A4C]/10 text-slate-500 hover:text-slate-900 z-10"
                  title="收起看纯净地图"
                >
                  <X className="w-4 h-4" />
                </button>
                {renderPanelContent()}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="h-dvh w-screen relative overflow-hidden wf-bg-canvas">
          {!activeNavigation && <TopSearchBar onOpenSettings={() => setSettingsOpen(true)} />}
          <WorldMap
            pois={pois}
            trip={trip}
            footprints={footprints}
            memoryAnchors={memoryAnchors}
          />

          {!isDrawerOpen && !activeNavigation && (
            <div className="fixed left-3 right-3 bottom-[80px] z-[550] pointer-events-none">
              <MiniCurrencyBar />
            </div>
          )}

          <BottomSheet>{renderPanelContent()}</BottomSheet>

          {/* iPhone 极简三栏 Liquid Glass 底部导航栏（Framer Motion 液态滑动胶囊） */}
          <nav className="fixed bottom-0 left-0 right-0 z-[700] wf-nav-shell border-t safe-pb pt-1.5 px-4">
            <div className="grid grid-cols-3 gap-2">
              {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
                const isSelected =
                  activeTab === key && (key === 'map' ? !isDrawerOpen : isDrawerOpen);
                return (
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    key={key}
                    onClick={() => handleTabChange(key)}
                    className={`relative min-h-[46px] flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl transition ${
                      isSelected ? 'font-bold' : 'opacity-70'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="mobile-nav-pill"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        className="absolute inset-0 rounded-2xl wf-nav-item-active-mobile -z-10"
                      />
                    )}
                    <Icon className="w-5 h-5" />
                    <span className="text-xs">{label}</span>
                  </motion.button>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      {aiModalOpen && (
        <AIPlannerModal
          existingPois={pois}
          activeTrip={trip}
          jpyToCny={jpyToCny}
          onClose={() => setAiModalOpen(false)}
        />
      )}

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      <NavigationOverlay />
      <ExternalPlatformDrawer />
    </>
  );
};
