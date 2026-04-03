import { useState, useEffect } from 'react';

export default function KnowledgeBase() {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => { loadDocs(); }, []);

  async function loadDocs() {
    const list = await window.electronAPI.kbList();
    setDocs(list || []);
  }

  async function handleUpload() {
    const result = await window.electronAPI.openFileDialog();
    if (result.canceled || !result.filePaths.length) return;

    for (const filePath of result.filePaths) {
      const name = filePath.split(/[\\/]/).pop();
      setUploading(name);
      try {
        const res = await window.electronAPI.kbAddFile({ name, filePath });
        if (res.error) setError(res.error);
        else setSuccess(`✅ "${name}" added (${res.chunks} chunks)`);
      } catch (e) {
        setError(e.message);
      }
    }
    setUploading('');
    loadDocs();
  }

  async function removeDoc(name) {
    await window.electronAPI.kbRemove({ name });
    loadDocs();
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">📄 Knowledge Base</div>
          <div className="page-subtitle">Upload your resume, cover letters, or project docs for personalized answers</div>
        </div>
        <button className="btn btn-primary" onClick={handleUpload} disabled={!!uploading}>
          {uploading ? `📤 Uploading ${uploading}...` : '+ Upload Document'}
        </button>
      </div>

      {error && <div style={{ background:'rgba(239,68,68,0.1)', border:'1px solid rgba(239,68,68,0.3)', borderRadius:'var(--radius-sm)', padding:'12px 16px', marginBottom:16, color:'var(--red)', fontSize:13 }}>{error}</div>}
      {success && <div style={{ background:'rgba(16,185,129,0.1)', border:'1px solid rgba(16,185,129,0.3)', borderRadius:'var(--radius-sm)', padding:'12px 16px', marginBottom:16, color:'var(--green)', fontSize:13 }}>{success}</div>}

      <div style={{ background:'rgba(124,58,237,0.06)', border:'1px dashed rgba(124,58,237,0.3)', borderRadius:'var(--radius-sm)', padding:'12px 16px', marginBottom:20, fontSize:13, color:'var(--text-secondary)' }}>
        💡 Supported formats: <strong>PDF, DOCX, TXT</strong>. Uploaded docs are stored locally and used to personalize AI answers to your experience.
      </div>

      {docs.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📄</div>
          <p>No documents uploaded yet.</p>
          <p style={{ marginTop: 8 }}>Upload your resume or project docs to get personalized answers.</p>
          <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={handleUpload}>
            + Upload Your First Document
          </button>
        </div>
      ) : (
        <div>
          {docs.map(doc => (
            <div key={doc.name} className="card" style={{ display:'flex', alignItems:'center', gap:16 }}>
              <div style={{ fontSize: 28 }}>📄</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{doc.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                  {doc.chunks} chunks • Added {new Date(doc.addedAt).toLocaleDateString()}
                </div>
                {doc.preview && (
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, fontStyle: 'italic' }}>
                    "{doc.preview.slice(0, 120)}..."
                  </div>
                )}
              </div>
              <button className="btn btn-danger btn-sm" onClick={() => removeDoc(doc.name)}>Remove</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
