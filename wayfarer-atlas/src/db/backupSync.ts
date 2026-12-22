import { db } from './schema';

export interface WayfarerBackupPayload {
  version: 1;
  exportedAt: string;
  trips: unknown[];
  pois: unknown[];
  footprints: unknown[];
  expenses: unknown[];
  tickets: unknown[];
  packingItems: unknown[];
  survivalCards: unknown[];
}

export async function buildJsonBackupPayload(): Promise<WayfarerBackupPayload> {
  const [trips, pois, footprints, expenses, rawTickets, packingItems, survivalCards] =
    await Promise.all([
      db.trips.toArray(),
      db.pois.toArray(),
      db.footprints.toArray(),
      db.expenses.toArray(),
      db.tickets.toArray(),
      db.packingItems.toArray(),
      db.survivalCards.toArray(),
    ]);

  // 电子票据去除二进制 Blob 以保持 JSON 轻量化可跨设备秒传
  const tickets = rawTickets.map(({ imageBlob: _omit, ...rest }) => rest);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    trips,
    pois,
    footprints,
    expenses,
    tickets,
    packingItems,
    survivalCards,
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
  if (!payload || payload.version !== 1) {
    throw new Error('无效的 Wayfarer Atlas 备份文件格式');
  }
  let count = 0;
  await db.transaction(
    'rw',
    [db.trips, db.pois, db.footprints, db.expenses, db.tickets, db.packingItems, db.survivalCards],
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
