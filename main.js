const { app, BrowserWindow, WebContentsView, ipcMain, session, shell, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const { autoUpdater } = require('electron-updater');

// Solo para pruebas en desarrollo; la version empaquetada siempre abre Discord.
const TEST_URL = !app.isPackaged && process.env.MULTIDISCORD_URL;
// Carpeta fija, fuera del programa: las sesiones sobreviven a cualquier actualizacion o reinstalacion.
app.setPath('userData', (!app.isPackaged && process.env.MULTIDISCORD_DATA) || path.join(app.getPath('appData'), 'MultiDiscord'));
const START_URL = TEST_URL || 'https://discord.com/app';
const MAX = 40;
const DELAYS = [10, 30, 60]; // segundos entre una instancia y la siguiente

let win, state;
const views = new Map(); // id -> WebContentsView
const queue = [];
let timer = null;
let quitting = false;
let update = { status: 'off', version: '', percent: 0 }; // off | idle | checking | downloading | ready | installing | error

const file = () => path.join(app.getPath('userData'), 'cuentas.json');
const newAccount = (id) => ({ id, name: `Instancia ${id}`, muted: true, auto: false });

function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(file(), 'utf8'));
    if (Array.isArray(s.accounts) && s.accounts.length) {
      if (!DELAYS.includes(s.delay)) s.delay = 30;
      return s;
    }
  } catch {}
  return { accounts: Array.from({ length: 20 }, (_, i) => newAccount(i + 1)), perPage: 4, delay: 30, bounds: null };
}
function save() {
  const tmp = file() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, file());
}
const account = (id) => state.accounts.find((a) => a.id === id);

function isAllowed(url) {
  try {
    const u = new URL(url);
    if (TEST_URL) return u.origin === new URL(TEST_URL).origin;
    return u.protocol === 'https:' && (u.hostname === 'discord.com' || u.hostname.endsWith('.discord.com'));
  } catch { return false; }
}
function openOutside(url) {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
}

function push() {
  if (!win || win.isDestroyed()) return;
  win.webContents.send('state', {
    perPage: state.perPage,
    delay: state.delay,
    delays: DELAYS,
    max: MAX,
    version: app.getVersion(),
    update,
    accounts: state.accounts.map((a) => {
      const v = views.get(a.id);
      return { ...a, open: !!v, queued: queue.includes(a.id), title: v ? v.webContents.getTitle() : '', error: v ? v.loadError || '' : '' };
    }),
  });
}

function openAccount(id) {
  const a = account(id);
  if (!a || views.has(id)) return;
  const ses = session.fromPartition(`persist:cuenta-${id}`);
  const okPerms = ['notifications', 'media', 'clipboard-sanitized-write', 'fullscreen'];
  ses.setPermissionRequestHandler((wc, perm, cb, d) => cb(okPerms.includes(perm) && isAllowed(d.requestingUrl || wc.getURL())));
  ses.setPermissionCheckHandler((wc, perm, origin) => okPerms.includes(perm) && isAllowed(origin));

  const v = new WebContentsView({ webPreferences: { session: ses, contextIsolation: true, sandbox: true, nodeIntegration: false } });
  views.set(id, v);
  const wc = v.webContents;
  v.setVisible(false);
  v.setBackgroundColor('#1e1f22');
  wc.setAudioMuted(a.muted);
  wc.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  const guard = (e, url) => { if (!isAllowed(url)) { e.preventDefault(); openOutside(url); } };
  wc.on('will-navigate', guard);
  wc.on('will-redirect', (e) => { if (e.isMainFrame) guard(e, e.url); });
  wc.on('page-title-updated', push);
  wc.on('did-finish-load', () => { if (v.zoom) wc.setZoomFactor(v.zoom); push(); });
  wc.on('did-start-loading', () => { v.loadError = ''; });
  wc.on('did-fail-load', (_e, code, desc, _u, main) => { if (main && code !== -3) { v.loadError = desc; v.setVisible(false); push(); } });
  wc.on('render-process-gone', () => { if (!quitting) closeAccount(id); });
  win.contentView.addChildView(v);
  wc.loadURL(START_URL).catch(() => {});
  push();
}
function closeAccount(id) {
  const i = queue.indexOf(id);
  if (i >= 0) queue.splice(i, 1);
  const v = views.get(id);
  if (v) {
    views.delete(id);
    session.fromPartition(`persist:cuenta-${id}`).flushStorageData();
    if (win && !win.isDestroyed()) win.contentView.removeChildView(v);
    if (!v.webContents.isDestroyed()) v.webContents.close();
  }
  push();
}
function step() {
  timer = null;
  const id = queue.shift();
  if (id !== undefined) openAccount(id);
  if (queue.length) timer = setTimeout(step, TEST_URL ? 50 : state.delay * 1000);
}
// Abre solo las instancias marcadas para el inicio, de una en una y con pausa.
function openChosen() {
  for (const { id } of state.accounts.filter((a) => a.auto)) if (!views.has(id) && !queue.includes(id)) queue.push(id);
  if (queue.length && !timer) step();
  push();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1500, height: 900, ...(state.bounds || {}), minWidth: 800, minHeight: 500,
    title: 'MultiDiscord', backgroundColor: '#111214', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  win.removeMenu();
  win.loadFile('ui.html');
  win.webContents.once('did-finish-load', () => { push(); openChosen(); });
  win.on('close', () => {
    quitting = true;
    state.bounds = win.getNormalBounds();
    save();
    for (const id of views.keys()) session.fromPartition(`persist:cuenta-${id}`).flushStorageData();
  });
  win.on('closed', () => {
    for (const v of views.values()) if (!v.webContents.isDestroyed()) v.webContents.close();
    views.clear();
    win = null;
  });
}

