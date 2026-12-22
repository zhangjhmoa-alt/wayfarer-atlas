import { db } from './schema';
import { getExchangeRateSnapshot } from '../services/exchangeRateService';

export interface WayfarerBackupPayload {
  version: 1 | 2;
  exportedAt: string;
  trips: unknown[];
  pois: unknown[];
  footprints: unknown[];
  expenses: unknown[];
  tickets: unknown[];
  packingItems: unknown[];
  survivalCards: unknown[];
  memoryAnchors?: unknown[];
}

export async function buildJsonBackupPayload(): Promise<WayfarerBackupPayload> {
  const [
    trips,
    pois,
    footprints,
    expenses,
    rawTickets,
    packingItems,
    survivalCards,
    memoryAnchors,
  ] = await Promise.all([
    db.trips.toArray(),
    db.pois.toArray(),
    db.footprints.toArray(),
    db.expenses.toArray(),
    db.tickets.toArray(),
    db.packingItems.toArray(),
    db.survivalCards.toArray(),
    db.memoryAnchors.toArray(),
  ]);

  // 电子票据去除二进制 Blob 以保持 JSON 轻量化可跨设备秒传
  const tickets = rawTickets.map(({ imageBlob: _omit, ...rest }) => rest);

  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    trips,
    pois,
    footprints,
    expenses,
    tickets,
    packingItems,
    survivalCards,
    memoryAnchors,
  };
}

export async function exportJsonBackupFile(): Promise<void> {
  const payload = await buildJsonBackupPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `wayfarer-atlas-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function importJsonBackupPayload(payload: WayfarerBackupPayload): Promise<number> {
  if (!payload || (payload.version !== 1 && payload.version !== 2)) {
    throw new Error('无效的 Wayfarer Atlas 备份文件格式');
  }
  let count = 0;
  await db.transaction(
    'rw',
    [
      db.trips,
      db.pois,
      db.footprints,
      db.expenses,
      db.tickets,
      db.packingItems,
      db.survivalCards,
      db.memoryAnchors,
    ],
    async () => {
      if (Array.isArray(payload.pois) && payload.pois.length) {
        await db.pois.bulkPut(payload.pois as any);
        count += payload.pois.length;
      }
      if (Array.isArray(payload.trips) && payload.trips.length) {
        await db.trips.bulkPut(payload.trips as any);
        count += payload.trips.length;
      }
      if (Array.isArray(payload.footprints) && payload.footprints.length) {
        await db.footprints.bulkPut(payload.footprints as any);
        count += payload.footprints.length;
      }
      if (Array.isArray(payload.expenses) && payload.expenses.length) {
        await db.expenses.bulkPut(payload.expenses as any);
        count += payload.expenses.length;
      }
      if (Array.isArray(payload.tickets) && payload.tickets.length) {
        await db.tickets.bulkPut(payload.tickets as any);
        count += payload.tickets.length;
      }
      if (Array.isArray(payload.packingItems) && payload.packingItems.length) {
        await db.packingItems.bulkPut(payload.packingItems as any);
        count += payload.packingItems.length;
      }
      if (Array.isArray(payload.survivalCards) && payload.survivalCards.length) {
        await db.survivalCards.bulkPut(payload.survivalCards as any);
        count += payload.survivalCards.length;
      }
      if (Array.isArray(payload.memoryAnchors) && payload.memoryAnchors.length) {
        await db.memoryAnchors.bulkPut(payload.memoryAnchors as any);
        count += payload.memoryAnchors.length;
      }
    }
  );
  return count;
}

export async function pushBackupToGithubGist(
  token: string,
  existingGistId?: string
): Promise<{ gistId: string; htmlUrl: string }> {
  const payload = await buildJsonBackupPayload();
  const body = {
    description: 'Wayfarer Atlas（行者图志）跨设备同步备份',
    public: false,
    files: {
      'wayfarer-atlas-backup.json': {
        content: JSON.stringify(payload, null, 2),
      },
    },
  };

  const url = existingGistId?.trim()
    ? `https://api.github.com/gists/${existingGistId.trim()}`
    : 'https://api.github.com/gists';

  const res = await fetch(url, {
    method: existingGistId?.trim() ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`GitHub Gist 同步失败（HTTP ${res.status}），请检查 Token 是否勾选 gist 权限`);
  }

  const data = (await res.json()) as { id: string; html_url: string };
  return { gistId: data.id, htmlUrl: data.html_url };
}

