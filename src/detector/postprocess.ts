import type * as ort from 'onnxruntime-node';
import type { Detection } from '../types/index.js';
import {
  BIRD_CLASS_ID,
  CONF_THRESHOLD,
  IOU_THRESHOLD,
} from '../constants/index.js';
import { clamp } from '../utils/index.js';

// Parse a YOLOv8 ONNX output tensor and return bird detections.
//
// YOLOv8 ONNX (exported via ultralytics) output shape: [1, 4+nc, 8400]
// where rows 0..3 = cx, cy, w, h (in input pixel space) and rows 4..4+nc
// hold per-class confidence (already sigmoided in YOLOv8).
export function parseYolov8Output(
  output: ort.Tensor,
  origW: number,
  origH: number,
  scale: number,
  padX: number,
  padY: number,
  classId: number = BIRD_CLASS_ID,
  confThreshold: number = CONF_THRESHOLD,
): Detection[] {
  const data = output.data as Float32Array;
  const dims = output.dims;
  if (dims.length !== 3) {
    throw new Error(`Unexpected output dims: ${dims.join(',')}`);
  }
  const channels = dims[1]!; // 4 + nc
  const numBoxes = dims[2]!;

  if (channels <= 4 + classId) {
    throw new Error(
      `Model only has ${channels - 4} classes; class id ${classId} out of range`,
    );
  }

  const candidates: Detection[] = [];

  for (let i = 0; i < numBoxes; i++) {
    const conf = data[(4 + classId) * numBoxes + i]!;
    if (conf < confThreshold) continue;

    const cx = data[0 * numBoxes + i]!;
    const cy = data[1 * numBoxes + i]!;
    const w = data[2 * numBoxes + i]!;
    const h = data[3 * numBoxes + i]!;

    // Convert from letterboxed input space back to original frame coords.
    const x1Input = cx - w / 2;
    const y1Input = cy - h / 2;
    const x1 = (x1Input - padX) / scale;
    const y1 = (y1Input - padY) / scale;
    const ow = w / scale;
    const oh = h / scale;

    const cx0 = clamp(x1, 0, origW);
    const cy0 = clamp(y1, 0, origH);
    const cw = clamp(ow, 0, origW - cx0);
    const ch = clamp(oh, 0, origH - cy0);

    if (cw <= 0 || ch <= 0) continue;

    candidates.push({
      x: cx0,
      y: cy0,
      w: cw,
      h: ch,
      confidence: conf,
      classId,
    });
  }

  return nms(candidates, IOU_THRESHOLD);
}

// Greedy non-max suppression by confidence.
export function nms(dets: Detection[], iouThreshold: number): Detection[] {
  const sorted = [...dets].sort((a, b) => b.confidence - a.confidence);
  const kept: Detection[] = [];
  for (const d of sorted) {
    let overlap = false;
    for (const k of kept) {
      if (iou(d, k) > iouThreshold) {
        overlap = true;
        break;
      }
    }
    if (!overlap) kept.push(d);
  }
  return kept;
}

export function iou(a: Detection, b: Detection): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  if (x2 <= x1 || y2 <= y1) return 0;
  const inter = (x2 - x1) * (y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union <= 0 ? 0 : inter / union;
}
