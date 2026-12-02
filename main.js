const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  ipcMain,
  screen,
  safeStorage,
  dialog,
  nativeImage,
  Notification
} = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MemoryDatabase = require('./modules/memory-db');
const WindowsControl = require('./modules/windows-control');
const WindowsVoiceEngine = require('./modules/windows-voice');
const ObsWebSocketClient = require('./modules/obs-client');
const SpotifyClient = require('./modules/spotify-client');
const GoogleWorkspaceDesktopClient = require('./modules/google-client');
const WeatherAndTravelService = require('./modules/weather-service');
const GeminiBrain = require('./modules/gemini-brain');

// Optimize Chromium/V8 footprint for 8 GB RAM / Intel HD Graphics 620
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=512');
app.commandLine.appendSwitch('renderer-process-limit', '2');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let orbWindow = null;
let tray = null;
let isQuitting = false;
let reminderTimer = null;

let db;
let winControl;
let voiceEngine;
let obsClient;
let spotifyClient;
let googleClient;
let weatherService;
let geminiBrain;

const userDataDir = path.join(app.getPath('appData'), 'JARVIS-Ultimate');
const secretsFile = path.join(userDataDir, 'secrets.bin');

function loadEncryptedKey() {
  try {
    if (!fs.existsSync(secretsFile)) return '';
    const buf = fs.readFileSync(secretsFile);
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(buf);
    }
    return buf.toString('utf8');
  } catch {
    return '';
  }
}

function saveEncryptedKey(apiKey) {
  if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });
  const clean = String(apiKey || '').trim();
  if (!clean) {
    if (fs.existsSync(secretsFile)) fs.unlinkSync(secretsFile);
    return true;
  }
  if (safeStorage.isEncryptionAvailable()) {
    fs.writeFileSync(secretsFile, safeStorage.encryptString(clean));
  } else {
    fs.writeFileSync(secretsFile, clean, 'utf8');
  }
  return true;
}

function getUiUrl(hash = '') {
  const isDev = process.argv.includes('--dev');
  if (isDev) return `http://localhost:3000/${hash}`;
  const indexPath = path.join(__dirname, 'dist-ui', 'index.html');
  return `file://${indexPath}${hash}`;
}

function createOrbWindow() {
  const settings = db.getAllSettings();
  const size = Math.max(84, Math.min(220, Number(settings.orb_size) || 120));
  const padding = 24;
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const savedX = Number(settings.orb_x);
  const savedY = Number(settings.orb_y);

  const x = Number.isFinite(savedX) && savedX > 0 ? savedX : width - size - padding;
  const y = Number.isFinite(savedY) && savedY > 0 ? savedY : Math.round(height / 2 - size / 2);

  orbWindow = new BrowserWindow({
    width: size + 32,
    height: size + 32,
    x,
    y,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: settings.orb_always_on_top !== 'false',
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    focusable: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  orbWindow.loadURL(getUiUrl('#/orb'));
  orbWindow.on('closed', () => {
    orbWindow = null;
  });
}

function createMainWindow(showImmediately = true) {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    return;
  }

  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    show: showImmediately,
    backgroundColor: '#04070E',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    title: 'J.A.R.V.I.S. 4.1 — Speed & Smart Modes',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: true
    }
  });

  mainWindow.loadURL(getUiUrl());

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
      if (db.getAllSettings().orb_visible !== 'false') {
        if (!orbWindow) createOrbWindow();
        else orbWindow.show();
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function buildOrbContextMenu() {
  const settings = db.getAllSettings();
  const micEnabled = settings.mic_enabled !== 'false';
  const alwaysOnTop = settings.orb_always_on_top !== 'false';

  return Menu.buildFromTemplate([
    {
      label: micEnabled ? 'Désactiver le microphone' : 'Activer le microphone',
      click: () => {
        const next = !micEnabled;
        db.setSetting('mic_enabled', String(next));
        if (!next) voiceEngine.stopLocalRecognition();
        broadcastToAll('jarvis:mic-toggled', { enabled: next });
      }
    },
    { label: 'Ouvrir l’interface HUD', click: () => createMainWindow(true) },
    {
      label: 'Paramètres',
      click: () => {
        createMainWindow(true);
        setTimeout(() => mainWindow?.webContents.send('jarvis:open-section', 'settings'), 180);
      }
    },
    {
      type: 'checkbox',
      label: 'Toujours au premier plan',
      checked: alwaysOnTop,
      click: (item) => {
        db.setSetting('orb_always_on_top', String(item.checked));
        orbWindow?.setAlwaysOnTop(item.checked);
      }
    },
    { type: 'separator' },
    { label: 'Masquer l’orbe', click: () => orbWindow?.hide() },
    {
      label: 'Quitter JARVIS',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
}

function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  const icon = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();

  tray = new Tray(icon);
  tray.setToolTip('J.A.R.V.I.S. 4.1 — Speed & Smart Modes');

  const updateTrayMenu = () => {
    const settings = db.getAllSettings();
    const micEnabled = settings.mic_enabled !== 'false';
    const login = app.getLoginItemSettings();

    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Ouvrir J.A.R.V.I.S. 4.1', click: () => createMainWindow(true) },
        {
          label: orbWindow?.isVisible() ? 'Masquer l’orbe flottant' : 'Afficher l’orbe flottant',
          click: () => {
            if (!orbWindow) createOrbWindow();
            else if (orbWindow.isVisible()) orbWindow.hide();
            else orbWindow.show();
          }
        },
        {
          label: micEnabled ? 'Couper le microphone' : 'Activer le microphone',
          click: () => {
            const next = !micEnabled;
            db.setSetting('mic_enabled', String(next));
            broadcastToAll('jarvis:mic-toggled', { enabled: next });
          }
        },
        {
          type: 'checkbox',
          label: 'Démarrer avec Windows',
          checked: login.openAtLogin,
          click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked })
        },
        { type: 'separator' },
        {
          label: 'Quitter',
          click: () => {
            isQuitting = true;
            app.quit();
          }
        }
      ])
    );
  };

  updateTrayMenu();
  tray.on('click', () => updateTrayMenu());
  tray.on('double-click', () => createMainWindow(true));
}

