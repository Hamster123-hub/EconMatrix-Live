import { MediaAsset } from '../types';
import { getStaffToken } from './authSession';

export interface FastImageUploadOptions {
  title?: string;
  category?: string;
  caption?: string;
  altText?: string;
  tags?: string[] | string;
  source?: string;
  inline?: boolean;
  maxDimension?: number;
  quality?: number;
  onProgress?: (percent: number) => void;
}

export interface FastImageUploadResult {
  success: boolean;
  url: string;
  fileName: string;
  fileSize: string;
  caption?: string;
  markdown?: string;
  htmlSnippet?: string;
  media?: MediaAsset;
  error?: string;
}

const SKIP_COMPRESS_TYPES = new Set(['image/svg+xml', 'image/gif']);

/**
 * Hardware-accelerated client-side resize & WebP/JPEG optimization.
 * Shrinks multi-megabyte phone/camera/screenshot images (4-15 MB) down to crisp
 * HD news images (~100-280 KB) in ~50ms so uploads finish in a fraction of a second.
 */
export async function optimizeImageForUpload(
  file: File,
  maxDimension = 1600,
  quality = 0.82
): Promise<{ blob: Blob; fileName: string; mimeType: string }> {
  const originalType = (file.type || '').toLowerCase();

  // Preserve SVGs, animated GIFs, and already-tiny files (< 180 KB) untouched
  if (SKIP_COMPRESS_TYPES.has(originalType) || file.size < 180 * 1024) {
    return {
      blob: file,
      fileName: file.name,
      mimeType: originalType || 'image/jpeg',
    };
  }

  try {
    let width = 0;
    let height = 0;
    let drawSource: CanvasImageSource;
    let cleanup: () => void = () => {};

    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      drawSource = bitmap;
      cleanup = () => {
        try { bitmap.close(); } catch {}
      };
    } else {
      const objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = objectUrl;
      });
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      drawSource = img;
      cleanup = () => URL.revokeObjectURL(objectUrl);
    }

    if (!width || !height) {
      cleanup();
      return { blob: file, fileName: file.name, mimeType: originalType || 'image/jpeg' };
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      cleanup();
      return { blob: file, fileName: file.name, mimeType: originalType || 'image/jpeg' };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);
    cleanup();

    const toBlobAsync = (type: string, q: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, q));

    // Prefer WebP (smaller & supports transparency), fallback to JPEG
    let optimized = await toBlobAsync('image/webp', quality);
    let ext = 'webp';

    if (!optimized || optimized.type !== 'image/webp') {
      optimized = await toBlobAsync('image/jpeg', quality);
      ext = 'jpg';
    }

    // Use optimized blob only when it is genuinely smaller than the original
    if (optimized && optimized.size > 0 && optimized.size < file.size) {
      const baseName = file.name.replace(/\.[^/.]+$/, '') || 'story-image';
      return {
        blob: optimized,
        fileName: `${baseName}.${ext}`,
        mimeType: optimized.type || (ext === 'webp' ? 'image/webp' : 'image/jpeg'),
      };
    }

    return {
      blob: file,
      fileName: file.name,
      mimeType: originalType || 'image/jpeg',
    };
  } catch {
    // Graceful fallback: upload original binary file directly
    return {
      blob: file,
      fileName: file.name,
      mimeType: originalType || 'image/jpeg',
    };
  }
}

function sendBinaryUpload(
  url: string,
  blob: Blob,
  mimeType: string,
  onProgress?: (percent: number) => void
): Promise<FastImageUploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.timeout = 45000;
    xhr.setRequestHeader('Content-Type', mimeType || 'application/octet-stream');
    const staffToken = getStaffToken();
    if (staffToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${staffToken}`);
    }

    if (onProgress) {
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          // Map 15% -> 95% for network transfer
          const pct = Math.min(95, Math.max(15, Math.round(15 + (ev.loaded / ev.total) * 80)));
          onProgress(pct);
        }
      };
    }

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && data.success) {
          onProgress?.(100);
          resolve(data as FastImageUploadResult);
        } else {
          reject(new Error(data.error || `Upload failed (HTTP ${xhr.status})`));
        }
      } catch {
        reject(new Error(`Unexpected server response (HTTP ${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error during image upload.'));
    xhr.ontimeout = () => reject(new Error('Image upload timed out. Please try again.'));
    xhr.send(blob);
  });
}

/**
 * Fast end-to-end story image upload:
 * 1. Optimizes oversized photos client-side in ~50ms
 * 2. Streams raw binary directly to POST /api/media/upload-fast (no base64 bloat)
 * 3. Automatically retries once on transient network hiccups
 */
export async function uploadImageFast(
  file: File,
  options: FastImageUploadOptions = {}
): Promise<FastImageUploadResult> {
  const {
    title,
    category = 'GENERAL',
    caption,
    altText,
    tags,
    source,
    inline = false,
    maxDimension = 1600,
    quality = 0.82,
    onProgress,
  } = options;

  if (!file) {
    throw new Error('No image file selected.');
  }
  const isImageByType = file.type.startsWith('image/');
  const isImageByExt = /\.(jpe?g|png|webp|gif|svg|avif|bmp|heic|heif)$/i.test(file.name);
  if (!isImageByType && !isImageByExt) {
    throw new Error('Please select a valid image file (JPG, PNG, WebP, GIF, or SVG).');
  }
  if (file.size > 30 * 1024 * 1024) {
    throw new Error('Image is larger than 30 MB. Please select a smaller image.');
  }

  onProgress?.(5);
  const { blob, fileName, mimeType } = await optimizeImageForUpload(file, maxDimension, quality);
  onProgress?.(15);

  const params = new URLSearchParams();
  params.set('fileName', fileName);
  if (title) params.set('title', title);
  if (category) params.set('category', category);
  if (caption) params.set('caption', caption);
  if (altText) params.set('altText', altText);
  if (source) params.set('source', source);
  if (inline) params.set('inline', '1');
  if (tags) {
    const tagStr = Array.isArray(tags) ? tags.filter(Boolean).join(',') : tags;
    if (tagStr) params.set('tags', tagStr);
  }

  const endpoint = `/api/media/upload-fast?${params.toString()}`;

  try {
    return await sendBinaryUpload(endpoint, blob, mimeType, onProgress);
  } catch (firstErr) {
    // One fast automatic retry for transient network drops
    await new Promise((r) => setTimeout(r, 350));
    return await sendBinaryUpload(endpoint, blob, mimeType, onProgress);
  }
}
