import React, { useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Sparkles,
  TrainFront,
  Building2,
  Plus,
} from 'lucide-react';
import type { HotelPriceQuote, POI } from '../../types';
import { db } from '../../db/schema';
import { formatMoney } from '../../services/freeApi';
import { buildHotelLinks } from '../../services/deepLinks';
import { useAppStore } from '../../stores/useAppStore';

interface HotelSmartPickerProps {
  poi: POI;
  allHotels: POI[];
  jpyToCny: number;
}

export function scoreHotelValue(hotel: POI): { score: number; minPriceJpy: number; bestPlatform: string } {
  const quotes = hotel.hotelInfo?.quotes ?? [];
  const sorted = [...quotes].sort((a, b) => a.pricePerNight.amount - b.pricePerNight.amount);
  const minPriceJpy = sorted[0]?.pricePerNight.amount ?? 25000;
  const bestPlatform = sorted[0]?.platform ?? 'booking';
  const googleRating = hotel.ratings.find((r) => r.score)?.score ?? 4.3;
  const commute = hotel.hotelInfo?.avgCommuteMinutes ?? 18;
  // 综合算法：评分 45% + 价格性价比 35% + 通勤便利 20%
  const ratingPart = (googleRating / 5) * 45;
  const pricePart = Math.max(5, Math.min(35, (28000 / Math.max(10000, minPriceJpy)) * 22));
  const commutePart = Math.max(5, Math.min(20, (25 - commute) * 1.2));
  return {
    score: Number((ratingPart + pricePart + commutePart).toFixed(1)),
    minPriceJpy,
    bestPlatform,
  };
}

