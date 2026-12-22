import React, { useState } from 'react';
import { ExternalLink, Flame, Plus, Utensils, Users, ShieldCheck } from 'lucide-react';
import type { POI, SocialPostCard } from '../../types';
import { db } from '../../db/schema';
import { formatMoney } from '../../services/freeApi';
import { buildFoodLinks } from '../../services/deepLinks';
import { useAppStore } from '../../stores/useAppStore';

interface FoodCrossRatingProps {
  poi: POI;
  jpyToCny: number;
}

export const FoodCrossRating: React.FC<FoodCrossRatingProps> = ({ poi, jpyToCny }) => {
  const food = poi.foodInfo;
  const openExternalPreview = useAppStore((s) => s.openExternalPreview);
  const [addingPost, setAddingPost] = useState(false);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [summary, setSummary] = useState('');
  const [url, setUrl] = useState('');

  if (!food) return null;

  const localScores = poi.ratings.filter((r) => r.isLocalBias);
  const touristScores = poi.ratings.filter((r) => !r.isLocalBias);
  const isDualHigh = localScores.length > 0 && touristScores.length > 0;
  const links = buildFoodLinks(poi.name, poi.city, food.reservationUrl);

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const newPost: SocialPostCard = {
      id: `post-${Date.now()}`,
      platform: 'xiaohongshu',
      title: title.trim(),
      author: author.trim() || '@我的种草笔记',
      summary: summary.trim() || '站内手动收录的美食攻略卡片',
      recommendReason: '个人收藏备选',
      originalUrl:
        url.trim() ||
        `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(`${poi.city} ${poi.name.zh}`)}`,
      likesText: '已收录',
    };
    await db.pois.update(poi.id, {
      foodInfo: {
        ...food,
        socialPosts: [newPost, ...food.socialPosts],
      },
    });
    setTitle('');
    setAuthor('');
    setSummary('');
    setUrl('');
    setAddingPost(false);
  };

  return (
    <div className="space-y-4">
      {/* 跨平台交叉评分（防网红滤镜） */}
      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            本地人榜单 vs 游客种草交叉校验
          </span>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
            {isDualHigh ? '双高口碑 · 零滤镜' : '单维度参考'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="p-2.5 rounded-xl bg-white border border-emerald-200/70">
            <div className="text-[11px] font-bold text-emerald-700 mb-1">本地人/权威榜单</div>
            {localScores.length > 0 ? (
              localScores.map((s, idx) => (
                <div key={idx} className="text-xs text-slate-700">
                  • {s.label} {s.badge ? `(${s.badge})` : ''}
                </div>
              ))
            ) : (
              <div className="text-xs text-slate-400">暂无权威榜单记录</div>
            )}
          </div>
          <div className="p-2.5 rounded-xl bg-white border border-rose-200/70">
            <div className="text-[11px] font-bold text-rose-700 mb-1">游客种草热度</div>
            {touristScores.length > 0 ? (
              touristScores.map((s, idx) => (
                <div key={idx} className="text-xs text-slate-700">
                  • {s.label} {s.badge ? `(${s.badge})` : ''}
                </div>
              ))
            ) : (
              <div className="text-xs text-slate-400">小众宝藏 · 游客少</div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
          <span>
            人均：<strong>{formatMoney(food.avgCostPerPerson.amount, food.avgCostPerPerson.currency)}</strong>
            <span className="text-slate-400 ml-1">
              (约 ¥{Math.round(food.avgCostPerPerson.amount * jpyToCny)} CNY)
            </span>
          </span>
          <span className="flex items-center gap-1 text-amber-700 font-medium">
            <Users className="w-3.5 h-3.5" />
            均排队 {food.avgQueueMinutes} 分钟
          </span>
        </div>
      </div>

      {/* 招牌菜谱 */}
      <div>
        <h3 className="text-xs font-bold text-slate-500 uppercase mb-2 flex items-center gap-1">
          <Utensils className="w-3.5 h-3.5" /> 必点招牌菜谱
        </h3>
        <div className="space-y-1.5">
          {food.menu.map((item, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2"
            >
              <div>
                <div className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                  {item.isSignature && <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />}
                  {item.nameZh}
                </div>
                {item.nameLocal && <div className="text-[11px] text-slate-400">{item.nameLocal}</div>}
                {item.note && <div className="text-[11px] text-orange-600 mt-0.5">{item.note}</div>}
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-bold text-slate-900">
                  {formatMoney(item.price.amount, item.price.currency)}
                </div>
                <div className="text-[10px] text-slate-400">
                  ≈ ¥{Math.round(item.price.amount * jpyToCny)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 小红书 / 博主推荐帖子卡片 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-500 uppercase">小红书 / 博主口碑贴 ({food.socialPosts.length})</h3>
          <button
            onClick={() => setAddingPost((v) => !v)}
            className="text-xs font-semibold text-indigo-600 flex items-center gap-0.5"
          >
            <Plus className="w-3.5 h-3.5" /> 收录新帖
          </button>
        </div>

        {addingPost && (
          <form onSubmit={handleSavePost} className="p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-2">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="帖子标题（必填）"
              className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="博主名（如 @吃货日记）"
                className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
              />
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="原帖链接（选填）"
                className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
              />
            </div>
            <textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              rows={2}
              placeholder="推荐理由或必点菜摘要..."
              className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
            />
            <button
              type="submit"
              className="w-full py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
            >
              保存到本地攻略库
            </button>
          </form>
        )}

        {food.socialPosts.map((post) => (
          <a
            key={post.id}
            href={post.originalUrl}
            target="_blank"
            rel="noreferrer"
            className="block p-3 rounded-2xl bg-rose-50/50 hover:bg-rose-50 border border-rose-200/70 space-y-1 transition"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">{post.title}</span>
              <ExternalLink className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{post.summary}</p>
            <div className="flex items-center justify-between text-[11px] text-rose-700 pt-1">
              <span>{post.author} · {post.recommendReason}</span>
              {post.likesText && <span className="font-semibold">{post.likesText}</span>}
            </div>
          </a>
        ))}
      </div>

      {/* 预约/团购/外卖直达 */}
      <div>
        <h3 className="text-xs font-bold text-slate-500 uppercase mb-2">种草实评 / 外卖与团购直达</h3>
        <div className="flex flex-wrap gap-1.5">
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
              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 text-xs font-medium text-slate-700 flex items-center gap-1 transition"
            >
              {l.label}
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
