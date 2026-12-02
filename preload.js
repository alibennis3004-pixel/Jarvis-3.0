const { contextBridge, ipcRenderer } = require('electron');

const VALID_CHANNELS = new Set([
  'jarvis:state-update',
  'jarvis:voice-transcript',
  'jarvis:voice-timeout',
  'jarvis:voice-error',
  'jarvis:tts-start',
  'jarvis:tts-end',
  'jarvis:mic-toggled',
  'jarvis:open-section',
  'jarvis:action-confirm-request',
  'jarvis:orb-action',
  'jarvis:reminder-due',
  'jarvis:chat-stream-event',
  'jarvis:mode-changed'
]);

contextBridge.exposeInMainWorld('jarvisElectron', {
  isElectron: true,
  platform: 'win32',

  // Window & Orb controls
  openDashboard: (section) => ipcRenderer.invoke('window:open-dashboard', section),
  minimizeToFloatingOrb: () => ipcRenderer.invoke('window:minimize-to-orb'),
  toggleFullscreen: (flag) => ipcRenderer.invoke('window:set-fullscreen', flag),
  hideOrb: () => ipcRenderer.invoke('orb:hide'),
  showOrb: () => ipcRenderer.invoke('orb:show'),
  moveOrbBy: (dx, dy) => ipcRenderer.invoke('orb:move-by', { dx, dy }),
  resizeOrb: (size) => ipcRenderer.invoke('orb:resize', size),
  setOrbAlwaysOnTop: (flag) => ipcRenderer.invoke('orb:set-always-on-top', flag),
  showOrbContextMenu: () => ipcRenderer.invoke('orb:context-menu'),
  broadcastState: (statePayload) => ipcRenderer.invoke('jarvis:broadcast-state', statePayload),
  quitApp: () => ipcRenderer.invoke('app:quit'),

  // Auto-start with Windows
  getAutoStart: () => ipcRenderer.invoke('app:get-autostart'),
  setAutoStart: (enabled) => ipcRenderer.invoke('app:set-autostart', enabled),

  // Secure Gemini API Key (Windows DPAPI safeStorage)
  hasGeminiKey: () => ipcRenderer.invoke('gemini:has-key'),
  saveGeminiKey: (apiKey) => ipcRenderer.invoke('gemini:save-key', apiKey),
  testGeminiConnection: () => ipcRenderer.invoke('gemini:test-connection'),
  chatWithGemini: (payload) => ipcRenderer.invoke('gemini:chat', payload),
  chatStreamWithGemini: (payload) => ipcRenderer.invoke('gemini:chat-stream', payload),
  clearGeminiCache: () => ipcRenderer.invoke('gemini:clear-cache'),
  analyzeScreenWithGemini: (prompt, mode = 'explain') =>
    ipcRenderer.invoke('gemini:vision-screen', { prompt, mode }),
  parseScheduleDocument: (payload) => ipcRenderer.invoke('gemini:parse-schedule', payload),
  generateGeminiTts: (text, voiceName) => ipcRenderer.invoke('gemini:tts', { text, voiceName }),
  transcribeAudio: (payload) => ipcRenderer.invoke('gemini:transcribe', payload),
  getDailyBriefing: (day) => ipcRenderer.invoke('gemini:briefing', day),
  getWeather: (city) => ipcRenderer.invoke('weather:get', city),
  getExchangeRate: () => ipcRenderer.invoke('fx:eur-mad'),

  // Smart Modes
  getSmartModes: () => ipcRenderer.invoke('modes:list'),
  saveSmartMode: (mode) => ipcRenderer.invoke('modes:save', mode),
  deleteSmartMode: (id) => ipcRenderer.invoke('modes:delete', id),
  activateSmartMode: (idOrQuery) => ipcRenderer.invoke('modes:activate', idOrQuery),
  updateSmartModeColor: (modeQuery, color) =>
    ipcRenderer.invoke('modes:update-color', { modeQuery, color }),

  // Windows Real Automation
  getInstalledApps: () => ipcRenderer.invoke('win:get-apps'),
  launchApp: (appIdOrName) => ipcRenderer.invoke('win:launch-app', appIdOrName),
  closeApp: (processName) => ipcRenderer.invoke('win:close-app', processName),
  manageWindow: (action, target) => ipcRenderer.invoke('win:manage-window', { action, target }),
  mediaControl: (action) => ipcRenderer.invoke('win:media-control', action),
  searchFiles: (query) => ipcRenderer.invoke('win:search-files', query),
  openPath: (targetPath) => ipcRenderer.invoke('win:open-path', targetPath),
  openExternalUrl: (url) => ipcRenderer.invoke('win:open-url', url),
  getAuthorizedFolders: () => ipcRenderer.invoke('win:get-authorized-folders'),
  addAuthorizedFolder: () => ipcRenderer.invoke('win:pick-authorized-folder'),
  removeAuthorizedFolder: (folderPath) => ipcRenderer.invoke('win:remove-authorized-folder', folderPath),

  // Windows Local Voice (SAPI/OneCore TTS + SAPI STT)
  listWindowsVoices: () => ipcRenderer.invoke('voice:list-windows-voices'),
  speakWindows: (opts) => ipcRenderer.invoke('voice:speak-windows', opts),
  stopSpeaking: () => ipcRenderer.invoke('voice:stop-speaking'),
  startLocalStt: (opts) => ipcRenderer.invoke('voice:start-local-stt', opts),
  stopLocalStt: () => ipcRenderer.invoke('voice:stop-local-stt'),

  // Persistent SQLite Memory, Schedule, Reminders, Countdowns, Tasks, Travel
  getStateSnapshot: () => ipcRenderer.invoke('db:snapshot'),
  saveSetting: (key, value) => ipcRenderer.invoke('db:set-setting', { key, value }),
  addMemory: (item) => ipcRenderer.invoke('db:add-memory', item),
  updateMemory: (item) => ipcRenderer.invoke('db:update-memory', item),
  deleteMemory: (id) => ipcRenderer.invoke('db:delete-memory', id),
  searchMemories: (query, category) => ipcRenderer.invoke('db:search-memories', { query, category }),
  importMemories: (items) => ipcRenderer.invoke('db:import-memories', items),
  exportMemories: () => ipcRenderer.invoke('db:export-memories'),
  saveRoutine: (routine) => ipcRenderer.invoke('db:save-routine', routine),
  deleteRoutine: (id) => ipcRenderer.invoke('db:delete-routine', id),
  runRoutine: (id) => ipcRenderer.invoke('win:run-routine', id),
  clearHistory: () => ipcRenderer.invoke('db:clear-history'),

  saveScheduleItem: (item) => ipcRenderer.invoke('db:save-schedule', item),
  deleteScheduleItem: (id) => ipcRenderer.invoke('db:delete-schedule', id),
  addReminder: (item) => ipcRenderer.invoke('db:add-reminder', item),
  updateReminderStatus: (id, status, remindAt) =>
    ipcRenderer.invoke('db:update-reminder', { id, status, remindAt }),
  deleteReminder: (id) => ipcRenderer.invoke('db:delete-reminder', id),
  saveCountdown: (item) => ipcRenderer.invoke('db:save-countdown', item),
  deleteCountdown: (id) => ipcRenderer.invoke('db:delete-countdown', id),
  addLocalTask: (item) => ipcRenderer.invoke('db:add-task', item),
  toggleLocalTask: (id, completed) => ipcRenderer.invoke('db:toggle-task', { id, completed }),
  deleteLocalTask: (id) => ipcRenderer.invoke('db:delete-task', id),
  addTravelItem: (item) => ipcRenderer.invoke('db:add-travel', item),
  toggleTravelItem: (id, checked) => ipcRenderer.invoke('db:toggle-travel', { id, checked }),
  deleteTravelItem: (id) => ipcRenderer.invoke('db:delete-travel', id),

  // Google OAuth 2.0 PKCE Workspace (Calendar, Gmail read-only, Tasks)
  googleSetClientId: (clientId) => ipcRenderer.invoke('google:set-client-id', clientId),
  googleAuthStart: () => ipcRenderer.invoke('google:auth-start'),
  googleDisconnect: () => ipcRenderer.invoke('google:disconnect'),
  googleStatus: () => ipcRenderer.invoke('google:status'),
  googleCalendarEvents: () => ipcRenderer.invoke('google:calendar'),
  googleCreateCalendarEvent: (ev) => ipcRenderer.invoke('google:create-event', ev),
  googleGmailSummary: (q) => ipcRenderer.invoke('google:gmail', q),
  googleTasks: () => ipcRenderer.invoke('google:tasks'),
  googleAddTask: (title) => ipcRenderer.invoke('google:add-task', title),
  googleCompleteTask: (id) => ipcRenderer.invoke('google:complete-task', id),

  // OBS WebSocket v5
  obsConnect: (cfg) => ipcRenderer.invoke('obs:connect', cfg),
  obsDisconnect: () => ipcRenderer.invoke('obs:disconnect'),
  obsStatus: () => ipcRenderer.invoke('obs:status'),
  obsAction: (action, params) => ipcRenderer.invoke('obs:action', { action, params }),

  // Spotify Integration
  spotifyConfig: (cfg) => ipcRenderer.invoke('spotify:set-config', cfg),
  spotifyAuthStart: () => ipcRenderer.invoke('spotify:auth-start'),
  spotifyStatus: () => ipcRenderer.invoke('spotify:status'),
  spotifyAction: (action, params) => ipcRenderer.invoke('spotify:action', { action, params }),

  // System stats
  getSystemStats: () => ipcRenderer.invoke('system:stats'),

  // Event listeners
  on: (channel, callback) => {
    if (!VALID_CHANNELS.has(channel)) return () => {};
    const handler = (_event, data) => callback(data);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
  }
});
