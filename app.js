'use strict';

const KEY = 'skill2027';
const ACCOUNTS = ['PS5', 'PC'];
const TYPES = ['Épico', 'Showtime', 'Popular (POTW)', 'Big Time', 'Destacado', 'Estándar', 'Otro'];
// Habilidades estándar (entrenables)
const SKILLS = [
  // Regate y control de balón
  'Amago por detrás y giro', 'Bicicleta', 'Control con la suela', 'Doble toque', 'Elástica', 'Marsellesa', 'Rebote interior', 'Recorte con giro', 'Sombrero', 'Toque de espuela',
  // Disparo y finalización
  'Cabeceador', 'Disparo ascendente', 'Disparo con rosca', 'Disparo descendente', 'Disparo lejano con rosca', 'Especialista en penaltis', 'Finalización acrobática', 'Folha seca', 'Remate al primer toque', 'Tiro de larga distancia', 'Vaselina',
  // Pase y centro
  'Centro con rosca', 'Pase al primer toque', 'Pase bombeado bajo', 'Pase en profundidad', 'Pase medido', 'Pase sin mirar', 'Rabona', 'Tiro con el exterior',
  // Defensa y portería
  'Bloqueador', 'Despeje acrobático', 'Entrada deslizante', 'Interceptador', 'Marcaje', 'Parapenaltis', 'Patadón en corto', 'Patadón en largo', 'Saque de meta largo', 'Superioridad aérea',
  // Físico, táctica y mentalidad
  'As en la manga', 'Capitanía', 'Delantero atrasado', 'Espíritu de lucha', 'Picardía', 'Saque de banda largo'
];
// Otros nombres con los que también se puede buscar (Latinoamérica)
const ALIASES = { 'Recorte con giro': 'Cortada', 'Toque de espuela': 'Espuela', 'Tiro de larga distancia': 'Disparo lejano', 'Parapenaltis': 'Atajapenaltis', 'As en la manga': 'Súper refuerzo' };
// Nombres de versiones anteriores de la app -> nombres actuales
const OLD_NAMES = {
  'Cabeceo': 'Cabeceador', 'Centro preciso': 'Centro con rosca', 'Pase ponderado': 'Pase medido', 'Giro de Marsella': 'Marsellesa', 'Intercepción': 'Interceptador',
  'Super suplente': 'As en la manga', 'Disparo sin rotación': 'Folha seca', 'Exterior del pie': 'Tiro con el exterior', 'Acrobacias': 'Finalización acrobática',
  'Bicicletas': 'Bicicleta', 'Taconazo': 'Toque de espuela', 'Despeje tendido PT': 'Patadón en corto',
  'Despeje largo PT': 'Patadón en largo', 'Saque largo PT': 'Saque de meta largo', 'Malicia': 'Picardía', 'Disparo lejano': 'Tiro de larga distancia'
};
const CATALOG_VERSION = 4;
const MAX = 5;

/* ---------- utilidades ---------- */
const $ = id => document.getElementById(id);
const val = id => $(id).value.trim();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Compara sin mayúsculas, tildes ni espacios sobrantes.
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };

/* ---------- datos ---------- */
const emptyAccount = () => ({ donors: [], receivers: [], reservations: [], transfers: [] });
const emptyData = () => ({ db: { PS5: emptyAccount(), PC: emptyAccount() }, seq: 0, version: CATALOG_VERSION });

// Pasa los nombres antiguos a los actuales, una sola vez.
function migrate(x) {
  if (x.version >= CATALOG_VERSION) return x;
  const swap = s => Object.hasOwn(OLD_NAMES, s) ? OLD_NAMES[s] : s;
  ACCOUNTS.forEach(a => {
    const d = x.db[a];
    d.donors.forEach(r => { r.skill = swap(r.skill); });
    d.receivers.forEach(y => { y.skills = [...new Set(y.skills.map(swap))]; if (y.wanted) y.wanted = y.wanted.map(swap); });
    [...d.reservations, ...d.transfers].forEach(r => { r.skill = swap(r.skill); });
  });
  if (x.custom) x.custom = x.custom.map(swap);
  if (x.renamed) x.renamed = Object.fromEntries(Object.entries(x.renamed).map(([k, v]) => [swap(k), v]));
  // Las habilidades anotadas a mano eran en realidad las deseadas: solo quedan como
  // recibidas las que constan en el historial de transferencias.
  ACCOUNTS.forEach(a => {
    const d = x.db[a];
    d.receivers.forEach(y => {
      const got = y.skills.filter(s => d.transfers.some(t => t.receiver === y.id && norm(t.skill) === norm(s)));
      const manual = y.skills.filter(s => !got.includes(s));
      y.skills = got;
      y.wanted = [...new Set([...manual, ...(y.wanted || [])])];
    });
  });
  x.version = CATALOG_VERSION;
  return x;
}

// Lanza un error si los datos no tienen la forma esperada.
function validate(x) {
  const need = ok => { if (!ok) throw new Error('Datos no válidos'); };
  const id = n => Number.isSafeInteger(n) && n >= 0;
  const str = s => typeof s === 'string';
  const obj = o => o !== null && typeof o === 'object';
  need(obj(x) && id(x.seq) && obj(x.db));
  let max = x.seq;
  for (const a of ACCOUNTS) {
    const d = x.db[a];
    need(obj(d) && ['donors', 'receivers', 'reservations', 'transfers'].every(k => Array.isArray(d[k])));
    const check = (list, rule) => list.forEach(r => { need(obj(r) && id(r.id) && rule(r)); max = Math.max(max, r.id); });
    check(d.donors, r => str(r.name) && str(r.skill) && typeof r.reserved === 'boolean');
    check(d.receivers, r => str(r.name) && str(r.type) && str(r.edition) && Array.isArray(r.skills) && r.skills.every(str) && (r.wanted === undefined || (Array.isArray(r.wanted) && r.wanted.every(str))));
    const move = r => id(r.donor) && id(r.receiver) && str(r.skill) && str(r.from) && str(r.to) && (r.date === undefined || str(r.date));
    check(d.reservations, move);
    check(d.transfers, move);
  }
  need(x.custom === undefined || (Array.isArray(x.custom) && x.custom.every(str)));
  need(x.renamed === undefined || (obj(x.renamed) && Object.values(x.renamed).every(str)));
  x.seq = max;
  return x;
}

