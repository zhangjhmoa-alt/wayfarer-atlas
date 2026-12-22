import { db } from './schema';
import type { MediaAsset } from '../types';

async function compressImageToThumbnail(file: Blob, maxSide = 360): Promise<Blob> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((blob) => resolve(blob || file), 'image/jpeg', 0.72);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

async function captureVideoThumbnail(file: Blob): Promise<Blob> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    const fallback = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, 320, 180);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('▶ VIDEO', 160, 98);
      }
      canvas.toBlob((b) => resolve(b || file), 'image/jpeg', 0.75);
    };

    video.onloadeddata = () => {
      video.currentTime = Math.min(0.5, video.duration || 0);
    };
    video.onseeked = () => {
      const scale = Math.min(1, 360 / Math.max(video.videoWidth || 320, video.videoHeight || 180));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((video.videoWidth || 320) * scale));
      canvas.height = Math.max(1, Math.round((video.videoHeight || 180) * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((b) => {
          URL.revokeObjectURL(url);
          resolve(b || file);
        }, 'image/jpeg', 0.72);
      } else {
        fallback();
      }
    };
    video.onerror = fallback;
    video.src = url;
  });
}

export async function saveMediaFiles(
  footprintId: string,
  files: FileList | File[],
  forcedKind?: MediaAsset['kind']
): Promise<string[]> {
  const list = Array.from(files);
  const createdIds: string[] = [];

  for (const file of list) {
    const isVideo = file.type.startsWith('video/');
    const kind: MediaAsset['kind'] = forcedKind ?? (isVideo ? 'video' : 'photo');
    const thumbnailBlob = isVideo
      ? await captureVideoThumbnail(file)
      : await compressImageToThumbnail(file);

    const id = `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const asset: MediaAsset = {
      id,
      footprintId,
      kind,
      mimeType: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
      fileBlob: file,
      thumbnailBlob,
      createdAt: Date.now(),
    };
    await db.mediaAssets.put(asset);
    createdIds.push(id);
  }
  return createdIds;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
