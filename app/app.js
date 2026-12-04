'use strict';
// ---------- Utilidades ----------
const $ = s => document.querySelector(s);
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const copy = o => JSON.parse(JSON.stringify(o));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Las fechas se guardan como AAAA-MM-DD en hora local.
const keyOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const today = () => keyOf(new Date());
const addDays = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); };
const dow = k => (dateOf(k).getDay() + 6) % 7; // 0 = lunes
const mondayOf = k => addDays(k, -dow(k));
const shortDate = k => { const d = dateOf(k); return `${DAYS[dow(k)].slice(0, 3).toLowerCase()} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`; };
const longDate = k => { const d = dateOf(k); return `${DAYS[dow(k)]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`; };
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Entiende la misma notación de las notas: "3x15", "5x8a10", "1x6a8, 1x8, 1x8a12".
function parseTarget(text) {
  const sets = [];
  for (const part of String(text).split(/[,;\n]/).map(s => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d{1,2})\s*[x×]\s*(\d{1,3})(?:\s*(?:a|-|–)\s*(\d{1,3}))?$/i);
    if (!m) return null;
    const n = +m[1], min = +m[2], max = m[3] ? +m[3] : min;
    if (n < 1 || min < 1 || max < min) return null;
    for (let i = 0; i < n; i++) sets.push({ min, max });
  }
  return sets.length && sets.length <= 20 ? sets : null;
}
const range = t => t.min === t.max ? `${t.min}` : `${t.min}–${t.max}`;
const rirText = r => r === 5 ? '5+' : `${r}`;

// ---------- Datos ----------
function seed() {
  return {
    v: 1, onboarded: false, weekNum: 1, weekAnchor: mondayOf(today()),
    rest: 90, sound: true, vibrate: true, timer: null, sessions: {}, lastShare: 0, shareSnooze: 0, docs: [], body: [], moves: {}, gyms: {}, photos: {},
    plan: DAYS.map(() => ({ name: '', ex: [] })),
  };
}

// Las mismas que mide el nutriólogo cada mes.
const METRICS = [
  { key: 'peso', label: 'Peso', unit: 'kg', min: 20, max: 400 },
  { key: 'grasa', label: 'Grasa', unit: '%', min: 1, max: 80 },
  { key: 'musculo', label: 'Masa muscular', unit: 'kg', min: 5, max: 200 },
  { key: 'brazo', label: 'Brazo contraído', unit: 'cm', min: 10, max: 100 },
  { key: 'muslo', label: 'Muslo medio', unit: 'cm', min: 10, max: 150 },
];

// Revisa y limpia los datos guardados o importados. Lanza un error si no son de esta app.
function normalize(d) {
  if (!d || d.v !== 1 || !Array.isArray(d.plan) || d.plan.length !== 7 ||
      !d.sessions || typeof d.sessions !== 'object') throw new Error('formato');
  const str = (v, max = 120) => typeof v === 'string' ? v.slice(0, max) : '';
  const int = (v, lo, hi, def) => Number.isInteger(v) ? clamp(v, lo, hi) : def;
  const isDate = k => typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k) && keyOf(dateOf(k)) === k;
  const cleanEx = e => {
    if (!e || !str(e.name) || !parseTarget(str(e.target))) throw new Error('ejercicio');
    return { id: str(e.id, 40) || newId(), name: str(e.name), weight: str(e.weight), target: str(e.target), ref: str(e.ref), machine: str(e.machine, 80), setup: str(e.setup, 160) };
  };
  const sessions = {};
  for (const [k, s] of Object.entries(d.sessions)) {
    if (!isDate(k) || !s || !Array.isArray(s.ex)) throw new Error('sesión');
    sessions[k] = {
      name: str(s.name),
      ex: s.ex.map(e => {
        const base = cleanEx(e), n = parseTarget(base.target).length;
        const sets = (Array.isArray(e.sets) ? e.sets : []).slice(0, 30).map(x => x ? {
          reps: int(x.reps, 0, 999, 0), rir: x.rir === null ? null : int(x.rir, 0, 5, null), weight: str(x.weight),
        } : null);
        while (sets.length < n) sets.push(null);
        return { ...base, sets };
      }),
    };
  }
  const t = d.timer;
  return {
    v: 1, onboarded: !!d.onboarded,
    weekNum: int(d.weekNum, 1, 999, 1),
    weekAnchor: isDate(d.weekAnchor) ? mondayOf(d.weekAnchor) : mondayOf(today()),
    rest: int(d.rest, 15, 600, 90), sound: d.sound !== false, vibrate: d.vibrate !== false,
    lastShare: Number.isFinite(d.lastShare) ? d.lastShare : 0, shareSnooze: Number.isFinite(d.shareSnooze) ? d.shareSnooze : 0,
    timer: t && Number.isFinite(t.end) && Number.isFinite(t.total)
      ? { end: t.end, total: t.total, next: str(t.next, 200), key: str(t.key, 100), beeped: !!t.beeped } : null,
    docs: (Array.isArray(d.docs) ? d.docs : []).slice(0, 50).filter(x => x && /^d\d{1,16}$/.test(x.id)).map(x => ({
      id: x.id, name: str(x.name) || 'Documento', kind: ['dieta', 'rutina', 'otro'].includes(x.kind) ? x.kind : 'otro',
      added: Number.isFinite(x.added) ? x.added : 0, pages: int(x.pages, 0, 500, 0), textRead: !!x.textRead, sel: int(x.sel, 0, 50, 0),
      text: (Array.isArray(x.text) ? x.text : []).slice(0, 300).map(t => str(t, 50000)),
    })),
    plan: d.plan.map(p => ({ name: str(p && p.name), ex: (p && Array.isArray(p.ex) ? p.ex : []).map(cleanEx) })),
    sessions,
    // Cambios de día: fecha → índice de la rutina semanal que toca ese día (-1 = libre).
    moves: Object.fromEntries(Object.entries(d.moves && typeof d.moves === 'object' ? d.moves : {})
      .filter(([k, v]) => isDate(k) && Number.isInteger(v) && v >= -1 && v <= 6)),
    // Foto de la máquina de cada ejercicio: id del ejercicio → archivo en el celular.
    photos: Object.fromEntries(Object.entries(d.photos && typeof d.photos === 'object' ? d.photos : {})
      .filter(([k, v]) => /^[A-Za-z0-9_-]{1,40}$/.test(k) && typeof v === 'string' && /^f\d{1,16}\.jpg$/.test(v))),
    // Gimnasio donde entrenó cada día: fecha → nombre.
    gyms: Object.fromEntries(Object.entries(d.gyms && typeof d.gyms === 'object' ? d.gyms : {})
      .filter(([k, v]) => isDate(k) && str(v, 60).trim()).map(([k, v]) => [k, str(v, 60).trim()])),
    body: (Array.isArray(d.body) ? d.body : []).slice(0, 1000).filter(b => b && isDate(b.date)).map(b => {
      const out = { id: str(b.id, 40) || newId(), date: b.date, note: str(b.note, 200) };
      for (const m of METRICS) out[m.key] = Number.isFinite(b[m.key]) && b[m.key] >= m.min && b[m.key] <= m.max ? b[m.key] : null;
      return out;
    }),
  };
}

const native = window.Native || null;
let blockedSave = false; // Evita sobrescribir datos que no se pudieron leer.
let state = load();
pruneMoves();
prunePhotos();
const ui = { sumSeg: 'train', metric: 'peso', point: null, planSeg: 'rutina', doc: null, docMode: null, tab: 'hoy', date: null, openEx: undefined, openSet: null, editDay: null, sel: null, month: null, sum: null, from: 'cal', scroll: {} };

function load() {
  const raw = native ? native.load() : localStorage.getItem('entreno');
  if (!raw) return seed();
  try { return normalize(JSON.parse(raw)); } catch (e) { blockedSave = true; return seed(); }
}
function save() {
  if (blockedSave) return toast('No se guardó: hay datos anteriores que no se pudieron leer');
  const json = JSON.stringify(state);
  let ok = true;
  if (native) ok = native.save(json);
  else try { localStorage.setItem('entreno', json); } catch (e) { ok = false; }
  if (!ok) toast('No se pudo guardar. Revisa el espacio del celular.');
  // La copia automática solo se hace cuando ya hay entrenamientos, para no reemplazar un respaldo con datos vacíos.
  else if (native && Object.keys(state.sessions).length) native.backupSoon();
}

// ---------- Respaldo ----------
const DAY_MS = 864e5;
let backup = { on: false };
function readBackup() { if (native) try { backup = JSON.parse(native.backupInfo()); } catch (e) { backup = { on: false }; } }
readBackup();
const timeAgo = ms => {
  const d = new Date(ms), k = keyOf(d), hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  return k === today() ? `hoy a las ${hm}` : k === addDays(today(), -1) ? `ayer a las ${hm}` : `${shortDate(k)} a las ${hm}`;
};
// Avisa si hay entrenamientos de hace una semana o más que todavía no se han compartido fuera del celular.
function shareDue() {
  const pending = Object.keys(state.sessions).filter(k => dateOf(k).getTime() > state.lastShare).sort();
  return pending.length > 0 && dateOf(today()) - dateOf(pending[0]) >= 7 * DAY_MS && Date.now() > state.shareSnooze;
}

function weekOf(k) {
  const diff = Math.round((dateOf(mondayOf(k)) - dateOf(state.weekAnchor)) / 6048e5);
  return state.weekNum + diff;
}
const weekLabel = k => weekOf(k) > 0 ? `Semana ${weekOf(k)}` : '';

const blank = p => ({ ...p, sets: parseTarget(p.target).map(() => null) });
const doneCount = e => e.sets.filter(Boolean).length;
// Rutina de una fecha: la de su día de la semana, salvo que se haya cambiado de día.
const NO_PLAN = { name: '', ex: [] };
const routineIdx = k => k in state.moves ? state.moves[k] : dow(k);
const planOf = k => routineIdx(k) < 0 ? NO_PLAN : state.plan[routineIdx(k)];
const isMoved = k => k in state.moves;

// ---------- Cambiar de día ----------
const hasWorkout = k => !!state.sessions[k] || planOf(k).ex.length > 0;
const canMoveFrom = k => !state.sessions[k] && planOf(k).ex.length > 0 && addDays(k, 1) >= today() && k >= addDays(today(), -7);
// Recorre esta rutina y las siguientes un día, hasta el primer día libre (máximo una semana).
function shiftPlan(k) {
  const chain = [];
  let d = k;
  while (hasWorkout(d)) {
    if (state.sessions[d] || chain.length >= 7) return null;
    chain.push(d); d = addDays(d, 1);
  }
  return chain.length ? chain.map(x => ({ from: x, to: addDays(x, 1), idx: routineIdx(x) })) : null;
}
function setMove(k, idx) {
  if (idx === dow(k) || (idx < 0 && !state.plan[dow(k)].ex.length)) delete state.moves[k];
  else state.moves[k] = idx;
}
// Quita cambios viejos que ya no se ven en ningún lado.
// Quita las fotos de ejercicios que ya no están en la rutina y borra los archivos que nadie usa.
function prunePhotos() {
  if (blockedSave) return;
  const ids = new Set(state.plan.flatMap(d => d.ex.map(e => e.id)));
  for (const id of Object.keys(state.photos)) if (!ids.has(id)) delete state.photos[id];
  if (native && native.keepPhotos) native.keepPhotos(JSON.stringify(Object.values(state.photos)));
}
function pruneMoves() {
  const old = addDays(today(), -60);
  for (const k of Object.keys(state.moves)) if (k < old) delete state.moves[k];
}
const routineLabel = idx => idx < 0 ? 'Descanso' : state.plan[idx].name || `Rutina del ${DAYS[idx].toLowerCase()}`;

function moveSheet(k) {
  const name = nameOf(k), shift = shiftPlan(k);
  const targets = [];
  for (let i = 0; i <= 14; i++) {
    const t = addDays(today(), i);
    if (t !== k && !state.sessions[t]) targets.push(t);
  }
  openSheet(`<form data-form="move" data-k="${k}" novalidate><h2>Cambiar «${esc(name)}» de día</h2>
    <p class="small muted">Solo cambia esta semana. Tu rutina semanal no se modifica.</p>
    <section class="rblock"><h3>Recorrer un día</h3>
    ${shift ? `<ul class="list small">${shift.map(x => `<li>${esc(routineLabel(x.idx))}: ${shortDate(x.from)} → <b>${shortDate(x.to)}</b></li>`).join('')}</ul>
      <p class="small muted">${shortDate(k)} queda libre.</p>
      <button type="button" class="btn main full" data-a="doShift" data-k="${k}">Recorrer</button>`
    : '<p class="small muted">No se puede: no hay un día libre en la próxima semana o un día siguiente ya tiene series registradas.</p>'}</section>
    <section class="rblock"><h3>Mover a otro día</h3>
    <select name="to" aria-label="Nuevo día">${targets.map(t => `<option value="${t}">${shortDate(t)}${t === today() ? ' (hoy)' : ''} · ${
      planOf(t).ex.length ? `${esc(nameOf(t))} (se intercambian)` : 'libre'}</option>`).join('')}</select>
    <button class="btn full">Mover</button></section>
    <div class="actions"><button type="button" class="btn" data-a="close">Cancelar</button></div></form>`);
}

