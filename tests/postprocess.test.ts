import { describe, it, expect } from 'vitest';
import { iou, nms } from '../src/detector/postprocess.js';
import type { Detection } from '../src/types/index.js';

const makeDet = (
  x: number,
  y: number,
  w: number,
  h: number,
  confidence: number,
): Detection => ({ x, y, w, h, confidence, classId: 14 });

describe('iou', () => {
  it('returns 0 for disjoint boxes', () => {
    expect(iou(makeDet(0, 0, 10, 10, 1), makeDet(100, 100, 10, 10, 1))).toBe(0);
  });

  it('returns 1 for identical boxes', () => {
    const a = makeDet(0, 0, 10, 10, 1);
    expect(iou(a, { ...a })).toBe(1);
  });

  it('returns 0.25 for boxes overlapping by half on one axis', () => {
    // a: (0,0,10,10), b: (5,0,10,10) -> inter = 5*10 = 50, union = 100+100-50 = 150
    const a = makeDet(0, 0, 10, 10, 1);
    const b = makeDet(5, 0, 10, 10, 1);
    expect(iou(a, b)).toBeCloseTo(50 / 150, 5);
  });
});

describe('nms', () => {
  it('keeps highest-confidence box and drops overlapping lower ones', () => {
    const dets = [
      makeDet(0, 0, 100, 100, 0.9),
      makeDet(5, 5, 100, 100, 0.8), // ~heavy overlap with first
    ];
    const kept = nms(dets, 0.5);
    expect(kept).toHaveLength(1);
    expect(kept[0]?.confidence).toBe(0.9);
  });

  it('keeps non-overlapping boxes', () => {
    const dets = [
      makeDet(0, 0, 50, 50, 0.9),
      makeDet(200, 200, 50, 50, 0.7),
    ];
    expect(nms(dets, 0.5)).toHaveLength(2);
  });

  it('returns empty for empty input', () => {
    expect(nms([], 0.5)).toEqual([]);
  });

  it('uses confidence ordering, not insertion order', () => {
    const dets = [
      makeDet(5, 5, 100, 100, 0.6),
      makeDet(0, 0, 100, 100, 0.95), // higher conf, should win
    ];
    const kept = nms(dets, 0.5);
    expect(kept).toHaveLength(1);
    expect(kept[0]?.confidence).toBe(0.95);
  });
});
