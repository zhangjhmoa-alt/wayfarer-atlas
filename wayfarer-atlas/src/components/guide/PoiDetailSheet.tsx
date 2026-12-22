import React from 'react';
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
} from 'lucide-react';
import type { POI } from '../../types';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';
import { formatMoney } from '../../services/freeApi';
import { buildAttractionTicketLinks, buildNavigationLinks } from '../../services/deepLinks';
import { FoodCrossRating } from './FoodCrossRating';
import { HotelSmartPicker } from './HotelSmartPicker';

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
  const { setSelectedPoiId, openRouteBetween, routeOriginPoiId } = useAppStore();

  const toggleBookmark = async () => {
    await db.pois.update(poi.id, { isBookmarked: !poi.isBookmarked });
  };

  const todayDow = new Date().getDay();
  const isClosedToday = poi.closedDays.includes(todayDow as 0 | 1 | 2 | 3 | 4 | 5 | 6);
  const allHotels = allPois.filter((p) => p.category === 'hotel');
  const fallbackOrigin = allPois.find((p) => p.id === routeOriginPoiId && p.id !== poi.id) ?? allPois.find((p) => p.id !== poi.id);
  const navLinks = fallbackOrigin
    ? buildNavigationLinks(fallbackOrigin.coords, poi.coords, fallbackOrigin.name.zh, poi.name.zh)
    : [];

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

      {/* 高清主图 */}
      {poi.images[0] && (
        <div className="relative rounded-2xl overflow-hidden h-44 bg-slate-200">
          <img src={poi.images[0]} alt={poi.name.zh} className="w-full h-full object-cover" />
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

      {/* 核心快捷操作：直接联动模块 1 全交通引擎 */}
      <div className="grid grid-cols-2 gap-2">
        {fallbackOrigin && (
          <button
            onClick={() => openRouteBetween(fallbackOrigin.id, poi.id)}
            className="py-2.5 px-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
          >
            <Navigation className="w-4 h-4" />
            查 8 种方式怎么去
          </button>
        )}
        {navLinks[0] && (
          <a
            href={navLinks[0].url}
            target="_blank"
            rel="noreferrer"
            className="py-2.5 px-3 rounded-2xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
          >
            Google Maps 实景导航
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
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

      {/* 景点专属模块 */}
      {poi.attractionInfo && (
        <div className="p-3.5 rounded-2xl bg-blue-50/50 border border-blue-200/70 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
              <Ticket className="w-4 h-4 text-blue-600" />
              门票与预约攻略
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                BOOKING_DIFF_LABEL[poi.attractionInfo.bookingDifficulty].cls
              }`}
            >
              {BOOKING_DIFF_LABEL[poi.attractionInfo.bookingDifficulty].text}
            </span>
          </div>
          <div className="text-xs text-slate-700 flex items-center justify-between">
            <span>
              参考门票：
              <strong>
                {poi.attractionInfo.ticketPrice.amount === 0
                  ? '免费开放'
                  : `${formatMoney(poi.attractionInfo.ticketPrice.amount, poi.attractionInfo.ticketPrice.currency)} (≈¥${Math.round(poi.attractionInfo.ticketPrice.amount * jpyToCny)})`}
              </strong>
            </span>
            <span>建议游玩 {poi.attractionInfo.suggestedDurationMin} 分钟</span>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {buildAttractionTicketLinks(poi.name, poi.attractionInfo.officialUrl).map((l) => (
              <a
                key={l.id}
                href={l.url}
                target="_blank"
                rel="noreferrer"
                className="px-2.5 py-1.5 rounded-xl bg-white border border-blue-200 text-xs font-medium text-blue-800 flex items-center gap-1 hover:bg-blue-50"
              >
                {l.label}
                <ExternalLink className="w-3 h-3" />
              </a>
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
