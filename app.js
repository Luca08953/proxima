import * as E from './engine.js';
import { icon } from './icons.js';

const $ = s => document.querySelector(s), root = $('#app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------- saved progress ----------
const KEY = 'proxima.v1';
const fresh = () => ({ v: 1, cards: {}, parts: {}, dlg: {}, days: {}, set: { goal: 30, date: '2027-03-02', dmode: 'build' }, ses: null });
const load = o => { const f = fresh(); return { ...f, ...o, set: { ...f.set, ...o?.set } }; };
let S; try { S = load(JSON.parse(localStorage.getItem(KEY))); } catch { S = fresh(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { alert('Your phone could not save your progress. Free up some storage, then export a backup in Settings.'); } };
const today = () => S.days[E.dayKey()] ??= { xp: 0, ms: 0, neu: 0, rev: 0 };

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
const tabs = on => `<nav class="tabs">${[['home', 'Learn', 'map'], ['phrases', 'Phrases', 'list'], ['settings', 'Settings', 'gear']].map(([a, t, i]) => `<button data-act="${a}" class="${a === on ? 'on' : ''}" ${a === on ? 'aria-current="page"' : ''}>${icon[i]}${t}</button>`).join('')}</nav>`;
let view = 'home', query = '';
const show = (html, top = true) => { document.querySelector('.pop')?.remove(); root.innerHTML = html; if (top) scrollTo(0, 0); };

// ---------- pages ----------
function Home() {
  view = 'home'; const t = today(), n = next(), min = Math.floor(t.ms / 6e4), goal = S.set.goal;
  const days = Math.round((new Date(S.set.date + 'T00:00') - new Date().setHours(0, 0, 0, 0)) / E.DAY), xp = Object.values(S.days).reduce((a, d) => a + d.xp, 0);
  show(`<main class="page"><div class="top"><h1>${days > 0 ? `${plural(days, 'day')} to Mexico City` : '¡Ya estás en México!'}</h1>
    <div class="stats"><span aria-label="Streak in days">${icon.flame}${E.streak(S.days)}</span><span aria-label="Points">${icon.star}${xp}</span></div></div>
  <section class="card today">${S.ses ? `<div><h2>Pick up where you left off</h2><p class="soft">${S.ses.steps.length - S.ses.i} exercises left.</p></div><button class="btn" data-act="resume">Continue</button><button class="btn quiet" data-act="drop">Leave this session</button>`
    : n ? `<div><h2>Next up</h2><p class="soft">${esc(n.sub)}</p></div><button class="btn" data-act="${n.act}" data-arg="${n.arg || ''}">${esc(n.label)}</button>`
    : `<div><h2>You finished every station</h2><p class="soft">Reviews keep coming. It's time to add the next weeks.</p></div>`}
    <div><div class="row small"><span class="soft">Today</span><b>${min} of ${goal} min</b></div><div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, min / goal * 100)}%"></i></div></div>
    ${!S.ses && Object.keys(S.cards).length && !due().length ? '<button class="btn quiet" data-act="extra">Practice my weakest sentences</button>' : ''}</section>
  ${lines.map((l, i) => `<section class="${l.color}"><div class="lhead"><b>${i + 1}</b><div><h2 lang="es">${esc(l.title)}</h2><span class="soft small">${esc(l.sub)}</span></div></div>
    ${l.lessons.map(x => `<button class="stop ${lessonDone(x) ? 'done' : n?.l === x ? 'now' : ''}" data-act="lesson" data-arg="${x.id}"><div class="tile">${icon[x.icon] || icon.star}</div><div><b lang="es">${esc(x.title)}</b><span class="soft small">${esc(x.sub)}</span></div><span class="soft small">${lessonDone(x) ? 'Done' : doneParts(x) ? `${doneParts(x)}/${E.parts(x).length}` : ''}</span></button>`).join('')}</section>`).join('')}
  </main>${tabs('home')}`);
}
const tip = t => t ? `<div class="card tip"><h2>${esc(t.title)}</h2>${t.body.reduce((h, b) => Array.isArray(b) ? (h.endsWith('</table>') ? h.slice(0, -8) : h + '<table>') + `<tr><td lang="es">${esc(b[0])}</td><td>${esc(b[1])}</td></tr></table>` : h + `<p>${esc(b)}</p>`, '')}</div>` : '';
function Lesson(id) {
  view = 'lesson'; const l = lessons.find(x => x.id === id);
  show(`<main class="page ${l.color}"><button class="back" data-act="home" aria-label="Back">${icon.close}</button><h1 lang="es">${esc(l.title)}</h1><p class="soft">${esc(l.sub)}</p>
  <section class="sect">${E.parts(l).map((p, i) => { const k = `${l.id}#${i}`; return `<button class="btn ${S.parts[k] ? 'quiet' : ''}" data-act="part" data-arg="${k}">${S.parts[k] ? 'Repeat' : 'Start'} part ${i + 1}</button>`; }).join('')}
  ${l.dialogues.map((d, i) => { const k = `${l.id}#${i}`; return `<button class="btn quiet" data-act="dlg" data-arg="${k}">${S.dlg[k] ? 'Repeat dialogue' : 'Dialogue'}: ${esc(d.title)}</button>`; }).join('')}</section>
  <section class="sect">${tip(l.tip)}</section>
  <section class="sect" style="gap:0"><h2 style="margin-bottom:8px">Sentences</h2>${l.sentences.map(phrase).join('')}</section></main>`);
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
async function Settings() {
  view = 'settings'; const c = Object.values(S.cards), strong = c.filter(x => x.st >= 3).length, mins = Math.round(Object.values(S.days).reduce((a, d) => a + d.ms, 0) / 6e4);
  show(`<main class="page"><h1>Settings</h1>
  <section class="card" style="margin-top:16px"><h2>Your progress</h2><p>${c.length} of ${Object.keys(sent).length} sentences started, ${strong} well known. ${plural(mins, 'minute')} studied in total.</p></section>
  <section class="sect"><label class="set">Daily goal<select id="goal">${[15, 30, 45, 60].map(m => `<option value="${m}" ${m === S.set.goal ? 'selected' : ''}>${m} minutes</option>`).join('')}</select></label>
  <label class="set">Moving day<input type="date" id="date" value="${S.set.date}"></label></section>
  <section class="sect"><h2>Backup</h2><p class="soft">Your progress is stored only on this phone. Save a copy to Files now and then.</p><button class="btn quiet" data-act="export">Save a backup</button><button class="btn quiet" data-act="import">Restore a backup</button><input type="file" id="file" accept=".json,application/json" hidden></section>
  <section class="sect"><h2>Offline and microphone</h2><p class="soft" id="off">Checking offline audio…</p><p class="soft">Speaking exercises use your phone's speech recognition, which may send audio to Apple or Google. Recordings you compare yourself never leave the phone.</p></section></main>${tabs('settings')}`);
  $('#goal').onchange = e => { S.set.goal = +e.target.value; save(); };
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
function extra() {
  const it = Object.entries(S.cards).filter(([id]) => sent[id]).sort((a, b) => a[1].st - b[1].st || b[1].miss - a[1].miss).slice(0, 15).map(([id, card]) => ({ s: sent[id], card }));
  start('extra', E.reviewSteps(it));
}
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let srBroken = !SR;
const frame = (body, foot, p) => `<div class="ex"><div class="exh"><button data-act="quit" aria-label="Close">${icon.close}</button><div class="track" role="progressbar" aria-valuenow="${Math.round(p * 100)}"><i style="width:${Math.max(3, p * 100)}%"></i></div></div><div class="exb">${body}</div><div class="exf" id="foot">${foot}</div></div>`;
const tilesUI = () => `<div class="ans" lang="es" aria-label="Your answer">${X.pick.map((i, n) => `<button class="tl" data-act="unpick" data-arg="${n}">${X.tl[i]}</button>`).join('')}</div><div class="bank" lang="es">${X.tl.map((w, i) => `<button class="tl ${X.pick.includes(i) ? 'used' : ''}" data-act="pick" data-arg="${i}">${w}</button>`).join('')}</div>`;
const typeUI = () => `<input class="type" id="in" lang="es" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="Type it in Spanish" aria-label="Your answer"><div class="acc" lang="es">${[...'áéíóúñ'].map(c => `<button data-act="acc" data-arg="${c}">${c}</button>`).join('')}</div>`;
const speakUI = () => srBroken
  ? `<div class="mid"><button class="snd big" id="mic" data-act="record" aria-label="Record yourself">${icon.mic}</button></div><p class="soft" id="said" style="text-align:center">Tap to record yourself, then compare.</p>`
  : `<div class="mid"><button class="snd big" id="mic" data-act="listen" aria-label="Start speaking">${icon.mic}</button></div><p class="soft" id="said" style="text-align:center" aria-live="polite">Tap and say it.</p>`;

function Step() {
  view = 'ex'; stopMic(); const q = S.ses; if (q.i >= q.steps.length) return Finish();
  let { t, id } = q.steps[q.i]; const s = sent[id]; if (!s) { q.i++; return Step(); }
  if (q.noSpeak && t === 'speak') t = 'listen'; if (q.noAudio && t === 'listen') t = 'tiles';
  const pool = home[id].sentences, typed = t === 'type' || (t === 'listen' && q.kind !== 'lesson');
  X = { t, s, typed, tl: E.tiles(s, pool), pick: [], done: false, tries: 0 };
  let body, foot = '<button class="btn" data-act="check" disabled>Check</button>';
  if (t === 'tip') { body = `<h1 lang="es">${esc(home[id].title)}</h1>${tip(home[id].tip)}`; foot = '<button class="btn" data-act="go">Got it</button>'; }
  if (t === 'intro') { body = `<h1>New sentence</h1><div class="mid">${snd(s.id, s.es, 'big')}${slow(s.id, s.es)}</div><div class="es" lang="es">${tapWords(s.es)}</div><p>${esc(s.en)}</p><p class="soft small">Say it out loud once. Tap a word for its meaning.</p>`; foot = '<button class="btn" data-act="go">Continue</button>'; }
  if (t === 'tiles') body = `<h1>Build the sentence</h1><p>${esc(s.en)}</p>${tilesUI()}`;
  if (t === 'type') body = `<h1>Write it in Spanish</h1><p>${esc(s.en)}</p>${typeUI()}`;
  if (t === 'listen') { body = `<h1>What do you hear?</h1><div class="mid">${snd(s.id, s.es, 'big')}${slow(s.id, s.es)}</div>${typed ? typeUI() : tilesUI()}`; foot += '<button class="link" data-act="noaudio">I can\'t listen right now</button>'; }
  if (t === 'blank') { X.ch = E.choices(s, pool); body = `<h1>Fill in the blank</h1><div class="es" lang="es">${esc(s.es).replace(new RegExp(`(?<![\\p{L}])${s.blank}(?![\\p{L}])`, 'u'), '<span class="gap">&nbsp;</span>')}</div><p>${esc(s.en)}</p><div class="opts" lang="es">${X.ch.map((c, i) => `<button class="tl" data-act="choose" data-arg="${i}">${c}</button>`).join('')}</div>`; foot = ''; }
  if (t === 'speak') { body = `<h1>Say it out loud</h1><div class="phrase" style="border:0">${snd(s.id, s.es)}<div class="es" lang="es">${tapWords(s.es)}</div></div><p>${esc(s.en)}</p>${speakUI()}`; foot = '<button class="link" data-act="nospeak">I can\'t speak right now</button>'; }
  show(frame(body, foot, q.i / q.steps.length));
  if (t === 'intro' || t === 'listen') play(s.id, false, s.es); else hush();
  bindType();
}
function bindType() { const f = $('#in'); if (!f) return; f.focus({ preventScroll: true }); f.oninput = () => { $('[data-act=check]').disabled = !f.value.trim(); }; f.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); X.done ? act.go() : f.value.trim() && act.check(); } }; }
function redraw() { const b = $('.bank'); b.previousElementSibling.remove(); b.outerHTML = tilesUI(); $('[data-act=check]').disabled = !X.pick.length; }

