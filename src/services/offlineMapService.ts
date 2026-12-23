import type { GeoPoint, MapLayerStyle, POI } from '../types';
import { TILE_LAYERS } from './geoRegionService';

export const OFFLINE_TILE_CACHE_NAME = 'wayfarer-map-tiles-v3';

export interface OfflinePresetRegion {
  id: string;
  label: string;
  subtitle: string;
  center: GeoPoint;
  radiusKm: number;
  layer: MapLayerStyle;
  minZoom: number;
  maxZoom: number;
}

export const OFFLINE_PRESET_REGIONS: OfflinePresetRegion[] = [
  {
    id: 'shanghai_core',
    label: '上海核心区',
    subtitle: '外滩 · 陆家嘴 · 静安 · 徐汇 · 迪士尼',
    center: { lat: 31.2304, lng: 121.4737 },
    radiusKm: 9,
    layer: 'china_gaode',
    minZoom: 11,
    maxZoom: 14,
  },
  {
    id: 'kl_core',
    label: '吉隆坡核心区',
    subtitle: '双子塔 · 武吉免登 · 茨厂街 · 黑风洞',
    center: { lat: 3.1478, lng: 101.7016 },
    radiusKm: 8,
    layer: 'standard',
    minZoom: 11,
    maxZoom: 14,
  },
  {
    id: 'osaka_core',
    label: '大阪核心区',
    subtitle: '难波 · 梅田 · 大阪城 · 环球影城',
    center: { lat: 34.6815, lng: 135.5055 },
    radiusKm: 8,
    layer: 'standard',
    minZoom: 11,
    maxZoom: 14,
  },
  {
    id: 'kyoto_core',
    label: '京都核心区',
    subtitle: '清水寺 · 祇园 · 伏见稻荷 · 岚山',
    center: { lat: 35.0037, lng: 135.7681 },
    radiusKm: 7,
    layer: 'standard',
    minZoom: 11,
    maxZoom: 14,
  },
];

function lon2tile(lon: number, zoom: number): number {
  return Math.floor(((lon + 180) / 360) * Math.pow(2, zoom));
}

function lat2tile(lat: number, zoom: number): number {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, zoom)
  );
}

function buildTileUrl(layer: MapLayerStyle, z: number, x: number, y: number): string {
  const meta = TILE_LAYERS[layer];
  const subs = meta.subdomains ?? 'abc';
  const s = subs[(x + y) % subs.length] ?? '1';
  return meta.url
    .replace('{s}', s)
    .replace('{z}', String(z))
    .replace('{x}', String(x))
    .replace('{y}', String(y));
}

export function enumerateRegionTileUrls(
  center: GeoPoint,
  radiusKm: number,
  layer: MapLayerStyle,
  minZoom = 11,
  maxZoom = 14,
  maxTiles = 220
): string[] {
  const latDelta = radiusKm / 111;
  const lngDelta = radiusKm / Math.max(25, 111 * Math.cos((center.lat * Math.PI) / 180));
  const minLat = center.lat - latDelta;
  const maxLat = center.lat + latDelta;
  const minLng = center.lng - lngDelta;
  const maxLng = center.lng + lngDelta;

  const urls: string[] = [];
  for (let z = minZoom; z <= maxZoom; z++) {
    const x1 = lon2tile(minLng, z);
    const x2 = lon2tile(maxLng, z);
    const y1 = lat2tile(maxLat, z);
    const y2 = lat2tile(minLat, z);
    for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
      for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
        urls.push(buildTileUrl(layer, z, x, y));
        if (urls.length >= maxTiles) return urls;
      }
    }
  }
  return urls;
}

export function enumerateTripTileUrls(
  pois: POI[],
  layer: MapLayerStyle,
  maxTiles = 240
): string[] {
  const set = new Set<string>();
  const validPois = pois.slice(0, 14);
  for (const p of validPois) {
    for (const u of enumerateRegionTileUrls(p.coords, 2.5, layer, 12, 14, 36)) {
      set.add(u);
      if (set.size >= maxTiles) return Array.from(set);
    }
  }
  return Array.from(set);
}

export interface OfflineDownloadProgress {
  done: number;
  total: number;
  succeeded: number;
  failed: number;
}

/** 批量预下载地图瓦片至 Cache Storage（与 Service Worker CacheFirst 共享，断网即刻可用） */
export async function downloadTilesToOfflineCache(
  urls: string[],
  onProgress?: (p: OfflineDownloadProgress) => void,
  signal?: AbortSignal
): Promise<OfflineDownloadProgress> {
  const total = urls.length;
  let done = 0;
  let succeeded = 0;
  let failed = 0;

  if (typeof caches === 'undefined') {
    return { done: 0, total, succeeded: 0, failed: total };
  }

  const cache = await caches.open(OFFLINE_TILE_CACHE_NAME);
  const concurrency = 6;
  let cursor = 0;

  const worker = async () => {
    while (cursor < urls.length) {
      if (signal?.aborted) break;
      const idx = cursor++;
      const url = urls[idx];
      try {
        const existing = await cache.match(url);
        if (existing) {
          succeeded += 1;
        } else {
          const res = await fetch(url, { mode: 'no-cors', signal });
          if (res && (res.ok || res.type === 'opaque')) {
            await cache.put(url, res.clone());
            succeeded += 1;
          } else {
            failed += 1;
          }
        }
      } catch {
        failed += 1;
      } finally {
        done += 1;
        onProgress?.({ done, total, succeeded, failed });
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return { done, total, succeeded, failed };
}

export async function getOfflineTileCacheStats(): Promise<{
  tileCount: number;
  estimatedMb: number;
  supported: boolean;
}> {
  if (typeof caches === 'undefined') {
    return { tileCount: 0, estimatedMb: 0, supported: false };
  }
  try {
    const cache = await caches.open(OFFLINE_TILE_CACHE_NAME);
    const keys = await cache.keys();
    const tileCount = keys.length;
    // 每张 PNG/JPEG 地图瓦片平均约 28 KB
    const estimatedMb = Number(((tileCount * 28) / 1024).toFixed(1));
    return { tileCount, estimatedMb, supported: true };
  } catch {
    return { tileCount: 0, estimatedMb: 0, supported: true };
  }
}

export async function clearOfflineTileCache(): Promise<void> {
  if (typeof caches === 'undefined') return;
  await caches.delete(OFFLINE_TILE_CACHE_NAME);
}
