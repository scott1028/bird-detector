import type { Detection, ICamera, IScarer } from '../types/index.js';
import type { BirdDetector } from '../detector/BirdDetector.js';
import type { DetectionLogger } from '../logger/DetectionLogger.js';
import { SCARER_DEBOUNCE_MS } from '../constants/index.js';
import { formatSystemTime, formatVideoTime } from '../utils/index.js';
import type { BaseRenderer } from '../renderers/BaseRenderer.js';
import { NoopRenderer } from '../renderers/NoopRenderer.js';

// Pipeline: orchestrates camera -> detector -> [logger, scarer].
export class Pipeline {
  private lastTriggerTs = 0;
  private framesProcessed = 0;
  private framesWithBird = 0;

  constructor(
    private readonly camera: ICamera,
    private readonly detector: BirdDetector,
    private readonly logger: DetectionLogger,
    private readonly scarer: IScarer,
    private readonly renderer: BaseRenderer = new NoopRenderer(),
    private readonly debounceMs: number = SCARER_DEBOUNCE_MS,
    private readonly shouldPrintDetectLine: boolean = true,
  ) {}

  async run(): Promise<void> {
    for await (const frame of this.camera.frames()) {
      this.framesProcessed++;
      let detections: Detection[] = [];
      try {
        detections = await this.detector.detect(frame);
      } catch (err) {
        console.error('[Pipeline] detect failed:', (err as Error).message);
        continue;
      }

      const systemTs = Date.now();
      const systemTime = formatSystemTime(systemTs);
      const videoTime = formatVideoTime(frame.timestampMs);

      await this.renderer.render({
        frame,
        detections,
        framesProcessed: this.framesProcessed,
        framesWithBird: this.framesWithBird,
        systemTime,
        videoTime,
      });

      if (detections.length === 0) continue;
      this.framesWithBird++;
      if (this.shouldPrintDetectLine) {
        const details = detections
          .map(
            (d, idx) =>
              `#${idx + 1}(x=${Math.round(d.x)},y=${Math.round(d.y)},w=${Math.round(
                d.w,
              )},h=${Math.round(d.h)},conf=${d.confidence.toFixed(3)})`,
          )
          .join(' ');
        console.log(
          `[DETECT] sys=${systemTime} video=${videoTime} count=${detections.length} ${details}`,
        );
      }

      try {
        await this.logger.record(frame, detections);
      } catch (err) {
        console.error('[Pipeline] logger failed:', (err as Error).message);
      }

      const now = Date.now();
      if (now - this.lastTriggerTs >= this.debounceMs) {
        this.lastTriggerTs = now;
        try {
          await this.scarer.trigger();
        } catch (err) {
          console.error('[Pipeline] scarer failed:', (err as Error).message);
        }
      }
    }
  }

  stats(): { framesProcessed: number; framesWithBird: number } {
    return {
      framesProcessed: this.framesProcessed,
      framesWithBird: this.framesWithBird,
    };
  }

  async dispose(): Promise<void> {
    await this.renderer.dispose();
  }
}
