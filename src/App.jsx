import { useState, useRef, useEffect } from 'react'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || ''

const MODELS = [
  { id: 'kokoro', name: 'Kokoro.js (Browser)', description: '82M params, runs locally in browser', backend: 'client' },
  { id: 'qwen', name: 'Qwen3-TTS 0.6B', description: '600M params, voice cloning, 10 languages', backend: 'server' },
  { id: 'fish', name: 'Fish S2 Pro', description: 'Voice cloning, high quality', backend: 'server' }
]

const KOKORO_VOICES = [
  { id: 'af_sky', name: 'Sky', language: 'English (US)', gender: 'Female' },
  { id: 'af_nicole', name: 'Nicole', language: 'English (US)', gender: 'Female' },
  { id: 'af_sarah', name: 'Sarah', language: 'English (US)', gender: 'Female' },
  { id: 'am_adam', name: 'Adam', language: 'English (US)', gender: 'Male' },
  { id: 'am_michael', name: 'Michael', language: 'English (US)', gender: 'Male' },
  { id: 'bf_emma', name: 'Emma', language: 'English (UK)', gender: 'Female' },
  { id: 'bf_isabella', name: 'Isabella', language: 'English (UK)', gender: 'Female' },
  { id: 'bm_george', name: 'George', language: 'English (UK)', gender: 'Male' },
  { id: 'bm_lewis', name: 'Lewis', language: 'English (UK)', gender: 'Male' }
]

const QWEN_VOICES = [
  { id: 'Chelsie', name: 'Chelsie', description: 'Female, warm tone' },
  { id: 'Aaron', name: 'Aaron', description: 'Male, deep voice' },
  { id: 'Brenda', name: 'Brenda', description: 'Female, energetic' },
  { id: 'clone', name: 'Voice Clone', description: 'Clone from your audio (3s)' }
]

const FISH_VOICES = [
  { id: 'clone', name: 'Voice Clone', description: 'Upload 5-10s audio + transcription' }
]

const SAMPLE_TEXTS = [
  "Welcome to the future of text-to-speech. This is Kokoro running entirely in your browser.",
  "The quick brown fox jumps over the lazy dog. This classic sentence contains every letter of the alphabet.",
  "Artificial intelligence is transforming how we interact with technology, making our lives easier and more connected.",
  "Hello! I'm your AI voice assistant, ready to help you with anything you need today.",
  "The beauty of human voice lies in its ability to convey emotion, nuance, and meaning beyond just words."
]

