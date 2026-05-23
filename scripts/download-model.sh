#!/usr/bin/env bash
# Export YOLOv8n to ONNX (640x640) and place it at models/yolov8n.onnx.
# Requires Python 3.8+ with pip access.
set -euo pipefail

mkdir -p models

if [ -f models/yolov8n.onnx ]; then
  echo "models/yolov8n.onnx already exists, skipping."
  exit 0
fi

echo "Installing ultralytics in a temporary venv..."
python3 -m venv .venv-export
# shellcheck disable=SC1091
source .venv-export/bin/activate
pip install --upgrade pip
pip install ultralytics

echo "Exporting yolov8n to ONNX (imgsz=1280 for better small-bird recall)..."
yolo export model=yolov8n.pt format=onnx imgsz=1280 opset=12

mv yolov8n.onnx models/yolov8n.onnx
echo "Done. Model at models/yolov8n.onnx"

deactivate
rm -rf .venv-export
