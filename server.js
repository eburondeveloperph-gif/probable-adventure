import express from 'express';
import multer from 'multer';
import cors from 'cors';
import fetch from 'node-fetch';
import FormData from 'form-data';

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

const GRADIO_URL = process.env.GRADIO_URL || 'http://localhost:7860';
const QWEN_URL = process.env.QWEN_URL || 'http://localhost:7861';
const PORT = process.env.PORT || 3335;

app.use(cors());
app.use(express.json());

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', backends: { gradio: GRADIO_URL, qwen: QWEN_URL } });
});

// TADA - Generate speech via Gradio
app.post('/api/generate', upload.single('voice_audio'), async (req, res) => {
  try {
    const {
      text,
      noise_temperature,
      acoustic_cfg_scale,
      duration_cfg_scale,
      flow_matching_steps,
      speed_up_factor,
      scorer
    } = req.body;

    console.log('TADA request:', text?.substring(0, 50) + '...');
    
    const response = await fetch(`${GRADIO_URL}/call/infer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [
          null,
          text,
          parseInt(flow_matching_steps) || 0,
          parseFloat(noise_temperature) || 0.9,
          parseFloat(acoustic_cfg_scale) || 1.6,
          parseFloat(duration_cfg_scale) || 1.0,
          parseInt(flow_matching_steps) || 20,
          'negative_step_output',
          0,
          1,
          scorer || 'likelihood',
          1.0,
          parseFloat(speed_up_factor) || 0.0,
          true
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`Gradio error: ${response.statusText}`);
    }

    const { event_id } = await response.json();

    for (let i = 0; i < 120; i++) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      const statusResponse = await fetch(`${GRADIO_URL}/call/infer/${event_id}`);
      if (statusResponse.ok) {
        const statusData = await statusResponse.json();
        if (statusData.completed) {
          return res.json({ success: true, data: statusData.output });
        }
      }
    }

    throw new Error('Generation timed out');

  } catch (error) {
    console.error('TADA error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Qwen3-TTS endpoint - proxies to local qwen-tts server
app.post('/api/generate/qwen', upload.single('reference_audio'), async (req, res) => {
  try {
    const { text, voice_id } = req.body;

    console.log('Qwen TTS request:', text?.substring(0, 50) + '...');

    // Proxy to local qwen-tts server
    const formData = new FormData();
    formData.append('text', text);
    formData.append('voice_id', voice_id || 'default');
    
    if (req.file) {
      formData.append('reference_audio', req.file.buffer, {
        filename: req.file.originalname,
        contentType: req.file.mimetype
      });
    }

    const response = await fetch(`${QWEN_URL}/generate`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      throw new Error(`Qwen TTS error: ${response.statusText}`);
    }

    const audioBuffer = await response.buffer();
    res.set({
      'Content-Type': 'audio/wav',
      'Content-Length': audioBuffer.length
    });
    res.send(audioBuffer);

  } catch (error) {
    console.error('Qwen TTS error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Fish S2 Pro endpoint
const FISH_URL = process.env.FISH_URL || 'http://localhost:7860';

app.post('/api/generate/fish', upload.single('ref_audio'), async (req, res) => {
  try {
    const { text, ref_text } = req.body;

    console.log('Fish S2 request:', text?.substring(0, 50) + '...');

    // Fish S2 uses Gradio API: /gradio_api/call/tts_inference
    const inputData = [
      text,
      null,  // ref_audio - need to handle file upload differently
      ref_text || '',
      1024,  // max_new_tokens
      200,   // chunk_length
      0.7,   // top_p
      1.2,   // repetition_penalty
      0.7    // temperature
    ];

    // Call Gradio API
    const response = await fetch(`${FISH_URL}/gradio_api/call/tts_inference`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: inputData })
    });

    if (!response.ok) {
      throw new Error(`Fish S2 error: ${response.statusText}`);
    }

    const { event_id } = await response.json();

    // Poll for result
    for (let i = 0; i < 60; i++) {
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      const statusResponse = await fetch(`${FISH_URL}/gradio_api/call/tts_inference/${event_id}`);
      if (statusResponse.ok) {
        const statusData = await statusResponse.json();
        if (statusData.completed && statusData.output) {
          const audioData = statusData.output.data?.[0];
          if (audioData) {
            // Handle different audio formats
            if (typeof audioData === 'object' && audioData.path) {
              const audioResponse = await fetch(`${FISH_URL}/file=${audioData.path}`);
              const audioBuffer = await audioResponse.buffer();
              res.set({ 'Content-Type': 'audio/wav' });
              return res.send(audioBuffer);
            } else if (typeof audioData === 'string' && audioData.startsWith('data:')) {
              const base64Data = audioData.split(',')[1];
              const audioBuffer = Buffer.from(base64Data, 'base64');
              res.set({ 'Content-Type': 'audio/wav' });
              return res.send(audioBuffer);
            }
          }
        }
      }
    }

    throw new Error('Generation timed out');

  } catch (error) {
    console.error('Fish S2 error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Fish S2 transcribe endpoint
app.post('/api/transcribe/fish', upload.single('audio'), async (req, res) => {
  try {
    const formData = new FormData();
    
    if (req.file) {
      formData.append('audio', req.file.buffer, {
        filename: req.file.originalname,
        contentType: req.file.mimetype
      });
    } else {
      return res.status(400).json({ error: 'No audio provided' });
    }

    const response = await fetch(`${FISH_URL}/gradio_api/call/transcribe_audio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: [null] })  // audio handled via upload
    });

    if (!response.ok) {
      throw new Error(`Transcribe error: ${response.statusText}`);
    }

    const { event_id } = await response.json();

    // Poll for result
    for (let i = 0; i < 30; i++) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      const statusResponse = await fetch(`${FISH_URL}/gradio_api/call/transcribe_audio/${event_id}`);
      if (statusResponse.ok) {
        const statusData = await statusResponse.json();
        if (statusData.completed && statusData.output) {
          return res.json({ text: statusData.output.data?.[0] || '' });
        }
      }
    }

    throw new Error('Transcription timed out');

  } catch (error) {
    console.error('Transcribe error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Streaming endpoint for TADA
app.get('/api/generate/stream', async (req, res) => {
  try {
    const { text, noise_temperature, acoustic_cfg_scale, duration_cfg_scale, flow_matching_steps, speed_up_factor, scorer } = req.query;

    const response = await fetch(`${GRADIO_URL}/call/generate_stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [
          null, text, 0,
          parseFloat(noise_temperature) || 0.9,
          parseFloat(acoustic_cfg_scale) || 1.6,
          parseFloat(duration_cfg_scale) || 1.0,
          parseInt(flow_matching_steps) || 20,
          'negative_step_output', 0, 1,
          scorer || 'likelihood', 1.0,
          parseFloat(speed_up_factor) || 0.0, true
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`Gradio error: ${response.statusText}`);
    }

    const { event_id } = await response.json();
    const sseResponse = await fetch(`${GRADIO_URL}/call/generate_stream/${event_id}`);
    
    if (!sseResponse.ok) {
      throw new Error('Failed to connect to event stream');
    }

    sseResponse.body.pipe(res);

  } catch (error) {
    console.error('Streaming error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`TTS API server running on port ${PORT}`);
  console.log(`TADA/Gradio: ${GRADIO_URL}`);
  console.log(`Qwen TTS: ${QWEN_URL}`);
});
