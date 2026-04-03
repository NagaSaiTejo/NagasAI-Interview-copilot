const { contextBridge, ipcRenderer } = require('electron');

// Expose safe IPC API to renderer (both main window + overlay)
contextBridge.exposeInMainWorld('electronAPI', {
  // Window controls
  minimize: () => ipcRenderer.send('win-minimize'),
  maximize: () => ipcRenderer.send('win-maximize'),
  close:    () => ipcRenderer.send('win-close'),
  hideOverlay: () => ipcRenderer.send('overlay-hide'),
  moveOverlay: (x, y) => ipcRenderer.send('overlay-move', { x, y }),

  // Settings
  getSettings:  () => ipcRenderer.invoke('get-settings'),
  saveSettings: (s) => ipcRenderer.invoke('save-settings', s),
  getVersion:   () => ipcRenderer.invoke('get-version'),

  // AI — streaming answer
  generateAnswerStream: (payload) => ipcRenderer.invoke('generate-answer-stream', payload),
  onAnswerChunk: (cb) => ipcRenderer.on('answer-chunk', (_, chunk) => cb(chunk)),
  onAnswerDone:  (cb) => ipcRenderer.on('answer-done',  (_) => cb()),
  onAnswerError: (cb) => ipcRenderer.on('answer-error', (_, msg) => cb(msg)),
  removeAnswerListeners: () => {
    ipcRenderer.removeAllListeners('answer-chunk');
    ipcRenderer.removeAllListeners('answer-done');
    ipcRenderer.removeAllListeners('answer-error');
  },

  // AI — screenshot analysis (coding)
  analyzeScreenshot: (payload) => ipcRenderer.invoke('analyze-screenshot', payload),

  // AI — meeting notes
  generateMeetingNotes: (payload) => ipcRenderer.invoke('generate-meeting-notes', payload),

  // Knowledge base
  kbAdd:    (payload) => ipcRenderer.invoke('kb-add', payload),
  kbAddFile:(payload) => ipcRenderer.invoke('kb-add-file', payload),
  kbList:   ()        => ipcRenderer.invoke('kb-list'),
  kbRemove: (payload) => ipcRenderer.invoke('kb-remove', payload),
  kbQuery:  (payload) => ipcRenderer.invoke('kb-query', payload),

  // Files
  openFileDialog:  () => ipcRenderer.invoke('open-file-dialog'),
  readFileBuffer:  (path) => ipcRenderer.invoke('read-file-buffer', path),
  captureScreen: () => ipcRenderer.invoke('capture-screen'),
  openCompanionMic: () => ipcRenderer.send('open-companion-mic'),

  // Events from main process
  onScreenshot:    (cb) => ipcRenderer.on('screenshot-captured', (_, img) => cb(img)),
  onTriggerNotes:  (cb) => ipcRenderer.on('trigger-notes', (_) => cb()),
  onCompanionTranscript: (cb) => ipcRenderer.on('companion-transcript', (_, data) => cb(data)),

  // Cleanup
  removeListener: (channel) => ipcRenderer.removeAllListeners(channel)
});
