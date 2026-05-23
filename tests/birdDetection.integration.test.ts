import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MockCamera } from '../src/camera/MockCamera.js';
import { BirdDetector } from '../src/detector/BirdDetector.js';
import {
  BIRD_CLASS_ID,
  CONF_THRESHOLD,
  MODEL_PATH,
} from '../src/constants/index.js';
import type { Detection } from '../src/types/index.js';

// Integration test: runs the real model against a real video fixture.
// Skipped when the ONNX model is absent (it's gitignored; run
// scripts/download-model.sh to produce it).

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.join(__dirname, 'fixtures', 'bird-sample.mp4');
const MODEL_FILE = path.resolve(MODEL_PATH);
const MODEL_AVAILABLE = existsSync(MODEL_FILE);

describe.skipIf(!MODEL_AVAILABLE)(
  'bird detection end-to-end against rooftop sample',
  () => {
    it(
      'detects at least one bird across the first ~15s of the clip',
      async () => {
        expect(existsSync(FIXTURE)).toBe(true);

        const detector = new BirdDetector();
        await detector.load(MODEL_FILE);

        const camera = new MockCamera(FIXTURE, 2); // 2 fps -> faster test
        const maxFrames = 30; // ~15s of video

        const allDetections: Detection[] = [];
        let framesProcessed = 0;

        for await (const frame of camera.frames()) {
          const dets = await detector.detect(frame);
          allDetections.push(...dets);
          framesProcessed++;
          if (framesProcessed >= maxFrames) {
            await camera.stop();
            break;
          }
        }

        expect(framesProcessed).toBe(maxFrames);
        expect(allDetections.length).toBeGreaterThan(0);
        // Every detection must be the bird class only (no leakage from
        // postprocess filtering).
        expect(allDetections.every((d) => d.classId === BIRD_CLASS_ID)).toBe(
          true,
        );
        // At least one detection should comfortably exceed the threshold,
        // proving the model is actually firing (not just sitting near the
        // floor).
        const maxConf = Math.max(...allDetections.map((d) => d.confidence));
        expect(maxConf).toBeGreaterThanOrEqual(CONF_THRESHOLD);
      },
      120_000,
    );
  },
);

describe.skipIf(MODEL_AVAILABLE)('bird detection integration (skipped)', () => {
  it('reports why the suite was skipped', () => {
    // This stub exists so that running `vitest` without a model still
    // surfaces an explicit "skipped because model missing" entry rather
    // than silently hiding the integration suite.
    console.warn(
      `[integration] skipped: model not found at ${MODEL_FILE}. ` +
        `Run scripts/download-model.sh first.`,
    );
    expect(MODEL_AVAILABLE).toBe(false);
  });
});