function grade(ok, o = {}) {
  if (X.done) return; X.done = true; stopMic(); X.ok = ok;
  if (X.dlg) return dlgGrade(ok, o);
  const { s } = X, q = S.ses, note = o.note === 'accent' ? 'Mind the accents.' : o.note === 'typo' ? 'Right, with a small typo.' : '';
  X.undo = JSON.stringify({ card: S.cards[s.id] || null, q, day: today() });
  apply(ok);
  document.activeElement?.blur?.();
  $('.exb').querySelectorAll('button,input').forEach(b => { if (!b.matches('.snd,.link')) b.disabled = true; });
  $('#foot').outerHTML = `<div class="fb ${ok ? 'y' : 'n'}" id="foot" role="status"><h2>${ok ? icon.check + ['¡Muy bien!', '¡Eso!', '¡Perfecto!', '¡Órale!'][q.i % 4] : 'Not quite'}</h2>${note ? `<p>${note}</p>` : ''}<div class="row"><div><div class="es" lang="es">${tapWords(o.best && ok ? o.best : s.es)}</div><p class="small">${esc(s.en)}</p></div>${snd(s.id, s.es)}</div><button class="btn" data-act="go">Continue</button>${!ok && X.typed ? '<button class="link" data-act="override">My answer was also right</button>' : ''}</div>`;
  $('#foot .btn').focus({ preventScroll: true });
  play(s.id, false, s.es);
}
function apply(ok) {
  const { s } = X, q = S.ses, d = today(); tick();
  if (q.kind === 'review' && !q.graded[s.id]) { S.cards[s.id] = E.schedule(S.cards[s.id], ok); q.graded[s.id] = 1; d.rev++; }
  if (ok) { q.right++; d.xp += 10; } else { q.wrong++; q.steps.splice(Math.min(q.i + 4, q.steps.length), 0, { t: X.t === 'speak' ? 'speak' : X.t, id: s.id }); }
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
  view = 'dlg'; stopMic(); const { d, n, l } = D, t = d.turns[n];
  if (!t) { S.dlg[D.k] = Date.now(); save(); last = 0; hush(); return endPage(D.d.title, D.right, D.wrong, S.set.dmode === 'build' ? 'Try it again by speaking to make it stick.' : ''); }
  const s = { es: t.es, en: t.en, id: t.a }, speak = S.set.dmode === 'speak';
  X = { dlg: true, t: speak ? 'speak' : 'tiles', s, tl: E.tiles(s, d.turns), pick: [], done: false, tries: 0 };
  const hist = d.turns.slice(0, n + (t.who === 'A' ? 1 : 0)).map(x => `<div class="bub ${x.who === 'B' ? 'b' : ''}"><div class="es" lang="es">${x.who === 'A' ? tapWords(x.es) : esc(x.es)}</div><div class="soft small">${esc(x.en)}</div></div>`).join('');
  const seg = `<div class="seg">${[['build', 'Build'], ['speak', 'Speak']].map(([m, x]) => `<button data-act="dmode" data-arg="${m}" class="${S.set.dmode === m ? 'on' : ''}" aria-pressed="${S.set.dmode === m}">${x}</button>`).join('')}</div>`;
  const html = frame(`${n ? '' : `<div><h1>${esc(d.title)}</h1><p class="soft">${esc(d.scene)}</p></div>`}${hist}${t.who === 'B' ? `<div id="mine" style="display:grid;gap:14px"><p><span class="soft">Your turn:</span> <b>${esc(t.en)}</b></p>${speak ? speakUI() : tilesUI()}</div>` : ''}`,
    t.who === 'A' ? `<div class="mid">${snd(t.a, t.es)}${slow(t.a, t.es)}</div><button class="btn" data-act="turn">Continue</button>` : speak ? '<button class="link" data-act="dmode" data-arg="build">Build it from words instead</button>' : '<button class="btn" data-act="check" disabled>Check</button>', n / d.turns.length).replace('</div></div><div class="exb">', `</div>${seg}</div><div class="exb">`);
  show(html); const b = $('.exb'); b.scrollTop = n ? b.scrollHeight : 0;
  if (t.who === 'A') play(t.a, false, t.es); else if (D.n && !speak) hush();
}
function dlgGrade(ok, o) {
  tick(); const { s } = X; ok ? (D.right++, today().xp += 10) : D.wrong++; save();
  $('#mine').querySelectorAll('button').forEach(b => b.disabled = true);
  $('#foot').outerHTML = `<div class="fb ${ok ? 'y' : 'n'}" id="foot" role="status"><h2>${ok ? icon.check + '¡Muy bien!' : 'Not quite'}</h2><div class="row"><div class="es" lang="es">${tapWords(s.es)}</div>${snd(s.id, s.es)}</div><button class="btn" data-act="${ok ? 'turn' : 'again'}">${ok ? 'Continue' : 'Try again'}</button></div>`;
  play(s.id, false, s.es); const b = $('.exb'); b.scrollTop = b.scrollHeight;
}

