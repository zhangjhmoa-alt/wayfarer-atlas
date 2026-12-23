import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  clearModuleData,
  exportJsonBackupFile,
  getLocalStorageStats,
  importJsonBackupPayload,
  retryOfflineWarmup,
  type ClearableModuleKey,
  type LocalStorageStats,
} from '../../db/backupSync';
import { useOfflineStatus } from '../../hooks/useOfflineStatus';
import { useAppStore } from '../../stores/useAppStore';
import {
  OFFLINE_PRESET_REGIONS,
  clearOfflineTileCache,
  downloadTilesToOfflineCache,
  enumerateRegionTileUrls,
  getOfflineTileCacheStats,
  type OfflineDownloadProgress,
  type OfflinePresetRegion,
} from '../../services/offlineMapService';

interface PrivacyBackupPanelProps {
  onOpenSettings?: () => void;
}

const CLEAR_MODULES: { key: ClearableModuleKey; label: string; desc: string }[] = [
  { key: 'footprints', label: '清空真实足迹与账本', desc: '删除所有足迹、记账与相册媒体附件' },
  { key: 'memoryAnchors', label: '清空回忆锚点', desc: '删除地图上的全部回忆锚点标记' },
  { key: 'tickets', label: '清空离线电子票夹', desc: '删除已保存的机票/酒店/门票凭证' },
  { key: 'packingItems', label: '清空各行程行李清单', desc: '保留全局常用物品库，仅清空各行程勾选' },
  { key: 'cache', label: '清除 PWA 离线缓存', desc: '清除静态资源缓存并在刷新后重新拉取' },
  { key: 'keys', label: '抹除本机 API Key', desc: '清除所有大模型/地图/Gist 凭证' },
];

