import * as E from './engine.js';
import { icon } from './icons.js';

const $ = s => document.querySelector(s), root = $('#app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------- saved progress ----------
const KEY = 'proxima.v1';
const fresh = () => ({ v: 1, cards: {}, parts: {}, dlg: {}, days: {}, from4: 1, set: { goal: 30, date: '2027-03-02', dmode: 'build' }, ses: null });
const load = o => { const f = fresh(); if (o && !o.from4) E.moveDayStart(o); return { ...f, ...o, set: { ...f.set, ...o?.set } }; };
let S; try { S = load(JSON.parse(localStorage.getItem(KEY))); } catch { S = fresh(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { alert('Your phone could not save your progress. Free up some storage, then export a backup in Settings.'); } };
const today = () => S.days[E.dayKey()] ??= { xp: 0, ms: 0, neu: 0, rev: 0, ok: 0, no: 0, goal: S.set.goal };
const mins = ms => { const m = Math.floor(ms / 6e4); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const sum = (ds, k) => ds.reduce((a, d) => a + (d[k] || 0), 0);

// ---------- course ----------
const { courses, gloss } = await (await fetch('data/courses.json')).json();
const lines = courses.flatMap(c => c.lines), lessons = lines.flatMap(l => l.lessons.map(x => Object.assign(x, { color: l.color })));
const sent = {}, home = {}; for (const l of lessons) for (const s of l.sentences) { sent[s.id] = s; home[s.id] = l; }
const known = w => !!gloss[w];
const doneParts = l => E.parts(l).filter((_, i) => S.parts[`${l.id}#${i}`]).length;
const lessonDone = l => doneParts(l) === E.parts(l).length && l.dialogues.every((_, i) => S.dlg[`${l.id}#${i}`]);
const due = () => Object.entries(S.cards).filter(([id, c]) => sent[id] && E.isDue(c)).sort((a, b) => a[1].due - b[1].due).map(([id, card]) => ({ s: sent[id], card }));
function next() {
  const d = due(); if (d.length) return { act: 'review', label: `Review ${plural(Math.min(d.length, 20), 'sentence')}`, sub: d.length > 20 ? `${d.length} are due today, in rounds of 20.` : 'These are ready to be refreshed.' };
  for (const l of lessons) {
    const p = E.parts(l).findIndex((_, i) => !S.parts[`${l.id}#${i}`]);
    if (p >= 0) return { act: 'part', arg: `${l.id}#${p}`, label: `Start ${l.title}`, sub: `Part ${p + 1} of ${E.parts(l).length} · ${E.parts(l)[p].length} new sentences`, l };
    const g = l.dialogues.findIndex((_, i) => !S.dlg[`${l.id}#${i}`]);
    if (g >= 0) return { act: 'dlg', arg: `${l.id}#${g}`, label: 'Start the dialogue', sub: `${l.dialogues[g].title}. ${l.dialogues[g].scene}`, l };
  }
}

// ---------- sound ----------
const player = new Audio(), blobs = {}; let unlocked = false;
document.addEventListener('pointerdown', () => { // iPhones only allow sound after a first tap
  if (unlocked) return; unlocked = true;
  player.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; player.play().catch(() => {});
}, { capture: true });
let playing = 0;
async function play(key, slow, text) {
  const me = ++playing;
  try {
    if (!blobs[key]) { const r = await fetch(`audio/${key}.m4a`); if (!r.ok) throw 0; blobs[key] = URL.createObjectURL(await r.blob()); }
    if (me !== playing) return;
    player.src = blobs[key]; player.preservesPitch = true; player.defaultPlaybackRate = player.playbackRate = slow ? .65 : 1; await player.play();
  } catch (e) {
    if (e?.name === 'AbortError' || e?.name === 'NotAllowedError' || !text || !window.speechSynthesis || me !== playing) return;
    const u = new SpeechSynthesisUtterance(text); u.lang = 'es-MX'; u.rate = slow ? .6 : .95; speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
}
const hush = () => { playing++; player.pause(); };

// ---------- shared pieces ----------
const tapWords = es => esc(es).replace(/[\p{L}\p{N}]+/gu, w => `<span class="w" role="button" tabindex="0" data-act="gloss" data-arg="${w}">${w}</span>`);
const snd = (key, es, cls = '') => `<button class="snd ${cls}" data-act="play" data-arg="${key}" data-es="${esc(es)}" aria-label="Play">${icon.play}</button>`;
const slow = (key, es) => `<button class="link" data-act="slow" data-arg="${key}" data-es="${esc(es)}">Slower</button>`;
const dots = id => { const c = S.cards[id]; return `<span class="dots" role="img" aria-label="Strength ${c ? c.st + 1 : 0} of 6">${E.LADDER.map((_, i) => `<i class="${c && i <= c.st ? 'f' : ''}"></i>`).join('')}</span>`; };
const phrase = s => `<div class="phrase">${snd(s.id, s.es)}<div><div class="es" lang="es">${tapWords(s.es)}</div><div class="soft small">${esc(s.en)}</div></div>${dots(s.id)}</div>`;
const tabs = on => `<nav class="tabs">${[['home', 'Learn', 'map'], ['phrases', 'Phrases', 'list'], ['stats', 'Stats', 'chart'], ['settings', 'Settings', 'gear']].map(([a, t, i]) => `<button data-act="${a}" class="${a === on ? 'on' : ''}" ${a === on ? 'aria-current="page"' : ''}>${icon[i]}${t}</button>`).join('')}</nav>`;
let view = 'home', query = '', updated = false;
const show = (html, top = true, move = '') => {
  document.querySelector('div.pop')?.remove(); root.innerHTML = html; if (top) scrollTo(0, 0);
  if (move) root.firstElementChild.classList.add(move); // push: a page comes in from the right, pop: back the way it came
  const bar = $('.track i'); if (bar) { bar.getBoundingClientRect(); bar.style.width = bar.dataset.to; }
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- pages ----------
function Home() {
  if (updated) return location.reload(); // a new version is ready
  const back = ['lesson', 'practice'].includes(view); view = 'home'; const t = today(), n = next(), min = Math.floor(t.ms / 6e4), goal = S.set.goal;
  const days = Math.round((new Date(S.set.date + 'T00:00') - new Date(E.dayKey() + 'T00:00')) / E.DAY), xp = sum(Object.values(S.days), 'xp'), run = E.streak(S.days);
  show(`<main class="page"><div class="top"><h1>${days > 0 ? `${plural(days, 'day')} to Mexico City` : '¡Ya estás en México!'}</h1>
    <button class="stats" data-act="stats" aria-label="${plural(run, 'day')} in a row, ${xp} points. Open statistics"><span><b>${icon.flame}${run}</b>${run === 1 ? 'day' : 'days'} in a row</span><span><b>${icon.star}${xp}</b>points</span></button></div>
  <section class="card today">${S.ses ? `<div><h2>Pick up where you left off</h2><p class="soft">${S.ses.steps.length - S.ses.i} exercises left.</p></div><button class="btn" data-act="resume">Continue</button><button class="btn quiet" data-act="drop">Leave this session</button>`
    : n ? `<div><h2>Next up</h2><p class="soft">${esc(n.sub)}</p></div><button class="btn" data-act="${n.act}" data-arg="${n.arg || ''}">${esc(n.label)}</button>`
    : `<div><h2>You finished every station</h2><p class="soft">Reviews keep coming. It's time to add the next weeks.</p></div>`}
    <div><div class="row small"><span class="soft">Today</span><b>${min} of ${goal} min</b></div><div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, min / goal * 100)}%"></i></div></div>
    ${!S.ses && learned().length ? '<button class="btn quiet" data-act="choose-practice">Practice what I learned</button>' : ''}</section>
  ${lines.map((l, i) => `<section class="${l.color}"><div class="lhead"><b>${i + 1}</b><div><h2 lang="es">${esc(l.title)}</h2><span class="soft small">${esc(l.sub)}</span></div></div>
    ${l.lessons.map(x => `<button class="stop ${lessonDone(x) ? 'done' : n?.l === x ? 'now' : ''}" data-act="lesson" data-arg="${x.id}"><div class="tile">${icon[x.icon] || icon.star}</div><div><b lang="es">${esc(x.title)}</b><span class="soft small">${esc(x.sub)}</span></div><span class="soft small">${lessonDone(x) ? 'Done' : doneParts(x) ? `${doneParts(x)}/${E.parts(x).length}` : ''}</span></button>`).join('')}</section>`).join('')}
  </main>${tabs('home')}`, true, back ? 'pop' : '');
}
const tip = t => t ? `<div class="card tip"><h2>${esc(t.title)}</h2>${t.body.reduce((h, b) => Array.isArray(b) ? (h.endsWith('</table>') ? h.slice(0, -8) : h + '<table>') + `<tr><td lang="es">${esc(b[0])}</td><td>${esc(b[1])}</td></tr></table>` : h + `<p>${esc(b)}</p>`, '')}</div>` : '';
function Lesson(id) {
  view = 'lesson'; const l = lessons.find(x => x.id === id);
  show(`<main class="page ${l.color}"><button class="back" data-act="home" aria-label="Back">${icon.left}</button><h1 lang="es">${esc(l.title)}</h1><p class="soft">${esc(l.sub)}</p>
  <section class="sect">${E.parts(l).map((p, i) => { const k = `${l.id}#${i}`; return `<button class="btn ${S.parts[k] ? 'quiet' : ''}" data-act="part" data-arg="${k}">${S.parts[k] ? 'Repeat' : 'Start'} part ${i + 1}</button>`; }).join('')}
  ${l.dialogues.map((d, i) => { const k = `${l.id}#${i}`; return `<button class="btn quiet" data-act="dlg" data-arg="${k}">${S.dlg[k] ? 'Repeat dialogue' : 'Dialogue'}: ${esc(d.title)}</button>`; }).join('')}</section>
  <section class="sect">${tip(l.tip)}</section>
  <section class="sect" style="gap:0"><h2 style="margin-bottom:8px">Sentences</h2>${l.sentences.map(phrase).join('')}</section></main>`, true, 'push');
}
const phraseList = () => {
  const q = E.strip(query.toLowerCase().trim());
  const out = lessons.map(l => [l, l.sentences.filter(s => !q || E.strip((s.es + ' ' + s.en).toLowerCase()).includes(q))]).filter(x => x[1].length);
  return out.length ? out.map(([l, s]) => `<section class="sect" style="gap:0"><h2 lang="es" style="margin-bottom:8px">${esc(l.title)}</h2>${s.map(phrase).join('')}</section>`).join('') : '<p class="soft" style="margin-top:20px">Nothing matches. Try a shorter word, in English or Spanish.</p>';
};
function Phrases() {
  view = 'phrases'; show(`<main class="page"><h1>Phrases</h1><p class="soft" style="margin:4px 0 14px">Look something up when you need it. Tap a word for its meaning.</p><input type="search" id="q" placeholder="Search English or Spanish" aria-label="Search phrases" value="${esc(query)}"><div id="list">${phraseList()}</div></main>${tabs('phrases')}`);
  $('#q').oninput = e => { query = e.target.value; $('#list').innerHTML = phraseList(); };
}
let month = '', picked = ''; // what the calendar shows
function Stats(top = true) {
  view = 'stats'; const now = E.dayKey(), days = Object.keys(S.days).filter(k => S.days[k].xp).sort(), all = Object.values(S.days);
  month ||= now.slice(0, 7); picked ||= now;
  const run = E.streak(S.days), doneToday = !!S.days[now]?.xp, xp = sum(all, 'xp'), first = (days[0] || now).slice(0, 7), date = (k, o) => new Date(k + 'T12:00').toLocaleDateString('en-GB', o);
  const met = d => d.ms >= (d.goal || S.set.goal) * 6e4, inMonth = days.filter(k => k.startsWith(month)), d = S.days[picked], did = d && (d.xp || d.ms >= 6e4);
  const cell = k => { if (!k) return '<i></i>'; const x = S.days[k], on = x?.xp, full = on && met(x); return `<button data-act="day" data-arg="${k}" class="${full ? 'full' : on ? 'on' : ''} ${k === now ? 'now' : ''} ${k === picked ? 'sel' : ''}" ${k > now ? 'disabled' : ''} ${k === picked ? 'aria-pressed="true"' : ''} aria-label="${date(k, { day: 'numeric', month: 'long' })}, ${full ? 'daily goal reached' : on ? 'practiced' : 'no practice'}">${+k.slice(8)}</button>`; };
  const c = Object.entries(S.cards).filter(([id]) => sent[id]).map(x => x[1]), total = Object.keys(sent).length, strong = c.filter(x => x.st >= 3).length, learning = c.length - strong;
  const right = sum(all, 'ok'), wrong = sum(all, 'no'); // counted per day since the Stats page exists
  const line = (a, b) => `<div class="row"><dt>${a}</dt><dd>${b}</dd></div>`;
  show(`<main class="page"><h1>Stats</h1>
  <section class="two"><div class="card"><b class="num">${icon.flame}${run}</b><h2>${run === 1 ? 'Day' : 'Days'} in a row</h2><p class="soft small">${run && !doneToday ? 'Practice today to keep it going.' : days.length ? `Your longest is ${plural(E.longest(S.days), 'day')}.` : 'One right answer starts it.'}</p></div>
  <div class="card"><b class="num">${icon.star}${xp}</b><h2>Points</h2><p class="soft small">You get 10 for every right answer.</p></div></section>
  <section class="card cal"><div class="row"><button data-act="month" data-arg="-1" aria-label="Previous month" ${month <= first ? 'disabled' : ''}>${icon.left}</button><h2>${date(month + '-01', { month: 'long', year: 'numeric' })}</h2><button data-act="month" data-arg="1" aria-label="Next month" ${month >= now.slice(0, 7) ? 'disabled' : ''}>${icon.right}</button></div>
    <div class="grid">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(x => `<span>${x}</span>`).join('')}${E.monthDays(month).map(cell).join('')}</div>
    <div class="key small"><span><i class="on"></i>Practiced</span><span><i class="full"></i>Daily goal reached</span></div>
    <div class="picked"><h2>${picked === now ? 'Today' : date(picked, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>${did ? `<dl>${line('Time', mins(d.ms))}${line('Points', d.xp)}${line('New sentences', d.neu || 0)}${line('Sentences reviewed', d.rev || 0)}</dl>` : `<p class="soft">${picked === now ? 'No practice yet today.' : 'No practice on this day.'}</p>`}</div>
    <p class="soft small">${plural(inMonth.length, 'day')} practiced this month, ${mins(sum(inMonth.map(k => S.days[k]), 'ms'))} in total. A day ends at 4 in the morning.</p></section>
  <section class="card know"><h2>Your ${total} sentences</h2><div class="split" aria-hidden="true"><i style="flex:${strong}"></i><i style="flex:${learning}"></i><i style="flex:${total - c.length}"></i></div>
    <dl>${line('<i></i>Well known', strong)}${line('<i></i>Still learning', learning)}${line('<i></i>Not started', total - c.length)}</dl><p class="soft small">A sentence is well known after three correct reviews. Mistakes move it back.</p></section>
  <section class="card"><h2>All time</h2><dl>${line('Days practiced', days.length)}${line('Time studied', mins(sum(all, 'ms')))}${line('Right answers', right + wrong ? `${Math.round(right / (right + wrong) * 100)}%` : 'No data yet')}${line('Reviews ready now', due().length)}</dl></section></main>${tabs('stats')}`, top);
}
async function Settings() {
  view = 'settings';
  show(`<main class="page"><h1>Settings</h1>
  <section class="sect"><label class="set">Daily goal<select id="goal">${[15, 30, 45, 60].map(m => `<option value="${m}" ${m === S.set.goal ? 'selected' : ''}>${m} minutes</option>`).join('')}</select></label>
  <label class="set">Moving day<input type="date" id="date" value="${S.set.date}"></label></section>
  <section class="sect"><h2>Backup</h2><p class="soft">Your progress is stored only on this phone. Save a copy to Files now and then.</p><button class="btn quiet" data-act="export">Save a backup</button><button class="btn quiet" data-act="import">Restore a backup</button><input type="file" id="file" accept=".json,application/json" hidden></section>
  <section class="sect"><h2>Offline</h2><p class="soft" id="off">Checking offline audio…</p></section></main>${tabs('settings')}`);
  $('#goal').onchange = e => { S.set.goal = +e.target.value; today().goal = S.set.goal; save(); };
  $('#date').onchange = e => { if (e.target.value) { S.set.date = e.target.value; save(); } };
  $('#file').onchange = async e => {
    try { const o = JSON.parse(await e.target.files[0].text()); if (o.v !== 1 || typeof o.cards !== 'object' || !o.days) throw 0;
      if (confirm('Replace the progress on this phone with the backup?')) { S = load(o); save(); Home(); }
    } catch { alert('That file is not a Próxima backup. Choose the .json file you saved from this page.'); }
  };
  const n = window.caches ? (await (await caches.open('audio')).keys()).length : 0;
  if ($('#off')) $('#off').textContent = n >= audioTotal ? 'All audio is saved. The app works without internet.' : `${n} of ${audioTotal} recordings are saved for offline use.`;
}
const audioTotal = new Set([...Object.keys(sent), ...lessons.flatMap(l => l.dialogues.flatMap(d => d.turns.map(t => t.a)))]).size;
async function exportBackup() {
  const f = new File([JSON.stringify(S)], `proxima-backup-${E.dayKey()}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch {} return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click();
}

// ---------- exercises ----------
let X = null, last = 0; // X: what's on screen now
const tick = () => { const n = Date.now(); if (last) today().ms += Math.min(n - last, 6e4); last = n; };
function start(kind, steps, key = '') { S.ses = { kind, key, steps, i: 0, right: 0, wrong: 0, graded: {}, neu: 0 }; save(); last = Date.now(); Step(); }
const startPart = k => { const [id, i] = k.split('#'), l = lessons.find(x => x.id === id); const st = E.lessonSteps(E.parts(l)[i]); start('lesson', i === '0' && l.tip && !S.parts[k] ? [{ t: 'tip', id: st[0].id }, ...st] : st, k); };
// ---------- free practice ----------
const TASK = { tiles: 'Build the sentence', blank: 'Fill in the blank', listen: 'What do you hear?', mean: 'Listen and translate', speak: 'Say it in Spanish', type: 'Write it in Spanish' };
const MARK = { speak: '🎤', mean: '🇬🇧' }, mark = t => MARK[t] ? `<span class="mark" aria-hidden="true">${MARK[t]}</span>` : '';
const task = (t, name = TASK[t]) => `<h1 class="task">${mark(t)}${name}</h1>`;
const learned = () => Object.entries(S.cards).filter(([id]) => sent[id]).sort((a, b) => a[1].st - b[1].st || b[1].miss - a[1].miss).map(([id]) => sent[id]); // weakest first
const chosen = () => E.TYPES.filter(t => (S.set.tasks || E.TYPES).includes(t));
function Practice(top = true) {
  view = 'practice'; const all = learned(), on = chosen(), sizes = [10, 20, 50].filter(n => n < all.length), size = sizes.includes(S.set.many) ? S.set.many : 0, n = size || all.length;
  show(`<main class="page"><button class="back" data-act="home" aria-label="Back">${icon.left}</button><h1>Practice</h1><p class="soft">Go through the ${plural(all.length, 'sentence')} you have learned, with the tasks you want.</p>
  <section class="sect"><div class="row"><h2>Which tasks?</h2><button class="link" data-act="tasks">${on.length === E.TYPES.length ? 'Clear all' : 'Select all'}</button></div>
    ${E.TYPES.map(t => `<button class="pickt t-${t}" data-act="task" data-arg="${t}" role="checkbox" aria-checked="${on.includes(t)}"><i>${on.includes(t) ? icon.check : ''}</i><span>${TASK[t]}</span>${mark(t)}</button>`).join('')}</section>
  ${sizes.length ? `<section class="sect"><h2>How many sentences?</h2><div class="seg wide">${[...sizes, 0].map(k => `<button data-act="many" data-arg="${k}" class="${k === size ? 'on' : ''}" aria-pressed="${k === size}">${k || `All ${all.length}`}</button>`).join('')}</div>${size ? '<p class="soft small">You get the ones you know least.</p>' : ''}</section>` : ''}
  <section class="sect"><button class="btn" data-act="practice" ${on.length ? '' : 'disabled'}>${on.length ? `Start ${plural(n, 'exercise')}` : 'Choose at least one task'}</button><p class="soft small">${on.length > 1 ? 'Each sentence comes once, in one of your tasks. ' : ''}You can stop any time and continue later. Your review plan stays the same.</p></section></main>`, top, top ? 'push' : '');
}
let shown = 0; // where the progress bar was
const frame = (body, foot, p) => { const to = Math.max(3, p * 100), from = Math.abs(to - shown) > 20 ? to : shown; shown = to; return `<div class="ex"><div class="exh"><button data-act="quit" aria-label="Close">${icon.close}</button><div class="track" role="progressbar" aria-valuenow="${Math.round(p * 100)}"><i style="width:${from}%" data-to="${to}%"></i></div></div><div class="exb">${body}</div><div class="exf" id="foot">${foot}</div></div>`; };
const tilesUI = () => `<div class="ans" lang="es" aria-label="Your answer">${X.pick.map((i, n) => `<button class="tl" data-tile="${i}" data-act="unpick" data-arg="${n}">${X.tl[i]}</button>`).join('')}</div><div class="bank" lang="es">${X.tl.map((w, i) => `<button class="tl ${X.pick.includes(i) ? 'used' : ''}" data-tile="${i}" data-act="pick" data-arg="${i}">${w}</button>`).join('')}</div>`;
const typeUI = (en = false) => `<input class="type" id="in" lang="${en ? 'en' : 'es'}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="Type it in ${en ? 'English' : 'Spanish'}" aria-label="Your answer">${en ? '' : `<div class="acc" lang="es">${[...'áéíóúñ'].map(c => `<button data-act="acc" data-arg="${c}">${c}</button>`).join('')}</div>`}`;

const sayUI = () => `<p class="soft hint">Say it out loud, then check yourself. Or tap the field and dictate it with your keyboard.</p><input class="type" id="in" lang="es" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="Dictate it in Spanish" aria-label="Dictate your answer, optional">`;
const sayBtn = '<button class="btn" id="say" data-act="check">Show the answer</button>';

function Step() {
  view = 'ex'; const q = S.ses; if (q.i >= q.steps.length) return Finish();
  let { t, id } = q.steps[q.i]; const s = sent[id]; if (!s) { q.i++; return Step(); }
  if (q.noSpeak && t === 'speak') { if (q.kind === 'lesson') { q.i++; return Step(); } t = 'type'; } // lessons already have a writing step
  if (q.noAudio && t === 'listen') t = 'tiles';
  const pool = home[id].sentences, typed = t === 'type' || t === 'listen';
  X = { t, s, typed, tl: E.tiles(s, pool), pick: [], done: false, tries: 0 };
  let body, foot = '<button class="btn" data-act="check" disabled>Check</button>';
  if (t === 'tip') { body = `<h1 lang="es">${esc(home[id].title)}</h1>${tip(home[id].tip)}`; foot = '<button class="btn" data-act="go">Got it</button>'; }
  if (t === 'intro') { body = `<h1 class="task">New sentence</h1><div class="mid">${snd(s.id, s.es, 'big')}${slow(s.id, s.es)}</div><div class="es" lang="es">${tapWords(s.es)}</div><p class="ask">${esc(s.en)}</p><p class="soft small">Say it out loud once. Tap a word for its meaning.</p>`; foot = '<button class="btn" data-act="go">Continue</button>'; }
  if (t === 'tiles') body = `${task(t)}<p class="ask">${esc(s.en)}</p>${tilesUI()}`;
  if (t === 'type') body = `${task(t)}<p class="ask">${esc(s.en)}</p>${typeUI()}`;
  if (t === 'listen') { body = `${task(t)}<div class="mid">${snd(s.id, s.es, 'big med')}${slow(s.id, s.es)}</div>${typeUI()}`; foot += '<button class="link" data-act="noaudio">I can\'t listen right now</button>'; }
  if (t === 'blank') { X.ch = E.choices(s, pool); body = `${task(t)}<p class="ask">${esc(s.en)}</p><div class="es" lang="es">${esc(s.es).replace(new RegExp(`(?<![\\p{L}])${s.blank}(?![\\p{L}])`, 'u'), '<span class="gap">&nbsp;</span>')}</div><div class="opts" lang="es">${X.ch.map((c, i) => `<button class="tl" data-act="choose" data-arg="${i}">${c}</button>`).join('')}</div>`; foot = ''; }
  if (t === 'mean') { body = `${task(t, q.noAudio ? 'What does it mean?' : undefined)}${q.noAudio ? `<div class="es" lang="es">${esc(s.es)}</div>` : `<div class="mid">${snd(s.id, s.es, 'big med')}${slow(s.id, s.es)}</div>`}${typeUI(true)}`; foot += `<div class="mid"><button class="link" data-act="reveal">I don't know</button>${q.noAudio ? '' : '<button class="link" data-act="noaudio">I can\'t listen now</button>'}</div>`; }
  if (t === 'speak') { body = `${task(t)}<p class="ask">${esc(s.en)}</p>${sayUI()}`; foot = sayBtn + '<button class="link" data-act="nospeak">I can\'t speak right now</button>'; }
  show(frame(body, foot, q.i / q.steps.length)); $('.ex').classList.add('t-' + t, 'step');
  if (t === 'intro' || t === 'listen' || (t === 'mean' && !q.noAudio)) play(s.id, false, s.es); else hush();
  bindType();
}
function bindType() { const f = $('#in'); if (!f) return; const say = X.t === 'speak'; if (!say || S.set.dictate) f.focus({ preventScroll: true }); f.oninput = () => { if (say) $('#say').textContent = f.value.trim() ? 'Check' : 'Show the answer'; else $('[data-act=check]').disabled = !f.value.trim(); }; f.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); X.done ? act.go() : f.value.trim() && act.check(); } }; }
// Words travel between the word boxes and the answer. They start from where they are on screen, so quick taps never make them jump
const tileSpots = () => new Map([...document.querySelectorAll('.tl[data-tile]:not(.used)')].map(e => [e.dataset.tile, e]));
function redraw() {
  const was = new Map([...tileSpots()].map(([k, e]) => [k, e.getBoundingClientRect()]));
  const b = $('.bank'); b.previousElementSibling.remove(); b.outerHTML = tilesUI(); $('[data-act=check]').disabled = !X.pick.length;
  if (calm.matches) return;
  for (const [k, e] of tileSpots()) {
    const a = was.get(k), z = e.getBoundingClientRect(); if (!a) continue; const x = a.left - z.left, y = a.top - z.top;
    if (Math.abs(x) + Math.abs(y) > 1) e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.85,.25,1)' });
  }
}

function grade(ok, o = {}) {
  if (X.done) return; X.done = true; X.ok = ok;
  if (X.dlg) return dlgGrade(ok);
  const { s } = X, q = S.ses, note = o.note === 'accent' ? 'Mind the accents.' : o.note === 'typo' ? 'Right, with a small typo.' : '';
  X.undo = JSON.stringify({ card: S.cards[s.id] || null, q, day: today() });
  apply(ok);
  document.activeElement?.blur?.();
  $('.exb').querySelectorAll('button,input').forEach(b => { if (!b.matches('.snd,.link')) b.disabled = true; });
  $('#foot').outerHTML = `<div class="fb ${ok ? 'y' : 'n'}" id="foot" role="status"><h2>${ok ? icon.check + ['¡Muy bien!', '¡Eso!', '¡Perfecto!', '¡Órale!'][q.i % 4] : 'Not quite'}</h2>${note ? `<p>${note}</p>` : ''}<div class="row"><div><div class="es" lang="es">${tapWords(o.best && ok ? o.best : s.es)}</div><p class="small">${esc(s.en)}</p></div>${snd(s.id, s.es)}</div><button class="btn" data-act="go">Continue</button>${!ok && X.typed ? '<button class="link" data-act="override">My answer was also right</button>' : ''}</div>`;
  $('#foot .btn').focus({ preventScroll: true });
  play(s.id, false, s.es);
}
// Shows the answer and lets the learner judge: for speaking, and for translations with other wording
function reveal() {
  if (X.done) return; X.done = true; const { s } = X, v = $('#in')?.value.trim(); document.activeElement?.blur?.();
  if ($('#in')) $('#in').disabled = true;
  $('#foot').outerHTML = `<div class="fb c" id="foot" role="status"><h2>${X.t === 'speak' ? v ? 'Did you say it right?' : 'Did you say this?' : v ? 'Does yours mean the same?' : 'Here is the answer'}</h2><div class="row"><div><div class="es" lang="es">${tapWords(s.es)}</div><p>${esc(s.en)}</p></div>${snd(s.id, s.es)}</div>${v || X.t === 'speak' ? `<button class="btn" data-act="rate" data-arg="1">${X.t === 'mean' ? 'Yes, same meaning' : 'Yes, I got it'}</button><button class="btn quiet" data-act="rate" data-arg="0">Not yet</button>` : '<button class="btn" data-act="rate" data-arg="0">Continue</button>'}</div>`;
  $('#foot .btn').focus({ preventScroll: true }); play(s.id, false, s.es);
  if (X.dlg) { const b = $('.exb'); b.scrollTop = b.scrollHeight; }
}
function rate(ok) {
  if (!X.dlg) { apply(ok); return Step(); }
  score(ok); if (ok) D.n++; Turn();
}
function apply(ok) {
  const { s } = X, q = S.ses, d = today(); tick();
  if (q.kind === 'review' && !q.graded[s.id]) { S.cards[s.id] = E.schedule(S.cards[s.id], ok); q.graded[s.id] = 1; d.rev++; }
  if (ok) { q.right++; d.xp += 10; d.ok = (d.ok || 0) + 1; } else { q.wrong++; d.no = (d.no || 0) + 1; E.requeue(q.steps, q.i); }
  q.i++; save();
}
function Finish() {
  const q = S.ses, d = today();
  if (q.kind === 'lesson') { for (const id of new Set(q.steps.map(x => x.id))) if (!S.cards[id]) { S.cards[id] = E.schedule(null, true); q.neu++; d.neu++; } S.parts[q.key] = Date.now(); }
  S.ses = null; save(); last = 0; hush(); endPage(q.neu ? `${q.neu} new sentences` : q.kind === 'review' ? 'Review done' : 'Practice done', q.right, q.wrong, q.neu ? 'They come back tomorrow, just before you forget them.' : q.kind === 'review' ? 'What you knew now waits longer. What you missed returns tomorrow.' : '');
}
function endPage(title, right, wrong, text) {
  view = 'end'; const n = next(), min = Math.floor(today().ms / 6e4);
  show(`<div class="ex"><div class="exb" style="justify-content:center"><div class="big">+${right * 10}</div><h1>${esc(title)}</h1><p>${right + wrong ? `${Math.round(right / (right + wrong) * 100)}% right. ` : ''}${text}</p><div><div class="row small"><span class="soft">Today</span><b>${min} of ${S.set.goal} min</b></div><div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, min / S.set.goal * 100)}%"></i></div></div></div><div class="exf">${n ? `<p class="soft small" style="text-align:center">${esc(n.sub)}</p><button class="btn" data-act="${n.act}" data-arg="${n.arg || ''}">${esc(n.label)}</button>` : ''}<button class="btn quiet" data-act="home">Back to the map</button></div></div>`);
}

// ---------- dialogues ----------
let D = null;
function Dialogue(k) { const [id, i] = k.split('#'), l = lessons.find(x => x.id === id); D = { k, l, d: l.dialogues[i], n: 0, right: 0, wrong: 0 }; last = Date.now(); Turn(); }
function Turn() {
  view = 'dlg'; const { d, n, l } = D, t = d.turns[n];
  if (!t) { S.dlg[D.k] = Date.now(); save(); last = 0; hush(); return endPage(D.d.title, D.right, D.wrong, S.set.dmode === 'build' ? 'Try it again by speaking to make it stick.' : ''); }
  const s = { es: t.es, en: t.en, id: t.a }, speak = S.set.dmode === 'speak';
  X = { dlg: true, t: speak ? 'speak' : 'tiles', s, tl: E.tiles(s, d.turns), pick: [], done: false, tries: 0 };
  const hist = d.turns.slice(0, n + (t.who === 'A' ? 1 : 0)).map(x => `<div class="bub ${x.who === 'B' ? 'b' : ''}"><div class="es" lang="es">${x.who === 'A' ? tapWords(x.es) : esc(x.es)}</div><div class="soft small">${esc(x.en)}</div></div>`).join('');
  const seg = `<div class="seg">${[['build', 'Build'], ['speak', 'Speak']].map(([m, x]) => `<button data-act="dmode" data-arg="${m}" class="${S.set.dmode === m ? 'on' : ''}" aria-pressed="${S.set.dmode === m}">${x}</button>`).join('')}</div>`;
  const html = frame(`${n ? '' : `<div><h1>${esc(d.title)}</h1><p class="soft">${esc(d.scene)}</p></div>`}${hist}${t.who === 'B' ? `<div id="mine" style="display:grid;gap:14px"><p>${speak ? mark('speak') : ''}<span class="soft">Your turn:</span> <b>${esc(t.en)}</b></p>${speak ? sayUI() : tilesUI()}</div>` : ''}`,
    t.who === 'A' ? `<div class="mid">${snd(t.a, t.es)}${slow(t.a, t.es)}</div><button class="btn" data-act="turn">Continue</button>` : speak ? sayBtn + '<button class="link" data-act="dmode" data-arg="build">Build it from words instead</button>' : '<button class="btn" data-act="check" disabled>Check</button>', n / d.turns.length).replace('</div></div><div class="exb">', `</div>${seg}</div><div class="exb">`);
  show(html); $('.ex').classList.add('talk'); const b = $('.exb'); b.scrollTop = n ? b.scrollHeight : 0;
  if (t.who === 'A') play(t.a, false, t.es); else if (D.n && !speak) hush(); bindType();
}
const score = ok => { tick(); ok ? (D.right++, today().xp += 10, today().ok = (today().ok || 0) + 1) : (D.wrong++, today().no = (today().no || 0) + 1); save(); };
function dlgGrade(ok) {
  const { s } = X; score(ok);
  $('#mine').querySelectorAll('button').forEach(b => b.disabled = true);
  $('#foot').outerHTML = `<div class="fb ${ok ? 'y' : 'n'}" id="foot" role="status"><h2>${ok ? icon.check + '¡Muy bien!' : 'Not quite'}</h2><div class="row"><div class="es" lang="es">${tapWords(s.es)}</div>${snd(s.id, s.es)}</div><button class="btn" data-act="${ok ? 'turn' : 'again'}">${ok ? 'Continue' : 'Try again'}</button></div>`;
  play(s.id, false, s.es); const b = $('.exb'); b.scrollTop = b.scrollHeight;
}

// ---------- taps ----------
const act = {
  home: Home, phrases: Phrases, settings: Settings, stats: () => { month = picked = ''; Stats(); }, day: k => { picked = k; Stats(false); },
  month: n => { const [y, m] = month.split('-'); month = E.dayKey(new Date(y, m - 1 + +n, 1, 12)).slice(0, 7); Stats(false); }, lesson: Lesson, part: startPart, dlg: Dialogue,
  'choose-practice': () => Practice(), many: n => { S.set.many = +n; save(); Practice(false); },
  task: t => { const on = chosen(); S.set.tasks = on.includes(t) ? on.filter(x => x !== t) : [...on, t]; save(); Practice(false); },
  tasks: () => { S.set.tasks = chosen().length === E.TYPES.length ? [] : [...E.TYPES]; save(); Practice(false); },
  practice: () => { const all = learned(); start('extra', E.practiceSteps(all.slice(0, S.set.many || all.length), chosen())); },
  review: () => start('review', E.reviewSteps(due().slice(0, 20))), resume: () => { last = Date.now(); Step(); },
  drop: () => { if (confirm('Leave this session? Its remaining exercises will be discarded.')) { S.ses = null; save(); Home(); } },
  quit: () => { hush(); last = 0; save(); Home(); },
  play: (k, el) => play(k, false, el.dataset.es), slow: (k, el) => play(k, true, el.dataset.es),
  pick: i => { if (!X.done && !X.pick.includes(+i)) { X.pick.push(+i); redraw(); } }, unpick: n => { if (!X.done) { X.pick.splice(+n, 1); redraw(); } },
  acc: c => { const f = $('#in'), a = f.selectionStart; f.setRangeText(c, a, f.selectionEnd, 'end'); f.focus(); f.oninput(); },
  choose: (i, el) => { if (X.done) return; const w = X.ch[i], ok = w.toLowerCase() === X.s.blank.toLowerCase(); $('.gap').textContent = w; el.classList.add(ok ? 'right' : 'wrong'); if (!ok) $('.opts').children[X.ch.findIndex(c => c.toLowerCase() === X.s.blank.toLowerCase())].classList.add('right'); grade(ok); },
  check: () => {
    if (X.t === 'speak') { const v = $('#in').value.trim(); S.set.dictate = !!v; save(); return v && E.checkSaid(v, X.s) ? grade(true) : reveal(); } // remembers whether to open the keyboard next time
    if (X.t === 'mean') return E.checkEn($('#in').value, X.s.en) ? grade(true) : reveal(); const v = $('#in')?.value ?? X.pick.map(i => X.tl[i]).join(' '), r = E.check(v, X.s, known); if (!X.typed && r.note) r.ok = r.note === 'accent'; grade(r.ok, r);
  },
  go: () => { if (X.t === 'intro' || X.t === 'tip') { S.ses.i++; tick(); save(); } Step(); },
  override: () => { const u = JSON.parse(X.undo); S.ses = u.q; S.days[E.dayKey()] = u.day; if (u.card) S.cards[X.s.id] = u.card; else delete S.cards[X.s.id]; apply(true); Step(); },
  noaudio: () => { S.ses.noAudio = 1; save(); Step(); }, nospeak: () => { S.ses.noSpeak = 1; save(); Step(); },
  reveal, rate: v => rate(v === '1'), turn: () => { D.n++; Turn(); }, again: () => Turn(), dmode: m => { S.set.dmode = m; save(); if (!X.done) Turn(); },
  export: exportBackup, import: () => $('#file').click(),
  gloss: (w, el) => {
    const old = $('div.pop'); old?.remove(); if (old?.of === el) return;
    const p = document.createElement('div'); p.className = 'pop'; p.of = el; p.textContent = gloss[w.toLowerCase()] || '…'; document.body.append(p);
    const r = el.getBoundingClientRect(), W = p.offsetWidth; p.style.left = Math.max(8, Math.min(innerWidth - W - 8, r.left + r.width / 2 - W / 2)) + 'px';
    p.style.top = scrollY + (r.top > 60 ? r.top - p.offsetHeight - 6 : r.bottom + 6) + 'px'; p.style.transformOrigin = `${r.left + r.width / 2 - p.offsetLeft}px ${r.top > 60 ? '100%' : '0'}`; // grows out of the word
  },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el?.dataset.act !== 'gloss') $('div.pop')?.remove(); if (el && !el.disabled) act[el.dataset.act](el.dataset.arg, el); });
