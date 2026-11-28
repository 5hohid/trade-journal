import { MAX_PHOTO_KB } from './constants.js';

const MAX_BYTES = MAX_PHOTO_KB * 1024;

// Size in bytes of the picture inside a data URL
export const dataUrlBytes = (d) => {
  const i = d.indexOf(',') + 1;
  const pad = d.endsWith('==') ? 2 : d.endsWith('=') ? 1 : 0;
  return Math.floor(((d.length - i) * 3) / 4) - pad;
};

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be read as an image')); };
    img.src = url;
  });
}

// Shrinks any picture (a phone screenshot, for example) to a JPEG of at most 50 KB.
export async function compressImage(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Please choose an image file (JPG, PNG or WEBP)');
  if (file.size > 20 * 1024 * 1024) throw new Error('That image is too large. Choose one under 20 MB.');
  const img = await loadImage(file);
  let w = img.naturalWidth, h = img.naturalHeight;
  const big = Math.max(w, h);
  if (big > 1280) { w = Math.round((w * 1280) / big); h = Math.round((h * 1280) / big); }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  for (let round = 0; round < 14; round++) {
    canvas.width = Math.max(1, Math.round(w));
    canvas.height = Math.max(1, Math.round(h));
    ctx.fillStyle = '#ffffff'; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.82, 0.7, 0.58, 0.46, 0.34, 0.24]) {
      const url = canvas.toDataURL('image/jpeg', q);
      if (dataUrlBytes(url) <= MAX_BYTES) return url;
    }
    w *= 0.8; h *= 0.8; // still too big: make the picture smaller and try again
  }
  throw new Error(`Could not get that picture under ${MAX_PHOTO_KB} KB. Try a smaller screenshot.`);
}
