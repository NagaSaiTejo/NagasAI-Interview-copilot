export default function AIAnswerView({ answers }) {
  if (!answers.length) {
    return (
      <div>
        <div className="page-header">
          <div>
            <div className="page-title">🤖 AI Answers</div>
            <div className="page-subtitle">History of all generated answers</div>
          </div>
        </div>
        <div className="empty-state">
          <div className="empty-icon">🤖</div>
          <p>Answers will appear here as you speak during the interview.</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">🤖 AI Answers</div>
          <div className="page-subtitle">{answers.length} answer{answers.length !== 1 ? 's' : ''} generated</div>
        </div>
      </div>
      {answers.map((a) => (
        <div key={a.id} className="card" style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10 }}>
            🗣️ Question detected:
          </div>
          <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 14, fontStyle: 'italic', borderLeft: '3px solid var(--accent)', paddingLeft: 12 }}>
            "{a.question}"
          </div>
          <div className="ai-answer-box" style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.8 }}>
            {a.answer}
          </div>
          <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard.writeText(a.answer)}>
              📋 Copy Answer
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
