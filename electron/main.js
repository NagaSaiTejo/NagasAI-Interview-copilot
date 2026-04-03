const {
  app, BrowserWindow, ipcMain, globalShortcut,
  desktopCapturer, screen, dialog, nativeTheme, shell
} = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const Store = require('electron-store');
const { applyStealthMode } = require('./stealth');
const { generateAnswer, analyzeScreenshot, generateMeetingNotes } = require('./aiEngine');
const { addDocument, addDocumentFromBuffer, queryKnowledgeBase, listDocuments, removeDocument } = require('./knowledgeBase');
const versionInfo = require('./version.json');

const store = new Store();
const isDev = !app.isPackaged;

let mainWindow = null;
let overlayWindow = null;

function getRendererURL(page = '') {
  if (isDev) return `http://localhost:5173/${page}`;
  return `file://${path.join(__dirname, `../dist/renderer/${page || 'index.html'}`)}`;
}

// ─── Main Dashboard Window ───────────────────────────────────────────────────
function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    backgroundColor: '#0a0a0f',
    show: false,
    icon: path.join(__dirname, '../assets/icon.png').replace(/\\/g, '/'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    }
  });

  mainWindow.loadURL(getRendererURL());
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    applyStealthMode(mainWindow);
  });

  // Re-apply stealth whenever window is shown or focused to ensure it's not lost
  mainWindow.on('show', () => applyStealthMode(mainWindow));
  mainWindow.on('focus', () => applyStealthMode(mainWindow));

  mainWindow.on('closed', () => { mainWindow = null; });
}

// ─── Floating Overlay Window ──────────────────────────────────────────────────
function createOverlayWindow() {
  const { width } = screen.getPrimaryDisplay().workAreaSize;
  overlayWindow = new BrowserWindow({
    width: 440,
    height: 650,
    x: width - 460,
    y: 80,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    movable: true,
    focusable: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    }
  });

  overlayWindow.loadURL(getRendererURL('overlay.html'));
  overlayWindow.once('ready-to-show', () => {
    overlayWindow.show();
    applyStealthMode(overlayWindow); // ← KEY: invisible on screen share
    overlayWindow.setAlwaysOnTop(true, 'screen-saver', 1);
  });

  // Re-apply stealth whenever window is shown or focused
  overlayWindow.on('show', () => applyStealthMode(overlayWindow));
  overlayWindow.on('focus', () => applyStealthMode(overlayWindow));

  overlayWindow.on('closed', () => { overlayWindow = null; });
}

// ─── App Boot ─────────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  const { session } = require('electron');
  session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
    if (permission === 'media') return true;
    return false;
  });
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'media') return callback(true);
    callback(false);
  });

  nativeTheme.themeSource = 'dark';
  createMainWindow();
  createOverlayWindow();

  // Ctrl+Shift+H → toggle overlay
  globalShortcut.register('CommandOrControl+Shift+H', () => {
    if (!overlayWindow) return;
    overlayWindow.isVisible() ? overlayWindow.hide() : overlayWindow.show();
  });

  // Ctrl+Shift+S → capture screen for coding question
  globalShortcut.register('CommandOrControl+Shift+S', async () => {
    try {
      const img = await captureScreenshot();
      overlayWindow?.webContents.send('screenshot-captured', img);
      mainWindow?.webContents.send('screenshot-captured', img);
    } catch (e) { console.error('Screenshot failed:', e); }
  });

  // Ctrl+Shift+N → generate meeting notes
  globalShortcut.register('CommandOrControl+Shift+N', () => {
    mainWindow?.webContents.send('trigger-notes');
  });

  startCompanionServer();
});

