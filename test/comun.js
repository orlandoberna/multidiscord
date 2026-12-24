const fs = require('fs');
const os = require('os');
const path = require('path');
const { _electron } = require('playwright-core');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const salida = path.join(__dirname, 'salida');
fs.mkdirSync(salida, { recursive: true });

async function esperar(fn, valor, ms = 45000) {
  const fin = Date.now() + ms;
  let v;
  while (Date.now() < fin) {
    v = await fn();
    if (v === valor) return;
    await sleep(200);
  }
  throw new Error(`Se esperaba ${valor} y hay ${v}`);
}
async function interfaz(app) {
  for (let i = 0; i < 150; i++) {
    const w = app.windows().find((x) => x.url().includes('ui.html'));
    if (w) { await w.waitForSelector('.row'); return w; }
    await sleep(100);
  }
  throw new Error('No aparece la ventana principal');
}
// Captura de la interfaz propia (las paginas incrustadas no salen en ella).
async function captura(app, nombre) {
  const b64 = await app.evaluate(async ({ BrowserWindow }) => (await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64'));
  fs.writeFileSync(path.join(salida, nombre + '.png'), Buffer.from(b64, 'base64'));
}
const lanzar = (executablePath, args, env) => {
  const e = { ...process.env, ...env };
  delete e.NODE_OPTIONS;
  if (process.platform === 'linux') args = ['--no-sandbox', ...args];
  return _electron.launch({ executablePath, args, env: e });
};
const temporal = () => fs.mkdtempSync(path.join(os.tmpdir(), 'multidiscord-'));

module.exports = { sleep, esperar, interfaz, captura, lanzar, temporal };
