import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import type { Frame, ICamera } from '../types/index.js';
import { MOCK_FPS } from '../constants/index.js';

const execFileP = promisify(execFile);

// MockCamera: reads a local video file via ffmpeg and yields RGB frames.
// Used during development on PC, replaced by RealCamera on Pi 5.
export class MockCamera implements ICamera {
  private proc?: ChildProcess;
  private stopped = false;

  constructor(
    private readonly videoPath: string,
    private readonly fps: number = MOCK_FPS,
  ) {}

  async *frames(): AsyncIterable<Frame> {
    const { width, height } = await probeDimensions(this.videoPath);
    const frameSize = width * height * 3;

    this.proc = spawn(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel', 'error',
        '-i', this.videoPath,
        '-vf', `fps=${this.fps}`,
        '-f', 'rawvideo',
        '-pix_fmt', 'rgb24',
        '-',
      ],
      { stdio: ['ignore', 'pipe', 'inherit'] },
    );

    let buf = Buffer.alloc(0);
    let frameIndex = 0;

    const stdout = this.proc.stdout;
    if (!stdout) throw new Error('ffmpeg stdout not available');

    for await (const chunk of stdout) {
      if (this.stopped) break;
      buf = Buffer.concat([buf, chunk as Buffer]);
      while (buf.length >= frameSize) {
        const data = Buffer.from(buf.subarray(0, frameSize));
        buf = buf.subarray(frameSize);
        yield {
          data,
          width,
          height,
          timestampMs: Math.round((frameIndex / this.fps) * 1000),
        };
        frameIndex++;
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

// Probe video dimensions via ffprobe.
async function probeDimensions(
  path: string,
): Promise<{ width: number; height: number }> {
  const { stdout } = await execFileP('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height',
    '-of', 'csv=s=x:p=0',
    path,
  ]);
  const trimmed = stdout.trim();
  const parts = trimmed.split('x');
  if (parts.length !== 2) {
    throw new Error(`Unexpected ffprobe output: ${trimmed}`);
  }
  const width = Number(parts[0]);
  const height = Number(parts[1]);
  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    throw new Error(`Cannot parse dimensions from: ${trimmed}`);
  }
  return { width, height };
}
