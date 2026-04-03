import { useState } from 'react';
import Settings from './components/Settings';
import TranscriptView from './components/TranscriptView';
import AIAnswerView from './components/AIAnswerView';
import CodingPanel from './components/CodingPanel';
import KnowledgeBase from './components/KnowledgeBase';
import MeetingNotes from './components/MeetingNotes';

const TABS = [
  { id: 'transcript', label: 'Live', icon: '🎙️' },
  { id: 'answers',   label: 'Answers', icon: '🤖' },
  { id: 'coding',    label: 'Coding', icon: '💻' },
  { id: 'kb',        label: 'Docs', icon: '📄' },
  { id: 'notes',     label: 'Notes', icon: '📋' },
  { id: 'settings',  label: 'Settings', icon: '⚙️' }
];

export default function App() {
  const [activeTab, setActiveTab] = useState('transcript');
  const [transcript, setTranscript] = useState([]);
  const [answers, setAnswers]       = useState([]);
  const [screenshot, setScreenshot]  = useState(null);

  // Listen for screenshot from hotkey
  if (window.electronAPI) {
    window.electronAPI.onScreenshot((img) => setScreenshot(img));
    window.electronAPI.onTriggerNotes(() => setActiveTab('notes'));
  }

  const addTranscriptLine = (text, isFinal) => {
    setTranscript(prev => {
      const updated = [...prev];
      if (!isFinal && updated.length && !updated[updated.length - 1].final) {
        updated[updated.length - 1] = { text, final: false };
      } else {
        updated.push({ text, final: isFinal, id: Date.now() });
      }
      return updated.slice(-200); // keep last 200 entries
    });
  };

  const addAnswer = (question, answer) => {
    setAnswers(prev => [{ question, answer, id: Date.now() }, ...prev].slice(0, 50));
  };

  const fullTranscript = transcript.filter(t => t.final).map(t => t.text).join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      {/* Titlebar */}
      <div className="titlebar">
        <div className="titlebar-logo">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z"/>
          </svg>
          NagasAI
        </div>
        <span style={{ marginLeft: 24, fontSize: 12, color: 'var(--text-muted)' }}>
          Interview Copilot • 100% Free • Invisible
        </span>
        <div className="titlebar-controls">
          <button onClick={() => window.electronAPI?.minimize()}>─</button>
          <button onClick={() => window.electronAPI?.maximize()}>□</button>
          <button className="close" onClick={() => window.electronAPI?.close()}>✕</button>
        </div>
      </div>

      {/* Body */}
      <div className="app-layout">
        {/* Sidebar */}
        <nav className="sidebar">
          {TABS.map(tab => (
            <button
              key={tab.id}
              className={`sidebar-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
              title={tab.label}
            >
              {tab.icon}
              <span className="tooltip">{tab.label}</span>
            </button>
          ))}
        </nav>

        {/* Content */}
        <div className="main-content">
          {activeTab === 'transcript' && (
            <TranscriptView
              transcript={transcript}
              onTranscriptUpdate={addTranscriptLine}
              onAnswer={addAnswer}
            />
          )}
          {activeTab === 'answers' && <AIAnswerView answers={answers} />}
          {activeTab === 'coding' && <CodingPanel screenshot={screenshot} onScreenshot={setScreenshot} />}
          {activeTab === 'kb' && <KnowledgeBase />}
          {activeTab === 'notes' && <MeetingNotes transcript={fullTranscript} />}
          {activeTab === 'settings' && <Settings />}
        </div>
      </div>
    </div>
  );
}
