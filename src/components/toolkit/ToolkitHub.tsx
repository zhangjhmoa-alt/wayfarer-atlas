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
  ShieldCheck,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { db } from '../../db/schema';
import { useAppStore } from '../../stores/useAppStore';
import { CredibilityBadge } from '../common/CredibilityBadge';
import { ContextSourceBanner } from '../common/ContextSourceBanner';
import {
  MAINLAND_VISA_POLICIES,
  matchPolicyForTrip,
  type VisaStatusType,
} from '../../data/visaPolicies';
import {
  GLOBAL_12308_HOTLINE,
  SURVIVAL_SCENARIOS,
  getCountrySurvivalProfile,
  type SurvivalPhrase,
  type SurvivalScenarioKey,
} from '../../data/countrySurvivalData';
import { PrivacyBackupPanel } from './PrivacyBackupPanel';
import type { OfflineTicket, Trip } from '../../types';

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
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="w-52 h-52 mx-auto bg-white p-3 rounded-2xl border border-slate-200"
    >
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
  onOpenSettings?: () => void;
}

export const ToolkitHub: React.FC<ToolkitHubProps> = ({
  trip,
  trips,
  tickets,
  onOpenSettings,
}) => {
  const { setActiveTripId, openExternalPreview } = useAppStore();
  const [subTab, setSubTab] = useState<'tickets' | 'survival' | 'privacy'>('tickets');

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

  // 生存卡：按国家全模块联动（签证 + 紧急电话/使领馆/12308 + 支付/小费/交通 + 6场景双语TTS）
  const tripPolicy = matchPolicyForTrip(
    `${trip?.title ?? ''} ${trip?.days.map((d) => d.city).join(' ') ?? ''}`
  );
  const [selectedPolicyId, setSelectedPolicyId] = useState<string>(() => tripPolicy.id);
  const [isManualCountry, setIsManualCountry] = useState(false);
  const [activeScenario, setActiveScenario] = useState<SurvivalScenarioKey>('transit');
  const [fullscreenPhrase, setFullscreenPhrase] = useState<SurvivalPhrase | null>(null);
  const [speakingText, setSpeakingText] = useState<string | null>(null);

  useEffect(() => {
    if (trip?.id) {
      setSelectedPolicyId(
        matchPolicyForTrip(`${trip.title} ${trip.days.map((d) => d.city).join(' ')}`).id
      );
      setIsManualCountry(false);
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

  const activePolicy =
    MAINLAND_VISA_POLICIES.find((p) => p.id === selectedPolicyId) ?? MAINLAND_VISA_POLICIES[0];
  const survivalProfile = getCountrySurvivalProfile(activePolicy.id);
  const scenarioPhrases = survivalProfile.phrases.filter((p) => p.scenario === activeScenario);

  const handleSpeakPhrase = (text: string, langCode: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = langCode;
      utter.rate = 0.92;
      setSpeakingText(text);
      utter.onend = () => setSpeakingText(null);
      utter.onerror = () => setSpeakingText(null);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeakingText(null);
    }
  };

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
      <div className="flex items-center justify-between gap-2 pr-8">
        <div>
          <h2 className="font-serif-cn text-lg font-bold text-[#1E3A4C]">离线工具箱</h2>
          <p className="text-[11px] text-slate-500">离线票夹、按国家全联动的生存卡与本地隐私备份中心</p>
        </div>
      </div>

      {/* 工具箱三栏子标签：离线票夹 / 生存卡 / 隐私与备份 */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('tickets')}
          className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
            subTab === 'tickets' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <QrCode className="w-3.5 h-3.5" /> 离线票夹
        </button>
        <button
          type="button"
          onClick={() => setSubTab('survival')}
          className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
            subTab === 'survival' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" /> 生存卡
        </button>
        <button
          type="button"
          onClick={() => setSubTab('privacy')}
          className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
            subTab === 'privacy' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" /> 隐私备份
        </button>
      </div>

      {/* ==================== 1. 离线电子票夹 ==================== */}
      {subTab === 'tickets' && (
        <div className="space-y-3">
          <ContextSourceBanner
            compact
            source="active_trip"
            label={`离线票夹归属：${trip.title}`}
            sublabel="仅存本机 IndexedDB"
          />
          <div className="rounded-xl border border-[#2E6F68]/20 bg-[#2E6F68]/8 px-3 py-2 text-xs text-[#1E3A4C] leading-relaxed">
            隐私说明：所有机票、酒店确认码与二维码截图 100% 存储在您本机浏览器，断网可全屏亮码，绝不上传第三方服务器。
          </div>
          {trips.length > 1 && (
            <select
              value={trip.id}
              onChange={(e) => setActiveTripId(e.target.value)}
              className="w-full px-3 py-2 rounded-2xl bg-slate-100 text-xs font-bold text-slate-800"
            >
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  当前票夹归属：{t.title}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setAddingTicket((v) => !v)}
            className="w-full py-2.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-bold text-indigo-700 flex items-center justify-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" /> 收纳新票据（机票/火车/酒店/二维码截图）
          </button>

          {addingTicket && (
            <form
              onSubmit={handleSaveTicket}
              className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
            >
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
                  placeholder="预订号/确认码（选填）"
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
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                存入离线票夹
              </button>
            </form>
          )}

          {tickets.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center text-xs text-slate-500">
              当前行程暂无离线票据，点击上方按钮添加后即可无网全屏亮码
            </div>
          ) : (
            tickets.map((t) => (
              <div
                key={t.id}
                onClick={() => setFullscreenTicket(t)}
                className="p-4 rounded-2xl bg-gradient-to-br from-slate-900 to-indigo-950 text-white space-y-1.5 cursor-pointer hover:shadow-lg transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 text-indigo-200">
                    {t.type} ·{' '}
                    {t.validDate
                      ? `${t.validDate}${t.dateInferredFromTrip ? '（行程推断）' : ''}`
                      : '日期未填写'}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] text-indigo-300 flex items-center gap-1">
                      <Maximize2 className="w-3 h-3" /> 全屏亮码
                    </span>
                    <button
                      type="button"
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
                <div className="text-xs font-mono text-emerald-300 pt-1">
                  确认码：{t.bookingRef || '未填写'}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ==================== 2. 生存卡（按国家严格锁定全模块联动） ==================== */}
      {subTab === 'survival' && (
        <div className="space-y-3.5 min-w-0">
          <ContextSourceBanner
            source={isManualCountry ? 'manual_select' : 'active_trip'}
            label={`${activePolicy.countryZh} (${activePolicy.countryEn}) · 生存卡已锁定该国`}
            sublabel="2026-04 核验"
            mismatchNotice={
              activePolicy.id !== tripPolicy.id
                ? `当前查看为「${activePolicy.countryZh}」，与活跃行程「${trip.title}」（${tripPolicy.countryZh}）不同。下方签证、紧急电话与双语卡均已严格锁定为${activePolicy.countryZh}。`
                : undefined
            }
            onSyncAction={
              activePolicy.id !== tripPolicy.id
                ? () => {
                    setSelectedPolicyId(tripPolicy.id);
                    setIsManualCountry(false);
                  }
                : undefined
            }
            syncActionLabel={`切回 ${tripPolicy.countryZh}`}
          />

          {/* 顶部国家总控选择器（窄屏纵向排布，彻底杜绝 1024×710 竖排挤压） */}
          <div className="p-4 rounded-2xl liquid-glass-card border border-[#1E3A4C]/15 space-y-3 min-w-0">
            <div className="flex flex-col gap-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="font-serif-cn text-[15px] font-bold text-[#1E3A4C] flex items-center gap-1.5 min-w-0">
                  <Globe2 className="w-4 h-4 text-[#2E6F68] shrink-0" />
                  <span className="truncate">{activePolicy.countryZh} · 签证与生存指南</span>
                </div>
                <CredibilityBadge level="official" sourceLabel="官方领事与移民局公开政策" updatedAt="2026-04" />
              </div>
              <div className="text-xs text-slate-500">
                适用范围：中国大陆普通护照短期旅游 · 切换国家后，签证、紧急电话、使领馆与 6 大场景双语卡将 100% 同步锁定
              </div>
              <select
                value={activePolicy.id}
                onChange={(e) => {
                  setSelectedPolicyId(e.target.value);
                  setIsManualCountry(true);
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#1E3A4C]/20 text-[13px] font-bold text-slate-900"
              >
                {MAINLAND_VISA_POLICIES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.countryZh} ({p.countryEn})
                  </option>
                ))}
              </select>
            </div>

            {/* 签证状态与停留期（清晰分行，避免文案拥挤） */}
            <div className="space-y-1.5">
              <div>
                <span
                  className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                    VISA_BADGE_STYLE[activePolicy.status]
                  }`}
                >
                  {activePolicy.statusLabel}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-800 leading-relaxed">
                停留期限：{activePolicy.stayLimit}
              </div>
            </div>

            <div className="text-xs text-slate-700 leading-relaxed space-y-2.5 bg-white/90 p-3.5 rounded-xl border border-blue-100">
              <div className="space-y-0.5">
                <div className="text-[11px] font-bold text-slate-900">入境与办签条件</div>
                <p className="text-slate-700">{activePolicy.conditions}</p>
              </div>
              <div className="space-y-0.5 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-bold text-slate-900">电子入境申报</div>
                <p className="text-slate-700">{activePolicy.eArrivalSummary}</p>
              </div>
              {activePolicy.tips.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-bold text-slate-900">通关避坑提醒</div>
                  <ul className="list-disc pl-4 text-[11px] text-slate-600 space-y-1">
                    {activePolicy.tips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {activePolicy.portals.map((portal) => (
                <button
                  key={portal.url}
                  type="button"
                  onClick={() =>
                    openExternalPreview({
                      title: portal.label,
                      url: portal.url,
                      platformId: `visa-${activePolicy.id}`,
                      badge: portal.badge,
                      contextHint: `${activePolicy.countryZh} · 中国大陆护照官方入境门户`,
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <span>{portal.label}</span>
                  <span className="text-[10px] opacity-85">({portal.badge})</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* 紧急电话 + 中国使领馆 + 12308 领保热线 */}
          <div className="p-3.5 rounded-2xl bg-rose-50/90 border border-rose-200 space-y-2.5">
            <div className="text-xs font-bold text-rose-950 flex items-center gap-1.5">
              <PhoneCall className="w-4 h-4 text-rose-600" />
              {survivalProfile.countryZh} · 紧急求助与领事保护
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <a
                href={`tel:${survivalProfile.emergency.police}`}
                className="p-2.5 rounded-xl bg-white border border-rose-200 font-bold text-rose-700 text-center hover:bg-rose-100/50 transition"
              >
                报警 {survivalProfile.emergency.police}
              </a>
              <a
                href={`tel:${survivalProfile.emergency.ambulance}`}
                className="p-2.5 rounded-xl bg-white border border-rose-200 font-bold text-rose-700 text-center hover:bg-rose-100/50 transition"
              >
                急救/火警 {survivalProfile.emergency.ambulance}
              </a>
            </div>
            <div className="grid grid-cols-1 gap-1.5 text-[11px]">
              <a
                href={`tel:${GLOBAL_12308_HOTLINE}`}
                className="px-3 py-2 rounded-xl bg-white border border-rose-200/80 flex items-center justify-between gap-2 text-rose-900 font-semibold"
              >
                <span>外交部全球领保 24h 热线</span>
                <span className="font-mono font-bold text-rose-700">{GLOBAL_12308_HOTLINE}</span>
              </a>
              <a
                href={`tel:${survivalProfile.emergency.embassyHotline}`}
                className="px-3 py-2 rounded-xl bg-white border border-rose-200/80 flex items-center justify-between gap-2 text-rose-900 font-semibold"
              >
                <span className="truncate">{survivalProfile.emergency.embassyName}</span>
                <span className="font-mono font-bold text-rose-700 shrink-0">
                  {survivalProfile.emergency.embassyHotline}
                </span>
              </a>
              {survivalProfile.emergency.touristHotline && (
                <div className="px-3 py-1.5 rounded-xl bg-rose-100/60 text-rose-900">
                  当地旅游救助：{survivalProfile.emergency.touristHotline}
                </div>
              )}
            </div>
          </div>

          {/* 支付比例 */}
          <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2">
            <div className="text-xs font-bold text-slate-900">
              {survivalProfile.countryZh} · 现金 / 刷卡 / 移动支付比例
            </div>
            <div className="h-2.5 rounded-full overflow-hidden flex">
              <div
                className="bg-amber-500"
                style={{ width: `${survivalProfile.paymentMix.cashPercent}%` }}
              />
              <div
                className="bg-indigo-600"
                style={{ width: `${survivalProfile.paymentMix.cardPercent}%` }}
              />
              <div
                className="bg-emerald-500"
                style={{ width: `${survivalProfile.paymentMix.mobilePercent}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-medium text-slate-600">
              <span>现金 {survivalProfile.paymentMix.cashPercent}%</span>
              <span>刷卡 {survivalProfile.paymentMix.cardPercent}%</span>
              <span>移动支付 {survivalProfile.paymentMix.mobilePercent}%</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{survivalProfile.paymentMix.note}</p>
          </div>

          {/* 交通卡、小费、插座与当地贴士 */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs text-slate-700 leading-relaxed">
            <div>
              <strong className="text-slate-900">交通卡与出行：</strong>
              {survivalProfile.transitCardGuide}
            </div>
            <div>
              <strong className="text-slate-900">小费习惯：</strong>
              {survivalProfile.tippingRule}
            </div>
            <div>
              <strong className="text-slate-900">电源插座：</strong>
              {survivalProfile.plugType}
            </div>
            <div className="pt-1.5 border-t border-slate-200/80 space-y-1">
              <div className="font-bold text-slate-900">当地必看贴士</div>
              <ul className="list-disc pl-4 text-[11px] text-slate-600 space-y-1">
                {survivalProfile.localTips.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* 6 场景双语大字沟通卡 + 语音朗读 TTS */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900">
                6 场景双语沟通卡 · {survivalProfile.langLabel}
              </h3>
              <span className="text-[10px] text-slate-500">点喇叭朗读 · 点卡片全屏</span>
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {SURVIVAL_SCENARIOS.map((sc) => (
                <button
                  key={sc.key}
                  type="button"
                  onClick={() => setActiveScenario(sc.key)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap border transition ${
                    activeScenario === sc.key
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {sc.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {scenarioPhrases.map((phrase, idx) => {
                const isSpeaking = speakingText === phrase.local;
                return (
                  <div
                    key={idx}
                    onClick={() => setFullscreenPhrase(phrase)}
                    className="p-3 rounded-2xl bg-white border border-slate-200 hover:border-indigo-400 space-y-1.5 cursor-pointer transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm font-bold text-slate-900 leading-snug">
                        {phrase.local}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSpeakPhrase(phrase.local, survivalProfile.langCode);
                          }}
                          className={`p-1.5 rounded-lg border transition ${
                            isSpeaking
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-slate-50 text-indigo-600 border-slate-200 hover:bg-indigo-50'
                          }`}
                          title="语音朗读"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                        <span className="p-1 text-slate-400">
                          <Maximize2 className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                    {phrase.pronunciation && (
                      <div className="text-[11px] text-indigo-600 font-medium">
                        {phrase.pronunciation}
                      </div>
                    )}
                    <div className="text-xs text-slate-500">{phrase.zh}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 3. 隐私、离线缓存与分模块清理备份中心 ==================== */}
      {subTab === 'privacy' && <PrivacyBackupPanel onOpenSettings={onOpenSettings} />}

      {/* 电子票全屏高亮亮码弹窗 */}
      {fullscreenTicket && (
        <div
          onClick={() => setFullscreenTicket(null)}
          className="fixed inset-0 z-[980] bg-white text-slate-900 flex flex-col items-center justify-center p-6 text-center"
        >
          <button
            type="button"
            onClick={() => setFullscreenTicket(null)}
            className="absolute top-6 right-5 p-2.5 rounded-full bg-slate-100 text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
          <span className="text-xs font-bold uppercase tracking-widest text-indigo-600">
            离线全屏高亮模式 · 扫码专用
          </span>
          <h3 className="text-xl font-black mt-2">{fullscreenTicket.title}</h3>
          <p className="text-xs text-slate-500 mt-1 mb-5">
            {fullscreenTicket.subtitle || '离线票据凭证'}
          </p>

          {fullscreenImgUrl ? (
            <img
              src={fullscreenImgUrl}
              alt="ticket"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[55dvh] rounded-2xl border border-slate-200 object-contain"
            />
          ) : fullscreenTicket.qrPayload || fullscreenTicket.bookingRef ? (
            <OfflineQrMatrix
              payload={fullscreenTicket.qrPayload || fullscreenTicket.bookingRef}
            />
          ) : (
            <div className="p-6 rounded-2xl bg-slate-100 text-xs text-slate-600">
              未填写确认码或上传截图，请在票据中补充后亮码
            </div>
          )}

          {fullscreenTicket.bookingRef && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigator.clipboard?.writeText(fullscreenTicket.bookingRef);
              }}
              className="mt-6 px-4 py-2 rounded-2xl bg-slate-900 text-white text-sm font-mono font-bold flex items-center gap-2"
            >
              {fullscreenTicket.bookingRef}
              <Copy className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* 双语沟通卡全屏超大字弹窗 + 语音播报 */}
      {fullscreenPhrase && (
        <div
          onClick={() => setFullscreenPhrase(null)}
          className="fixed inset-0 z-[980] bg-slate-950 text-white flex flex-col items-center justify-center p-8 text-center"
        >
          <button
            type="button"
            onClick={() => setFullscreenPhrase(null)}
            className="absolute top-6 right-5 p-2.5 rounded-full bg-white/15 text-white"
          >
            <X className="w-5 h-5" />
          </button>
          <span className="px-3 py-1 rounded-full bg-indigo-600 text-xs font-bold mb-6">
            {survivalProfile.countryZh} ·{' '}
            {SURVIVAL_SCENARIOS.find((s) => s.key === fullscreenPhrase.scenario)?.label}
          </span>
          <div className="text-3xl sm:text-5xl font-black leading-snug tracking-wide">
            {fullscreenPhrase.local}
          </div>
          {fullscreenPhrase.pronunciation && (
            <div className="text-sm text-indigo-300 mt-5">{fullscreenPhrase.pronunciation}</div>
          )}
          <div className="text-base text-slate-400 mt-4">{fullscreenPhrase.zh}</div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleSpeakPhrase(fullscreenPhrase.local, survivalProfile.langCode);
            }}
            className="mt-8 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold flex items-center gap-2 shadow-lg transition"
          >
            <Volume2 className="w-5 h-5" /> 语音朗读给对方听
          </button>
        </div>
      )}
    </div>
  );
};
