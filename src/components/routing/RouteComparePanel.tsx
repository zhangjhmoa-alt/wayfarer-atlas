import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Clock,
  Luggage,
  AlertTriangle,
  ExternalLink,
  Car,
  TrainFront,
  Loader2,
  Footprints,
  Repeat,
  Navigation,
  LocateFixed,
  ChevronDown,
  ChevronUp,
  Play,
  Ticket,
} from 'lucide-react';
import type { POI, TransitOption, TransportMode, Trip } from '../../types';
import { MY_LOCATION_POI_ID, useAppStore } from '../../stores/useAppStore';
import { db } from '../../db/schema';
import { computeAllTransitOptions, evaluateIntercityEligibility } from '../../services/routeValidator';
import { CredibilityBadge } from '../common/CredibilityBadge';
import { getDefaultFutureDate } from '../../services/plannerEngine';
import {
  buildIntercityLinks,
  buildNavigationLinks,
  buildRideHailingLinks,
} from '../../services/deepLinks';
import { formatMoney } from '../../services/freeApi';

const MODE_META: Record<TransportMode, { emoji: string; name: string; color: string }> = {
  subway: { emoji: '🚇', name: '地铁', color: '#4f46e5' },
  train_hsr: { emoji: '🚄', name: '火车/高铁', color: '#0284c7' },
  bus: { emoji: '🚌', name: '公交车', color: '#059669' },
  light_rail: { emoji: '🚋', name: '轻轨/电车', color: '#0d9488' },
  special: { emoji: '⛴️', name: '特色交通', color: '#9333ea' },
  taxi_drive: { emoji: '🚕', name: '打车/自驾', color: '#ea580c' },
  bike: { emoji: '🚲', name: '骑行', color: '#16a34a' },
  walk: { emoji: '🚶', name: '步行', color: '#475569' },
};

interface RouteComparePanelProps {
  pois: POI[];
  trip?: Trip;
  jpyToCny: number;
}