// ---------- microphone ----------
let rec = null, mr = null, stream = null, micTimer = 0;
function stopMic() { clearTimeout(micTimer); const r = rec; rec = null; try { r?.abort(); } catch {} if (mr?.state === 'recording') { mr.onstop = null; mr.stop(); } mr = null; stream?.getTracks().forEach(t => t.stop()); stream = null; }
const say = m => { const e = $('#said'); if (e) e.textContent = m; };
const micOn = on => $('#mic')?.classList.toggle('rec', on);
function useRecorder(msg) { srBroken = true; const m = $('#mic'); if (m) { m.dataset.act = 'record'; m.setAttribute('aria-label', 'Record yourself'); } micOn(false); say(msg); }
function listen() {
  if (rec) { try { rec.stop(); } catch {} return; }
  hush(); const r = rec = new SR(), x = X; r.lang = 'es-MX'; r.maxAlternatives = 3; r.interimResults = false; let got = false;
  const end = () => { if (rec === r) rec = null; clearTimeout(micTimer); micOn(false); };
  r.onresult = e => { got = true; if (x !== X) return; end();
    const alts = [...e.results[0]].map(a => a.transcript), targets = [x.s.es, ...(x.s.alt || [])];
    const best = Math.max(...alts.flatMap(a => targets.map(t => E.heard(a, t))));
    if (best >= .7) return grade(true); x.tries++;
    if (x.tries >= 3) return grade(false); say(`I heard "${alts[0]}". Try again.`);
  };
  r.onerror = e => { if (rec !== r) return; end(); got = true;
    if (e.error === 'no-speech' || e.error === 'aborted') say('I heard nothing. Tap and try again.');
    else if (e.error === 'not-allowed') useRecorder('Speech recognition is not allowed here. Tap to record yourself instead.');
    else useRecorder('Speech recognition is not available. Tap to record yourself instead.');
  };
  r.onend = () => { if (rec !== r) return; end(); if (!got) say('I heard nothing. Tap and try again.'); };
  try { r.start(); micOn(true); say('Listening…'); micTimer = setTimeout(() => { if (rec === r) { stopMic(); useRecorder('Speech recognition did not answer. Tap to record yourself instead.'); } }, 12000); } catch { end(); useRecorder('Speech recognition did not start. Tap to record yourself instead.'); }
}
async function record() {
  if (mr?.state === 'recording') return mr.stop();
  hush(); const x = X;
  try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); if (x !== X || x.done) return st.getTracks().forEach(t => t.stop()); stream = st; }
  catch { return selfRate('The microphone is blocked. Say it aloud, then compare with the original.'); }
  const bits = []; mr = new MediaRecorder(stream); const m = mr;
  m.ondataavailable = e => bits.push(e.data);
  m.onstop = () => { clearTimeout(micTimer); micOn(false); stream?.getTracks().forEach(t => t.stop()); stream = null; if (x !== X) return; const k = 'mine' + Date.now(); blobs[k] = URL.createObjectURL(new Blob(bits, { type: m.mimeType })); selfRate('Compare the two, then decide.', k); };
  m.start(); micOn(true); say('Recording. Tap again when you are done.'); micTimer = setTimeout(() => m.state === 'recording' && m.stop(), 12000);
}
function selfRate(msg, k) {
  say(msg); $('#foot').innerHTML = `<div class="mid">${k ? `<button class="link" data-act="play" data-arg="${k}">Play mine</button>` : ''}<button class="link" data-act="play" data-arg="${X.s.id}" data-es="${esc(X.s.es)}">Play the original</button></div><button class="btn" data-act="rate" data-arg="1">Sounded good</button><button class="btn quiet" data-act="rate" data-arg="0">Practice it again</button>`;
}