let data = emptyData();
let locked = false;      // true: no se escribe para no pisar datos dañados
let damaged = null;      // texto original que no se pudo leer
let undoStack = [];

function load() {
  const raw = read(KEY);
  if (raw === null) { data = emptyData(); return; }
  try {
    data = validate(JSON.parse(raw));
    if (!(data.version >= CATALOG_VERSION)) write(KEY + '-antes-de-cambiar-nombres', raw);
    migrate(data);
  } catch (e) {
    data = emptyData();
    damaged = raw;
    locked = !write(KEY + '-danado-' + Date.now(), raw);
  }
}

// Aplica un cambio y lo guarda, dejando un punto para deshacer.
function commit(message, change) {
  undoStack.push(JSON.stringify(data));
  if (undoStack.length > 20) undoStack.shift();
  change();
  persist();
  render();
  toast(message, true);
}

function persist() {
  if (locked || !write(KEY, JSON.stringify(data))) alert('No se pudo guardar en el dispositivo. Exporta una copia de seguridad.');
}

function undo() {
  if (!undoStack.length) return;
  data = JSON.parse(undoStack.pop());
  persist();
  render();
  toast('Cambio deshecho', false);
}

const acc = () => data.db[route.account];
const find = (list, id) => acc()[list].find(x => x.id === id);
const pending = y => acc().reservations.filter(r => r.receiver === y.id);
// Habilidades de la lista de un receptor: recibidas, reservadas y deseadas.
const total = y => y.skills.length + pending(y).length + wishes(y).length;
const full = () => alert(`Este jugador ya tiene ${MAX} habilidades`);
const has = (y, skill, ignore) => [...y.skills.filter((s, i) => i !== ignore), ...pending(y).map(r => r.skill)].some(s => norm(s) === norm(skill));
const label = y => y.name + ' · ' + y.type + ' ' + y.edition;
const catalog = () => {
  const all = new Map();
  const add = s => { if (!all.has(norm(s))) all.set(norm(s), s); };
  SKILLS.forEach(s => add(data.renamed?.[s] ?? s));
  (data.custom || []).forEach(add);
  ACCOUNTS.forEach(a => {
    data.db[a].donors.forEach(d => add(d.skill));
    data.db[a].receivers.forEach(y => [...y.skills, ...(y.wanted || [])].forEach(add));
  });
  return [...all.values()].sort((a, b) => a.localeCompare(b, 'es'));
};
const aliases = s => Object.hasOwn(ALIASES, s) ? ALIASES[s] : '';
const exact = s => catalog().find(c => norm(c) === norm(s));
const known = s => exact(s) || catalog().find(c => aliases(c) && norm(aliases(c)) === norm(s));

/* ---------- nombres de jugadores ---------- */
const playerNames = () => {
  const all = new Map();
  ACCOUNTS.forEach(a => {
    const d = data.db[a];
    [...d.donors.map(x => x.name), ...d.receivers.map(y => y.name), ...d.reservations.map(r => r.from), ...d.transfers.map(r => r.from)]
      .forEach(n => { if (!all.has(norm(n))) all.set(norm(n), n); });
  });
  return [...all.values()].sort((a, b) => a.localeCompare(b, 'es'));
};
// Número de letras que hay que cambiar, añadir, quitar o intercambiar.
function distance(a, b) {
  const t = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => i && j ? 0 : i + j));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    t[i][j] = Math.min(t[i - 1][j] + 1, t[i][j - 1] + 1, t[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) t[i][j] = Math.min(t[i][j], t[i - 2][j - 2] + 1);
  }
  return t[a.length][b.length];
}
// Devuelve el nombre ya guardado si es el mismo o si parece una errata y se acepta.
function fixName(name) {
  const key = norm(name), all = playerNames();
  const same = all.find(n => norm(n) === key);
  if (same) return same;
  const near = all.find(n => key.length > 3 && distance(norm(n), key) <= (key.length > 8 ? 2 : 1));
  return near && confirm(`Ya existe «${near}».\n\nAceptar: usar «${near}».\nCancelar: guardar «${name}» como otro jugador.`) ? near : name;
}

/* ---------- navegación (también con el botón atrás del móvil) ---------- */
let route = { page: 'home', account: '', i: 0 };
const query = {};

function resetDraft() { picks = []; pickLimit = MAX; lastSkill = ''; }
function go(page, account = route.account) {
  resetDraft();
  route = { page, account, i: route.i + 1 };
  history.pushState(route, '');
  render();
  scrollTo(0, 0);
}
addEventListener('popstate', e => {
  route = e.state || { page: 'home', account: '', i: 0 };
  if ($('dlg').open) $('dlg').close();
  resetDraft();
  render();
});

/* ---------- componentes ---------- */
const btn = (act, text, cls = '', attrs = '') => `<button class="${cls}" data-act="${act}" ${attrs}>${text}</button>`;
const tile = (page, cls, icon, title, sub, account = route.account) =>
  btn('go', `<i>${icon}</i>${title}<br><small>${sub}</small>`, 'tile ' + cls, `data-page="${page}" data-account="${account}"`);
