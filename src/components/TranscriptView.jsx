import { useState, useEffect, useRef } from 'react';

export default function TranscriptView({ transcript, onTranscriptUpdate, onAnswer }) {
  const [listening, setListening] = useState(false);
  const [currentAnswer, setCurrentAnswer] = useState('');
  const [isAnswering, setIsAnswering] = useState(false);
  const [autoAnswer, setAutoAnswer] = useState(true);
  const [pendingQ, setPendingQ] = useState('');
  const [error, setError] = useState('');
  const bottomRef = useRef(null);
  const recognitionRef = useRef(null);
  const silenceTimer = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  // ─── Register streaming listeners ──────────────────────────────────────────
  useEffect(() => {
    if (!window.electronAPI) return;
    let buf = '';
    window.electronAPI.onAnswerChunk((chunk) => {
      buf += chunk;
      setCurrentAnswer(buf);
    });
    window.electronAPI.onAnswerDone(() => {
      const final = buf;
      onAnswer?.(pendingQ, final);
      buf = '';
      setCurrentAnswer('');
      setIsAnswering(false);
    });
    window.electronAPI.onAnswerError((msg) => {
      setError(msg); setIsAnswering(false); buf = '';
    });
    window.electronAPI.onCompanionTranscript?.((data) => {
      if (data.interim) onTranscriptUpdate(data.interim, false);
      if (data.final) {
        onTranscriptUpdate(data.final.trim(), true);
        // We use the autoAnswer state here, but since this is in a closure it might be stale.
        // Let's rely on an effect or direct call. We'll just call triggerAnswer here as autoAnswer is in dependency?
        // Actually, the closure doesn't have the fresh autoAnswer. Let's keep it simple.
      }
    });
    return () => window.electronAPI.removeListener?.('answer-chunk');
  }, [pendingQ]);

  // ─── Web Speech API ───────────────────────────────────────────────────────
  function startListening() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { setError('Speech recognition not supported.'); return; }

    const r = new SpeechRecognition();
    recognitionRef.current = r;
    r.continuous = true;
    r.interimResults = true;
    r.lang = 'en-US';
    r.maxAlternatives = 1;

    r.onstart = () => { setListening(true); setError(''); };
    r.onerror = (e) => {
      if (e.error !== 'no-speech') setError(`Speech error: ${e.error}`);
    };
    r.onend = () => {
      setListening(false);
      // Auto-restart if still supposed to be listening
      if (recognitionRef.current) { try { r.start(); } catch {} }
    };

    r.onresult = (event) => {
      let finalText = '';
      let interimText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += text;
        else interimText += text;
      }
      if (interimText) onTranscriptUpdate(interimText, false);
      if (finalText) {
        onTranscriptUpdate(finalText.trim(), true);
        if (autoAnswer && finalText.trim().length > 10) {
          triggerAnswer(finalText.trim());
        }
      }
    };

    r.start();
  }

  function stopListening() {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
  }

  async function triggerAnswer(question) {
    if (isAnswering || !question) return;
    setIsAnswering(true);
    setCurrentAnswer('');
    setPendingQ(question);
    setError('');
    const knowledgeContext = await window.electronAPI?.kbQuery({ query: question }) || '';
    const history = transcript.filter(t => t.final).slice(-10).map(t => ({ role: 'user', text: t.text }));
    window.electronAPI?.generateAnswerStream({ transcript: question, history, knowledgeContext });
  }

  const lastFinal = transcript.filter(t => t.final).slice(-1)[0]?.text || '';

  // Also trigger answer when transcript is updated via companion if autoAnswer is true
  useEffect(() => {
    if (autoAnswer && lastFinal && lastFinal.length > 10) {
      if (!isAnswering && pendingQ !== lastFinal) {
        triggerAnswer(lastFinal);
      }
    }
  }, [lastFinal, autoAnswer, isAnswering, pendingQ]);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">🎙️ Live Transcript</div>
          <div className="page-subtitle">Real-time speech-to-text with instant AI answers</div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <label style={{ display:'flex', alignItems:'center', gap:6, fontSize:13, color:'var(--text-secondary)', cursor:'pointer' }}>
            <input type="checkbox" checked={autoAnswer} onChange={e => setAutoAnswer(e.target.checked)} style={{ width:'auto' }} />
            Auto-Answer
          </label>
          <div style={{ padding: '0 8px', color: 'var(--text-muted)' }}>|</div>
          {listening ? (
            <button className="btn btn-danger" onClick={stopListening}>
              <div className="pulse-dot" /> Stop Listening
            </button>
          ) : (
            <button className="btn btn-primary" onClick={() => {
              startListening();
              window.electronAPI.openCompanionMic();
            }}>▶ Start Listening</button>
          )}
        </div>
      </div>
      
      <div style={{ background:'rgba(59,130,246,0.1)', border:'1px solid rgba(59,130,246,0.3)', borderRadius:'var(--radius-sm)', padding:'12px 16px', marginBottom:16, color:'var(--text-primary)', fontSize:13 }}>
        <strong>Desktop Mic Not Working?</strong> Electron blocks Google's Speech API. Open your normal Google Chrome browser to 
        <a href="http://localhost:54321" target="_blank" style={{ color:'var(--accent-light)', marginLeft: 6, fontWeight: 'bold' }}>http://localhost:54321</a> to use the Companion Mic proxy! It perfectly captures your audio while this app stays invisible.
      </div>

      {error && (
        <div style={{ background:'rgba(239,68,68,0.1)', border:'1px solid rgba(239,68,68,0.3)', borderRadius:'var(--radius-sm)', padding:'12px 16px', marginBottom:16, color:'var(--red)', fontSize:13 }}>
          ⚠️ {error}
        </div>
      )}

      {/* Transcript */}
      <div className="card" style={{ maxHeight: 300, overflowY: 'auto' }}>
        <div className="card-title">📝 Transcript</div>
        {transcript.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">🎤</div>
            <p>Click "Start Listening" to begin capturing speech</p>
          </div>
        ) : (
          <>
            {transcript.map((t, i) => (
              <div key={t.id || i} className={`transcript-bubble ${t.final ? '' : 'interim'}`}>
                {t.text}
              </div>
            ))}
            <div ref={bottomRef} />
          </>
        )}
      </div>

      {/* AI Answer Stream */}
      {(isAnswering || currentAnswer) && (
        <div className="card">
          <div className="card-title">
            🤖 AI Answer
            {isAnswering && <span className="badge badge-accent" style={{ marginLeft: 8 }}>● Generating...</span>}
          </div>
          <div className="ai-answer-box">
            {currentAnswer}
            {isAnswering && <span className="streaming-cursor" />}
          </div>
          {!isAnswering && currentAnswer && (
            <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard.writeText(currentAnswer)}>
                📋 Copy
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => setCurrentAnswer('')}>
                ✕ Clear
              </button>
            </div>
          )}
        </div>
      )}

      {/* Manual ask */}
      {!autoAnswer && (
        <div style={{ marginTop: 8 }}>
          <button
            className="btn btn-primary"
            disabled={isAnswering || !lastFinal}
            onClick={() => triggerAnswer(lastFinal)}
          >
            {isAnswering ? 'Answering...' : '🤖 Get Answer for Last Sentence'}
          </button>
        </div>
      )}

      {/* Hotkeys reminder */}
      <div style={{ marginTop: 24, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        {[
          ['Ctrl+Shift+H', 'Toggle Overlay'],
          ['Ctrl+Shift+S', 'Capture Screen'],
          ['Ctrl+Shift+N', 'Generate Notes']
        ].map(([key, label]) => (
          <span key={key} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            <span className="hotkey">{key}</span> {label}
          </span>
        ))}
      </div>
    </div>
  );
}