document.addEventListener('touchstart', () => {}, { passive: true }); // lets iPhones show the pressed state right on touch
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.w')) e.target.click(); });
// Keep the Check button above the phone keyboard
const vv = window.visualViewport, fit = () => { const r = document.documentElement; if ($('.ex')) scrollTo(0, 0); r.style.setProperty('--vh', vv.height + 'px'); r.style.setProperty('--vt', vv.offsetTop + 'px'); r.classList.toggle('kb', !!$('.ex') && r.clientHeight - vv.height > 150); const b = $('.exb'); if (view === 'dlg' && b && r.classList.contains('kb')) b.scrollTop = b.scrollHeight; };
if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
  // iPhones move the page while keyboards open, close or swap, sometimes without telling us, so check again afterwards
  const again = () => [100, 400, 900].forEach(ms => setTimeout(fit, ms));
  ['focusin', 'focusout', 'input', 'visibilitychange'].forEach(e => document.addEventListener(e, again)); addEventListener('scroll', () => { if ($('.ex')) again(); });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { last = 0; save(); } else { if (['ex', 'dlg'].includes(view)) last = Date.now(); if (view === 'home') Home(); } });

Home();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || location.search.includes('sw')))
{
  const had = !!navigator.serviceWorker.controller; // the very first visit is not an update
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return; updated = true; if (view === 'home') Home(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {}); }); // iPhones resume the app without restarting it
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => r.active.postMessage('cache-audio')).catch(() => {});
}