const options = (list, selected) => list.map(s => `<option${s === selected ? ' selected' : ''}>${esc(s)}</option>`).join('');
// Campo con desplegable que se filtra al escribir.
const combo = (id, placeholder, value = '', extra = '') => `<div class="combo"><input id="${id}" role="combobox" aria-expanded="false" aria-label="${placeholder}" placeholder="${placeholder}" autocomplete="off" data-combo value="${esc(value)}" ${extra}><div class="options" role="listbox" hidden></div></div>`;
let picks = [];       // habilidades elegidas en el formulario de receptor
let pickLimit = MAX;
const chips = () => `<small>${picks.length} de ${pickLimit} habilidades</small><div>${picks.map((s, i) => btn('unpick', esc(s) + ' ✕', 'chip', `type="button" data-index="${i}" aria-label="Quitar ${esc(s)}"`)).join('')}</div>`;
const picker = () => `<label for="pick">HABILIDADES</label>${combo('pick', 'Escribe o elige una habilidad', '', 'data-pick')}<div id="chips">${chips()}</div>`;
function addPick(text) {
  const skill = known(text);
  if (!skill) return false;
  if (picks.some(s => norm(s) === norm(skill))) return true;
  if (picks.length >= pickLimit) { full(); return true; }
  picks.push(skill);
  $('chips').innerHTML = chips();
  return true;
}
// false si queda escrito algo que no está en la lista
function takePending() {
  const text = val('pick');
  if (text && !addPick(text)) { alert(`«${text}» no está en la lista. Puedes añadirla en HABILIDADES.`); return false; }
  return true;
}
const search = (key, placeholder) => `<input id="q" data-search="${key}" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(query[key] || '')}">`;
const matches = (key, ...fields) => { const text = norm(fields.join(' ')); return norm(query[key] || '').split(' ').every(w => text.includes(w)); };

// Deseadas que caben en las casillas libres y aún no se tienen.
const wishes = y => (y.wanted || []).filter(s => !has(y, s)).slice(0, Math.max(0, MAX - y.skills.length - pending(y).length));
const wants = (y, skill) => wishes(y).some(s => norm(s) === norm(skill));
const canTake = (y, skill) => !has(y, skill) && (wants(y, skill) || total(y) < MAX);
const reservationOf = x => acc().reservations.find(r => r.donor === x.id);
// Cada copia cuenta por separado: solo deja de estar libre la que se ha reservado.
const taken = x => x.reserved;
const donorsOf = skill => acc().donors.filter(x => !taken(x) && norm(x.skill) === norm(skill));
const unwish = (y, skill) => { if (y.wanted) y.wanted = y.wanted.filter(s => norm(s) !== norm(skill)); };
const nameKey = s => norm(s).split(' ').sort().join(' ');
const duplicate = (name, type, edition, ignore) => acc().receivers.find(y => y !== ignore && nameKey(y.name) === nameKey(name) && y.type === type && norm(y.edition) === norm(edition));
function similar(text) {
  const words = norm(text).split(' ').filter(w => w.length > 1);
  const found = words.length ? acc().receivers.filter(y => words.some(w => norm(y.name).includes(w))) : [];
  return found.length ? `<div class="notice"><b>Posibles coincidencias:</b>${found.map(y =>
    `<div class="donor"><span>${esc(label(y))}</span>${btn('see', 'Ver', 'blue', `type="button" data-id="${y.id}"`)}</div>`).join('')}</div>` : '';
}
const day = iso => { const t = new Date(iso); return isNaN(t) ? '' : t.toLocaleDateString('es-ES'); };

function slots(y) {
  const remove = (kind, skill) => btn('dropSkill', '✕', 'red x', `data-id="${y.id}" data-kind="${kind}" data-skill="${esc(skill)}" aria-label="Eliminar ${esc(skill)}"`);
  const receive = skill => btn('receive', 'RECIBIR', 'blue', `data-id="${y.id}" data-skill="${esc(skill)}"`);
  const row = (cls, title, note, buttons) => `<div class="slot ${cls}"><span>${title}<small>${note}</small></span><span class="acts">${buttons}</span></div>`;
  const got = y.skills.map(s => row('used', '✓ ' + esc(s), 'Recibida', remove('got', s)));
  const held = pending(y).map(r => row('held', '🔒 ' + esc(r.skill), 'Reservada · donante: ' + esc(r.from), receive(r.skill) + btn('cancel', 'DESHACER RESERVA', 'orange', `data-id="${r.id}"`) + remove('held', r.skill)));
  const wanted = wishes(y).map(s => {
    const who = donorsOf(s);
    return row('', '★ ' + esc(s), who.length ? 'Disponible: ' + esc([...new Set(who.map(x => x.name))].join(', ')) : 'Sin donante',
      btn('seek', 'BUSCAR DONANTE', 'orange', `data-id="${y.id}" data-skill="${esc(s)}"`) + receive(s) + remove('wanted', s));
  });
  return `<div class="slots">${[...got, ...held, ...wanted].join('')}</div><small>${total(y)} de ${MAX} HABILIDADES · ${got.length} RECIBIDAS</small>`;
}

