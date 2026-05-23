import sharp from 'sharp';
import type { Detection, Frame } from '../types/index.js';

// Composite SVG bbox overlays on top of a raw RGB frame, return JPEG buffer.
export async function drawBBox(
  frame: Frame,
  detections: Detection[],
): Promise<Buffer> {
  const rects = detections
    .map((d) => {
      const x = Math.round(d.x);
      const y = Math.round(d.y);
      const w = Math.round(d.w);
      const h = Math.round(d.h);
      const label = `bird ${(d.confidence * 100).toFixed(1)}%`;
      const textY = Math.max(20, y - 8);
      return `
        <rect x="${x}" y="${y}" width="${w}" height="${h}"
              stroke="red" stroke-width="4" fill="none"/>
        <text x="${x}" y="${textY}" fill="red"
              font-family="sans-serif" font-size="24" font-weight="bold">${label}</text>
      `;
    })
    .join('');

  const svg = `<svg width="${frame.width}" height="${frame.height}" xmlns="http://www.w3.org/2000/svg">${rects}</svg>`;

  return sharp(frame.data, {
    raw: { width: frame.width, height: frame.height, channels: 3 },
  })
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 80 })
    .toBuffer();
}
