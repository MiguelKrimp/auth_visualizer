import { MAX_IMAGE_BYTES } from '@auth-visualizer/common';
import sharp from 'sharp';

export function pictureName(value: unknown) {
  if (typeof value === 'string' && value.trim().length <= 100) return value.trim();
}

export async function decodeImage(input: unknown) {
  if (typeof input !== 'string' || input.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 30) return;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(input);
  if (!match) return;
  const bytes = Buffer.from(match[2]!, 'base64');
  if (bytes.length > MAX_IMAGE_BYTES || bytes.toString('base64') !== match[2]) return;
  try {
    const image = sharp(bytes, { limitInputPixels: 16_000_000, failOn: 'warning' });
    const metadata = await image.metadata();
    if (metadata.format !== match[1] || (metadata.pages ?? 1) > 1) return;
    // Re-encode on the server to discard metadata and trailing data.
    const data = await image
      .rotate()
      .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    if (data.length > MAX_IMAGE_BYTES) return;
    return { dataUrl: 'data:image/webp;base64,' + data.toString('base64'), mimeType: 'image/webp' };
  } catch {
    return;
  }
}
