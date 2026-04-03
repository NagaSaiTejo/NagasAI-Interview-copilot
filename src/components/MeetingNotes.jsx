import { useState } from 'react';

export default function MeetingNotes({ transcript }) {
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function generate() {
    if (!transcript || transcript.length < 50) {
      setError('Need more transcript content to generate notes. Talk more during the interview.');
      return;
    }
    setLoading(true); setError('');
    try {
      const result = await window.electronAPI.generateMeetingNotes({ transcript });
      if (result.error) setError(result.error);
      else setNotes(result.notes);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">📋 Meeting Notes</div>
          <div className="page-subtitle">AI-generated notes from your interview transcript</div>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {notes && (
            <button className="btn btn-secondary" onClick={() => navigator.clipboard.writeText(notes)}>
              📋 Copy Notes
            </button>
          )}
          <button className="btn btn-primary" onClick={generate} disabled={loading}>
            {loading ? '🔄 Generating...' : '✨ Generate Notes'}
          </button>
        </div>
      </div>

      <div style={{ background:'rgba(124,58,237,0.06)', border:'1px dashed rgba(124,58,237,0.3)', borderRadius:'var(--radius-sm)', padding:'12px 16px', marginBottom:20, fontSize:13, color:'var(--text-secondary)' }}>
        💡 Press <span className="hotkey">Ctrl+Shift+N</span> at any time to instantly generate notes. Requires an active transcript.
        {transcript ? ` Current transcript: ${transcript.split(' ').length} words.` : ' No transcript yet.'}
      </div>

      {error && <div style={{ background:'rgba(239,68,68,0.1)', border:'1px solid rgba(239,68,68,0.3)', borderRadius:'var(--radius-sm)', padding:'12px 16px', marginBottom:16, color:'var(--red)', fontSize:13 }}>⚠️ {error}</div>}

      {loading && (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <div style={{ fontSize: 32, marginBottom: 16 }}>✨</div>
          <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Generating structured notes with AI...</div>
        </div>
      )}

      {notes && !loading && (
        <div className="card">
          <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.8, fontSize: 14, color: 'var(--text-primary)' }}>
            {notes}
          </div>
        </div>
      )}

      {!notes && !loading && (
        <div className="empty-state">
          <div className="empty-icon">📋</div>
          <p>Notes will be generated from your interview transcript.</p>
          <p style={{ marginTop: 8 }}>Start listening first, then click Generate Notes.</p>
        </div>
      )}
    </div>
  );
}
