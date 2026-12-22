import React, { useState } from 'react';
import {
  CloudDownload,
  CloudUpload,
  Download,
  KeyRound,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import {
  exportJsonBackupFile,
  importJsonBackupPayload,
  pullBackupFromGithubGist,
  pushBackupToGithubGist,
} from '../../db/backupSync';

interface SettingsModalProps {
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const { settings, updateSettings } = useSettingsStore();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await importJsonBackupPayload(JSON.parse(text));
      setStatusMsg(`✅ 成功导入并恢复 ${count} 条旅行数据！`);
    } catch (err) {
      setStatusMsg(`❌ 导入失败：${(err as Error).message}`);
    }
  };

  const handlePushGist = async () => {
    if (!settings.githubGistToken.trim()) {
      setStatusMsg('请先填入 GitHub Personal Access Token（勾选 gist 权限）');
      return;
    }
    setBusy(true);
    try {
      const res = await pushBackupToGithubGist(settings.githubGistToken, settings.githubGistId);
      updateSettings({ githubGistId: res.gistId });
      setStatusMsg(`✅ 已同步至私人 GitHub Gist（ID: ${res.gistId}），在另一台设备填入相同 Token 和 ID 即可拉取！`);
    } catch (err) {
      setStatusMsg(`❌ ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const handlePullGist = async () => {
    if (!settings.githubGistToken.trim() || !settings.githubGistId.trim()) {
      setStatusMsg('请先填写 GitHub Token 与 Gist ID');
      return;
    }
    setBusy(true);
    try {
      const count = await pullBackupFromGithubGist(settings.githubGistToken, settings.githubGistId);
      setStatusMsg(`✅ 已从 GitHub Gist 拉取并合并 ${count} 条数据！`);
    } catch (err) {
      setStatusMsg(`❌ ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[950] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-indigo-600" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">BYOK 设置中心与跨设备同步</h3>
              <p className="text-[11px] text-slate-500">所有 Key 仅存本机浏览器 localStorage，永不上传第三方服务器</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {statusMsg && (
            <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-900 font-medium">
              {statusMsg}
            </div>
          )}

          {/* 1. 本地 JSON 备份（iPhone / iPad AirDrop 0 成本互传） */}
          <div className="space-y-2">
            <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              零成本跨设备备份（推荐 iPhone ↔ iPad AirDrop 互传）
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={async () => {
                  await exportJsonBackupFile();
                  setStatusMsg('✅ 已导出全量 JSON 备份文件！');
                }}
                className="py-2.5 px-3 rounded-xl bg-slate-900 text-white font-bold flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> 导出 JSON 备份
              </button>
              <label className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> 导入恢复备份
                <input type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
              </label>
            </div>
          </div>

          {/* 2. GitHub Gist 免费云同步 */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="font-bold text-slate-800">GitHub 私人 Gist 免费云同步（0 成本）</div>
            <input
              type="password"
              value={settings.githubGistToken}
              onChange={(e) => updateSettings({ githubGistToken: e.target.value })}
              placeholder="GitHub Personal Access Token（仅需 gist 权限）"
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
            />
            <input
              value={settings.githubGistId}
              onChange={(e) => updateSettings({ githubGistId: e.target.value })}
              placeholder="Gist ID（首次上传自动生成，另一台设备粘贴即可）"
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-mono"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={busy}
                onClick={handlePushGist}
                className="py-2 rounded-xl bg-indigo-600 text-white font-bold flex items-center justify-center gap-1 disabled:opacity-50"
              >
                <CloudUpload className="w-3.5 h-3.5" /> 上传至云端 Gist
              </button>
              <button
                disabled={busy}
                onClick={handlePullGist}
                className="py-2 rounded-xl bg-white border border-indigo-300 text-indigo-700 font-bold flex items-center justify-center gap-1 disabled:opacity-50"
              >
                <CloudDownload className="w-3.5 h-3.5" /> 从 Gist 拉取同步
              </button>
            </div>
          </div>

          {/* 3. BYOK 大模型 API（驱动模式 A 真 AI 规划） */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="font-bold text-slate-800">AI 智能规划大模型（选填 · 留空则用内置 0 成本引擎）</div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={settings.llmProvider}
                onChange={(e) => {
                  const p = e.target.value as 'gemini' | 'openai' | 'deepseek';
                  const defaultModel =
                    p === 'gemini' ? 'gemini-2.0-flash' : p === 'deepseek' ? 'deepseek-chat' : 'gpt-4o-mini';
                  updateSettings({ llmProvider: p, llmModel: defaultModel });
                }}
                className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 font-semibold"
              >
                <option value="gemini">Google Gemini（免费层）</option>
                <option value="deepseek">DeepSeek</option>
                <option value="openai">OpenAI</option>
              </select>
              <input
                value={settings.llmModel}
                onChange={(e) => updateSettings({ llmModel: e.target.value })}
                placeholder="模型名"
                className="px-2.5 py-2 rounded-xl bg-white border border-slate-200 font-mono"
              />
            </div>
            <input
              type="password"
              value={settings.llmApiKey}
              onChange={(e) => updateSettings({ llmApiKey: e.target.value })}
              placeholder="粘贴对应 API Key（仅存本机）"
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
            />
          </div>

          {/* 4. BYOK 地图与 Supabase 预留 */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="font-bold text-slate-800">可选增强 API（留空完全不影响免费使用）</div>
            <input
              type="password"
              value={settings.googleMapsApiKey}
              onChange={(e) => updateSettings({ googleMapsApiKey: e.target.value })}
              placeholder="Google Maps API Key（选填）"
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
            />
            <input
              type="password"
              value={settings.amapApiKey}
              onChange={(e) => updateSettings({ amapApiKey: e.target.value })}
              placeholder="高德地图 API Key（选填）"
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={settings.supabaseUrl}
                onChange={(e) => updateSettings({ supabaseUrl: e.target.value })}
                placeholder="Supabase URL（选填）"
                className="px-2.5 py-2 rounded-xl bg-white border border-slate-200"
              />
              <input
                type="password"
                value={settings.supabaseAnonKey}
                onChange={(e) => updateSettings({ supabaseAnonKey: e.target.value })}
                placeholder="Supabase Anon Key"
                className="px-2.5 py-2 rounded-xl bg-white border border-slate-200"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
