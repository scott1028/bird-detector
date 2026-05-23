import { MockCamera } from './camera/MockCamera.js';
import { RealCamera } from './camera/RealCamera.js';
import { UsbCamera } from './camera/UsbCamera.js';
import { BirdDetector } from './detector/BirdDetector.js';
import { DetectionLogger } from './logger/DetectionLogger.js';
import { NoopScarer } from './scarer/NoopScarer.js';
import { GpioScarer } from './scarer/GpioScarer.js';
import { Pipeline } from './pipeline/Pipeline.js';
import type { ICamera, IScarer } from './types/index.js';
import { MODEL_PATH, MOCK_FPS } from './constants/index.js';
import type { BaseRenderer } from './renderers/BaseRenderer.js';
import { NoopRenderer } from './renderers/NoopRenderer.js';
import { AsciiRenderer } from './renderers/AsciiRenderer.js';

// Entrypoint.
// Env vars:
//   CAMERA=mock|usb|real  (default: mock)
//                         - mock: read a local video file
//                         - usb : V4L2 USB webcam (uses /dev/video*)
//                         - real: Pi 5 CSI camera via libcamera-vid
//   VIDEO=<path>          (mock only, default: test-videos/sample.mp4)
//   DEVICE=<path>         (usb only, default: /dev/video0)
//   FPS=<number>          (default: 2)
//   WIDTH/HEIGHT=<num>    (usb/real only, default: 1920/1080)
//   MODEL=<path>          (default: models/yolov8n.onnx)
//   SCARER=noop|gpio      (default: noop)
//   RENDER_MODE=off|ascii (default: off)
//   ASCII_WIDTH=<num>     (default: 96)
//   ASCII_HEIGHT=<num>    (default: 32)
//   ASCII_FPS=<num>       (default: 4)
//   LOW_LATENCY=0|1       (default: 0, USB-only)
async function main(): Promise<void> {
  const cameraType = process.env.CAMERA ?? 'mock';
  const videoPath = process.env.VIDEO ?? 'tests/fixtures/bird-sample.mp4';
  const device = process.env.DEVICE ?? '/dev/video0';
  const fps = Number(process.env.FPS ?? MOCK_FPS);
  const width = Number(process.env.WIDTH ?? 1920);
  const height = Number(process.env.HEIGHT ?? 1080);
  const modelPath = process.env.MODEL ?? MODEL_PATH;
  const scarerType = process.env.SCARER ?? 'noop';
  const renderMode = process.env.RENDER_MODE ?? 'off';
  const asciiWidth = Number(process.env.ASCII_WIDTH ?? 96);
  const asciiHeight = Number(process.env.ASCII_HEIGHT ?? 32);
  const asciiFps = Number(process.env.ASCII_FPS ?? 4);
  const lowLatency = process.env.LOW_LATENCY === '1';

  console.log('[main] config:', {
    cameraType,
    videoPath: cameraType === 'mock' ? videoPath : undefined,
    device: cameraType === 'usb' ? device : undefined,
    width: cameraType !== 'mock' ? width : undefined,
    height: cameraType !== 'mock' ? height : undefined,
    fps,
    modelPath,
    scarerType,
    renderMode,
    asciiWidth,
    asciiHeight,
    asciiFps,
    lowLatency,
  });

  let camera: ICamera;
  if (cameraType === 'real') {
    camera = new RealCamera(width, height, fps);
  } else if (cameraType === 'usb') {
    camera = new UsbCamera(device, width, height, fps, 'mjpeg', lowLatency);
  } else {
    camera = new MockCamera(videoPath, fps);
  }

  const detector = new BirdDetector();
  await detector.load(modelPath);
  console.log('[main] model loaded:', modelPath);

  const logger = new DetectionLogger();
  await logger.init();

  const scarer: IScarer = scarerType === 'gpio' ? new GpioScarer() : new NoopScarer();

  const renderer: BaseRenderer =
    renderMode === 'ascii'
      ? new AsciiRenderer({
          width: asciiWidth,
          height: asciiHeight,
          fps: asciiFps,
        })
      : new NoopRenderer();

  const shouldPrintDetectLine = renderMode !== 'ascii';

  const pipeline = new Pipeline(
    camera,
    detector,
    logger,
    scarer,
    renderer,
    undefined,
    shouldPrintDetectLine,
  );

  const shutdown = async (sig: string): Promise<void> => {
    console.log(`[main] received ${sig}, shutting down`);
    await camera.stop();
    await pipeline.dispose();
    const stats = pipeline.stats();
    console.log('[main] stats:', stats);
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await pipeline.run();
  await pipeline.dispose();
  const stats = pipeline.stats();
  console.log('[main] pipeline finished. stats:', stats);
}

main().catch((err) => {
  console.error('[main] fatal:', err);
  process.exit(1);
});
