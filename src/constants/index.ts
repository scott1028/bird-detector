// Project-wide constants.

// YOLOv8 input size (square letterboxed). Larger -> better small-object recall,
// ~4x compute when doubled. 1280 chosen so distant birds (~60-80 px in a 1080P
// frame) become ~40-50 px after letterbox, within the model's detection range.
export const INPUT_SIZE = 1280;

// COCO class id for 'bird'.
export const BIRD_CLASS_ID = 14;

// Detection thresholds.
export const CONF_THRESHOLD = 0.5;
export const IOU_THRESHOLD = 0.45;

// Default model path (relative to project root).
export const MODEL_PATH = 'models/yolov8n.onnx';

// Default scarer debounce: don't re-trigger within this window.
export const SCARER_DEBOUNCE_MS = 30_000;

// Default GPIO pin & pulse duration when GpioScarer is enabled.
export const GPIO_PIN = 17;
export const GPIO_PULSE_MS = 2_000;

// Default MockCamera frame rate (frames per second).
export const MOCK_FPS = 2;

// Output directories.
export const DETECTIONS_DIR = 'detections';
export const LOGS_DIR = 'logs';
