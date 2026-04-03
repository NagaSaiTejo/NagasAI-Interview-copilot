import { useState, useEffect } from 'react';

export default function CodingPanel({ screenshot, onScreenshot }) {
  const [solution, setSolution] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Auto-analyze when screenshot arrives
  useEffect(() => {
    if (screenshot) analyze(screenshot);
  }, [screenshot]);

  async function analyze(img) {
    setLoading(true); setSolution(''); setError('');
    try {
      const result = await window.electronAPI.analyzeScreenshot({ imageDataUrl: img });
      if (result.error) setError(result.error);
      else setSolution(result.answer);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function captureAndAnalyze() {
    setLoading(true); setError('');
    try {
      const img = await window.electronAPI.captureScreen();
      onScreenshot(img);
    } catch (e) {
      setError(e.message); setLoading(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">💻 Coding Assistant</div>
          <div className="page-subtitle">Capture screen to solve LeetCode / HackerRank / coding problems</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn-primary" onClick={captureAndAnalyze} disabled={loading}>
            {loading ? '🔄 Analyzing...' : '📸 Capture Screen'}
          </button>
          {screenshot && (
            <button className="btn btn-secondary" onClick={() => { onScreenshot(null); setSolution(''); }}>
              ✕ Clear
            </button>
          )}
        </div>
      </div>

      <div style={{ background:'rgba(124,58,237,0.06)', border:'1px dashed rgba(124,58,237,0.3)', borderRadius:'var(--radius-sm)', padding:'12px 16px', marginBottom:20, fontSize:13, color:'var(--text-secondary)' }}>
        💡 Press <span className="hotkey">Ctrl+Shift+S</span> anywhere to instantly capture and analyze a coding problem.
      </div>

      {error && (
        <div style={{ background:'rgba(239,68,68,0.1)', border:'1px solid rgba(239,68,68,0.3)', borderRadius:'var(--radius-sm)', padding:'12px 16px', marginBottom:16, color:'var(--red)', fontSize:13 }}>
          ⚠️ {error}
        </div>
      )}

      {screenshot && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-title">📸 Captured Screenshot</div>
          <img src={screenshot} alt="Captured screen" style={{ width: '100%', borderRadius: 8, border: '1px solid var(--border-subtle)' }} />
        </div>
      )}

      {loading && (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--text-secondary)', fontSize: 14 }}>
            <div style={{ width: 20, height: 20, border: '2px solid var(--accent)', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
            Gemini Vision is analyzing the coding problem...
          </div>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}

      {solution && (
        <div className="card">
          <div className="card-title" style={{ justifyContent: 'space-between' }}>
            🤖 Solution
            <button className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard.writeText(solution)}>
              📋 Copy
            </button>
          </div>
          <div className="ai-answer-box" style={{ whiteSpace: 'pre-wrap', fontSize: 13.5 }}>
            {solution}
          </div>
        </div>
      )}

      {!screenshot && !loading && !solution && (
        <div className="empty-state" style={{ marginTop: 60 }}>
          <div className="empty-icon">💻</div>
          <p>Capture your screen when a coding question is visible.</p>
          <p style={{ marginTop: 8 }}>Works with LeetCode, HackerRank, CoderPad, and more.</p>
        </div>
      )}
    </div>
  );
}
