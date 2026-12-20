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
} from 'lucide-react';
import type { POI, TransitOption, TransportMode, Trip } from '../../types';
import { useAppStore } from '../../stores/useAppStore';
import { computeAllTransitOptions } from '../../services/routeValidator';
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
  } = useAppStore();

  const [options, setOptions] = useState<TransitOption[]>([]);
  const [selectedId, setSelectedId] = useState<string>('opt-subway');
  const [loading, setLoading] = useState(false);
  const [subTab, setSubTab] = useState<'all8' | 'taxi' | 'intercity'>('all8');

  const origin = pois.find((p) => p.id === routeOriginPoiId) ?? pois[0];
  const dest = pois.find((p) => p.id === routeDestPoiId) ?? pois[1];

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
  }, [origin?.id, dest?.id, departureTime, withLargeLuggage]);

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
    const o = routeOriginPoiId;
    setRouteOriginPoiId(routeDestPoiId);
    setRouteDestPoiId(o);
  };

  const navLinks = buildNavigationLinks(origin.coords, dest.coords, origin.name.zh, dest.name.zh);
  const rideLinks = buildRideHailingLinks(origin.coords, dest.coords, dest.name);
  const intercityLinks = buildIntercityLinks('Osaka', 'Kyoto', trip?.startDate ?? '2026-04-11');
  const taxiOption = options.find((o) => o.mode === 'taxi_drive');

  return (
    <div className="space-y-4 pb-6">
      <div>
        <h2 className="text-base font-bold text-slate-900">全交通 8 方式对比与防坑校验</h2>
        <p className="text-xs text-slate-500">OSRM 真实路网算路 · 点击任意方案立即在地图高亮折线</p>
      </div>

      {/* 起终点选择器 + 出发时间 + 大件行李开关 */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="flex-1 space-y-1.5 min-w-0">
            <select
              value={origin.id}
              onChange={(e) => setRouteOriginPoiId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-800"
            >
              {pois.map((p) => (
                <option key={p.id} value={p.id}>
                  起点：{p.city} · {p.name.zh}
                </option>
              ))}
            </select>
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

      {/* 子标签切换 */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-2xl">
        <button
          onClick={() => setSubTab('all8')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            subTab === 'all8' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          8 方式对比
        </button>
        <button
          onClick={() => setSubTab('taxi')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            subTab === 'taxi' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600'
          }`}
        >
          一键打车/导航
        </button>
        <button
          onClick={() => setSubTab('intercity')}
          className={`py-2 rounded-xl text-xs font-bold transition ${
            subTab === 'intercity' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          城际购票比价
        </button>
      </div>

      {/* 1. 全部 8 种方式同屏对比 */}
      {subTab === 'all8' && (
        <div className="space-y-2.5">
          {loading && (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-indigo-600">
              <Loader2 className="w-4 h-4 animate-spin" />
              正在通过 OSRM 开源路网计算精确路径...
            </div>
          )}

          {!loading &&
            options.map((opt) => {
              const meta = MODE_META[opt.mode];
              const isSelected = selectedId === opt.id;
              const cny = Math.round(opt.estimatedCost.amount * jpyToCny);

              return (
                <div
                  key={opt.id}
                  onClick={() => handleSelectOption(opt)}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition space-y-2 ${
                    isSelected
                      ? 'bg-indigo-50/60 border-indigo-500 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-lg">{meta.emoji}</span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{opt.modeLabel}</div>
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
                    <div className="pt-1 border-t border-indigo-200/70 space-y-1 text-xs text-slate-700">
                      {opt.steps.map((s, idx) => (
                        <div key={idx}>
                          {idx + 1}. {s}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      )}

      {/* 2. 打车聚合面板 + 实景导航接力 */}
      {subTab === 'taxi' && (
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
                <a
                  key={l.id}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-3 rounded-2xl bg-white border border-slate-200 hover:border-orange-400 flex items-center justify-between transition"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">{l.label}</div>
                    <div className="text-[10px] text-slate-500">{l.badge}</div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </a>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1">
              <Navigation className="w-3.5 h-3.5" /> 手机实景导航接力
            </h3>
            <div className="space-y-1.5">
              {navLinks.map((l) => (
                <a
                  key={l.id}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full p-3 rounded-2xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-between"
                >
                  <span>
                    {l.label} <span className="text-slate-400 font-normal ml-1">({l.badge})</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. 城际火车/大巴/机票比价中心 */}
      {subTab === 'intercity' && (
        <div className="space-y-3">
          {trip?.intercityOptions.map((ic) => (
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
            <h3 className="text-xs font-bold text-slate-500 uppercase mb-2">全平台一键购票与比价直达</h3>
            <div className="grid grid-cols-2 gap-2">
              {intercityLinks.map((l) => (
                <a
                  key={l.id}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2.5 rounded-2xl bg-white border border-slate-200 hover:border-sky-400 flex items-center justify-between transition"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">{l.label}</div>
                    <div className="text-[10px] text-slate-500">{l.badge}</div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