// ---------- taps ----------
const act = {
  home: Home, phrases: Phrases, settings: Settings, lesson: Lesson, part: startPart, dlg: Dialogue, extra,
  review: () => start('review', E.reviewSteps(due().slice(0, 20))), resume: () => { last = Date.now(); Step(); },
  drop: () => { if (confirm('Leave this session? Its remaining exercises will be discarded.')) { S.ses = null; save(); Home(); } },
  quit: () => { stopMic(); hush(); last = 0; save(); Home(); },
  play: (k, el) => play(k, false, el.dataset.es), slow: (k, el) => play(k, true, el.dataset.es),
  pick: i => { if (!X.done && !X.pick.includes(+i)) { X.pick.push(+i); redraw(); } }, unpick: n => { if (!X.done) { X.pick.splice(+n, 1); redraw(); } },
  acc: c => { const f = $('#in'), a = f.selectionStart; f.setRangeText(c, a, f.selectionEnd, 'end'); f.focus(); f.oninput(); },
  choose: (i, el) => { if (X.done) return; const w = X.ch[i], ok = w.toLowerCase() === X.s.blank.toLowerCase(); $('.gap').textContent = w; el.style.outline = `3px solid var(--${ok ? 'ok' : 'no'})`; grade(ok); },
  check: () => { const v = $('#in')?.value ?? X.pick.map(i => X.tl[i]).join(' '), r = E.check(v, X.s, known); if (!X.typed && r.note) r.ok = r.note === 'accent'; grade(r.ok, r); },
  go: () => { if (X.t === 'intro' || X.t === 'tip') { S.ses.i++; tick(); save(); } Step(); },
  override: () => { const u = JSON.parse(X.undo); S.ses = u.q; S.days[E.dayKey()] = u.day; if (u.card) S.cards[X.s.id] = u.card; else delete S.cards[X.s.id]; apply(true); Step(); },
  noaudio: () => { S.ses.noAudio = 1; save(); Step(); }, nospeak: () => { S.ses.noSpeak = 1; save(); Step(); },
  listen, record, rate: v => grade(v === '1'), turn: () => { D.n++; Turn(); }, again: () => Turn(), dmode: m => { S.set.dmode = m; save(); if (!X.done) Turn(); },
  export: exportBackup, import: () => $('#file').click(),
  gloss: (w, el) => {
    const old = $('.pop'); old?.remove(); if (old?.of === el) return;
    const p = document.createElement('div'); p.className = 'pop'; p.of = el; p.textContent = gloss[w.toLowerCase()] || '…'; document.body.append(p);
    const r = el.getBoundingClientRect(), W = p.offsetWidth; p.style.left = Math.max(8, Math.min(innerWidth - W - 8, r.left + r.width / 2 - W / 2)) + 'px';
    p.style.top = scrollY + (r.top > 60 ? r.top - p.offsetHeight - 6 : r.bottom + 6) + 'px';
  },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el?.dataset.act !== 'gloss') $('.pop')?.remove(); if (el && !el.disabled) act[el.dataset.act](el.dataset.arg, el); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.w')) e.target.click(); });
// Keep the Check button above the phone keyboard
const vv = window.visualViewport, fit = () => { document.documentElement.style.setProperty('--vh', vv.height + 'px'); if ($('.ex')) scrollTo(0, 0); };
if (vv) { vv.addEventListener('resize', fit); fit(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { last = 0; save(); } else { if (['ex', 'dlg'].includes(view)) last = Date.now(); if (view === 'home') Home(); } });

Home();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || location.search.includes('sw')))
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => r.active.postMessage('cache-audio')).catch(() => {});
