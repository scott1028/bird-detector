import * as ort from 'onnxruntime-node';
import type { Detection, Frame } from '../types/index.js';
import { preprocess } from './preprocess.js';
import { parseYolov8Output } from './postprocess.js';

// Wraps an ONNX session for YOLOv8 bird detection.
// Only returns detections for COCO class 14 (bird).
export class BirdDetector {
  private session?: ort.InferenceSession;
  private inputName?: string;
  private outputName?: string;

  async load(modelPath: string): Promise<void> {
    this.session = await ort.InferenceSession.create(modelPath, {
      executionProviders: ['cpu'],
      graphOptimizationLevel: 'all',
    });
    const inputName = this.session.inputNames[0];
    const outputName = this.session.outputNames[0];
    if (!inputName || !outputName) {
      throw new Error('Model has no input/output names');
    }
    this.inputName = inputName;
    this.outputName = outputName;
  }

  async detect(frame: Frame): Promise<Detection[]> {
    if (!this.session || !this.inputName || !this.outputName) {
      throw new Error('Model not loaded; call load() first');
    }

    const { tensor, scale, padX, padY } = await preprocess(frame);
    const feeds: Record<string, ort.Tensor> = { [this.inputName]: tensor };
    const result = await this.session.run(feeds);
    const output = result[this.outputName];
    if (!output) {
      throw new Error(`Output '${this.outputName}' missing from model result`);
    }
    return parseYolov8Output(output, frame.width, frame.height, scale, padX, padY);
  }
}