// Ejercicios de una fecha. Lo registrado no cambia si después se edita la rutina.
function entries(k) {
  const s = state.sessions[k], plan = planOf(k);
  if (!s) return plan.ex.map(blank);
  if (k !== today()) return copy(s.ex);
  const started = copy(s.ex).filter(e => doneCount(e));
  return [
    ...plan.ex.map(p => started.find(e => e.id === p.id) || blank(p)),
    ...started.filter(e => !plan.ex.some(p => p.id === e.id)),
  ];
}
const nameOf = k => (state.sessions[k] && state.sessions[k].name) || planOf(k).name || (entries(k).length ? 'Entrenamiento' : '');
function progress(k) {
  const list = entries(k);
  return { done: list.reduce((n, e) => n + doneCount(e), 0), total: list.reduce((n, e) => n + e.sets.length, 0) };
}
function lastResult(e, k) {
  const prev = Object.keys(state.sessions).filter(d => d < k).sort().reverse();
  for (const d of prev) {
    const old = state.sessions[d].ex.find(x => x.id === e.id);
    const sets = old ? old.sets.filter(Boolean) : [];
    if (!sets.length) continue;
    const weights = [...new Set(sets.map(s => s.weight).filter(Boolean))].join(' / ');
    const reps = sets.map(s => s.rir === null ? `${s.reps}` : `${s.reps} (RIR ${rirText(s.rir)})`).join(', ');
    return `Última vez, ${shortDate(d)}: ${reps}${weights ? `. ${weights}` : ''}`;
  }
  return e.ref ? `En tus notas: ${e.ref}` : '';
}

// ---------- Comparativa ----------
// Lee el peso escrito: "25 lbs xL (12.5 kg)" → { lb: 25, kg: 12.5 }. Sin unidad clara → null.
function weightOf(w) {
  const t = String(w || '').toLowerCase().replace(/(\d),(\d)/g, '$1.$2');
  const kg = t.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilo)/), lb = t.match(/(\d+(?:\.\d+)?)\s*(?:lb|libra)/);
  if (!kg && !lb) return null;
  return { kg: kg ? +kg[1] : null, lb: lb ? +lb[1] : null };
}
const toKg = x => x.kg !== null ? x.kg : x.lb * 0.45359;
const kgOf = w => { const x = weightOf(w); return x ? Math.round(toKg(x) * 10) / 10 : null; };
// Diferencia de peso en la unidad que usó las dos veces (libras o kg).
function weightDiff(a, b) {
  const x = weightOf(a), y = weightOf(b);
  if (!x || !y) return null;
  if (x.lb !== null && y.lb !== null) return { n: Math.round((x.lb - y.lb) * 10) / 10, unit: 'lbs' };
  return { n: Math.round((toKg(x) - toKg(y)) * 10) / 10, unit: 'kg' };
}
const fmtW = d => `${d.n > 0 ? '+' : ''}${d.n} ${d.unit}`;
const fmtN = n => `${n > 0 ? '+' : ''}${n}`;
function prevSession(e, k) {
  for (const d of Object.keys(state.sessions).filter(x => x < k).sort().reverse()) {
    const old = state.sessions[d].ex.find(x => x.id === e.id);
    if (old && old.sets.some(Boolean)) return { date: d, ex: old };
  }
  return null;
}
// Compara un ejercicio con la vez anterior que se hizo (normalmente la semana pasada).
function compareEx(e, k) {
  const prev = prevSession(e, k);
  if (!prev || !e.sets.some(Boolean)) return null;
  // Se compara la serie más pesada de cada vez.
  const top = sets => sets.filter(Boolean).filter(x => weightOf(x.weight)).sort((x, y) => kgOf(y.weight) - kgOf(x.weight))[0];
  const a = top(e.sets), b = top(prev.ex.sets);
  const w = a && b ? weightDiff(a.weight, b.weight) : null;
  const dW = w ? w.n : 0;
  const dS = e.sets.filter(Boolean).length - prev.ex.sets.filter(Boolean).length;
  // Repeticiones y RIR se comparan solo en las series hechas las dos veces.
  const pairs = e.sets.map((s, i) => [s, prev.ex.sets[i]]).filter(([x, y]) => x && y);
  const dR = pairs.reduce((n, [x, y]) => n + x.reps - y.reps, 0);
  const rir = pairs.filter(([x, y]) => x.rir !== null && y.rir !== null);
  const dRir = rir.reduce((n, [x, y]) => n + x.rir - y.rir, 0);
  const kind = dW > 0 ? 'peso' : dW < 0 ? 'menosPeso' : dR > 0 ? 'reps' : dR < 0 ? 'menosReps'
    : dRir > 0 ? 'facil' : dRir < 0 ? 'dificil' : 'igual';
  return { date: prev.date, prev: prev.ex, w, dW, dR, dS, kind };
}
const VERDICT = {
  peso: ['up', 'Subió peso'], reps: ['up', 'Más repeticiones'], facil: ['up', 'Igual, pero con más reserva'],
  igual: ['same', 'Igual que la vez anterior'], dificil: ['down', 'Igual, pero costó más'],
  menosReps: ['down', 'Menos repeticiones'], menosPeso: ['down', 'Bajó peso'],
};
function verdictText(c) {
  const extra = [c.dW ? fmtW(c.w) : '', c.dR ? `${fmtN(c.dR)} reps` : '',
    c.dS ? `${c.dS > 0 ? '+' : '−'}${plural(Math.abs(c.dS), 'serie', 'series')}` : ''].filter(Boolean).join(', ');
  return `${VERDICT[c.kind][1]}${extra ? ` (${extra})` : ''}`;
}
function setChange(c, i, cur) {
  const p = c && c.prev.sets[i];
  if (!p || !cur) return '<span class="muted">—</span>';
  const parts = [];
  const w = weightDiff(cur.weight, p.weight);
  if (w && w.n) parts.push(`<span class="${w.n > 0 ? 'up' : 'down'}">${fmtW(w)}</span>`);
  if (cur.reps !== p.reps) parts.push(`<span class="${cur.reps > p.reps ? 'up' : 'down'}">${fmtN(cur.reps - p.reps)} reps</span>`);
  return parts.join('<br>') || '<span class="muted">=</span>';
}

// Aplica un cambio a un ejercicio de la sesión; la crea si todavía no existe.
function changeEntry(k, id, fn) {
  const list = entries(k), e = list.find(x => x.id === id);
  if (!e) return null;
  fn(e);
  if (list.some(doneCount)) state.sessions[k] = { name: nameOf(k), ex: list };
  else delete state.sessions[k];
  save();
  return list;
}
function nextUp(list, id) {
  // Primero lo que falta del ejercicio actual y después el resto, en orden.
  const i = list.findIndex(e => e.id === id);
  const order = [list[i], ...list.slice(i + 1), ...list.slice(0, i)].filter(Boolean);
  const e = order.find(x => x.sets.includes(null));
  return e ? { id: e.id, text: `Serie ${e.sets.indexOf(null) + 1} de ${e.name}` } : null;
}

// ---------- Descanso ----------
function startRest(next, key = '') {
  state.timer = { end: Date.now() + state.rest * 1000, total: state.rest, next, key, beeped: false };
  save(); syncRest(); drawRest();
}
function syncRest() {
  if (native && state.timer) native.startRest(String(Math.round(state.timer.end)), state.timer.next, state.sound, state.vibrate);
}
function stopRest() {
  state.timer = null;
  save();
  if (native) native.cancelRest();
  drawRest();
}
let audio;
function webBeep() { // Solo para la vista previa en navegador; en el celular avisa Android.
  if (native || !state.sound || !audio) return;
  [0, .25, .5].forEach((t, i) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = i < 2 ? 880 : 1318; g.gain.value = .3;
    o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + t); o.stop(audio.currentTime + t + (i < 2 ? .18 : .5));
  });
}
let restMode = '';
// Web (iPhone): mientras corre el descanso, la pantalla no se apaga para que suene el aviso.
let wakeLock = null, wakeWanted = false, wakeTry = 0;
function keepAwake(on) {
  if (on === wakeWanted && (!on || wakeLock || Date.now() - wakeTry < 5000)) return;
  wakeTry = Date.now();
  wakeWanted = on;
  if (!('wakeLock' in navigator)) return;
  if (on && !wakeLock && document.visibilityState === 'visible') {
    wakeLock = {};
    navigator.wakeLock.request('screen').then(l => { wakeLock = l; l.addEventListener('release', () => { wakeLock = null; }); if (!wakeWanted) l.release(); })
      .catch(() => { wakeLock = null; });
  } else if (!on && wakeLock && wakeLock.release) wakeLock.release();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wakeLock = null; drawRest(); } });
function drawRest() {
  const box = $('#rest');
  let t = state.timer;
  if (t && Date.now() - t.end > 6e5) { state.timer = t = null; save(); }
  const left = t ? Math.ceil((t.end - Date.now()) / 1000) : 0;
  const mode = !t ? '' : left > 0 ? 'run:' + t.next : 'over:' + t.next;
  if (mode !== restMode) {
    restMode = mode;
    box.hidden = !t;
    box.classList.toggle('over', !!t && left <= 0);
    if (t) {
      box.innerHTML = left > 0
        ? `<i class="prog"></i><div class="row"><div class="time num grow" role="timer"></div>
           <button class="btn" data-a="restMore">+15 s</button><button class="btn" data-a="restStop">Saltar</button></div>
           <p class="next small muted">Sigue: ${esc(t.next)}</p>`
        : `<div class="row"><div class="grow"><h2>Terminó el descanso</h2><p class="next small muted">${esc(t.next)}</p></div>
           <button class="btn" data-a="restStop">Listo</button></div>`;
    }
  }
  if (!native) keepAwake(!!t && left > 0);
  if (t && left > 0) {
    box.querySelector('.time').textContent = clock(left);
    box.querySelector('.prog').style.width = `${clamp((t.end - Date.now()) / t.total / 10, 0, 100)}%`;
  } else if (t && !t.beeped) {
    t.beeped = true; save(); webBeep();
  }
}

// ---------- Pantallas ----------
const ICONS = {
  hoy: '<path d="M9 12h6M7 7v10M17 7v10M3.5 10v4M20.5 10v4"/>',
  cal: '<path d="M4 6h16v14H4zM4 10.5h16M8 3.5V7M16 3.5V7"/>',
  resumen: '<path d="M4 20h16M7 16v-4M12 16V5M17 16V9"/>',
  rutina: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  ajustes: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
};
const TABS = { hoy: 'Hoy', cal: 'Calendario', resumen: 'Resumen', rutina: 'Plan', ajustes: 'Ajustes' };

function screenKey() { return ui.tab + (ui.tab === 'hoy' ? ui.date || '' : ui.tab === 'rutina' ? `${ui.planSeg}${ui.editDay ?? ''}${ui.doc || ''}${ui.docMode || ''}` : ui.tab === 'resumen' ? ui.sumSeg + sumDate() : ''); }
let shown = '';
function draw() {
  const v = $('#view');
  if (shown) ui.scroll[shown] = v.scrollTop;
  v.innerHTML = { hoy: viewDay, cal: viewCal, resumen: viewSummary, rutina: viewPlan, ajustes: viewSettings }[ui.tab]();
  shown = screenKey();
  v.scrollTop = ui.scroll[shown] || 0;
  if (document.querySelector('img.page')) loadPages();
  $('#tabs').innerHTML = Object.entries(TABS).map(([id, label]) =>
    `<button data-a="tab" data-id="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}>
     <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>${label}</button>`).join('');
  drawRest();
}

