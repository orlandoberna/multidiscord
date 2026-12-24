// Comprueba, con una pagina local en vez de Discord, que cada instancia tiene su sesion y que se conserva al reiniciar.
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { sleep, esperar, interfaz, captura, lanzar, temporal } = require('./comun');

const RAIZ = path.join(__dirname, '..');
const N = 20;
const paginas = (app, js) => app.evaluate(async ({ webContents }, codigo) => {
  const lista = webContents.getAllWebContents().filter((w) => w.getURL().startsWith('http')).sort((a, b) => a.id - b.id);
  const r = [];
  for (const w of lista) r.push(await w.executeJavaScript(codigo));
  return r;
}, js);
const abiertas = (app) => app.evaluate(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getURL().startsWith('http') && !w.isLoading()).length);

(async () => {
  const srv = http.createServer((_q, r) => { r.setHeader('content-type', 'text/html'); r.end('<title>prueba</title>ok'); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const datos = temporal();
  const cuentas = (auto) => Array.from({ length: N }, (_, i) => ({ id: i + 1, name: `Instancia ${i + 1}`, muted: true, auto }));
  const escribir = (auto) => fs.writeFileSync(path.join(datos, 'cuentas.json'), JSON.stringify({ accounts: cuentas(auto), perPage: 4, delay: 10, bounds: null }));
  const abrir = () => lanzar(require('electron'), [RAIZ], { MULTIDISCORD_URL: `http://127.0.0.1:${srv.address().port}/`, MULTIDISCORD_DATA: datos });

  escribir(false);
  let app = await abrir();
  await interfaz(app);
  await sleep(1500);
  assert.equal(await abiertas(app), 0);
  console.log('ok: sin instancias elegidas no se abre ninguna');
  await app.close();

  escribir(true);
  app = await abrir();
  let ui = await interfaz(app);
  await esperar(() => abiertas(app), N);
  assert((await paginas(app, 'navigator.userAgent')).every((ua) => ua.includes('MultiDiscord/')));
  assert((await paginas(app, 'typeof require + typeof window.api')).every((t) => t === 'undefinedundefined'));
  console.log('ok: la app se identifica y las paginas no tienen acceso al sistema');

  await app.evaluate(async ({ webContents }) => {
    const lista = webContents.getAllWebContents().filter((w) => w.getURL().startsWith('http')).sort((a, b) => a.id - b.id);
    for (const [i, w] of lista.entries()) await w.executeJavaScript(`localStorage.sesion = "usuario-${i + 1}"; document.cookie = "c=${i + 1};max-age=99999"; 0`);
  });
  for (const n of [1, 4, 9, 20]) {
    await ui.click(`#sizes button:text-is("${n}")`);
    await esperar(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].contentView.children.filter((c) => c.webContents && c.webContents.getURL().startsWith('http') && c.getVisible()).length), n);
  }
  console.log('ok: vistas de 1, 4, 9 y 20');
  await captura(app, 'sesiones');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()).catch(() => {});
  await sleep(3000);
  await app.close().catch(() => {});

  app = await abrir();
  ui = await interfaz(app);
  await esperar(() => abiertas(app), N);
  (await paginas(app, 'localStorage.sesion + "|" + document.cookie')).forEach((v, i) => assert.equal(v, `usuario-${i + 1}|c=${i + 1}`));
  console.log(`ok: las ${N} sesiones siguen separadas y guardadas tras reiniciar`);
  await app.close();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
