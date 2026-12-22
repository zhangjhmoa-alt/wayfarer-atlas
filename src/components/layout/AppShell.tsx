import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Map as MapIcon,
  CalendarDays,
  TrainFront,
  Footprints,
  Briefcase,
  PanelRightClose,
  PanelRightOpen,
  Settings,
  Star,
  WifiOff,
  X,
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

const NAV_ITEMS: { key: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'explore', label: '地图', icon: MapIcon },
  { key: 'routing', label: '导航', icon: TrainFront },
  { key: 'planner', label: '行程', icon: CalendarDays },
  { key: 'footprint', label: '足迹', icon: Footprints },
  { key: 'toolkit', label: '工具箱', icon: Briefcase },
];

export const AppShell: React.FC = () => {
  const { isSplitScreen } = useDeviceLayout();
  const isOffline = useOfflineStatus();
  const {
    activeTab,
    setActiveTab,
    activeTripId,
    selectedPoiId,
    setSelectedPoiId,
    flyTo,
    isDrawerOpen,
    setDrawerOpen,
    isRightPanelOpen,
    setRightPanelOpen,
    toggleRightPanel,
    setActiveRouteOverlay,
    activeNavigation,
  } = useAppStore();

  const [fxSnapshot, setFxSnapshot] = useState<ExchangeRateSnapshot>(() => getCachedExchangeRateSnapshot());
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
    useLiveQuery(() => db.footprints.where('tripId').equals(activeTripId).toArray(), [activeTripId]) ?? [];
  const expenses =
    useLiveQuery(() => db.expenses.where('tripId').equals(activeTripId).toArray(), [activeTripId]) ?? [];
  const tickets =
    useLiveQuery(() => db.tickets.where('tripId').equals(activeTripId).toArray(), [activeTripId]) ?? [];
  const packingItems =
    useLiveQuery(() => db.packingItems.where('tripId').equals(activeTripId).toArray(), [activeTripId]) ?? [];
  const survivalCards = useLiveQuery(() => db.survivalCards.toArray(), []) ?? [];

  const selectedPoi = pois.find((p) => p.id === selectedPoiId) ?? null;
  const suggestedLocalCurrency = selectedPoi
    ? inferCurrencyByCountryOrCity(`${selectedPoi.country} ${selectedPoi.city}`)
    : trip?.localCurrency ?? inferCurrencyByCountryOrCity(trip?.title ?? '');

  const handleTabChange = (tab: AppTab) => {
    if (tab === 'explore') {
      // 点击“地图”标签：收起遮挡抽屉，回归纯粹全屏地图
      setActiveTab('explore', false);
      setSelectedPoiId(null);
      setActiveRouteOverlay(null);
      return;
    }
    setActiveTab(tab, true);
    if (tab !== 'routing') {
      setActiveRouteOverlay(null);
    }
  };

  const renderPanelContent = () => {
    if (activeTab === 'explore') {
      if (selectedPoi) {
        return <PoiDetailSheet poi={selectedPoi} allPois={pois} jpyToCny={jpyToCny} />;
      }
      return (
        <div className="space-y-3 pb-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">精选攻略库 ({pois.length})</h2>
              <p className="text-[11px] text-slate-500">已收纳为二级入口 · 点击任意卡片联动地图</p>
            </div>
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
                  <img src={poi.images[0]} alt={poi.name.zh} className="w-16 h-16 rounded-xl object-cover shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900 truncate">{poi.name.zh}</span>
                    {poi.isBookmarked && <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />}
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">{poi.city} · {poi.openingHoursText}</div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {poi.tags.slice(0, 3).map((t) => (
                      <span key={t} className="px-2 py-0.5 rounded-md bg-white text-[11px] text-slate-600 border border-slate-200/80">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (activeTab === 'routing') {
      return <RouteComparePanel pois={pois} trip={trip} jpyToCny={jpyToCny} />;
    }

    if (activeTab === 'planner') {
      return (
        <ManualWorkbench
          trips={trips}
          activeTrip={trip}
          pois={pois}
          onOpenAIPlanner={() => setAiModalOpen(true)}
        />
      );
    }

    if (activeTab === 'footprint') {
      return (
        <FootprintHub
          trip={trip}
          footprints={footprints}
          expenses={expenses}
          ratesToCny={ratesToCny}
          fxSnapshot={fxSnapshot}
        />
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
          <WifiOff className="w-3.5 h-3.5" /> 离线模式 · 本地攻略与汇率缓存可用
        </div>
      )}

      {isSplitScreen ? (
        <div className="h-dvh w-screen flex bg-slate-100 overflow-hidden">
          {/* iPad 极简左侧毛玻璃导航栏 */}
          <aside className="w-[74px] bg-white/90 backdrop-blur-xl text-slate-500 flex flex-col items-center py-5 gap-2 border-r border-slate-200/80 shrink-0 z-[700]">
            <div className="w-10 h-10 rounded-2xl bg-zinc-900 text-white font-black text-sm flex items-center justify-center shadow-sm mb-3">
              WA
            </div>
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key && (key === 'explore' ? !isRightPanelOpen || Boolean(selectedPoi) : isRightPanelOpen);
              return (
                <button
                  key={key}
                  onClick={() => handleTabChange(key)}
                  className={`w-13 px-2 py-2.5 rounded-2xl flex flex-col items-center gap-1 transition ${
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
                className="w-11 h-11 rounded-2xl hover:bg-slate-100 text-slate-600 flex items-center justify-center transition"
                title="BYOK 设置与同步"
              >
                <Settings className="w-[18px] h-[18px]" />
              </button>
              <button
                onClick={toggleRightPanel}
                className="w-11 h-11 rounded-2xl hover:bg-slate-100 text-slate-600 flex items-center justify-center transition"
                title="展开/收起右侧面板"
              >
                {isRightPanelOpen ? <PanelRightClose className="w-[18px] h-[18px]" /> : <PanelRightOpen className="w-[18px] h-[18px]" />}
              </button>
            </div>
          </aside>

          {/* 中间全屏沉浸式大地图 + 底部悬浮迷你汇率条 */}
          <main className="flex-1 relative h-full">
            {!activeNavigation && <TopSearchBar onOpenSettings={() => setSettingsOpen(true)} />}
            <WorldMap pois={pois} trip={trip} footprints={footprints} />
            {!activeNavigation && (
              <div className="absolute bottom-4 left-4 right-4 z-[520] pointer-events-none">
                <MiniCurrencyBar suggestedLocalCurrency={suggestedLocalCurrency} />
              </div>
            )}
          </main>

          {/* 右侧按需平滑展开的毛玻璃分屏面板 */}
          <section
            className={`h-full bg-white/95 backdrop-blur-2xl border-l border-slate-200/80 overflow-y-auto shrink-0 z-[650] spring-transition ${
              isRightPanelOpen ? 'w-[430px] p-5 opacity-100' : 'w-0 p-0 opacity-0 border-l-0 overflow-hidden'
            }`}
          >
            {isRightPanelOpen && (
              <div className="relative">
                <button
                  onClick={() => setRightPanelOpen(false)}
                  className="absolute right-0 top-0 p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700"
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
          <WorldMap pois={pois} trip={trip} footprints={footprints} />

          {/* iPhone 主页地图底部悬浮迷你汇率条（抽屉收起时显示，极简不遮挡） */}
          {!isDrawerOpen && !activeNavigation && (
            <div className="fixed left-3 right-3 bottom-[76px] z-[550] pointer-events-none">
              <MiniCurrencyBar suggestedLocalCurrency={suggestedLocalCurrency} />
            </div>
          )}

          <BottomSheet>{renderPanelContent()}</BottomSheet>

          {/* iPhone 极简毛玻璃底部导航栏 */}
          <nav className="fixed bottom-0 left-0 right-0 z-[700] bg-white/88 backdrop-blur-xl border-t border-slate-200/80 safe-pb pt-1.5 px-2">
            <div className="grid grid-cols-5 gap-1">
              {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
                const isSelected = activeTab === key && (key === 'explore' ? !isDrawerOpen : isDrawerOpen);
                return (
                  <button
                    key={key}
                    onClick={() => handleTabChange(key)}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition ${
                      isSelected ? 'text-blue-600 font-semibold' : 'text-slate-500'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-[10px]">{label}</span>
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