function viewDay() {
  const k = ui.date || today(), isToday = k === today(), future = k > today();
  const list = entries(k), p = progress(k), name = nameOf(k);
  const back = ui.date ? `<button class="link" data-a="backCal">‹ ${TABS[ui.from]}</button>` : '';
  const sub = [isToday ? `Hoy, ${longDate(k).toLowerCase()}` : longDate(k), weekLabel(k)].filter(Boolean).join(' · ');
  let h = `<header class="head">${back}<p class="muted">${sub}</p><h1>${esc(name || 'Sin ejercicios')}</h1>
    ${p.total ? `<div class="bar"><i style="width:${p.done / p.total * 100}%"></i></div>
      <p class="small muted num" style="margin-top:6px">${p.done} de ${plural(p.total, 'serie', 'series')}</p>` : ''}</header>`;
  if (!ui.date && shareDue()) h += `<div class="card pad notice"><h2>Respalda tu progreso</h2>
    <p class="small muted">Tienes entrenamientos de hace más de una semana que solo están en este celular. Mándate el respaldo por WhatsApp o correo.</p>
    <div class="actions"><button class="btn" data-a="snoozeShare">Luego</button><button class="btn main" data-a="share">Compartir</button></div></div>`;
  if (isMoved(k) && !state.sessions[k]) h += `<div class="card pad moved-note"><p class="small">${routineIdx(k) < 0
    ? `Recorriste el entrenamiento de este día (${esc(routineLabel(dow(k)))}).`
    : `Cambiado de día: normalmente toca el ${DAYS[routineIdx(k)].toLowerCase()}. Normalmente el ${DAYS[dow(k)].toLowerCase()} toca «${esc(routineLabel(dow(k)))}».`}</p>
    <button class="link" data-a="unmove" data-k="${k}">Volver a lo normal en este día</button></div>`;
  if (canMoveFrom(k)) h += `<button class="btn full" style="margin-bottom:12px" data-a="moveDay" data-k="${k}">Cambiar de día</button>`;
  if (!list.length) {
    const nx = nextTraining(k);
    return h + `<div class="card pad"><p>${isMoved(k) ? 'Hoy no hay entrenamiento.' : `No hay ejercicios para ${DAYS[dow(k)].toLowerCase()}. Puede ser día de descanso, o puedes agregar una rutina.`}</p>
      ${isMoved(k) ? '' : `<div class="actions"><button class="btn main" data-a="editDay" data-i="${dow(k)}">Agregar ejercicios</button></div>`}</div>
      ${nx ? `<p class="muted">Próximo entrenamiento: ${esc(nameOf(nx))}, ${shortDate(nx)}.</p>` : ''}${dietCard()}`;
  }
  if (!future) h += gymField(k);
  if (future) h += `<p class="muted" style="margin-bottom:14px">Podrás registrar este entrenamiento cuando llegue el día.</p>`;
  if (p.done === p.total) {
    const missing = list.reduce((n, e) => n + e.sets.filter(s => s && s.rir === null).length, 0);
    h += `<div class="card pad complete"><h2>Entrenamiento completo</h2><p class="muted small">${missing
      ? `Falta anotar el RIR en ${plural(missing, 'serie', 'series')}.` : 'Todo quedó registrado.'}</p>
      <button class="btn full" style="margin-top:12px" data-a="summary" data-k="${k}">Ver resumen</button></div>`;
  }
  const firstOpen = list.find(e => e.sets.includes(null));
  const openId = ui.openEx === undefined ? (firstOpen && !future ? firstOpen.id : null) : ui.openEx;
  h += list.map(e => exCard(e, k, e.id === openId, future, list)).join('');
  if (isToday) h += `<button class="btn full" data-a="restManual">Iniciar descanso de ${clock(state.rest)}</button>`;
  h += dietCard();
  return h;
}

