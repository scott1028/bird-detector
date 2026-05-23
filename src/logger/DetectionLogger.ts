import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import pino, { type Logger } from 'pino';
import type { Detection, Frame } from '../types/index.js';
import { drawBBox } from '../utils/drawBBox.js';
import { DETECTIONS_DIR, LOGS_DIR } from '../constants/index.js';

// Records bird detections to:
//   1. logs/detections.log (JSONL via pino) - one entry per detection event
//   2. detections/<timestamp>.jpg - frame with red bbox overlay
export class DetectionLogger {
  private log!: Logger;
  private readonly outDir: string;
  private readonly logsDir: string;

  constructor(outDir: string = DETECTIONS_DIR, logsDir: string = LOGS_DIR) {
    this.outDir = outDir;
    this.logsDir = logsDir;
  }

  async init(): Promise<void> {
    await mkdir(this.outDir, { recursive: true });
    await mkdir(this.logsDir, { recursive: true });
    this.log = pino(
      { level: 'info' },
      pino.destination({
        dest: path.join(this.logsDir, 'detections.log'),
        sync: false,
        mkdir: true,
      }),
    );
  }

  async record(frame: Frame, detections: Detection[]): Promise<string> {
    const ts = Date.now();
    const summary = detections.map((d) => ({
      x: Math.round(d.x),
      y: Math.round(d.y),
      w: Math.round(d.w),
      h: Math.round(d.h),
      confidence: Number(d.confidence.toFixed(3)),
      classId: d.classId,
    }));

    const jpegName = path.join(this.outDir, `${ts}.jpg`);
    const jpeg = await drawBBox(frame, detections);
    await writeFile(jpegName, jpeg);

    this.log.info({
      ts,
      count: detections.length,
      detections: summary,
      image: jpegName,
    });

    return jpegName;
  }
}
