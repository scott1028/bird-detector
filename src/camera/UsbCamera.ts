import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import type { Frame, ICamera } from '../types/index.js';

const execFileP = promisify(execFile);

// UsbCamera: reads from a V4L2 device (e.g. /dev/video0) via ffmpeg.
// Works on Linux/Pi for any UVC-class USB webcam. On WSL2 the device must be
// attached via usbipd-win first; see README.
export class UsbCamera implements ICamera {
  private proc?: ChildProcess;
  private stopped = false;

  constructor(
    private readonly device: string = '/dev/video0',
    private readonly width: number = 1920,
    private readonly height: number = 1080,
    private readonly fps: number = 5,
    // Input pixel format ffmpeg requests from the camera. Most UVC cameras
    // expose 'mjpeg' (high res, decoded by ffmpeg) and 'yuyv422' (raw, lower
    // res cap). 'mjpeg' is the safer default for 1080P.
    private readonly inputFormat: 'mjpeg' | 'yuyv422' = 'mjpeg',
    private readonly lowLatency: boolean = false,
  ) {}

  async *frames(): AsyncIterable<Frame> {
    if (!existsSync(this.device)) {
      throw new Error(
        `V4L2 device not found: ${this.device}. ` +
          `On WSL2, attach via 'usbipd attach --wsl --busid <id>'. ` +
          `On Pi/Linux, check 'ls /dev/video*' and permissions.`,
      );
    }

    // Resolve a usable mode. If requested w/h/fps not supported, fall back
    // to a closest-match heuristic by probing the device.
    const resolved = await resolveMode(
      this.device,
      this.width,
      this.height,
      this.fps,
      this.inputFormat,
    );

    const frameSize = resolved.width * resolved.height * 3;

    this.proc = spawn(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel', 'error',
        ...(this.lowLatency
          ? [
              '-fflags',
              'nobuffer',
              '-flags',
              'low_delay',
              '-analyzeduration',
              '0',
              '-probesize',
              '32',
            ]
          : []),
        '-f', 'v4l2',
        '-input_format', resolved.inputFormat,
        '-video_size', `${resolved.width}x${resolved.height}`,
        '-framerate', String(resolved.fps),
        '-i', this.device,
        '-f', 'rawvideo',
        '-pix_fmt', 'rgb24',
        '-',
      ],
      { stdio: ['ignore', 'pipe', 'inherit'] },
    );

    const stdout = this.proc.stdout;
    if (!stdout) throw new Error('ffmpeg stdout not available');

    let buf = Buffer.alloc(0);
    const startMs = Date.now();

    for await (const chunk of stdout) {
      if (this.stopped) break;
      buf = Buffer.concat([buf, chunk as Buffer]);

      // Low-latency mode: drop stale frames and keep only the newest one.
      // This avoids queue buildup when inference/render is slower than capture.
      if (this.lowLatency && buf.length > frameSize) {
        const lastFrameOffset = Math.floor((buf.length - frameSize) / frameSize) * frameSize;
        buf = Buffer.from(buf.subarray(lastFrameOffset, lastFrameOffset + frameSize));
      }

      while (buf.length >= frameSize) {
        const data = Buffer.from(buf.subarray(0, frameSize));
        buf = buf.subarray(frameSize);
        yield {
          data,
          width: resolved.width,
          height: resolved.height,
          timestampMs: Date.now() - startMs,
        };
      }
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.proc && !this.proc.killed) {
      this.proc.kill('SIGTERM');
    }
  }
}

type ResolvedMode = {
  width: number;
  height: number;
  fps: number;
  inputFormat: 'mjpeg' | 'yuyv422';
};

// Best-effort probe: try requested mode first, then fall back to a known-safe
// 640x480 mjpeg if that fails. We just confirm ffmpeg can list formats.
async function resolveMode(
  device: string,
  width: number,
  height: number,
  fps: number,
  inputFormat: 'mjpeg' | 'yuyv422',
): Promise<ResolvedMode> {
  try {
    const { stderr } = await execFileP('ffmpeg', [
      '-hide_banner',
      '-f', 'v4l2',
      '-list_formats', 'all',
      '-i', device,
    ]).catch((e: { stderr?: string }) => ({ stderr: e.stderr ?? '' }));

    // If the device doesn't expose mjpeg at all, fall back to yuyv422 + 640x480.
    const supportsMjpeg = /mjpeg/i.test(stderr ?? '');
    if (inputFormat === 'mjpeg' && !supportsMjpeg) {
      console.warn(
        '[UsbCamera] device does not advertise mjpeg, falling back to yuyv422 640x480',
      );
      return { width: 640, height: 480, fps, inputFormat: 'yuyv422' };
    }
  } catch {
    // ignore — let the main spawn fail with a clearer error
  }

  return { width, height, fps, inputFormat };
}