/* ---------- listas filtrables ---------- */
let groupBy = 'skill', lastSkill = '';
const lists = {
  donors() {
    const found = acc().donors.filter(x => matches('donors', x.name) || matches('donors', x.skill, aliases(x.skill)));
    const other = groupBy === 'skill' ? 'name' : 'skill';
    return [...new Set(found.map(x => x[groupBy]))].sort((a, b) => a.localeCompare(b, 'es')).map(title => {
      const rows = found.filter(x => x[groupBy] === title);
      return `<div class="line"><b>${esc(title)}</b> <span class="muted">(${rows.length})</span>${rows.map(x => {
        const r = acc().reservations.find(r => r.donor === x.id);
        return `<div class="line">${esc(x[other])} ${x.reserved ? '🔒 Reservada para ' + esc(r?.to) :
          btn('editDonor', 'Editar', 'blue', `data-id="${x.id}"`)}${btn('delDonor', 'Eliminar', 'red', `data-id="${x.id}"`)}</div>`;
      }).join('')}</div>`;
    }).join('') || 'Sin resultados';
  },
  receivers() {
    return acc().receivers.filter(y => { const all = [...y.skills, ...pending(y).map(r => r.skill), ...wishes(y)]; return matches('receivers', label(y), ...all, ...all.map(aliases)); }).map(y => {
      const id = `data-id="${y.id}"`;
      return `<div class="panel"><b>${esc(label(y))}</b>${slots(y)}
      <div class="line">${btn('compatible', 'Donantes compatibles', 'green', id)}
      ${btn('editReceiver', 'Editar', 'blue', id)}${btn('delReceiver', 'Eliminar', 'red', id)}</div>
      ${btn('wish', '+ Añadir habilidad', 'wide', id)}</div>`;
    }).join('') || '<div class="panel">Sin resultados</div>';
  },
  find() {
    const found = acc().donors.filter(x => matches('find', x.skill, aliases(x.skill)));
    return [...new Set(found.map(x => x.skill))].sort((a, b) => a.localeCompare(b, 'es')).map(skill => {
      const rows = found.filter(x => x.skill === skill);
      return `<div class="line"><b>${esc(skill)}</b> <span class="muted">(${rows.filter(x => !taken(x)).length} libres)</span>${rows.map(x => {
        const r = reservationOf(x);
        return `<div class="donor"><span class="muted">Donante: ${esc(x.name)}${taken(x) ? '<br>🔒 Reservada para ' + esc(r?.to) : ''}</span>${taken(x) ? '' : btn('assign', 'Asignar receptor', 'orange', `data-id="${x.id}"`)}</div>`;
      }).join('')}</div>`;
    }).join('') || '<p>Ningún donante tiene esa habilidad.</p>';
  },
  history() {
    return [...acc().transfers].reverse().filter(x => matches('history', x.skill, x.from, x.to)).map(x =>
      `<div class="line"><b>${esc(x.skill)}</b> <span class="muted">${esc(day(x.date))}</span><br>${esc(x.from)} → ${esc(x.to)}</div>`).join('') || 'Sin registros';
  },
  skills() {
    return catalog().filter(s => matches('skills', s, aliases(s))).map(s => {
      const who = acc().donors.filter(x => norm(x.skill) === norm(s));
      return `<div class="line"><b>${esc(s)}</b> · ${who.filter(x => !taken(x)).length} libres
      ${who.length ? `<div class="muted">${who.map(x => esc(x.name) + (taken(x) ? ' 🔒' : '')).join(', ')}</div>` : ''}
      ${btn('renameSkill', 'Cambiar nombre', 'blue', `data-skill="${esc(s)}"`)}</div>`;
    }).join('') || 'Sin resultados';
  }
};

const reserved = () => acc().reservations.map(x =>
  `<div class="line"><b>${esc(x.skill)}</b> → ${esc(x.to)}<div class="muted">Donante: ${esc(x.from)}</div>${btn('complete', 'Confirmar transferencia', 'green', `data-id="${x.id}"`)}${btn('cancel', 'Deshacer reserva', 'red', `data-id="${x.id}"`)}</div>`).join('') || 'Sin reservas';

/* ---------- pantallas ---------- */
const pages = {
  home() {
    const used = ACCOUNTS.some(a => data.db[a].donors.length || data.db[a].receivers.length || data.db[a].transfers.length);
    const last = Number(read(KEY + '-copia'));
    const old = used && (!last || Date.now() - last > 14 * 864e5);
    return `<h2>ELIGE TU PLATAFORMA</h2>${old ? `<div class="notice">${last ? 'Tu última copia tiene más de 14 días.' : 'Aún no has guardado ninguna copia.'} ${btn('export', 'Guardar copia ahora', 'blue')}</div>` : ''}
    <div class="tiles">${tile('menu', 'blue', '◈', 'PLAY 5', 'PlayStation', 'PS5')}${tile('menu', '', '▣', 'PC', 'Ordenador', 'PC')}</div>
    <p>${btn('install', 'INSTALAR APLICACIÓN', 'yellow')}</p>${btn('go', 'COPIA DE SEGURIDAD', '', 'data-page="backup" data-account=""')}`;
  },
  menu() {
    const d = acc();
    return `<h2>CENTRO DE CONTROL</h2><p>${route.account}</p><div class="tiles">
    ${tile('donors', 'blue', '♟', 'DONANTES', d.donors.filter(x => !x.reserved).length + ' disponibles')}
    ${tile('receivers', 'green', '◎', 'RECEPTORES', d.receivers.length + ' jugadores')}
    ${tile('transfers', 'red', '⇄', 'TRANSFERENCIAS', d.transfers.length + ' realizadas')}
    ${tile('reservations', 'orange', '◷', 'RESERVAS', d.reservations.length + ' pendientes')}
    ${tile('skills', 'purple', '✦', 'HABILIDADES', 'Catálogo')}
    ${tile('backup', '', '▣', 'COPIA DE SEGURIDAD', 'Ambas cuentas')}</div>`;
  },
  donors: () => `<h2>DONANTES</h2><div class="panel"><label for="skill">Nuevo donante</label>${combo('skill', '1. Habilidad', lastSkill)}${combo('name', '2. Jugador donante', '', 'data-source="names"')}${btn('addDonor', 'Añadir')}</div>
    <div class="panel">${combo('q', 'Buscar por habilidad o jugador', query.donors || '', 'data-search="donors" data-source="all"')}<div>${btn('group', 'Por habilidad', groupBy === 'skill' ? 'blue' : 'off', 'data-by="skill"')} ${btn('group', 'Por jugador', groupBy === 'name' ? 'blue' : 'off', 'data-by="name"')}</div><div id="list">${lists.donors()}</div></div>`,
  receivers: () => `<h2>RECEPTORES</h2><div class="panel">${combo('name', 'Nombre y apellidos', '', 'data-source="names"')}<div id="same"></div><select id="type" aria-label="Tipo">${options(TYPES)}</select><input id="edition" placeholder="Año o edición" aria-label="Año o edición">${picker()}${btn('addReceiver', 'Añadir receptor')}</div>
    <div class="panel finder"><label for="q">🔍 BUSCAR JUGADOR YA CREADO</label>${combo('q', 'Nombre o habilidad', query.receivers || '', 'data-search="receivers" data-source="all"')}</div><div id="list">${lists.receivers()}</div>`,
  transfers: () => `<h2>TRANSFERENCIAS</h2><div class="panel"><label for="find">Buscar habilidad</label>${combo('find', 'Escribe o elige una habilidad', query.find || '', 'data-search="find"')}<div id="list-find">${lists.find()}</div></div>
    <div class="panel"><b>Reservadas, pendientes de confirmar</b>${reserved()}</div>
    <div class="panel">${search('history', 'Buscar en el historial')}<div id="list-history">${lists.history()}</div>${btn('csv', 'Exportar historial (CSV)', 'blue')}</div>`,
  reservations: () => `<h2>RESERVAS</h2><div class="panel">${reserved()}</div>`,
  skills: () => `<h2>HABILIDADES</h2><div class="panel"><input id="newSkill" placeholder="Nueva habilidad" aria-label="Nueva habilidad">${btn('newSkill', 'Añadir a la lista')}</div><div class="panel">${search('skills', 'Buscar habilidad')}<div id="list">${lists.skills()}</div></div>`,
  backup: () => `<h2>COPIA DE SEGURIDAD</h2><div class="panel"><p>Exporta las dos cuentas y todos sus registros.</p>${btn('export', 'Guardar copia JSON')}<label for="file">Restaurar copia</label><input type="file" id="file" accept=".json,application/json"></div>`
};

