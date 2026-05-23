import { describe, it, expect } from 'vitest';
import * as ort from 'onnxruntime-node';
import { parseYolov8Output } from '../src/detector/postprocess.js';
import { BIRD_CLASS_ID } from '../src/constants/index.js';

// Build a fake YOLOv8 output tensor with `numBoxes` boxes,
// `channels = 4 + nc`. The data is laid out as [channels][numBoxes] (row-major
// over channels), matching what ultralytics export gives us as [1, 4+nc, N].
function buildFakeOutput(
  boxes: { cx: number; cy: number; w: number; h: number; birdConf: number }[],
  nc = 80,
): ort.Tensor {
  const channels = 4 + nc;
  const numBoxes = boxes.length;
  const data = new Float32Array(channels * numBoxes);
  for (let i = 0; i < numBoxes; i++) {
    const b = boxes[i]!;
    data[0 * numBoxes + i] = b.cx;
    data[1 * numBoxes + i] = b.cy;
    data[2 * numBoxes + i] = b.w;
    data[3 * numBoxes + i] = b.h;
    data[(4 + BIRD_CLASS_ID) * numBoxes + i] = b.birdConf;
  }
  return new ort.Tensor('float32', data, [1, channels, numBoxes]);
}

describe('parseYolov8Output', () => {
  it('filters out boxes below confidence threshold', () => {
    const out = buildFakeOutput([
      { cx: 320, cy: 320, w: 100, h: 100, birdConf: 0.2 }, // below 0.5
      { cx: 100, cy: 100, w: 50, h: 50, birdConf: 0.9 },
    ]);
    const dets = parseYolov8Output(out, 640, 640, 1, 0, 0);
    expect(dets).toHaveLength(1);
    expect(dets[0]?.confidence).toBeCloseTo(0.9);
  });

  it('reverses letterbox padding+scale to recover original coords', () => {
    // Simulate: original 1280x720, letterboxed into 640x640.
    // scale = min(640/1280, 640/720) = 0.5
    // newW = 640, newH = 360; padY = (640 - 360)/2 = 140; padX = 0.
    // A box at input coords cx=320, cy=320, w=100, h=100 should map back to:
    //   x1 = (320 - 50 - 0) / 0.5 = 540
    //   y1 = (320 - 50 - 140) / 0.5 = 260
    //   w  = 100 / 0.5 = 200
    //   h  = 100 / 0.5 = 200
    const out = buildFakeOutput([
      { cx: 320, cy: 320, w: 100, h: 100, birdConf: 0.9 },
    ]);
    const dets = parseYolov8Output(out, 1280, 720, 0.5, 0, 140);
    expect(dets).toHaveLength(1);
    const d = dets[0]!;
    expect(d.x).toBeCloseTo(540, 1);
    expect(d.y).toBeCloseTo(260, 1);
    expect(d.w).toBeCloseTo(200, 1);
    expect(d.h).toBeCloseTo(200, 1);
  });

  it('clamps boxes that escape the original frame bounds', () => {
    // Box partly outside top-left.
    const out = buildFakeOutput([
      { cx: 0, cy: 0, w: 200, h: 200, birdConf: 0.9 },
    ]);
    const dets = parseYolov8Output(out, 640, 640, 1, 0, 0);
    expect(dets).toHaveLength(1);
    expect(dets[0]?.x).toBe(0);
    expect(dets[0]?.y).toBe(0);
  });

  it('returns empty when no detection passes threshold', () => {
    const out = buildFakeOutput([
      { cx: 100, cy: 100, w: 10, h: 10, birdConf: 0.1 },
    ]);
    expect(parseYolov8Output(out, 640, 640, 1, 0, 0)).toEqual([]);
  });
});
