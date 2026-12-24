const $ = (id) => document.getElementById(id);
const dims = { 1: [1, 1], 4: [2, 2], 9: [3, 3], 20: [5, 4] };
let s = null, page = 0, editing = null;

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
const btn = (text, title, fn) => {
  const b = el('button', { textContent: text, title, onclick: (e) => { e.stopPropagation(); fn(); } });
  b.setAttribute('aria-label', title);
  return b;
};
const visible = () => s.accounts.slice(page * s.perPage, (page + 1) * s.perPage);
const unread = (a) => (a.title.match(/^\((\d+)\)/) || [])[1];
const status = (a) => (a.error ? 'error' : a.open ? 'open' : a.queued ? 'queued' : '');

function setSize(n) {
  const first = page * s.perPage;
  s.perPage = n; page = Math.floor(first / n);
  api.send('per-page', n); render();
}
function goTo(a) { page = Math.floor(s.accounts.indexOf(a) / s.perPage); render(); }
function zoomTo(a) { const i = s.accounts.indexOf(a); s.perPage = 1; page = i; api.send('per-page', 1); render(); }

function renderList() {
  if (editing !== null) return; // no borrar lo que se esta escribiendo
  const shown = new Set(visible().map((a) => a.id));
  const top = $('list').scrollTop;
  $('list').replaceChildren(...s.accounts.map((a) => {
    const row = el('div', { className: 'row' + (shown.has(a.id) ? ' shown' : ''), onclick: () => goTo(a), ondblclick: () => zoomTo(a) },
      el('span', { className: 'dot ' + status(a) }), el('span', { className: 'name', textContent: a.name, title: a.name }));
    if (unread(a)) row.append(el('span', { className: 'badge', textContent: unread(a) }));
    const star = btn(a.auto ? '★' : '☆', a.auto ? 'No abrir al iniciar' : 'Abrir al iniciar', () => api.send('auto', a.id));
    if (a.auto) star.className = 'star';
    row.append(star, btn('✎', 'Cambiar nombre', () => rename(a, row)), btn(a.muted ? '🔇' : '🔊', a.muted ? 'Activar sonido' : 'Silenciar', () => api.send('mute', a.id)));
    return row;
  }));
  $('list').scrollTop = top;
}
function rename(a, row) {
  editing = a.id;
  const input = el('input', { value: a.name, maxLength: 40, onclick: (e) => e.stopPropagation() });
  let done = false;
  const finish = (ok) => { if (done) return; done = true; editing = null; if (ok) api.send('rename', a.id, input.value); renderList(); };
  input.onkeydown = (e) => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); };
  input.onblur = () => finish(true);
  row.querySelector('.name').replaceWith(input);
  input.focus(); input.select();
}
function renderGrid() {
  const [c, r] = dims[s.perPage];
  $('grid').style.gridTemplate = `repeat(${r}, minmax(0,1fr)) / repeat(${c}, minmax(0,1fr))`;
  $('grid').replaceChildren(...visible().map((a) => {
    const slot = el('div', { className: 'slot' });
    slot.dataset.id = a.id;
    if (a.error) slot.append(el('span', { textContent: 'No se pudo cargar: ' + a.error }), btn('Reintentar', 'Reintentar', () => api.send('reload', a.id)));
    else if (a.queued) slot.append('En cola…');
    else if (!a.open) slot.append(btn('Abrir', 'Abrir instancia', () => api.send('open', a.id)));
    else slot.append('Cargando…');
    const head = el('div', { className: 'head' }, el('span', { className: 'name', textContent: a.name }));
    if (s.perPage > 1) head.append(btn('⛶', 'Ver en grande', () => zoomTo(a)));
    if (a.open) head.append(btn('⟳', 'Recargar', () => api.send('reload', a.id)), btn('✕', 'Cerrar (la sesión queda guardada)', () => api.send('close', a.id)));
    head.append(btn('⎋', 'Borrar sesión guardada', () => api.send('logout', a.id)));
    return el('div', { className: 'cell' }, head, slot);
  }));
}
function sendLayout() {
  if (!s) return;
  api.send('layout', [...document.querySelectorAll('.slot')].map((n) => {
    const b = n.getBoundingClientRect();
    return { id: Number(n.dataset.id), x: b.x, y: b.y, w: b.width, h: b.height };
  }));
}
function renderUpdate() {
  const u = s.update;
  const text = { off: '', idle: 'Al día', checking: 'Buscando…', downloading: `Descargando ${u.version}: ${u.percent}%`, ready: 'Actualización lista', installing: 'Instalando…', error: 'Sin conexión con actualizaciones' }[u.status];
  $('version').textContent = `v${s.version}` + (text ? ' · ' + text : '');
  $('version').disabled = !['idle', 'error'].includes(u.status);
  $('update').hidden = !['ready', 'installing'].includes(u.status);
  $('update').disabled = u.status === 'installing';
  $('update').textContent = u.status === 'installing' ? 'Instalando…' : `Reiniciar para actualizar a ${u.version}`;
  $('update').title = 'Tus sesiones se conservan. Si no lo pulsas, se instala al cerrar la app.';
}
function render() {
  const pages = Math.ceil(s.accounts.length / s.perPage);
  page = Math.min(Math.max(page, 0), pages - 1);
  $('sizes').replaceChildren(...[1, 4, 9, 20].map((n) => { const b = btn(String(n), `Ver ${n} a la vez`, () => setSize(n)); if (n === s.perPage) b.className = 'on'; b.style.marginRight = '4px'; return b; }));
  $('page').textContent = `Página ${page + 1} de ${pages}`;
  $('prev').disabled = page === 0; $('next').disabled = page === pages - 1;
  $('add').disabled = s.accounts.length >= s.max;
  $('openChosen').disabled = !s.accounts.some((a) => a.auto && !a.open && !a.queued);
  $('delay').replaceChildren(...s.delays.map((n) => el('option', { value: n, textContent: `${n} s`, selected: n === s.delay })));
  renderUpdate(); renderList(); renderGrid(); sendLayout();
}
$('openChosen').onclick = () => api.send('open-chosen');
$('delay').onchange = () => api.send('delay', Number($('delay').value));
$('closeAll').onclick = () => api.send('close-all');
$('version').onclick = () => api.send('check-update');
$('update').onclick = () => api.send('install-update');
$('add').onclick = () => api.send('add');
$('prev').onclick = () => { page--; render(); };
$('next').onclick = () => { page++; render(); };
new ResizeObserver(sendLayout).observe($('grid'));
api.onState((n) => { s = n; render(); });