// Nombres de gimnasio ya usados, del más reciente al más antiguo, para sugerirlos.
function gymNames() {
  const seen = new Set();
  Object.keys(state.gyms).sort().reverse().forEach(k => seen.add(state.gyms[k]));
  return [...seen].slice(0, 12);
}
function gymField(k) {
  return `<label class="card pad gym"><span class="lab">Gimnasio</span>
    <input data-c="gym" data-k="${k}" maxlength="60" list="gymlist" placeholder="¿Dónde entrenaste?" value="${esc(state.gyms[k] || '')}">
    <datalist id="gymlist">${gymNames().map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>`;
}
// ---------- Foto de la máquina ----------
// Las fotos son archivos aparte (no van en los datos ni en el respaldo); aquí se guardan ya cargadas.
const photoCache = {};
function photoSrc(name) {
  if (!(name in photoCache)) photoCache[name] = native ? native.photo(name) || '' : '';
  return photoCache[name];
}
function photoBlock(id) {
  const name = state.photos[id], src = name ? photoSrc(name) : '';
  const btns = `<div class="actions photo-btns"><button class="btn" data-a="photoTake" data-id="${esc(id)}" data-n="1">${name ? 'Otra foto' : 'Tomar foto'}</button>
    <button class="btn" data-a="photoTake" data-id="${esc(id)}" data-n="0">De la galería</button></div>`;
  if (!name) return `<div class="photo">${btns}</div>`;
  return `<div class="photo">${src
    ? `<button class="photo-img" data-a="photoView" data-id="${esc(id)}" aria-label="Ver foto de la máquina"><img src="${src}" alt="Foto de la máquina"></button>`
    : '<p class="small muted">La foto no está en este celular (los respaldos no llevan fotos). Puedes tomarla de nuevo.</p>'}
    ${btns}<button class="link danger" data-a="photoDel" data-id="${esc(id)}">Quitar foto</button></div>`;
}
function dropPhoto(id) {
  const old = state.photos[id];
  if (!old) return;
  delete state.photos[id];
  delete photoCache[old];
  if (native) native.deletePhoto(old); else idb('delete', old);
}
// Web (iPhone): las fotos van en IndexedDB, que tiene mucho más espacio que localStorage.
let photoDB = null;
function idb(op, key, value) {
  if (!window.indexedDB) return Promise.reject(new Error('sin IndexedDB'));
  photoDB = photoDB || new Promise((ok, fail) => {
    const r = indexedDB.open('entreno-fotos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('fotos');
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
  return photoDB.then(db => new Promise((ok, fail) => {
    const tx = db.transaction('fotos', op === 'get' || op === 'all' ? 'readonly' : 'readwrite'), st = tx.objectStore('fotos');
    if (op === 'all') {
      const out = {}, c = st.openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } };
      tx.oncomplete = () => ok(out);
    } else {
      const req = op === 'put' ? st.put(value, key) : st.delete(key);
      tx.oncomplete = () => ok(req.result);
    }
    tx.onerror = () => fail(tx.error);
  }));
}
function loadWebPhotos() {
  idb('all').then(all => {
    const used = new Set(Object.values(state.photos));
    for (const k of Object.keys(all)) if (!used.has(k) && !blockedSave) idb('delete', k);
    Object.assign(photoCache, all); draw();
  }).catch(() => {});
}
// Web: reduce la imagen con un canvas antes de guardarla.
function browserPhoto(id) {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*';
  input.onchange = () => {
    const file = input.files[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const sc = Math.min(1, 1024 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const name = `f${Date.now()}.jpg`;
      const data = c.toDataURL('image/jpeg', 0.8);
      idb('put', name, data).then(() => { photoCache[name] = data; window.onPhoto(id, name); }, () => window.onPhotoError());
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  };
  input.click();
}

// La máquina se guarda en la rutina (para las próximas semanas) y en el registro de ese día.
function setMachine(k, id, field, value) {
  state.plan.forEach(d => d.ex.forEach(x => { if (x.id === id) x[field] = value; }));
  const s = state.sessions[k], e = s && s.ex.find(x => x.id === id);
  if (e) e[field] = value;
  save();
}

function exCard(e, k, open, future, list) {
  const n = doneCount(e), targets = parseTarget(e.target);
  let h = `<section class="card"><button class="exhead" data-a="openEx" data-id="${esc(e.id)}" aria-expanded="${open}">
    <div class="grow"><h2>${esc(e.name)}</h2><p class="small muted">${esc([e.target, e.weight, e.machine].filter(Boolean).join(' · '))}</p></div>
    <span class="count num ${n === e.sets.length ? 'full' : ''}">${n}/${e.sets.length}</span></button>`;
  if (!open) return h + '</section>';
  const last = lastResult(e, k), active = e.sets.indexOf(null);
  h += `<div class="exbody">${last ? `<p class="last">${esc(last)}</p>` : ''}
    <label class="machine"><span class="lab">Máquina</span><input data-c="machine" data-id="${esc(e.id)}" maxlength="80"
      placeholder="Nombre o número de la máquina" value="${esc(e.machine || '')}"></label>
    <label class="machine"><span class="lab">Ajustes de la máquina</span><textarea data-c="setup" data-id="${esc(e.id)}" maxlength="160" rows="2"
      placeholder="Por ejemplo: asiento 4, rodillo 2, respaldo 3">${esc(e.setup || '')}</textarea></label>${photoBlock(e.id)}`;
  e.sets.forEach((s, i) => {
    const arg = `data-id="${esc(e.id)}" data-i="${i}"`, t = targets[i];
    const goal = t ? `Objetivo: ${range(t)}` : 'Serie extra';
    if (!s) {
      h += `<div class="set todo"><div class="line"><span class="grow">Serie ${i + 1}</span><span class="num">${goal}</span></div>
        ${i === active && !future ? `<button class="btn main full" data-a="setDone" ${arg}>Terminé la serie</button>` : ''}</div>`;
      return;
    }
    const isOpen = s.rir === null || ui.openSet === `${e.id}:${i}`;
    h += `<div class="set"><button class="line" data-a="openSet" ${arg} aria-expanded="${isOpen}">
      <span class="grow">Serie ${i + 1}</span><b class="num">${plural(s.reps, 'rep', 'reps')}</b>
      ${s.rir === null ? '<span class="badge none">Falta RIR</span>' : `<span class="badge b${s.rir}">RIR ${rirText(s.rir)}</span>`}</button>`;
    if (isOpen) h += `<div class="edit">
      <div><span class="lab">¿Cuántas repeticiones hiciste? ${goal}</span><div class="step">
        <button data-a="reps" data-n="-1" ${arg} aria-label="Una repetición menos">−</button><output class="num">${s.reps}</output>
        <button data-a="reps" data-n="1" ${arg} aria-label="Una repetición más">+</button></div></div>
      <div><span class="lab">¿Cuántas te quedaban en reserva? (RIR)</span><div class="chips">${[0, 1, 2, 3, 4, 5].map(r =>
        `<button data-a="rir" data-n="${r}" ${arg} aria-pressed="${s.rir === r}" class="${s.rir === r ? 'b' + r : ''}">${rirText(r)}</button>`).join('')}</div></div>
      <label><span class="lab">Peso usado</span><input data-c="weight" ${arg} maxlength="120" value="${esc(s.weight)}"></label>
      <button class="link danger" style="justify-self:start" data-a="setUndo" ${arg}>Borrar esta serie</button></div>`;
    h += '</div>';
  });
  if (!future && active < 0) {
    const nx = nextUp(list, e.id);
    if (nx) h += `<button class="btn main full" data-a="goEx" data-id="${esc(nx.id)}">Siguiente ejercicio</button>`;
  }
  if (!future && n) h += `<button class="link" data-a="addSet" data-id="${esc(e.id)}">+ Agregar serie</button>`;
  return h + '</div></section>';
}

function nextTraining(k) {
  for (let i = 1; i <= 7; i++) if (planOf(addDays(k, i)).ex.length) return addDays(k, i);
  return null;
}

function viewCal() {
  const now = today();
  if (!ui.month) ui.month = now.slice(0, 7);
  const sel = ui.sel || now, [y, m] = ui.month.split('-').map(Number);
  const first = mondayOf(`${ui.month}-01`), end = keyOf(new Date(y, m, 0, 12));
  let h = `<header class="head row" style="align-items:center"><h1 class="grow">${MONTHS[m - 1][0].toUpperCase() + MONTHS[m - 1].slice(1)} ${y}</h1>
    <button class="icon" data-a="month" data-n="-1" aria-label="Mes anterior">‹</button>
    <button class="icon" data-a="month" data-n="1" aria-label="Mes siguiente">›</button></header>
    <div class="cal"><span class="dow">Sem</span>${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span class="dow">${d}</span>`).join('')}`;
  for (let wk = first; wk <= end; wk = addDays(wk, 7)) {
    h += `<span class="wk num">${weekOf(wk) > 0 ? weekOf(wk) : ''}</span>`;
    for (let i = 0; i < 7; i++) {
      const k = addDays(wk, i), rec = state.sessions[k], p = rec && progress(k);
      const planned = !rec && k >= now && planOf(k).ex.length;
      const status = (rec ? (p.done === p.total ? 'done' : 'part') : planned ? 'plan' : '') + (!rec && isMoved(k) && k >= now ? ' moved' : '');
      const label = rec || planned ? nameOf(k) : '';
      const say = ({ done: 'completo', part: 'incompleto', plan: 'programado' }[status.split(' ')[0]] || 'sin registro') + (status.includes('moved') ? ', cambiado de día' : '');
      h += `<button class="day ${status} ${k.slice(0, 7) !== ui.month ? 'out' : ''} ${k === now ? 'today' : ''} ${k === sel ? 'sel' : ''}"
        data-a="pick" data-k="${k}" aria-label="${esc(`${longDate(k)}, ${label} ${say}`)}" aria-pressed="${k === sel}">
        <b class="num">${dateOf(k).getDate()}</b><span>${esc(label)}</span></button>`;
    }
  }
  h += `</div><div class="key"><span><i style="background:var(--raise)"></i>Programado</span>
    <span><i style="background:var(--accent)"></i>Incompleto</span><span><i style="background:var(--r3)"></i>Completo</span><span><i class="mv"></i>Cambiado de día</span></div>`;
  const list = entries(sel), rec = state.sessions[sel];
  h += `<p class="muted">${[longDate(sel), weekLabel(sel)].filter(Boolean).join(' · ')}</p>
    <h1 style="font-size:22px;margin-bottom:10px">${esc(nameOf(sel) || 'Sin ejercicios')}</h1>`;
  if (!list.length) return h + (isMoved(sel) ? `<p class="muted">Recorriste el entrenamiento de este día.</p>
    <button class="btn" data-a="unmove" data-k="${sel}">Volver a lo normal en este día</button>` : `<button class="btn" data-a="editDay" data-i="${dow(sel)}">Agregar ejercicios</button>`);
  h += `<div class="card pad" style="padding-block:6px"><ul class="list">${list.map(e => {
    const sets = e.sets.filter(Boolean);
    const info = rec && sets.length
      ? sets.map(s => `${s.reps}${s.rir === null ? '' : ` (RIR ${rirText(s.rir)})`}`).join(', ')
      : [e.target, e.weight].filter(Boolean).join(' · ');
    return `<li><h2>${esc(e.name)}</h2><p class="small muted num">${esc(info)}</p></li>`;
  }).join('')}</ul></div>`;
  const label = sel === now ? (rec ? 'Continuar entrenamiento' : 'Empezar entrenamiento')
    : sel > now ? 'Ver entrenamiento' : rec ? 'Corregir registro' : 'Registrar este día';
  if (rec) h += `<button class="btn main full" style="margin-bottom:10px" data-a="summary" data-k="${sel}">Ver resumen</button>`;
  if (canMoveFrom(sel)) h += `<button class="btn full" style="margin-bottom:10px" data-a="moveDay" data-k="${sel}">Cambiar de día</button>`;
  return h + `<button class="btn ${rec ? '' : 'main'} full" data-a="openDay" data-k="${sel}">${label}</button>`;
}

// Fecha del resumen: la elegida o, si no hay, el último entrenamiento registrado.
const sessionDates = () => Object.keys(state.sessions).sort();
const sumDate = () => state.sessions[ui.sum] ? ui.sum : sessionDates().pop() || '';

// ---------- Medidas corporales ----------
const fmtNum = n => String(Math.round(n * 10) / 10);
const fmtVal = (m, v) => `${fmtNum(v)}${m.unit === '%' ? '%' : ` ${m.unit}`}`;
const bodySorted = () => [...state.body].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const seriesOf = key => bodySorted().filter(b => b[key] !== null);

function bodyChart(m) {
  const pts = seriesOf(m.key);
  if (!pts.length) return `<p class="small muted">Todavía no hay mediciones de ${m.label.toLowerCase()}.</p>`;
  const W = 340, H = 190, L = 40, R = 16, T = 26, B = 28;
  const vals = pts.map(p => p[m.key]);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = Math.max((hi - lo) * 0.15, hi * 0.02, 0.5);
  lo -= pad; hi += pad;
  const t0 = dateOf(pts[0].date).getTime(), t1 = dateOf(pts[pts.length - 1].date).getTime();
  const x = p => pts.length === 1 ? (L + W - R) / 2 : L + (dateOf(p.date).getTime() - t0) / (t1 - t0) * (W - L - R);
  const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  const sel = pts.find(p => p.id === ui.point) || pts[pts.length - 1];
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)},${y(p[m.key]).toFixed(1)}`).join(' ');
  const sx = x(sel), sy = y(sel[m.key]), label = fmtVal(m, sel[m.key]);
  const lx = clamp(sx, L + 24, W - R - 24);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${m.label}: ${pts.map(p => `${shortDate(p.date)} ${fmtVal(m, p[m.key])}`).join(', ')}`)}">
    ${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 6}" y="${y(v) + 4}" class="tick" text-anchor="end">${fmtNum(v)}</text>`).join('')}
    <text x="${L}" y="${H - 8}" class="tick">${shortDate(pts[0].date)}</text>
    ${pts.length > 1 ? `<text x="${W - R}" y="${H - 8}" class="tick" text-anchor="end">${shortDate(pts[pts.length - 1].date)}</text>` : ''}
    ${pts.length > 1 ? `<path d="${line}" class="line"/>` : ''}
    <line x1="${sx}" x2="${sx}" y1="${T - 4}" y2="${H - B}" class="cross"/>
    ${pts.map(p => `<circle cx="${x(p)}" cy="${y(p[m.key])}" r="${p === sel ? 5.5 : 4}" class="dot${p === sel ? ' on' : ''}"/>`).join('')}
    <text x="${lx}" y="${T - 10}" class="val" text-anchor="middle">${esc(label)}</text>
    ${pts.map(p => `<rect x="${x(p) - 18}" y="0" width="36" height="${H}" class="hit" data-a="point" data-id="${esc(p.id)}"><title>${esc(`${shortDate(p.date)}: ${fmtVal(m, p[m.key])}`)}</title></rect>`).join('')}
  </svg><p class="small muted chart-sel">${esc(longDate(sel.date))} ${dateOf(sel.date).getFullYear()}: <b>${esc(label)}</b></p>`;
}

function viewBody() {
  let h = `<button class="btn main full" data-a="bodyAdd" style="margin-bottom:14px">Agregar medición</button>`;
  if (!state.body.length) return h + `<div class="card pad"><h2>Sigue tu avance</h2><p class="muted" style="margin-top:6px">Anota las medidas que te toma tu nutriólogo:
    peso, % de grasa, masa muscular, brazo contraído y muslo medio. No tienes que llenarlas todas.</p></div>`;
  const m = METRICS.find(x => x.key === ui.metric) || METRICS[0];
  h += `<div class="tiles">${METRICS.map(x => {
    const pts = seriesOf(x.key), last = pts[pts.length - 1], prev = pts[pts.length - 2];
    const d = last && prev ? last[x.key] - prev[x.key] : null;
    return `<button class="tile" data-a="metric" data-id="${x.key}" aria-pressed="${x.key === m.key}">
      <span class="small muted">${x.label}</span><b class="num">${last ? esc(fmtVal(x, last[x.key])) : '—'}</b>
      <span class="small muted num">${d === null ? (last ? shortDate(last.date) : 'Sin datos') : `${d > 0 ? '▲ +' : d < 0 ? '▼ ' : '= '}${d ? fmtNum(d) : ''} desde ${shortDate(prev.date)}`}</span></button>`;
  }).join('')}</div>`;
  const pts = seriesOf(m.key);
  const total = pts.length > 1 ? pts[pts.length - 1][m.key] - pts[0][m.key] : null;
  h += `<section class="card pad"><h2>${m.label}</h2>
    ${total !== null ? `<p class="small muted">${total ? `${total > 0 ? '+' : ''}${fmtNum(total)} ${m.unit}` : 'Sin cambio'} desde ${shortDate(pts[0].date)} ${dateOf(pts[0].date).getFullYear()}</p>` : ''}
    ${bodyChart(m)}</section>`;
  h += `<h2 class="title">Mediciones</h2><div class="card">${bodySorted().reverse().map(b => `<button class="item" data-a="bodyEdit" data-id="${esc(b.id)}">
    <div class="grow"><h2>${esc(longDate(b.date))} ${dateOf(b.date).getFullYear()}</h2>
    <p class="small muted num">${METRICS.filter(x => b[x.key] !== null).map(x => `${x.label} ${esc(fmtVal(x, b[x.key]))}`).join(' · ')}</p>
    ${b.note ? `<p class="small muted">${esc(b.note)}</p>` : ''}</div><span class="muted" aria-hidden="true">›</span></button>`).join('')}</div>`;
  return h;
}

function bodySheet(id) {
  const b = state.body.find(x => x.id === id) || { date: today(), note: '' };
  openSheet(`<form data-form="body" data-id="${esc(id || '')}" novalidate><h2>${id ? 'Editar medición' : 'Nueva medición'}</h2>
    <label><span class="lab">Fecha</span><input type="date" name="date" max="${today()}" value="${esc(b.date)}"></label>
    <div class="grid2">${METRICS.map(m => `<label><span class="lab">${m.label} (${m.unit})</span>
      <input name="${m.key}" inputmode="decimal" autocomplete="off" value="${b[m.key] != null ? fmtNum(b[m.key]) : ''}"></label>`).join('')}</div>
    <label><span class="lab">Nota (opcional)</span><input name="note" maxlength="200" value="${esc(b.note || '')}"></label>
    <p id="berr" class="small error"></p>
    <div class="actions"><button type="button" class="btn" data-a="close">Cancelar</button><button class="btn main">Guardar</button></div>
    ${id ? `<button type="button" class="link danger" data-a="bodyDel" data-id="${esc(id)}">Borrar medición</button>` : ''}</form>`);
}

function viewSummary() {
  const seg = `<div class="seg" role="group" aria-label="Tipo de resumen">
    <button data-a="sumSeg" data-n="train" aria-pressed="${ui.sumSeg === 'train'}">Entrenamientos</button>
    <button data-a="sumSeg" data-n="body" aria-pressed="${ui.sumSeg === 'body'}">Mi cuerpo</button></div>`;
  return seg + (ui.sumSeg === 'body' ? viewBody() : viewTraining());
}

function viewTraining() {
  const k = sumDate();
  if (!k) return `<header class="head"><h1>Resumen</h1></header>
    <div class="card pad"><p>Todavía no hay entrenamientos registrados. Cuando termines tu primera serie, aquí verás el peso, las repeticiones y el RIR.</p>
    <div class="actions"><button class="btn main" data-a="tab" data-id="hoy">Ir a Hoy</button></div></div>`;
  const dates = sessionDates(), at = dates.indexOf(k), list = entries(k), p = progress(k);
  const sets = list.flatMap(e => e.sets.filter(Boolean));
  const reps = sets.reduce((n, s) => n + s.reps, 0), missing = sets.filter(s => s.rir === null).length;
  const sub = [longDate(k), dateOf(k).getFullYear(), weekLabel(k), state.gyms[k]].filter(Boolean).join(' · ');
  let h = `<header class="head"><p class="muted">Resumen del entrenamiento</p>
    <div class="row" style="align-items:center"><h1 class="grow">${esc(nameOf(k))}</h1>
    <button class="icon" data-a="sumMove" data-n="-1" ${at > 0 ? '' : 'disabled'} aria-label="Entrenamiento anterior">‹</button>
    <button class="icon" data-a="sumMove" data-n="1" ${at < dates.length - 1 ? '' : 'disabled'} aria-label="Entrenamiento siguiente">›</button></div>
    <p class="muted">${esc(sub)}</p>
    <p class="num" style="margin-top:10px"><b>${p.done} de ${plural(p.total, 'serie', 'series')}</b> · <b>${plural(reps, 'repetición', 'repeticiones')}</b></p>
    ${missing ? `<p class="small muted">Falta anotar el RIR en ${plural(missing, 'serie', 'series')}.</p>` : ''}</header>`;
  const comps = list.map(e => compareEx(e, k));
  const counted = comps.filter(Boolean);
  if (counted.length) {
    const n = t => counted.filter(c => VERDICT[c.kind][0] === t).length;
    const dates = [...new Set(counted.map(c => c.date))];
    h += `<section class="card pad"><h2>Comparado con ${dates.length === 1 ? shortDate(dates[0]) : 'la vez anterior'}</h2>
      <div class="stats num"><div class="up"><b>${n('up')}</b>mejoraron</div><div><b>${n('same')}</b>igual</div><div class="down"><b>${n('down')}</b>bajaron</div></div>
      <ul class="list">${list.map((e, i) => comps[i] ? `<li class="row"><span class="arrow ${VERDICT[comps[i].kind][0]}" aria-hidden="true">${
        { up: '▲', same: '=', down: '▼' }[VERDICT[comps[i].kind][0]]}</span><div class="grow"><b>${esc(e.name)}</b>
        <p class="small muted">${esc(verdictText(comps[i]))}</p></div></li>` : '').join('')}</ul></section>`;
  } else if (sets.length) {
    h += `<p class="small muted" style="margin-bottom:12px">Todavía no hay un entrenamiento anterior con estos ejercicios para comparar.</p>`;
  }
  h += list.map((e, j) => {
    const targets = parseTarget(e.target), c = comps[j];
    return `<section class="card pad"><h2>${esc(e.name)}</h2><p class="small muted">Objetivo: ${esc(e.target)}${e.machine ? ` · ${esc(e.machine)}` : ''}${c ? ` · comparado con ${shortDate(c.date)}` : ''}</p>
      ${e.setup ? `<p class="small muted">Ajustes: ${esc(e.setup)}</p>` : ''}
      <table class="sum num ${c ? 'cmp' : ''}"><thead><tr><th scope="col">Serie</th><th scope="col">Peso</th><th scope="col">Reps</th><th scope="col">RIR</th>${c ? '<th scope="col">Cambio</th>' : ''}</tr></thead>
      <tbody>${e.sets.map((s, i) => `<tr><th scope="row">${i + 1}${targets[i] ? '' : ' <span class="small">extra</span>'}</th>${s
        ? `<td>${s.weight ? esc(s.weight) : '<span class="muted">Sin anotar</span>'}</td><td><b>${s.reps}</b></td>
           <td>${s.rir === null ? '<span class="muted" aria-label="Sin anotar">–</span>' : `<span class="badge b${s.rir}">${rirText(s.rir)}</span>`}</td>${c ? `<td class="small">${setChange(c, i, s)}</td>` : ''}`
        : `<td colspan="${c ? 4 : 3}" class="muted">Sin registrar</td>`}</tr>`).join('')}</tbody></table></section>`;
  }).join('');
  return h + `<button class="btn full" data-a="openDay" data-k="${k}">${k === today() && p.done < p.total ? 'Continuar entrenamiento' : 'Corregir registro'}</button>`;
}

// ---------- Documentos del nutriólogo (PDF) ----------
const KINDS = { dieta: 'Dieta', rutina: 'Ejercicios', otro: 'Otro' };
const MEAL = /^(desayuno|colaci[oó]n|almuerzo|comida|merienda|cena|snack|refrigerio|pre[\s-]?entreno|post[\s-]?entreno|antes de dormir|al despertar)\b/i;
const DAY_RE = /^(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b/i;
const latestDiet = () => state.docs.filter(d => d.kind === 'dieta').sort((a, b) => b.added - a.added)[0];
const docText = d => d.text.join('\n');

// Busca líneas como "Sentadilla 4x10-12" o "Press banca: 4 series de 8 a 10".
function parseExercises(text) {
  const out = [];
  let prevName = '', day = null;
  for (const raw of String(text).split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const dm = line.match(DAY_RE);
    const m = line.match(/(\d{1,2})\s*(?:x|×|series?\s*(?:de|x|×)?)\s*(\d{1,3})(?:\s*(?:a|-|–|y)\s*(\d{1,3}))?/i);
    if (dm && (!m || line.length < 30)) {
      day = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo']
        .indexOf(dm[1].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
      if (!m) { prevName = ''; continue; }
    }
    if (!m) { prevName = /[a-záéíóúñ]{3}/i.test(line) && line.length <= 60 ? line : ''; continue; }
    let name = line.slice(0, m.index).replace(/^[\s\d.)•·*-]+/, '').replace(/[\s:–-]+$/, '').trim();
    if (!/[a-záéíóúñ]{3}/i.test(name)) name = prevName;
    prevName = '';
    const sets = +m[1], min = +m[2], max = m[3] ? +m[3] : min;
    if (!name || sets < 1 || sets > 20 || min < 1 || max < min) continue;
    out.push({ name: name.slice(0, 120), target: `${sets}x${min}${max > min ? 'a' + max : ''}`, day });
  }
  return out;
}

// ---------- Lectura de los PDF del nutriólogo ----------
const fold = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const DAY_KEYS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const NOISE = /^(correo|instagram|tel[eé]?f?o?n?o?|whats?app|p[aá]gina \d+)\b\s*:?/i;
const BODY = ['hombro posterior', 'hombro post', 'hombros', 'hombro', 'femorales', 'femoral', 'gluteos', 'gluteo', 'biceps', 'triceps',
  'espalda', 'pecho', 'cuadriceps', 'pantorrillas', 'pantorrilla', 'abdomen', 'abdominales', 'core', 'trapecio', 'antebrazo',
  'piernas', 'pierna', 'isquiotibiales', 'dorsales', 'dorsal', 'brazos', 'brazo', 'aductores', 'abductores'];
const REPS_TOKEN = '(?:\\d{1,2}\\s*x\\s*)?\\d{1,3}(?:\\s*(?:a|-|–)\\s*\\d{1,3})?';
const ROW = new RegExp(`^(.*?)\\s+(\\d{1,2})\\s+(${REPS_TOKEN}(?:\\s+${REPS_TOKEN})*)\\s*$`, 'i');
const REST = /(?<![\d:])(?:\d{1,2}:\d{2}|\d)\s*min(?:utos)?\b|\b\d{2,3}\s*seg(?:undos)?\b/gi;
const HEADER = /D[ií]a\s+Parte del cuerpo\s+Ejercicio\s+Series(?:\s*\/\s*min)?\s+Repeticiones(?:\s+Descanso)?/gi;

function stripBody(name) {
  const f = fold(name);
  for (const b of BODY) if (f.startsWith(b + ' ') && name.length > b.length + 1) return name.slice(b.length + 1).trim();
  return name;
}
// Convierte "1x10 1x8a10 1x6a8" o (3, "8 a 10") a la notación de la app.
function toTarget(series, reps) {
  const tokens = reps.replace(/\s*(?:a|-|–)\s*/gi, 'a').replace(/\s*x\s*/gi, 'x').split(/\s+/);
  const t = tokens.some(x => x.includes('x')) ? tokens.map(x => x.includes('x') ? x : `1x${x}`).join(', ') : `${series}x${tokens[0]}`;
  return parseTarget(t) ? t : null;
}

// Lee la tabla de rutina: Día | Parte del cuerpo | Ejercicio | Series | Repeticiones | Descanso,
// y la "Opción de split" (Lunes: tren superior A...). Devuelve null si el PDF no tiene esa tabla.
function parseRoutineTable(text) {
  const lines = String(text).split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(l => l && !NOISE.test(l));
  const split = {};
  for (const l of lines) {
    const m = l.match(/^[•\-*·\s]*(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\s*:\s*(.+)$/i);
    if (m) split[DAY_KEYS.indexOf(fold(m[1]))] = m[2].trim();
  }
  const joined = lines.join(' ').split(/opci[oó]n de split/i)[0];
  const parts = joined.split(HEADER).slice(1);
  if (!parts.length) return null;
  const blocks = [];
  parts.forEach((part, n) => {
    const rows = part.split(REST).map(x => x.trim());
    rows.pop(); // Lo que queda después del último descanso (por ejemplo "Cardio 20 a 30 min").
    const block = { name: '', ex: [] };
    rows.forEach((row, i) => {
      // Palabras en minúscula al inicio son el final del nombre anterior ("...mancuernas de" + "pie").
      const cont = row.match(/^((?:[a-záéíóúñü]+\s+)+)(?=[A-ZÁÉÍÓÚÑ])/);
      if (cont && block.ex.length) { block.ex[block.ex.length - 1].name += ' ' + cont[1].trim(); row = row.slice(cont[0].length); }
      const m = row.match(ROW);
      if (!m) return;
      let name = m[1].trim();
      if (i === 0 && !block.name) {
        const b = name.match(/^(.+?\s[A-Z0-9])\s+(?=[A-ZÁÉÍÓÚÑ])/);
        if (b) { block.name = b[1]; name = name.slice(b[0].length); }
      }
      name = stripBody(name);
      const target = toTarget(+m[2], m[3]);
      if (name && target) block.ex.push({ name, target });
    });
    if (!block.name) block.name = `Rutina ${n + 1}`;
    if (block.ex.length) blocks.push(block);
  });
  if (!blocks.length) return null;
  const days = {};
  for (const [d, label] of Object.entries(split)) {
    const b = blocks.findIndex(x => fold(x.name) === fold(label));
    if (b >= 0) days[b] = +d;
  }
  return { blocks: blocks.map((b, i) => ({ ...b, day: i in days ? days[i] : null })) };
}

// Palabras que no ayudan a reconocer un ejercicio ("Curl predicador en máquina" = "Curl predicador").
const STOP = new Set(['con', 'en', 'de', 'del', 'la', 'el', 'los', 'las', 'y', 'a', 'al', 'maquina', 'maq', 'polea']);
const exTokens = n => fold(n).replace(/[()]/g, ' ').split(/[^a-z0-9]+/).filter(w => w && !STOP.has(w));
function sameExercise(a, b) {
  const x = exTokens(a), y = exTokens(b);
  if (x.join('') === y.join('')) return true;
  const sx = new Set(x), common = y.filter(w => sx.has(w)).length;
  return common / new Set([...x, ...y]).size >= 0.6;
}

// Dieta por semanas: "Semana 1 – 1950kcal", comidas, ingredientes y equivalentes.
const MEAL_RE = /^(comida \d+|desayuno|almuerzo|cena|merienda|snack|refrigerio|cm|cv|cn|colaci[oó]n(?: (?:matutina|vespertina|nocturna))?|pre[\s-]?entreno|post[\s-]?entreno|recomendaciones|suplementos)\b:?\s*(.*)$/i;
const MEAL_NAMES = { cm: 'Colación matutina (CM)', cv: 'Colación vespertina (CV)', cn: 'Colación nocturna (CN)' };
const COMMON = /^(recomendaciones|suplementos)/i;
function parseDiet(pages) {
  const out = { next: '', weeks: [], common: [] };
  let sec = null, meal = null;
  const lines = pages.join('\n').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  for (const l of lines) {
    if (NOISE.test(l) || /^tiempo de comida\b/i.test(l) || /^[“"].*[”"]$/.test(l)) continue;
    const nx = l.match(/^pr[oó]xima consulta\s*:?\s*(.+)$/i);
    if (nx) { out.next = nx[1]; continue; }
    if (/^(semana|fase|etapa|mes)\b.{0,40}$/i.test(l)) { sec = { name: l, meals: [] }; out.weeks.push(sec); meal = null; continue; }
    const m = l.match(MEAL_RE);
    if (m) {
      const key = fold(m[1]);
      meal = { name: MEAL_NAMES[key] || m[1][0].toUpperCase() + m[1].slice(1), dish: m[2] || '', items: [], eq: [] };
      if (COMMON.test(m[1])) { out.common.push(meal); if (m[2]) { meal.items.push(m[2].replace(/^[-•]\s*/, '')); meal.dish = ''; } }
      else if (sec) sec.meals.push(meal);
      else { sec = { name: 'Plan', meals: [meal] }; out.weeks.push(sec); }
      continue;
    }
    if (!meal) continue;
    if (/^\d+(?:[.,]\d+)?\s*eq\b/i.test(l)) { meal.eq.push(l.replace(/^(\d+(?:[.,]\d+)?)\s*eq\s*/i, '$1 ')); continue; }
    const last = meal.items[meal.items.length - 1];
    if (/^[-•*·]/.test(l) || !last && meal.dish) meal.items.push(l.replace(/^[-•·]\s*/, ''));
    else if (last && (last.split('(').length > last.split(')').length || /^[a-záéíóúñ(]/.test(l))) meal.items[meal.items.length - 1] = `${last} ${l}`;
    else if (!meal.dish) meal.dish = l;
    else meal.items.push(l);
  }
  return out.weeks.some(w => w.meals.length) ? out : null;
}

function dietHtml(d, diet) {
  const sel = clamp(d.sel || 0, 0, diet.weeks.length - 1), week = diet.weeks[sel], prev = diet.weeks[sel - 1];
  const prevSet = new Set();
  if (prev) for (const m of prev.meals) for (const x of [m.dish, ...m.items, ...m.eq]) prevSet.add(fold(m.name + '|' + x));
  const mark = (m, x) => prev && !prevSet.has(fold(m.name + '|' + x)) ? ' class="changed"' : '';
  const anyChange = prev && week.meals.some(m => [m.dish, ...m.items, ...m.eq].some(x => mark(m, x)));
  const block = (m, withMarks) => `<section class="meal"><h3>${esc(m.name)}</h3>${m.dish ? `<p${withMarks ? mark(m, m.dish) : ''}><b>${esc(m.dish)}</b></p>` : ''}
    ${m.items.length ? `<ul>${m.items.map(x => `<li${withMarks ? mark(m, x) : ''}>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${m.eq.length ? `<p class="eq small muted">Equivalentes: ${m.eq.map(x => `<span${withMarks ? mark(m, x) : ''}>${esc(x)}</span>`).join(' · ')}</p>` : ''}</section>`;
  return `${diet.next ? `<p class="muted" style="margin-bottom:12px">Próxima consulta: <b>${esc(diet.next)}</b></p>` : ''}
    ${diet.weeks.length > 1 ? `<div class="chips-row" role="group" aria-label="Semana de la dieta">${diet.weeks.map((w, i) =>
      `<button data-a="dietWeek" data-n="${i}" aria-pressed="${i === sel}">${esc(w.name.replace(/\s*[–-]\s*/, ' · '))}</button>`).join('')}</div>` : ''}
    ${anyChange ? `<p class="small muted" style="margin-bottom:10px"><span class="changed">Marcado</span>: cambió respecto a ${esc(prev.name.split(/\s*[–-]\s*/)[0].toLowerCase())}.</p>` : ''}
    <article class="card pad doctext">${week.meals.map(m => block(m, true)).join('')}</article>
    ${diet.common.length ? `<article class="card pad doctext">${diet.common.map(m => block(m, false)).join('')}</article>` : ''}`;
}

function textHtml(d) {
  return d.text.map((t, i) => {
    const lines = t.split('\n').map(x => x.trim()).filter(Boolean);
    if (!lines.length) return '';
    return `${d.pages > 1 ? `<p class="small muted pagenum">Página ${i + 1}</p>` : ''}${lines.map(l =>
      MEAL.test(l) || DAY_RE.test(l) ? `<h3>${esc(l)}</h3>` : `<p>${esc(l)}</p>`).join('')}`;
  }).join('');
}

function dietWeekName(d) {
  const diet = parseDiet(d.text);
  return diet && diet.weeks.length > 1 ? diet.weeks[clamp(d.sel || 0, 0, diet.weeks.length - 1)].name : '';
}
function dietCard() {
  const d = latestDiet();
  return d ? `<button class="card item diet" data-a="openDoc" data-id="${d.id}"><div class="grow"><h2>Mi dieta</h2>
    <p class="small muted">${esc(dietWeekName(d) || d.name)}</p></div><span class="muted" aria-hidden="true">›</span></button>` : '';
}

function viewDocs() {
  if (!native) return '<p class="muted">Leer PDF por ahora solo está en la app de Android.</p>';
  const docs = [...state.docs].sort((a, b) => b.added - a.added);
  return `<p class="muted" style="margin-bottom:14px">Importa la dieta o los ejercicios que te manda tu nutriólogo. También puedes abrir el PDF desde WhatsApp y elegir Compartir › Entreno.</p>
    <button class="btn main full" data-a="pickPdf" style="margin-bottom:14px">Importar PDF</button>
    ${docs.length ? `<div class="card">${docs.map(d => `<button class="item" data-a="openDoc" data-id="${d.id}"><div class="grow">
      <h2>${esc(d.name)}</h2><p class="small muted">${KINDS[d.kind]} · ${plural(d.pages, 'página', 'páginas')}${d.added ? ` · ${shortDate(keyOf(new Date(d.added)))}` : ''}</p></div>
      <span class="muted" aria-hidden="true">›</span></button>`).join('')}</div>` : '<p class="muted">Todavía no hay documentos.</p>'}`;
}

function viewDoc() {
  const d = state.docs.find(x => x.id === ui.doc);
  if (!d) { ui.doc = null; return viewPlan(); }
  const hasText = d.text.some(t => t.trim()), hasFile = !!native && native.hasPdf(d.id);
  const diet = d.kind === 'dieta' && hasText ? parseDiet(d.text) : null;
  const mode = hasText && (ui.docMode === 'texto' || !hasFile || (!ui.docMode && diet)) ? 'texto' : 'pdf';
  const table = d.kind !== 'dieta' && hasText ? parseRoutineTable(docText(d)) : null;
  const found = d.kind !== 'dieta' && hasText && !table ? parseExercises(docText(d)) : [];
  let h = `<header class="head"><button class="link" data-a="closeDoc">‹ Documentos</button><h1>${esc(d.name)}</h1>
    <p class="muted">${KINDS[d.kind]} · ${plural(d.pages, 'página', 'páginas')}</p></header>`;
  if (table) h += `<div class="card pad notice"><h2>Encontré ${plural(table.blocks.length, 'rutina', 'rutinas')}</h2>
    <p class="small muted">${table.blocks.map(b => `${esc(b.name)} (${b.ex.length})`).join(', ')}. Revísalas antes de agregarlas.</p>
    <div class="actions"><button class="btn main" data-a="pickRoutines">Agregar a mi semana</button></div></div>`;
  if (found.length) h += `<div class="card pad notice"><h2>Encontré ${plural(found.length, 'ejercicio', 'ejercicios')}</h2>
    <p class="small muted">Revísalos antes de agregarlos a tu rutina.</p>
    <div class="actions"><button class="btn main" data-a="pickFound">Agregar a mi rutina</button></div></div>`;
  if (hasText && hasFile) h += `<div class="seg" role="group" aria-label="Vista">
    <button data-a="docMode" data-n="texto" aria-pressed="${mode === 'texto'}">Texto</button>
    <button data-a="docMode" data-n="pdf" aria-pressed="${mode === 'pdf'}">PDF original</button></div>`;
  if (mode === 'texto') h += diet ? dietHtml(d, diet) : `<article class="card pad doctext">${textHtml(d)}</article>`;
  else if (hasFile) h += Array.from({ length: d.pages }, (_, i) => `<img class="page" data-doc="${d.id}" data-page="${i}" alt="Página ${i + 1} de ${d.pages}">`).join('');
  if (!hasText && hasFile) h += `<p class="small muted">No se pudo leer el texto de este PDF (puede ser una foto o un escaneo), pero puedes verlo completo.</p>`;
  if (!hasFile) h += `<p class="small muted">El PDF original no está en este celular. Vuelve a importarlo si quieres verlo como imagen.</p>`;
  return h + `<div class="actions"><button class="btn" data-a="editDoc" data-id="${d.id}">Editar</button>
    <button class="btn danger" data-a="delDoc" data-id="${d.id}">Eliminar</button></div>`;
}

// Carga las páginas una por una para no trabar la pantalla.
let pageJob = 0;
function loadPages() {
  const job = ++pageJob;
  const next = () => {
    const img = document.querySelector('img.page:not([src])');
    if (!img || job !== pageJob) return;
    const src = native.pdfPage(img.dataset.doc, +img.dataset.page);
    if (src) img.src = src; else img.replaceWith(Object.assign(document.createElement('p'), { className: 'small muted', textContent: 'No se pudo mostrar esta página.' }));
    setTimeout(next, 30);
  };
  setTimeout(next, 30);
}

function docSheet(d, isNew) {
  openSheet(`<form data-form="doc" data-id="${d.id}" novalidate><h2>${isNew ? '¿Qué es este PDF?' : 'Editar documento'}</h2>
    <label><span class="lab">Nombre</span><input name="name" maxlength="120" value="${esc(d.name)}"></label>
    <fieldset class="kinds"><legend class="lab">Contiene</legend>${Object.entries(KINDS).map(([k, l]) =>
      `<label><input type="radio" name="kind" value="${k}" ${d.kind === k ? 'checked' : ''}> ${l}</label>`).join('')}</fieldset>
    <div class="actions"><button class="btn main">Guardar</button></div></form>`);
}

function pickSheet() {
  const d = state.docs.find(x => x.id === ui.doc), found = parseExercises(docText(d));
  const anyDay = found.some(f => f.day !== null);
  openSheet(`<form data-form="pick" novalidate><h2>Agregar a mi rutina</h2>
    <p class="small muted">Desmarca los que no quieras. Después puedes editarlos en Plan › Rutina.</p>
    <div class="picks">${found.map((f, i) => `<label class="pick"><input type="checkbox" name="pick" value="${i}" checked>
      <span class="grow"><b>${esc(f.name)}</b><span class="small muted"> ${esc(f.target)}${f.day !== null ? ` · ${DAYS[f.day]}` : ''}</span></span></label>`).join('')}</div>
    <label><span class="lab">${anyDay ? 'Día para los que no dicen día' : 'Agregar al día'}</span><select name="day">${DAYS.map((n, i) =>
      `<option value="${i}" ${i === dow(today()) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <div class="actions"><button type="button" class="btn" data-a="close">Cancelar</button><button class="btn main">Agregar</button></div></form>`);
}

function routinesSheet() {
  const d = state.docs.find(x => x.id === ui.doc), t = parseRoutineTable(docText(d));
  openSheet(`<form data-form="routines" novalidate><h2>Agregar a mi semana</h2>
    <p class="small muted">Elige el día de cada rutina. Si un día ya tiene rutina, solo se cambia si la marcas.</p>
    ${t.blocks.map((b, i) => {
      const cur = b.day !== null ? state.plan[b.day] : null, busy = cur && cur.ex.length;
      return `<fieldset class="rblock"><label class="pick"><input type="checkbox" name="use" value="${i}" ${busy ? '' : 'checked'}>
        <span class="grow"><b>${esc(b.name)}</b><span class="small muted"> · ${plural(b.ex.length, 'ejercicio', 'ejercicios')}</span></span></label>
        <p class="small muted">${b.ex.map(e => `${esc(e.name)} ${esc(e.target)}`).join(' · ')}</p>
        <select name="day${i}" aria-label="Día para ${esc(b.name)}">${DAYS.map((n, j) => `<option value="${j}" ${j === b.day ? 'selected' : ''}>${n}${
          state.plan[j].ex.length ? ` (ya tiene ${esc(state.plan[j].name || 'rutina')})` : ''}</option>`).join('')}</select>
        ${busy ? `<p class="small warn">${DAYS[b.day]} ya tiene «${esc(cur.name || 'rutina')}». Si la marcas, se reemplaza; los ejercicios que coinciden conservan su historial.</p>` : ''}</fieldset>`;
    }).join('')}
    <p id="rerr" class="small error"></p>
    <div class="actions"><button type="button" class="btn" data-a="close">Cancelar</button><button class="btn main">Agregar</button></div></form>`);
}

// Pone una rutina en un día. Si ya había ejercicios, los que coinciden conservan su id (historial) y su peso.
function setDayRoutine(day, block) {
  const p = state.plan[day], old = [...p.ex];
  p.name = block.name;
  p.ex = block.ex.map(e => {
    const i = old.findIndex(o => sameExercise(o.name, e.name));
    const match = i >= 0 ? old.splice(i, 1)[0] : null;
    return { id: match ? match.id : newId(), name: e.name, weight: match ? match.weight : '', target: e.target, ref: match ? match.ref : '', machine: match ? match.machine || '' : '', setup: match ? match.setup || '' : '' };
  });
  return block.ex.length - old.length;
}

function viewPlan() {
  if (ui.doc) return viewDoc();
  const seg = `<div class="seg" role="group" aria-label="Sección del plan">
    <button data-a="planSeg" data-n="rutina" aria-pressed="${ui.planSeg === 'rutina'}">Rutina</button>
    <button data-a="planSeg" data-n="docs" aria-pressed="${ui.planSeg === 'docs'}">Dieta y documentos</button></div>`;
  if (ui.planSeg === 'docs' && ui.editDay === null) return `<header class="head"><h1>Plan</h1></header>${seg}${viewDocs()}`;
  if (ui.editDay === null) {
    return `<header class="head"><h1>Plan</h1></header>${seg}<p class="muted" style="margin-bottom:14px">Tu rutina se repite cada semana. Toca un día para editarlo.</p>
      <div class="card">${state.plan.map((p, i) => `<button class="item" data-a="editDay" data-i="${i}">
        <div class="grow"><h2>${DAYS[i]}${p.name ? `: ${esc(p.name)}` : ''}</h2>
        <p class="small muted">${p.ex.length ? plural(p.ex.length, 'ejercicio', 'ejercicios') : 'Sin ejercicios'}</p></div>
        <span class="muted" aria-hidden="true">›</span></button>`).join('')}</div>`;
  }
  const p = state.plan[ui.editDay];
  return `<header class="head"><button class="link" data-a="backPlan">‹ Plan</button><h1>${DAYS[ui.editDay]}</h1></header>
    <label><span class="lab">Nombre del entrenamiento</span>
    <input data-c="dayName" maxlength="40" placeholder="Por ejemplo: Push, Pierna" value="${esc(p.name)}"></label>
    <h2 class="title">Ejercicios</h2>
    ${p.ex.map((e, i) => `<div class="card row" style="gap:0"><button class="item grow" data-a="editEx" data-id="${esc(e.id)}">
      <div class="grow"><h2>${esc(e.name)}</h2><p class="small muted">${esc([e.target, e.weight].filter(Boolean).join(' · '))}</p></div></button>
      <button class="icon" data-a="move" data-i="${i}" data-n="-1" ${i ? '' : 'disabled'} aria-label="Subir ${esc(e.name)}">↑</button>
      <button class="icon" data-a="move" data-i="${i}" data-n="1" ${i < p.ex.length - 1 ? '' : 'disabled'} aria-label="Bajar ${esc(e.name)}">↓</button></div>`).join('')
      || '<p class="muted" style="margin-bottom:14px">Todavía no hay ejercicios este día.</p>'}
    <button class="btn main full" data-a="editEx">Agregar ejercicio</button>`;
}

function stepper(action, text, label) {
  return `<div class="step"><button data-a="${action}" data-n="-1" aria-label="Menos: ${label}">−</button>
    <output class="num">${text}</output><button data-a="${action}" data-n="1" aria-label="Más: ${label}">+</button></div>`;
}
function viewSettings() {
  const sw = (id, label, note) => `<div class="setting"><div class="grow"><h2>${label}</h2><p class="small muted">${note}</p></div>
    <button class="switch" role="switch" aria-checked="${state[id]}" aria-label="${label}" data-a="toggle" data-id="${id}"></button></div>`;
  return `<header class="head"><h1>Ajustes</h1></header>
    <div class="card"><div class="setting"><h2 class="grow">Descanso</h2>${stepper('restLen', clock(state.rest), 'descanso')}</div>
    ${native ? `${sw('sound', 'Sonido', 'Usa el volumen de alarma del celular')}${sw('vibrate', 'Vibración', 'Vibra al terminar el descanso')}`
      : sw('sound', 'Sonido', 'Suena con la app abierta. Durante el descanso la pantalla no se apaga.')}
    <button class="item" style="border-top:1px solid var(--line)" data-a="testRest"><div class="grow"><h2>Probar aviso</h2>
      <p class="small muted">${native ? 'Suena en 5 segundos. Bloquea la pantalla para comprobarlo.' : 'Suena en 5 segundos. Sube el volumen y quita el modo silencio.'}</p></div></button></div>
    <h2 class="title">Plan</h2>
    <div class="card"><div class="setting"><h2 class="grow">Semana actual</h2>${stepper('week', Math.max(1, weekOf(today())), 'semana')}</div></div>
    <p class="small muted">Cambia sola cada lunes.</p>
    ${native ? backupSettings() : webBackupSettings()}`;
}
// Versión web (iPhone): sin copia automática; el respaldo se comparte o se descarga como archivo.
function webBackupSettings() {
  return `<h2 class="title">Respaldo</h2>
    <p class="small muted" style="margin-bottom:10px">Tus entrenamientos están guardados en este celular. Mándate una copia de vez en cuando por WhatsApp o correo.</p>
    <div class="card"><button class="item" data-a="share"><div class="grow"><h2>Compartir respaldo</h2>
      <p class="small muted">${state.lastShare ? `Última vez: ${timeAgo(state.lastShare)}` : 'Por WhatsApp, correo u otra app'}</p></div></button>
    <button class="item" data-a="export"><h2>Guardar en un archivo</h2></button>
    <button class="item" data-a="import"><div class="grow"><h2>Restaurar respaldo</h2>
      <p class="small muted">Elige el archivo .json de un respaldo.</p></div></button></div>`;
}
const backupName = () => `entreno-${today()}.json`;
function downloadBackup() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
  a.download = backupName(); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function webShare() {
  const file = new File([JSON.stringify(state)], backupName(), { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Respaldo de Entreno' }); return true; }
    catch (e) { return e.name !== 'AbortError' ? (downloadBackup(), true) : false; }
  }
  downloadBackup(); return true;
}
function webImport() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.json,application/json';
  input.onchange = () => { const f = input.files[0]; if (f) f.text().then(window.onImport); };
  input.click();
}
function backupSettings() {
  const auto = backup.on
    ? `<div class="setting"><div class="grow"><h2>Copia automática</h2>
        <p class="small muted">En <b>${esc(backup.folder || 'la carpeta elegida')}</b>, archivo entreno-respaldo.json</p>
        <p class="small ${backup.error ? 'error' : 'muted'}">${esc(backup.error || (backup.last ? `Última copia: ${timeAgo(backup.last)}` : 'Se copia después de registrar una serie'))}</p></div></div>
      <button class="item" data-a="autoOn"><h2>Cambiar carpeta</h2></button>
      <button class="item" data-a="autoOff"><h2 class="error">Desactivar copia automática</h2></button>`
    : `<button class="item" data-a="autoOn"><div class="grow"><h2>Activar copia automática</h2>
        <p class="small muted">Elige o crea una carpeta, por ejemplo Documents/Entreno. La app la actualiza sola cada vez que registras algo.</p></div></button>`;
  return `<h2 class="title">Respaldo</h2>
    <p class="small muted" style="margin-bottom:10px">Tus entrenamientos están en este celular. Para no perderlos si cambias de celular, también mándate una copia por WhatsApp o correo.</p>
    <div class="card"><button class="item" data-a="share"><div class="grow"><h2>Compartir respaldo</h2>
      <p class="small muted">${state.lastShare ? `Última vez: ${timeAgo(state.lastShare)}` : 'Por WhatsApp, correo u otra app'}</p></div></button>
    ${auto}</div>
    <div class="card"><button class="item" data-a="export"><h2>Guardar en un archivo</h2></button>
    <button class="item" data-a="import"><div class="grow"><h2>Restaurar respaldo</h2>
      <p class="small muted">También puedes abrir el archivo desde WhatsApp o el correo y elegir Entreno.</p></div></button></div>`;
}

// ---------- Ventanas ----------
let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3000);
}
const sheet = $('#sheet');
function openSheet(html) { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); }
let onConfirm = null;
function ask(title, text, button, fn) {
  onConfirm = fn;
  openSheet(`<h2>${title}</h2><p class="muted" style="margin-top:8px">${text}</p>
    <div class="actions"><button class="btn" data-a="close">Cancelar</button><button class="btn danger" data-a="confirm">${button}</button></div>`);
}
function exSheet(id) {
  const e = state.plan[ui.editDay].ex.find(x => x.id === id) || { name: '', weight: '', target: '', machine: '', setup: '' };
  openSheet(`<form data-id="${esc(id || '')}" novalidate><h2>${id ? 'Editar ejercicio' : 'Nuevo ejercicio'}</h2>
    <label><span class="lab">Nombre</span><input name="name" maxlength="120" value="${esc(e.name)}"></label>
    <label><span class="lab">Series y repeticiones</span><input name="target" maxlength="120" autocapitalize="off" placeholder="3x15 o 5x8a10" value="${esc(e.target)}"></label>
    <p id="preview" class="small muted"></p>
    <label><span class="lab">Peso (opcional)</span><input name="weight" maxlength="120" value="${esc(e.weight)}"></label>
    <label><span class="lab">Máquina (opcional)</span><input name="machine" maxlength="80" placeholder="Por ejemplo: Hammer Strength, polea 2" value="${esc(e.machine || '')}"></label>
    <label><span class="lab">Ajustes de la máquina (opcional)</span><textarea name="setup" maxlength="160" rows="2" placeholder="Por ejemplo: asiento 4, rodillo 2">${esc(e.setup || '')}</textarea></label>
    <div class="actions"><button type="button" class="btn" data-a="close">Cancelar</button><button class="btn main">Guardar</button></div>
    ${id ? `<button type="button" class="link danger" data-a="delEx" data-id="${esc(id)}">Quitar de la rutina</button>` : ''}</form>`);
  preview();
}
function preview() {
  const f = sheet.querySelector('form'), p = $('#preview');
  if (!f || !p) return;
  const t = parseTarget(f.target.value);
  p.classList.remove('error');
  p.textContent = t ? `${plural(t.length, 'serie', 'series')}: ${t.map(range).join(', ')}`
    : 'Escribe series x repeticiones. Si cambian entre series, sepáralas con coma: 1x6a8, 1x8, 1x8a12';
}
let firstWeek = 1;
function welcome() {
  openSheet(`<h2>¿En qué semana del plan vas?</h2><p class="muted" style="margin:8px 0 18px">La app cambiará el número cada lunes. Puedes corregirlo en Ajustes.</p>
    ${stepper('firstWeek', firstWeek, 'semana')}
    <div class="actions"><button class="btn main" data-a="begin">Empezar</button></div>`);
}

