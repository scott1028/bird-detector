import type { Detection, Frame } from '../types/index.js';

export type RenderState = {
  frame: Frame;
  detections: Detection[];
  framesProcessed: number;
  framesWithBird: number;
  systemTime: string;
  videoTime: string;
};

export abstract class BaseRenderer {
  abstract render(state: RenderState): Promise<void>;

  async dispose(): Promise<void> {
    // default no-op
  }
}