function render() {
  if (route.page !== 'home' && route.page !== 'backup' && !acc()) route.page = 'home';
  $('view').innerHTML = (pages[route.page] || pages.home)();
  $('navBack').disabled = route.i === 0;
  $('warn').innerHTML = damaged === null ? '' :
    `<div class="notice">No se pudieron leer los datos guardados. ${locked ? 'No se ha modificado el original.' : 'Se ha conservado una copia del original.'} ${btn('rescue', 'Descargar original', 'orange')}</div>`;
}

/* ---------- avisos y formularios ---------- */
let toastTimer;
function toast(message, canUndo) {
  $('toast').innerHTML = `<span>${esc(message)}</span>${canUndo ? btn('undo', 'Deshacer', 'blue') : ''}`;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 8000);
}

function openForm(title, html, onSave) {
  const dlg = $('dlg');
  dlg.innerHTML = `<form><h3>${esc(title)}</h3>${html}<menu>${btn('close', 'Cerrar', 'red', 'type="button"')}${onSave ? '<button class="green">Guardar</button>' : ''}</menu></form>`;
  dlg.querySelector('form').onsubmit = e => { e.preventDefault(); if (onSave && onSave() !== false) dlg.close(); };
  dlg.showModal();
}

// Avisa de qué receptores esperaban esta habilidad.
function announce(donor) {
  const list = acc().receivers.filter(y => wishes(y).some(s => norm(s) === norm(donor.skill)));
  if (!list.length) return;
  openForm('¡Ya disponible!', list.map(y =>
    `<div class="line"><b>${esc(donor.skill)}</b> ya está disponible para <b>${esc(label(y))}</b><div class="muted">Donante: ${esc(donor.name)}</div>${btn('quick', 'Reservar', 'orange', `type="button" data-donor="${donor.id}" data-receiver="${y.id}"`)}</div>`).join(''));
}

const twice = text => confirm(text) && confirm('Confirmación definitiva. ¿Continuar?');

/* ---------- operaciones ---------- */
// Pasa la habilidad al receptor y la quita de la lista del donante.
function transfer(r, y) {
  y.skills.push(r.skill);
  unwish(y, r.skill);
  acc().transfers.push({ ...r, date: new Date().toISOString() });
  acc().donors = acc().donors.filter(x => x.id !== r.donor);
}
function receiveFrom(donorId, receiverId) {
  const x = find('donors', donorId), y = find('receivers', receiverId);
  if (!x || !y || taken(x) || !canTake(y, x.skill)) return alert('No se puede recibir esa habilidad');
  if (!confirm(`¿${y.name} recibe «${x.skill}» de ${x.name}?`)) return;
  commit('Habilidad recibida', () => transfer({ id: ++data.seq, donor: x.id, receiver: y.id, skill: x.skill, from: x.name, to: label(y) }, y));
}
const donorLines = (y, skill) => donorsOf(skill).filter((x, i, all) => all.findIndex(z => norm(z.name) === norm(x.name)) === i).map(x => {
  const copies = donorsOf(skill).filter(z => norm(z.name) === norm(x.name)).length;
  const ids = `type="button" data-donor="${x.id}" data-receiver="${y.id}"`;
  return `<div class="line"><b>${esc(x.skill)}</b><div class="muted">Donante: ${esc(x.name)}${copies > 1 ? ` · ${copies} disponibles` : ''}</div>${btn('quickReceive', 'RECIBIR', 'blue', ids)}${btn('quick', 'Reservar', 'orange', ids)}</div>`;
}).join('');

// Lista de donantes de una habilidad, con la opción de no elegir ninguno al final.
const donorChoice = (y, skill) => donorLines(y, skill) +
  btn('noDonor', 'RECIBIR SIN DONANTE', 'green wide', `type="button" data-id="${y.id}" data-skill="${esc(skill)}"`);
