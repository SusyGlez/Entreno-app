'use strict';
// ---------- Utilidades ----------
const $ = s => document.querySelector(s);
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const copy = o => JSON.parse(JSON.stringify(o));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const CARDIO_ROUNDS = 20, CARDIO_STEPS = 6;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ---------- Idioma ----------
// Cada texto se escribe en los dos idiomas: T('español', 'English').
// 'auto' sigue el idioma del celular: español si está en español, inglés en cualquier otro caso.
let LANG = 'es';
const T = (es, en) => LANG === 'en' ? en : es;
const deviceLang = () => /^es\b/i.test(navigator.language || 'es') ? 'es' : 'en';
let DAYS, MONTHS;
function applyLang(pref) {
  LANG = pref === 'es' || pref === 'en' ? pref : deviceLang();
  DAYS = T(['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'],
    ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
  MONTHS = T(['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);
  document.documentElement.lang = LANG;
  const rest = document.getElementById('rest'), tabs = document.getElementById('tabs');
  if (rest) rest.setAttribute('aria-label', T('Descanso', 'Rest'));
  if (tabs) tabs.setAttribute('aria-label', T('Secciones', 'Sections'));
}
applyLang('auto');
// Día de la semana dentro de una frase: "el lunes" / "on Monday".
const dayIn = i => T(DAYS[i].toLowerCase(), DAYS[i]);

// Las fechas se guardan como AAAA-MM-DD en hora local.
const keyOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const today = () => keyOf(new Date());
const addDays = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); };
const dow = k => (dateOf(k).getDay() + 6) % 7; // 0 = lunes
const mondayOf = k => addDays(k, -dow(k));
const shortDate = k => {
  const d = dateOf(k), wd = DAYS[dow(k)].slice(0, 3), mo = MONTHS[d.getMonth()].slice(0, 3);
  return T(`${wd.toLowerCase()} ${d.getDate()} ${mo}`, `${wd} ${mo} ${d.getDate()}`);
};
const longDate = k => { const d = dateOf(k); return T(`${DAYS[dow(k)]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`, `${DAYS[dow(k)]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`); };
const withYear = (text, k) => T(`${text} ${dateOf(k).getFullYear()}`, `${text}, ${dateOf(k).getFullYear()}`);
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
const rirText = r => `${r}`;
const rirCls = r => `b${Math.min(r, 5)}`;
// "5x8a10" se muestra "5x8–10" en los dos idiomas.
const targetText = t => String(t || '').replace(/(\d)\s*(?:a|-|–)\s*(\d)/gi, '$1–$2');
// Separa el objetivo en series, repeticiones y máximo. Si las series no son todas iguales, complex = true.
function splitTarget(text) {
  const t = parseTarget(text);
  if (!t) return { sets: '', min: '', max: '', complex: false };
  return { sets: t.length, min: t[0].min, max: t[0].max > t[0].min ? t[0].max : '', complex: t.some(s => s.min !== t[0].min || s.max !== t[0].max) };
}
// Separa el peso del plan en número y unidad: "25 lbs" → { num: '25', unit: 'lbs', simple: true }.
function splitWeight(w) {
  const m = String(w || '').trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilos?|lb|lbs|libras?)?$/i);
  if (m) return { num: m[1].replace(',', '.'), unit: m[2] ? (/^l/i.test(m[2]) ? 'lbs' : 'kg') : defaultUnit(), simple: true };
  const x = weightOf(w);
  if (!x) return { num: '', unit: defaultUnit(), simple: !String(w || '').trim() };
  return x.lb !== null ? { num: String(x.lb), unit: 'lbs', simple: false } : { num: String(x.kg), unit: 'kg', simple: false };
}
const defaultUnit = () => state.plan.some(d => d.ex.some(x => /\d\s*(lb|libra)/i.test(x.weight))) ? 'lbs' : 'kg';
// Un día está terminado cuando se hicieron todas las series y, si se usa RIR, todas lo tienen.
function finished(k) {
  const list = entries(k), p = progress(k);
  return p.total > 0 && p.done === p.total && (!state.useRir || list.every(e => e.sets.every(s => !s || s.rir !== null)));
}

// ---------- Datos ----------
function seed() {
  return {
    v: 1, onboarded: false, weekNum: 1, weekAnchor: mondayOf(today()),
    lang: 'auto', useRir: true, rest: 90, sound: true, vibrate: true, timer: null, sessions: {}, lastShare: 0, shareSnooze: 0, docs: [], body: [], moves: {}, gyms: {}, photos: {},
    cardio: [], cardioLog: {}, run: null,
    plan: DAYS.map(() => ({ name: '', ex: [] })),
  };
}

// Las mismas que mide el nutriólogo cada mes.
const METRICS = [
  { key: 'peso', get label() { return T('Peso', 'Weight'); }, unit: 'kg', min: 20, max: 400 },
  { key: 'grasa', get label() { return T('Grasa', 'Body fat'); }, unit: '%', min: 1, max: 80 },
  { key: 'musculo', get label() { return T('Masa muscular', 'Muscle mass'); }, unit: 'kg', min: 5, max: 200 },
  { key: 'brazo', get label() { return T('Brazo contraído', 'Flexed arm'); }, unit: 'cm', min: 10, max: 100 },
  { key: 'muslo', get label() { return T('Muslo medio', 'Mid thigh'); }, unit: 'cm', min: 10, max: 150 },
];

