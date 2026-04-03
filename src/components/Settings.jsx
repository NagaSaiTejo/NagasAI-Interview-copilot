import { useState, useEffect } from 'react';

export default function Settings() {
  const [settings, setSettings] = useState({ geminiApiKey: '', language: 'en-US', customModel: '' });
  const [saved, setSaved] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState('');
  const [version, setVersion] = useState(null);

  useEffect(() => {
    window.electronAPI?.getSettings().then(s => { if (s) setSettings(prev => ({ ...prev, ...s })); });
    window.electronAPI?.getVersion().then(v => setVersion(v));
  }, []);

  async function save() {
    await window.electronAPI?.saveSettings(settings);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function testKey() {
    if (!settings.geminiApiKey) { setTestResult('❌ Enter an API key first.'); return; }
    setTesting(true); setTestResult('');
    try {
      const { GoogleGenerativeAI } = await import('@google/generative-ai').catch(() => null) || {};
      // Test via a quick generate call via the AI engine through IPC
      let result = '';
      window.electronAPI?.onAnswerChunk(c => result += c);
      window.electronAPI?.onAnswerDone(() => { setTestResult('✅ API key is valid! Gemini is working.'); setTesting(false); window.electronAPI.removeAnswerListeners(); });
      window.electronAPI?.onAnswerError(e => { setTestResult(`❌ ${e}`); setTesting(false); window.electronAPI.removeAnswerListeners(); });
      await window.electronAPI?.generateAnswerStream({ transcript: 'Say "API test OK" in 5 words.', history: [], knowledgeContext: '' });
    } catch (e) {
      setTestResult(`❌ ${e.message}`); setTesting(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">⚙️ Settings</div>
          <div className="page-subtitle">Configure your AI Interview Copilot</div>
        </div>
        <button className="btn btn-primary" onClick={save}>
          {saved ? '✅ Saved!' : '💾 Save Settings'}
        </button>
      </div>

      {/* API Key */}
      <div className="card">
        <div className="card-title">🔑 Google Gemini API Key (FREE)</div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16, lineHeight: 1.6 }}>
          Get your free API key at{' '}
          <a href="https://aistudio.google.com/app/apikey" style={{ color: 'var(--accent-light)' }} target="_blank">
            aistudio.google.com
          </a>
          . Free tier: 1,500 requests/day. No credit card needed.
        </p>
        <div style={{ display: 'flex', gap: 10 }}>
          <input
            type="password"
            placeholder="AIza..."
            value={settings.geminiApiKey}
            onChange={e => setSettings(s => ({ ...s, geminiApiKey: e.target.value }))}
            style={{ flex: 1 }}
          />
          <button className="btn btn-secondary" onClick={testKey} disabled={testing}>
            {testing ? '⏳ Testing...' : '🧪 Test Key'}
          </button>
        </div>
        {testResult && (
          <div style={{ marginTop: 10, fontSize: 13, color: testResult.startsWith('✅') ? 'var(--green)' : 'var(--red)' }}>
            {testResult}
          </div>
        )}
      </div>

      {/* Language */}
      <div className="card">
        <div className="card-title">🌐 Speech Recognition Language</div>
        <select
          value={settings.language}
          onChange={e => setSettings(s => ({ ...s, language: e.target.value }))}
          style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)', color: 'var(--text-primary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', width: '100%' }}
        >
          <option value="en-US">English (US)</option>
          <option value="en-GB">English (UK)</option>
          <option value="en-IN">English (India)</option>
          <option value="hi-IN">Hindi</option>
          <option value="es-ES">Spanish</option>
          <option value="fr-FR">French</option>
          <option value="de-DE">German</option>
          <option value="zh-CN">Chinese (Mandarin)</option>
          <option value="ja-JP">Japanese</option>
          <option value="ko-KR">Korean</option>
        </select>
      </div>

      {/* Advanced: Custom Model */}
      <div className="card">
        <div className="card-title">🛠️ Advanced: Custom Model (Optional)</div>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
          Leave blank for "Smart Auto-Detection". Only use this if you want to force a specific model like <code>gemini-1.5-pro</code>.
        </p>
        <input
          type="text"
          placeholder="e.g. gemini-1.5-pro"
          value={settings.customModel || ''}
          onChange={e => setSettings(s => ({ ...s, customModel: e.target.value }))}
          style={{ width: '100%' }}
        />
      </div>

      {/* Hotkeys */}
      <div className="card">
        <div className="card-title">⌨️ Global Hotkeys</div>
        <div style={{ display: 'grid', gap: 12 }}>
          {[
            ['Ctrl + Shift + H', 'Toggle overlay visibility (show/hide)'],
            ['Ctrl + Shift + S', 'Capture screen & analyze coding question'],
            ['Ctrl + Shift + N', 'Generate meeting notes from transcript'],
          ].map(([key, desc]) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <span className="hotkey" style={{ minWidth: 140 }}>{key}</span>
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{desc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Stealth info */}
      <div className="card">
        <div className="card-title">🛡️ Stealth Mode Status</div>
        <div style={{ display: 'grid', gap: 10 }}>
          {[
            ['Invisible on Screen Share', true, 'Window excluded from all capture tools'],
            ['Hidden from Taskbar', true, 'Overlay not visible in taskbar'],
            ['Always On Top', true, 'Overlay stays above all other windows'],
            ['Keyboard shortcut to hide', true, 'Press Ctrl+Shift+H to instantly hide'],
          ].map(([label, active, desc]) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className={`badge ${active ? 'badge-green' : 'badge-red'}`}>
                {active ? '✓ Active' : '✗ Off'}
              </span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{label}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Audio tip */}
      <div className="card">
        <div className="card-title">🎧 Audio Setup Tips</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.8 }}>
          <p>• <strong>Microphone only</strong>: Use your microphone naturally. The AI hears questions you repeat aloud.</p>
          <p style={{ marginTop: 8 }}>• <strong>Capture interviewer audio</strong>: Install free{' '}
            <a href="https://vb-audio.com/Cable/" style={{ color: 'var(--accent-light)' }} target="_blank">
              VB-Audio Virtual Cable
            </a>{' '} 
            to mix system audio into the microphone input.
          </p>
        </div>
      </div>

      {/* Footer Version */}
      <div style={{ marginTop: 24, textAlign: 'center', opacity: 0.5, fontSize: 11 }}>
        NagasAI v{version?.version || '1.0.2'} | Build: {version?.buildTime ? new Date(version.buildTime).toLocaleString() : 'Just now'}
      </div>
    </div>
  );
}