function receiveAlone(y, skill) {
  if (!confirm(`¿Marcar «${skill}» como recibida por ${y.name} sin donante?`)) return;
  commit('Habilidad recibida', () => { y.skills.push(skill); unwish(y, skill); });
}

// Devuelve un mensaje de error, o '' si se reservó.
function reserve(donorId, receiverId) {
  const x = find('donors', donorId), y = find('receivers', receiverId);
  if (!x || !y) return 'Selecciona ambos jugadores';
  if (taken(x)) return 'Esa habilidad ya está reservada';
  if (has(y, x.skill)) return 'Habilidad duplicada';
  if (!canTake(y, x.skill)) return `Este jugador ya tiene ${MAX} habilidades`;
  commit(`Reservada para ${y.name}`, () => {
    x.reserved = true;
    unwish(y, x.skill);
    acc().reservations.push({ id: ++data.seq, donor: x.id, receiver: y.id, skill: x.skill, from: x.name, to: label(y) });
  });
  return '';
}

function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const today = () => new Date().toLocaleDateString('sv-SE');

let installEvent;
const actions = {
  back: () => history.back(),
  forward: () => history.forward(),
  go: el => go(el.dataset.page, el.dataset.account),
  undo,
  close: () => $('dlg').close(),

  addDonor() {
    if (!val('name') || !val('skill')) return alert('Introduce habilidad y jugador');
    const skill = known(val('skill'));
    if (!skill) return alert('Esa habilidad no está en la lista. Puedes añadirla en HABILIDADES.');
    const name = fixName(val('name'));
    if (acc().donors.some(x => norm(x.name) === norm(name) && norm(x.skill) === norm(skill))) {
      if (!confirm(`${name} ya figura con «${skill}». ¿Añadirla otra vez?`)) return;
    }
    lastSkill = skill;
    const donor = { name, skill, reserved: false };
    commit('Donante añadido', () => acc().donors.push({ id: ++data.seq, ...donor }));
    $('name').focus();
    announce(acc().donors[acc().donors.length - 1]);
  },
  group(el) { groupBy = el.dataset.by; render(); },
  unpick(el) { picks.splice(+el.dataset.index, 1); $('chips').innerHTML = chips(); },
  newSkill() {
    const skill = val('newSkill');
    if (!skill) return alert('Escribe el nombre');
    if (known(skill)) return alert('Ya está en la lista');
    commit('Habilidad añadida', () => { data.custom = [...(data.custom || []), skill]; });
  },
  renameSkill(el) {
    const old = el.dataset.skill;
    openForm('Cambiar nombre', `<input id="eSkill" value="${esc(old)}" aria-label="Nombre de la habilidad">`, () => {
      const next = val('eSkill');
      if (!next) return false;
      if (norm(next) !== norm(old) && exact(next)) { alert('Ya existe una habilidad con ese nombre'); return false; }
      const swap = s => norm(s) === norm(old) ? next : s;
      commit('Nombre actualizado', () => {
        const base = SKILLS.find(s => norm(data.renamed?.[s] ?? s) === norm(old));
        if (base) data.renamed = { ...data.renamed, [base]: next };
        if (data.custom) data.custom = data.custom.map(swap);
        ACCOUNTS.forEach(a => {
          const d = data.db[a];
          d.donors.forEach(x => { x.skill = swap(x.skill); });
          d.receivers.forEach(y => { y.skills = y.skills.map(swap); if (y.wanted) y.wanted = y.wanted.map(swap); });
          [...d.reservations, ...d.transfers].forEach(r => { r.skill = swap(r.skill); });
        });
      });
    });
  },
  editDonor(el) {
    const x = find('donors', +el.dataset.id);
    if (x.reserved) return alert('Está reservada: cancela la reserva para editarla');
    openForm('Editar donante', `<label for="eName">Nombre</label><input id="eName" value="${esc(x.name)}"><label for="eSkill">Habilidad</label>${combo('eSkill', 'Habilidad', x.skill)}`, () => {
      const name = val('eName'), skill = val('eSkill');
      if (!name || !skill) { alert('Introduce nombre y habilidad'); return false; }
      if (!known(skill)) { alert('Esa habilidad no está en la lista'); return false; }
      const changed = norm(x.skill) !== norm(known(skill));
      commit('Donante actualizado', () => {
        Object.assign(x, { name, skill: known(skill) });
        const r = acc().reservations.find(r => r.donor === x.id);
        if (r) Object.assign(r, { from: name });
      });
      // se abre después de cerrar este formulario
      if (changed && !x.reserved) setTimeout(() => announce(x), 0);
    });
  },
  delDonor(el) {
    const x = find('donors', +el.dataset.id);
    if (!confirm(`¿Eliminar al donante ${x.name} (${x.skill})?${x.reserved ? ' Su reserva se cancelará.' : ''}`)) return;
    commit('Donante eliminado', () => {
      const r = acc().reservations.find(r => r.donor === x.id);
      if (r) {
        const y = find('receivers', r.receiver);
        if (y) y.wanted = [...(y.wanted || []), r.skill];
      }
      acc().reservations = acc().reservations.filter(z => z !== r);
      acc().donors = acc().donors.filter(z => z !== x);
    });
  },
  see(el) {
    query.receivers = find('receivers', +el.dataset.id).name;
    $('q').value = query.receivers;
    $('list').innerHTML = lists.receivers();
    $('q').scrollIntoView();
  },
  wish(el) {
    const y = find('receivers', +el.dataset.id);
    if (total(y) >= MAX) return full();
    openForm('Añadir habilidad', combo('eSkill', 'Escribe o elige una habilidad'), () => {
      const skill = known(val('eSkill'));
      if (!skill) { alert('Elige una habilidad de la lista'); return false; }
      if (has(y, skill) || wants(y, skill)) { alert('Ese jugador ya tiene esa habilidad en su lista'); return false; }
      commit('Habilidad añadida', () => { y.wanted = [...wishes(y), skill]; });
    });
  },
  dropSkill(el) {
    const y = find('receivers', +el.dataset.id), { kind, skill } = el.dataset;
    if (!twice(`¿Eliminar «${skill}» de ${y.name}?`)) return;
    commit('Habilidad eliminada', () => {
      if (kind === 'got') y.skills = y.skills.filter(s => s !== skill);
      else if (kind === 'wanted') unwish(y, skill);
      else {
        const r = pending(y).find(r => r.skill === skill);
        const x = find('donors', r.donor);
        if (x) x.reserved = false;
        acc().reservations = acc().reservations.filter(z => z !== r);
      }
    });
  },
  seek(el) {
    const y = find('receivers', +el.dataset.id), skill = el.dataset.skill;
    openForm('Donantes de ' + skill, donorLines(y, skill) || '<p>Ningún donante disponible tiene esta habilidad.</p>');
  },
  receive(el) {
    const y = find('receivers', +el.dataset.id), skill = el.dataset.skill;
    const r = pending(y).find(r => r.skill === skill);
    if (r) {
      if (confirm(`¿${y.name} recibe «${skill}» de ${r.from}?`)) commit('Habilidad recibida', () => {
        transfer(r, y);
        acc().reservations = acc().reservations.filter(z => z !== r);
      });
      return;
    }
    if (donorsOf(skill).length) return openForm('¿De qué donante?', donorChoice(y, skill));
    receiveAlone(y, skill);
  },
  noDonor(el) {
    $('dlg').close();
    receiveAlone(find('receivers', +el.dataset.id), el.dataset.skill);
  },
  quickReceive(el) {
    $('dlg').close();
    receiveFrom(+el.dataset.donor, +el.dataset.receiver);
  },

  addReceiver() {
    if (!val('name')) return alert('Introduce nombre');
    if (!takePending()) return;
    const name = fixName(val('name'));
    if (duplicate(name, val('type'), val('edition'))) return alert('Ese jugador ya existe con el mismo tipo y edición');
    const y = { name, type: val('type'), edition: val('edition'), skills: [], wanted: picks };
    picks = [];
    commit('Receptor añadido', () => acc().receivers.push({ id: ++data.seq, ...y }));
  },
  editReceiver(el) {
    const y = find('receivers', +el.dataset.id);
    const types = TYPES.includes(y.type) ? TYPES : [...TYPES, y.type];
    // El selector del formulario de alta se quita para no repetir identificadores.
    document.querySelector('#view #pick')?.closest('.panel').remove();
    picks = wishes(y);
    pickLimit = MAX - y.skills.length - pending(y).length;
    openForm('Editar receptor', `<label for="eName">Nombre</label><input id="eName" value="${esc(y.name)}"><label for="eType">Tipo</label><select id="eType">${options(types, y.type)}</select><label for="eEdition">Año o edición</label><input id="eEdition" value="${esc(y.edition)}">${picker()}`, () => {
      const name = val('eName');
      if (!name) { alert('Introduce nombre'); return false; }
      if (!takePending()) return false;
      if (duplicate(name, val('eType'), val('eEdition'), y)) { alert('Ese jugador ya existe con el mismo tipo y edición'); return false; }
      if (picks.some(s => has(y, s))) { alert('Una de esas habilidades ya está recibida o reservada'); return false; }
      commit('Receptor actualizado', () => {
        Object.assign(y, { name, type: val('eType'), edition: val('eEdition'), wanted: picks });
        pending(y).forEach(r => { r.to = label(y); });
      });
    });
    $('dlg').addEventListener('close', () => { resetDraft(); render(); }, { once: true });
  },
  delReceiver(el) {
    const y = find('receivers', +el.dataset.id);
    if (!confirm(`¿Eliminar a ${label(y)}?${pending(y).length ? ' Sus reservas se cancelarán y los donantes quedarán libres.' : ''}`)) return;
    commit('Receptor eliminado', () => {
      pending(y).forEach(r => { const x = find('donors', r.donor); if (x) x.reserved = false; });
      acc().reservations = acc().reservations.filter(r => r.receiver !== y.id);
      acc().receivers = acc().receivers.filter(z => z !== y);
    });
  },
  compatible(el) {
    const y = find('receivers', +el.dataset.id);
    const wanted = wishes(y);
    openForm('Donantes para ' + y.name, wanted.map(s => donorLines(y, s)).join('') ||
      `<p>${wanted.length ? 'No hay donantes compatibles disponibles.' : 'No hay habilidades pendientes definidas.'}</p>`);
  },
  quick(el) {
    $('dlg').close();
    const error = reserve(+el.dataset.donor, +el.dataset.receiver);
    if (error) alert(error);
  },
  assign(el) {
    const x = find('donors', +el.dataset.id);
    const list = acc().receivers.filter(y => canTake(y, x.skill));
    openForm('Asignar ' + x.skill, list.map(y =>
      `<div class="line"><b>${esc(label(y))}</b><div class="muted">${wants(y, x.skill) ? 'La tiene en su lista' : MAX - total(y) + ' huecos libres'}</div>${btn('quick', 'Reservar', 'orange', `type="button" data-donor="${x.id}" data-receiver="${y.id}"`)}</div>`
    ).join('') || '<p>Ningún receptor puede recibir esta habilidad.</p>');
  },
  complete(el) {
    const r = find('reservations', +el.dataset.id), y = find('receivers', r.receiver);
    if (!y || y.skills.length >= MAX) return alert('Sin plazas');
    if (!confirm(`¿Transferir «${r.skill}» a ${r.to}? El donante se consumirá.`)) return;
    commit('Transferencia realizada', () => {
      transfer(r, y);
      acc().reservations = acc().reservations.filter(x => x !== r);
    });
  },
  cancel(el) {
    const r = find('reservations', +el.dataset.id);
    if (!twice('¿Deshacer la reserva y liberar al donante?')) return;
    commit('Reserva deshecha', () => {
      const x = find('donors', r.donor);
      if (x) x.reserved = false;
      const y = find('receivers', r.receiver);
      if (y) y.wanted = [...(y.wanted || []), r.skill];
      acc().reservations = acc().reservations.filter(z => z !== r);
    });
  },

  export() {
    download(`skill-manager-${today()}.json`, JSON.stringify(data, null, 2), 'application/json');
    write(KEY + '-copia', String(Date.now()));
    render();
  },
  csv() {
    // El apóstrofo evita que una hoja de cálculo ejecute texto como fórmula.
    const cell = s => `"${String(s).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [['Fecha', 'Habilidad', 'Donante', 'Receptor'], ...acc().transfers.map(x => [day(x.date), x.skill, x.from, x.to])];
    download(`historial-${route.account}-${today()}.csv`, '\ufeff' + rows.map(r => r.map(cell).join(';')).join('\r\n'), 'text/csv');
  },
  rescue: () => download(`datos-originales-${today()}.txt`, damaged, 'text/plain'),
  install() {
    if (installEvent) { installEvent.prompt(); installEvent = null; }
    else alert('Abre la aplicación publicada en Chrome o Safari y usa Añadir a pantalla de inicio.');
  }
};

/* ---------- desplegable con autocompletado ---------- */
function showOptions(input, all) {
  const box = input.nextElementSibling;
  const source = input.dataset.source || 'skills';
  const typed = norm(input.value);
  const text = all && source === 'skills' ? '' : typed;
  const words = text.split(' ');
  const items = [
    ...(source !== 'skills' ? playerNames().map(n => [n, '']) : []),
    ...(source !== 'names' ? catalog().map(s => [s, aliases(s)]) : [])
  ];
  // Los campos de jugador solo listan cuando ya se ha escrito algo.
  const list = source !== 'skills' && !typed ? [] : items
    .filter(([v, a]) => words.every(w => norm(v + ' ' + a).includes(w)))
    .sort((a, b) => norm(b[0]).startsWith(text) - norm(a[0]).startsWith(text));
  box.innerHTML = list.map(([v, a]) => `<div role="option" data-option="${esc(v)}">${esc(v)}${a ? ` <span class="muted">(${esc(a)})</span>` : ''}</div>`).join('');
  box.hidden = !list.length;
  input.setAttribute('aria-expanded', String(!box.hidden));
}
function hideOptions(input) {
  input.nextElementSibling.hidden = true;
  input.setAttribute('aria-expanded', 'false');
}
function choose(input, value) {
  input.value = value;
  hideOptions(input);
  if (input.dataset.pick !== undefined) { addPick(value); input.value = ''; }
  if (input.dataset.search || input.id === 'name') input.dispatchEvent(new Event('input', { bubbles: true }));
  hideOptions(input);
}
const isCombo = el => el.matches?.('[data-combo]');
document.addEventListener('focusin', e => { if (isCombo(e.target)) showOptions(e.target, true); });
document.addEventListener('focusout', e => { if (isCombo(e.target)) hideOptions(e.target); });
document.addEventListener('input', e => { if (isCombo(e.target) && e.isTrusted) showOptions(e.target); });
// Evita que el campo pierda el foco al tocar la lista.
document.addEventListener('mousedown', e => { if (e.target.closest('.options')) e.preventDefault(); });
document.addEventListener('click', e => {
  if (isCombo(e.target)) return showOptions(e.target, true);
  const option = e.target.closest('[data-option]');
  if (option) choose(option.closest('.combo').querySelector('input'), option.dataset.option);
});
document.addEventListener('keydown', e => {
  const input = e.target;
  if (!isCombo(input)) return;
  const box = input.nextElementSibling;
  const items = [...box.children];
  let i = items.findIndex(o => o.classList.contains('on'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (box.hidden) return showOptions(input, true);
    items[i]?.classList.remove('on');
    i = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    if (i < 0) i = items.length - 1;
    items[i].classList.add('on');
    items[i].scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter' && !box.hidden) {
    const pick = items[i] || (input.value.trim() && !input.dataset.search && !input.dataset.source ? items[0] : null);
    if (pick) { e.preventDefault(); choose(input, pick.dataset.option); }
  } else if (e.key === 'Escape' && !box.hidden) {
    e.preventDefault();
    hideOptions(input);
  }
});

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) actions[el.dataset.act](el);
});
document.addEventListener('input', e => {
  const key = e.target.dataset.search;
  if (!key) return;
  query[key] = e.target.value;
  ($('list-' + key) || $('list')).innerHTML = lists[key]();
});
document.addEventListener('input', e => {
  if (route.page === 'receivers' && e.target.id === 'name') $('same').innerHTML = similar(e.target.value);
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  const input = e.target;
  try {
    const next = migrate(validate(JSON.parse(await input.files[0].text())));
    if (twice('¿Sustituir todos los datos por esta copia?')) {
      locked = false;
      commit('Copia restaurada', () => { data = next; });
    }
  } catch (err) {
    alert('Copia no válida');
  }
  input.value = '';
});
// Cambios hechos en otra pestaña
addEventListener('storage', e => {
  if (e.key !== KEY) return;
  undoStack = [];
  if ($('dlg').open) $('dlg').close();
  load();
  render();
});
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

load();
if (history.state) route = history.state;
else history.replaceState(route, '');
render();
