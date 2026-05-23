import sharp from 'sharp';
import { BaseRenderer, type RenderState } from './BaseRenderer.js';

const RAMP = ' .:-=+*#%@';

type AsciiRendererOptions = {
  width: number;
  height: number;
  fps: number;
};

export class AsciiRenderer extends BaseRenderer {
  private readonly width: number;
  private readonly height: number;
  private readonly minIntervalMs: number;
  private lastRenderTs = 0;
  private initialized = false;

  constructor(options: AsciiRendererOptions) {
    super();
    this.width = options.width;
    this.height = options.height;
    this.minIntervalMs = Math.max(1, Math.floor(1000 / Math.max(1, options.fps)));
  }

  async render(state: RenderState): Promise<void> {
    if (!process.stdout.isTTY) return;

    const now = Date.now();
    if (now - this.lastRenderTs < this.minIntervalMs) return;
    this.lastRenderTs = now;

    if (!this.initialized) {
      process.stdout.write('\x1b[?25l');
      this.initialized = true;
    }

    const grid = await frameToAsciiGrid(state.frame, this.width, this.height);
    overlayDetections(grid, state);

    const header = [
      `[ASCII] sys=${state.systemTime} video=${state.videoTime} ` +
        `frames=${state.framesProcessed} hits=${state.framesWithBird} ` +
        `count=${state.detections.length}`,
      `size=${state.frame.width}x${state.frame.height} -> ${this.width}x${this.height}`,
    ];

    const detLines =
      state.detections.length === 0
        ? ['detections: (none)']
        : state.detections.map(
            (d, idx) =>
              `#${idx + 1} x=${Math.round(d.x)} y=${Math.round(d.y)} ` +
              `w=${Math.round(d.w)} h=${Math.round(d.h)} conf=${d.confidence.toFixed(3)}`,
          );

    const body = grid.map((row) => row.join(''));
    const lines = [...header, '', ...body, '', ...detLines];

    process.stdout.write('\x1b[2J\x1b[H' + lines.join('\n'));
  }

  override async dispose(): Promise<void> {
    if (!process.stdout.isTTY) return;
    if (!this.initialized) return;
    process.stdout.write('\x1b[?25h\n');
    this.initialized = false;
  }
}

async function frameToAsciiGrid(
  frame: RenderState['frame'],
  width: number,
  height: number,
): Promise<string[][]> {
  const resized = await sharp(frame.data, {
    raw: { width: frame.width, height: frame.height, channels: 3 },
  })
    .resize(width, height, { fit: 'fill' })
    .raw()
    .toBuffer();

  const grid: string[][] = Array.from({ length: height }, () => Array(width).fill(' '));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const r = resized[i] ?? 0;
      const g = resized[i + 1] ?? 0;
      const b = resized[i + 2] ?? 0;
      const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const idx = Math.min(RAMP.length - 1, Math.floor((luminance / 255) * (RAMP.length - 1)));
      grid[y]![x] = RAMP[idx] ?? ' ';
    }
  }
  return grid;
}

function overlayDetections(grid: string[][], state: RenderState): void {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  if (h === 0 || w === 0) return;

  for (const d of state.detections) {
    const x1 = clampToInt((d.x / state.frame.width) * w, 0, w - 1);
    const y1 = clampToInt((d.y / state.frame.height) * h, 0, h - 1);
    const x2 = clampToInt(((d.x + d.w) / state.frame.width) * w, 0, w - 1);
    const y2 = clampToInt(((d.y + d.h) / state.frame.height) * h, 0, h - 1);

    for (let x = x1; x <= x2; x++) {
      grid[y1]![x] = 'X';
      grid[y2]![x] = 'X';
    }
    for (let y = y1; y <= y2; y++) {
      grid[y]![x1] = 'X';
      grid[y]![x2] = 'X';
    }
  }
}

function clampToInt(value: number, min: number, max: number): number {
  const v = Math.round(value);
  if (v < min) return min;
  if (v > max) return max;
  return v;
}
