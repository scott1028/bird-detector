import { BaseRenderer, type RenderState } from './BaseRenderer.js';

export class NoopRenderer extends BaseRenderer {
  async render(_state: RenderState): Promise<void> {
    // no-op
  }
}