// ---------- Acciones ----------
const curDate = () => ui.date || today();
const actions = {
  tab(d) {
    if (d.id === 'hoy') { ui.date = null; ui.openEx = undefined; }
    if (d.id === 'rutina') { ui.editDay = null; ui.doc = null; }
    if (d.id === 'resumen') ui.sum = null;
    ui.tab = d.id; draw();
  },
  openEx(d, el) { ui.openEx = el.getAttribute('aria-expanded') === 'true' ? null : d.id; draw(); },
  goEx(d) {
    ui.openEx = d.id; draw();
    const el = document.querySelector('.exhead[aria-expanded=true]');
    if (el) el.scrollIntoView({ block: 'start' });
  },
  openSet(d) { const s = `${d.id}:${d.i}`; ui.openSet = ui.openSet === s ? null : s; draw(); },
  setDone(d) {
    const k = curDate(), i = +d.i;
    if (k > today()) return;
    const list = changeEntry(k, d.id, e => {
      if (e.sets[i]) return;
      const t = parseTarget(e.target), goal = t[i] || t[t.length - 1];
      const prev = e.sets.slice(0, i).filter(Boolean).pop();
      e.sets[i] = { reps: goal.max, rir: null, weight: prev ? prev.weight : e.weight };
    });
    if (!list) return;
    ui.openEx = d.id; ui.openSet = `${d.id}:${d.i}`;
    if (k === today()) {
      const nx = nextUp(list, d.id);
      if (nx) startRest(nx.text, `${k}:${d.id}:${d.i}`); else stopRest();
    }
    draw();
  },
  setUndo(d) {
    const k = curDate();
    ask('¿Borrar esta serie?', 'Se borran sus repeticiones, RIR y peso.', 'Borrar', () => {
      ui.openEx = d.id;
      changeEntry(k, d.id, e => {
        // Las series extra se quitan; las del plan vuelven a quedar pendientes.
        if (+d.i >= parseTarget(e.target).length) e.sets.splice(+d.i, 1); else e.sets[+d.i] = null;
      });
      ui.openSet = null;
      if (state.timer && state.timer.key === `${k}:${d.id}:${d.i}`) stopRest();
    });
  },
  addSet(d) { ui.openEx = d.id; changeEntry(curDate(), d.id, e => { if (e.sets.length < 30) e.sets.push(null); }); draw(); },
  reps(d) { changeEntry(curDate(), d.id, e => { const s = e.sets[+d.i]; s.reps = clamp(s.reps + +d.n, 0, 999); }); draw(); },
  rir(d) { ui.openSet = null; ui.openEx = d.id; changeEntry(curDate(), d.id, e => { e.sets[+d.i].rir = +d.n; }); draw(); },

  restManual() {
    const e = entries(today()).find(x => x.sets.includes(null));
    startRest(e ? `Serie ${e.sets.indexOf(null) + 1} de ${e.name}` : 'Siguiente serie');
  },
  restMore() {
    const t = state.timer;
    if (!t || t.end <= Date.now()) return;
    t.end += 15000; t.total += 15;
    save(); syncRest(); drawRest();
  },
  restStop() { stopRest(); },
  testRest() {
    state.timer = { end: Date.now() + 5000, total: 5, next: 'Prueba de aviso', key: '', beeped: false };
    save(); syncRest(); drawRest();
  },

  month(d) {
    const [y, m] = ui.month.split('-').map(Number);
    ui.month = keyOf(new Date(y, m - 1 + +d.n, 1, 12)).slice(0, 7);
    ui.sel = ui.month === today().slice(0, 7) ? today() : `${ui.month}-01`;
    draw();
  },
  pick(d) { ui.sel = d.k; ui.month = d.k.slice(0, 7); draw(); },
  openDay(d) { ui.from = ui.tab === 'resumen' ? 'resumen' : 'cal'; ui.date = d.k === today() ? null : d.k; ui.openEx = undefined; ui.openSet = null; ui.tab = 'hoy'; draw(); },
  backCal() { ui.tab = ui.from; ui.date = null; draw(); },
  summary(d) { ui.sum = d.k; ui.tab = 'resumen'; draw(); },
  sumMove(d) {
    const dates = sessionDates(), k = dates[dates.indexOf(sumDate()) + +d.n];
    if (k) { ui.sum = k; draw(); }
  },

  editDay(d) { ui.tab = 'rutina'; ui.editDay = +d.i; draw(); },
  backPlan() { ui.editDay = null; draw(); },
  planSeg(d) { ui.planSeg = d.n; draw(); },
  pickPdf() { native.pickPdf(); },
  openDoc(d) { ui.tab = 'rutina'; ui.editDay = null; ui.planSeg = 'docs'; ui.doc = d.id; ui.docMode = null; draw(); },
  closeDoc() { ui.doc = null; draw(); },
  docMode(d) { ui.docMode = d.n; draw(); },
  editDoc(d) { docSheet(state.docs.find(x => x.id === d.id), false); },
  pickFound() { pickSheet(); },
  pickRoutines() { routinesSheet(); },
  moveDay(d) { moveSheet(d.k); },
  doShift(d) {
    const plan = shiftPlan(d.k);
    if (!plan || !canMoveFrom(d.k)) return;
    for (const x of [...plan].reverse()) setMove(x.to, x.idx);
    setMove(d.k, -1);
    save(); sheet.close(); draw();
    toast(`Listo: ${plan.map(x => `${routineLabel(x.idx)} el ${shortDate(x.to)}`).join(', ')}`);
  },
  unmove(d) {
    ask('¿Volver a lo normal?', `El ${shortDate(d.k)} vuelve a tocar ${esc(routineLabel(dow(d.k)).toLowerCase())}. Los demás días no cambian.`, 'Volver', () => {
      delete state.moves[d.k]; save();
    });
  },
  sumSeg(d) { ui.sumSeg = d.n; draw(); },
  metric(d) { ui.metric = d.id; ui.point = null; draw(); },
  point(d) { ui.point = d.id; draw(); },
  bodyAdd() { bodySheet(null); },
  bodyEdit(d) { bodySheet(d.id); },
  bodyDel(d) {
    ask('¿Borrar esta medición?', 'Se borran todas las medidas de esa fecha.', 'Borrar', () => {
      state.body = state.body.filter(b => b.id !== d.id); save();
    });
  },
  dietWeek(d) { const doc = state.docs.find(x => x.id === ui.doc); if (doc) { doc.sel = +d.n; save(); draw(); } },
  delDoc(d) {
    ask('¿Eliminar este documento?', 'Se borra de la app. Los ejercicios que ya agregaste a tu rutina se quedan.', 'Eliminar', () => {
      if (native) native.deletePdf(d.id);
      state.docs = state.docs.filter(x => x.id !== d.id); ui.doc = null; save();
    });
  },
  editEx(d) { exSheet(d.id); },
  move(d) {
    const ex = state.plan[ui.editDay].ex, i = +d.i, j = i + +d.n;
    if (j < 0 || j >= ex.length) return;
    [ex[i], ex[j]] = [ex[j], ex[i]]; save(); draw();
  },
  photoTake(d) { if (native) native.pickPhoto(d.id, d.n === '1'); else browserPhoto(d.id); },
  photoView(d) {
    const src = photoSrc(state.photos[d.id]);
    if (src) openSheet(`<div class="photo-full"><img src="${src}" alt="Foto de la máquina">
      <button class="btn full" data-a="close">Cerrar</button></div>`);
  },
  photoDel(d) {
    ask('¿Quitar la foto?', 'Se borrará la foto de esta máquina.', 'Quitar', () => { dropPhoto(d.id); save(); });
  },
  delEx(d) {
    ask('¿Quitar este ejercicio?', 'Ya no aparecerá en la rutina. Lo que registraste antes se conserva.', 'Quitar', () => {
      const p = state.plan[ui.editDay];
      p.ex = p.ex.filter(e => e.id !== d.id); save();
    });
  },

  restLen(d) { state.rest = clamp(state.rest + 15 * +d.n, 15, 600); save(); draw(); },
  toggle(d) { state[d.id] = !state[d.id]; save(); if (state.timer && state.timer.end > Date.now()) syncRest(); draw(); },
  week(d) {
    state.weekNum = clamp(Math.max(1, weekOf(today())) + +d.n, 1, 999);
    state.weekAnchor = mondayOf(today()); save(); draw();
  },
  firstWeek(d) { firstWeek = clamp(firstWeek + +d.n, 1, 999); welcome(); },
  begin() {
    state.weekNum = firstWeek; state.weekAnchor = mondayOf(today()); state.onboarded = true;
    save(); sheet.close(); draw();
    if (native) native.askNotifications();
  },
  export() { save(); if (blockedSave) return; if (native) native.exportData(backupName()); else downloadBackup(); },
  import() { if (native) native.importData(); else webImport(); },
  share() {
    if (blockedSave) return;
    if (native) { state.lastShare = Date.now(); save(); native.shareData(backupName()); draw(); return; }
    webShare().then(done => { if (done) { state.lastShare = Date.now(); save(); draw(); } });
  },
  snoozeShare() { state.shareSnooze = Date.now() + 3 * DAY_MS; save(); draw(); },
  autoOn() { native.chooseBackupFolder(); },
  autoOff() {
    ask('¿Desactivar la copia automática?', 'El archivo que ya está en la carpeta no se borra, pero dejará de actualizarse.', 'Desactivar', () => {
      native.stopAutoBackup(); readBackup();
    });
  },
  close() { sheet.close(); },
  confirm() { const fn = onConfirm; onConfirm = null; sheet.close(); if (fn) fn(); draw(); },
};