function App() {
  const [text, setText] = useState(SAMPLE_TEXTS[0])
  const [selectedModel, setSelectedModel] = useState('kokoro')
  const [selectedVoice, setSelectedVoice] = useState('af_sky')
  const [voicePrompt, setVoicePrompt] = useState(null)
  const [voicePromptUrl, setVoicePromptUrl] = useState('')
  const [generatedAudio, setGeneratedAudio] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState('')
  const [generationHistory, setGenerationHistory] = useState([])
  const [showHistory, setShowHistory] = useState(false)
  const [copySuccess, setCopySuccess] = useState('')
  const [loadingProgress, setLoadingProgress] = useState('')
  const [kokoroReady, setKokoroReady] = useState(false)
  const [refText, setRefText] = useState('') // Reference text for Fish S2
  
  // Kokoro instance ref
  const kokoroRef = useRef(null)
  
  const audioRef = useRef(null)
  const fileInputRef = useRef(null)

  // Load Kokoro model on mount
  useEffect(() => {
    if (selectedModel === 'kokoro') {
      loadKokoro()
    }
  }, [selectedModel])

  const loadKokoro = async () => {
    if (kokoroRef.current) return
    
    try {
      setLoadingProgress('Loading Kokoro model...')
      const { KokoroTTS } = await import('kokoro-js')
      
      const modelId = 'onnx-community/Kokoro-82M-v1.0-ONNX'
      kokoroRef.current = await KokoroTTS.from_pretrained(modelId, {
        dtype: 'q8'
      })
      
      setKokoroReady(true)
      setLoadingProgress('Model loaded!')
      setTimeout(() => setLoadingProgress(''), 2000)
    } catch (err) {
      console.error('Failed to load Kokoro:', err)
      setError('Failed to load Kokoro model: ' + err.message)
    }
  }

  const handleVoiceUpload = (event) => {
    const file = event.target.files[0]
    if (file) {
      setVoicePrompt(file)
      setVoicePromptUrl(URL.createObjectURL(file))
    }
  }

  const handleModelChange = (modelId) => {
    setSelectedModel(modelId)
    setError('')
    setGeneratedAudio('')
    
    // Set appropriate voices for each model
    if (modelId === 'kokoro') {
      setSelectedVoice('af_sky')
    } else if (modelId === 'qwen') {
      setSelectedVoice('default')
    }
  }

  const getVoicesForModel = () => {
    if (selectedModel === 'kokoro') return KOKORO_VOICES
    if (selectedModel === 'qwen') return QWEN_VOICES
    if (selectedModel === 'fish') return FISH_VOICES
    return []
  }

  const generateSpeech = async () => {
    if (!text.trim()) {
      setError('Please enter text to generate speech')
      return
    }

    setIsGenerating(true)
    setError('')
    setGeneratedAudio('')

    try {
      if (selectedModel === 'kokoro') {
        await generateWithKokoro()
      } else if (selectedModel === 'qwen') {
        await generateWithQwen()
      } else if (selectedModel === 'fish') {
        await generateWithFish()
      }
    } catch (err) {
      console.error('Generation error:', err)
      setError(err.message || 'Failed to generate speech')
    } finally {
      setIsGenerating(false)
    }
  }

  const generateWithKokoro = async () => {
    if (!kokoroRef.current) {
      await loadKokoro()
    }

    setLoadingProgress('Generating with Kokoro...')
    const audio = await kokoroRef.current.generate(text, {
      voice: selectedVoice
    })
    
    // Convert to audio URL using toBlob()
    const audioBlob = audio.toBlob()
    const audioUrl = URL.createObjectURL(audioBlob)
    setGeneratedAudio(audioUrl)
    setLoadingProgress('')
    
    addToHistory('kokoro', selectedVoice, audioUrl)
  }

  const generateWithQwen = async () => {
    const formData = new FormData()
    formData.append('text', text)
    formData.append('voice_id', selectedVoice)
    formData.append('model', 'qwen-0.6b')
    
    if (voicePrompt && selectedVoice === 'clone') {
      formData.append('reference_audio', voicePrompt)
    }

    const response = await fetch(`${API_URL}/api/generate/qwen`, {
      method: 'POST',
      body: formData
    })

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}))
      throw new Error(errData.error || 'Qwen TTS generation failed')
    }

    const blob = await response.blob()
    const audioUrl = URL.createObjectURL(blob)
    setGeneratedAudio(audioUrl)
    
    addToHistory('qwen', selectedVoice, audioUrl)
  }

  const generateWithFish = async () => {
    const formData = new FormData()
    formData.append('text', text)
    formData.append('ref_text', refText)
    
    if (voicePrompt) {
      formData.append('ref_audio', voicePrompt)
    }

    const response = await fetch(`${API_URL}/api/generate/fish`, {
      method: 'POST',
      body: formData
    })

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}))
      throw new Error(errData.error || 'Fish S2 generation failed')
    }

    const blob = await response.blob()
    const audioUrl = URL.createObjectURL(blob)
    setGeneratedAudio(audioUrl)
    
    addToHistory('fish', selectedVoice, audioUrl)
  }

  const addToHistory = (model, voice, audioUrl) => {
    setGenerationHistory(prev => [{
      id: Date.now(),
      text: text.substring(0, 80) + (text.length > 80 ? '...' : ''),
      model,
      voice,
      timestamp: new Date().toLocaleTimeString(),
      audioUrl
    }, ...prev.slice(0, 19)])
  }

  const copyTextToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopySuccess(true)
      setTimeout(() => setCopySuccess(false), 2000)
    } catch (err) {
      console.error('Copy failed:', err)
    }
  }

  const downloadAudio = () => {
    if (generatedAudio) {
      const a = document.createElement('a')
      a.href = generatedAudio
      a.download = `${selectedModel}-output-${Date.now()}.wav`
      a.click()
    }
  }

  const clearAll = () => {
    setText('')
    setVoicePrompt(null)
    setVoicePromptUrl('')
    setGeneratedAudio('')
    setError('')
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const loadFromHistory = (item) => {
    setText(item.text.replace('...', ''))
    if (item.audioUrl) {
      setGeneratedAudio(item.audioUrl)
    }
    setShowHistory(false)
  }

  const deleteHistoryItem = (id) => {
    setGenerationHistory(prev => prev.filter(item => item.id !== id))
  }

  const currentVoices = getVoicesForModel()
  const currentModel = MODELS.find(m => m.id === selectedModel)

  return (
    <div className="app">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="logo-section">
          <h1 className="logo">TTS Studio</h1>
          <p className="logo-subtitle">Kokoro / Qwen3 / Fish S2</p>
        </div>

        <div className="sidebar-section">
          <h3 className="sidebar-section-title">Model</h3>
          
          <div className="control-card">
            <label className="control-label">Select Model</label>
            <select
              className="control-select"
              value={selectedModel}
              onChange={(e) => handleModelChange(e.target.value)}
            >
              {MODELS.map(model => (
                <option key={model.id} value={model.id}>
                  {model.name}
                </option>
              ))}
            </select>
            <p className="voice-description" style={{ marginTop: '8px', fontSize: '0.75rem' }}>
              {currentModel?.description}
            </p>
          </div>

          {loadingProgress && (
            <div className="control-card" style={{ background: 'rgba(169, 62, 23, 0.1)' }}>
              <p style={{ color: 'var(--accent-orange)', fontSize: '0.85rem', margin: 0 }}>
                {loadingProgress}
              </p>
            </div>
          )}
        </div>

        <div className="sidebar-section">
          <h3 className="sidebar-section-title">Voice Settings</h3>
          
          <div className="control-card">
            <label className="control-label">Voice</label>
            <select
              className="control-select"
              value={selectedVoice}
              onChange={(e) => setSelectedVoice(e.target.value)}
            >
              {currentVoices.map(voice => (
                <option key={voice.id} value={voice.id}>
                  {voice.name} {voice.language ? `(${voice.language})` : ''}
                </option>
              ))}
            </select>
          </div>

          {selectedModel === 'qwen' && (
            <div className="control-card">
              <label className="control-label">Voice Clone Audio (3s sample)</label>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleVoiceUpload}
                style={{ display: 'none' }}
                id="voice-upload"
              />
              <label htmlFor="voice-upload" className="upload-button-small">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/>
                  <line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
                {voicePrompt ? voicePrompt.name : 'Upload Voice Sample'}
              </label>
              {voicePromptUrl && (
                <div style={{ marginTop: '8px' }}>
                  <audio controls src={voicePromptUrl} className="voice-preview" />
                  <button 
                    onClick={() => { setVoicePrompt(null); setVoicePromptUrl(''); }}
                    style={{ 
                      marginTop: '4px', 
                      fontSize: '0.7rem', 
                      color: 'var(--accent-pink)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    Remove
                  </button>
                </div>
              )}
              {voicePrompt && (
                <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '8px' }}>
                  Select "Voice Clone" as voice, then generate to clone this voice.
                </p>
              )}
            </div>
          )}

          {selectedModel === 'fish' && (
            <div className="control-card">
              <label className="control-label">Voice Cloning (Fish S2)</label>
              <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                Upload 5-10s clean audio + its transcription
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleVoiceUpload}
                style={{ display: 'none' }}
                id="voice-upload-fish"
              />
              <label htmlFor="voice-upload-fish" className="upload-button-small">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/>
                  <line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
                {voicePrompt ? voicePrompt.name : 'Upload Reference Audio'}
              </label>
              {voicePromptUrl && (
                <div style={{ marginTop: '8px' }}>
                  <audio controls src={voicePromptUrl} className="voice-preview" />
                </div>
              )}
              <input
                type="text"
                className="control-select"
                placeholder="Reference audio transcription..."
                value={refText}
                onChange={(e) => setRefText(e.target.value)}
                style={{ marginTop: '8px' }}
              />
            </div>
          )}
        </div>

        <div className="sidebar-section">
          <h3 className="sidebar-section-title">History</h3>
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="action-btn-small"
            style={{ width: '100%', marginBottom: '8px' }}
          >
            {showHistory ? 'Hide' : 'View All'} ({generationHistory.length})
          </button>

          {showHistory && (
            <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
              {generationHistory.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center', padding: '16px' }}>
                  No generations yet
                </p>
              ) : (
                generationHistory.map((item) => (
                  <div
                    key={item.id}
                    className="history-item"
                    onClick={() => loadFromHistory(item)}
                  >
                    <div className="history-item-content">
                      <p className="history-text">{item.text}</p>
                      <p className="history-meta">{item.model} | {item.voice}</p>
                    </div>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteHistoryItem(item.id); }}
                      className="history-delete"
                    >
                      x
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content">
        <header className="main-header">
          <div>
            <h2 className="page-title">Text to Speech</h2>
            <p className="page-subtitle">
              {selectedModel === 'kokoro' 
                ? 'Running locally in your browser (Kokoro.js)' 
                : `Using ${currentModel?.name} backend`}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {selectedModel === 'kokoro' && (
              <span className={`status-badge ${kokoroReady ? 'ready' : 'loading'}`}>
                {kokoroReady ? 'Model Ready' : 'Loading...'}
              </span>
            )}
          </div>
        </header>

        {error && (
          <div className="error-alert">
            {error}
          </div>
        )}

        {/* Text Input */}
        <div className="text-card">
          <div className="text-card-header">
            <h3 className="card-title">Text Input</h3>
            <div className="text-actions">
              <button onClick={copyTextToClipboard} className="action-btn-small">
                {copySuccess ? 'Copied!' : 'Copy'}
              </button>
              <button onClick={clearAll} className="action-btn-small">Clear</button>
            </div>
          </div>
          <textarea
            className="text-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Enter text to convert to speech..."
            rows={6}
          />
          <div className="text-footer">
            <span className="char-count">{text.length} characters</span>
            <div className="sample-texts">
              <span className="sample-label">Sample:</span>
              {SAMPLE_TEXTS.slice(0, 3).map((sample, i) => (
                <button
                  key={i}
                  onClick={() => setText(sample)}
                  className="sample-btn"
                >
                  {i + 1}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Generate Buttons */}
        <div className="generate-section">
          {selectedModel === 'fish' && voicePrompt && refText && (
            <button
              className="generate-button primary"
              onClick={generateSpeech}
              disabled={isGenerating || !text.trim()}
            >
              {isGenerating ? (
                <>
                  <div className="spinner"></div>
                  Cloning Voice...
                </>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/>
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
                    <line x1="12" y1="19" x2="12" y2="22"/>
                  </svg>
                  Clone Voice
                </>
              )}
            </button>
          )}
          <button
            className={`generate-button ${selectedModel === 'fish' && voicePrompt ? 'secondary' : 'primary'}`}
            onClick={generateSpeech}
            disabled={isGenerating || !text.trim() || (selectedModel === 'kokoro' && !kokoroReady)}
          >
            {isGenerating ? (
              <>
                <div className="spinner"></div>
                {loadingProgress || 'Generating...'}
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="5 3 19 12 5 21 5 3"/>
                </svg>
                Generate Speech
              </>
            )}
          </button>
        </div>

        {/* Audio Output */}
        {generatedAudio && (
          <div className="output-card">
            <div className="output-header">
              <h3 className="card-title">Generated Audio</h3>
              <button onClick={downloadAudio} className="download-btn">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="7 10 12 15 17 10"/>
                  <line x1="12" y1="15" x2="12" y2="3"/>
                </svg>
                Download
              </button>
            </div>
            <div className="audio-output">
              <audio
                key={generatedAudio}
                ref={audioRef}
                controls
                autoPlay
                src={generatedAudio}
                className="audio-player"
              />
              <div className="waveform-visualizer-static">
                {Array.from({ length: 48 }).map((_, i) => (
                  <div
                    key={i}
                    className="waveform-bar-static"
                    style={{
                      height: `${10 + Math.random() * 60}%`,
                      animationDelay: `${i * 0.02}s`
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Info Card */}
        <div className="info-card">
          <h3 className="info-title">Available Models</h3>
          <div className="info-features">
            <div className="feature">
              <span className="feature-icon">🧠</span>
              <span className="feature-name">Kokoro.js</span>
              <span className="feature-desc">82M params, browser-based</span>
            </div>
            <div className="feature">
              <span className="feature-icon">🗣️</span>
              <span className="feature-name">Qwen3-TTS</span>
              <span className="feature-desc">0.6B params, voice cloning</span>
            </div>
            <div className="feature">
              <span className="feature-icon">🐟</span>
              <span className="feature-name">Fish S2 Pro</span>
              <span className="feature-desc">Voice cloning</span>
            </div>
            <div className="feature">
              <span className="feature-icon">⚡</span>
              <span className="feature-name">Real-time</span>
              <span className="feature-desc">Fast inference</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

export default App
