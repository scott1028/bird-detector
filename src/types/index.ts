// Shared domain types.

export type Frame = {
  // Raw RGB pixel data, length = width * height * 3.
  data: Buffer;
  width: number;
  height: number;
  // Frame timestamp in milliseconds, relative to camera start.
  timestampMs: number;
};

export type Detection = {
  // Top-left x,y and width/height in original frame coordinates (pixels).
  x: number;
  y: number;
  w: number;
  h: number;
  confidence: number;
  classId: number;
};

export type ICamera = {
  // Async iterator that yields frames until the source ends or stop() is called.
  frames(): AsyncIterable<Frame>;
  stop(): Promise<void>;
};

export type IScarer = {
  // Trigger the actuator (e.g. GPIO pulse) to scare birds away.
  trigger(): Promise<void>;
};