// Solo la interfaz propia puede enviar ordenes; las paginas de Discord no tienen acceso.
const on = (ch, fn) => ipcMain.on(ch, (e, ...args) => { if (win && e.sender === win.webContents) fn(...args); });

on('layout', (slots) => {
  const shown = new Map(slots.map((s) => [s.id, s]));
  for (const [id, v] of views) {
    const s = shown.get(id);
    if (!s || v.loadError) { v.setVisible(false); continue; }
    v.setBounds({ x: Math.round(s.x), y: Math.round(s.y), width: Math.round(s.w), height: Math.round(s.h) });
    v.zoom = Math.min(1, Math.max(0.3, s.w / 1000));
    v.webContents.setZoomFactor(v.zoom);
    v.setVisible(true);
  }
});
on('open', (id) => { const i = queue.indexOf(id); if (i >= 0) queue.splice(i, 1); openAccount(id); });
on('close', closeAccount);
on('open-chosen', openChosen);
on('auto', (id) => { const a = account(id); if (a) { a.auto = !a.auto; save(); push(); } });
on('delay', (n) => { if (DELAYS.includes(n)) { state.delay = n; save(); push(); } });
on('close-all', () => { queue.length = 0; for (const id of [...views.keys()]) closeAccount(id); });
on('reload', (id) => { const v = views.get(id); if (v) { v.loadError = ''; v.webContents.loadURL(START_URL).catch(() => {}); push(); } });
on('rename', (id, name) => { const a = account(id); if (a) { a.name = String(name).trim().slice(0, 40) || `Instancia ${id}`; save(); push(); } });
on('mute', (id) => { const a = account(id); if (a) { a.muted = !a.muted; views.get(id)?.webContents.setAudioMuted(a.muted); save(); push(); } });
on('per-page', (n) => { if ([1, 4, 9, 20].includes(n)) { state.perPage = n; save(); push(); } });
on('add', () => {
  if (state.accounts.length >= MAX) return;
  const id = Math.max(...state.accounts.map((a) => a.id)) + 1;
  state.accounts.push(newAccount(id)); save(); push();
});
on('logout', async (id) => {
  const a = account(id);
  if (!a) return;
  const r = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Cancelar', 'Borrar sesión'], defaultId: 0, cancelId: 0,
    message: `¿Borrar la sesión guardada de "${a.name}"?`, detail: 'Tendrás que iniciar sesión otra vez en este espacio. La cuenta de Discord no se borra.',
  });
  if (r.response !== 1) return;
  closeAccount(id);
  await session.fromPartition(`persist:cuenta-${id}`).clearStorageData();
  openAccount(id);
});

// --- Actualizaciones ---
const CHECK_EVERY = 4 * 60 * 60 * 1000;
function setUpdate(u) { update = { ...update, ...u }; push(); }
function checkUpdates() {
  if (['off', 'checking', 'downloading', 'ready', 'installing'].includes(update.status)) return;
  autoUpdater.checkForUpdates().catch(() => {}); // el error llega por el evento 'error'
}
function setupUpdates() {
  // Sin app-update.yml (desarrollo o copia portatil) no hay de donde actualizar.
  if (!app.isPackaged || !fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'))) return;
  autoUpdater.disableWebInstaller = true;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true; // si no se pulsa el boton, se instala al cerrar la app
  autoUpdater.on('checking-for-update', () => setUpdate({ status: 'checking' }));
  autoUpdater.on('update-not-available', () => setUpdate({ status: 'idle' }));
  autoUpdater.on('update-available', (i) => setUpdate({ status: 'downloading', version: i.version, percent: 0 }));
  autoUpdater.on('download-progress', (p) => { const percent = Math.floor(p.percent); if (percent !== update.percent) setUpdate({ percent }); });
  autoUpdater.on('update-downloaded', (i) => setUpdate({ status: 'ready', version: i.version }));
  autoUpdater.on('error', (e) => { console.error('Actualizacion:', e.message); setUpdate({ status: 'error' }); });
  update.status = 'idle';
  setTimeout(checkUpdates, 10000);
  setInterval(checkUpdates, CHECK_EVERY);
}
on('check-update', checkUpdates);
on('install-update', async () => {
  if (update.status !== 'ready') return;
  setUpdate({ status: 'installing' });
  // Guarda en disco todas las sesiones antes de reiniciar.
  await Promise.allSettled([...views.keys()].map((id) => {
    const ses = session.fromPartition(`persist:cuenta-${id}`);
    ses.flushStorageData();
    return ses.cookies.flushStore();
  }));
  autoUpdater.quitAndInstall(true, true); // silencioso y vuelve a abrir la app
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => { state = loadState(); createWindow(); setupUpdates(); });
  app.on('window-all-closed', () => app.quit());
}
