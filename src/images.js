// HerdMaster by Anish — Client-Side Image Compression
// Compresses camera/gallery photos via Canvas so IndexedDB stays fast and lightweight.

import { uid } from './models.js';

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = src;
  });
}

function resizeToJpegDataUrl(img, maxEdge, quality) {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', quality);
}

function approxDataUrlBytes(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const base64Len = comma >= 0 ? dataUrl.length - comma - 1 : dataUrl.length;
  return Math.round((base64Len * 3) / 4);
}

export async function compressCowPhoto(file, cowId) {
  const rawUrl = await readFileAsDataUrl(file);
  const img = await loadImage(rawUrl);

  const dataUrl = resizeToJpegDataUrl(img, 1024, 0.72);
  const thumbUrl = resizeToJpegDataUrl(img, 240, 0.68);

  return {
    id: uid('img'),
    cowId,
    dataUrl,
    thumbUrl,
    sizeBytes: approxDataUrlBytes(dataUrl) + approxDataUrlBytes(thumbUrl),
    originalBytes: file.size || 0,
    createdAt: new Date().toISOString(),
  };
}
