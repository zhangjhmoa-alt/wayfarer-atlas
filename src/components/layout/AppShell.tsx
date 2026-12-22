import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Map as MapIcon,
  CalendarDays,
  Briefcase,
  PanelRightClose,
  PanelRightOpen,
  Settings,
  Star,
  WifiOff,
  X,
  Navigation,
  Sparkles,
  BookOpen,
  Footprints,
} from 'lucide-react';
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
import { FootprintHub } from '../footprint/FootprintHub';
import { ToolkitHub } from '../toolkit/ToolkitHub';
import { SettingsModal } from '../settings/SettingsModal';
import { NavigationOverlay } from '../routing/NavigationOverlay';
import { ExternalPlatformDrawer } from '../common/ExternalPlatformDrawer';
import {
  getCachedExchangeRateSnapshot,
  getExchangeRateSnapshot,
  inferCurrencyByCountryOrCity,
  subscribeExchangeRates,
  type ExchangeRateSnapshot,
} from '../../services/exchangeRateService';
import type { AppTab } from '../../types';

// V3 极简三栏顶层架构：地图 / 行程 / 工具箱
const NAV_ITEMS: { key: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'map', label: '地图', icon: MapIcon },
  { key: 'trips', label: '行程', icon: CalendarDays },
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
    setTripsSubTab,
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
  } = useAppStore();

  const [fxSnapshot, setFxSnapshot] = useState<ExchangeRateSnapshot>(() =>
    getCachedExchangeRateSnapshot()
  );
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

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
  const survivalCards = useLiveQuery(() => db.survivalCards.toArray(), []) ?? [];
  const memoryAnchors = useLiveQuery(() => db.memoryAnchors.toArray(), []) ?? [];

  const selectedPoi = pois.find((p) => p.id === selectedPoiId) ?? null;
  const suggestedLocalCurrency = selectedPoi
    ? inferCurrencyByCountryOrCity(`${selectedPoi.country} ${selectedPoi.city}`)
    : trip?.localCurrency ?? inferCurrencyByCountryOrCity(trip?.title ?? '');

  const handleTabChange = (tab: AppTab) => {
    if (tab === 'map') {
      // 点击“地图”标签：若面板已开则收起回归纯净地图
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
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-2xl pr-8">
            <button
              type="button"
              onClick={() => {
                setSelectedPoiId(null);
                setMapPanelMode('browse', true);
              }}
              className={`py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                mapPanelMode === 'browse' || mapPanelMode === 'poi'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" /> 攻略
            </button>
            <button
              type="button"
              onClick={() => setMapPanelMode('route', true)}
              className={`py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                mapPanelMode === 'route' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" /> 路线导航
            </button>
            <button
              type="button"
              onClick={() => setMapPanelMode('memories', true)}
              className={`py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                mapPanelMode === 'memories' ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-500'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> 回忆 ({memoryAnchors.length})
            </button>
          </div>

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
                  <h2 className="text-base font-bold text-slate-900">精选攻略库 ({pois.length})</h2>
                  <p className="text-[11px] text-slate-500">点击任意地点联动地图、规划路线或一键导入足迹</p>
                </div>
                <div className="space-y-2.5">
                  {pois.map((poi) => (
                    <button
                      key={poi.id}
                      onClick={() => {
                        setSelectedPoiId(poi.id);
                        flyTo(poi.coords, 15);
                      }}
                      className="w-full text-left p-3 rounded-2xl bg-slate-50/80 hover:bg-blue-50/60 border border-slate-200/70 flex gap-3 transition"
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
                          <span className="font-semibold text-sm text-slate-900 truncate">
                            {poi.name.zh}
                          </span>
                          {poi.isBookmarked && (
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {poi.city} · {poi.openingHoursText}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {poi.tags.slice(0, 3).map((t) => (
                            <span
                              key={t}
                              className="px-2 py-0.5 rounded-md bg-white text-[11px] text-slate-600 border border-slate-200/80"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    </button>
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
          {/* 行程档案内部子标签（阶段 3 将进一步整合行李清单三合一） */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-2xl pr-8">
            <button
              type="button"
              onClick={() => setTripsSubTab('planner')}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                tripsSubTab === 'planner' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> 行程规划
            </button>
            <button
              type="button"
              onClick={() => setTripsSubTab('footprint')}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                tripsSubTab === 'footprint' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Footprints className="w-3.5 h-3.5" /> 真实足迹 ({footprints.length})
            </button>
          </div>

          {tripsSubTab === 'planner' ? (
            <ManualWorkbench
              trips={trips}
              activeTrip={trip}
              pois={pois}
              onOpenAIPlanner={() => setAiModalOpen(true)}
            />
          ) : (
            <FootprintHub
              trip={trip}
              footprints={footprints}
              expenses={expenses}
              ratesToCny={ratesToCny}
              fxSnapshot={fxSnapshot}
            />
          )}
        </div>
      );
    }

    return (
      <ToolkitHub
        trip={trip}
        trips={trips}
        tickets={tickets}
        packingItems={packingItems}
        survivalCards={survivalCards}
      />
    );
  };

  return (
    <>
      {isOffline && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-[900] px-3 py-1 rounded-full bg-amber-500 text-white text-[11px] font-bold shadow-lg flex items-center gap-1">
          <WifiOff className="w-3.5 h-3.5" /> 离线模式 · 本地攻略、回忆锚点与汇率缓存可用
        </div>
      )}

      {isSplitScreen ? (
        <div className="h-dvh w-screen flex bg-slate-100 overflow-hidden">
          {/* iPad 极简左侧三栏毛玻璃侧栏 */}
          <aside className="w-[74px] bg-white/90 backdrop-blur-xl text-slate-500 flex flex-col items-center py-5 gap-2 border-r border-slate-200/80 shrink-0 z-[700]">
            <div className="w-10 h-10 rounded-2xl bg-zinc-900 text-white font-black text-sm flex items-center justify-center shadow-sm mb-3">
              WA
            </div>
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active =
                activeTab === key &&
                (key === 'map' ? !isRightPanelOpen || mapPanelMode !== 'browse' || Boolean(selectedPoi) : isRightPanelOpen);
              return (
                <button
                  key={key}
                  onClick={() => handleTabChange(key)}
                  className={`w-13 min-h-[48px] px-2 py-2.5 rounded-2xl flex flex-col items-center justify-center gap-1 transition ${
                    active
                      ? 'bg-zinc-900 text-white shadow-sm'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  <span className="text-[10px] font-semibold">{label}</span>
                </button>
              );
            })}

            <div className="mt-auto flex flex-col gap-2">
              <button
                onClick={() => setSettingsOpen(true)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl hover:bg-slate-100 text-slate-600 flex items-center justify-center transition"
                title="BYOK 设置与同步"
              >
                <Settings className="w-[18px] h-[18px]" />
              </button>
              <button
                onClick={toggleRightPanel}
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl hover:bg-slate-100 text-slate-600 flex items-center justify-center transition"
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
          <main className="flex-1 relative h-full">
            {!activeNavigation && <TopSearchBar onOpenSettings={() => setSettingsOpen(true)} />}
            <WorldMap
              pois={pois}
              trip={trip}
              footprints={footprints}
              memoryAnchors={memoryAnchors}
            />
            {!activeNavigation && (
              <div className="absolute bottom-4 left-4 right-4 z-[520] pointer-events-none">
                <MiniCurrencyBar suggestedLocalCurrency={suggestedLocalCurrency} />
              </div>
            )}
          </main>

          {/* 右侧按需平滑展开的毛玻璃分屏面板 */}
          <section
            className={`h-full bg-white/95 backdrop-blur-2xl border-l border-slate-200/80 overflow-y-auto shrink-0 z-[650] spring-transition ${
              isRightPanelOpen
                ? 'w-[430px] p-5 opacity-100'
                : 'w-0 p-0 opacity-0 border-l-0 overflow-hidden'
            }`}
          >
            {isRightPanelOpen && (
              <div className="relative">
                <button
                  onClick={() => setRightPanelOpen(false)}
                  className="absolute right-0 top-0 p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 z-10"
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
        <div className="h-dvh w-screen relative overflow-hidden bg-slate-100">
          {!activeNavigation && <TopSearchBar onOpenSettings={() => setSettingsOpen(true)} />}
          <WorldMap
            pois={pois}
            trip={trip}
            footprints={footprints}
            memoryAnchors={memoryAnchors}
          />

          {!isDrawerOpen && !activeNavigation && (
            <div className="fixed left-3 right-3 bottom-[76px] z-[550] pointer-events-none">
              <MiniCurrencyBar suggestedLocalCurrency={suggestedLocalCurrency} />
            </div>
          )}

          <BottomSheet>{renderPanelContent()}</BottomSheet>

          {/* iPhone 极简三栏毛玻璃底部导航栏（点击区 >= 44px） */}
          <nav className="fixed bottom-0 left-0 right-0 z-[700] bg-white/90 backdrop-blur-xl border-t border-slate-200/80 safe-pb pt-1.5 px-4">
            <div className="grid grid-cols-3 gap-2">
              {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
                const isSelected =
                  activeTab === key && (key === 'map' ? !isDrawerOpen : isDrawerOpen);
                return (
                  <button
                    key={key}
                    onClick={() => handleTabChange(key)}
                    className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition ${
                      isSelected ? 'text-blue-600 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-[11px]">{label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      {aiModalOpen && (
        <AIPlannerModal existingPois={pois} onClose={() => setAiModalOpen(false)} />
      )}

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      <NavigationOverlay />
      <ExternalPlatformDrawer />
    </>
  );
};
