# bird-detector

Camera-based bird detection, targeting Raspberry Pi 5. Pure Node.js
(`onnxruntime-node` + `sharp`), no Python at runtime. Detection runs against a
downscaled 640×640 letterboxed crop while capture stays at 1080P.

## Status

Phase 1 scaffold:
- MockCamera (reads a local video via ffmpeg) for dev on PC
- RealCamera (libcamera-vid) for Pi 5 (untested on PC)
- BirdDetector (YOLOv8n ONNX, CPU only) — only emits class `bird` (COCO id 14)
- DetectionLogger (JSONL + JPEG with bbox overlay)
- NoopScarer (dev) + GpioScarer (Pi GPIO pulse — option γ, software-only, no
  physical actuator wired yet)
- Pipeline with debounced scarer trigger

## Requirements

Dev (PC):
- Node.js >= 20
- ffmpeg + ffprobe in PATH (`sudo apt install ffmpeg`)

Prod (Raspberry Pi 5):
- Same as above, plus
- `libcamera-apps` (`sudo apt install libcamera-apps`)
- `npm i onoff` (only needed if `SCARER=gpio`)

## Install

```bash
npm install
```

## Get the model

Run the helper script (requires Python 3 + pip):

```bash
./scripts/download-model.sh
```

This exports YOLOv8n to `models/yolov8n.onnx` at **1280×1280**. The larger
input size is critical for detecting small/distant birds (e.g. a 60-80 px bird
in a 1080P frame). At 640×640 (the YOLO default), real-world test footage
yielded zero detections; at 1280×1280 the same nano model detected birds in
~25% of frames. Trade-off: ~4× inference cost. Since this project doesn't
care about FPS, this is the right default. If you change `INPUT_SIZE` in
`src/constants/index.ts`, re-export the ONNX at the matching size.

Alternatively, install `ultralytics` yourself and run:

```bash
yolo export model=yolov8n.pt format=onnx imgsz=1280 opset=12
```

then move the file to `models/yolov8n.onnx`.

## Run (dev, mock camera)

Default fixture is already included at `tests/fixtures/bird-sample.mp4`, so you
can run directly:

```bash
npm run dev
```

Or with env overrides:

```bash
VIDEO=tests/fixtures/bird-sample.mp4 FPS=2 npm run dev
```

Output:
- `logs/detections.log` — JSONL, one record per frame containing a bird
- `detections/<timestamp>.jpg` — frame with red bounding box drawn

## Run with ASCII terminal renderer

The renderer is an extension layer and does not change detector/logger/scarer
logic. It full-refreshes the terminal on each render (cursor home + clear +
repaint), so the video-like ASCII view stays pinned to the top.

```bash
RENDER_MODE=ascii ASCII_WIDTH=96 ASCII_HEIGHT=32 ASCII_FPS=4 npm run dev
```

Shortcut script:

```bash
npm run dev:ascii
```

When `RENDER_MODE=ascii`, the regular `[DETECT] ...` scrolling lines are
suppressed to avoid breaking the pinned frame. JSONL/file outputs are unchanged.

For USB-camera debug, use the realtime-oriented preset (lower capture size,
lower FPS, low-latency frame dropping):

```bash
npm run dev:usb:ascii:realtime
```

Or the full-1080p preset:

```bash
npm run dev:usb:ascii
```

## Run (USB webcam, V4L2)

```bash
CAMERA=usb DEVICE=/dev/video0 WIDTH=1920 HEIGHT=1080 FPS=5 npm run dev
```

Works on Pi 5 / any Linux for UVC-class USB webcams. On a fresh Pi, add your
user to the `video` group: `sudo usermod -aG video $USER` (re-login after).

### WSL2 note

WSL2 does **not** see Windows USB devices by default. You'll get a
`/dev/video0: No such file or directory` error. To use a webcam from WSL:

1. On Windows (PowerShell, admin): install `usbipd-win`
   ```powershell
   winget install usbipd
   ```
2. List devices and bind/attach the camera (replace `<busid>`):
   ```powershell
   usbipd list
   usbipd bind --busid <busid>
   usbipd attach --wsl --busid <busid>
   ```
3. In WSL, confirm: `ls /dev/video*` should show `/dev/video0`.

If you don't want to deal with USB pass-through, run on the Pi directly.

## Run (Pi 5, CSI camera via libcamera)

```bash
CAMERA=real SCARER=gpio npm start
```

`SCARER=gpio` is the option-γ wiring: pulses GPIO pin 17 HIGH for 2 s when a
bird is detected, debounced 30 s. No physical actuator is attached yet — wire
whatever you like (buzzer, relay, etc.) when ready.

## Env vars

| Var       | Default                      | Notes                                   |
|-----------|------------------------------|-----------------------------------------|
| `CAMERA`  | `mock`                       | `mock` / `usb` / `real`                 |
| `VIDEO`   | `tests/fixtures/bird-sample.mp4` | Only used when `CAMERA=mock`         |
| `DEVICE`  | `/dev/video0`                | Only used when `CAMERA=usb`             |
| `WIDTH`   | `1920`                       | Capture width (usb/real)                |
| `HEIGHT`  | `1080`                       | Capture height (usb/real)               |
| `FPS`     | `2`                          | Frames per second to process            |
| `MODEL`   | `models/yolov8n.onnx`        | ONNX model path                         |
| `SCARER`  | `noop`                       | `noop` or `gpio`                        |
| `RENDER_MODE` | `off`                    | `off` or `ascii`                        |
| `ASCII_WIDTH` | `96`                     | ASCII renderer width (chars)            |
| `ASCII_HEIGHT`| `32`                     | ASCII renderer height (rows)            |
| `ASCII_FPS`   | `4`                      | Max refresh rate for ASCII renderer     |
| `LOW_LATENCY` | `0`                      | USB only. `1` drops stale queued frames |

## Layout

```
src/
  camera/{MockCamera,UsbCamera,RealCamera}.ts
  detector/{BirdDetector,preprocess,postprocess}.ts
  scarer/{NoopScarer,GpioScarer}.ts
  logger/DetectionLogger.ts
  pipeline/Pipeline.ts
  utils/{index,drawBBox}.ts
  constants/index.ts
  types/index.ts
  index.ts
tests/
  fixtures/bird-sample.mp4          # 1080P rooftop clip, ~45s, 2 visible birds
  postprocess.test.ts               # unit: NMS / IoU
  parseYolov8Output.test.ts         # unit: YOLO output parsing & coord remap
  birdDetection.integration.test.ts # end-to-end against the fixture + model
scripts/
  download-model.sh
```

## Tests

```bash
npm test
```

Unit tests are pure-logic and always run. The integration test
(`birdDetection.integration.test.ts`) loads the real ONNX model and runs it
against `tests/fixtures/bird-sample.mp4`. It is automatically **skipped** when
`models/yolov8n.onnx` is missing — run `./scripts/download-model.sh` first to
include it.

## TODO

- [ ] Tune `CONF_THRESHOLD` after real-world testing
- [ ] Decide on actual physical scarer hardware (option α/β not in scope yet)
- [ ] Run code review with a different model (e.g. `codex`), save report under
      `./.tmp/review_report_YYYYMMDDhhmm.md`
- [ ] On-Pi long-run soak test (≥30 min stable)
