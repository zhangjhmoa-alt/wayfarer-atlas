import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Luggage,
  Maximize2,
  PhoneCall,
  Plus,
  QrCode,
  ShieldAlert,
  Square,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { db } from '../../db/schema';
import type {
  BilingualCard,
  CitySurvivalCard,
  OfflineTicket,
  PackingItem,
  Trip,
} from '../../types';

const GROUP_LABEL: Record<PackingItem['group'], string> = {
  documents: '证件与保单',
  transit_money: '交通卡与现金',
  electronics: '电子与充电',
  clothing: '衣物鞋帽',
  medicine: '常备药品',
};

/** 离线确定性视觉二维码矩阵（无网也能清晰展示扫描/核验占位，若上传了原图则直接显示原图） */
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
    cells.push(isFinder ? (r % 3 !== 1 || c % 3 !== 1) : (hash & 1) === 1);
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
  tickets: OfflineTicket[];
  packingItems: PackingItem[];
  survivalCards: CitySurvivalCard[];
}

export const ToolkitHub: React.FC<ToolkitHubProps> = ({
  trip,
  tickets,
  packingItems,
  survivalCards,
}) => {
  const [subTab, setSubTab] = useState<'tickets' | 'packing' | 'survival'>('tickets');

  // 电子票夹状态
  const [addingTicket, setAddingTicket] = useState(false);
  const [tType, setTType] = useState<OfflineTicket['type']>('flight');
  const [tTitle, setTTitle] = useState('');
  const [tSubtitle, setTSubtitle] = useState('');
  const [tRef, setTRef] = useState('');
  const [tFile, setTFile] = useState<File | null>(null);
  const [fullscreenTicket, setFullscreenTicket] = useState<OfflineTicket | null>(null);
  const [fullscreenImgUrl, setFullscreenImgUrl] = useState<string | null>(null);

  // 行李清单状态
  const [season, setSeason] = useState<'spring' | 'summer' | 'autumn' | 'winter'>('spring');
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemGroup, setNewItemGroup] = useState<PackingItem['group']>('clothing');

  // 生存卡片大字沟通弹窗
  const [fullscreenCard, setFullscreenCard] = useState<BilingualCard | null>(null);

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

  const checkedCount = packingItems.filter((i) => i.checked).length;
  const packingPct = packingItems.length ? Math.round((checkedCount / packingItems.length) * 100) : 0;
  const survival = survivalCards[0];

  const handleSaveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    await db.tickets.put({
      id: `tkt-${Date.now()}`,
      tripId: trip.id,
      type: tType,
      title: tTitle.trim(),
      subtitle: tSubtitle.trim() || '离线电子凭证',
      bookingRef: tRef.trim() || 'OFFLINE-PASS',
      qrPayload: `${tType.toUpperCase()}:${tRef || tTitle}`,
      imageBlob: tFile || undefined,
      validDate: trip.startDate,
    });
    setTTitle('');
    setTSubtitle('');
    setTRef('');
    setTFile(null);
    setAddingTicket(false);
  };

  const handleGenerateSmartPacking = async () => {
    const daysCount = Math.max(1, trip.days.length);
    const seasonItems: Record<typeof season, { label: string; reason: string }> = {
      spring: { label: `防风薄外套 + ${daysCount}套换洗衣物`, reason: '春季早晚温差大' },
      summer: { label: `高倍防晒霜 + 便携小风扇 + ${daysCount}套透气夏装`, reason: '夏季户外暴走防晒' },
      autumn: { label: `针织开衫/风衣 + 折叠伞`, reason: '秋季舒适但偶有阵雨' },
      winter: { label: `保暖羽绒服 + 围巾手套 + 暖宝宝`, reason: '冬季防寒保暖' },
    };

    const generated: PackingItem[] = [
      {
        id: `pk-gen-1-${Date.now()}`,
        tripId: trip.id,
        group: 'clothing',
        label: seasonItems[season].label,
        checked: false,
        reason: seasonItems[season].reason,
      },
      {
        id: `pk-gen-2-${Date.now()}`,
        tripId: trip.id,
        group: 'electronics',
        label: '全球通用转换插头 + 10000mAh 充电宝（随身登机）',
        checked: false,
        reason: `行程共 ${daysCount} 天，导航拍照耗电高`,
      },
      {
        id: `pk-gen-3-${Date.now()}`,
        tripId: trip.id,
        group: 'documents',
        label: '境外旅行险保单电子版 + 紧急联系人备份',
        checked: false,
        reason: '已可离线存入左侧电子票夹',
      },
    ];
    await db.packingItems.bulkPut(generated);
  };

  const handleAddPackingItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemLabel.trim()) return;
    await db.packingItems.put({
      id: `pk-${Date.now()}`,
      tripId: trip.id,
      group: newItemGroup,
      label: newItemLabel.trim(),
      checked: false,
    });
    setNewItemLabel('');
  };

  return (
    <div className="space-y-4 pb-6">
      <div>
        <h2 className="text-base font-bold text-slate-900">全球旅行离线生存工具箱</h2>
        <p className="text-[11px] text-slate-500">所有票据、清单与生存卡均存于本地 IndexedDB，无网秒开</p>
      </div>

      <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-2xl">
        <button
          onClick={() => setSubTab('tickets')}
          className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
            subTab === 'tickets' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          <QrCode className="w-3.5 h-3.5" /> 电子票夹
        </button>
        <button
          onClick={() => setSubTab('packing')}
          className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
            subTab === 'packing' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <Luggage className="w-3.5 h-3.5" /> 行李 {packingPct}%
        </button>
        <button
          onClick={() => setSubTab('survival')}
          className={`py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 ${
            subTab === 'survival' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" /> 生存卡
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
                placeholder="时间/航站楼/站台备注"
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs"
              />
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
                  {t.type} · {t.validDate}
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
              <div className="text-xs text-slate-300">{t.subtitle}</div>
              <div className="text-xs font-mono text-emerald-300 pt-1">确认码：{t.bookingRef}</div>
            </div>
          ))}
        </div>
      )}

      {/* ==================== 2. 智能行李清单 ==================== */}
      {subTab === 'packing' && (
        <div className="space-y-3">
          <div className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-indigo-950">
              <span>已打包 {checkedCount} / {packingItems.length} 项</span>
              <span>{packingPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-white overflow-hidden">
              <div className="h-full bg-indigo-600 transition-all" style={{ width: `${packingPct}%` }} />
            </div>
            <div className="flex gap-1.5 pt-1">
              <select
                value={season}
                onChange={(e) => setSeason(e.target.value as typeof season)}
                className="px-2.5 py-1.5 rounded-xl bg-white border border-indigo-200 text-xs font-medium"
              >
                <option value="spring">春季出行</option>
                <option value="summer">夏季出行</option>
                <option value="autumn">秋季出行</option>
                <option value="winter">冬季出行</option>
              </select>
              <button
                onClick={handleGenerateSmartPacking}
                className="flex-1 py-1.5 px-3 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center justify-center gap-1"
              >
                <Wand2 className="w-3.5 h-3.5" />
                按 {trip.days.length} 天+季节智能补齐清单
              </button>
            </div>
          </div>

          <form onSubmit={handleAddPackingItem} className="flex gap-1.5">
            <select
              value={newItemGroup}
              onChange={(e) => setNewItemGroup(e.target.value as PackingItem['group'])}
              className="px-2 py-2 rounded-xl bg-slate-100 text-xs"
            >
              {(Object.keys(GROUP_LABEL) as PackingItem['group'][]).map((g) => (
                <option key={g} value={g}>
                  {GROUP_LABEL[g]}
                </option>
              ))}
            </select>
            <input
              value={newItemLabel}
              onChange={(e) => setNewItemLabel(e.target.value)}
              placeholder="新增物品..."
              className="flex-1 px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <button type="submit" className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">
              添加
            </button>
          </form>

          <div className="space-y-1.5">
            {packingItems.map((item) => (
              <div
                key={item.id}
                onClick={() => db.packingItems.update(item.id, { checked: !item.checked })}
                className={`p-3 rounded-2xl border flex items-start justify-between gap-2 cursor-pointer transition ${
                  item.checked ? 'bg-slate-50 border-slate-200 opacity-65' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {item.checked ? (
                    <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className={`text-xs font-semibold ${item.checked ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                      {item.label}
                    </div>
                    {item.reason && <div className="text-[11px] text-slate-500 mt-0.5">{item.reason}</div>}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    db.packingItems.delete(item.id);
                  }}
                  className="p-1 text-slate-300 hover:text-rose-500 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== 3. 目的地生存卡片 ==================== */}
      {subTab === 'survival' && survival && (
        <div className="space-y-3">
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