document.addEventListener('click', ev => {
  if (!native && !audio && window.AudioContext) audio = new AudioContext();
  if (audio && audio.state === 'suspended') audio.resume();
  const el = ev.target.closest('[data-a]');
  if (el && !el.disabled) actions[el.dataset.a](el.dataset, el);
});
document.addEventListener('change', ev => {
  const el = ev.target, d = el.dataset;
  if (d.c === 'dayName') { state.plan[ui.editDay].name = el.value.trim(); save(); }
  if (d.c === 'gym') { const v = el.value.trim().slice(0, 60); if (v) state.gyms[d.k] = v; else delete state.gyms[d.k]; save(); }
  if (d.c === 'machine') { setMachine(curDate(), d.id, 'machine', el.value.trim().slice(0, 80)); draw(); }
  if (d.c === 'setup') setMachine(curDate(), d.id, 'setup', el.value.trim().slice(0, 160));
  if (d.c === 'weight') changeEntry(curDate(), d.id, e => { if (e.sets[+d.i]) e.sets[+d.i].weight = el.value.trim(); });
});
sheet.addEventListener('input', preview);
sheet.addEventListener('cancel', ev => { if (!state.onboarded) ev.preventDefault(); });
sheet.addEventListener('submit', ev => {
  ev.preventDefault();
  const f = ev.target, val = n => f.elements[n].value.trim();
  if (f.dataset.form === 'doc') {
    const d = state.docs.find(x => x.id === f.dataset.id);
    if (d) { d.name = val('name') || d.name; d.kind = f.elements.kind.value || d.kind; save(); }
    sheet.close(); draw(); return;
  }
  if (f.dataset.form === 'move') {
    const k = f.dataset.k, t = f.elements.to.value;
    if (!canMoveFrom(k) || !t || t < today() || state.sessions[t]) { sheet.close(); return; }
    // Se intercambian: lo que tocaba en el día nuevo pasa al día original (o queda libre).
    const a = routineIdx(k), b = planOf(t).ex.length ? routineIdx(t) : -1;
    setMove(t, a); setMove(k, b);
    save(); sheet.close(); draw();
    toast(`${routineLabel(a)} ahora es el ${shortDate(t)}`);
    return;
  }
  if (f.dataset.form === 'body') {
    const err = t => { $('#berr').textContent = t; };
    const date = val('date');
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > today()) return err('Elige una fecha que no sea futura.');
    const entry = { id: f.dataset.id || newId(), date, note: val('note') };
    for (const m of METRICS) {
      const raw = val(m.key).replace(',', '.');
      if (!raw) { entry[m.key] = null; continue; }
      const n = Number(raw);
      if (!Number.isFinite(n) || n < m.min || n > m.max) return err(`Revisa ${m.label.toLowerCase()}: debe estar entre ${m.min} y ${m.max} ${m.unit}.`);
      entry[m.key] = Math.round(n * 10) / 10;
    }
    if (METRICS.every(m => entry[m.key] === null)) return err('Escribe al menos una medida.');
    state.body = state.body.filter(b => b.id !== entry.id).concat(entry);
    ui.point = entry.id; save(); sheet.close(); draw();
    return;
  }
  if (f.dataset.form === 'routines') {
    const d = state.docs.find(x => x.id === ui.doc), t = d && parseRoutineTable(docText(d));
    if (!t) { sheet.close(); return; }
    const chosen = [...f.querySelectorAll('[name=use]:checked')].map(x => ({ block: t.blocks[+x.value], day: +f.elements['day' + x.value].value }));
    const days = chosen.map(c => c.day);
    if (!chosen.length) { $('#rerr').textContent = 'Marca al menos una rutina.'; return; }
    if (new Set(days).size !== days.length) { $('#rerr').textContent = 'Elegiste el mismo día para dos rutinas.'; return; }
    for (const c of chosen) setDayRoutine(c.day, c.block);
    save(); sheet.close(); ui.doc = null; ui.planSeg = 'rutina'; draw();
    toast(`${plural(chosen.length, 'día actualizado', 'días actualizados')}: ${chosen.map(c => DAYS[c.day]).join(', ')}`);
    return;
  }
  if (f.dataset.form === 'pick') {
    const d = state.docs.find(x => x.id === ui.doc), found = d ? parseExercises(docText(d)) : [];
    const picked = [...f.querySelectorAll('[name=pick]:checked')].map(x => found[+x.value]).filter(Boolean);
    let added = 0;
    for (const e of picked) {
      const day = state.plan[e.day !== null ? e.day : +f.elements.day.value];
      if (day.ex.some(x => x.name.toLowerCase() === e.name.toLowerCase())) continue;
      day.ex.push({ id: newId(), name: e.name, weight: '', target: e.target, ref: '', machine: '', setup: '' }); added++;
    }
    save(); sheet.close(); draw();
    toast(added ? `${plural(added, 'ejercicio agregado', 'ejercicios agregados')} a tu rutina` : 'Esos ejercicios ya estaban en tu rutina');
    return;
  }
  const p = $('#preview');
  const problem = !val('name') ? 'Escribe el nombre del ejercicio.'
    : !parseTarget(val('target')) ? 'Revisa las series. Ejemplos: 3x15, 5x8a10 o 1x6a8, 1x8 (máximo 20 series).' : '';
  if (problem) { p.textContent = problem; p.classList.add('error'); return; }
  const data = { name: val('name'), target: val('target'), weight: val('weight'), machine: val('machine').slice(0, 80), setup: val('setup').slice(0, 160) };
  const ex = state.plan[ui.editDay].ex, old = ex.find(e => e.id === f.dataset.id);
  if (old) Object.assign(old, data); else ex.push({ id: newId(), ref: '', ...data });
  save(); sheet.close(); draw();
});

