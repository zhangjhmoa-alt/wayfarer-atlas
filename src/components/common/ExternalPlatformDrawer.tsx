import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Globe,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useAppStore } from '../../stores/useAppStore';
import { db } from '../../db/schema';
import type { SocialPostCard } from '../../types';

/**
 * 明确禁止 iframe 跨域嵌入（X-Frame-Options / CSP）的主流外部平台白名单
 * 绝不显示报错白屏，而是呈现精致站内摘要卡 + 带参数一键直达 + 回传解析沉淀
 */
const IFRAME_BLOCKED_DOMAINS = [
  'xiaohongshu.com',
  'dianping.com',
  '12306.cn',
  'booking.com',
  'agoda.com',
  'trip.com',
  'ctrip.com',
  'airbnb.com',
  'uber.com',
  'ubereats.com',
  'grab.com',
  'grab.onelink.me',
  'diditaxi.com.cn',
  'amap.com',
  'google.com',
  'maps.apple.com',
  'klook.com',
  'kkday.com',
  'getyourguide.com',
  'tabelog.com',
  'skyscanner.com',
  'omio.com',
  'raileurope.com',
  'rome2rio.com',
  'deliveroo.co.uk',
  'lyft.com',
  'bolt.eu',
  'westjr.co.jp',
];

function isIframeBlocked(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return IFRAME_BLOCKED_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return true;
  }
}

export const ExternalPlatformDrawer: React.FC = () => {
  const { externalPreview, closeExternalPreview } = useAppStore();
  const [pasteText, setPasteText] = useState('');
  const [savedTip, setSavedTip] = useState('');
  const [forceIframe, setForceIframe] = useState(false);

  if (!externalPreview) return null;

  const blocked = isIframeBlocked(externalPreview.url) && !forceIframe;

  const handleParseAndSave = async () => {
    const raw = pasteText.trim();
    if (!raw) return;

    const urlMatch = raw.match(/https?:\/\/[^\s]+/i);
    const extractedUrl = urlMatch ? urlMatch[0] : externalPreview.url;
    const cleanText = raw.replace(/https?:\/\/[^\s]+/gi, '').trim();
    const lines = cleanText.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const title = (lines[0] || `${externalPreview.title} 笔记摘录`).slice(0, 48);
    const summary = lines.slice(1).join(' ').slice(0, 180) || cleanText.slice(0, 180) || '已从外部平台解析沉淀至本地攻略库';

    const targetPoiId = externalPreview.poiId;
    if (targetPoiId) {
      const poi = await db.pois.get(targetPoiId);
      if (poi) {
        const post: SocialPostCard = {
          id: `ext-${Date.now()}`,
          platform: externalPreview.url.includes('xiaohongshu') ? 'xiaohongshu' : 'blog',
          title,
          author: `@${externalPreview.title}`,
          summary,
          recommendReason: '站内粘贴解析沉淀',
          originalUrl: extractedUrl,
          likesText: '已收录',
        };
        if (poi.foodInfo) {
          await db.pois.update(poi.id, {
            foodInfo: {
              ...poi.foodInfo,
              socialPosts: [post, ...poi.foodInfo.socialPosts],
            },
          });
        } else {
          await db.pois.update(poi.id, {
            highlights: [`[外部收录] ${title}：${summary}`, ...poi.highlights],
          });
        }
      }
    }

    setSavedTip('已解析并沉淀至本地攻略库，离线也可随时查看！');
    setPasteText('');
    setTimeout(() => setSavedTip(''), 3500);
  };

  return (
    <div className="fixed inset-0 z-[950] flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl h-[82dvh] sm:h-[78dvh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden spring-transition">
        {/* 顶部工具栏 */}
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/90">
          <div className="min-w-0 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-zinc-900 text-white flex items-center justify-center shrink-0">
              <Globe className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                {externalPreview.title}
                {externalPreview.badge && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-semibold shrink-0">
                    {externalPreview.badge}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{externalPreview.url}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={externalPreview.url}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold flex items-center gap-1 transition"
            >
              直达
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              onClick={() => {
                setForceIframe(false);
                closeExternalPreview();
              }}
              className="p-2 rounded-xl hover:bg-slate-200/70 text-slate-500 transition"
              aria-label="关闭预览抽屉"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 主体区域：允许嵌入则直接 iframe；禁止嵌入则渲染精致摘要卡 + 粘贴回传解析 */}
        <div className="flex-1 overflow-y-auto">
          {!blocked ? (
            <div className="w-full h-full flex flex-col">
              <iframe
                src={externalPreview.url}
                title={externalPreview.title}
                className="w-full flex-1 border-0 bg-white"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              />
            </div>
          ) : (
            <div className="p-5 space-y-5">
              <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-50 to-blue-50/60 border border-slate-200 space-y-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-slate-900">
                      已为您自动带上精准参数（防白屏智能模式）
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <strong>{externalPreview.title}</strong> 出于安全策略禁止第三方网页 iframe 内嵌。我们已为您自动拼接好当前地点/坐标/日期参数，点击下方按钮即可一键唤起 App 或在新标签页直达，不会出现报错白屏。
                    </p>
                  </div>
                </div>

                {externalPreview.contextHint && (
                  <div className="px-3 py-2 rounded-xl bg-white border border-slate-200/80 text-xs text-slate-700">
                    <span className="text-slate-400">已携带参数：</span>
                    <span className="font-semibold text-slate-900">{externalPreview.contextHint}</span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={externalPreview.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 min-w-[180px] py-2.5 px-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
                  >
                    带参数一键唤起 {externalPreview.title}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    onClick={() => setForceIframe(true)}
                    className="px-3.5 py-2.5 rounded-2xl bg-white border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    仍尝试站内加载
                  </button>
                </div>
              </div>

              {/* 外部帖子/攻略一键粘贴回站内解析沉淀 */}
              <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <ClipboardPaste className="w-4 h-4 text-indigo-600" />
                    把外部帖子 / 链接粘贴回站内解析沉淀
                  </div>
                  <span className="text-[10px] text-slate-400 flex items-center gap-0.5">
                    <Sparkles className="w-3 h-3" /> 自动提取标题与链接
                  </span>
                </div>
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={3}
                  placeholder="在小红书 / 大众点评 / 官网复制分享口令或正文链接，粘贴到这里一键存入当前地点攻略库..."
                  className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    onClick={handleParseAndSave}
                    disabled={!pasteText.trim()}
                    className="px-4 py-2 rounded-xl bg-zinc-900 disabled:opacity-40 text-white text-xs font-semibold transition"
                  >
                    一键解析并存入本地攻略
                  </button>
                  {savedTip && (
                    <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      {savedTip}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
