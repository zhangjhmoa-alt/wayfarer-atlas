import html2canvas from 'html2canvas';
import { db } from '../db/schema';
import { blobToDataUrl } from '../db/mediaStorage';
import type { ExpenseEntry, FootprintRecord, Trip } from '../types';
import { formatMoney } from './freeApi';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportTimelinePng(element: HTMLElement, filename: string): Promise<void> {
  const canvas = await html2canvas(element, {
    scale: 2,
    backgroundColor: '#f8fafc',
    useCORS: true,
    logging: false,
  });
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) triggerDownload(blob, filename);
      resolve();
    }, 'image/png');
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function exportStandaloneHtmlJournal(
  trip: Trip,
  footprints: FootprintRecord[],
  expenses: ExpenseEntry[]
): Promise<void> {
  const totalCny = expenses.reduce((sum, e) => sum + e.cnyEquivalent, 0);
  const perPersonCny = Math.round(totalCny / Math.max(1, trip.travelers));
  const sorted = [...footprints].sort((a, b) => a.timestamp - b.timestamp);

  const mediaMap = new Map<string, string[]>();
  for (const fp of sorted) {
    if (fp.mediaIds.length === 0) continue;
    const assets = await db.mediaAssets.where('id').anyOf(fp.mediaIds).toArray();
    const urls: string[] = [];
    for (const a of assets) {
      urls.push(await blobToDataUrl(a.thumbnailBlob));
    }
    mediaMap.set(fp.id, urls);
  }

  const cardsHtml = sorted
    .map((fp, idx) => {
      const verdictBadge =
        fp.verdict === 'red_list'
          ? '<span class="badge red">红榜强推</span>'
          : fp.verdict === 'black_list'
          ? '<span class="badge black">黑榜避雷</span>'
          : '<span class="badge neutral">实录打卡</span>';
      const thumbs = (mediaMap.get(fp.id) ?? [])
        .map((src) => `<img src="${src}" class="thumb" alt="photo" />`)
        .join('');
      const spendStr = fp.actualSpend
        ? `<span class="spend">${escapeHtml(formatMoney(fp.actualSpend.amount, fp.actualSpend.currency))}</span>`
        : '';
      const dishesStr =
        fp.orderedDishes && fp.orderedDishes.length > 0
          ? `<div class="dishes">实点菜品：${escapeHtml(fp.orderedDishes.join(' · '))}</div>`
          : '';
      const stars = fp.personalRating ? '★'.repeat(fp.personalRating) : '';

      return `
      <article class="card">
        <div class="card-head">
          <div>
            <span class="step">#${idx + 1} · Day ${fp.dayIndex + 1}</span>
            <h3>${escapeHtml(fp.title)}</h3>
          </div>
          ${verdictBadge}
        </div>
        <div class="meta">
          <span>${new Date(fp.timestamp).toLocaleString('zh-CN')}</span>
          <span class="stars">${stars}</span>
          ${spendStr}
        </div>
        ${dishesStr}
        <p class="comment">${escapeHtml(fp.comment || '已打卡记录')}</p>
        ${thumbs ? `<div class="gallery">${thumbs}</div>` : ''}
      </article>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(trip.title)} · Wayfarer Atlas 游记纪念册</title>
<style>
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", sans-serif; background: #f1f5f9; color: #0f172a; line-height: 1.6; }
  .wrap { max-width: 760px; margin: 0 auto; padding: 28px 18px 60px; }
  .hero { background: linear-gradient(135deg, #0f172a, #312e81); color: #fff; padding: 28px; border-radius: 24px; margin-bottom: 24px; }
  .hero h1 { margin: 6px 0 8px; font-size: 24px; }
  .hero .sub { opacity: .82; font-size: 13px; }
  .kpi { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 18px; }
  .kpi div { background: rgba(255,255,255,.12); padding: 12px; border-radius: 14px; }
  .kpi b { display: block; font-size: 18px; margin-top: 2px; }
  .card { background: #fff; border-radius: 20px; padding: 18px; margin-bottom: 14px; box-shadow: 0 4px 14px rgba(15,23,42,.06); border: 1px solid #e2e8f0; }
  .card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
  .card-head h3 { margin: 2px 0 0; font-size: 16px; }
  .step { font-size: 11px; color: #4f46e5; font-weight: 700; }
  .badge { font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 999px; white-space: nowrap; }
  .badge.red { background: #dcfce7; color: #166534; }
  .badge.black { background: #fee2e2; color: #991b1b; }
  .badge.neutral { background: #e2e8f0; color: #334155; }
  .meta { display: flex; flex-wrap: wrap; gap: 12px; font-size: 12px; color: #64748b; margin: 8px 0; }
  .stars { color: #f59e0b; letter-spacing: 1px; }
  .spend { color: #059669; font-weight: 700; }
  .dishes { font-size: 12px; background: #fff7ed; color: #9a3412; padding: 6px 10px; border-radius: 10px; margin-bottom: 8px; }
  .comment { margin: 6px 0 0; font-size: 14px; color: #334155; }
  .gallery { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; }
  .thumb { width: 100%; height: 110px; object-fit: cover; border-radius: 12px; }
  footer { text-align: center; font-size: 12px; color: #94a3b8; margin-top: 28px; }
</style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <div class="sub">WAYFARER ATLAS · 真实旅行足迹纪念册</div>
      <h1>${escapeHtml(trip.title)}</h1>
      <div class="sub">${escapeHtml(trip.startDate)} 至 ${escapeHtml(trip.endDate)} · ${trip.travelers} 人同行</div>
      <div class="kpi">
        <div><span>真实打卡</span><b>${sorted.length} 站</b></div>
        <div><span>总支出折合</span><b>¥${totalCny.toLocaleString()}</b></div>
        <div><span>人均花销</span><b>¥${perPersonCny.toLocaleString()}</b></div>
      </div>
    </header>
    ${cardsHtml || '<p>暂无足迹记录。</p>'}
    <footer>由 Wayfarer Atlas（行者图志）离线生成 · 支持永久本地保存</footer>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `${trip.title.replace(/[\/:*?"<>|]/g, '_')}_游记纪念册.html`);
}