// Rutinas de cardio, lo que se hizo cada día y el cardio en curso.
function cleanCardio(d, str, int, isDate) {
  const steps = a => (Array.isArray(a) ? a : []).slice(0, CARDIO_STEPS).filter(x => x && str(x.name, 40).trim() && Number.isInteger(x.sec) && x.sec >= 5)
    .map(x => ({ name: str(x.name, 40).trim(), sec: clamp(x.sec, 5, 5999) }));
  const cardio = (Array.isArray(d.cardio) ? d.cardio : []).slice(0, 50).filter(c => c && str(c.name, 60).trim())
    .map(c => ({ id: str(c.id, 40) || newId(), name: str(c.name, 60).trim(), rounds: int(c.rounds, 1, CARDIO_ROUNDS, 1), steps: steps(c.steps) }))
    .filter(c => c.steps.length);
  const cardioLog = Object.fromEntries(Object.entries(d.cardioLog && typeof d.cardioLog === 'object' ? d.cardioLog : {})
    .filter(([k, v]) => isDate(k) && Array.isArray(v))
    .map(([k, v]) => [k, v.slice(0, 30).filter(x => x && str(x.name, 60)).map(x => ({
      name: str(x.name, 60), rounds: int(x.rounds, 0, CARDIO_ROUNDS, 0), total: int(x.total, 1, CARDIO_ROUNDS, 1),
      sec: int(x.sec, 0, 86400, 0), plan: str(x.plan, 300) }))])
    .filter(([, v]) => v.length));
  const x = d.run, st = x && steps(x.steps);
  const run = x && st.length && str(x.name, 60) && Number.isFinite(x.start) && (x.paused === null || Number.isFinite(x.paused))
    ? { name: str(x.name, 60), rounds: int(x.rounds, 1, CARDIO_ROUNDS, 1), steps: st, start: x.start, paused: x.paused, beeped: int(x.beeped, 0, 999, 0) } : null;
  return { cardio, cardioLog, run };
}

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
          reps: int(x.reps, 0, 999, 0), rir: x.rir === null ? null : int(x.rir, 0, 30, null), weight: str(x.weight),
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
    lang: ['es', 'en'].includes(d.lang) ? d.lang : 'auto',
    useRir: d.useRir !== false,
    rest: int(d.rest, 15, 600, 90), sound: d.sound !== false, vibrate: d.vibrate !== false,
    lastShare: Number.isFinite(d.lastShare) ? d.lastShare : 0, shareSnooze: Number.isFinite(d.shareSnooze) ? d.shareSnooze : 0,
    timer: t && Number.isFinite(t.end) && Number.isFinite(t.total)
      ? { end: t.end, total: t.total, next: str(t.next, 200), key: str(t.key, 100), beeped: !!t.beeped } : null,
    docs: (Array.isArray(d.docs) ? d.docs : []).slice(0, 50).filter(x => x && /^d\d{1,16}$/.test(x.id)).map(x => ({
      id: x.id, name: str(x.name) || T('Documento', 'Document'), kind: ['dieta', 'rutina', 'otro'].includes(x.kind) ? x.kind : 'otro',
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
    ...cleanCardio(d, str, int, isDate),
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
applyLang(state.lang);
pruneMoves();
prunePhotos();
const ui = { sumSeg: 'train', metric: 'peso', point: null, planSeg: 'rutina', doc: null, docMode: null, tab: 'hoy', date: null, openEx: undefined, openSet: null, editDay: null, sel: null, month: null, sum: null, from: 'cal', scroll: {}, draft: {}, cmp: null };

function load() {
  const raw = native ? native.load() : localStorage.getItem('entreno');
  if (!raw) return seed();
  try { return normalize(JSON.parse(raw)); } catch (e) { blockedSave = true; return seed(); }
}
function save() {
  if (blockedSave) return toast(T('No se guardó: hay datos anteriores que no se pudieron leer', 'Not saved: there is earlier data that could not be read'));
  const json = JSON.stringify(state);
  let ok = true;
  if (native) ok = native.save(json);
  else try { localStorage.setItem('entreno', json); } catch (e) { ok = false; }
  if (!ok) toast(T('No se pudo guardar. Revisa el espacio del celular.', 'Could not save. Check your phone’s storage.'));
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
  return k === today() ? T(`hoy a las ${hm}`, `today at ${hm}`) : k === addDays(today(), -1) ? T(`ayer a las ${hm}`, `yesterday at ${hm}`)
    : T(`${shortDate(k)} a las ${hm}`, `${shortDate(k)} at ${hm}`);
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
const weekLabel = k => weekOf(k) > 0 ? T(`Semana ${weekOf(k)}`, `Week ${weekOf(k)}`) : '';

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
const routineLabel = idx => idx < 0 ? T('Descanso', 'Rest day') : state.plan[idx].name || T(`Rutina del ${DAYS[idx].toLowerCase()}`, `${DAYS[idx]} routine`);

function moveSheet(k) {
  const name = nameOf(k), shift = shiftPlan(k);
  const targets = [];
  for (let i = 0; i <= 14; i++) {
    const t = addDays(today(), i);
    if (t !== k && !state.sessions[t]) targets.push(t);
  }
  openSheet(`<form data-form="move" data-k="${k}" novalidate><h2>${T(`Cambiar «${esc(name)}» de día`, `Move “${esc(name)}” to another day`)}</h2>
    <p class="small muted">${T('Solo cambia esta semana. Tu rutina semanal no se modifica.', 'Only this week changes. Your weekly routine stays the same.')}</p>
    <section class="rblock"><h3>${T('Recorrer un día', 'Push back one day')}</h3>
    ${shift ? `<ul class="list small">${shift.map(x => `<li>${esc(routineLabel(x.idx))}: ${shortDate(x.from)} → <b>${shortDate(x.to)}</b></li>`).join('')}</ul>
      <p class="small muted">${T(`${shortDate(k)} queda libre.`, `${shortDate(k)} becomes free.`)}</p>
      <button type="button" class="btn main full" data-a="doShift" data-k="${k}">${T('Recorrer', 'Push back')}</button>`
    : `<p class="small muted">${T('No se puede: no hay un día libre en la próxima semana o un día siguiente ya tiene series registradas.',
      'Not possible: there is no free day in the next week, or a later day already has logged sets.')}</p>`}</section>
    <section class="rblock"><h3>${T('Mover a otro día', 'Move to another day')}</h3>
    <select name="to" aria-label="${T('Nuevo día', 'New day')}">${targets.map(t => `<option value="${t}">${shortDate(t)}${t === today() ? T(' (hoy)', ' (today)') : ''} · ${
      planOf(t).ex.length ? `${esc(nameOf(t))} ${T('(se intercambian)', '(swap)')}` : T('libre', 'free')}</option>`).join('')}</select>
    <button class="btn full">${T('Mover', 'Move')}</button></section>
    <div class="actions"><button type="button" class="btn" data-a="close">${T('Cancelar', 'Cancel')}</button></div></form>`);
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
const nameOf = k => (state.sessions[k] && state.sessions[k].name) || planOf(k).name || (entries(k).length ? T('Entrenamiento', 'Workout') : '');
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
    return `${T('Última vez', 'Last time')}, ${shortDate(d)}: ${reps}${weights ? `. ${weights}` : ''}`;
  }
  return e.ref ? `${T('En tus notas', 'In your notes')}: ${e.ref}` : '';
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
function compareEx(e, k, withDate) {
  const other = withDate && state.sessions[withDate] && state.sessions[withDate].ex.find(x => x.id === e.id && x.sets.some(Boolean));
  const prev = withDate ? (other ? { date: withDate, ex: other } : null) : prevSession(e, k);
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
  get peso() { return ['up', T('Subió peso', 'More weight')]; },
  get reps() { return ['up', T('Más repeticiones', 'More reps')]; },
  get facil() { return ['up', T('Igual, pero con más reserva', 'Same, but with more in reserve')]; },
  get igual() { return ['same', T('Igual que la vez anterior', 'Same as last time')]; },
  get dificil() { return ['down', T('Igual, pero costó más', 'Same, but it was harder')]; },
  get menosReps() { return ['down', T('Menos repeticiones', 'Fewer reps')]; },
  get menosPeso() { return ['down', T('Bajó peso', 'Less weight')]; },
};
function verdictText(c) {
  const extra = [c.dW ? fmtW(c.w) : '', c.dR ? `${fmtN(c.dR)} reps` : '',
    c.dS ? `${c.dS > 0 ? '+' : '−'}${plural(Math.abs(c.dS), T('serie', 'set'), T('series', 'sets'))}` : ''].filter(Boolean).join(', ');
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
const setOf = e => T(`Serie ${e.sets.indexOf(null) + 1} de ${e.name}`, `Set ${e.sets.indexOf(null) + 1} of ${e.name}`);
function nextUp(list, id) {
  // Primero lo que falta del ejercicio actual y después el resto, en orden.
  const i = list.findIndex(e => e.id === id);
  const order = [list[i], ...list.slice(i + 1), ...list.slice(0, i)].filter(Boolean);
  const e = order.find(x => x.sets.includes(null));
  return e ? { id: e.id, text: setOf(e) } : null;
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
  const ra = !t && state.run && ui.tab !== 'cardio' ? runAt(state.run) : null;
  const idle = !t && !ra && ui.restIdle;
  const mode = t ? (left > 0 ? 'run:' + t.next : 'over:' + t.next) : ra ? `cardio:${ra.i}:${!!state.run.paused}` : idle ? 'idle:' + state.rest : '';
  if (mode !== restMode) {
    restMode = mode;
    box.hidden = !t && !idle && !ra;
    box.classList.toggle('over', !!t && left <= 0);
    box.classList.toggle('idle', idle || !!ra);
    if (ra && ra.phase) box.innerHTML = `<button class="btn full cardiobar" data-a="tab" data-id="cardio"><span class="grow">${esc(ra.phase.name)} · ${T('serie', 'set')} ${ra.phase.round + 1}/${state.run.rounds}${state.run.paused ? T(' · en pausa', ' · paused') : ''}</span>
      <b class="num"></b></button>`;
    if (idle) box.innerHTML = `<button class="btn full restgo" data-a="restManual">${T('Iniciar descanso', 'Start rest')} · <span class="num">${clock(state.rest)}</span></button>`;
    if (t) {
      box.innerHTML = left > 0
        ? `<i class="prog"></i><div class="row"><div class="time num grow" role="timer"></div>
           <button class="btn" data-a="restMore">+15 s</button><button class="btn" data-a="restStop">${T('Saltar', 'Skip')}</button></div>
           <p class="next small muted">${T('Sigue', 'Next')}: ${esc(t.next)}</p>`
        : `<div class="row"><div class="grow"><h2>${T('Terminó el descanso', 'Rest is over')}</h2><p class="next small muted">${esc(t.next)}</p></div>
           <button class="btn" data-a="restStop">${T('Listo', 'Done')}</button></div>`;
    }
  }
  if (ra && ra.phase) box.querySelector('.num').textContent = clock(ra.left);
  if (!native) keepAwake((!!t && left > 0) || (!!state.run && !state.run.paused));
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
  cardio: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V10M10 3h4M17.5 7.5l1.5-1.5"/>',
  ajustes: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
};
const TABS = {
  get hoy() { return T('Hoy', 'Today'); }, get cardio() { return 'Cardio'; }, get cal() { return T('Calendario', 'Calendar'); },
  get resumen() { return T('Resumen', 'Summary'); }, get rutina() { return 'Plan'; }, get ajustes() { return T('Ajustes', 'Settings'); },
};

function screenKey() { return ui.tab + (ui.tab === 'hoy' ? ui.date || '' : ui.tab === 'rutina' ? `${ui.planSeg}${ui.editDay ?? ''}${ui.doc || ''}${ui.docMode || ''}` : ui.tab === 'resumen' ? ui.sumSeg + sumDate() : ''); }
let shown = '';
function draw() {
  const v = $('#view');
  if (shown) ui.scroll[shown] = v.scrollTop;
  v.innerHTML = { hoy: viewDay, cardio: viewCardio, cal: viewCal, resumen: viewSummary, rutina: viewPlan, ajustes: viewSettings }[ui.tab]();
  shown = screenKey();
  v.scrollTop = ui.scroll[shown] || 0;
  if (document.querySelector('img.page')) loadPages();
  ui.restIdle = ui.tab === 'hoy' && !ui.date && entries(today()).length > 0;
  $('#tabs').innerHTML = Object.entries(TABS).map(([id, label]) =>
    `<button data-a="tab" data-id="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}>
     <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>${label}</button>`).join('');
  drawRest();
}

function viewDay() {
  const k = ui.date || today(), isToday = k === today(), future = k > today();
  const list = entries(k), p = progress(k), name = nameOf(k);
  const back = ui.date ? `<button class="link" data-a="backCal">‹ ${TABS[ui.from]}</button>` : '';
  const sub = [isToday ? T(`Hoy, ${longDate(k).toLowerCase()}`, `Today, ${longDate(k)}`) : longDate(k), weekLabel(k)].filter(Boolean).join(' · ');
  let h = `<header class="head">${back}<p class="muted">${sub}</p><h1>${esc(name || T('Sin ejercicios', 'No exercises'))}</h1>
    ${p.total ? `<div class="bar"><i style="width:${p.done / p.total * 100}%"></i></div>
      <p class="small muted num" style="margin-top:6px">${p.done} ${T('de', 'of')} ${plural(p.total, T('serie', 'set'), T('series', 'sets'))}</p>` : ''}</header>`;
  if (!ui.date && shareDue()) h += `<div class="card pad notice"><h2>${T('Respalda tu progreso', 'Back up your progress')}</h2>
    <p class="small muted">${T('Tienes entrenamientos de hace más de una semana que solo están en este celular. Mándate el respaldo por WhatsApp o correo.',
      'You have workouts from more than a week ago that are only on this phone. Send yourself a backup by WhatsApp or email.')}</p>
    <div class="actions"><button class="btn" data-a="snoozeShare">${T('Luego', 'Later')}</button><button class="btn main" data-a="share">${T('Compartir', 'Share')}</button></div></div>`;
  if (isMoved(k) && !state.sessions[k]) h += `<div class="card pad moved-note"><p class="small">${routineIdx(k) < 0
    ? T(`Recorriste el entrenamiento de este día (${esc(routineLabel(dow(k)))}).`, `You moved this day’s workout (${esc(routineLabel(dow(k)))}).`)
    : T(`Cambiado de día: normalmente toca el ${dayIn(routineIdx(k))}. Normalmente el ${dayIn(dow(k))} toca «${esc(routineLabel(dow(k)))}».`,
      `Moved: it’s normally done on ${dayIn(routineIdx(k))}. ${DAYS[dow(k)]} is normally “${esc(routineLabel(dow(k)))}”.`)}</p>
    <button class="link" data-a="unmove" data-k="${k}">${T('Volver a lo normal en este día', 'Set this day back to normal')}</button></div>`;
  if (canMoveFrom(k)) h += `<button class="btn full" style="margin-bottom:12px" data-a="moveDay" data-k="${k}">${T('Cambiar de día', 'Move to another day')}</button>`;
  if (!list.length) {
    const nx = nextTraining(k);
    return h + `<div class="card pad"><p>${isMoved(k) ? T('Hoy no hay entrenamiento.', 'No workout today.')
      : T(`No hay ejercicios para ${dayIn(dow(k))}. Puede ser día de descanso, o puedes agregar una rutina.`, `No exercises for ${dayIn(dow(k))}. It may be a rest day, or you can add a routine.`)}</p>
      ${isMoved(k) ? '' : `<div class="actions"><button class="btn main" data-a="editDay" data-i="${dow(k)}">${T('Agregar ejercicios', 'Add exercises')}</button></div>`}</div>
      ${nx ? `<p class="muted">${T('Próximo entrenamiento', 'Next workout')}: ${esc(nameOf(nx))}, ${shortDate(nx)}.</p>` : ''}${dietCard()}`;
  }
  if (!future) h += gymField(k);
  if (future) h += `<p class="muted" style="margin-bottom:14px">${T('Podrás registrar este entrenamiento cuando llegue el día.', 'You can log this workout when the day comes.')}</p>`;
  if (p.done === p.total) {
    const missing = state.useRir ? list.reduce((n, e) => n + e.sets.filter(s => s && s.rir === null).length, 0) : 0;
    h += `<div class="card pad complete"><h2>${T('Entrenamiento completo', 'Workout complete')}</h2><p class="muted small">${missing
      ? T(`Falta anotar el RIR en ${plural(missing, 'serie', 'series')}.`, `RIR missing on ${plural(missing, 'set', 'sets')}.`) : T('Todo quedó registrado.', 'Everything is logged.')}</p>
      <button class="btn full" style="margin-top:12px" data-a="summary" data-k="${k}">${T('Ver resumen', 'See summary')}</button></div>`;
  }
  const firstOpen = list.find(e => e.sets.includes(null));
  const openId = ui.openEx === undefined ? (firstOpen && !future ? firstOpen.id : null) : ui.openEx;
  h += list.map(e => exCard(e, k, e.id === openId, future, list)).join('');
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
  return `<label class="card pad gym"><span class="lab">${T('Gimnasio', 'Gym')}</span>
    <input data-c="gym" data-k="${k}" maxlength="60" list="gymlist" placeholder="${T('¿Dónde entrenaste?', 'Where did you train?')}" value="${esc(state.gyms[k] || '')}">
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
  const btns = `<div class="actions photo-btns"><button class="btn" data-a="photoTake" data-id="${esc(id)}" data-n="1">${name ? T('Otra foto', 'New photo') : T('Tomar foto', 'Take photo')}</button>
    <button class="btn" data-a="photoTake" data-id="${esc(id)}" data-n="0">${T('De la galería', 'From gallery')}</button></div>`;
  if (!name) return `<div class="photo">${btns}</div>`;
  return `<div class="photo">${src
    ? `<button class="photo-img" data-a="photoView" data-id="${esc(id)}" aria-label="${T('Ver foto de la máquina', 'View machine photo')}"><img src="${src}" alt="${T('Foto de la máquina', 'Machine photo')}"></button>`
    : `<p class="small muted">${T('La foto no está en este celular (los respaldos no llevan fotos). Puedes tomarla de nuevo.', 'The photo isn’t on this phone (backups don’t include photos). You can take it again.')}</p>`}
    ${btns}<button class="link danger" data-a="photoDel" data-id="${esc(id)}">${T('Quitar foto', 'Remove photo')}</button></div>`;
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
// Web: abre el selector de archivos. El campo se queda en la página hasta elegir otro: si nada lo
// conserva, Safari lo descarta mientras se elige y nunca avisa qué archivo fue.
let picker = null;
function pickFile(accept, fn) {
  if (picker) picker.remove();
  const input = picker = document.createElement('input');
  input.type = 'file'; input.accept = accept; input.hidden = true;
  input.onchange = () => { const f = input.files[0]; if (f) fn(f); };
  document.body.append(input);
  input.click();
}
// Web: reduce la imagen con un canvas antes de guardarla.
function browserPhoto(id) {
  pickFile('image/*', file => {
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
  });
}

// La máquina se guarda en la rutina (para las próximas semanas) y en el registro de ese día.
function setMachine(k, id, field, value) {
  state.plan.forEach(d => d.ex.forEach(x => { if (x.id === id) x[field] = value; }));
  const s = state.sessions[k], e = s && s.ex.find(x => x.id === id);
  if (e) e[field] = value;
  save();
}

// Lo que se preparó para la serie que sigue (repeticiones y peso) antes de tocar «Terminé la serie».
function draftOf(k, e, i) {
  const key = `${k}:${e.id}:${i}`;
  if (!ui.draft[key]) {
    const t = parseTarget(e.target), goal = t[i] || t[t.length - 1];
    const prev = e.sets.slice(0, i).filter(Boolean).pop();
    ui.draft[key] = { reps: goal.max, weight: prev ? prev.weight : e.weight };
  }
  return ui.draft[key];
}
// Consejo para subir el peso: RIR de 4 o más en todas las series, o 3 semanas con el mismo peso.
function advice(e, k) {
  const done = e.sets.filter(Boolean);
  if (!done.length || e.sets.includes(null)) return '';
  const tips = [];
  if (done.every(s => s.rir !== null && s.rir > 3))
    tips.push(T('En todas las series te quedaron 4 o más repeticiones en reserva.', 'You had 4 or more reps in reserve on every set.'));
  const top = sets => {
    const w = sets.filter(Boolean).map(s => kgOf(s.weight) ?? (s.weight.trim().toLowerCase() || null)).filter(x => x !== null);
    return w.length ? w.reduce((a, b) => typeof a === 'number' && typeof b === 'number' ? Math.max(a, b) : a) : null;
  };
  const weekly = {};
  for (const d of Object.keys(state.sessions).filter(x => x <= k && x > addDays(mondayOf(k), -15)).sort()) {
    const x = state.sessions[d].ex.find(y => y.id === e.id), w = x ? top(x.sets) : null;
    if (w !== null) weekly[mondayOf(d)] = w;
  }
  const weeks = [0, -7, -14].map(n => weekly[addDays(mondayOf(k), n)]);
  if (weeks.every(w => w !== undefined && w === weeks[0]))
    tips.push(T('Llevas 3 semanas con el mismo peso.', 'You’ve used the same weight for 3 weeks.'));
  return tips.length ? `<div class="tip small"><b>${tips.join(' ')}</b> ${T('Prueba subir el peso o revisa tu técnica.', 'Try going heavier or check your form.')}</div>` : '';
}
function exCard(e, k, open, future, list) {
  const n = doneCount(e), targets = parseTarget(e.target);
  let h = `<section class="card"><button class="exhead" data-a="openEx" data-id="${esc(e.id)}" aria-expanded="${open}">
    <div class="grow"><h2>${esc(e.name)}</h2><p class="small muted">${esc([targetText(e.target), e.weight, e.machine].filter(Boolean).join(' · '))}</p></div>
    <span class="count num ${n === e.sets.length ? 'full' : ''}">${n}/${e.sets.length}</span></button>`;
  if (!open) return h + '</section>';
  const last = lastResult(e, k), active = e.sets.indexOf(null);
  h += `<div class="exbody">${last ? `<p class="last">${esc(last)}</p>` : ''}
    <label class="machine"><span class="lab">${T('Máquina', 'Machine')}</span><input data-c="machine" data-id="${esc(e.id)}" maxlength="80"
      placeholder="${T('Nombre o número de la máquina', 'Machine name or number')}" value="${esc(e.machine || '')}"></label>
    <label class="machine"><span class="lab">${T('Ajustes de la máquina', 'Machine settings')}</span><textarea data-c="setup" data-id="${esc(e.id)}" maxlength="160" rows="2"
      placeholder="${T('Por ejemplo: asiento 4, rodillo 2, respaldo 3', 'For example: seat 4, roller 2, back 3')}">${esc(e.setup || '')}</textarea></label>${photoBlock(e.id)}`;
  e.sets.forEach((s, i) => {
    const arg = `data-id="${esc(e.id)}" data-i="${i}"`, t = targets[i];
    const goal = t ? `${T('Objetivo', 'Target')}: ${range(t)}` : T('Serie extra', 'Extra set');
    if (!s) {
      let pre = '';
      if (i === active && !future) {
        const d = draftOf(k, e, i);
        pre = `<div class="edit pre"><div><span class="lab">${T('Repeticiones', 'Reps')}</span><div class="step">
          <button data-a="preReps" data-n="-1" ${arg} aria-label="${T('Una repetición menos', 'One rep fewer')}">−</button><output class="num">${d.reps}</output>
          <button data-a="preReps" data-n="1" ${arg} aria-label="${T('Una repetición más', 'One rep more')}">+</button></div></div>
          <label><span class="lab">${T('Peso', 'Weight')}</span><input data-c="preWeight" ${arg} maxlength="120" value="${esc(d.weight)}"></label></div>
          <button class="btn main full" data-a="setDone" ${arg}>${T('Terminé la serie', 'Set done')}</button>`;
      }
      h += `<div class="set todo"><div class="line"><span class="grow">${T('Serie', 'Set')} ${i + 1}</span><span class="num">${goal}</span></div>${pre}</div>`;
      return;
    }
    const isOpen = (state.useRir && s.rir === null) || ui.openSet === `${e.id}:${i}`;
    h += `<div class="set"><button class="line" data-a="openSet" ${arg} aria-expanded="${isOpen}">
      <span class="grow">${T('Serie', 'Set')} ${i + 1}</span><b class="num">${plural(s.reps, 'rep', 'reps')}</b>
      ${s.rir !== null ? `<span class="badge ${rirCls(s.rir)}">RIR ${rirText(s.rir)}</span>` : state.useRir ? `<span class="badge none">${T('Falta RIR', 'RIR missing')}</span>` : ''}</button>`;
    if (isOpen) h += `<div class="edit">
      <div><span class="lab">${T('¿Cuántas repeticiones hiciste?', 'How many reps did you do?')} ${goal}</span><div class="step">
        <button data-a="reps" data-n="-1" ${arg} aria-label="${T('Una repetición menos', 'One rep fewer')}">−</button><output class="num">${s.reps}</output>
        <button data-a="reps" data-n="1" ${arg} aria-label="${T('Una repetición más', 'One rep more')}">+</button></div></div>
      ${state.useRir ? `<div><div class="row lab" style="align-items:baseline"><span class="grow">${T('¿Cuántas te quedaban en reserva? (RIR)', 'How many reps in reserve? (RIR)')}</span>
        <button class="link small" data-a="rirHelp">${T('¿Qué es?', 'What’s this?')}</button></div><div class="chips">${[0, 1, 2, 3, 4, 5].map(r =>
        r < 5 ? `<button data-a="rir" data-n="${r}" ${arg} aria-pressed="${s.rir === r}" class="${s.rir === r ? 'b' + r : ''}">${r}</button>`
          : `<button data-a="rirMore" ${arg} aria-pressed="${s.rir >= 5}" class="${s.rir >= 5 ? 'b5' : ''}" aria-label="${T('5 o más: escribir cuántas', '5 or more: type how many')}">${s.rir >= 5 ? s.rir : '5+'}</button>`).join('')}</div></div>` : ''}
      <label><span class="lab">${T('Peso usado', 'Weight used')}</span><input data-c="weight" ${arg} maxlength="120" value="${esc(s.weight)}"></label>
      <button class="link danger" style="justify-self:start" data-a="setUndo" ${arg}>${T('Borrar esta serie', 'Delete this set')}</button></div>`;
    h += '</div>';
  });
  if (!future && active < 0) h += advice(e, k);
  if (!future && active < 0) {
    const nx = nextUp(list, e.id);
    if (nx) h += `<button class="btn main full" data-a="goEx" data-id="${esc(nx.id)}">${T('Siguiente ejercicio', 'Next exercise')}</button>`;
  }
  if (!future && n) h += `<button class="link" data-a="addSet" data-id="${esc(e.id)}">+ ${T('Agregar serie', 'Add set')}</button>`;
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
    <button class="icon" data-a="month" data-n="-1" aria-label="${T('Mes anterior', 'Previous month')}">‹</button>
    <button class="icon" data-a="month" data-n="1" aria-label="${T('Mes siguiente', 'Next month')}">›</button></header>
    <div class="cal"><span class="dow">${T('Sem', 'Wk')}</span>${T(['L', 'M', 'M', 'J', 'V', 'S', 'D'], ['M', 'T', 'W', 'T', 'F', 'S', 'S']).map(d => `<span class="dow">${d}</span>`).join('')}`;
  for (let wk = first; wk <= end; wk = addDays(wk, 7)) {
    h += `<span class="wk num">${weekOf(wk) > 0 ? weekOf(wk) : ''}</span>`;
    for (let i = 0; i < 7; i++) {
      const k = addDays(wk, i), rec = state.sessions[k], p = rec && progress(k), cardioOnly = !rec && !!state.cardioLog[k];
      const planned = !rec && !cardioOnly && k >= now && planOf(k).ex.length;
      const status = (rec ? (p.done === p.total ? 'done' : 'part') : cardioOnly ? 'done' : planned ? 'plan' : '') + (!rec && isMoved(k) && k >= now ? ' moved' : '');
      const label = rec || planned ? nameOf(k) : cardioOnly ? 'Cardio' : '';
      const say = ({ done: T('completo', 'complete'), part: T('incompleto', 'incomplete'), plan: T('programado', 'planned') }[status.split(' ')[0]] || T('sin registro', 'not logged'))
        + (status.includes('moved') ? T(', cambiado de día', ', moved') : '');
      h += `<button class="day ${status} ${k.slice(0, 7) !== ui.month ? 'out' : ''} ${k === now ? 'today' : ''} ${k === sel ? 'sel' : ''}"
        data-a="pick" data-k="${k}" aria-label="${esc(`${longDate(k)}, ${label} ${say}`)}" aria-pressed="${k === sel}">
        <b class="num">${dateOf(k).getDate()}</b><span>${esc(label)}</span></button>`;
    }
  }
  h += `</div><div class="key"><span><i style="background:var(--raise)"></i>${T('Programado', 'Planned')}</span>
    <span><i style="background:var(--accent)"></i>${T('Incompleto', 'Incomplete')}</span><span><i style="background:var(--r3)"></i>${T('Completo', 'Complete')}</span><span><i class="mv"></i>${T('Cambiado de día', 'Moved')}</span></div>`;
  const list = entries(sel), rec = state.sessions[sel], cardio = state.cardioLog[sel] ? cardioCard(sel) : '';
  h += `<p class="muted">${[longDate(sel), weekLabel(sel)].filter(Boolean).join(' · ')}</p>
    <h1 style="font-size:22px;margin-bottom:10px">${esc(nameOf(sel) || (cardio ? 'Cardio' : T('Sin ejercicios', 'No exercises')))}</h1>`;
  if (!list.length) return h + cardio + (cardio ? `<button class="btn main full" style="margin-bottom:10px" data-a="summary" data-k="${sel}">${T('Ver resumen', 'See summary')}</button>` : '') + (isMoved(sel) ? `<p class="muted">${T('Recorriste el entrenamiento de este día.', 'You moved this day’s workout.')}</p>
    <button class="btn" data-a="unmove" data-k="${sel}">${T('Volver a lo normal en este día', 'Set this day back to normal')}</button>`
    : `<button class="btn" data-a="editDay" data-i="${dow(sel)}">${T('Agregar ejercicios', 'Add exercises')}</button>`);
  h += `<div class="card pad" style="padding-block:6px"><ul class="list">${list.map(e => {
    const sets = e.sets.filter(Boolean);
    const info = rec && sets.length
      ? sets.map(s => `${s.reps}${s.rir === null ? '' : ` (RIR ${rirText(s.rir)})`}`).join(', ')
      : [targetText(e.target), e.weight].filter(Boolean).join(' · ');
    return `<li><h2>${esc(e.name)}</h2><p class="small muted num">${esc(info)}</p></li>`;
  }).join('')}</ul></div>${cardio}`;
  const label = sel === now ? (rec ? T('Continuar entrenamiento', 'Continue workout') : T('Empezar entrenamiento', 'Start workout'))
    : sel > now ? T('Ver entrenamiento', 'View workout') : rec ? T('Corregir registro', 'Edit log') : T('Registrar este día', 'Log this day');
  if (rec || cardio) h += `<button class="btn main full" style="margin-bottom:10px" data-a="summary" data-k="${sel}">${T('Ver resumen', 'See summary')}</button>`;
  if (canMoveFrom(sel)) h += `<button class="btn full" style="margin-bottom:10px" data-a="moveDay" data-k="${sel}">${T('Cambiar de día', 'Move to another day')}</button>`;
  return h + `<button class="btn ${rec ? '' : 'main'} full" data-a="openDay" data-k="${sel}">${label}</button>`;
}

// Fecha del resumen: la elegida o, si no hay, el último entrenamiento registrado.
const sessionDates = () => Object.keys(state.sessions).sort();
// Días con algo registrado: pesas, cardio o los dos.
const sumDates = () => [...new Set([...Object.keys(state.sessions), ...Object.keys(state.cardioLog)])].sort();
const sumDate = () => state.sessions[ui.sum] || state.cardioLog[ui.sum] ? ui.sum : sumDates().pop() || '';

// ---------- Medidas corporales ----------
const fmtNum = n => String(Math.round(n * 10) / 10);
const fmtVal = (m, v) => `${fmtNum(v)}${m.unit === '%' ? '%' : ` ${m.unit}`}`;
const bodySorted = () => [...state.body].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const seriesOf = key => bodySorted().filter(b => b[key] !== null);

function bodyChart(m) {
  const pts = seriesOf(m.key);
  if (!pts.length) return `<p class="small muted">${T(`Todavía no hay mediciones de ${m.label.toLowerCase()}.`, `No ${m.label.toLowerCase()} measurements yet.`)}</p>`;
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
  </svg><p class="small muted chart-sel">${esc(withYear(longDate(sel.date), sel.date))}: <b>${esc(label)}</b></p>`;
}

function viewBody() {
  let h = `<button class="btn main full" data-a="bodyAdd" style="margin-bottom:14px">${T('Agregar medición', 'Add measurement')}</button>`;
  if (!state.body.length) return h + `<div class="card pad"><h2>${T('Sigue tu avance', 'Track your progress')}</h2><p class="muted" style="margin-top:6px">${T(
    'Anota las medidas que te toma tu nutriólogo: peso, % de grasa, masa muscular, brazo contraído y muslo medio. No tienes que llenarlas todas.',
    'Write down the measurements your nutritionist takes: weight, body fat %, muscle mass, flexed arm and mid thigh. You don’t have to fill them all in.')}</p></div>`;
  const m = METRICS.find(x => x.key === ui.metric) || METRICS[0];
  h += `<div class="tiles">${METRICS.map(x => {
    const pts = seriesOf(x.key), last = pts[pts.length - 1], prev = pts[pts.length - 2];
    const d = last && prev ? last[x.key] - prev[x.key] : null;
    return `<button class="tile" data-a="metric" data-id="${x.key}" aria-pressed="${x.key === m.key}">
      <span class="small muted">${x.label}</span><b class="num">${last ? esc(fmtVal(x, last[x.key])) : '—'}</b>
      <span class="small muted num">${d === null ? (last ? shortDate(last.date) : T('Sin datos', 'No data')) : `${d > 0 ? '▲ +' : d < 0 ? '▼ ' : '= '}${d ? fmtNum(d) : ''} ${T('desde', 'since')} ${shortDate(prev.date)}`}</span></button>`;
  }).join('')}</div>`;
  const pts = seriesOf(m.key);
  const total = pts.length > 1 ? pts[pts.length - 1][m.key] - pts[0][m.key] : null;
  h += `<section class="card pad"><h2>${m.label}</h2>
    ${total !== null ? `<p class="small muted">${total ? `${total > 0 ? '+' : ''}${fmtNum(total)} ${m.unit}` : T('Sin cambio', 'No change')} ${T('desde', 'since')} ${withYear(shortDate(pts[0].date), pts[0].date)}</p>` : ''}
    ${bodyChart(m)}</section>`;
  h += `<h2 class="title">${T('Mediciones', 'Measurements')}</h2><div class="card">${bodySorted().reverse().map(b => `<button class="item" data-a="bodyEdit" data-id="${esc(b.id)}">
    <div class="grow"><h2>${esc(withYear(longDate(b.date), b.date))}</h2>
    <p class="small muted num">${METRICS.filter(x => b[x.key] !== null).map(x => `${x.label} ${esc(fmtVal(x, b[x.key]))}`).join(' · ')}</p>
    ${b.note ? `<p class="small muted">${esc(b.note)}</p>` : ''}</div><span class="muted" aria-hidden="true">›</span></button>`).join('')}</div>`;
  return h;
}

function bodySheet(id) {
  const b = state.body.find(x => x.id === id) || { date: today(), note: '' };
  openSheet(`<form data-form="body" data-id="${esc(id || '')}" novalidate><h2>${id ? T('Editar medición', 'Edit measurement') : T('Nueva medición', 'New measurement')}</h2>
    <label><span class="lab">${T('Fecha', 'Date')}</span><input type="date" name="date" max="${today()}" value="${esc(b.date)}"></label>
    <div class="grid2">${METRICS.map(m => `<label><span class="lab">${m.label} (${m.unit})</span>
      <input name="${m.key}" inputmode="decimal" autocomplete="off" value="${b[m.key] != null ? fmtNum(b[m.key]) : ''}"></label>`).join('')}</div>
    <label><span class="lab">${T('Nota (opcional)', 'Note (optional)')}</span><input name="note" maxlength="200" value="${esc(b.note || '')}"></label>
    <p id="berr" class="small error"></p>
    <div class="actions"><button type="button" class="btn" data-a="close">${T('Cancelar', 'Cancel')}</button><button class="btn main">${T('Guardar', 'Save')}</button></div>
    ${id ? `<button type="button" class="link danger" data-a="bodyDel" data-id="${esc(id)}">${T('Borrar medición', 'Delete measurement')}</button>` : ''}</form>`);
}

function viewSummary() {
  const seg = `<div class="seg" role="group" aria-label="${T('Tipo de resumen', 'Summary type')}">
    <button data-a="sumSeg" data-n="train" aria-pressed="${ui.sumSeg === 'train'}">${T('Entrenamientos', 'Workouts')}</button>
    <button data-a="sumSeg" data-n="body" aria-pressed="${ui.sumSeg === 'body'}">${T('Mi cuerpo', 'My body')}</button></div>`;
  return seg + (ui.sumSeg === 'body' ? viewBody() : viewTraining());
}

// Entrenamientos con los que se puede comparar: la semana anterior y los demás del mismo mes, con algún ejercicio en común.
function cmpChoices(k) {
  const ids = new Set(entries(k).filter(e => e.sets.some(Boolean)).map(e => e.id));
  const lastWeek = addDays(mondayOf(k), -7), month = k.slice(0, 7);
  return sessionDates().filter(d => d !== k && (d.slice(0, 7) === month || mondayOf(d) === lastWeek)
    && state.sessions[d].ex.some(x => ids.has(x.id) && x.sets.some(Boolean)))
    .map(d => ({ d, label: `${shortDate(d)} · ${nameOf(d)}${mondayOf(d) === lastWeek ? T(' (semana pasada)', ' (last week)') : ''}` }));
}
function viewTraining() {
  const k = sumDate();
  if (!k) return `<header class="head"><h1>${T('Resumen', 'Summary')}</h1></header>
    <div class="card pad"><p>${T('Todavía no hay entrenamientos registrados. Cuando termines tu primera serie, aquí verás el peso, las repeticiones y el RIR.',
      'No workouts logged yet. When you finish your first set, you’ll see the weight, reps and RIR here.')}</p>
    <div class="actions"><button class="btn main" data-a="tab" data-id="hoy">${T('Ir a Hoy', 'Go to Today')}</button></div></div>`;
  const dates = sumDates(), at = dates.indexOf(k), list = entries(k), p = progress(k);
  const arrows = `<button class="icon" data-a="sumMove" data-n="-1" ${at > 0 ? '' : 'disabled'} aria-label="${T('Entrenamiento anterior', 'Previous workout')}">‹</button>
    <button class="icon" data-a="sumMove" data-n="1" ${at < dates.length - 1 ? '' : 'disabled'} aria-label="${T('Entrenamiento siguiente', 'Next workout')}">›</button>`;
  if (!state.sessions[k]) return `<header class="head"><p class="muted">${T('Resumen del entrenamiento', 'Workout summary')}</p>
    <div class="row" style="align-items:center"><h1 class="grow">Cardio</h1>${arrows}</div>
    <p class="muted">${esc([longDate(k), dateOf(k).getFullYear(), weekLabel(k)].filter(Boolean).join(' · '))}</p></header>${cardioCard(k)}`;
  const sets = list.flatMap(e => e.sets.filter(Boolean));
  const reps = sets.reduce((n, s) => n + s.reps, 0), missing = state.useRir ? sets.filter(s => s.rir === null).length : 0, showRir = state.useRir || sets.some(s => s.rir !== null);
  const sub = [longDate(k), dateOf(k).getFullYear(), weekLabel(k), state.gyms[k]].filter(Boolean).join(' · ');
  let h = `<header class="head"><p class="muted">${T('Resumen del entrenamiento', 'Workout summary')}</p>
    <div class="row" style="align-items:center"><h1 class="grow">${esc(nameOf(k))}</h1>
    ${arrows}</div>
    <p class="muted">${esc(sub)}</p>
    <p class="num" style="margin-top:10px"><b>${p.done} ${T('de', 'of')} ${plural(p.total, T('serie', 'set'), T('series', 'sets'))}</b> · <b>${plural(reps, T('repetición', 'rep'), T('repeticiones', 'reps'))}</b></p>
    ${missing ? `<p class="small muted">${T(`Falta anotar el RIR en ${plural(missing, 'serie', 'series')}.`, `RIR missing on ${plural(missing, 'set', 'sets')}.`)}</p>` : ''}</header>`;
  h += cardioCard(k);
  const choices = cmpChoices(k), pick = ui.cmp && ui.cmp.k === k && choices.some(c => c.d === ui.cmp.d) ? ui.cmp.d : '';
  const comps = list.map(e => compareEx(e, k, pick));
  const counted = comps.filter(Boolean);
  if (choices.length && sets.length) h += `<label class="cmpwith"><span class="lab">${T('Comparar con', 'Compare with')}</span><select data-c="cmp">
    <option value="">${T('La vez anterior de cada ejercicio', 'The previous time for each exercise')}</option>
    ${choices.map(c => `<option value="${c.d}" ${c.d === pick ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></label>`;
  if (pick && !counted.length && sets.length) h += `<p class="small muted" style="margin-bottom:12px">${T('Ese entrenamiento no tiene ejercicios en común con este.', 'That workout has no exercises in common with this one.')}</p>`;
  if (counted.length) {
    const n = t => counted.filter(c => VERDICT[c.kind][0] === t).length;
    const dates = [...new Set(counted.map(c => c.date))];
    h += `<section class="card pad"><h2>${T('Comparado con', 'Compared with')} ${dates.length === 1 ? shortDate(dates[0]) : T('la vez anterior', 'last time')}</h2>
      <div class="stats num"><div class="up"><b>${n('up')}</b>${T('mejoraron', 'improved')}</div><div><b>${n('same')}</b>${T('igual', 'same')}</div><div class="down"><b>${n('down')}</b>${T('bajaron', 'dropped')}</div></div>
      <ul class="list">${list.map((e, i) => comps[i] ? `<li class="row"><span class="arrow ${VERDICT[comps[i].kind][0]}" aria-hidden="true">${
        { up: '▲', same: '=', down: '▼' }[VERDICT[comps[i].kind][0]]}</span><div class="grow"><b>${esc(e.name)}</b>
        <p class="small muted">${esc(verdictText(comps[i]))}</p></div></li>` : '').join('')}</ul></section>`;
  } else if (sets.length && !pick) {
    h += `<p class="small muted" style="margin-bottom:12px">${T('Todavía no hay un entrenamiento anterior con estos ejercicios para comparar.', 'There’s no earlier workout with these exercises to compare yet.')}</p>`;
  }
  h += list.map((e, j) => {
    const targets = parseTarget(e.target), c = comps[j];
    return `<section class="card pad"><h2>${esc(e.name)}</h2><p class="small muted">${T('Objetivo', 'Target')}: ${esc(targetText(e.target))}${e.machine ? ` · ${esc(e.machine)}` : ''}${c ? ` · ${T('comparado con', 'compared with')} ${shortDate(c.date)}` : ''}</p>
      ${e.setup ? `<p class="small muted">${T('Ajustes', 'Settings')}: ${esc(e.setup)}</p>` : ''}${advice(e, k)}
      <table class="sum num ${c ? 'cmp' : ''}"><thead><tr><th scope="col">${T('Serie', 'Set')}</th><th scope="col">${T('Peso', 'Weight')}</th><th scope="col">Reps</th>${showRir ? `<th scope="col"><button class="link" data-a="rirHelp" aria-label="${T('RIR: qué es', 'RIR: what it means')}">RIR</button></th>` : ''}${c ? `<th scope="col">${T('Cambio', 'Change')}</th>` : ''}</tr></thead>
      <tbody>${e.sets.map((s, i) => `<tr><th scope="row">${i + 1}${targets[i] ? '' : ' <span class="small">extra</span>'}</th>${s
        ? `<td>${s.weight ? esc(s.weight) : `<span class="muted">${T('Sin anotar', 'Not noted')}</span>`}</td><td><b>${s.reps}</b></td>
           ${showRir ? `<td>${s.rir === null ? `<span class="muted" aria-label="${T('Sin anotar', 'Not noted')}">–</span>` : `<span class="badge ${rirCls(s.rir)}">${rirText(s.rir)}</span>`}</td>` : ''}${c ? `<td class="small">${setChange(c, i, s)}</td>` : ''}`
        : `<td colspan="${2 + (showRir ? 1 : 0) + (c ? 1 : 0)}" class="muted">${T('Sin registrar', 'Not logged')}</td>`}</tr>`).join('')}</tbody></table></section>`;
  }).join('');
  return h + `<button class="btn full" data-a="openDay" data-k="${k}">${k === today() && p.done < p.total ? T('Continuar entrenamiento', 'Continue workout') : T('Corregir registro', 'Edit log')}</button>`;
}

// ---------- Documentos del nutriólogo (PDF) ----------
const KINDS = { get dieta() { return T('Dieta', 'Diet'); }, get rutina() { return T('Ejercicios', 'Exercises'); }, get otro() { return T('Otro', 'Other'); } };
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
// Sin (?<!...): Safari anterior a iOS 16.4 no lo entiende y la app entera no abre.
const REST = /(^|[^\d:])(?:\d{1,2}:\d{2}|\d)\s*min(?:utos)?\b|\b\d{2,3}\s*seg(?:undos)?\b/gi;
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
    const rows = part.replace(REST, (m, before) => (before || '') + '\n').split('\n').map(x => x.trim());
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
    if (!block.name) block.name = `${T('Rutina', 'Routine')} ${n + 1}`;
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
    ${m.eq.length ? `<p class="eq small muted">${T('Equivalentes', 'Equivalents')}: ${m.eq.map(x => `<span${withMarks ? mark(m, x) : ''}>${esc(x)}</span>`).join(' · ')}</p>` : ''}</section>`;
  return `${diet.next ? `<p class="muted" style="margin-bottom:12px">${T('Próxima consulta', 'Next appointment')}: <b>${esc(diet.next)}</b></p>` : ''}
    ${diet.weeks.length > 1 ? `<div class="chips-row" role="group" aria-label="${T('Semana de la dieta', 'Diet week')}">${diet.weeks.map((w, i) =>
      `<button data-a="dietWeek" data-n="${i}" aria-pressed="${i === sel}">${esc(w.name.replace(/\s*[–-]\s*/, ' · '))}</button>`).join('')}</div>` : ''}
    ${anyChange ? `<p class="small muted" style="margin-bottom:10px"><span class="changed">${T('Marcado', 'Highlighted')}</span>: ${T('cambió respecto a', 'changed from')} ${esc(prev.name.split(/\s*[–-]\s*/)[0].toLowerCase())}.</p>` : ''}
    <article class="card pad doctext">${week.meals.map(m => block(m, true)).join('')}</article>
    ${diet.common.length ? `<article class="card pad doctext">${diet.common.map(m => block(m, false)).join('')}</article>` : ''}`;
}

function textHtml(d) {
  return d.text.map((t, i) => {
    const lines = t.split('\n').map(x => x.trim()).filter(Boolean);
    if (!lines.length) return '';
    return `${d.pages > 1 ? `<p class="small muted pagenum">${T('Página', 'Page')} ${i + 1}</p>` : ''}${lines.map(l =>
      MEAL.test(l) || DAY_RE.test(l) ? `<h3>${esc(l)}</h3>` : `<p>${esc(l)}</p>`).join('')}`;
  }).join('');
}

function dietWeekName(d) {
  const diet = parseDiet(d.text);
  return diet && diet.weeks.length > 1 ? diet.weeks[clamp(d.sel || 0, 0, diet.weeks.length - 1)].name : '';
}
function dietCard() {
  const d = latestDiet();
  return d ? `<button class="card item diet" data-a="openDoc" data-id="${d.id}"><div class="grow"><h2>${T('Mi dieta', 'My diet')}</h2>
    <p class="small muted">${esc(dietWeekName(d) || d.name)}</p></div><span class="muted" aria-hidden="true">›</span></button>` : '';
}

function viewDocs() {
  const docs = [...state.docs].sort((a, b) => b.added - a.added);
  return `<p class="muted" style="margin-bottom:14px">${native ? T('Importa la dieta o los ejercicios que te manda tu nutriólogo. También puedes abrir el PDF desde WhatsApp y elegir Compartir › Entreno.',
    'Import the diet or exercises your nutritionist sends you. You can also open the PDF from WhatsApp and choose Share › Entreno.')
    : T('Importa la dieta o los ejercicios que te manda tu nutriólogo. Si te llegó por WhatsApp, primero guárdalo en Archivos.',
    'Import the diet or exercises your nutritionist sends you. If you got it by WhatsApp, save it to Files first.')}</p>
    <button class="btn main full" data-a="pickPdf" style="margin-bottom:14px">${T('Importar PDF', 'Import PDF')}</button>
    ${docs.length ? `<div class="card">${docs.map(d => `<button class="item" data-a="openDoc" data-id="${d.id}"><div class="grow">
      <h2>${esc(d.name)}</h2><p class="small muted">${KINDS[d.kind]} · ${plural(d.pages, T('página', 'page'), T('páginas', 'pages'))}${d.added ? ` · ${shortDate(keyOf(new Date(d.added)))}` : ''}</p></div>
      <span class="muted" aria-hidden="true">›</span></button>`).join('')}</div>` : `<p class="muted">${T('Todavía no hay documentos.', 'No documents yet.')}</p>`}`;
}

function viewDoc() {
  const d = state.docs.find(x => x.id === ui.doc);
  if (!d) { ui.doc = null; return viewPlan(); }
  const hasText = d.text.some(t => t.trim()), hasFile = !!native && native.hasPdf(d.id);
  const diet = d.kind === 'dieta' && hasText ? parseDiet(d.text) : null;
  const mode = hasText && (ui.docMode === 'texto' || !hasFile || (!ui.docMode && diet)) ? 'texto' : 'pdf';
  const table = d.kind !== 'dieta' && hasText ? parseRoutineTable(docText(d)) : null;
  const found = d.kind !== 'dieta' && hasText && !table ? parseExercises(docText(d)) : [];
  let h = `<header class="head"><button class="link" data-a="closeDoc">‹ ${T('Documentos', 'Documents')}</button><h1>${esc(d.name)}</h1>
    <p class="muted">${KINDS[d.kind]} · ${plural(d.pages, T('página', 'page'), T('páginas', 'pages'))}</p></header>`;
  if (table) h += `<div class="card pad notice"><h2>${T('Encontré', 'Found')} ${plural(table.blocks.length, T('rutina', 'routine'), T('rutinas', 'routines'))}</h2>
    <p class="small muted">${table.blocks.map(b => `${esc(b.name)} (${b.ex.length})`).join(', ')}. ${T('Revísalas antes de agregarlas.', 'Check them before adding them.')}</p>
    <div class="actions"><button class="btn main" data-a="pickRoutines">${T('Agregar a mi semana', 'Add to my week')}</button></div></div>`;
  if (found.length) h += `<div class="card pad notice"><h2>${T('Encontré', 'Found')} ${plural(found.length, T('ejercicio', 'exercise'), T('ejercicios', 'exercises'))}</h2>
    <p class="small muted">${T('Revísalos antes de agregarlos a tu rutina.', 'Check them before adding them to your routine.')}</p>
    <div class="actions"><button class="btn main" data-a="pickFound">${T('Agregar a mi rutina', 'Add to my routine')}</button></div></div>`;
  if (hasText && hasFile) h += `<div class="seg" role="group" aria-label="${T('Vista', 'View')}">
    <button data-a="docMode" data-n="texto" aria-pressed="${mode === 'texto'}">${T('Texto', 'Text')}</button>
    <button data-a="docMode" data-n="pdf" aria-pressed="${mode === 'pdf'}">${T('PDF original', 'Original PDF')}</button></div>`;
  if (mode === 'texto') h += diet ? dietHtml(d, diet) : `<article class="card pad doctext">${textHtml(d)}</article>`;
  else if (hasFile) h += Array.from({ length: d.pages }, (_, i) => `<img class="page" data-doc="${d.id}" data-page="${i}" alt="${T(`Página ${i + 1} de ${d.pages}`, `Page ${i + 1} of ${d.pages}`)}">`).join('');
  if (!hasText && hasFile && !d.textRead) h += `<p class="small muted">${T('Este celular no pudo leer el texto del PDF, pero puedes verlo completo. Actualiza Android y las actualizaciones del sistema de Google Play en los Ajustes del celular. Después elimina este documento y vuelve a importarlo.', 'This phone couldn’t read the text of the PDF, but you can view it in full. Update Android and the Google Play system update in the phone’s Settings. Then delete this document and import it again.')}</p>`;
  else if (!hasText && hasFile) h += `<p class="small muted">${T('No se pudo leer el texto de este PDF (puede ser una foto o un escaneo), pero puedes verlo completo.', 'The text of this PDF couldn’t be read (it may be a photo or a scan), but you can view it in full.')}</p>`;
  if (!native && !hasText) h += `<p class="small muted">${T('Este PDF no tiene texto que se pueda leer: puede ser una foto o un escaneo. Agrega los ejercicios a mano en Plan › Rutina.', 'This PDF has no readable text: it may be a photo or a scan. Add the exercises by hand in Plan › Routine.')}</p>`;
  if (native && !hasFile) h += `<p class="small muted">${T('El PDF original no está en este celular. Vuelve a importarlo si quieres verlo como imagen.', 'The original PDF isn’t on this phone. Import it again if you want to see it as an image.')}</p>`;
  return h + `<div class="actions"><button class="btn" data-a="editDoc" data-id="${d.id}">${T('Editar', 'Edit')}</button>
    <button class="btn danger" data-a="delDoc" data-id="${d.id}">${T('Eliminar', 'Delete')}</button></div>`;
}

// Carga las páginas una por una para no trabar la pantalla.
let pageJob = 0;
function loadPages() {
  const job = ++pageJob;
  const next = () => {
    const img = document.querySelector('img.page:not([src])');
    if (!img || job !== pageJob) return;
    const src = native.pdfPage(img.dataset.doc, +img.dataset.page);
    if (src) img.src = src; else img.replaceWith(Object.assign(document.createElement('p'), { className: 'small muted', textContent: T('No se pudo mostrar esta página.', 'This page couldn’t be shown.') }));
    setTimeout(next, 30);
  };
  setTimeout(next, 30);
}

function docSheet(d, isNew) {
  openSheet(`<form data-form="doc" data-id="${d.id}" novalidate><h2>${isNew ? T('¿Qué es este PDF?', 'What is this PDF?') : T('Editar documento', 'Edit document')}</h2>
    <label><span class="lab">${T('Nombre', 'Name')}</span><input name="name" maxlength="120" value="${esc(d.name)}"></label>
    <fieldset class="kinds"><legend class="lab">${T('Contiene', 'Contains')}</legend>${Object.entries(KINDS).map(([k, l]) =>
      `<label><input type="radio" name="kind" value="${k}" ${d.kind === k ? 'checked' : ''}> ${l}</label>`).join('')}</fieldset>
    <div class="actions"><button class="btn main">${T('Guardar', 'Save')}</button></div></form>`);
}

function pickSheet() {
  const d = state.docs.find(x => x.id === ui.doc), found = parseExercises(docText(d));
  const anyDay = found.some(f => f.day !== null);
  openSheet(`<form data-form="pick" novalidate><h2>${T('Agregar a mi rutina', 'Add to my routine')}</h2>
    <p class="small muted">${T('Desmarca los que no quieras. Después puedes editarlos en Plan › Rutina.', 'Uncheck the ones you don’t want. You can edit them later in Plan › Routine.')}</p>
    <div class="picks">${found.map((f, i) => `<label class="pick"><input type="checkbox" name="pick" value="${i}" checked>
      <span class="grow"><b>${esc(f.name)}</b><span class="small muted"> ${esc(targetText(f.target))}${f.day !== null ? ` · ${DAYS[f.day]}` : ''}</span></span></label>`).join('')}</div>
    <label><span class="lab">${anyDay ? T('Día para los que no dicen día', 'Day for the ones without a day') : T('Agregar al día', 'Add to day')}</span><select name="day">${DAYS.map((n, i) =>
      `<option value="${i}" ${i === dow(today()) ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <div class="actions"><button type="button" class="btn" data-a="close">${T('Cancelar', 'Cancel')}</button><button class="btn main">${T('Agregar', 'Add')}</button></div></form>`);
}

function routinesSheet() {
  const d = state.docs.find(x => x.id === ui.doc), t = parseRoutineTable(docText(d));
  openSheet(`<form data-form="routines" novalidate><h2>${T('Agregar a mi semana', 'Add to my week')}</h2>
    <p class="small muted">${T('Elige el día de cada rutina. Si un día ya tiene rutina, solo se cambia si la marcas.', 'Choose a day for each routine. If a day already has a routine, it only changes if you check it.')}</p>
    ${t.blocks.map((b, i) => {
      const cur = b.day !== null ? state.plan[b.day] : null, busy = cur && cur.ex.length;
      return `<fieldset class="rblock"><label class="pick"><input type="checkbox" name="use" value="${i}" ${busy ? '' : 'checked'}>
        <span class="grow"><b>${esc(b.name)}</b><span class="small muted"> · ${plural(b.ex.length, T('ejercicio', 'exercise'), T('ejercicios', 'exercises'))}</span></span></label>
        <p class="small muted">${b.ex.map(e => `${esc(e.name)} ${esc(targetText(e.target))}`).join(' · ')}</p>
        <select name="day${i}" aria-label="${T('Día para', 'Day for')} ${esc(b.name)}">${DAYS.map((n, j) => `<option value="${j}" ${j === b.day ? 'selected' : ''}>${n}${
          state.plan[j].ex.length ? ` (${T('ya tiene', 'has')} ${esc(state.plan[j].name || T('rutina', 'a routine'))})` : ''}</option>`).join('')}</select>
        ${busy ? `<p class="small warn">${T(`${DAYS[b.day]} ya tiene «${esc(cur.name || 'rutina')}». Si la marcas, se reemplaza; los ejercicios que coinciden conservan su historial.`,
          `${DAYS[b.day]} already has “${esc(cur.name || 'a routine')}”. If you check it, it’s replaced; matching exercises keep their history.`)}</p>` : ''}</fieldset>`;
    }).join('')}
    <p id="rerr" class="small error"></p>
    <div class="actions"><button type="button" class="btn" data-a="close">${T('Cancelar', 'Cancel')}</button><button class="btn main">${T('Agregar', 'Add')}</button></div></form>`);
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
  const seg = `<div class="seg" role="group" aria-label="${T('Sección del plan', 'Plan section')}">
    <button data-a="planSeg" data-n="rutina" aria-pressed="${ui.planSeg === 'rutina'}">${T('Rutina', 'Routine')}</button>
    <button data-a="planSeg" data-n="docs" aria-pressed="${ui.planSeg === 'docs'}">${T('Dieta y documentos', 'Diet and documents')}</button></div>`;
  if (ui.planSeg === 'docs' && ui.editDay === null) return `<header class="head"><h1>Plan</h1></header>${seg}${viewDocs()}`;
  if (ui.editDay === null) {
    return `<header class="head"><h1>Plan</h1></header>${seg}<p class="muted" style="margin-bottom:14px">${T('Tu rutina se repite cada semana. Toca un día para editarlo.', 'Your routine repeats every week. Tap a day to edit it.')}</p>
      <div class="card">${state.plan.map((p, i) => `<button class="item" data-a="editDay" data-i="${i}">
        <div class="grow"><h2>${DAYS[i]}${p.name ? `: ${esc(p.name)}` : ''}</h2>
        <p class="small muted">${p.ex.length ? plural(p.ex.length, T('ejercicio', 'exercise'), T('ejercicios', 'exercises')) : T('Sin ejercicios', 'No exercises')}</p></div>
        <span class="muted" aria-hidden="true">›</span></button>`).join('')}</div>`;
  }
  const p = state.plan[ui.editDay];
  return `<header class="head"><button class="link" data-a="backPlan">‹ Plan</button><h1>${DAYS[ui.editDay]}</h1></header>
    <label><span class="lab">${T('Nombre del entrenamiento', 'Workout name')}</span>
    <input data-c="dayName" maxlength="40" placeholder="${T('Por ejemplo: Push, Pierna', 'For example: Push, Legs')}" value="${esc(p.name)}"></label>
    <h2 class="title">${T('Ejercicios', 'Exercises')}</h2>
    ${p.ex.map((e, i) => `<div class="card row" style="gap:0"><button class="item grow" data-a="editEx" data-id="${esc(e.id)}">
      <div class="grow"><h2>${esc(e.name)}</h2><p class="small muted">${esc([targetText(e.target), e.weight].filter(Boolean).join(' · '))}</p></div></button>
      <button class="icon" data-a="move" data-i="${i}" data-n="-1" ${i ? '' : 'disabled'} aria-label="${T('Subir', 'Move up')} ${esc(e.name)}">↑</button>
      <button class="icon" data-a="move" data-i="${i}" data-n="1" ${i < p.ex.length - 1 ? '' : 'disabled'} aria-label="${T('Bajar', 'Move down')} ${esc(e.name)}">↓</button></div>`).join('')
      || `<p class="muted" style="margin-bottom:14px">${T('Todavía no hay ejercicios este día.', 'No exercises on this day yet.')}</p>`}
    <button class="btn main full" data-a="editEx">${T('Agregar ejercicio', 'Add exercise')}</button>`;
}

function stepper(action, text, label) {
  return `<div class="step"><button data-a="${action}" data-n="-1" aria-label="${T('Menos', 'Less')}: ${label}">−</button>
    <output class="num">${text}</output><button data-a="${action}" data-n="1" aria-label="${T('Más', 'More')}: ${label}">+</button></div>`;
}
function viewSettings() {
  const sw = (id, label, note) => `<div class="setting"><div class="grow"><h2>${label}</h2><p class="small muted">${note}</p></div>
    <button class="switch" role="switch" aria-checked="${state[id]}" aria-label="${label}" data-a="toggle" data-id="${id}"></button></div>`;
  return `<header class="head"><h1>${T('Ajustes', 'Settings')}</h1></header>
    <div class="card"><div class="setting"><h2 class="grow">${T('Descanso', 'Rest')}</h2>${stepper('restLen', clock(state.rest), T('descanso', 'rest'))}</div>
    ${native ? `${sw('sound', T('Sonido', 'Sound'), T('Usa el volumen de alarma del celular', 'Uses your phone’s alarm volume'))}${sw('vibrate', T('Vibración', 'Vibration'), T('Vibra al terminar el descanso', 'Vibrates when the rest ends'))}`
      : sw('sound', T('Sonido', 'Sound'), T('Suena con la app abierta. Durante el descanso la pantalla no se apaga.', 'Plays with the app open. The screen stays on during the rest.'))}
    <button class="item" style="border-top:1px solid var(--line)" data-a="testRest"><div class="grow"><h2>${T('Probar aviso', 'Test alert')}</h2>
      <p class="small muted">${native ? T('Suena en 5 segundos. Bloquea la pantalla para comprobarlo.', 'Plays in 5 seconds. Lock the screen to check it.')
        : T('Suena en 5 segundos. Sube el volumen y quita el modo silencio.', 'Plays in 5 seconds. Turn the volume up and silent mode off.')}</p></div></button></div>
    <h2 class="title">Plan</h2>
    <div class="card"><div class="setting"><h2 class="grow">${T('Semana actual', 'Current week')}</h2>${stepper('week', Math.max(1, weekOf(today())), T('semana', 'week'))}</div></div>
    <p class="small muted">${T('Cambia sola cada lunes.', 'It changes by itself every Monday.')}</p>
    <h2 class="title">RIR</h2>
    <div class="card">${sw('useRir', T('Anotar RIR', 'Log RIR'), T('Pregunta cuántas repeticiones te quedaban en reserva en cada serie.', 'Asks how many reps you had left in each set.'))}
    <button class="item" style="border-top:1px solid var(--line)" data-a="rirHelp"><div class="grow"><h2>${T('¿Qué es RIR?', 'What is RIR?')}</h2></div></button></div>
    <h2 class="title">${T('Idioma', 'Language')}</h2>
    ${langPicker()}
    ${native ? backupSettings() : webBackupSettings()}`;
}
// Mientras no se elija, la app usa el idioma del celular; aquí se ve marcado el que está en uso.
function langPicker() {
  const opt = (v, label) => `<button data-a="setLang" data-n="${v}" aria-pressed="${LANG === v}">${label}</button>`;
  return `<div class="seg" role="group" aria-label="${T('Idioma', 'Language')}">${opt('es', 'Español')}${opt('en', 'English')}</div>`;
}
// Versión web (iPhone): sin copia automática; el respaldo se comparte o se descarga como archivo.
function webBackupSettings() {
  return `<h2 class="title">${T('Respaldo', 'Backup')}</h2>
    <p class="small muted" style="margin-bottom:10px">${T('Tus entrenamientos están guardados en este celular. Mándate una copia de vez en cuando por WhatsApp o correo.',
      'Your workouts are saved on this phone. Send yourself a copy now and then by WhatsApp or email.')}</p>
    <div class="card"><button class="item" data-a="share"><div class="grow"><h2>${T('Compartir respaldo', 'Share backup')}</h2>
      <p class="small muted">${state.lastShare ? `${T('Última vez', 'Last time')}: ${timeAgo(state.lastShare)}` : T('Por WhatsApp, correo u otra app', 'By WhatsApp, email or another app')}</p></div></button>
    <button class="item" data-a="export"><h2>${T('Guardar en un archivo', 'Save to a file')}</h2></button>
    <button class="item" data-a="import"><div class="grow"><h2>${T('Restaurar respaldo', 'Restore backup')}</h2>
      <p class="small muted">${T('Elige el archivo .json de un respaldo.', 'Choose a backup .json file.')}</p></div></button></div>`;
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
    try { await navigator.share({ files: [file], title: T('Respaldo de Entreno', 'Entreno backup') }); return true; }
    catch (e) { return e.name !== 'AbortError' ? (downloadBackup(), true) : false; }
  }
  downloadBackup(); return true;
}
function webImport() {
  pickFile('.json,application/json', f => f.text().then(window.onImport));
}
// Web: lee el texto del PDF con pdf.js, dentro del celular. Se carga solo al importar.
const PDFJS = './pdfjs-6.5.438/';
async function readWebPdf(file) {
  if (file.size > 40 * 1024 * 1024) throw new Error('muy grande');
  const lib = await import(PDFJS + 'pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL(PDFJS + 'pdf.worker.min.mjs', location.href).href;
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise, text = [];
    if (pdf.numPages > 200) throw new Error('muchas páginas');
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      text.push((await page.getTextContent()).items.map(x => (x.str || '') + (x.hasEOL ? '\n' : '')).join(''));
      page.cleanup();
    }
    return { id: `d${Date.now()}`, name: file.name.replace(/\.pdf$/i, ''), pages: pdf.numPages, text, textRead: true };
  } finally { task.destroy(); }
}
function webPdf() {
  pickFile('.pdf,application/pdf', f => {
    toast(T('Leyendo PDF…', 'Reading PDF…'));
    readWebPdf(f).then(m => window.onPdf(JSON.stringify(m)), e => {
      // Sin conexión la primera vez no se puede bajar el lector.
      if (!navigator.onLine && !(e && e.name === 'PasswordException')) toast(T('Conéctate a internet para importar tu primer PDF.', 'Connect to the internet to import your first PDF.'));
      else window.onPdfError();
    });
  });
}
function backupSettings() {
  const auto = backup.on
    ? `<div class="setting"><div class="grow"><h2>${T('Copia automática', 'Automatic copy')}</h2>
        <p class="small muted">${T('En', 'In')} <b>${esc(backup.folder || T('la carpeta elegida', 'the chosen folder'))}</b>, ${T('archivo', 'file')} entreno-respaldo.json</p>
        <p class="small ${backup.error ? 'error' : 'muted'}">${esc(backup.error || (backup.last ? `${T('Última copia', 'Last copy')}: ${timeAgo(backup.last)}` : T('Se copia después de registrar una serie', 'It copies after you log a set')))}</p></div></div>
      <button class="item" data-a="autoOn"><h2>${T('Cambiar carpeta', 'Change folder')}</h2></button>
      <button class="item" data-a="autoOff"><h2 class="error">${T('Desactivar copia automática', 'Turn off automatic copy')}</h2></button>`
    : `<button class="item" data-a="autoOn"><div class="grow"><h2>${T('Activar copia automática', 'Turn on automatic copy')}</h2>
        <p class="small muted">${T('Elige o crea una carpeta, por ejemplo Documents/Entreno. La app la actualiza sola cada vez que registras algo.',
          'Choose or create a folder, for example Documents/Entreno. The app updates it by itself every time you log something.')}</p></div></button>`;
  return `<h2 class="title">${T('Respaldo', 'Backup')}</h2>
    <p class="small muted" style="margin-bottom:10px">${T('Tus entrenamientos están en este celular. Para no perderlos si cambias de celular, también mándate una copia por WhatsApp o correo.',
      'Your workouts are on this phone. So you don’t lose them if you change phones, also send yourself a copy by WhatsApp or email.')}</p>
    <div class="card"><button class="item" data-a="share"><div class="grow"><h2>${T('Compartir respaldo', 'Share backup')}</h2>
      <p class="small muted">${state.lastShare ? `${T('Última vez', 'Last time')}: ${timeAgo(state.lastShare)}` : T('Por WhatsApp, correo u otra app', 'By WhatsApp, email or another app')}</p></div></button>
    ${auto}</div>
    <div class="card"><button class="item" data-a="export"><h2>${T('Guardar en un archivo', 'Save to a file')}</h2></button>
    <button class="item" data-a="import"><div class="grow"><h2>${T('Restaurar respaldo', 'Restore backup')}</h2>
      <p class="small muted">${T('También puedes abrir el archivo desde WhatsApp o el correo y elegir Entreno.', 'You can also open the file from WhatsApp or email and choose Entreno.')}</p></div></button></div>`;
}

// ---------- Cardio ----------
// Cada serie se compone de los mismos tramos (por ejemplo 2 min corriendo y 1 min caminando); la app los cronometra en orden.
const cardioTotal = c => c.rounds * c.steps.reduce((n, x) => n + x.sec, 0);
const cardioPlan = c => `${plural(c.rounds, T('serie', 'set'), T('series', 'sets'))}: ${c.steps.map(x => `${x.name} ${clock(x.sec)}`).join(' + ')}`;
function runPhases(r) {
  const out = [];
  for (let i = 0; i < r.rounds; i++) r.steps.forEach(x => out.push({ name: x.name, sec: x.sec, round: i }));
  return out;
}
// Dónde va el cardio: tramo actual, segundos que le faltan y si ya terminó.
function runAt(r, now = Date.now()) {
  const ph = runPhases(r), t = (r.paused || now) - r.start, total = ph.reduce((n, x) => n + x.sec * 1000, 0);
  let acc = 0;
  for (let i = 0; i < ph.length; i++) {
    const end = acc + ph[i].sec * 1000;
    if (t < end) return { ph, i, phase: ph[i], leftMs: end - t, left: Math.ceil((end - t) / 1000), frac: (t - acc) / (ph[i].sec * 1000), totalLeft: Math.ceil((total - t) / 1000), elapsed: t, done: false };
    acc = end;
  }
  return { ph, i: ph.length, phase: null, leftMs: 0, left: 0, frac: 1, totalLeft: 0, elapsed: total, done: true };
}
const roundText = (p, r) => T(`Serie ${p.round + 1} de ${r.rounds}`, `Set ${p.round + 1} of ${r.rounds}`);
// En Android, cada cambio de tramo se programa con el sistema para que suene con la pantalla apagada.
function syncCardio() {
  if (!native || !native.startCardio) return;
  const r = state.run;
  if (!r || r.paused) { native.cancelCardio(); return; }
  const a = runAt(r);
  if (a.done) { native.cancelCardio(); return; }
  let end = Date.now() + a.leftMs;
  const ends = [], titles = [], texts = [];
  a.ph.slice(a.i).forEach((p, j) => {
    if (j) end += p.sec * 1000;
    ends.push(Math.round(end));
    titles.push(p.name.replace(/\n/g, ' '));
    texts.push(`${roundText(p, r)} · ${r.name}`.replace(/\n/g, ' '));
  });
  native.startCardio(ends.join(','), titles.join('\n'), texts.join('\n'), state.sound, state.vibrate);
}
function cardioTick() {
  const r = state.run;
  if (!r) return;
  const a = runAt(r);
  if (a.done) { finishRun(true); return; }
  if (a.i > r.beeped) { r.beeped = a.i; save(); webBeep(); }
  if (ui.tab !== 'cardio') return;
  if (a.i !== ui.runShown) { if (!sheet.open) draw(); return; }
  const time = $('#ctime');
  if (time) {
    time.textContent = clock(a.left);
    $('#cbar').style.width = `${a.frac * 100}%`;
    $('#ctotal').textContent = clock(a.totalLeft);
  }
}
// Guarda en el historial lo que se hizo (si duró al menos 10 segundos) y cierra el cardio.
function finishRun(complete) {
  const r = state.run;
  if (!r) return;
  const a = runAt(r), per = r.steps.length;
  const entry = { name: r.name, rounds: complete ? r.rounds : Math.floor(a.i / per), total: r.rounds, sec: Math.round(a.elapsed / 1000), plan: cardioPlan(r) };
  const k = keyOf(new Date(r.start));
  if (entry.sec >= 10) (state.cardioLog[k] = state.cardioLog[k] || []).push(entry);
  state.run = null;
  ui.cardioDone = entry.sec >= 10 ? { ...entry, complete } : null;
  save();
  if (native && native.cancelCardio && !complete) native.cancelCardio();
  if (complete) webBeep();
  ui.runShown = null;
  draw();
}
function cardioCard(k) {
  const list = state.cardioLog[k];
  if (!list) return '';
  return `<section class="card pad"><h2>Cardio</h2><ul class="list">${list.map(x => `<li><h2>${esc(x.name)}</h2>
    <p class="small muted num">${x.rounds === x.total ? T(`${plural(x.total, 'serie', 'series')} completas`, `All ${plural(x.total, 'set', 'sets')} done`)
      : T(`${x.rounds} de ${plural(x.total, 'serie', 'series')}`, `${x.rounds} of ${plural(x.total, 'set', 'sets')}`)} · ${clock(x.sec)}</p>
    <p class="small muted">${esc(x.plan)}</p></li>`).join('')}</ul></section>`;
}
function viewCardio() {
  if (state.run) return viewRun(state.run);
  let h = `<header class="head"><h1>Cardio</h1></header>`;
  const d = ui.cardioDone;
  if (d) h += `<div class="card pad complete"><h2>${d.complete ? T('¡Cardio terminado!', 'Cardio done!') : T('Cardio guardado', 'Cardio saved')}</h2>
    <p class="muted small num">${esc(d.name)} · ${T(`${d.rounds} de ${plural(d.total, 'serie', 'series')}`, `${d.rounds} of ${plural(d.total, 'set', 'sets')}`)} · ${clock(d.sec)}</p>
    <button class="btn full" style="margin-top:12px" data-a="cardioDoneOk">${T('Listo', 'Done')}</button></div>`;
  if (!state.cardio.length) h += `<div class="card pad"><h2>${T('Cardio con tiempo', 'Timed cardio')}</h2><p class="muted" style="margin-top:6px">${T(
    'Arma una rutina con series y lo que haces en cada una, por ejemplo 3 series de 2 min corriendo y 1 min caminando. Al tocar Iniciar, la app cronometra todo, suena en cada cambio y pasa sola a lo que sigue.',
    'Build a routine with sets and what you do in each, for example 3 sets of 2 min running and 1 min walking. Tap Start and the app times everything, beeps at each change and moves on by itself.')}</p></div>`;
  h += state.cardio.map(c => `<section class="card pad"><div class="row" style="align-items:flex-start"><div class="grow"><h2>${esc(c.name)}</h2>
    <p class="small muted">${esc(cardioPlan(c))}</p><p class="small muted num">${T('Total', 'Total')}: ${clock(cardioTotal(c))}</p></div>
    <button class="link" data-a="cardioEdit" data-id="${esc(c.id)}">${T('Editar', 'Edit')}</button></div>
    <button class="btn main full" style="margin-top:12px" data-a="cardioStart" data-id="${esc(c.id)}">${T('Iniciar', 'Start')}</button></section>`).join('');
  h += `<button class="btn full" data-a="cardioEdit">+ ${T('Nueva rutina de cardio', 'New cardio routine')}</button>`;
  const hist = Object.keys(state.cardioLog).sort().reverse().flatMap(k => state.cardioLog[k].slice().reverse().map(x => ({ k, ...x }))).slice(0, 10);
  if (hist.length) h += `<h2 class="title">${T('Historial', 'History')}</h2><div class="card pad" style="padding-block:6px"><ul class="list">${hist.map(x =>
    `<li><button class="row hist" data-a="summary" data-k="${x.k}"><span class="grow"><b>${esc(x.name)}</b><span class="small muted"> · ${shortDate(x.k)}</span></span>
    <span class="small muted num">${x.rounds}/${x.total} · ${clock(x.sec)}</span></button></li>`).join('')}</ul></div>`;
  return h;
}
function viewRun(r) {
  const a = runAt(r);
  ui.runShown = a.i;
  if (a.done) return '';
  const p = a.phase, next = a.ph[a.i + 1];
  const nextText = next ? `${T('Sigue', 'Next')}: ${esc(next.name)} ${clock(next.sec)}${next.round !== p.round ? ` · ${roundText(next, r).toLowerCase()}` : ''}`
    : T('Es el último tramo', 'This is the last part');
  return `<header class="head"><p class="muted">${esc(r.name)}</p><h1>${roundText(p, r)}</h1>
    <div class="rounds" aria-hidden="true">${Array.from({ length: r.rounds }, (_, i) => `<i class="${i < p.round ? 'on' : i === p.round ? 'now' : ''}"></i>`).join('')}</div></header>
    <section class="card pad runcard ${r.paused ? 'paused' : ''}"><p class="phase">${esc(p.name)}${r.paused ? ` <span class="small muted">${T('en pausa', 'paused')}</span>` : ''}</p>
    <div id="ctime" class="big num" role="timer">${clock(a.left)}</div><div class="bar"><i id="cbar" style="width:${a.frac * 100}%"></i></div>
    <p class="muted" style="margin-top:12px">${nextText}</p>
    <p class="small muted num">${T('Falta en total', 'Total left')}: <span id="ctotal">${clock(a.totalLeft)}</span></p></section>
    <div class="grid2" style="margin-bottom:14px"><button class="btn ${r.paused ? 'main' : ''}" data-a="cardioPause">${r.paused ? T('Seguir', 'Resume') : T('Pausar', 'Pause')}</button>
    <button class="btn" data-a="cardioSkip">${T('Saltar', 'Skip')}</button></div>
    <button class="btn full danger" data-a="cardioStop">${T('Terminar', 'End')}</button>
    ${native ? '' : `<p class="small muted" style="margin-top:14px">${T('Deja la app abierta: la pantalla no se apaga mientras corre el cardio.', 'Keep the app open: the screen stays on while cardio runs.')}</p>`}`;
}
function stepRow(x) {
  const m = Math.floor(x.sec / 60), sec = x.sec % 60;
  return `<div class="steprow"><input name="sname" maxlength="40" placeholder="${T('Por ejemplo: correr', 'For example: run')}" value="${esc(x.name)}" aria-label="${T('Ejercicio', 'Exercise')}">
    <input name="smin" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" value="${m}" aria-label="${T('Minutos', 'Minutes')}">
    <input name="ssec" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" value="${String(sec).padStart(2, '0')}" aria-label="${T('Segundos', 'Seconds')}">
    <button type="button" class="icon" data-a="cardioDelStep" aria-label="${T('Quitar', 'Remove')}">×</button></div>`;
}
function cardioSheet(id) {
  const c = state.cardio.find(x => x.id === id) || { name: '', rounds: 3, steps: [{ name: '', sec: 120 }, { name: '', sec: 60 }] };
  openSheet(`<form data-form="cardio" data-id="${esc(id || '')}" novalidate><h2>${id ? T('Editar cardio', 'Edit cardio') : T('Nueva rutina de cardio', 'New cardio routine')}</h2>
    <label><span class="lab">${T('Nombre', 'Name')}</span><input name="name" maxlength="60" placeholder="${T('Por ejemplo: intervalos', 'For example: intervals')}" value="${esc(c.name)}"></label>
    <label><span class="lab">${T('Series', 'Sets')}</span><input name="rounds" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" value="${c.rounds}"></label>
    <div><span class="lab">${T('Cada serie', 'Each set')}</span><div class="steprow head small muted" aria-hidden="true"><span>${T('Ejercicio', 'Exercise')}</span><span>Min</span><span>${T('Seg', 'Sec')}</span><span></span></div>
    <div id="steps">${c.steps.map(stepRow).join('')}</div>
    <button type="button" class="link" data-a="cardioAddStep">+ ${T('Agregar ejercicio', 'Add exercise')}</button></div>
    <p id="cprev" class="small muted"></p>
    <div class="actions"><button type="button" class="btn" data-a="close">${T('Cancelar', 'Cancel')}</button><button class="btn main">${T('Guardar', 'Save')}</button></div>
    ${id ? `<button type="button" class="link danger" data-a="cardioDel" data-id="${esc(id)}">${T('Borrar rutina', 'Delete routine')}</button>` : ''}</form>`);
  cardioPreview();
}
// Lee el formulario de cardio; devuelve la rutina o el problema que tiene.
function cardioFrom(f) {
  const rows = [...f.querySelectorAll('.steprow:not(.head)')];
  const steps = rows.map(row => ({ name: row.querySelector('[name=sname]').value.trim(), sec: +row.querySelector('[name=smin]').value * 60 + +row.querySelector('[name=ssec]').value }));
  const rounds = +f.elements.rounds.value;
  const problem = !f.elements.name.value.trim() ? T('Escribe el nombre de la rutina.', 'Enter the routine name.')
    : !rounds || rounds > CARDIO_ROUNDS ? T(`Las series van de 1 a ${CARDIO_ROUNDS}.`, `Sets go from 1 to ${CARDIO_ROUNDS}.`)
    : steps.some(x => !x.name) ? T('Escribe el nombre de cada ejercicio.', 'Enter a name for each exercise.')
    : rows.some(row => +row.querySelector('[name=ssec]').value > 59) ? T('Los segundos van de 0 a 59.', 'Seconds go from 0 to 59.')
    : steps.some(x => x.sec < 5) ? T('Cada ejercicio debe durar al menos 5 segundos.', 'Each exercise must last at least 5 seconds.') : '';
  return { problem, c: { name: f.elements.name.value.trim().slice(0, 60), rounds, steps } };
}
function cardioPreview() {
  const f = sheet.querySelector('form[data-form=cardio]'), p = $('#cprev');
  if (!f || !p) return;
  const { problem, c } = cardioFrom(f);
  p.classList.remove('error');
  p.textContent = !problem || (c.rounds && c.steps.every(x => x.sec >= 5)) && c.rounds <= CARDIO_ROUNDS
    ? `${T('Total', 'Total')}: ${clock(cardioTotal(c))}` : '';
  const add = f.querySelector('[data-a=cardioAddStep]');
  if (add) add.hidden = f.querySelectorAll('#steps .steprow').length >= CARDIO_STEPS;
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
    <div class="actions"><button class="btn" data-a="close">${T('Cancelar', 'Cancel')}</button><button class="btn danger" data-a="confirm">${button}</button></div>`);
}
function exSheet(id) {
  const e = state.plan[ui.editDay].ex.find(x => x.id === id) || { name: '', weight: '', target: '', machine: '', setup: '' };
  const t = splitTarget(e.target), w = splitWeight(e.weight);
  const num = (name, label, value, extra = '') => `<label><span class="lab">${label}</span><input name="${name}" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="${value}" ${extra}></label>`;
  openSheet(`<form data-id="${esc(id || '')}" data-complex="${t.complex}" data-weight="${w.simple}" novalidate><h2>${id ? T('Editar ejercicio', 'Edit exercise') : T('Nuevo ejercicio', 'New exercise')}</h2>
    <label><span class="lab">${T('Nombre', 'Name')}</span><input name="name" maxlength="120" value="${esc(e.name)}"></label>
    <div class="grid3">${num('sets', T('Series', 'Sets'), t.sets, 'maxlength="2"')}${num('reps', T('Repeticiones', 'Reps'), t.min)}${num('max', T('Hasta', 'Up to'), t.max, `placeholder="${T('opcional', 'optional')}"`)}</div>
    ${t.complex ? `<p class="small muted">${T(`Ahora: ${esc(targetText(e.target))}. Si cambias estos números, todas las series quedarán iguales.`, `Now: ${esc(targetText(e.target))}. If you change these numbers, all sets will be the same.`)}</p>` : ''}
    <p id="preview" class="small muted"></p>
    <div class="weight"><label><span class="lab">${T('Peso (opcional)', 'Weight (optional)')}</span><input name="weight" inputmode="decimal" maxlength="7" autocomplete="off" value="${esc(w.num)}"></label>
      <label><span class="lab">${T('Unidad', 'Unit')}</span><select name="unit"><option value="kg" ${w.unit === 'kg' ? 'selected' : ''}>kg</option><option value="lbs" ${w.unit === 'lbs' ? 'selected' : ''}>lbs</option></select></label></div>
    ${w.simple ? '' : `<p class="small muted">${T(`Ahora: ${esc(e.weight)}. Se mantiene si no cambias el peso.`, `Now: ${esc(e.weight)}. It stays as is unless you change the weight.`)}</p>`}
    <label><span class="lab">${T('Máquina (opcional)', 'Machine (optional)')}</span><input name="machine" maxlength="80" placeholder="${T('Por ejemplo: Hammer Strength, polea 2', 'For example: Hammer Strength, cable 2')}" value="${esc(e.machine || '')}"></label>
    <label><span class="lab">${T('Ajustes de la máquina (opcional)', 'Machine settings (optional)')}</span><textarea name="setup" maxlength="160" rows="2" placeholder="${T('Por ejemplo: asiento 4, rodillo 2', 'For example: seat 4, roller 2')}">${esc(e.setup || '')}</textarea></label>
    <div class="actions"><button type="button" class="btn" data-a="close">${T('Cancelar', 'Cancel')}</button><button class="btn main" id="saveEx">${T('Guardar', 'Save')}</button></div>
    ${id ? `<button type="button" class="link danger" data-a="delEx" data-id="${esc(id)}">${T('Quitar de la rutina', 'Remove from routine')}</button>` : ''}</form>`);
  const f = sheet.querySelector('form');
  f.dataset.start = formValues(f);
  preview();
}
const formValues = f => [...f.elements].filter(x => x.name).map(x => x.value).join('\u0001');
// Objetivo armado con los tres números, o null si no son válidos.
function targetFrom(f) {
  const n = +f.elements.sets.value, min = +f.elements.reps.value, max = +f.elements.max.value || min;
  if (!n || n > 20 || !min || max < min) return null;
  return `${n}x${min}${max > min ? 'a' + max : ''}`;
}
function preview() {
  const f = sheet.querySelector('form'), p = $('#preview');
  if (!f || !p) return;
  const el = f.elements, ready = el.sets.value && el.reps.value;
  const t = ready && targetFrom(f) && parseTarget(targetFrom(f));
  p.classList.remove('error');
  p.textContent = t ? `${plural(t.length, T('serie', 'set'), T('series', 'sets'))} ${T('de', 'of')} ${range(t[0])} ${T('repeticiones', 'reps')}`
    : +el.sets.value > 20 ? T('Máximo 20 series.', '20 sets max.')
    : ready && el.max.value && +el.max.value < +el.reps.value ? T('«Hasta» debe ser mayor que las repeticiones.', '“Up to” must be more than the reps.')
    : T('Usa «Hasta» para un rango: 8 hasta 10 repeticiones.', 'Use “Up to” for a range: 8 up to 10 reps.');
  // Al editar, Guardar solo se activa si algo cambió.
  const save = $('#saveEx');
  if (save && f.dataset.id) save.disabled = formValues(f) === f.dataset.start;
}
function rirHelp() {
  openSheet(`<h2>${T('RIR: repeticiones en reserva', 'RIR: reps in reserve')}</h2>
    <p style="margin-top:8px">${T('Es cuántas repeticiones más podrías haber hecho con buena técnica antes de no poder más.', 'It’s how many more reps you could have done with good form before you couldn’t do any more.')}</p>
    <ul class="rirlist small">
      <li><span class="badge b0">0</span>${T('No podías hacer ni una más.', 'You couldn’t do a single more.')}</li>
      <li><span class="badge b1">1</span><span class="badge b2">2</span>${T('Muy pesado: te quedaban una o dos.', 'Very hard: one or two left.')}</li>
      <li><span class="badge b3">3</span><span class="badge b4">4</span>${T('Exigente, pero con margen.', 'Challenging, with some room left.')}</li>
      <li><span class="badge b5">5+</span>${T('Fácil.', 'Easy.')}</li></ul>
    <p class="small muted">${T('Sirve para ajustar el peso: si en todas las series te quedan 4 o más, súbelo; si llegas a 0 antes de terminar las repeticiones, bájalo.',
      'It helps you adjust the weight: if you have 4 or more left on every set, go heavier; if you hit 0 before finishing the reps, go lighter.')}</p>
    <p class="small muted" style="margin-top:8px">${state.useRir ? T('Anotarlo es opcional. Si no lo quieres usar, la app dejará de preguntarlo.', 'Logging it is optional. If you turn it off, the app stops asking.')
      : T('Ahora no se pregunta el RIR. Puedes volver a usarlo cuando quieras.', 'RIR isn’t being asked right now. You can turn it back on anytime.')}</p>
    <div class="actions"><button class="btn" data-a="rirToggle">${state.useRir ? T('No usar RIR', 'Don’t use RIR') : T('Usar RIR', 'Use RIR')}</button><button class="btn main" data-a="close">${T('Entendido', 'Got it')}</button></div>`);
}
let firstWeek = 1;
function welcome() {
  openSheet(`<h2>${T('¿En qué semana del plan vas?', 'Which week of your plan are you on?')}</h2>
    <p class="muted" style="margin:8px 0 18px">${T('La app cambiará el número cada lunes. Puedes corregirlo en Ajustes.', 'The app will update the number every Monday. You can change it in Settings.')}</p>
    ${stepper('firstWeek', firstWeek, T('semana', 'week'))}
    <div class="actions"><button class="btn main" data-a="begin">${T('Empezar', 'Start')}</button></div>`);
}

// Al terminar el día se cierran los ejercicios y se sube al aviso de «Entrenamiento completo».
function showFinished() {
  ui.openEx = null; ui.openSet = null;
  if (curDate() === today()) stopRest();
  draw();
  $('#view').scrollTop = 0; ui.scroll[screenKey()] = 0;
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
    const d0 = d, k = curDate(), i = +d.i, was = finished(k);
    if (k > today()) return;
    const list = changeEntry(k, d.id, e => {
      if (e.sets[i]) return;
      const t = parseTarget(e.target), goal = t[i] || t[t.length - 1];
      const prev = e.sets.slice(0, i).filter(Boolean).pop();
      const d = ui.draft[`${k}:${d0.id}:${i}`];
      e.sets[i] = d ? { reps: d.reps, rir: null, weight: d.weight } : { reps: goal.max, rir: null, weight: prev ? prev.weight : e.weight };
    });
    delete ui.draft[`${k}:${d0.id}:${i}`];
    if (!list) return;
    ui.openEx = d.id; ui.openSet = `${d.id}:${d.i}`;
    if (!was && finished(k)) return showFinished();
    if (k === today()) {
      const nx = nextUp(list, d.id);
      if (nx) startRest(nx.text, `${k}:${d.id}:${d.i}`); else stopRest();
    }
    draw();
  },
  setUndo(d) {
    const k = curDate();
    ask(T('¿Borrar esta serie?', 'Delete this set?'), T('Se borran sus repeticiones, RIR y peso.', 'Its reps, RIR and weight are deleted.'), T('Borrar', 'Delete'), () => {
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
  preReps(d) {
    const e = entries(curDate()).find(x => x.id === d.id);
    if (!e) return;
    const x = draftOf(curDate(), e, +d.i); x.reps = clamp(x.reps + +d.n, 0, 999); draw();
  },
  rirMore(d) {
    const e = entries(curDate()).find(x => x.id === d.id), s = e && e.sets[+d.i];
    if (!s) return;
    openSheet(`<form data-form="rir" data-id="${esc(d.id)}" data-i="${+d.i}" novalidate><h2>${T('¿Cuántas te quedaban en reserva?', 'How many reps in reserve?')}</h2>
      <p class="muted">${T('Escribe el número exacto, de 5 en adelante.', 'Type the exact number, 5 or more.')}</p>
      <input name="n" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" value="${s.rir >= 5 ? s.rir : 5}">
      <p id="rerr" class="small error"></p>
      <div class="actions"><button type="button" class="btn" data-a="close">${T('Cancelar', 'Cancel')}</button><button class="btn main">${T('Guardar', 'Save')}</button></div></form>`);
    sheet.querySelector('input').select();
  },
  reps(d) { changeEntry(curDate(), d.id, e => { const s = e.sets[+d.i]; s.reps = clamp(s.reps + +d.n, 0, 999); }); draw(); },
  rir(d) {
    const k = curDate(), was = finished(k);
    ui.openSet = null; ui.openEx = d.id; changeEntry(k, d.id, e => { e.sets[+d.i].rir = +d.n; });
    if (!was && finished(k)) showFinished(); else draw();
  },
  rirHelp() { rirHelp(); },
  rirToggle() {
    state.useRir = !state.useRir; save(); sheet.close(); draw();
    toast(state.useRir ? T('Se volverá a preguntar el RIR', 'RIR will be asked again') : T('Ya no se preguntará el RIR', 'RIR won’t be asked anymore'));
  },

  cardioEdit(d) { cardioSheet(d.id); },
  cardioAddStep() {
    const box = $('#steps');
    if (box && box.children.length < CARDIO_STEPS) { box.insertAdjacentHTML('beforeend', stepRow({ name: '', sec: 60 })); box.lastElementChild.querySelector('input').focus(); }
    cardioPreview();
  },
  cardioDelStep(d, el) {
    const box = $('#steps');
    if (box && box.children.length > 1) el.closest('.steprow').remove();
    cardioPreview();
  },
  cardioDel(d) {
    const c = state.cardio.find(x => x.id === d.id);
    if (!c) return;
    ask(T(`¿Borrar «${esc(c.name)}»?`, `Delete “${esc(c.name)}”?`), T('Lo que ya hiciste se queda en el historial.', 'What you already did stays in the history.'), T('Borrar', 'Delete'), () => {
      state.cardio = state.cardio.filter(x => x.id !== d.id); save();
    });
  },
  cardioStart(d) {
    const c = state.cardio.find(x => x.id === d.id);
    if (!c || state.run) return;
    state.run = { name: c.name, rounds: c.rounds, steps: c.steps.map(x => ({ ...x })), start: Date.now(), paused: null, beeped: 0 };
    ui.cardioDone = null; save(); syncCardio(); draw();
    if (native) native.askNotifications();
  },
  cardioPause() {
    const r = state.run;
    if (!r) return;
    if (r.paused) { r.start += Date.now() - r.paused; r.paused = null; } else r.paused = Date.now();
    save(); syncCardio(); draw();
  },
  cardioSkip() {
    const r = state.run;
    if (!r) return;
    const a = runAt(r);
    if (a.done) return finishRun(true);
    r.start -= a.leftMs; // Adelanta el reloj hasta el final del tramo actual.
    r.beeped = a.i + 1;
    if (runAt(r).done) return finishRun(true);
    save(); syncCardio(); draw();
  },
  cardioStop() {
    ask(T('¿Terminar el cardio?', 'End cardio?'), T('Se guarda lo que llevas en el historial.', 'What you’ve done so far is saved to the history.'), T('Terminar', 'End'), () => finishRun(false));
  },
  cardioDoneOk() { ui.cardioDone = null; draw(); },
  restManual() {
    const e = entries(today()).find(x => x.sets.includes(null));
    startRest(e ? setOf(e) : T('Siguiente serie', 'Next set'));
  },
  restMore() {
    const t = state.timer;
    if (!t || t.end <= Date.now()) return;
    t.end += 15000; t.total += 15;
    save(); syncRest(); drawRest();
  },
  restStop() { stopRest(); },
  testRest() {
    state.timer = { end: Date.now() + 5000, total: 5, next: T('Prueba de aviso', 'Alert test'), key: '', beeped: false };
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
    const dates = sumDates(), k = dates[dates.indexOf(sumDate()) + +d.n];
    if (k) { ui.sum = k; draw(); }
  },

  editDay(d) { ui.tab = 'rutina'; ui.editDay = +d.i; draw(); },
  backPlan() { ui.editDay = null; draw(); },
  planSeg(d) { ui.planSeg = d.n; draw(); },
  pickPdf() { if (native) native.pickPdf(); else webPdf(); },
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
    toast(`${T('Listo', 'Done')}: ${plan.map(x => `${routineLabel(x.idx)} ${T('el', 'on')} ${shortDate(x.to)}`).join(', ')}`);
  },
  unmove(d) {
    ask(T('¿Volver a lo normal?', 'Set back to normal?'), T(`El ${shortDate(d.k)} vuelve a tocar ${esc(routineLabel(dow(d.k)).toLowerCase())}. Los demás días no cambian.`,
      `${shortDate(d.k)} goes back to “${esc(routineLabel(dow(d.k)))}”. The other days don’t change.`), T('Volver', 'Set back'), () => {
      delete state.moves[d.k]; save();
    });
  },
  sumSeg(d) { ui.sumSeg = d.n; draw(); },
  metric(d) { ui.metric = d.id; ui.point = null; draw(); },
  point(d) { ui.point = d.id; draw(); },
  bodyAdd() { bodySheet(null); },
  bodyEdit(d) { bodySheet(d.id); },
  bodyDel(d) {
    ask(T('¿Borrar esta medición?', 'Delete this measurement?'), T('Se borran todas las medidas de esa fecha.', 'All measurements from that date are deleted.'), T('Borrar', 'Delete'), () => {
      state.body = state.body.filter(b => b.id !== d.id); save();
    });
  },
  dietWeek(d) { const doc = state.docs.find(x => x.id === ui.doc); if (doc) { doc.sel = +d.n; save(); draw(); } },
  delDoc(d) {
    ask(T('¿Eliminar este documento?', 'Delete this document?'), T('Se borra de la app. Los ejercicios que ya agregaste a tu rutina se quedan.', 'It’s removed from the app. Exercises you already added to your routine stay.'), T('Eliminar', 'Delete'), () => {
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
    if (src) openSheet(`<div class="photo-full"><img src="${src}" alt="${T('Foto de la máquina', 'Machine photo')}">
      <button class="btn full" data-a="close">${T('Cerrar', 'Close')}</button></div>`);
  },
  photoDel(d) {
    ask(T('¿Quitar la foto?', 'Remove the photo?'), T('Se borrará la foto de esta máquina.', 'This machine’s photo will be deleted.'), T('Quitar', 'Remove'), () => { dropPhoto(d.id); save(); });
  },
  delEx(d) {
    ask(T('¿Quitar este ejercicio?', 'Remove this exercise?'), T('Ya no aparecerá en la rutina. Lo que registraste antes se conserva.', 'It won’t appear in the routine anymore. What you logged before is kept.'), T('Quitar', 'Remove'), () => {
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
  setLang(d) {
    state.lang = d.n; applyLang(d.n); save(); restMode = ''; // Vuelve a dibujar la barra del descanso en el idioma nuevo.
    if (native && native.setLanguage) native.setLanguage(LANG);
    draw();
  },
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
    ask(T('¿Desactivar la copia automática?', 'Turn off automatic copy?'), T('El archivo que ya está en la carpeta no se borra, pero dejará de actualizarse.', 'The file already in the folder isn’t deleted, but it will stop updating.'), T('Desactivar', 'Turn off'), () => {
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
  if (d.c === 'preWeight') { const e = entries(curDate()).find(x => x.id === d.id); if (e) draftOf(curDate(), e, +d.i).weight = el.value.trim(); }
  if (d.c === 'cmp') { ui.cmp = { k: sumDate(), d: el.value }; draw(); }
  if (d.c === 'weight') changeEntry(curDate(), d.id, e => { if (e.sets[+d.i]) e.sets[+d.i].weight = el.value.trim(); });
});
// Series y repeticiones solo aceptan números; el peso, números con un decimal.
sheet.addEventListener('input', ev => {
  const el = ev.target;
  if (['sets', 'reps', 'max', 'n', 'rounds', 'smin', 'ssec'].includes(el.name)) el.value = el.value.replace(/\D/g, '');
  if (el.name === 'weight' && el.closest('form:not([data-form])')) el.value = el.value.replace(/[^\d.,]/g, '').replace(/([.,]\d*)[.,].*/, '$1');
  preview(); cardioPreview();
});
sheet.addEventListener('change', preview);
sheet.addEventListener('cancel', ev => { if (!state.onboarded) ev.preventDefault(); });
sheet.addEventListener('submit', ev => {
  ev.preventDefault();
  const f = ev.target, val = n => f.elements[n].value.trim();
  if (f.dataset.form === 'cardio') {
    const { problem, c } = cardioFrom(f);
    if (problem) { $('#cprev').textContent = problem; $('#cprev').classList.add('error'); return; }
    const old = state.cardio.find(x => x.id === f.dataset.id);
    if (old) Object.assign(old, c); else state.cardio.push({ id: newId(), ...c });
    save(); sheet.close(); draw(); return;
  }
  if (f.dataset.form === 'rir') {
    const n = +val('n');
    if (!val('n') || n < 5 || n > 30) { $('#rerr').textContent = T('Escribe un número del 5 al 30.', 'Enter a number from 5 to 30.'); return; }
    sheet.close(); actions.rir({ id: f.dataset.id, i: f.dataset.i, n: String(n) }); return;
  }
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
    toast(T(`${routineLabel(a)} ahora es el ${shortDate(t)}`, `${routineLabel(a)} is now on ${shortDate(t)}`));
    return;
  }
  if (f.dataset.form === 'body') {
    const err = t => { $('#berr').textContent = t; };
    const date = val('date');
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > today()) return err(T('Elige una fecha que no sea futura.', 'Choose a date that isn’t in the future.'));
    const entry = { id: f.dataset.id || newId(), date, note: val('note') };
    for (const m of METRICS) {
      const raw = val(m.key).replace(',', '.');
      if (!raw) { entry[m.key] = null; continue; }
      const n = Number(raw);
      if (!Number.isFinite(n) || n < m.min || n > m.max) return err(T(`Revisa ${m.label.toLowerCase()}: debe estar entre ${m.min} y ${m.max} ${m.unit}.`, `Check ${m.label.toLowerCase()}: it must be between ${m.min} and ${m.max} ${m.unit}.`));
      entry[m.key] = Math.round(n * 10) / 10;
    }
    if (METRICS.every(m => entry[m.key] === null)) return err(T('Escribe al menos una medida.', 'Enter at least one measurement.'));
    state.body = state.body.filter(b => b.id !== entry.id).concat(entry);
    ui.point = entry.id; save(); sheet.close(); draw();
    return;
  }
  if (f.dataset.form === 'routines') {
    const d = state.docs.find(x => x.id === ui.doc), t = d && parseRoutineTable(docText(d));
    if (!t) { sheet.close(); return; }
    const chosen = [...f.querySelectorAll('[name=use]:checked')].map(x => ({ block: t.blocks[+x.value], day: +f.elements['day' + x.value].value }));
    const days = chosen.map(c => c.day);
    if (!chosen.length) { $('#rerr').textContent = T('Marca al menos una rutina.', 'Check at least one routine.'); return; }
    if (new Set(days).size !== days.length) { $('#rerr').textContent = T('Elegiste el mismo día para dos rutinas.', 'You chose the same day for two routines.'); return; }
    for (const c of chosen) setDayRoutine(c.day, c.block);
    save(); sheet.close(); ui.doc = null; ui.planSeg = 'rutina'; draw();
    toast(`${plural(chosen.length, T('día actualizado', 'day updated'), T('días actualizados', 'days updated'))}: ${chosen.map(c => DAYS[c.day]).join(', ')}`);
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
    toast(added ? T(`${plural(added, 'ejercicio agregado', 'ejercicios agregados')} a tu rutina`, `${plural(added, 'exercise', 'exercises')} added to your routine`)
      : T('Esos ejercicios ya estaban en tu rutina', 'Those exercises were already in your routine'));
    return;
  }
  const p = $('#preview'), ex = state.plan[ui.editDay].ex, old = ex.find(e => e.id === f.dataset.id);
  const start = (f.dataset.start || '').split('\u0001'), names = [...f.elements].filter(x => x.name).map(x => x.name);
  const same = (...n) => n.every(x => f.elements[x].value === start[names.indexOf(x)]);
  // Si no se tocaron los números, se conserva el objetivo y el peso tal como estaban (por ejemplo "1x6a8, 1x8").
  const target = old && f.dataset.complex === 'true' && same('sets', 'reps', 'max') ? old.target : targetFrom(f);
  const problem = !val('name') ? T('Escribe el nombre del ejercicio.', 'Enter the exercise name.')
    : !target ? T('Escribe las series (1 a 20) y las repeticiones.', 'Enter the sets (1 to 20) and the reps.') : '';
  if (problem) { p.textContent = problem; p.classList.add('error'); return; }
  const num = val('weight').replace(',', '.');
  const weight = old && f.dataset.weight === 'false' && same('weight', 'unit') ? old.weight : num ? `${num} ${f.elements.unit.value}` : '';
  const data = { name: val('name'), target, weight, machine: val('machine').slice(0, 80), setup: val('setup').slice(0, 160) };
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
  cardioTick();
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
  save(); draw(); toast(T('Foto guardada', 'Photo saved'));
};
window.onPhotoError = () => toast(T('No se pudo guardar la foto. Intenta de nuevo.', 'The photo couldn’t be saved. Try again.'));
window.onPdfError = () => toast(T('No se pudo leer ese PDF. Puede estar dañado o tener contraseña.', 'That PDF couldn’t be read. It may be damaged or password-protected.'));
window.onBackupInfo = () => { readBackup(); if (ui.tab === 'ajustes' && !sheet.open) draw(); };
window.onImport = text => {
  let data;
  try { data = normalize(JSON.parse(text)); } catch (e) { return toast(T('Ese archivo no es un respaldo de Entreno', 'That file isn’t an Entreno backup')); }
  const n = Object.keys(data.sessions).length;
  ask(T('¿Restaurar este respaldo?', 'Restore this backup?'), T(`Reemplaza la rutina y los registros de este celular. El respaldo tiene ${plural(n, 'entrenamiento', 'entrenamientos')}.`,
    `It replaces the routine and logs on this phone. The backup has ${plural(n, 'workout', 'workouts')}.`),
    T('Restaurar', 'Restore'), () => {
      if (native) native.cancelRest();
      blockedSave = false;
      state = { ...data, timer: null, onboarded: true, lang: state.lang };
      Object.assign(ui, { openEx: undefined, openSet: null, editDay: null, date: null, sum: null });
      save(); toast(T('Respaldo restaurado', 'Backup restored'));
    });
};

if (native && native.setLanguage) native.setLanguage(LANG);
draw();
if (blockedSave) toast(T('No se pudieron leer los datos guardados. Restaura un respaldo en Ajustes.', 'Saved data couldn’t be read. Restore a backup in Settings.'));
else if (!state.onboarded) welcome();
setInterval(() => { cardioTick(); drawRest(); }, 250);
if (!native) {
  loadWebPhotos();
  // Pide al navegador que no borre los datos si le falta espacio.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
}