export const HotelSmartPicker: React.FC<HotelSmartPickerProps> = ({ poi, allHotels, jpyToCny }) => {
  const hotel = poi.hotelInfo;
  const { setSelectedPoiId, flyTo, openExternalPreview } = useAppStore();
  const [platform, setPlatform] = useState<HotelPriceQuote['platform']>('agoda');
  const [priceInput, setPriceInput] = useState('');

  if (!hotel) return null;

  const links = buildHotelLinks(poi.name, poi.city);
  const sortedQuotes = [...hotel.quotes].sort((a, b) => a.pricePerNight.amount - b.pricePerNight.amount);
  const lowest = sortedQuotes[0];

  const rankedHotels = [...allHotels]
    .filter((h) => h.hotelInfo)
    .map((h) => ({ hotel: h, ...scoreHotelValue(h) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const handleAddQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(priceInput);
    if (!num || num <= 0) return;
    const filtered = hotel.quotes.filter((q) => q.platform !== platform);
    const updated: HotelPriceQuote[] = [
      ...filtered,
      {
        platform,
        pricePerNight: { amount: num, currency: 'JPY' },
        updatedAt: new Date().toISOString().slice(0, 10),
      },
    ];
    await db.pois.update(poi.id, {
      hotelInfo: { ...hotel, quotes: updated },
    });
    setPriceInput('');
  };

  return (
    <div className="space-y-4">
      {/* 设施清单 */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-violet-600" />
            酒店设施与通勤速览
          </span>
          {hotel.smartTag && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-100 text-violet-700">
              {hotel.smartTag}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-xs text-slate-700">
          <div className="flex items-center gap-1">
            <CheckCircle2 className={`w-3.5 h-3.5 ${hotel.amenities.elevator ? 'text-emerald-600' : 'text-slate-300'}`} />
            电梯：{hotel.amenities.elevator ? '有' : '无'}
          </div>
          <div className="flex items-center gap-1">
            <CheckCircle2 className={`w-3.5 h-3.5 ${hotel.amenities.laundry ? 'text-emerald-600' : 'text-slate-300'}`} />
            自助洗衣：{hotel.amenities.laundry ? '有' : '无'}
          </div>
          <div className="flex items-center gap-1">
            <CheckCircle2 className={`w-3.5 h-3.5 ${hotel.amenities.luggageStorage ? 'text-emerald-600' : 'text-slate-300'}`} />
            免费寄存行李：{hotel.amenities.luggageStorage ? '支持' : '无'}
          </div>
          <div className="flex items-center gap-1">
            <TrainFront className="w-3.5 h-3.5 text-indigo-600" />
            距 {hotel.amenities.nearestSubwayName} {hotel.amenities.nearestSubwayMeters}m
          </div>
        </div>
      </div>

      {/* 多平台实查比价与最低价计算 */}
      <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-800">站内实查比价（自动算最低价）</h3>
          {lowest && (
            <span className="text-xs font-bold text-emerald-700">
              最低 {formatMoney(lowest.pricePerNight.amount, lowest.pricePerNight.currency)} (≈¥{Math.round(lowest.pricePerNight.amount * jpyToCny)})
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          {sortedQuotes.map((q, idx) => (
            <div
              key={q.platform}
              className={`px-3 py-2 rounded-xl flex items-center justify-between text-xs border ${
                idx === 0 ? 'bg-emerald-50/70 border-emerald-300 font-semibold' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className="uppercase">{q.platform} {idx === 0 && '· 最低价'}</span>
              <span>
                {formatMoney(q.pricePerNight.amount, q.pricePerNight.currency)} / 晚
                <span className="text-slate-400 ml-1">({q.updatedAt})</span>
              </span>
            </div>
          ))}
        </div>

        {/* 录入实查价表单 */}
        <form onSubmit={handleAddQuote} className="flex gap-1.5 pt-1">
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as HotelPriceQuote['platform'])}
            className="px-2 py-1.5 rounded-xl bg-slate-100 text-xs font-medium"
          >
            <option value="booking">Booking</option>
            <option value="agoda">Agoda</option>
            <option value="trip">Trip.com</option>
            <option value="airbnb">Airbnb</option>
            <option value="google_hotels">Google</option>
          </select>
          <input
            type="number"
            value={priceInput}
            onChange={(e) => setPriceInput(e.target.value)}
            placeholder="填入实查日元/晚"
            className="flex-1 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> 记价
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {links.map((l) => (
            <button
              key={l.id}
              onClick={() =>
                openExternalPreview({
                  title: l.label,
                  url: l.url,
                  platformId: l.id,
                  badge: l.badge,
                  poiId: poi.id,
                  contextHint: `${poi.city} · ${poi.name.zh}`,
                })
              }
              className="px-2.5 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-xs font-medium text-violet-800 flex items-center gap-1 transition"
            >
              {l.label}
              <ExternalLink className="w-3 h-3" />
            </button>
          ))}
        </div>
      </div>

      {/* 智能选店推荐引擎 */}
      <div className="p-3.5 rounded-2xl bg-indigo-50/60 border border-indigo-200/80 space-y-2">
        <div className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-indigo-600" />
          智能选店综合榜（性价比 + 景点均通勤 + 评分）
        </div>
        <div className="space-y-1.5">
          {rankedHotels.map((item, idx) => (
            <button
              key={item.hotel.id}
              onClick={() => {
                setSelectedPoiId(item.hotel.id);
                flyTo(item.hotel.coords, 15);
              }}
              className={`w-full text-left p-2.5 rounded-xl border flex items-center justify-between transition ${
                item.hotel.id === poi.id
                  ? 'bg-white border-indigo-500 shadow-sm'
                  : 'bg-white/70 border-indigo-100 hover:bg-white'
              }`}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">
                  #{idx + 1} {item.hotel.name.zh}
                </div>
                <div className="text-[11px] text-slate-500">
                  {item.hotel.city} · {item.hotel.hotelInfo?.smartTag} · 均通勤 {item.hotel.hotelInfo?.avgCommuteMinutes} 分钟
                </div>
              </div>
              <div className="text-right shrink-0 ml-2">
                <div className="text-xs font-black text-indigo-700">{item.score} 分</div>
                <div className="text-[10px] text-emerald-700 font-medium">
                  ¥{Math.round(item.minPriceJpy * jpyToCny)}/晚起
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