// ─── Companion Mic Server ─────────────────────────────────────────────────────
function startCompanionServer() {
  const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    
    if (req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <title>NagasAI Companion Mic</title>
          <style>
            body { font-family: system-ui, sans-serif; background: #0a0a0f; color: white; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; }
            button { background: #7c3aed; color: white; border: none; padding: 16px 32px; font-size: 20px; border-radius: 8px; cursor: pointer; transition: 0.2s;}
            button:hover { background: #6d28d9; }
            button.active { background: #ef4444; animation: pulse 1.5s infinite; }
            @keyframes pulse { 0% { transform: scale(1); } 50% { transform: scale(1.05); } 100% { transform: scale(1); } }
            #status { margin-top: 20px; color: #a1a1aa; font-size: 14px; }
            #interim { margin-top: 20px; color: #fbbf24; font-size: 18px; max-width: 600px; text-align: center; }
          </style>
        </head>
        <body>
          <h2>🎙️ NagasAI Companion Mic</h2>
          <p style="color: #a1a1aa; max-width: 400px; text-align: center; margin-bottom: 30px;">
            Keep this tab open (you can minimize it). It securely captures your microphone using Chrome's built-in speech engine and sends the transcript to your invisible desktop app!
          </p>
          <button id="micBtn">Start Listening</button>
          <div id="status">Waiting to start...</div>
          <div id="interim"></div>

          <script>
            let recognition;
            let listening = false;
            const btn = document.getElementById('micBtn');
            const status = document.getElementById('status');
            const interimDiv = document.getElementById('interim');

            function startMic() {
              const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
              if (!SpeechRecognition) return alert("Please use Google Chrome for the companion mic.");
              
              recognition = new SpeechRecognition();
              recognition.continuous = true;
              recognition.interimResults = true;
              recognition.lang = 'en-US';

              recognition.onstart = () => {
                listening = true;
                btn.textContent = "Stop Listening";
                btn.className = "active";
                status.textContent = "Listening... (sending to NagasAI app)";
              };

              recognition.onresult = (e) => {
                let final = '', interim = '';
                for (let i = e.resultIndex; i < e.results.length; i++) {
                  if (e.results[i].isFinal) final += e.results[i][0].transcript;
                  else interim += e.results[i][0].transcript;
                }
                interimDiv.textContent = interim || final;
                
                if (final || interim) {
                  fetch('http://localhost:54321/transcript', {
                    method: 'POST',
                    body: JSON.stringify({ final, interim })
                  }).catch(err => console.error(err));
                }
              };

              recognition.onerror = (e) => {
                if (e.error !== 'no-speech') status.textContent = "Error: " + e.error;
              };

              recognition.onend = () => {
                if (listening) recognition.start(); // auto-restart
                else {
                  btn.textContent = "Start Listening";
                  btn.className = "";
                  status.textContent = "Stopped.";
                }
              };

              recognition.start();
            }

            btn.onclick = () => {
              if (listening) { listening = false; recognition.stop(); }
              else startMic();
            };
          </script>
        </body>
        </html>
      `);
    } else if (req.url === '/transcript' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk.toString());
      req.on('end', () => {
        try {
          const data = JSON.parse(body);
          mainWindow?.webContents.send('companion-transcript', data);
          overlayWindow?.webContents.send('companion-transcript', data);
        } catch (e) {}
        res.writeHead(200);
        res.end('ok');
      });
    }
  });

  server.listen(54321, '127.0.0.1', () => {
    console.log('[Companion] Server running on http://localhost:54321');
  }).on('error', (e) => {
    console.error('[Companion] Server error:', e.message);
  });
}

app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

// ─── Screenshot helper ────────────────────────────────────────────────────────
async function captureScreenshot() {
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: 1920, height: 1080 }
  });
  if (!sources.length) throw new Error('No screen source found');
  return sources[0].thumbnail.toDataURL();
}

// ─── IPC: Window Controls ─────────────────────────────────────────────────────
ipcMain.on('win-minimize', () => mainWindow?.minimize());
ipcMain.on('win-maximize', () => mainWindow?.isMaximized() ? mainWindow.unmaximize() : mainWindow?.maximize());
ipcMain.on('win-close', () => mainWindow?.close());
ipcMain.on('overlay-hide', () => overlayWindow?.hide());
ipcMain.on('overlay-move', (_, { x, y }) => overlayWindow?.setPosition(Math.round(x), Math.round(y)));
ipcMain.on('overlay-resize', (_, { w, h }) => overlayWindow?.setSize(Math.round(w), Math.round(h)));

// ─── IPC: Settings ────────────────────────────────────────────────────────────
ipcMain.handle('get-settings', () => store.get('settings', {}));
ipcMain.handle('save-settings', (_, newSettings) => {
  const oldSettings = store.get('settings', {});
  // If API key changed, clear the cached model so it re-verifies
  if (oldSettings.geminiApiKey !== newSettings.geminiApiKey) {
    console.log('[Main] API Key changed, clearing cached model...');
    store.delete('lastResolvedModel');
  }
  store.set('settings', newSettings); 
  return true; 
});
ipcMain.handle('get-version', () => versionInfo);

// ─── IPC: AI — Streaming answer ───────────────────────────────────────────────
ipcMain.handle('generate-answer-stream', async (event, { transcript, history, knowledgeContext }) => {
  const { geminiApiKey, customModel } = store.get('settings', { });
  const cachedModel = store.get('lastResolvedModel');

  if (!geminiApiKey) { event.sender.send('answer-error', 'No Gemini API key set. Go to Settings.'); return; }
  try {
    await generateAnswer(
      geminiApiKey, 
      transcript, 
      history || [], 
      knowledgeContext || '', 
      (chunk) => { event.sender.send('answer-chunk', chunk); }, 
      customModel,
      (resolvedName) => store.set('lastResolvedModel', resolvedName),
      cachedModel
    );
    event.sender.send('answer-done');
  } catch (err) {
    event.sender.send('answer-error', err.message);
  }
});

// ─── IPC: AI — Screenshot analysis ───────────────────────────────────────────
ipcMain.handle('analyze-screenshot', async (_, { imageDataUrl }) => {
  const { geminiApiKey, customModel } = store.get('settings', {});
  const cachedModel = store.get('lastResolvedModel');
  if (!geminiApiKey) return { error: 'No API key' };
  return await analyzeScreenshot(
    geminiApiKey, 
    imageDataUrl, 
    customModel,
    (resolvedName) => store.set('lastResolvedModel', resolvedName),
    cachedModel
  );
});

// ─── IPC: AI — Meeting notes ──────────────────────────────────────────────────
ipcMain.handle('generate-meeting-notes', async (_, { transcript }) => {
  const { geminiApiKey, customModel } = store.get('settings', {});
  const cachedModel = store.get('lastResolvedModel');
  if (!geminiApiKey) return { error: 'No API key' };
  return await generateMeetingNotes(
    geminiApiKey, 
    transcript, 
    customModel,
    (resolvedName) => store.set('lastResolvedModel', resolvedName),
    cachedModel
  );
});

// ─── IPC: Knowledge Base ──────────────────────────────────────────────────────
ipcMain.handle('kb-add', async (_, { name, content }) => addDocument(name, content));
ipcMain.handle('kb-add-file', async (_, { name, filePath }) => {
  const buffer = fs.readFileSync(filePath);
  return await addDocumentFromBuffer(name, buffer, filePath);
});
ipcMain.handle('kb-list', async () => listDocuments());
ipcMain.handle('kb-remove', async (_, { name }) => removeDocument(name));
ipcMain.handle('kb-query', async (_, { query }) => queryKnowledgeBase(query));

// ─── IPC: File dialog + read ──────────────────────────────────────────────────
ipcMain.handle('open-file-dialog', async () => {
  return dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Documents', extensions: ['pdf', 'docx', 'txt'] }]
  });
});

ipcMain.handle('read-file-buffer', async (_, filePath) => {
  return fs.readFileSync(filePath);
});

ipcMain.handle('capture-screen', async () => captureScreenshot());

ipcMain.on('open-companion-mic', () => {
  shell.openExternal('http://localhost:54321');
});
