// Abre la app ya instalada en Windows, sin entrar en Discord, y comprueba que la ventana funciona.
// Solo para CI: usa los datos reales del usuario de Windows.
const assert = require('assert');
const path = require('path');
const { interfaz, captura, lanzar } = require('./comun');

(async () => {
  if (!process.env.CI) throw new Error('Esta prueba solo se ejecuta en CI');
  const exe = path.join(process.env.LOCALAPPDATA, 'Programs', 'multi-discord', 'MultiDiscord.exe');
  const app = await lanzar(exe, []);
  const ui = await interfaz(app);
  assert.equal(await ui.locator('.row').count(), 20);
  assert.equal(await app.evaluate(({ app: a }) => a.isPackaged), true);
  assert.equal(await app.evaluate(({ app: a }) => a.getPath('userData')), path.join(process.env.APPDATA, 'MultiDiscord'));
  const version = await ui.textContent('#version');
  assert(version.startsWith('v' + require('../package.json').version), version);
  await captura(app, 'instalada');
  console.log('ok: app instalada y abierta en Windows,', version);
  await app.close();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
