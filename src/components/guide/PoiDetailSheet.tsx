import React, { useEffect, useState } from 'react';
import {
  Star,
  Clock,
  MapPin,
  AlertTriangle,
  Navigation,
  ExternalLink,
  ShoppingBag,
  Ticket,
  ArrowLeft,
  Utensils,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import type { POI } from '../../types';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';
import { formatMoney } from '../../services/freeApi';
import {
  buildAttractionTicketLinks,
  buildIntercityLinks,
  buildNavigationLinks,
} from '../../services/deepLinks';
import { FoodCrossRating } from './FoodCrossRating';
import { CredibilityBadge } from '../common/CredibilityBadge';
import { getDefaultFutureDate } from '../../services/plannerEngine';
import { HotelSmartPicker } from './HotelSmartPicker';
import { buildPoiFromNearbyFood, fetchNearbyFoodRecommendations, type NearbyFoodSuggestion } from '../../services/nearbyFoodService';
import { fetchWikiLandmarkSummary, type WikiEnrichmentResult } from '../../services/freeEnrichmentService';

interface PoiDetailSheetProps {
  poi: POI;
  allPois: POI[];
  jpyToCny: number;
}

const BOOKING_DIFF_LABEL = {
  walk_in: { text: '现场随买随进', cls: 'bg-emerald-100 text-emerald-700' },
  recommended: { text: '建议提前 3-7 天预约', cls: 'bg-amber-100 text-amber-800' },
  must_book_weeks_ahead: { text: '热门必抢 · 提前数周约', cls: 'bg-rose-100 text-rose-700' },
};

export const PoiDetailSheet: React.FC<PoiDetailSheetProps> = ({ poi, allPois, jpyToCny }) => {
  const { setSelectedPoiId, openRouteBetween, routeOriginPoiId, openExternalPreview, activeTripId, selectedDayIndex } = useAppStore();
  const [nearbyFoods, setNearbyFoods] = useState<NearbyFoodSuggestion[]>([]);
  const [addedFoodId, setAddedFoodId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [fpImported, setFpImported] = useState<string | null>(null);
  const [wikiInfo, setWikiInfo] = useState<WikiEnrichmentResult | null>(null);

  useEffect(() => {
    setImgFailed(false);
    setWikiInfo(null);
    let cancelled = false;
    fetchNearbyFoodRecommendations(poi.coords, poi.city, allPois).then((list) => {
      if (!cancelled) setNearbyFoods(list.filter((f) => f.existingPoiId !== poi.id).slice(0, 4));
    });
    fetchWikiLandmarkSummary(poi.name.zh, poi.name.en).then((w) => {
      if (!cancelled && w) setWikiInfo(w);
    });
    return () => { cancelled = true; };
  }, [poi.id]);

  const handleQuickAddFoodToTrip = async (food: NearbyFoodSuggestion) => {
    const trip = await db.trips.get(activeTripId);
    if (!trip || trip.days.length === 0) return;
    let targetPoiId = food.existingPoiId;
    if (!targetPoiId) {
      const created = buildPoiFromNearbyFood(food, poi.city);
      await db.pois.put(created);
      targetPoiId = created.id;
    }
    const safeDay = Math.min(selectedDayIndex, trip.days.length - 1);
    const updatedDays = trip.days.map((d, idx) =>
      idx === safeDay
        ? {
            ...d,
            items: [
              ...d.items,
              {
                id: `item-nearfood-${Date.now()}`,
                dayIndex: safeDay,
                order: d.items.length,
                startTime: '12:30',
                endTime: '14:00',
                durationMin: 90,
                poiId: targetPoiId!,
                note: `来自「${poi.name.zh}」附近美食推荐`,
              },
            ],
          }
        : d
    );
    await db.trips.update(trip.id, { days: updatedDays, updatedAt: Date.now() });
    setAddedFoodId(food.id);
    setTimeout(() => setAddedFoodId(null), 2500);
  };

  const handleImportPoiToFootprint = async (style: 'straight' | 'curved') => {
    await db.footprints.put({
      id: `fp-poi-${Date.now()}`,
      tripId: activeTripId,
      dayIndex: selectedDayIndex,
      title: poi.name.zh,
      coords: poi.coords,
      timestamp: Date.now(),
      category: poi.category === 'food' ? 'food' : poi.category === 'hotel' ? 'hotel' : poi.category === 'shop' ? 'shopping' : 'ticket',
      actualTransportMode: style === 'curved' ? 'special' : 'walk',
      quickTags: [style === 'curved' ? '特色交通弧线导入' : '地图单点导入'],
      comment: `${poi.city} · ${poi.address}`,
      mediaIds: [],
      connectionStyle: style,
    });
    setFpImported(style);
    setTimeout(() => setFpImported(null), 2200);
  };

  const toggleBookmark = async () => {
    await db.pois.update(poi.id, { isBookmarked: !poi.isBookmarked });
  };

  const todayDow = new Date().getDay();
  const isClosedToday = poi.closedDays.includes(todayDow as 0 | 1 | 2 | 3 | 4 | 5 | 6);
  const allHotels = allPois.filter((p) => p.category === 'hotel');
  const fallbackOrigin =
    allPois.find((p) => p.id === routeOriginPoiId && p.id !== poi.id) ??
    allPois.find((p) => p.id !== poi.id);
  const navLinks = fallbackOrigin
    ? buildNavigationLinks(fallbackOrigin.coords, poi.coords, fallbackOrigin.name.zh, poi.name.zh)
    : [];

  // 全场景购票判定：景区/博物馆/观景台/演出/城际枢纽/特色缆车游船
  const needsTicketSection =
    Boolean(poi.attractionInfo) ||
    poi.category === 'attraction' ||
    poi.category === 'transit_hub' ||
    poi.tags.some((t) => /观景|博物馆|演出|缆车|游船|新干线|特快|乐园/.test(t));

  const ticketLinks =
    poi.category === 'transit_hub'
      ? buildIntercityLinks(poi.city, 'Kyoto', getDefaultFutureDate(14)).slice(0, 4)
      : buildAttractionTicketLinks(poi.name, poi.attractionInfo?.officialUrl);

  return (
    <div className="space-y-4 pb-4">
      {/* 顶部栏 */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <button
            onClick={() => setSelectedPoiId(null)}
            className="text-xs font-semibold text-indigo-600 flex items-center gap-1 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> 返回列表
          </button>
          <h2 className="text-lg font-bold text-slate-900 leading-snug">{poi.name.zh}</h2>
          <p className="text-xs text-slate-500">
            {poi.name.en} {poi.name.local ? `· ${poi.name.local}` : ''}
          </p>
        </div>
        <button
          onClick={toggleBookmark}
          className={`p-2.5 rounded-2xl border shrink-0 transition ${
            poi.isBookmarked
              ? 'bg-amber-50 border-amber-300 text-amber-500'
              : 'bg-white border-slate-200 text-slate-400'
          }`}
          aria-label="收藏地点"
        >
          <Star className="w-4 h-4 fill-current" />
        </button>
      </div>

      {/* 高清主图（带加载失败优雅占位） */}
      {poi.images[0] && (
        <div className="relative rounded-2xl overflow-hidden h-44 bg-gradient-to-br from-slate-800 to-indigo-900">
          {!imgFailed ? (
            <img
              src={poi.images[0] || wikiInfo?.thumbnailUrl}
              alt={poi.name.zh}
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-white/85 px-4 text-center">
              <MapPin className="w-7 h-7 mb-1.5 text-indigo-300" />
              <div className="text-sm font-bold">{poi.name.zh}</div>
              <div className="text-[11px] text-white/60 mt-0.5">{poi.city} · {poi.name.en}（离线或图源受限时显示占位）</div>
            </div>
          )}
          <div className="absolute bottom-2 left-2 flex flex-wrap gap-1">
            {poi.tags.map((t) => (
              <span
                key={t}
                className="px-2 py-0.5 rounded-lg bg-slate-900/75 text-white text-[11px] backdrop-blur"
              >
                {t}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 核心快捷操作：直接联动全交通与逐向导航 */}
      <div className="grid grid-cols-2 gap-2">
        {fallbackOrigin && (
          <button
            onClick={() => openRouteBetween(fallbackOrigin.id, poi.id)}
            className="py-2.5 px-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
          >
            <Navigation className="w-4 h-4" />
            查 8 种方式 / 导航
          </button>
        )}
        {navLinks[0] && (
          <button
            onClick={() =>
              openExternalPreview({
                title: navLinks[0].label,
                url: navLinks[0].url,
                platformId: navLinks[0].id,
                badge: navLinks[0].badge,
                poiId: poi.id,
                contextHint: `${poi.city} · ${poi.name.zh}`,
              })
            }
            className="py-2.5 px-3 rounded-2xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
          >
            外部实景导航
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* 模式 B：地图单点一键导入足迹（支持直连或弧线，适配渡轮/缆车/飞机等特色交通） */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleImportPoiToFootprint('straight')}
          className={`py-2 px-3 rounded-xl text-[11px] font-bold border transition ${
            fpImported === 'straight'
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-emerald-50/80 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
          }`}
        >
          {fpImported === 'straight' ? '✓ 已导入足迹（直连）' : '一键导入足迹（直连）'}
        </button>
        <button
          type="button"
          onClick={() => handleImportPoiToFootprint('curved')}
          className={`py-2 px-3 rounded-xl text-[11px] font-bold border transition ${
            fpImported === 'curved'
              ? 'bg-teal-600 text-white border-teal-600'
              : 'bg-teal-50/80 border-teal-200 text-teal-800 hover:bg-teal-100'
          }`}
        >
          {fpImported === 'curved' ? '✓ 已导入足迹（弧线）' : '弧线导入（渡轮/缆车/航班）'}
        </button>
      </div>

      {/* 营业时间 + 闭馆日防坑提醒 */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs text-slate-700">
        <div className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span>{poi.openingHoursText}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span>{poi.address}</span>
        </div>
        {(isClosedToday || poi.closedNote) && (
          <div
            className={`mt-1 p-2 rounded-xl flex items-start gap-1.5 font-medium ${
              isClosedToday ? 'bg-rose-100 text-rose-800' : 'bg-amber-100/80 text-amber-900'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {isClosedToday ? '⚠️ 闭馆预警：今天可能撞上休馆日！' : '闭馆防坑：'}
              {poi.closedNote}
            </span>
          </div>
        )}
      </div>

      {/* 全场景购票方式与直达网址区块 */}
      {needsTicketSection && (
        <div className="p-3.5 rounded-2xl bg-blue-50/50 border border-blue-200/70 space-y-2.5">
          {poi.attractionInfo?.ticketNote && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-blue-900 bg-white/80 px-2.5 py-1.5 rounded-xl border border-blue-100">
              <CredibilityBadge
                level={poi.dataProvenance?.credibility ?? 'estimated'}
                source={poi.dataProvenance?.sourceLabel ?? '官方参考'}
                updatedAt={poi.attractionInfo.verifiedAt ?? poi.dataProvenance?.updatedAt}
              />
              <span>{poi.attractionInfo.ticketNote}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
              <Ticket className="w-4 h-4 text-blue-600" />
              购票方式与直达网址
            </span>
            {poi.attractionInfo && (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  BOOKING_DIFF_LABEL[poi.attractionInfo.bookingDifficulty].cls
                }`}
              >
                {BOOKING_DIFF_LABEL[poi.attractionInfo.bookingDifficulty].text}
              </span>
            )}
          </div>
          {poi.attractionInfo ? (
            <div className="text-xs text-slate-700 flex items-center justify-between">
              <span>
                参考票价：
                <strong>
                  {poi.attractionInfo.ticketPrice.amount === 0
                    ? '免费开放'
                    : `${formatMoney(poi.attractionInfo.ticketPrice.amount, poi.attractionInfo.ticketPrice.currency)} (≈¥${Math.round(poi.attractionInfo.ticketPrice.amount * jpyToCny)})`}
                </strong>
              </span>
              <span>建议游玩 {poi.attractionInfo.suggestedDurationMin} 分钟</span>
            </div>
          ) : (
            <div className="text-xs text-slate-600">
              区分官网原价直购与第三方比价平台，点击在站内安全抽屉打开：
            </div>
          )}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {ticketLinks.map((l) => (
              <button
                key={l.id}
                onClick={() =>
                  openExternalPreview({
                    title: l.label,
                    url: l.url,
                    platformId: l.id,
                    badge: l.badge,
                    poiId: poi.id,
                    contextHint: `${poi.city} · ${poi.name.zh} (${poi.name.en})`,
                  })
                }
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1 transition ${
                  l.id === 'official' || l.id === 'jr_west'
                    ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700'
                    : 'bg-white border-blue-200 text-blue-800 hover:bg-blue-50'
                }`}
              >
                {l.label}
                {l.badge && (
                  <span className="text-[10px] opacity-80">· {l.badge}</span>
                )}
                <ExternalLink className="w-3 h-3" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 小店/购物专属模块 */}
      {poi.shopInfo && (
        <div className="p-3.5 rounded-2xl bg-pink-50/50 border border-pink-200/70 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-pink-900 flex items-center gap-1.5">
              <ShoppingBag className="w-4 h-4 text-pink-600" />
              必买清单与退税门槛
            </span>
            {poi.shopInfo.taxFreeThreshold && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-pink-100 text-pink-700">
                满 {formatMoney(poi.shopInfo.taxFreeThreshold.amount, poi.shopInfo.taxFreeThreshold.currency)} 退税
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {poi.shopInfo.mustBuyList.map((item) => (
              <span key={item} className="px-2.5 py-1 rounded-xl bg-white border border-pink-200 text-xs text-slate-700">
                ✓ {item}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 美食交叉评分、菜谱与小红书卡片 */}
      {poi.foodInfo && <FoodCrossRating poi={poi} jpyToCny={jpyToCny} />}

      {/* 酒店设施、实查比价与智能选店引擎 */}
      {poi.hotelInfo && <HotelSmartPicker poi={poi} allHotels={allHotels} jpyToCny={jpyToCny} />}

      {/* 附近口碑美食推荐（地图 POI 卡片直接联动行程） */}
      {nearbyFoods.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-orange-50/60 border border-orange-200/80 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-orange-900 flex items-center gap-1.5">
              <Utensils className="w-4 h-4 text-orange-600" />
              附近美食推荐（菜单 / 人均 / 一键加行程）
            </span>
          </div>
          <div className="space-y-2">
            {nearbyFoods.map((f) => (
              <div
                key={f.id}
                className="p-2.5 rounded-xl bg-white border border-orange-100 flex items-start justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-bold text-slate-900 truncate">{f.nameZh}</div>
                  <div className="text-[11px] text-slate-500">
                    距 {f.distanceMeters}m · {f.cuisineTag} · 人均约 ¥{Math.round(f.avgCostJpy * jpyToCny)}
                  </div>
                  <div className="text-[11px] text-orange-700 truncate">
                    招牌：{f.signatureDishes.join(' / ')} · {f.ratingText}
                  </div>
                </div>
                <button
                  onClick={() => handleQuickAddFoodToTrip(f)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold shrink-0 flex items-center gap-0.5 transition ${
                    addedFoodId === f.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-orange-600 hover:bg-orange-700 text-white'
                  }`}
                >
                  {addedFoodId === f.id ? (
                    <>
                      <CheckCircle2 className="w-3 h-3" /> 已加入
                    </>
                  ) : (
                    <>
                      <Plus className="w-3 h-3" /> 加行程
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 必看亮点与避雷提示 */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold text-slate-500 uppercase">必看亮点</h3>
        <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
          {poi.highlights.map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ul>
      </div>

      {poi.pitfallWarnings.length > 0 && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200/80 text-xs text-amber-900 space-y-1">
          <div className="font-bold">避雷提示</div>
          {poi.pitfallWarnings.map((w, i) => (
            <p key={i}>• {w}</p>
          ))}
        </div>
      )}
    </div>
  );
};