export const PrivacyBackupPanel: React.FC<PrivacyBackupPanelProps> = ({ onOpenSettings }) => {
  const isOffline = useOfflineStatus();
  const [stats, setStats] = useState<LocalStorageStats | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [warming, setWarming] = useState(false);
  const [confirmKey, setConfirmKey] = useState<ClearableModuleKey | null>(null);
  const mapCamera = useAppStore((s) => s.mapCamera);
  const mapLayer = useAppStore((s) => s.mapLayer);
  const [tileStats, setTileStats] = useState<{ tileCount: number; estimatedMb: number }>({
    tileCount: 0,
    estimatedMb: 0,
  });
  const [downloadingLabel, setDownloadingLabel] = useState<string | null>(null);
  const [dlProgress, setDlProgress] = useState<OfflineDownloadProgress | null>(null);

  const refreshStats = async () => {
    const [s, ts] = await Promise.all([getLocalStorageStats(), getOfflineTileCacheStats()]);
    setStats(s);
    setTileStats({ tileCount: ts.tileCount, estimatedMb: ts.estimatedMb });
  };

  const handleDownloadOfflineMap = async (label: string, urls: string[]) => {
    if (downloadingLabel) return;
    setDownloadingLabel(label);
    setDlProgress({ done: 0, total: urls.length, succeeded: 0, failed: 0 });
    try {
      const res = await downloadTilesToOfflineCache(urls, (p) => setDlProgress(p));
      setStatusMsg(
        `✅ 「${label}」离线地图已缓存 ${res.succeeded}/${res.total} 张瓦片，断网后可直接缩放浏览！`
      );
      await refreshStats();
    } finally {
      setDownloadingLabel(null);
      setDlProgress(null);
    }
  };

  const handleDownloadPreset = (region: OfflinePresetRegion) => {
    const urls = enumerateRegionTileUrls(
      region.center,
      region.radiusKm,
      region.layer,
      region.minZoom,
      region.maxZoom,
      200
    );
    handleDownloadOfflineMap(region.label, urls);
  };

  const handleDownloadCurrentViewport = () => {
    const urls = enumerateRegionTileUrls(mapCamera.center, 7, mapLayer, 11, 14, 180);
    handleDownloadOfflineMap('当前地图视野', urls);
  };

  useEffect(() => {
    refreshStats();
  }, []);

  const handleRetryWarmup = async () => {
    setWarming(true);
    try {
      const res = await retryOfflineWarmup();
      setStatusMsg(res.ok ? `✅ ${res.message}` : `⚠️ ${res.message}`);
      await refreshStats();
    } finally {
      setWarming(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await importJsonBackupPayload(JSON.parse(text));
      setStatusMsg(`✅ 已成功恢复 ${count} 条旅行数据（含行程、足迹与回忆锚点）！`);
      await refreshStats();
    } catch (err) {
      setStatusMsg(`❌ 导入失败：${(err as Error).message}`);
    }
  };

  const handleConfirmClear = async (key: ClearableModuleKey) => {
    const msg = await clearModuleData(key);
    setStatusMsg(`✅ ${msg}`);
    setConfirmKey(null);
    await refreshStats();
  };

  const swLabel =
    stats?.swStatus === 'active'
      ? '已就绪（离线秒开）'
      : stats?.swStatus === 'installing'
      ? '正在激活中'
      : stats?.swStatus === 'unregistered'
      ? '未注册（生产环境自动生效）'
      : '浏览器不支持';

  return (
    <div className="space-y-3.5 pb-6 text-xs">
      {statusMsg && (
        <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-950 font-medium leading-relaxed">
          {statusMsg}
        </div>
      )}

      {/* 1. 离线缓存状态与一键重试 */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            {isOffline ? (
              <WifiOff className="w-4 h-4 text-amber-600" />
            ) : (
              <Wifi className="w-4 h-4 text-emerald-600" />
            )}
            离线引擎与缓存状态
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              isOffline ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {isOffline ? '当前离线' : '网络在线'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
            <div className="text-slate-400">Service Worker</div>
            <div className="font-bold text-slate-800 mt-0.5">{swLabel}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-white border border-slate-200/80">
            <div className="text-slate-400">离线静态资源</div>
            <div className="font-bold text-slate-800 mt-0.5">
              {stats ? `${stats.cachedEntries} 项（${stats.cacheCount} 缓存库）` : '检测中...'}
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-white border border-slate-200/80 p-3 space-y-1.5 text-xs">
          <div className="font-bold text-[#1E3A4C]">离线可用清单（Offline Cache Manifest）</div>
          <ul className="space-y-1 text-slate-600 leading-relaxed">
            <li>✅ 离线可用：全部行程时间轴、上海/马来西亚/关西核验 POI 与轨交拓扑</li>
            <li>✅ 离线可用：生存卡签证与紧急电话、6 场景双语语音、电子票夹与行李清单</li>
            <li>✅ 离线可用：真实足迹记录、本地相册照片与上次缓存的汇率快照</li>
            <li>✅ 离线可用：已预下载区域的离线地图瓦片（当前已缓存 {tileStats.tileCount} 张 · 约 {tileStats.estimatedMb} MB）</li>
            <li>⚠️ 需联网刷新：首次查询的新区域实时天气与在线实时公交接口</li>
          </ul>
        </div>

        {/* 离线地图区域预下载器 */}
        <div className="rounded-xl bg-white border border-[var(--wf-glass-border)] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-[var(--wf-ink)]">离线地图包下载（断网照样看图缩放）</div>
              <div className="text-[11px] text-slate-500">
                已缓存 {tileStats.tileCount} 张地图瓦片（约 {tileStats.estimatedMb} MB）
              </div>
            </div>
            {tileStats.tileCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await clearOfflineTileCache();
                  setStatusMsg('✅ 已清空离线地图瓦片缓存');
                  await refreshStats();
                }}
                className="px-2 py-1 rounded-lg bg-rose-50 text-rose-700 text-[11px] font-bold"
              >
                清空瓦片
              </button>
            )}
          </div>

          {downloadingLabel && dlProgress && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--wf-primary)]">
                <span>正在缓存「{downloadingLabel}」离线地图...</span>
                <span className="tabular-nums-cn">
                  {dlProgress.done} / {dlProgress.total}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-[var(--wf-primary)] transition-all duration-150"
                  style={{
                    width: `${Math.round((dlProgress.done / Math.max(1, dlProgress.total)) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={Boolean(downloadingLabel) || isOffline}
            onClick={handleDownloadCurrentViewport}
            className="w-full py-2 rounded-xl bg-[var(--wf-primary)] text-white font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            一键缓存当前地图视野（周边 7km · 街道级）
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            {OFFLINE_PRESET_REGIONS.map((reg) => (
              <button
                key={reg.id}
                type="button"
                disabled={Boolean(downloadingLabel) || isOffline}
                onClick={() => handleDownloadPreset(reg)}
                className="p-2 rounded-xl bg-[var(--wf-surface-soft)] hover:bg-black/5 border border-[var(--wf-glass-border)] text-left disabled:opacity-50 transition"
              >
                <div className="font-bold text-[11px] text-[var(--wf-ink)]">{reg.label}</div>
                <div className="text-[10px] text-slate-500 truncate">{reg.subtitle}</div>
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={warming}
          onClick={handleRetryWarmup}
          className="w-full py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-bold flex items-center justify-center gap-1.5 disabled:opacity-60 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${warming ? 'animate-spin' : ''}`} />
          {warming ? '正在检查离线引擎并刷新缓存...' : '重新检测并预热离线缓存与汇率'}
        </button>
      </div>

      {/* 2. 本地优先隐私声明与全量 JSON 备份 */}
      <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            本地优先隐私与全量备份
          </div>
          {stats?.usageMb !== null && stats?.usageMb !== undefined && (
            <span className="text-[10px] text-slate-500 flex items-center gap-1">
              <HardDrive className="w-3 h-3" />
              已用 {stats.usageMb} MB
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          所有行程、离线票夹、真实足迹、GPS 定位记录、照片与 BYOK API 密钥均 100% 存储在您本机浏览器 IndexedDB / localStorage，零云端账号追踪，可随时一键导出或分模块彻底抹除。
        </p>

        {stats && (
          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-center">
              <div className="font-black text-slate-900">{stats.counts.trips}</div>
              <div className="text-[10px] text-slate-500">旅行档案</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-center">
              <div className="font-black text-slate-900">{stats.counts.footprints}</div>
              <div className="text-[10px] text-slate-500">真实足迹</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-center">
              <div className="font-black text-slate-900">{stats.counts.memoryAnchors}</div>
              <div className="text-[10px] text-slate-500">回忆锚点</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-center">
              <div className="font-black text-slate-900">{stats.counts.tickets}</div>
              <div className="text-[10px] text-slate-500">离线票据</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-center">
              <div className="font-black text-slate-900">{stats.counts.packingItems}</div>
              <div className="text-[10px] text-slate-500">行李项</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 text-center">
              <div className="font-black text-slate-900">{stats.counts.mediaAssets}</div>
              <div className="text-[10px] text-slate-500">本地影音</div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={async () => {
              await exportJsonBackupFile();
              setStatusMsg('✅ 已导出 V2 全量 JSON 备份（含回忆锚点与全部行程档案）！');
            }}
            className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center justify-center gap-1.5 transition"
          >
            <Download className="w-3.5 h-3.5" /> 导出全量 JSON
          </button>
          <label className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition">
            <Upload className="w-3.5 h-3.5" /> 导入恢复备份
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={handleImportFile}
            />
          </label>
        </div>

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
            管理 BYOK API 密钥与 GitHub Gist 云同步
          </button>
        )}
      </div>

      {/* 3. 分模块精细清理（防误删二次确认） */}
      <div className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2">
        <div className="font-bold text-slate-900 flex items-center gap-1.5">
          <Database className="w-4 h-4 text-rose-600" />
          分模块精细清理（互不影响）
        </div>
        <div className="space-y-1.5">
          {CLEAR_MODULES.map((m) => {
            const confirming = confirmKey === m.key;
            return (
              <div
                key={m.key}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-800">{m.label}</div>
                  <div className="text-[10px] text-slate-500">{m.desc}</div>
                </div>
                {confirming ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmKey(null)}
                      className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-600"
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmClear(m.key)}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold flex items-center gap-0.5"
                    >
                      <CheckCircle2 className="w-3 h-3" /> 确认
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmKey(m.key)}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-rose-600 font-semibold flex items-center gap-1 shrink-0 transition"
                  >
                    <Trash2 className="w-3 h-3" /> 清理
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
