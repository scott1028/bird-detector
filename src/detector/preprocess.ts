import sharp from 'sharp';
import * as ort from 'onnxruntime-node';
import type { Frame } from '../types/index.js';
import { INPUT_SIZE } from '../constants/index.js';

export type PreprocessResult = {
  tensor: ort.Tensor;
  scale: number; // letterbox scale: pixel_in_input = pixel_in_original * scale
  padX: number;  // left padding in input space
  padY: number;  // top padding in input space
};

// Letterbox-resize the frame to INPUT_SIZE x INPUT_SIZE,
// then convert HWC uint8 RGB -> CHW float32 normalized to [0, 1].
export async function preprocess(frame: Frame): Promise<PreprocessResult> {
  const { width: W, height: H, data } = frame;
  const inputSize = INPUT_SIZE;

  const scale = Math.min(inputSize / W, inputSize / H);
  const newW = Math.round(W * scale);
  const newH = Math.round(H * scale);
  const padX = Math.floor((inputSize - newW) / 2);
  const padY = Math.floor((inputSize - newH) / 2);

  const resized = await sharp(data, {
    raw: { width: W, height: H, channels: 3 },
  })
    .resize(newW, newH, { fit: 'fill' })
    .extend({
      top: padY,
      bottom: inputSize - newH - padY,
      left: padX,
      right: inputSize - newW - padX,
      background: { r: 114, g: 114, b: 114 },
    })
    .raw()
    .toBuffer();

  const plane = inputSize * inputSize;
  const float = new Float32Array(3 * plane);
  // HWC RGB uint8 -> CHW RGB float32 / 255
  for (let i = 0; i < plane; i++) {
    const src = i * 3;
    float[i] = resized[src]! / 255;
    float[plane + i] = resized[src + 1]! / 255;
    float[2 * plane + i] = resized[src + 2]! / 255;
  }

  const tensor = new ort.Tensor('float32', float, [1, 3, inputSize, inputSize]);
  return { tensor, scale, padX, padY };
}
