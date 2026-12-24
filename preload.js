const { contextBridge, ipcRenderer } = require('electron');
const allowed = ['layout', 'open', 'close', 'open-chosen', 'auto', 'delay', 'close-all', 'reload', 'rename', 'mute', 'per-page', 'add', 'logout', 'check-update', 'install-update'];
contextBridge.exposeInMainWorld('api', {
  send: (ch, ...args) => { if (allowed.includes(ch)) ipcRenderer.send(ch, ...args); },
  onState: (fn) => ipcRenderer.on('state', (_e, s) => fn(s)),
});
