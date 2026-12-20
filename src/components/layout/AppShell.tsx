import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Compass,
  CalendarDays,
  TrainFront,
  Footprints,
  Briefcase,
  PanelRightClose,
  PanelRightOpen,
  Settings,
  Star,
  WifiOff,
} from 'lucide-react';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';
import { useDeviceLayout } from '../../hooks/useDeviceLayout';
import { useOfflineStatus } from '../../hooks/useOfflineStatus';
import { WorldMap } from '../map/WorldMap';
import { TopSearchBar } from './TopSearchBar';
import { BottomSheet } from './BottomSheet';
import { PoiDetailSheet } from '../guide/PoiDetailSheet';
import { RouteComparePanel } from '../routing/RouteComparePanel';
import { ManualWorkbench } from '../planner/ManualWorkbench';
import { AIPlannerModal } from '../planner/AIPlannerModal';
import { FootprintHub } from '../footprint/FootprintHub';
import { ToolkitHub } from '../toolkit/ToolkitHub';
import { SettingsModal } from '../settings/SettingsModal';
import { getExchangeRatesToCNY } from '../../services/freeApi';
import type { AppTab, CurrencyCode } from '../../types';

const NAV_ITEMS: { key: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'explore', label: '攻略百科', icon: Compass },
  { key: 'routing', label: '全交通', icon: TrainFront },
  { key: 'planner', label: '行程台', icon: CalendarDays },
  { key: 'footprint', label: '真实足迹', icon: Footprints },
  { key: 'toolkit', label: '工具箱', icon: Briefcase },
];

const DEFAULT_RATES: Record<CurrencyCode, number> = {
  CNY: 1,
  JPY: 0.048,
  USD: 7.24,
  EUR: 7.85,
  GBP: 9.18,
  KRW: 0.0052,
  THB: 0.21,
  HKD: 0.93,
  SGD: 5.42,
};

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
    isRightPanelOpen,
    toggleRightPanel,
    setActiveRouteOverlay,
  } = useAppStore();

  const [ratesToCny, setRatesToCny] = useState<Record<CurrencyCode, number>>(DEFAULT_RATES);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    getExchangeRatesToCNY().then(setRatesToCny);
  }, []);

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

  const handleTabChange = (tab: AppTab) => {
    setActiveTab(tab);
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
            <h2 className="text-base font-bold text-slate-900">全景攻略库 ({pois.length})</h2>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">100 JPY ≈ ¥{(jpyToCny * 100).toFixed(2)}</span>
              <button
                onClick={() => setSettingsOpen(true)}
                className="p-1.5 rounded-xl bg-slate-100 text-slate-600 hover:text-indigo-600"
                title="BYOK 设置与同步"
              >
                <Settings className="w-4 h-4" />
              </button>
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
                className="w-full text-left p-3 rounded-2xl bg-slate-50 hover:bg-indigo-50/70 border border-slate-200/70 flex gap-3 transition"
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
                      <span key={t} className="px-2 py-0.5 rounded-md bg-white text-[11px] text-slate-600 border border-slate-200">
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
        />
      );
    }

    return (
      <ToolkitHub
        trip={trip}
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
          <WifiOff className="w-3.5 h-3.5" /> 离线模式 · 本地攻略与电子票夹正常可用
        </div>
      )}

      {isSplitScreen ? (
        <div className="h-dvh w-screen flex bg-slate-950 overflow-hidden">
          <aside className="w-20 bg-slate-900 text-slate-300 flex flex-col items-center py-5 gap-3 border-r border-slate-800 shrink-0 z-[700]">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white font-black flex items-center justify-center shadow-lg mb-3">
              WA
            </div>
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => handleTabChange(key)}
                className={`w-14 py-2.5 rounded-2xl flex flex-col items-center gap-1 transition ${
                  activeTab === key
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium">{label}</span>
              </button>
            ))}

            <div className="mt-auto flex flex-col gap-2">
              <button
                onClick={() => setSettingsOpen(true)}
                className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center"
                title="BYOK 设置与同步"
              >
                <Settings className="w-5 h-5" />
              </button>
              <button
                onClick={toggleRightPanel}
                className="w-12 h-12 rounded-2xl bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center"
                title="折叠/展开详情面板"
              >
                {isRightPanelOpen ? <PanelRightClose className="w-5 h-5" /> : <PanelRightOpen className="w-5 h-5" />}
              </button>
            </div>
          </aside>

          <main className="flex-1 relative h-full">
            <TopSearchBar />
            <WorldMap pois={pois} trip={trip} footprints={footprints} />
          </main>

          {isRightPanelOpen && (
            <section className="w-[440px] h-full bg-white border-l border-slate-200 overflow-y-auto p-5 shrink-0 z-[650]">
              {renderPanelContent()}
            </section>
          )}
        </div>
      ) : (
        <div className="h-dvh w-screen relative overflow-hidden bg-slate-950">
          <TopSearchBar />
          <WorldMap pois={pois} trip={trip} footprints={footprints} />
          <BottomSheet>{renderPanelContent()}</BottomSheet>

          <nav className="fixed bottom-0 left-0 right-0 z-[700] bg-white/95 backdrop-blur-md border-t border-slate-200 safe-pb pt-2 px-2">
            <div className="grid grid-cols-5 gap-1">
              {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => handleTabChange(key)}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition ${
                    activeTab === key ? 'text-indigo-600 font-semibold' : 'text-slate-500'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[10px]">{label}</span>
                </button>
              ))}
            </div>
          </nav>
        </div>
      )}

      {aiModalOpen && (
        <AIPlannerModal existingPois={pois} onClose={() => setAiModalOpen(false)} />
      )}

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
    </>
  );
};
