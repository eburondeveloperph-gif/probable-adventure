# TTS Studio

Multi-backend TTS frontend supporting Kokoro.js, Qwen3-TTS 0.6B, and TADA.

## Models

| Model | Backend | Voice Clone | Languages |
|-------|---------|-------------|-----------|
| **Kokoro.js** | Browser (Transformers.js) | No | EN (US/UK) |
| **Qwen3-TTS 0.6B** | Python server | Yes (3s audio) | 10 languages |
| **TADA** | Gradio server | Yes | EN |

## Architecture

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Frontend   │────▶│  API Server  │────▶│   Backends   │
│  (React)     │     │  (Express)   │     │              │
│  :3333       │     │  :3335       │     │ - Kokoro.js  │
└──────────────┘     └──────────────┘     │   (browser)  │
                                          │ - Qwen :7861 │
                                          │ - TADA :7860 │
                                          └──────────────┘
```

## Setup

### 1. Install dependencies
```bash
cd /Users/eburon/tada-tts-frontend
npm install
```

### 2. Start backends

**Kokoro.js** - Runs in browser, no setup needed.

**Qwen3-TTS 0.6B:**
```bash
# Install qwen-tts
pip install -U qwen-tts

# Start Qwen server
npm run qwen
# or: python qwen_server.py
```

**TADA (optional):**
```bash
cd /Users/eburon/tts-tada/tada
source env/bin/activate
python app.py
```

### 3. Start frontend
```bash
npm start
```

Open http://localhost:3333

## Ports

| Service | Port |
|---------|------|
| Frontend | 3333 |
| API Server | 3335 |
| Qwen TTS | 7861 |
| TADA Gradio | 7860 |

## Kokoro Voices

- **US English**: Sky, Nicole, Sarah, Adam, Michael
- **UK English**: Emma, Isabella, George, Lewis
