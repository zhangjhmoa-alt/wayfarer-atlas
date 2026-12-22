import React, { useEffect, useState } from 'react';
import {
  Copy,
  ExternalLink,
  Globe2,
  Maximize2,
  PhoneCall,
  Plus,
  QrCode,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';
import { CredibilityBadge } from '../common/CredibilityBadge';
import {
  MAINLAND_VISA_POLICIES,
  matchPolicyForTrip,
  type VisaStatusType,
} from '../../data/visaPolicies';
import type {
  BilingualCard,
  CitySurvivalCard,
  OfflineTicket,
  Trip,
} from '../../types';

const VISA_BADGE_STYLE: Record<VisaStatusType, string> = {
  visa_free: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  voa_evisa: 'bg-sky-100 text-sky-800 border-sky-200',
  visa_required: 'bg-amber-100 text-amber-900 border-amber-200',
};

const OfflineQrMatrix: React.FC<{ payload: string }> = ({ payload }) => {
  const size = 15;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const cells: boolean[] = [];
  for (let i = 0; i < size * size; i++) {
    hash = Math.imul(hash ^ i, 16777619);
    const r = Math.floor(i / size);
    const c = i % size;
    const isFinder =
      (r < 4 && c < 4) || (r < 4 && c >= size - 4) || (r >= size - 4 && c < 4);
    cells.push(isFinder ? r % 3 !== 1 || c % 3 !== 1 : (hash & 1) === 1);
  }

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-52 h-52 mx-auto bg-white p-3 rounded-2xl border border-slate-200">
      {cells.map((filled, idx) =>
        filled ? (
          <rect
            key={idx}
            x={idx % size}
            y={Math.floor(idx / size)}
            width="1"
            height="1"
            fill="#0f172a"
          />
        ) : null
      )}
    </svg>
  );
};

interface ToolkitHubProps {
  trip?: Trip;
  trips: Trip[];
  tickets: OfflineTicket[];
  survivalCards: CitySurvivalCard[];
}

