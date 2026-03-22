#!/usr/bin/env python3
"""Qwen3-TTS Server - runs Qwen3-TTS-0.6B-Base locally"""

import os
import torch
import soundfile as sf
import io
import numpy as np
import urllib.request
from flask import Flask, request, send_file
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

try:
    from qwen_tts import Qwen3TTSModel

    HAS_QWEN = True
except ImportError:
    HAS_QWEN = False
    print("WARNING: qwen-tts not installed")

model = None
MODEL_ID = "Qwen/Qwen3-TTS-12Hz-0.6B-Base"
SAMPLE_URL = "https://qianwen-res.oss-cn-beijing.aliyuncs.com/Qwen3-TTS-Repo/clone.wav"
SAMPLE_PATH = "/tmp/qwen_ref_sample.wav"


def load_model():
    global model
    if not HAS_QWEN:
        return False

    if model is None:
        print(f"Loading {MODEL_ID}...")
        # Use CPU for stability (MPS has numerical issues with Qwen3-TTS)
        device = "cpu"

        model = Qwen3TTSModel.from_pretrained(
            MODEL_ID,
            device_map=device,
            dtype=torch.float32,
        )
        print(f"Model loaded on {device}")

    return True


def ensure_sample_audio():
    """Download sample reference audio if not exists"""
    if not os.path.exists(SAMPLE_PATH):
        print("Downloading reference audio...")
        urllib.request.urlretrieve(SAMPLE_URL, SAMPLE_PATH)
        print("Done")


@app.route("/health", methods=["GET"])
def health():
    return {
        "status": "ok",
        "model": MODEL_ID,
        "model_loaded": model is not None,
        "qwen_installed": HAS_QWEN,
    }


@app.route("/generate", methods=["POST"])
def generate():
    if not HAS_QWEN:
        return {"error": "qwen-tts not installed"}, 501

    if model is None:
        if not load_model():
            return {"error": "Failed to load model"}, 500

    try:
        text = request.form.get("text", "")
        if not text:
            return {"error": "No text provided"}, 400

        print(f"Generating: {text[:50]}...")

        # Get reference audio
        ref_audio = request.files.get("reference_audio")

        if ref_audio:
            ref_path = "/tmp/qwen_user_ref.wav"
            ref_audio.save(ref_path)
        else:
            ensure_sample_audio()
            ref_path = SAMPLE_PATH

        # Generate voice clone
        wavs, sr = model.generate_voice_clone(
            text=text, ref_audio=ref_path, x_vector_only_mode=True, language="english"
        )

        # Convert to WAV
        audio_buffer = io.BytesIO()
        sf.write(audio_buffer, wavs[0], sr, format="WAV")
        audio_buffer.seek(0)

        print(f"Generated {len(wavs[0]) / sr:.2f}s audio")

        return send_file(
            audio_buffer,
            mimetype="audio/wav",
            as_attachment=True,
            download_name="qwen-output.wav",
        )

    except Exception as e:
        print(f"Error: {e}")
        import traceback

        traceback.print_exc()
        return {"error": str(e)}, 500


if __name__ == "__main__":
    port = int(os.environ.get("QWEN_PORT", 7861))
    print(f"Qwen3-TTS Server - {MODEL_ID}")
    print(f"Device: {'MPS' if torch.backends.mps.is_available() else 'CPU'}")

    if HAS_QWEN:
        load_model()

    print(f"Listening on port {port}")
    app.run(host="0.0.0.0", port=port, debug=False)
