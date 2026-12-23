import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Navigation,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useSettingsStore, type LlmProviderId } from '../../stores/useSettingsStore';
import {
  exportJsonBackupFile,
  importJsonBackupPayload,
  pullBackupFromGithubGist,
  pushBackupToGithubGist,
} from '../../db/backupSync';
import { ThemeSkinSwitcher } from '../common/ThemeSkinSwitcher';
import {
  testAmapApiKey,
  testHereApiKey,
  testLlmApiKey,
} from '../../services/realTransitApiService';

interface SettingsModalProps {
  onClose: () => void;
}

interface ProviderGuide {
  id: LlmProviderId;
  label: string;
  defaultModel: string;
  recommendedModels: string;
  freeTier: string;
  signupUrl: string;
  steps: string[];
}

const LLM_GUIDES: ProviderGuide[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek（国内直连推荐）',
    defaultModel: 'deepseek-chat',
    recommendedModels: 'deepseek-chat / deepseek-reasoner',
    freeTier: '新注册赠送免费额度，国内网络无需代理即可直连',
    signupUrl: 'https://platform.deepseek.com/api_keys',
    steps: [
      '打开 DeepSeek 开放平台（platform.deepseek.com）并登录账号。',
      '在左侧菜单点击「API keys」→「创建 API key」，输入名称（如行者图志）。',
      '复制生成的 sk-... 密钥粘贴到下方输入框，点击「测试连通性」即可生效。',
    ],
  },
  {
    id: 'qwen',
    label: '通义千问 Qwen（阿里云百炼）',
    defaultModel: 'qwen-plus',
    recommendedModels: 'qwen-turbo / qwen-plus / qwen-max',
    freeTier: '新用户开通百炼即送百万级免费 Token，国内直连极快',
    signupUrl: 'https://bailian.console.aliyun.com/?apiKey=1',
    steps: [
      '登录阿里云百炼控制台（bailian.console.aliyun.com）。',
      '点击右上角头像或左侧「API-KEY 管理」→「创建我的 API-KEY」。',
      '复制 sk-... 密钥填入下方，模型可填 qwen-plus 或更高级的 qwen-max。',
    ],
  },
  {
    id: 'zhipu',
    label: '智谱清言 GLM（国内免费 Flash）',
    defaultModel: 'glm-4-flash',
    recommendedModels: 'glm-4-flash（免费） / glm-4-plus',
    freeTier: 'glm-4-flash 长期免费调用，国内直连稳定',
    signupUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
    steps: [
      '访问智谱 AI 开放平台（open.bigmodel.cn）并完成手机号注册。',
      '进入右上角「API 密钥」页面，点击「添加新的 API Key」。',
      '复制完整密钥粘贴到下方，默认 glm-4-flash 即可零成本使用。',
    ],
  },
  {
    id: 'gemini',
    label: 'Google Gemini（AI Studio）',
    defaultModel: 'gemini-2.0-flash',
    recommendedModels: 'gemini-2.0-flash / gemini-2.5-pro',
    freeTier: 'Google AI Studio 提供慷慨免费额度（需可访问 Google 网络）',
    signupUrl: 'https://aistudio.google.com/apikey',
    steps: [
      '访问 Google AI Studio（aistudio.google.com/apikey）并登录 Google 账号。',
      '点击蓝色按钮「Create API key」创建新密钥。',
      '复制 AIza... 开头的密钥粘贴到下方，可在模型栏升级为 gemini-2.5-pro。',
    ],
  },
  {
    id: 'openai',
    label: 'OpenAI（GPT 系列）',
    defaultModel: 'gpt-4o-mini',
    recommendedModels: 'gpt-4o-mini / gpt-4o / o3-mini',
    freeTier: '按量付费（支持 GPT-4o / o3 系列高级模型）',
    signupUrl: 'https://platform.openai.com/api-keys',
    steps: [
      '登录 OpenAI Platform（platform.openai.com/api-keys）。',
      '点击「Create new secret key」，生成并复制 sk-... 密钥。',
      '粘贴到下方并填写想使用的模型名（如 gpt-4o）。',
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter（聚合 Claude / GPT / Gemini）',
    defaultModel: 'google/gemini-2.0-flash-001',
    recommendedModels: 'anthropic/claude-3.7-sonnet / openai/gpt-4o / deepseek/deepseek-r1',
    freeTier: '提供多款 :free 免费模型，也可一键切换全球顶级旗舰模型',
    signupUrl: 'https://openrouter.ai/keys',
    steps: [
      '打开 OpenRouter（openrouter.ai/keys）登录账号。',
      '点击「Create Key」生成 sk-or-... 密钥并复制。',
      '粘贴到下方，在模型栏填入任意 OpenRouter 模型 ID（如 anthropic/claude-3.7-sonnet）。',
    ],
  },
  {
    id: 'custom',
    label: '自定义 / 学校与机构 API Key（OpenAI 兼容）',
    defaultModel: 'gpt-4o-mini',
    recommendedModels: '任意兼容 /v1/chat/completions 的模型 ID',
    freeTier: '支持私有中转站、硅基流动、Ollama 局域网模型等',
    signupUrl: 'https://cloud.siliconflow.cn/account/ak',
    steps: [
      '从你的模型服务商处获取「接口地址（Base URL）」与「API Key」。',
      '在下方填写完整的 Chat Completions 地址（通常以 /v1/chat/completions 结尾）。',
      '填写对应模型名称与 Key，点击「测试连通性」验证即可。',
    ],
  },
];