export const RouteComparePanel: React.FC<RouteComparePanelProps> = ({ pois, trip, jpyToCny }) => {
  const {
    routeOriginPoiId,
    routeDestPoiId,
    setRouteOriginPoiId,
    setRouteDestPoiId,
    departureTime,
    setDepartureTime,
    withLargeLuggage,
    setWithLargeLuggage,
    setActiveRouteOverlay,
    userLocation,
    setUserLocation,
    setTrackingGps,
    startNavigation,
    openExternalPreview,
    activeTripId,
    selectedDayIndex,
  } = useAppStore();

  const [options, setOptions] = useState<TransitOption[]>([]);
  const [selectedId, setSelectedId] = useState<string>('opt-subway');
  const [expandedStopsId, setExpandedStopsId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [subTab, setSubTab] = useState<'all8' | 'taxi' | 'intercity'>('all8');
  const [importedOptId, setImportedOptId] = useState<string | null>(null);

  const myLocationPoi: POI | null = userLocation
    ? {
        id: MY_LOCATION_POI_ID,
        city: '当前位置',
        country: '',
        category: 'transit_hub',
        name: { zh: '我的当前位置', en: 'My Current Location' },
        coords: userLocation,
        address: `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}`,
        images: [],
        tags: [],
        isBookmarked: false,
        openingHoursText: '24h',
        closedDays: [],
        ratings: [],
        highlights: [],
        pitfallWarnings: [],
      }
    : null;

  const origin =
    routeOriginPoiId === MY_LOCATION_POI_ID && myLocationPoi
      ? myLocationPoi
      : pois.find((p) => p.id === routeOriginPoiId) ?? pois[0];
  const dest = pois.find((p) => p.id === routeDestPoiId) ?? pois[1];

  const handleUseMyLocationAsOrigin = () => {
    setTrackingGps(true);
    if (userLocation) {
      setRouteOriginPoiId(MY_LOCATION_POI_ID);
      return;
    }
    if (!navigator.geolocation) {
      setUserLocation({ lat: 34.6698, lng: 135.5011 });
      setRouteOriginPoiId(MY_LOCATION_POI_ID);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setRouteOriginPoiId(MY_LOCATION_POI_ID);
      },
      () => {
        setUserLocation({ lat: 34.6698, lng: 135.5011 });
        setRouteOriginPoiId(MY_LOCATION_POI_ID);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  useEffect(() => {
    if (!origin || !dest || origin.id === dest.id) return;
    let cancelled = false;
    setLoading(true);
    computeAllTransitOptions(origin, dest, departureTime, withLargeLuggage, 'JPY')
      .then((res) => {
        if (cancelled) return;
        setOptions(res);
        const current = res.find((r) => r.id === selectedId) ?? res[0];
        if (current?.polyline) {
          setActiveRouteOverlay({
            polyline: current.polyline,
            label: `${MODE_META[current.mode].emoji} ${origin.name.zh} → ${dest.name.zh}`,
            color: MODE_META[current.mode].color,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [origin?.id, origin?.coords.lat, origin?.coords.lng, dest?.id, departureTime, withLargeLuggage]);

  const handleSelectOption = (opt: TransitOption) => {
    setSelectedId(opt.id);
    if (opt.polyline && origin && dest) {
      setActiveRouteOverlay({
        polyline: opt.polyline,
        label: `${MODE_META[opt.mode].emoji} ${opt.modeLabel} (${opt.durationMin}分)`,
        color: MODE_META[opt.mode].color,
      });
    }
  };

  if (!origin || !dest) return null;

  const swapPoints = () => {
    if (routeOriginPoiId === MY_LOCATION_POI_ID) return;
    const o = routeOriginPoiId;
    setRouteOriginPoiId(routeDestPoiId);
    setRouteDestPoiId(o);
  };

  const intercityCheck = evaluateIntercityEligibility(origin, dest);
  const effectiveSubTab = !intercityCheck.eligible && subTab === 'intercity' ? 'all8' : subTab;
  const navLinks = buildNavigationLinks(origin.coords, dest.coords, origin.name.zh, dest.name.zh);
  const rideLinks = buildRideHailingLinks(origin.coords, dest.coords, dest.name);
  const fallbackDate = trip?.startDate ?? getDefaultFutureDate(14);
  const intercityLinks = buildIntercityLinks(origin.city || 'Osaka', dest.city || 'Kyoto', fallbackDate);
  const taxiOption = options.find((o) => o.mode === 'taxi_drive');
  const matchingIntercityOptions = (trip?.intercityOptions ?? []).filter((ic) => {
    const oc = (origin.city || '').toLowerCase();
    const dc = (dest.city || '').toLowerCase();
    return (
      (ic.fromCity.toLowerCase().includes(oc) || oc.includes(ic.fromCity.toLowerCase())) &&
      (ic.toCity.toLowerCase().includes(dc) || dc.includes(ic.toCity.toLowerCase()))
    );
  });

  const handleImportRouteToFootprint = async (opt: TransitOption) => {
    const fpId = `fp-route-${Date.now()}`;
    await db.footprints.put({
      id: fpId,
      tripId: trip?.id ?? activeTripId,
      dayIndex: selectedDayIndex,
      title: `${origin.name.zh} → ${dest.name.zh}（${MODE_META[opt.mode].name}）`,
      coords: dest.coords,
      timestamp: Date.now(),
      category: 'transit',
      actualTransportMode: opt.mode,
      actualSpend: opt.estimatedCost.amount > 0 ? opt.estimatedCost : undefined,
      quickTags: ['地图路线一键导入', opt.credibility === 'live' ? '贴路轨迹' : '估算轨迹'],
      comment: `${opt.modeLabel} · 约 ${opt.distanceKm} km / ${opt.durationMin} 分钟`,
      mediaIds: [],
      connectionStyle: 'road',
      routePolyline: opt.polyline,
    });
    if (opt.estimatedCost.amount > 0) {
      await db.expenses.put({
        id: `exp-route-${Date.now()}`,
        tripId: trip?.id ?? activeTripId,
        footprintId: fpId,
        date: new Date().toISOString().slice(0, 10),
        title: `交通：${origin.name.zh} → ${dest.name.zh}`,
        category: 'transit',
        amount: opt.estimatedCost,
        cnyEquivalent: Math.round(opt.estimatedCost.amount * jpyToCny),
        splitCount: trip?.travelers ?? 1,
        lockedRateToCny: jpyToCny,
        rateSource: '统一汇率源',
        rateLockedAt: new Date().toISOString().slice(0, 10),
      });
    }
    setImportedOptId(opt.id);
    setTimeout(() => setImportedOptId(null), 2500);
  };

  return (
    <div className="space-y-4 pb-6">
      <div>
        <h2 className="text-base font-bold text-slate-900">全交通 8 方式 · 双语站牌与逐向导航</h2>
        <p className="text-xs text-slate-500">OSRM 真实道路逐向指引 · 支持一键进入专注导航模式</p>
      </div>

      {/* 起终点选择器 + 我的位置一键设为起点 */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="flex-1 space-y-1.5 min-w-0">
            <div className="flex items-center gap-1.5">
              <select
                value={origin.id}
                onChange={(e) => setRouteOriginPoiId(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-800"
              >
                {myLocationPoi && (
                  <option value={MY_LOCATION_POI_ID}>📍 起点：我的当前位置（GPS 实时）</option>
                )}
                {pois.map((p) => (
                  <option key={p.id} value={p.id}>
                    起点：{p.city} · {p.name.zh}
                  </option>
                ))}
              </select>
              <button
                onClick={handleUseMyLocationAsOrigin}
                className="px-2.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-[11px] font-bold flex items-center gap-1 shrink-0 transition"
                title="一键将我的当前位置设为起点"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                我的位置
              </button>
            </div>
            <select
              value={dest.id}
              onChange={(e) => setRouteDestPoiId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-800"
            >
              {pois.map((p) => (
                <option key={p.id} value={p.id}>
                  终点：{p.city} · {p.name.zh}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={swapPoints}
            className="p-2.5 rounded-xl bg-white border border-slate-200 text-indigo-600 hover:bg-indigo-50 shrink-0"
            title="互换起终点"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <label className="flex items-center gap-1.5 text-xs text-slate-700 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
            <Clock className="w-3.5 h-3.5 text-indigo-600" />
            <span>出发</span>
            <input
              type="time"
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="font-mono font-semibold text-slate-900 bg-transparent focus:outline-none"
            />
          </label>

          <button
            onClick={() => setWithLargeLuggage(!withLargeLuggage)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition ${
              withLargeLuggage
                ? 'bg-amber-100 border-amber-400 text-amber-900'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
          >
            <Luggage className="w-3.5 h-3.5" />
            {withLargeLuggage ? '已开启：大件行李' : '携带大件行李'}
          </button>
        </div>
      </div>

      {/* 同城 / 跨城边界提示 */}
      <div className="px-3 py-1.5 rounded-xl bg-slate-100/80 text-[11px] text-slate-600 flex items-center justify-between gap-2">
        <span className="truncate">{intercityCheck.reason}</span>
        <span className="font-mono font-bold text-slate-800 shrink-0">{intercityCheck.straightKm} km</span>
      </div>

      {/* 子标签切换（同城或 < 35km 严禁展示无关城际比价） */}
      <div className={`grid gap-1.5 p-1 bg-slate-100 rounded-2xl ${intercityCheck.eligible ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <button
          onClick={() => setSubTab('all8')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            effectiveSubTab === 'all8' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          8 方式对比
        </button>
        <button
          onClick={() => setSubTab('taxi')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            effectiveSubTab === 'taxi' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600'
          }`}
        >
          打车/外部导航
        </button>
        {intercityCheck.eligible && (
          <button
            onClick={() => setSubTab('intercity')}
            className={`py-2 rounded-xl text-xs font-bold transition ${
              effectiveSubTab === 'intercity' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            城际购票比价
          </button>
        )}
      </div>

      {/* 1. 全部 8 种方式同屏对比 */}
      {effectiveSubTab === 'all8' && (
        <div className="space-y-2.5">
          {loading && (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-indigo-600">
              <Loader2 className="w-4 h-4 animate-spin" />
              正在通过 OSRM 真实路网计算精确路径与逐向指引...
            </div>
          )}

          {!loading &&
            options.map((opt) => {
              const meta = MODE_META[opt.mode];
              const isSelected = selectedId === opt.id;
              const cny = Math.round(opt.estimatedCost.amount * jpyToCny);
              const stopsExpanded = expandedStopsId === opt.id;

              return (
                <div
                  key={opt.id}
                  onClick={() => handleSelectOption(opt)}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition space-y-2.5 ${
                    isSelected
                      ? 'bg-indigo-50/60 border-indigo-500 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="text-lg mt-0.5">{meta.emoji}</span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-900 leading-snug">{opt.modeLabel}</span>
                          <CredibilityBadge level={opt.credibility} source={opt.sourceLabel} updatedAt={opt.updatedAt} compact />
                        </div>
                        {opt.lineDetail?.trainNumber && (
                          <div className="text-[11px] font-semibold text-indigo-700 mt-0.5">
                            {opt.lineDetail.trainNumber} · {opt.lineDetail.directionZh} ({opt.lineDetail.directionEn})
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                          <span>{opt.distanceKm} km</span>
                          <span className="flex items-center gap-0.5">
                            <Footprints className="w-3 h-3" /> 步 {opt.walkDistanceMeters}m
                          </span>
                          <span className="flex items-center gap-0.5">
                            <Repeat className="w-3 h-3" /> 换乘 {opt.transfers} 次
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-slate-900">{opt.durationMin} 分钟</div>
                      <div className="text-xs font-semibold text-indigo-700">
                        {opt.estimatedCost.amount === 0
                          ? '免费'
                          : `${formatMoney(opt.estimatedCost.amount, opt.estimatedCost.currency)} (≈¥${cny})`}
                      </div>
                    </div>
                  </div>

                  {/* 发车间隔 & 首末班时刻表 */}
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-xl">
                    <span>首末班：{opt.firstDeparture} - {opt.lastDeparture}</span>
                    {opt.nextDepartureText && (
                      <span className="text-emerald-700 font-medium">
                        {opt.frequencyMin ? `每 ${opt.frequencyMin} 分 · ` : ''}
                        {opt.nextDepartureText}
                      </span>
                    )}
                  </div>

                  {/* 智能时间合理性校验预警 */}
                  {opt.warnings.length > 0 && (
                    <div className="space-y-1">
                      {opt.warnings.map((w, idx) => (
                        <div
                          key={idx}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium flex items-start gap-1.5 ${
                            w.severity === 'danger'
                              ? 'bg-rose-100 text-rose-800'
                              : w.severity === 'warning'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-sky-50 text-sky-800'
                          }`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{w.message}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {isSelected && (
                    <div className="pt-2 border-t border-indigo-200/70 space-y-2.5">
                      {opt.fallbackReason && (
                        <div className="p-2 rounded-xl bg-amber-50/90 border border-amber-200/80 text-[11px] text-amber-900 space-y-1">
                          <div>{opt.fallbackReason}</div>
                          {opt.officialQueryUrl && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openExternalPreview({
                                  title: '官方实时公交/路线查询',
                                  url: opt.officialQueryUrl!,
                                  platformId: 'google_maps',
                                  badge: '实时核验',
                                  poiId: dest.id,
                                  contextHint: `${origin.name.zh} → ${dest.name.zh}`,
                                });
                              }}
                              className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:underline"
                            >
                              前往 Google Maps 查实时班次与站台 <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                      {/* 开始专注导航按钮 */}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            startNavigation(opt, origin.name.zh, dest.name.zh, dest.coords);
                          }}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          开始导航
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleImportRouteToFootprint(opt);
                          }}
                          className={`px-3 py-2.5 rounded-xl text-xs font-bold border flex items-center gap-1 shrink-0 transition ${
                            importedOptId === opt.id
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                          }`}
                          title="按当前贴合道路轨迹一键导入真实足迹"
                        >
                          <Footprints className="w-3.5 h-3.5" />
                          {importedOptId === opt.id ? '已入足迹' : '导入足迹'}
                        </button>
                        {intercityCheck.eligible && (opt.mode === 'train_hsr' || opt.mode === 'special') && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSubTab('intercity');
                            }}
                            className="px-3 py-2.5 rounded-xl bg-white border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center gap-1"
                          >
                            <Ticket className="w-3.5 h-3.5" /> 购票
                          </button>
                        )}
                      </div>

                      {/* 公共交通：可展开完整中英文双语途经站点列表 */}
                      {opt.lineDetail && (
                        <div className="p-2.5 rounded-xl bg-white border border-indigo-100 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-[11px] font-bold text-slate-800">
                              {opt.lineDetail.boardStop.nameZh} ({opt.lineDetail.boardStop.nameEn}) →{' '}
                              {opt.lineDetail.alightStop.nameZh} ({opt.lineDetail.alightStop.nameEn})
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedStopsId(stopsExpanded ? null : opt.id);
                              }}
                              className="text-[11px] font-bold text-blue-600 flex items-center gap-0.5 shrink-0"
                            >
                              共 {opt.lineDetail.totalStops} 站
                              {stopsExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>

                          {stopsExpanded && (
                            <div className="pl-2.5 border-l-2 border-indigo-400 space-y-1.5 text-[11px]">
                              <div>
                                <span className="font-bold text-emerald-700">上车站：</span>
                                <span className="font-semibold text-slate-900">
                                  {opt.lineDetail.boardStop.nameZh}
                                </span>{' '}
                                <span className="text-slate-500">{opt.lineDetail.boardStop.nameEn}</span>
                                {opt.lineDetail.boardStop.exitHint && (
                                  <div className="text-[10px] text-slate-500">
                                    乘车提示：{opt.lineDetail.boardStop.exitHint}
                                  </div>
                                )}
                              </div>
                              {opt.lineDetail.intermediateStops.map((st, sIdx) => (
                                <div key={sIdx} className="text-slate-600">
                                  • {st.nameZh}{' '}
                                  <span className="text-slate-400">{st.nameEn}</span>
                                </div>
                              ))}
                              <div>
                                <span className="font-bold text-rose-600">下车站：</span>
                                <span className="font-semibold text-slate-900">
                                  {opt.lineDetail.alightStop.nameZh}
                                </span>{' '}
                                <span className="text-slate-500">{opt.lineDetail.alightStop.nameEn}</span>
                                {opt.lineDetail.alightStop.exitHint && (
                                  <div className="text-[10px] text-indigo-700 font-medium">
                                    出口提示：{opt.lineDetail.alightStop.exitHint}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* 逐向街道指引列表 */}
                      {opt.turnSteps && opt.turnSteps.length > 0 && (
                        <div className="space-y-1 text-xs text-slate-700">
                          <div className="text-[11px] font-bold text-slate-500">
                            逐向路线指引（{opt.turnSteps.length} 步）
                          </div>
                          {opt.turnSteps.slice(0, 8).map((ts, idx) => (
                            <div key={idx} className="flex items-start justify-between gap-2 text-[11px] py-0.5">
                              <span>
                                {idx + 1}. {ts.instruction}
                              </span>
                              {ts.distanceMeters > 0 && (
                                <span className="text-slate-400 shrink-0 font-mono">
                                  {ts.distanceMeters >= 1000
                                    ? `${(ts.distanceMeters / 1000).toFixed(1)}km`
                                    : `${ts.distanceMeters}m`}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      )}

      {/* 2. 打车聚合面板 + 外部导航接力（统一走站内外部平台抽屉） */}
      {effectiveSubTab === 'taxi' && (
        <div className="space-y-3">
          {taxiOption && (
            <div className="p-3.5 rounded-2xl bg-orange-50 border border-orange-200 space-y-1">
              <div className="text-xs font-bold text-orange-900 flex items-center gap-1.5">
                <Car className="w-4 h-4" />
                预估打车区间：{formatMoney(Math.round(taxiOption.estimatedCost.amount * 0.9), 'JPY')} -{' '}
                {formatMoney(Math.round(taxiOption.estimatedCost.amount * 1.15), 'JPY')}
              </div>
              <div className="text-xs text-orange-800">
                折合人民币约 ¥{Math.round(taxiOption.estimatedCost.amount * 0.9 * jpyToCny)} - ¥
                {Math.round(taxiOption.estimatedCost.amount * 1.15 * jpyToCny)} · 预计车程 {taxiOption.durationMin} 分钟
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-500 uppercase">一键唤起打车 App（已带入坐标）</h3>
            <div className="grid grid-cols-2 gap-2">
              {rideLinks.map((l) => (
                <button
                  key={l.id}
                  onClick={() =>
                    openExternalPreview({
                      title: l.label,
                      url: l.url,
                      platformId: l.id,
                      badge: l.badge,
                      poiId: dest.id,
                      contextHint: `${origin.name.zh} → ${dest.name.zh}`,
                    })
                  }
                  className="p-3 rounded-2xl bg-white border border-slate-200 hover:border-orange-400 flex items-center justify-between text-left transition"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">{l.label}</div>
                    <div className="text-[10px] text-slate-500">{l.badge}</div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1">
              <Navigation className="w-3.5 h-3.5" /> 外部实景导航接力
            </h3>
            <div className="space-y-1.5">
              {navLinks.map((l) => (
                <button
                  key={l.id}
                  onClick={() =>
                    openExternalPreview({
                      title: l.label,
                      url: l.url,
                      platformId: l.id,
                      badge: l.badge,
                      poiId: dest.id,
                      contextHint: `${origin.name.zh} → ${dest.name.zh}`,
                    })
                  }
                  className="w-full p-3 rounded-2xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-between"
                >
                  <span>
                    {l.label} <span className="text-slate-400 font-normal ml-1">({l.badge})</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. 城际火车/大巴/机票比价中心 */}
      {effectiveSubTab === 'intercity' && intercityCheck.eligible && (
        <div className="space-y-3">
          {matchingIntercityOptions.map((ic) => (
            <div key={ic.id} className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <TrainFront className="w-4 h-4 text-sky-600" />
                  {ic.carrier}
                </span>
                {ic.badge && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      ic.badge === 'best_value'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-indigo-100 text-indigo-700'
                    }`}
                  >
                    {ic.badge === 'best_value' ? '性价比最高' : '最快'}
                  </span>
                )}
              </div>
              <div className="text-xs text-slate-700">
                {ic.fromCity} → {ic.toCity} · 约 {ic.durationMin} 分钟 ·{' '}
                <strong>
                  {formatMoney(ic.priceRange.min.amount, ic.priceRange.min.currency)}
                </strong>{' '}
                (≈¥{Math.round(ic.priceRange.min.amount * jpyToCny)})
              </div>
            </div>
          ))}

          <div>
            <h3 className="text-xs font-bold text-slate-500 uppercase mb-2">全平台购票与比价直达（站内智能抽屉）</h3>
            <div className="grid grid-cols-2 gap-2">
              {intercityLinks.map((l) => (
                <button
                  key={l.id}
                  onClick={() =>
                    openExternalPreview({
                      title: l.label,
                      url: l.url,
                      platformId: l.id,
                      badge: l.badge,
                      poiId: dest.id,
                      contextHint: `${origin.city} → ${dest.city} (${fallbackDate})`,
                    })
                  }
                  className="p-2.5 rounded-2xl bg-white border border-slate-200 hover:border-sky-400 flex items-center justify-between text-left transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{l.label}</div>
                    <div className="text-[10px] text-slate-500">{l.badge}</div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