export async function pullBackupFromGithubGist(token: string, gistId: string): Promise<number> {
  if (!gistId.trim()) throw new Error('请先填写 Gist ID');
  const res = await fetch(`https://api.github.com/gists/${gistId.trim()}`, {
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      Accept: 'application/vnd.github+json',
    },
  });
  if (!res.ok) {
    throw new Error(`拉取 Gist 失败（HTTP ${res.status}）`);
  }
  const data = (await res.json()) as {
    files?: Record<string, { content?: string }>;
  };
  const content = data.files?.['wayfarer-atlas-backup.json']?.content;
  if (!content) throw new Error('该 Gist 中未找到 wayfarer-atlas-backup.json 文件');
  return importJsonBackupPayload(JSON.parse(content));
}

export interface LocalStorageStats {
  counts: {
    trips: number;
    pois: number;
    footprints: number;
    expenses: number;
    tickets: number;
    packingItems: number;
    memoryAnchors: number;
    mediaAssets: number;
  };
  usageMb: number | null;
  quotaMb: number | null;
  swStatus: 'active' | 'installing' | 'unsupported' | 'unregistered';
  cacheCount: number;
  cachedEntries: number;
}

export async function getLocalStorageStats(): Promise<LocalStorageStats> {
  const [
    trips,
    pois,
    footprints,
    expenses,
    tickets,
    packingItems,
    memoryAnchors,
    mediaAssets,
  ] = await Promise.all([
    db.trips.count(),
    db.pois.count(),
    db.footprints.count(),
    db.expenses.count(),
    db.tickets.count(),
    db.packingItems.count(),
    db.memoryAnchors.count(),
    db.mediaAssets.count(),
  ]);

  let usageMb: number | null = null;
  let quotaMb: number | null = null;
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') usageMb = Number((est.usage / (1024 * 1024)).toFixed(2));
      if (typeof est.quota === 'number') quotaMb = Number((est.quota / (1024 * 1024)).toFixed(0));
    }
  } catch {
    // 忽略浏览器配额接口受限
  }

  let swStatus: LocalStorageStats['swStatus'] = 'unsupported';
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) swStatus = 'unregistered';
      else if (reg.active) swStatus = 'active';
      else swStatus = 'installing';
    }
  } catch {
    swStatus = 'unregistered';
  }

  let cacheCount = 0;
  let cachedEntries = 0;
  try {
    if ('caches' in window) {
      const names = await caches.keys();
      cacheCount = names.length;
      for (const n of names) {
        const c = await caches.open(n);
        const keys = await c.keys();
        cachedEntries += keys.length;
      }
    }
  } catch {
    // 忽略 Cache API 不可用
  }

  return {
    counts: {
      trips,
      pois,
      footprints,
      expenses,
      tickets,
      packingItems,
      memoryAnchors,
      mediaAssets,
    },
    usageMb,
    quotaMb,
    swStatus,
    cacheCount,
    cachedEntries,
  };
}

export type ClearableModuleKey =
  | 'footprints'
  | 'memoryAnchors'
  | 'tickets'
  | 'packingItems'
  | 'cache'
  | 'keys';

export async function clearModuleData(moduleKey: ClearableModuleKey): Promise<string> {
  if (moduleKey === 'footprints') {
    await db.transaction('rw', [db.footprints, db.expenses, db.mediaAssets], async () => {
      await db.footprints.clear();
      await db.expenses.clear();
      await db.mediaAssets.clear();
    });
    return '已清空全部真实足迹、账本记录与本地影音附件';
  }
  if (moduleKey === 'memoryAnchors') {
    await db.memoryAnchors.clear();
    return '已清空全部回忆锚点';
  }
  if (moduleKey === 'tickets') {
    await db.tickets.clear();
    return '已清空全部离线电子票据';
  }
  if (moduleKey === 'packingItems') {
    await db.packingItems.clear();
    return '已清空各行程行李清单（全局常用物品库已保留）';
  }
  if (moduleKey === 'cache') {
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
    return '已清除离线静态资源缓存（刷新页面后将重新拉取最新资源）';
  }
  if (moduleKey === 'keys') {
    localStorage.removeItem('wayfarer_settings_v1');
    return '已彻底清除本机保存的所有 API Key 与云同步凭证';
  }
  return '操作已完成';
}

export async function retryOfflineWarmup(): Promise<{ ok: boolean; message: string }> {
  try {
    let swNote = '离线缓存引擎就绪';
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        swNote = reg.active ? 'PWA 离线引擎已激活并完成更新检查' : 'PWA 离线引擎正在激活';
      } else {
        swNote = '本地开发模式或未注册 Service Worker（生产版 GitHub Pages 自动生效）';
      }
    }
    const fx = await getExchangeRateSnapshot(true);
    return {
      ok: true,
      message: `${swNote} · 汇率缓存已刷新（${fx.sourceLabel}）`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `离线预热重试失败：${(err as Error).message || '请检查网络连接后重试'}`,
    };
  }
}