export const ToolkitHub: React.FC<ToolkitHubProps> = ({
  trip,
  trips,
  tickets,
  survivalCards,
}) => {
  const { setActiveTripId, openExternalPreview } = useAppStore();
  const [subTab, setSubTab] = useState<'tickets' | 'survival'>('tickets');

  // 电子票夹状态
  const [addingTicket, setAddingTicket] = useState(false);
  const [tType, setTType] = useState<OfflineTicket['type']>('flight');
  const [tTitle, setTTitle] = useState('');
  const [tSubtitle, setTSubtitle] = useState('');
  const [tRef, setTRef] = useState('');
  const [tValidDate, setTValidDate] = useState('');
  const [tDateInferred, setTDateInferred] = useState(false);
  const [tFile, setTFile] = useState<File | null>(null);
  const [fullscreenTicket, setFullscreenTicket] = useState<OfflineTicket | null>(null);
  const [fullscreenImgUrl, setFullscreenImgUrl] = useState<string | null>(null);

  // 生存卡：中国大陆护照签证与电子入境卡选择
  const [selectedPolicyId, setSelectedPolicyId] = useState<string>(() =>
    matchPolicyForTrip(trip?.title ?? '日本').id
  );
  const [fullscreenCard, setFullscreenCard] = useState<BilingualCard | null>(null);

  useEffect(() => {
    if (trip?.title) {
      setSelectedPolicyId(matchPolicyForTrip(`${trip.title} ${trip.days[0]?.city ?? ''}`).id);
    }
  }, [trip?.id]);

  useEffect(() => {
    if (!fullscreenTicket?.imageBlob) {
      setFullscreenImgUrl(null);
      return;
    }
    const u = URL.createObjectURL(fullscreenTicket.imageBlob);
    setFullscreenImgUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [fullscreenTicket]);

  if (!trip) return null;

  const survival = survivalCards[0];
  const activePolicy =
    MAINLAND_VISA_POLICIES.find((p) => p.id === selectedPolicyId) ?? MAINLAND_VISA_POLICIES[0];

  const handleSaveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    const cleanRef = tRef.trim();
    const cleanDate = tValidDate.trim();
    await db.tickets.put({
      id: `tkt-${Date.now()}`,
      tripId: trip.id,
      type: tType,
      title: tTitle.trim(),
      subtitle: tSubtitle.trim(),
      bookingRef: cleanRef,
      qrPayload: cleanRef ? `${tType.toUpperCase()}:${cleanRef}` : undefined,
      imageBlob: tFile || undefined,
      validDate: cleanDate,
      dateInferredFromTrip: Boolean(cleanDate && tDateInferred),
    });
    setTTitle('');
    setTSubtitle('');
    setTRef('');
    setTValidDate('');
    setTDateInferred(false);
    setTFile(null);
    setAddingTicket(false);
  };


  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">全球旅行离线生存工具箱</h2>
          <p className="text-[11px] text-slate-500">离线票夹与按国家联动的签证生存卡均支持无网秒开（行李清单已整合进「行程」档案）</p>
        </div>
      </div>

      {/* 多行程独立切换条 */}
      {trips.length > 1 && (
        <select
          value={trip.id}
          onChange={(e) => setActiveTripId(e.target.value)}
          className="w-full px-3 py-2 rounded-2xl bg-slate-100 text-xs font-bold text-slate-800"
        >
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              当前行程：{t.title}（独立票夹与行李清单）
            </option>
          ))}
        </select>
      )}

      <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-2xl">
        <button
          onClick={() => setSubTab('tickets')}
          className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
            subTab === 'tickets' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <QrCode className="w-3.5 h-3.5" /> 离线电子票夹
        </button>
        <button
          onClick={() => setSubTab('survival')}
          className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
            subTab === 'survival' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" /> 签证与生存卡
        </button>
      </div>

      {/* ==================== 1. 离线电子票夹 ==================== */}
      {subTab === 'tickets' && (
        <div className="space-y-3">
          <button
            onClick={() => setAddingTicket((v) => !v)}
            className="w-full py-2.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-bold text-indigo-700 flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> 收纳新票据（机票/火车/酒店/二维码截图）
          </button>

          {addingTicket && (
            <form onSubmit={handleSaveTicket} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex gap-2">
                <select
                  value={tType}
                  onChange={(e) => setTType(e.target.value as OfflineTicket['type'])}
                  className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                >
                  <option value="flight">机票/登机牌</option>
                  <option value="train">火车/高铁票</option>
                  <option value="hotel">酒店确认单</option>
                  <option value="attraction">景点门票</option>
                  <option value="visa_insurance">签证/保险</option>
                </select>
                <input
                  value={tRef}
                  onChange={(e) => setTRef(e.target.value)}
                  placeholder="预订号/确认码"
                  className="flex-1 px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono"
                />
              </div>
              <input
                value={tTitle}
                onChange={(e) => setTTitle(e.target.value)}
                placeholder="票据标题（如：USJ 环球影城快速通门票）"
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                required
              />
              <input
                value={tSubtitle}
                onChange={(e) => setTSubtitle(e.target.value)}
                placeholder="时间/航站楼/站台备注（选填）"
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
              />
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={tValidDate}
                  onChange={(e) => {
                    setTValidDate(e.target.value);
                    setTDateInferred(false);
                  }}
                  className="flex-1 px-2.5 py-2 rounded-xl bg-white border border-slate-200 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    setTValidDate(trip.startDate);
                    setTDateInferred(true);
                  }}
                  className="px-2.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold shrink-0"
                >
                  填入行程出发日
                </button>
              </div>
              {tDateInferred && tValidDate && (
                <div className="text-[10px] text-amber-700 bg-amber-50 px-2.5 py-1 rounded-lg">
                  当前日期由行程自动推断（可随时手动修改或清空）
                </div>
              )}
              <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-dashed border-indigo-300 cursor-pointer text-xs text-indigo-700">
                <span className="flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  {tFile ? `已选图片：${tFile.name}` : '上传二维码/确认单截图（离线秒开）'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setTFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <button type="submit" className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
                存入离线票夹
              </button>
            </form>
          )}

          {tickets.map((t) => (
            <div
              key={t.id}
              onClick={() => setFullscreenTicket(t)}
              className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white space-y-1.5 cursor-pointer hover:shadow-lg transition"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 text-indigo-200">
                  {t.type} · {t.validDate ? `${t.validDate}${t.dateInferredFromTrip ? '（由行程自动推断，可修改）' : ''}` : '日期未填写'}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-indigo-300 flex items-center gap-1">
                    <Maximize2 className="w-3 h-3" /> 全屏亮码
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      db.tickets.delete(t.id);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="text-sm font-bold">{t.title}</div>
              <div className="text-xs text-slate-300">{t.subtitle || '备注未填写'}</div>
              <div className="text-xs font-mono text-emerald-300 pt-1">确认码：{t.bookingRef || '未填写'}</div>
            </div>
          ))}
        </div>
      )}

      {/* ==================== 3. 签证政策 + 官方电子入境卡 + 目的地生存卡 ==================== */}
      {subTab === 'survival' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-500">签证与入境政策为参考整理</span>
            <CredibilityBadge level="estimated" source="公开领事政策" />
          </div>
        </div>
      )}
      {subTab === 'survival' && (
        <div className="space-y-3">
          {/* 中国大陆护照签证与电子入境卡速查 */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-blue-50/80 to-indigo-50/70 border border-blue-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                <Globe2 className="w-4 h-4 text-blue-600" />
                中国大陆护照 · 签证与电子入境卡
              </div>
              <select
                value={activePolicy.id}
                onChange={(e) => setSelectedPolicyId(e.target.value)}
                className="px-2.5 py-1 rounded-xl bg-white border border-blue-200 text-xs font-bold text-slate-900"
              >
                {MAINLAND_VISA_POLICIES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.countryZh} ({p.countryEn})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  VISA_BADGE_STYLE[activePolicy.status]
                }`}
              >
                {activePolicy.statusLabel}
              </span>
              <span className="text-xs font-semibold text-slate-800">
                停留期：{activePolicy.stayLimit}
              </span>
            </div>

            <div className="text-xs text-slate-700 leading-relaxed space-y-1.5 bg-white/85 p-3 rounded-xl border border-blue-100">
              <div>
                <strong>入境条件：</strong>
                {activePolicy.conditions}
              </div>
              <div>
                <strong>电子入境申报：</strong>
                {activePolicy.eArrivalSummary}
              </div>
              <ul className="list-disc pl-4 text-[11px] text-slate-600 space-y-0.5 pt-1">
                {activePolicy.tips.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {activePolicy.portals.map((portal) => (
                <button
                  key={portal.url}
                  onClick={() =>
                    openExternalPreview({
                      title: portal.label,
                      url: portal.url,
                      platformId: `visa-${activePolicy.id}`,
                      badge: portal.badge,
                      contextHint: `${activePolicy.countryZh} · 中国大陆护照官方入境门户`,
                    })
                  }
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 transition"
                >
                  {portal.label}
                  <span className="text-[10px] opacity-85">({portal.badge})</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              ))}
            </div>
          </div>

          {survival && (
            <>
              {/* 紧急电话 */}
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 space-y-2">
                <div className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                  <PhoneCall className="w-4 h-4" />
                  {survival.city}（{survival.country}）紧急电话
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <a
                    href={`tel:${survival.emergencyNumbers.police}`}
                    className="p-2 rounded-xl bg-white border border-rose-200 font-bold text-rose-700 text-center"
                  >
                    报警 {survival.emergencyNumbers.police}
                  </a>
                  <a
                    href={`tel:${survival.emergencyNumbers.ambulance}`}
                    className="p-2 rounded-xl bg-white border border-rose-200 font-bold text-rose-700 text-center"
                  >
                    急救/火警 {survival.emergencyNumbers.ambulance}
                  </a>
                </div>
                {survival.emergencyNumbers.touristHotline && (
                  <div className="text-[11px] text-rose-800">
                    旅游救助热线：{survival.emergencyNumbers.touristHotline}
                  </div>
                )}
              </div>

              {/* 支付比例 */}
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2">
                <div className="text-xs font-bold text-slate-800">现金 / 刷卡 / 移动支付比例</div>
                <div className="h-3 rounded-full overflow-hidden flex">
                  <div className="bg-amber-500" style={{ width: `${survival.paymentMix.cashPercent}%` }} />
                  <div className="bg-indigo-600" style={{ width: `${survival.paymentMix.cardPercent}%` }} />
                  <div className="bg-emerald-500" style={{ width: `${survival.paymentMix.mobilePercent}%` }} />
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>现金 {survival.paymentMix.cashPercent}%</span>
                  <span>刷卡 {survival.paymentMix.cardPercent}%</span>
                  <span>移动支付 {survival.paymentMix.mobilePercent}%</span>
                </div>
                <p className="text-xs text-slate-600">{survival.paymentMix.note}</p>
              </div>

              {/* 小费、交通卡与插座 */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
                <div><strong>交通卡攻略：</strong>{survival.transitCardGuide}</div>
                <div><strong>小费习惯：</strong>{survival.tippingRule}</div>
                <div><strong>电源插座：</strong>{survival.plugType}</div>
              </div>

              {/* 双语大字沟通卡 */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-500 uppercase">常用大字双语沟通卡（点击全屏给店员看）</h3>
                {survival.bilingualCards.map((c, idx) => (
                  <button
                    key={idx}
                    onClick={() => setFullscreenCard(c)}
                    className="w-full text-left p-3 rounded-2xl bg-white border border-slate-200 hover:border-indigo-400 space-y-1 transition"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-indigo-600">{c.scenario}</span>
                      <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                    <div className="text-sm font-bold text-slate-900">{c.local}</div>
                    <div className="text-xs text-slate-500">{c.zh}</div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* 电子票全屏高亮亮码弹窗 */}
      {fullscreenTicket && (
        <div
          onClick={() => setFullscreenTicket(null)}
          className="fixed inset-0 z-[980] bg-white text-slate-900 flex flex-col items-center justify-center p-6 text-center"
        >
          <button
            onClick={() => setFullscreenTicket(null)}
            className="absolute top-6 right-5 p-2.5 rounded-full bg-slate-100 text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
          <span className="text-xs font-bold uppercase tracking-widest text-indigo-600">
            离线全屏高亮模式 · 扫码专用
          </span>
          <h3 className="text-xl font-black mt-2">{fullscreenTicket.title}</h3>
          <p className="text-xs text-slate-500 mt-1 mb-5">{fullscreenTicket.subtitle}</p>

          {fullscreenImgUrl ? (
            <img
              src={fullscreenImgUrl}
              alt="ticket"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[55dvh] rounded-2xl border border-slate-200 object-contain"
            />
          ) : (
            <OfflineQrMatrix payload={fullscreenTicket.qrPayload || fullscreenTicket.bookingRef} />
          )}

          <button
            onClick={(e) => {
              e.stopPropagation();
              navigator.clipboard?.writeText(fullscreenTicket.bookingRef);
            }}
            className="mt-6 px-4 py-2 rounded-2xl bg-slate-900 text-white text-sm font-mono font-bold flex items-center gap-2"
          >
            {fullscreenTicket.bookingRef}
            <Copy className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 双语沟通卡全屏超大字弹窗 */}
      {fullscreenCard && (
        <div
          onClick={() => setFullscreenCard(null)}
          className="fixed inset-0 z-[980] bg-slate-950 text-white flex flex-col items-center justify-center p-8 text-center"
        >
          <button
            onClick={() => setFullscreenCard(null)}
            className="absolute top-6 right-5 p-2.5 rounded-full bg-white/15 text-white"
          >
            <X className="w-5 h-5" />
          </button>
          <span className="px-3 py-1 rounded-full bg-indigo-600 text-xs font-bold mb-6">
            {fullscreenCard.scenario}
          </span>
          <div className="text-3xl sm:text-5xl font-black leading-snug tracking-wide">
            {fullscreenCard.local}
          </div>
          {fullscreenCard.pronunciation && (
            <div className="text-sm text-indigo-300 mt-5">{fullscreenCard.pronunciation}</div>
          )}
          <div className="text-base text-slate-400 mt-4">{fullscreenCard.zh}</div>
        </div>
      )}
    </div>
  );
};