const NAV_API_GUIDES = [
  {
    key: 'amap' as const,
    name: '高德地图 Web 服务 API（国内真实公交/地铁/打车推荐）',
    quota: '个人实名认证免费享 15 万次/月基础 LBS 路径规划额度',
    url: 'https://console.amap.com/dev/key/app',
    steps: [
      '打开高德开放平台控制台（lbs.amap.com）登录并完成个人开发者实名认证。',
      '进入「应用管理 → 我的应用」点击「创建新应用」，再点击「添加 Key」。',
      '服务平台务必勾选「Web 服务」（注意不是 Web端 JS API），生成后复制 32 位 Key 粘贴至下方。',
    ],
  },
  {
    key: 'here' as const,
    name: 'HERE Routing & Transit API（海外真实公交/地铁/路况推荐）',
    quota: '常规路由 3 万次/月免费，实时路况 5 千次/月免费，支持浏览器直连',
    url: 'https://platform.here.com/',
    steps: [
      '打开 HERE Platform（platform.here.com）免费注册开发者账号。',
      '进入「Access Manager → Apps」新建 App，在 API Keys 栏点击「Create API key」。',
      '复制生成的 API Key 粘贴到下方，海外（日本/马来西亚/欧美）出行优选将自动升级为实时公交与路况。',
    ],
  },
  {
    key: 'google' as const,
    name: 'Google Maps API（可选全球高精度增强）',
    quota: '每月每项 Essentials SKU 享 1 万次免费额度（需绑定结算账号）',
    url: 'https://console.cloud.google.com/google/maps-apis/credentials',
    steps: [
      '打开 Google Cloud Console，新建项目并启用 Maps JavaScript API 与 Directions/Routes API。',
      '在「凭据」页面点击「创建凭据 → API 密钥」，并建议设置 HTTP 来源白名单保护。',
      '复制 AIza... 密钥粘贴至下方即可启用。',
    ],
  },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const { settings, updateSettings } = useSettingsStore();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [testingKey, setTestingKey] = useState<'llm' | 'amap' | 'here' | null>(null);
  const [showLlmGuide, setShowLlmGuide] = useState(false);
  const [openNavGuide, setOpenNavGuide] = useState<'amap' | 'here' | 'google' | null>(null);

  const activeLlmGuide =
    LLM_GUIDES.find((g) => g.id === settings.llmProvider) ?? LLM_GUIDES[0];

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

  const handleTestLlm = async () => {
    setTestingKey('llm');
    const res = await testLlmApiKey(
      settings.llmProvider,
      settings.llmApiKey,
      settings.llmModel,
      settings.llmBaseUrl,
      settings.llmAuthHeader || 'bearer'
    );
    setStatusMsg(res.ok ? `✅ ${res.message}` : `⚠️ ${res.message}`);
    setTestingKey(null);
  };

  const handleTestAmap = async () => {
    setTestingKey('amap');
    const res = await testAmapApiKey(settings.amapApiKey);
    setStatusMsg(res.ok ? `✅ ${res.message}` : `⚠️ ${res.message}`);
    setTestingKey(null);
  };

  const handleTestHere = async () => {
    setTestingKey('here');
    const res = await testHereApiKey(settings.hereApiKey);
    setStatusMsg(res.ok ? `✅ ${res.message}` : `⚠️ ${res.message}`);
    setTestingKey(null);
  };

  return (
    <div className="fixed inset-0 z-[950] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-xl bg-[var(--wf-bg)] rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden border border-[var(--wf-glass-border)]">
        <div className="px-5 py-4 border-b border-[var(--wf-glass-border)] wf-mountain-header flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[var(--wf-primary)] text-white flex items-center justify-center shadow-sm">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif-cn text-[16px] font-bold text-[var(--wf-ink)]">
                皮肤主题 · API 获取指南与云同步
              </h3>
              <p className="text-[11px] text-slate-500">
                所有 API Key 仅保存在本机浏览器 localStorage，绝不上传第三方服务器
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl hover:bg-black/5 text-slate-500 flex items-center justify-center"
            aria-label="关闭设置"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {statusMsg && (
            <div className="p-3 rounded-2xl bg-white border border-[var(--wf-primary)]/25 text-slate-900 font-medium shadow-sm flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--wf-primary)] shrink-0 mt-0.5" />
              <span>{statusMsg}</span>
            </div>
          )}

          {/* 1. 三套新中式皮肤即时切换 */}
          <div className="p-3.5 rounded-2xl bg-white/90 border border-[var(--wf-glass-border)]">
            <ThemeSkinSwitcher />
          </div>

          {/* 2. AI 智能规划大模型 + 详细获取指南 */}
          <div className="p-4 rounded-2xl bg-white/90 border border-[var(--wf-glass-border)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-[13px] text-[var(--wf-ink)] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--wf-seal)]" />
                AI 智能规划大模型（选填 · 留空用内置免费引擎）
              </div>
              <button
                type="button"
                onClick={() => setShowLlmGuide((v) => !v)}
                className="px-2.5 py-1 rounded-full bg-[var(--wf-surface-soft)] text-[var(--wf-primary)] text-[11px] font-bold flex items-center gap-1"
              >
                <BookOpen className="w-3 h-3" />
                如何获取 API
                {showLlmGuide ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={settings.llmProvider}
                onChange={(e) => {
                  const p = e.target.value as LlmProviderId;
                  const found = LLM_GUIDES.find((g) => g.id === p);
                  updateSettings({
                    llmProvider: p,
                    llmModel: found?.defaultModel || 'deepseek-chat',
                  });
                }}
                className="px-3 py-2 rounded-xl bg-[var(--wf-bg)] border border-slate-200 font-semibold text-slate-800"
              >
                {LLM_GUIDES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
              <input
                value={settings.llmModel}
                onChange={(e) => updateSettings({ llmModel: e.target.value })}
                placeholder={`模型 ID（如 ${activeLlmGuide.defaultModel}）`}
                className="px-3 py-2 rounded-xl bg-[var(--wf-bg)] border border-slate-200 font-mono text-slate-800"
              />
            </div>

            {settings.llmProvider === 'custom' && (
              <div className="space-y-2 p-3 rounded-xl bg-[var(--wf-surface-soft)] border border-[var(--wf-glass-border)]">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="font-bold text-[var(--wf-ink)]">快捷模板：</span>
                  {[
                    { label: '学校/机构 OneAPI', url: 'https://your-campus-api.edu.cn/v1', model: 'gpt-4o-mini' },
                    { label: '硅基流动 SiliconFlow', url: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-72B-Instruct' },
                    { label: 'Groq 免费极速', url: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => updateSettings({ llmBaseUrl: preset.url, llmModel: preset.model })}
                      className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-[var(--wf-primary)] font-semibold"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <input
                  value={settings.llmBaseUrl}
                  onChange={(e) => updateSettings({ llmBaseUrl: e.target.value })}
                  placeholder="接口 Base URL（填 .../v1 或 .../v1/chat/completions 均可自动识别）"
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 font-mono text-slate-800"
                />
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-slate-600 font-semibold shrink-0">鉴权请求头：</span>
                  <select
                    value={settings.llmAuthHeader || 'bearer'}
                    onChange={(e) =>
                      updateSettings({ llmAuthHeader: e.target.value as 'bearer' | 'x-api-key' })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 font-mono text-slate-800"
                  >
                    <option value="bearer">Authorization: Bearer（99% 通用默认）</option>
                    <option value="x-api-key">x-api-key（部分机构网关专用）</option>
                  </select>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="password"
                value={settings.llmApiKey}
                onChange={(e) => updateSettings({ llmApiKey: e.target.value })}
                placeholder="粘贴大模型 API Key（仅存本机）"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--wf-bg)] border border-slate-200"
              />
              <button
                type="button"
                disabled={testingKey === 'llm'}
                onClick={handleTestLlm}
                className="px-3 py-2 rounded-xl bg-[var(--wf-primary)] text-white font-bold shrink-0 flex items-center gap-1 disabled:opacity-60"
              >
                {testingKey === 'llm' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                测试连通
              </button>
            </div>

            <div className="text-[11px] text-slate-500">
              推荐可填模型：<span className="font-mono text-slate-700">{activeLlmGuide.recommendedModels}</span>
            </div>

            {showLlmGuide && (
              <div className="p-3 rounded-xl bg-[var(--wf-surface-soft)] border border-[var(--wf-glass-border)] space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--wf-ink)]">
                    《{activeLlmGuide.label} · 3 步获取指南》
                  </span>
                  <a
                    href={activeLlmGuide.signupUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--wf-primary)] font-bold underline"
                  >
                    前往官网申请 <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="text-emerald-800 bg-emerald-50 border border-emerald-200/70 rounded-lg px-2.5 py-1">
                  免费额度：{activeLlmGuide.freeTier}
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-700 leading-relaxed">
                  {activeLlmGuide.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          {/* 3. 真实出行导航 API（升级「出行优选」为真实公交/地铁/路况导航） */}
          <div className="p-4 rounded-2xl bg-white/90 border border-[var(--wf-glass-border)] space-y-3">
            <div>
              <div className="font-bold text-[13px] text-[var(--wf-ink)] flex items-center gap-1.5">
                <Navigation className="w-4 h-4 text-[var(--wf-accent)]" />
                真实出行导航 API（解锁「出行优选」实时公交/地铁/打车）
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                留空时默认使用免费 OSRM 路网 + 内置四城轨交拓扑；填入以下任意免费 Key 后自动升级为实时导航。
              </p>
            </div>

            {/* 高德 Web 服务 Key */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">1. 高德 Web 服务 Key（中国大陆首选）</span>
                <button
                  type="button"
                  onClick={() => setOpenNavGuide((g) => (g === 'amap' ? null : 'amap'))}
                  className="text-[11px] font-bold text-[var(--wf-primary)] flex items-center gap-0.5"
                >
                  <BookOpen className="w-3 h-3" /> 获取指南
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={settings.amapApiKey}
                  onChange={(e) => updateSettings({ amapApiKey: e.target.value })}
                  placeholder="粘贴高德 Web 服务 Key（32位）"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--wf-bg)] border border-slate-200"
                />
                <button
                  type="button"
                  disabled={testingKey === 'amap'}
                  onClick={handleTestAmap}
                  className="px-3 py-2 rounded-xl bg-[var(--wf-primary)] text-white font-bold shrink-0 flex items-center gap-1 disabled:opacity-60"
                >
                  {testingKey === 'amap' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  测试
                </button>
              </div>
            </div>

            {/* HERE API Key */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">2. HERE API Key（海外真实公交/路况首选）</span>
                <button
                  type="button"
                  onClick={() => setOpenNavGuide((g) => (g === 'here' ? null : 'here'))}
                  className="text-[11px] font-bold text-[var(--wf-primary)] flex items-center gap-0.5"
                >
                  <BookOpen className="w-3 h-3" /> 获取指南
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={settings.hereApiKey}
                  onChange={(e) => updateSettings({ hereApiKey: e.target.value })}
                  placeholder="粘贴 HERE Routing & Transit API Key"
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--wf-bg)] border border-slate-200"
                />
                <button
                  type="button"
                  disabled={testingKey === 'here'}
                  onClick={handleTestHere}
                  className="px-3 py-2 rounded-xl bg-[var(--wf-primary)] text-white font-bold shrink-0 flex items-center gap-1 disabled:opacity-60"
                >
                  {testingKey === 'here' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  测试
                </button>
              </div>
            </div>

            {/* Google Maps API Key */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">3. Google Maps API Key（海外可选增强）</span>
                <button
                  type="button"
                  onClick={() => setOpenNavGuide((g) => (g === 'google' ? null : 'google'))}
                  className="text-[11px] font-bold text-[var(--wf-primary)] flex items-center gap-0.5"
                >
                  <BookOpen className="w-3 h-3" /> 获取指南
                </button>
              </div>
              <input
                type="password"
                value={settings.googleMapsApiKey}
                onChange={(e) => updateSettings({ googleMapsApiKey: e.target.value })}
                placeholder="Google Maps API Key（选填）"
                className="w-full px-3 py-2 rounded-xl bg-[var(--wf-bg)] border border-slate-200"
              />
            </div>

            {openNavGuide && (() => {
              const g = NAV_API_GUIDES.find((x) => x.key === openNavGuide)!;
              return (
                <div className="p-3 rounded-xl bg-[var(--wf-surface-soft)] border border-[var(--wf-glass-border)] space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--wf-ink)]">{g.name}</span>
                    <a
                      href={g.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[var(--wf-primary)] font-bold underline shrink-0"
                    >
                      去申请 <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="text-emerald-800 bg-emerald-50 border border-emerald-200/70 rounded-lg px-2.5 py-1">
                    免费额度：{g.quota}
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-slate-700 leading-relaxed">
                    {g.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                </div>
              );
            })()}
          </div>

          {/* 4. 本地 JSON 备份与 GitHub Gist 免费云同步（保留全部原有功能） */}
          <div className="p-4 rounded-2xl bg-white/90 border border-[var(--wf-glass-border)] space-y-3">
            <h4 className="font-bold text-[13px] text-[var(--wf-ink)] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              零成本跨设备备份与 GitHub Gist 云同步
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  await exportJsonBackupFile();
                  setStatusMsg('✅ 已导出全量 JSON 备份文件！');
                }}
                className="py-2.5 px-3 rounded-xl bg-[var(--wf-primary)] text-white font-bold flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> 导出 JSON 备份
              </button>
              <label className="py-2.5 px-3 rounded-xl bg-[var(--wf-surface-soft)] hover:bg-black/5 text-slate-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> 导入恢复备份
                <input type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
              </label>
            </div>

            <div className="pt-2 border-t border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-600">
                <span className="font-bold text-slate-800">GitHub 私人 Gist 同步</span>
                <a
                  href="https://github.com/settings/tokens/new?scopes=gist&description=WayfarerAtlas"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--wf-primary)] font-bold underline inline-flex items-center gap-0.5"
                >
                  获取 Gist Token <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <input
                type="password"
                value={settings.githubGistToken}
                onChange={(e) => updateSettings({ githubGistToken: e.target.value })}
                placeholder="GitHub Personal Access Token（仅需勾选 gist 权限）"
                className="w-full px-3 py-2 rounded-xl bg-[var(--wf-bg)] border border-slate-200"
              />
              <input
                value={settings.githubGistId}
                onChange={(e) => updateSettings({ githubGistId: e.target.value })}
                placeholder="Gist ID（首次上传自动生成，另一台设备粘贴即可）"
                className="w-full px-3 py-2 rounded-xl bg-[var(--wf-bg)] border border-slate-200 font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePushGist}
                  className="py-2 rounded-xl bg-[var(--wf-accent)] text-white font-bold flex items-center justify-center gap-1 disabled:opacity-50"
                >
                  <CloudUpload className="w-3.5 h-3.5" /> 上传至云端 Gist
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePullGist}
                  className="py-2 rounded-xl bg-white border border-[var(--wf-primary)]/30 text-[var(--wf-primary)] font-bold flex items-center justify-center gap-1 disabled:opacity-50"
                >
                  <CloudDownload className="w-3.5 h-3.5" /> 从 Gist 拉取同步
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
