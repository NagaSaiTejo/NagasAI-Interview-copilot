import { useState, useEffect, useRef } from 'react';
import './overlay.css';

export default function Overlay() {
  const [transcript, setTranscript]     = useState([]);
  const [answer, setAnswer]             = useState('');
  const [isAnswering, setIsAnswering]   = useState(false);
  const [listening, setListening]       = useState(false);
  const [showTranscript, setShowTranscript] = useState(true);
  const [error, setError]               = useState('');
  const [pendingQ, setPendingQ]         = useState('');
  const transcriptRef = useRef(null);
  const answerRef     = useRef(null);
  const recognitionRef = useRef(null);
  const answerBuf      = useRef('');
  const lastTriggerTime = useRef(0);

  // ─── Register IPC streaming listeners ──────────────────────────────────────
  useEffect(() => {
    if (!window.electronAPI) return;

    window.electronAPI.onAnswerChunk((chunk) => {
      answerBuf.current += chunk;
      setAnswer(answerBuf.current);
      answerRef.current?.scrollIntoView({ behavior: 'smooth' });
    });

    window.electronAPI.onAnswerDone(() => {
      setIsAnswering(false);
    });

    window.electronAPI.onAnswerError((msg) => {
      setError(msg); setIsAnswering(false);
    });

    window.electronAPI.onScreenshot((img) => {
      // forward to coding analysis
      window.electronAPI.analyzeScreenshot({ imageDataUrl: img }).then(r => {
        if (r.answer) { answerBuf.current = r.answer; setAnswer(r.answer); }
      });
    });

    window.electronAPI.onCompanionTranscript?.((data) => {
      let finalText = data.final ? data.final.trim() : '';
      let interimText = data.interim ? data.interim : '';
      
      setTranscript(prev => {
        const updated = [...prev];
        if (interimText) {
          if (updated.length && !updated[updated.length - 1].final)
            updated[updated.length - 1] = { text: interimText, final: false };
          else
            updated.push({ text: interimText, final: false, id: Date.now() });
        }
        if (finalText) {
          if (updated.length && !updated[updated.length - 1].final)
            updated[updated.length - 1] = { text: finalText, final: true, id: Date.now() };
          else
            updated.push({ text: finalText, final: true, id: Date.now() });
          
          triggerAnswer(finalText);
        }
        return updated.slice(-50);
      });
    });

    return () => window.electronAPI.removeAnswerListeners?.();
  }, []);

  // Auto-scroll transcript
  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: 'smooth' });
  }, [transcript]);

  // ─── Web Speech API ───────────────────────────────────────────────────────
  function startListening() {
    setError('Host blocks native mic. Use Proxy Mic at http://localhost:54321');
  }

  function stopListening() {
    // No-op for proxy mic
    setListening(false);
  }

  async function triggerAnswer(question) {
    if (!question || question.length < 8 || isAnswering) return;
    
    // Rate limit: 12 seconds between triggers to stay under 10 RPM
    const now = Date.now();
    if (now - lastTriggerTime.current < 12000) {
      console.warn('[Overlay] Throttling AI request to prevent 429.');
      return;
    }
    lastTriggerTime.current = now;

    setIsAnswering(true);
    setError('');
    answerBuf.current = '';
    setAnswer('');
    setPendingQ(question);
    const knowledgeContext = await window.electronAPI?.kbQuery({ query: question }) || '';
    window.electronAPI?.generateAnswerStream({ transcript: question, history: [], knowledgeContext });
  }

  function clearAll() {
    setTranscript([]); setAnswer(''); setError('');
    answerBuf.current = '';
  }

  return (
    <div className="overlay-container">
      {/* Header */}
      <div className="overlay-header">
        <div className="overlay-logo">⚡ NagasAI</div>
        {listening && <div className="pulse-dot" title="Listening..." />}
        <div className="overlay-controls">
          <button className={`overlay-btn ${listening ? 'active' : ''}`}
                  onClick={() => {
                    if (listening) {
                      stopListening();
                    } else {
                      startListening();
                      window.electronAPI.openCompanionMic();
                    }
                  }}
                  title={listening ? "Stop" : "Start listening"}>
            {listening ? "⏹" : "▶"}
          </button>
          <button className="overlay-btn" onClick={() => setShowTranscript(s => !s)} title="Toggle transcript">
            {showTranscript ? '📝' : '💬'}
          </button>
          <button className="overlay-btn" onClick={clearAll} title="Clear all">🗑</button>
          <button className="overlay-btn danger" onClick={() => window.electronAPI?.hideOverlay()} title="Hide (Ctrl+Shift+H)">✕</button>
        </div>
      </div>

      {error && (
        <div style={{ background:'rgba(239,68,68,0.15)', padding:'8px 14px', fontSize:11, color:'#ef4444', flexShrink:0 }}>
          ⚠️ {error}
        </div>
      )}

      {/* Transcript panel */}
      {showTranscript && (
        <>
          <div className="section-label">
            <div className="dot" style={{ background: listening ? '#ef4444' : '#505070' }} />
            Live Transcript
          </div>
          <div className="section-scroll" style={{ maxHeight: 180, flexShrink: 0 }} ref={transcriptRef}>
            {transcript.length === 0 ? (
              <div className="overlay-empty">
                {listening ? 'Listening for speech...' : 'Press ▶ to start listening'}
              </div>
            ) : (
              transcript.map((t, i) => (
                <div key={t.id || i} className={`transcript-entry ${t.final ? 'final' : 'interim'}`}>
                  {t.text}
                </div>
              ))
            )}
          </div>
          <div className="overlay-divider" />
        </>
      )}

      {/* AI Answer panel */}
      <div className="section-label">
        <div className="dot" style={{ background: isAnswering ? '#7c3aed' : '#505070' }} />
        AI Answer
        {isAnswering && <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--accent-light)', fontWeight: 700 }}>◈ LIVE</span>}
      </div>
      <div className="section-scroll" ref={answerRef}>
        {!answer && !isAnswering ? (
          <div className="overlay-empty">AI answers will appear here automatically</div>
        ) : (
          <div className="ai-answer">
            {answer}
            {isAnswering && <span className="streaming-cursor" />}
          </div>
        )}
      </div>

      {/* Status bar */}
      <div className="overlay-status">
        <span style={{ color: 'var(--accent-light)', fontWeight: 700 }}>🛡️ INVISIBLE</span>
        <span>•</span>
        <span>{listening ? '🎙️ Listening' : '⏸ Paused'}</span>
        <span style={{ marginLeft: 'auto', opacity: 0.5 }}>Ctrl+Shift+H to hide</span>
      </div>
    </div>
  );
}