function broadcastToAll(channel, data) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, data);
  }
  if (orbWindow && !orbWindow.isDestroyed()) {
    orbWindow.webContents.send(channel, data);
  }
}

function startReminderScheduler() {
  const check = () => {
    if (!db) return;
    const nowMs = Date.now();
    const reminders = db.getReminders();
    for (const r of reminders) {
      if (r.status !== 'pending') continue;
      const dueMs = new Date(r.remind_at).getTime();
      if (!Number.isFinite(dueMs)) continue;

      if (dueMs <= nowMs) {
        const missed = nowMs - dueMs > 5 * 60 * 1000;
        const nextStatus = missed ? 'missed' : 'notified';
        db.updateReminderStatus(r.id, nextStatus);

        if (Notification.isSupported()) {
          new Notification({
            title: missed ? 'Rappel manqué — J.A.R.V.I.S.' : 'Rappel J.A.R.V.I.S.',
            body: r.title
          }).show();
        }
        broadcastToAll('jarvis:reminder-due', { ...r, status: nextStatus, missed });
      }
    }
  };
  check();
  reminderTimer = setInterval(check, 15000);
}

function registerIpcHandlers() {
  ipcMain.handle('window:open-dashboard', (_e, section) => {
    createMainWindow(true);
    if (section) {
      setTimeout(() => mainWindow?.webContents.send('jarvis:open-section', section), 150);
    }
    return true;
  });

  ipcMain.handle('window:minimize-to-orb', () => {
    mainWindow?.hide();
    if (!orbWindow) createOrbWindow();
    else orbWindow.show();
    return true;
  });

  ipcMain.handle('window:set-fullscreen', (_e, flag) => {
    mainWindow?.setFullScreen(Boolean(flag));
    return true;
  });

  ipcMain.handle('orb:hide', () => {
    orbWindow?.hide();
    return true;
  });

  ipcMain.handle('orb:show', () => {
    if (!orbWindow) createOrbWindow();
    else orbWindow.show();
    return true;
  });

  ipcMain.handle('orb:move-by', (_e, { dx, dy }) => {
    if (!orbWindow) return false;
    const [x, y] = orbWindow.getPosition();
    const nextX = x + Math.round(dx);
    const nextY = y + Math.round(dy);
    orbWindow.setPosition(nextX, nextY);
    db.setSetting('orb_x', String(nextX));
    db.setSetting('orb_y', String(nextY));
    return true;
  });

  ipcMain.handle('orb:resize', (_e, size) => {
    const clean = Math.max(84, Math.min(220, Number(size) || 120));
    db.setSetting('orb_size', String(clean));
    if (orbWindow) orbWindow.setSize(clean + 32, clean + 32);
    broadcastToAll('jarvis:state-update', { orbSize: clean });
    return true;
  });

  ipcMain.handle('orb:set-always-on-top', (_e, flag) => {
    db.setSetting('orb_always_on_top', String(Boolean(flag)));
    orbWindow?.setAlwaysOnTop(Boolean(flag));
    return true;
  });

  ipcMain.handle('orb:context-menu', () => {
    if (orbWindow) buildOrbContextMenu().popup({ window: orbWindow });
    return true;
  });

  ipcMain.handle('jarvis:broadcast-state', (_e, payload) => {
    if (payload?.forwardOrbAction) {
      if (!mainWindow || mainWindow.isDestroyed()) {
        createMainWindow(false);
      }
      mainWindow?.webContents.send('jarvis:orb-action', { action: payload.forwardOrbAction });
    } else {
      broadcastToAll('jarvis:state-update', payload);
    }
    return true;
  });

  ipcMain.handle('app:quit', () => {
    isQuitting = true;
    app.quit();
  });

  ipcMain.handle('app:get-autostart', () => app.getLoginItemSettings().openAtLogin);
  ipcMain.handle('app:set-autostart', (_e, enabled) => {
    app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
    return app.getLoginItemSettings().openAtLogin;
  });

  // Gemini DPAPI & Brain
  ipcMain.handle('gemini:has-key', () => Boolean(loadEncryptedKey()));
  ipcMain.handle('gemini:save-key', (_e, key) => saveEncryptedKey(key));
  ipcMain.handle('gemini:test-connection', () => geminiBrain.testConnection());
  ipcMain.handle('gemini:chat', async (_e, payload) => {
    const res = await geminiBrain.chat(payload);
    if (res?.modeChanged) broadcastToAll('jarvis:mode-changed', res.modeChanged);
    if (res?.modeColorUpdated) broadcastToAll('jarvis:mode-changed', res.modeColorUpdated);
    return res;
  });
  ipcMain.handle('gemini:chat-stream', async (e, payload) => {
    const res = await geminiBrain.chatStream({
      ...(payload || {}),
      onEvent: (ev) => {
        if (!e.sender.isDestroyed()) {
          e.sender.send('jarvis:chat-stream-event', { requestId: payload?.requestId, ...ev });
        }
        if (ev?.type === 'mode' && ev.mode) {
          broadcastToAll('jarvis:mode-changed', ev.mode);
        }
      }
    });
    return res;
  });
  ipcMain.handle('gemini:clear-cache', () => {
    geminiBrain.clearResponseCache();
    return true;
  });
  ipcMain.handle('gemini:vision-screen', (_e, payload) => {
    if (typeof payload === 'string') return geminiBrain.analyzeScreen(payload, 'explain');
    return geminiBrain.analyzeScreen(payload?.prompt, payload?.mode || 'explain');
  });
  ipcMain.handle('gemini:parse-schedule', (_e, payload) => geminiBrain.parseScheduleDocument(payload));
  ipcMain.handle('gemini:tts', (_e, { text, voiceName }) => geminiBrain.generateTts(text, voiceName));
  ipcMain.handle('gemini:transcribe', (_e, payload) => geminiBrain.transcribeAudio(payload));
  ipcMain.handle('gemini:briefing', (_e, day) => geminiBrain.getCachedBriefing(day));
  ipcMain.handle('weather:get', (_e, city) => weatherService.getWeather(city));
  ipcMain.handle('fx:eur-mad', () => weatherService.getExchangeRateEurMad());

  // Smart Modes CRUD, activation & color customization
  ipcMain.handle('modes:list', () => db.getSmartModes());
  ipcMain.handle('modes:save', (_e, mode) => db.saveSmartMode(mode));
  ipcMain.handle('modes:delete', (_e, id) => db.deleteSmartMode(id));
  ipcMain.handle('modes:activate', async (_e, idOrQuery) => {
    const res = db.activateSmartMode(idOrQuery);
    if (!res.ok) return res;
    const side = await geminiBrain._activateSmartModeSideEffects(res.mode);
    broadcastToAll('jarvis:mode-changed', res.mode);
    return { ...res, ...side };
  });
  ipcMain.handle('modes:update-color', (_e, { modeQuery, color }) => {
    const res = db.updateSmartModeColor(modeQuery, color);
    if (res.ok && res.mode) broadcastToAll('jarvis:mode-changed', res.mode);
    return res;
  });

  // Windows Controls
  ipcMain.handle('win:get-apps', () => winControl.getInstalledApps());
  ipcMain.handle('win:launch-app', (_e, appName) => winControl.launchApp(appName));
  ipcMain.handle('win:close-app', (_e, procName) => winControl.closeApp(procName));
  ipcMain.handle('win:manage-window', (_e, { action, target }) => winControl.manageWindow(action, target));
  ipcMain.handle('win:media-control', (_e, action) => winControl.mediaControl(action));
  ipcMain.handle('win:search-files', (_e, q) => winControl.searchFiles(q));
  ipcMain.handle('win:open-path', (_e, p) => winControl.openAuthorizedPath(p));
  ipcMain.handle('win:open-url', (_e, url) => winControl.openExternalUrl(url));
  ipcMain.handle('win:get-authorized-folders', () => winControl.getAuthorizedFolders());
  ipcMain.handle('win:pick-authorized-folder', async () => {
    const res = await dialog.showOpenDialog(mainWindow || undefined, {
      properties: ['openDirectory'],
      title: 'Autoriser un dossier pour JARVIS'
    });
    if (!res.canceled && res.filePaths[0]) {
      return winControl.addAuthorizedFolder(res.filePaths[0]);
    }
    return winControl.getAuthorizedFolders();
  });
  ipcMain.handle('win:remove-authorized-folder', (_e, folderPath) =>
    winControl.removeAuthorizedFolder(folderPath)
  );
  ipcMain.handle('win:run-routine', async (_e, id) => {
    const routine = db.getRoutines().find((r) => r.id === Number(id));
    if (!routine) return { ok: false, error: 'Routine introuvable.' };
    const results = [];
    for (const act of routine.actions) {
      if (act.type === 'launch_app') results.push(await winControl.launchApp(act.target));
      else if (act.type === 'media_control') results.push(await winControl.mediaControl(act.target));
    }
    return { ok: true, routine: routine.name, results };
  });

  // Voice Engine
  ipcMain.handle('voice:list-windows-voices', () => voiceEngine.listVoices());
  ipcMain.handle('voice:speak-windows', (_e, opts) => voiceEngine.speak(opts));
  ipcMain.handle('voice:stop-speaking', () => {
    voiceEngine.stopSpeaking();
    return true;
  });
  ipcMain.handle('voice:start-local-stt', (_e, opts) => voiceEngine.startLocalRecognition(opts));
  ipcMain.handle('voice:stop-local-stt', () => {
    voiceEngine.stopLocalRecognition();
    return true;
  });

  // SQLite Memory, Schedule, Reminders, Countdowns, Tasks, Travel
  ipcMain.handle('db:snapshot', () => db.getSnapshot());
  ipcMain.handle('db:set-setting', (_e, { key, value }) => {
    db.setSetting(key, value);
    return db.getAllSettings();
  });
  ipcMain.handle('db:add-memory', (_e, item) => db.addMemory(item));
  ipcMain.handle('db:update-memory', (_e, item) => db.updateMemory(item));
  ipcMain.handle('db:delete-memory', (_e, id) => db.deleteMemory(id));
  ipcMain.handle('db:search-memories', (_e, { query, category }) => db.searchMemories(query, category));
  ipcMain.handle('db:import-memories', (_e, items) => db.importMemories(items));
  ipcMain.handle('db:export-memories', async () => {
    const memories = db.getMemories();
    const res = await dialog.showSaveDialog(mainWindow || undefined, {
      defaultPath: 'jarvis-memoire.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (!res.canceled && res.filePath) {
      fs.writeFileSync(res.filePath, JSON.stringify(memories, null, 2), 'utf8');
      return { ok: true, path: res.filePath };
    }
    return { ok: false };
  });
  ipcMain.handle('db:save-routine', (_e, routine) => db.saveRoutine(routine));
  ipcMain.handle('db:delete-routine', (_e, id) => db.deleteRoutine(id));
  ipcMain.handle('db:clear-history', () => {
    db.clearConversations();
    return true;
  });

  ipcMain.handle('db:save-schedule', (_e, item) => db.saveScheduleItem(item));
  ipcMain.handle('db:delete-schedule', (_e, id) => db.deleteScheduleItem(id));
  ipcMain.handle('db:add-reminder', (_e, item) => db.addReminder(item));
  ipcMain.handle('db:update-reminder', (_e, { id, status, remindAt }) =>
    db.updateReminderStatus(id, status, remindAt)
  );
  ipcMain.handle('db:delete-reminder', (_e, id) => db.deleteReminder(id));
  ipcMain.handle('db:save-countdown', (_e, item) => db.saveCountdown(item));
  ipcMain.handle('db:delete-countdown', (_e, id) => db.deleteCountdown(id));
  ipcMain.handle('db:add-task', (_e, item) => db.addLocalTask(item));
  ipcMain.handle('db:toggle-task', (_e, { id, completed }) => db.toggleLocalTask(id, completed));
  ipcMain.handle('db:delete-task', (_e, id) => db.deleteLocalTask(id));
  ipcMain.handle('db:add-travel', (_e, item) => db.addTravelItem(item));
  ipcMain.handle('db:toggle-travel', (_e, { id, checked }) => db.toggleTravelItem(id, checked));
  ipcMain.handle('db:delete-travel', (_e, id) => db.deleteTravelItem(id));

  // Google Workspace OAuth PKCE
  ipcMain.handle('google:set-client-id', (_e, id) => {
    googleClient.setClientId(id);
    return true;
  });
  ipcMain.handle('google:auth-start', () => googleClient.startPkceFlow());
  ipcMain.handle('google:disconnect', () => googleClient.disconnect());
  ipcMain.handle('google:status', () => ({
    connected: googleClient.isConnected(),
    hasClientId: Boolean(googleClient.getClientId())
  }));
  ipcMain.handle('google:calendar', () => googleClient.getCalendarEvents());
  ipcMain.handle('google:create-event', (_e, ev) => googleClient.createCalendarEvent(ev));
  ipcMain.handle('google:gmail', (_e, q) => googleClient.getGmailSummary(q));
  ipcMain.handle('google:tasks', () => googleClient.getTasks());
  ipcMain.handle('google:add-task', (_e, title) => googleClient.addGoogleTask(title));
  ipcMain.handle('google:complete-task', (_e, id) => googleClient.completeGoogleTask(id));

  // OBS & Spotify
  ipcMain.handle('obs:connect', (_e, cfg) => obsClient.connect(cfg));
  ipcMain.handle('obs:disconnect', () => {
    obsClient.disconnect();
    return true;
  });
  ipcMain.handle('obs:status', () => obsClient.getStatus());
  ipcMain.handle('obs:action', (_e, { action, params }) => obsClient.executeAction(action, params));

  ipcMain.handle('spotify:set-config', (_e, { clientId }) => {
    spotifyClient.setClientId(clientId);
    return true;
  });
  ipcMain.handle('spotify:auth-start', () => spotifyClient.startPkceAuth());
  ipcMain.handle('spotify:status', () => spotifyClient.getStatus());
  ipcMain.handle('spotify:action', (_e, { action, params }) => spotifyClient.executeAction(action, params));

  ipcMain.handle('system:stats', () => {
    const total = os.totalmem();
    const free = os.freemem();
    const cpus = os.cpus();
    return {
      platform: os.platform(),
      release: os.release(),
      hostname: os.hostname(),
      ramTotalGb: +(total / 1073741824).toFixed(1),
      ramUsedGb: +((total - free) / 1073741824).toFixed(1),
      ramPercent: Math.round(((total - free) / total) * 100),
      appRamMb: Math.round(process.memoryUsage().rss / 1048576),
      cpuModel: cpus[0]?.model || 'Intel Core',
      cpuCores: cpus.length,
      uptimeMinutes: Math.round(os.uptime() / 60),
      geminiConfigured: Boolean(loadEncryptedKey())
    };
  });
}

app.on('second-instance', () => createMainWindow(true));

app.whenReady().then(async () => {
  db = new MemoryDatabase(userDataDir);
  await db.init();

  winControl = new WindowsControl(db);
  voiceEngine = new WindowsVoiceEngine();
  obsClient = new ObsWebSocketClient();
  spotifyClient = new SpotifyClient(db);
  googleClient = new GoogleWorkspaceDesktopClient(db, userDataDir);
  weatherService = new WeatherAndTravelService();
  geminiBrain = new GeminiBrain({
    db,
    winControl,
    obsClient,
    spotifyClient,
    googleClient,
    weatherService,
    getApiKey: loadEncryptedKey
  });

  voiceEngine.on('tts:start', () => broadcastToAll('jarvis:tts-start', {}));
  voiceEngine.on('tts:end', () => broadcastToAll('jarvis:tts-end', {}));
  voiceEngine.on('stt:transcript', (data) => broadcastToAll('jarvis:voice-transcript', data));
  voiceEngine.on('stt:timeout', (data) => broadcastToAll('jarvis:voice-timeout', data || {}));
  voiceEngine.on('stt:error', (data) => broadcastToAll('jarvis:voice-error', data || {}));

  registerIpcHandlers();
  createTray();
  createMainWindow(true);
  if (db.getAllSettings().orb_visible !== 'false') {
    createOrbWindow();
  }
  startReminderScheduler();
});

app.on('before-quit', () => {
  isQuitting = true;
  if (reminderTimer) clearInterval(reminderTimer);
  voiceEngine?.stopSpeaking();
  voiceEngine?.stopLocalRecognition();
  obsClient?.disconnect();
});

app.on('window-all-closed', () => {
  // Keep alive in system tray & floating orb
});