// ---------- Llamadas desde Android ----------
window.onBack = () => {
  if (sheet.open) { if (!state.onboarded) return false; sheet.close(); return true; }
  if (ui.tab === 'rutina' && ui.doc) { actions.closeDoc(); return true; }
  if (ui.tab === 'rutina' && ui.editDay !== null) { actions.backPlan(); return true; }
  if (ui.tab === 'hoy' && ui.date) { actions.backCal(); return true; }
  if (ui.tab !== 'hoy') { actions.tab({ id: 'hoy' }); return true; }
  return false;
};
let lastDay = today();
window.onAppResume = () => {
  // Solo redibuja si cambió el día, para no perder lo que se esté escribiendo.
  if (today() !== lastDay) { lastDay = today(); draw(); } else drawRest();
};
window.onPdf = json => {
  let m;
  try { m = JSON.parse(json); } catch (e) { return window.onPdfError(); }
  const text = (m.text || []).join('\n');
  const kind = /desayuno|colaci[oó]n|cena|kcal|calor[ií]as|porci[oó]n|equival/i.test(text) ? 'dieta'
    : parseRoutineTable(text) || parseExercises(text).length ? 'rutina' : 'otro';
  const doc = normalize({ ...state, docs: [{ id: m.id, name: m.name, kind, added: Date.now(), pages: m.pages, text: m.text, textRead: m.textRead }] }).docs[0];
  if (!doc) return window.onPdfError();
  state.docs.push(doc); save();
  ui.tab = 'rutina'; ui.planSeg = 'docs'; ui.editDay = null; ui.doc = doc.id; ui.docMode = null; draw();
  docSheet(doc, true);
};
window.onPhoto = (id, name) => {
  if (state.photos[id] && state.photos[id] !== name) dropPhoto(id);
  state.photos[id] = name;
  save(); draw(); toast('Foto guardada');
};
window.onPhotoError = () => toast('No se pudo guardar la foto. Intenta de nuevo.');
window.onPdfError = () => toast('No se pudo leer ese PDF. Puede estar dañado o tener contraseña.');
window.onBackupInfo = () => { readBackup(); if (ui.tab === 'ajustes' && !sheet.open) draw(); };
window.onImport = text => {
  let data;
  try { data = normalize(JSON.parse(text)); } catch (e) { return toast('Ese archivo no es un respaldo de Entreno'); }
  ask('¿Restaurar este respaldo?', `Reemplaza la rutina y los registros de este celular. El respaldo tiene ${plural(Object.keys(data.sessions).length, 'entrenamiento', 'entrenamientos')}.`,
    'Restaurar', () => {
      if (native) native.cancelRest();
      blockedSave = false;
      state = { ...data, timer: null, onboarded: true };
      Object.assign(ui, { openEx: undefined, openSet: null, editDay: null, date: null, sum: null });
      save(); toast('Respaldo restaurado');
    });
};

draw();
if (blockedSave) toast('No se pudieron leer los datos guardados. Restaura un respaldo en Ajustes.');
else if (!state.onboarded) welcome();
setInterval(drawRest, 250);
if (!native) {
  loadWebPhotos();
  // Pide al navegador que no borre los datos si le falta espacio.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
}
