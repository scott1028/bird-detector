import { spawn, type ChildProcess } from 'node:child_process';
import type { Frame, ICamera } from '../types/index.js';

// RealCamera: spawns libcamera-vid on Raspberry Pi 5 and pipes raw RGB frames.
// Not used in dev; only on the target device.
//
// Usage requires libcamera-apps installed (`sudo apt install libcamera-apps`).
// We rely on libcamera-vid's --codec yuv420 path piped through ffmpeg to RGB.
export class RealCamera implements ICamera {
  private libcamProc?: ChildProcess;
  private ffmpegProc?: ChildProcess;
  private stopped = false;

  constructor(
    private readonly width: number = 1920,
    private readonly height: number = 1080,
    private readonly fps: number = 5,
  ) {}

  async *frames(): AsyncIterable<Frame> {
    const frameSize = this.width * this.height * 3;

    // libcamera-vid -> stdout (yuv420)
    this.libcamProc = spawn(
      'libcamera-vid',
      [
        '--width', String(this.width),
        '--height', String(this.height),
        '--framerate', String(this.fps),
        '--codec', 'yuv420',
        '--nopreview',
        '--timeout', '0',
        '-o', '-',
      ],
      { stdio: ['ignore', 'pipe', 'inherit'] },
    );

    // ffmpeg converts yuv420 -> rgb24
    this.ffmpegProc = spawn(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel', 'error',
        '-f', 'rawvideo',
        '-pix_fmt', 'yuv420p',
        '-s', `${this.width}x${this.height}`,
        '-r', String(this.fps),
        '-i', '-',
        '-f', 'rawvideo',
        '-pix_fmt', 'rgb24',
        '-',
      ],
      { stdio: ['pipe', 'pipe', 'inherit'] },
    );

    this.libcamProc.stdout?.pipe(this.ffmpegProc.stdin!);

    const stdout = this.ffmpegProc.stdout;
    if (!stdout) throw new Error('ffmpeg stdout not available');

    let buf = Buffer.alloc(0);
    let frameIndex = 0;
    const startMs = Date.now();

    for await (const chunk of stdout) {
      if (this.stopped) break;
      buf = Buffer.concat([buf, chunk as Buffer]);
      while (buf.length >= frameSize) {
        const data = Buffer.from(buf.subarray(0, frameSize));
        buf = buf.subarray(frameSize);
        yield {
          data,
          width: this.width,
          height: this.height,
          timestampMs: Date.now() - startMs,
        };
        frameIndex++;
      }
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.ffmpegProc?.kill('SIGTERM');
    this.libcamProc?.kill('SIGTERM');
  }
}
