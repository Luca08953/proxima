import * as E from './engine.js';
import { icon } from './icons.js';

const $ = s => document.querySelector(s), root = $('#app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------- saved progress ----------
const KEY = 'proxima.v1';
const fresh = () => ({ v: 1, cards: {}, parts: {}, dlg: {}, days: {}, from4: 1, slip: {}, tasks: {}, vocab: {}, set: { goal: 30, date: '2027-03-02', dmode: 'build' }, ses: null });
const load = o => { const f = fresh(); if (o && !o.from4) E.moveDayStart(o); if (o && !o.slip) o.slip = Object.fromEntries(Object.entries(o.cards || {}).filter(x => x[1].miss).map(([id, x]) => [id, Math.min(8, x.miss * 2)])); return { ...f, ...o, set: { ...f.set, ...o?.set } }; };
let S; try { S = load(JSON.parse(localStorage.getItem(KEY))); } catch { S = fresh(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { alert('Your phone could not save your progress. Free up some storage, then export a backup in Settings.'); } };
const today = () => S.days[E.dayKey()] ??= { xp: 0, ms: 0, neu: 0, rev: 0, ok: 0, no: 0, goal: S.set.goal };
const mins = ms => { const m = Math.floor(ms / 6e4); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const sum = (ds, k) => ds.reduce((a, d) => a + (d[k] || 0), 0);

// ---------- course ----------
const { courses, gloss, say } = await (await fetch('data/courses.json')).json();
const lines = courses.flatMap(c => c.lines), lessons = lines.flatMap(l => l.lessons.map(x => Object.assign(x, { color: l.color })));
const sent = {}, home = {}; for (const l of lessons) for (const s of l.sentences) { sent[s.id] = s; home[s.id] = l; }
const known = w => !!gloss[w];
const canAdd = w => gloss[w] && gloss[w].toLowerCase() !== w; // not names
const wordCard = w => S.vocab[w] && gloss[w] ? { id: say[w], es: w, en: E.wordAsk(gloss[w]), w } : null;
const example = w => Object.values(sent).find(s => E.words(s.es.toLowerCase()).includes(w));
const myWords = () => Object.keys(S.vocab).filter(w => gloss[w]).sort((a, b) => S.vocab[b].at - S.vocab[a].at), dueWords = () => myWords().filter(w => E.wordDue(S.vocab[w]).length);
const doneParts = l => E.parts(l).filter((_, i) => S.parts[`${l.id}#${i}`]).length;
const lessonDone = l => doneParts(l) === E.parts(l).length && l.dialogues.every((_, i) => S.dlg[`${l.id}#${i}`]);
const due = () => Object.entries(S.cards).filter(([id, c]) => sent[id] && E.isDue(c)).sort((a, b) => a[1].due - b[1].due).map(([id, card]) => ({ s: sent[id], card }));
// The stops inside a lesson: its parts, then its dialogues
const subs = l => [...E.parts(l).map((p, i) => ({ act: 'part', key: `${l.id}#${i}`, name: `Part ${i + 1}`, done: !!S.parts[`${l.id}#${i}`], p })),
  ...l.dialogues.map((d, i) => ({ act: 'dlg', key: `${l.id}#${i}`, name: 'Dialogue', done: !!S.dlg[`${l.id}#${i}`], d }))];
const here = () => { for (const l of lessons) { const s = subs(l).find(x => !x.done); if (s) return { l, s }; } }; // where the metro stands
function next() {
  const d = due(); if (d.length) return { act: 'review', label: `Review ${plural(Math.min(d.length, 20), 'sentence')}`, big: 'Time to refresh', sub: d.length > 20 ? `${d.length} sentences are due today, in rounds of 20.` : `${plural(d.length, 'sentence')} you learned ${d.length === 1 ? 'is' : 'are'} ready to be repeated.` };
  const h = here(); if (!h) return; const { l, s } = h;
  if (s.act === 'part') return { act: 'part', arg: s.key, label: `Start ${l.title}, ${s.name.toLowerCase()}`, big: s.p[0].es, es: true, sub: `${l.title}: ${plural(s.p.length, 'new sentence')}`, l };
  return { act: 'dlg', arg: s.key, label: 'Start the dialogue', big: s.d.title, sub: s.d.scene, l };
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
const tapWords = es => esc(es).replace(/[\p{L}\p{N}]+/gu, w => `<span class="w ${S.vocab[w.toLowerCase()] ? 'mine' : ''}" role="button" tabindex="0" data-act="gloss" data-arg="${w}">${w}</span>`);
const snd = (key, es, cls = '') => `<button class="snd ${cls}" data-act="play" data-arg="${key}" data-es="${esc(es)}" aria-label="Play">${icon.play}</button>`;
const slow = (key, es) => `<button class="link" data-act="slow" data-arg="${key}" data-es="${esc(es)}">Slower</button>`;
const dots = (id, c = S.cards[id]) => { return `<span class="dots" role="img" aria-label="Strength ${c ? c.st + 1 : 0} of 6">${E.LADDER.map((_, i) => `<i class="${c && i <= c.st ? 'f' : ''}"></i>`).join('')}</span>`; };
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
  const back = ['lesson', 'practice'].includes(view), t = today(), n = next(), h = here(), goal = S.set.goal, run = E.streak(S.days); view = 'home'; paint();
  const days = Math.round((new Date(S.set.date + 'T00:00') - new Date(E.dayKey() + 'T00:00')) / E.DAY), left = S.ses && S.ses.steps.length - S.ses.i;
  const big = S.ses ? 'Pick up where you left off' : n ? n.big : 'You finished every station', sub = S.ses ? `${plural(left, 'exercise')} left.` : n ? n.sub : "Reviews keep coming. It's time to add the next weeks.";
  const stop = l => {
    const at = h?.l === l, all = subs(l), begun = all.some(x => x.done), over = all.every(x => x.done);
    return `<div class="stop ${over ? 'over' : ''}"><button class="r main ${begun || at ? 'on' : ''}" data-act="lesson" data-arg="${l.id}"><i></i><span><b lang="es">${esc(l.title)}</b><small>${esc(l.sub)}</small></span></button>
      ${all.map(s => at ? `<button class="r sub ${s.done || s === all.find(x => !x.done) ? 'on' : ''} ${s.done ? 'was' : ''}" data-act="${s.act}" data-arg="${s.key}" ${h.s.key === s.key && h.s.act === s.act ? 'data-here' : ''}><i></i><span>${s.name}<small>${s.done ? 'Done' : s.p ? plural(s.p.length, 'sentence') : esc(s.d.title)}</small></span></button>` : `<div class="r dot ${s.done ? 'on was' : ''}"><i></i></div>`).join('')}</div>`;
  };
  show(`<main class="page home"><div class="row top"><span class="soft">${days > 0 ? `${plural(days, 'day')} to Mexico City` : '¡Ya estás en México!'}</span><button class="link run" data-act="stats">${run ? `${plural(run, 'day')} in a row` : 'Start your streak'}</button></div>
  <section class="hero"><div class="goal"><div class="row"><h2>Today</h2><span>${Math.floor(t.ms / 6e4)} of ${goal} min</span></div><div class="bar"><i style="width:${Math.min(100, t.ms / 6e4 / goal * 100)}%"></i></div></div><h1 ${!S.ses && n?.es ? 'lang="es"' : ''} class="${big.length > 34 ? 'long' : ''}">${esc(big)}</h1><p>${esc(sub)}</p>
    ${S.ses ? '<button class="btn" data-act="resume">Continue</button><button class="link" data-act="drop">Leave this session</button>' : n ? `<button class="btn" data-act="${n.act}" data-arg="${n.arg || ''}">${esc(n.label)}</button>` : ''}
    ${!S.ses && learned().length ? '<button class="link" data-act="choose-practice">Practice what I learned</button>' : ''}
    ${!S.ses && dueWords().length ? `<button class="link" data-act="words">Practice my words (${Math.min(dueWords().length, 15)})</button>` : ''}</section>
  <div class="map"><h2>Your lessons</h2><p class="soft">Each stop is a lesson. Tap one to open it.</p>${lines.map((l, i) => { const n = l.lessons.filter(lessonDone).length, all = l.lessons.length, more = lines[i + 1];
    return `<section class="${l.color}"><h3 class="sign"><b>${i + 1}</b><span lang="es">${esc(l.title)}</span><small>${n} of ${all} done</small></h3>${l.lessons.map(stop).join('')}<div class="r end ${n === all ? 'on' : ''}"><i></i><span><b>End of line ${i + 1}</b><small>${more ? `Change here for line ${i + 2}, <span lang="es">${esc(more.title)}</span>` : 'More lines are on the way'}</small></span></div></section>`; }).join('')}</div></main>${tabs('home')}`, true, back ? 'pop' : '');
  ride(h);
}
// The app takes the colour of the line you are on
const paint = () => { document.documentElement.dataset.line = here()?.l.color || lines.at(-1).color; };
// The metro waits at your next stop. After you finish one, it drives there as soon as you can see it
function ride(h) {
  const to = $('[data-here]'); if (!to) return; const key = `${h.s.act}:${h.s.key}`, from = S.bus; S.bus = key; if (from !== key) save();
  to.querySelector('i').outerHTML = `<i class="bus">${icon.bus}</i>`;
  const all = lessons.flatMap(l => subs(l).map(s => `${s.act}:${s.key}`)), rows = [...document.querySelectorAll('.map .r:not(.main,.end)')], old = rows[all.indexOf(from)]; if (!from || from === key || !old || calm.matches) return;
  const bus = $('.bus'), y = old.getBoundingClientRect(), z = to.getBoundingClientRect(), gap = y.top + y.height / 2 - z.top - z.height / 2; bus.style.transform = `translateY(${gap}px)`;
  new IntersectionObserver((e, o) => { if (!e.some(x => x.isIntersecting)) return; o.disconnect(); bus.style.transform = ''; bus.animate([{ transform: `translateY(${gap}px)` }, { transform: 'none' }], { duration: 1100, delay: 250, fill: 'backwards', easing: 'cubic-bezier(.45,0,.2,1)' }); }, { threshold: 1, rootMargin: '0px 0px -90px' }).observe(to);
}
const spanish = x => esc(x).replace(/\*(.+?)\*/g, '<i lang="es">$1</i>'); // *stars* in the content
const tip = t => t ? `<div class="card tip"><h2>${spanish(t.title)}</h2>${t.body.reduce((h, b) => Array.isArray(b) ? (h.endsWith('</table>') ? h.slice(0, -8) : h + '<table>') + `<tr><td>${spanish(b[0])}</td><td>${spanish(b[1])}</td></tr></table>` : h + `<p>${spanish(b)}</p>`, '')}</div>` : '';
function Lesson(id) {
  view = 'lesson'; const l = lessons.find(x => x.id === id);
  show(`<main class="page ${l.color}"><button class="back" data-act="home" aria-label="Back">${icon.left}</button><h1 lang="es">${esc(l.title)}</h1><p class="soft">${esc(l.sub)}</p>
  <section class="sect">${subs(l).map((x, i, a) => `<button class="btn ${a.find(y => !y.done) === x ? '' : 'quiet'}" data-act="${x.act}" data-arg="${x.key}">${x.p ? `${x.done ? 'Repeat' : 'Start'} ${x.name.toLowerCase()}` : `${x.done ? 'Repeat dialogue' : 'Dialogue'}: ${esc(x.d.title)}`}</button>`).join('')}</section>
  <section class="sect">${tip(l.tip)}</section>
  <section class="sect" style="gap:0"><h2 style="margin-bottom:8px">Sentences</h2>${l.sentences.map(phrase).join('')}</section></main>`, true, 'push');
}
const phraseList = () => {
  const q = E.strip(query.toLowerCase().trim());
  const out = lessons.map(l => [l, l.sentences.filter(s => !q || E.strip((s.es + ' ' + s.en).toLowerCase()).includes(q))]).filter(x => x[1].length);
  return out.length ? out.map(([l, s]) => `<section class="sect" style="gap:0"><h2 lang="es" style="margin-bottom:8px">${esc(l.title)}</h2>${s.map(phrase).join('')}</section>`).join('') : '<p class="soft" style="margin-top:20px">Nothing matches. Try a shorter word, in English or Spanish.</p>';
};
let list = 'all';
const switcher = () => `<div class="seg wide">${[['all', 'All sentences'], ['mine', `My words${myWords().length ? ` (${myWords().length})` : ''}`]].map(([k, x]) => `<button data-act="list" data-arg="${k}" class="${k === list ? 'on' : ''}" aria-pressed="${k === list}">${x}</button>`).join('')}</div>`;
function Phrases() {
  view = 'phrases'; if (list === 'mine') return Words();
  show(`<main class="page"><h1>Phrases</h1>${switcher()}<p class="soft" style="margin:14px 0">Tap a word for its meaning, or to add it to your words.</p><input type="search" id="q" placeholder="Search English or Spanish" aria-label="Search phrases" value="${esc(query)}"><div id="list">${phraseList()}</div></main>${tabs('phrases')}`);
  $('#q').oninput = e => { query = e.target.value; $('#list').innerHTML = phraseList(); };
}
function Words(top = true) {
  const all = myWords(), n = dueWords().length, k = Math.min(n || all.length, 15), low = v => v.wes && v.wen ? (v.wes.st < v.wen.st ? v.wes : v.wen) : null;
  show(`<main class="page"><h1>Phrases</h1>${switcher()}${all.length ? `
    <section class="sect"><button class="btn ${n ? '' : 'quiet'}" data-act="words">${n ? `Practice ${plural(k, 'word')}` : 'Practice again anyway'}</button><p class="soft small">${n ? `From English to Spanish and back.${n > k ? ` ${n} are ready, in rounds of 15.` : ''}` : 'All done for now. Your words come back on their own.'}</p></section>
    <section style="margin-top:20px">${all.map(w => `<div class="phrase">${snd(say[w], w)}<div><div class="es" lang="es">${esc(w)}</div><div class="soft small">${esc(gloss[w])}</div></div>${dots('', low(S.vocab[w]))}<button class="del" data-act="delword" data-arg="${w}" aria-label="Remove ${w}">${icon.close}</button></div>`).join('')}</section>`
    : `<section class="sect"><h2>No words yet</h2><p class="soft">Tap any Spanish word in a lesson or in the sentences, then choose “Add to my words”. Here you practice them from English to Spanish and back.</p></section>`}</main>${tabs('phrases')}`, top);
}
let month = '', picked = '', open = ''; // what the calendar shows, and which detail is open
function Stats(top = true) {
  view = 'stats'; paint(); const now = E.dayKey(), days = Object.keys(S.days).filter(k => S.days[k].xp).sort(), has = k => !!S.days[k]?.xp;
  month ||= now.slice(0, 7); picked ||= now;
  const run = E.streak(S.days), first = (days[0] || now).slice(0, 7), date = (k, o) => new Date(k + 'T12:00').toLocaleDateString('en-GB', o), min = k => Math.floor((S.days[k]?.ms || 0) / 6e4), goal = S.set.goal;
  const list = E.monthDays(month), d = S.days[picked], did = d && (d.xp || d.ms >= 6e4);
  // each circle fills with that day's minutes, up to the daily goal
  const cell = (k, i) => { if (!k) return '<span></span>'; const on = has(k), f = on ? Math.max(.08, Math.min(1, min(k) / (S.days[k].goal || goal))) : 0, y = 30 - 28 * f, n = +k.slice(8);
    return `<button data-act="day" data-arg="${k}" class="${on ? 'on' : ''} ${f === 1 ? 'full' : ''} ${on && i % 7 > 0 && has(list[i - 1]) ? 'a' : ''} ${on && i % 7 < 6 && has(list[i + 1]) ? 'z' : ''} ${k === now ? 'now' : ''}" ${k > now ? 'disabled' : ''} aria-pressed="${k === picked}" aria-label="${date(k, { day: 'numeric', month: 'long' })}, ${on ? `${min(k)} minutes` : 'no practice'}"><svg viewBox="0 0 32 32" aria-hidden="true"><circle class="cup" cx="16" cy="16" r="14"/>${on ? `<clipPath id="d${n}"><rect x="0" y="${y}" width="32" height="32"/></clipPath><circle class="fill" cx="16" cy="16" r="14" clip-path="url(#d${n})"/>` : ''}<text x="16" y="20.500">${n}</text></svg></button>`; };
  const week = Array.from({ length: 7 }, (_, i) => { const x = new Date(now + 'T12:00'); x.setDate(x.getDate() - 6 + i); return E.dayKey(x); });
  const c = Object.entries(S.cards).filter(([id]) => sent[id]).map(x => x[1]), total = Object.keys(sent).length, strong = c.filter(x => x.st >= 3).length, learning = c.length - strong;
  const weak = weakList(), hard = E.TYPES.map(t => { const [a, b] = S.tasks[t] || [0, 0]; return [t, a + b ? Math.round(a / (a + b) * 100) : null]; }).sort((a, b) => (a[1] ?? 101) - (b[1] ?? 101)); // hardest first, not tried yet last
  const spent = Object.values(S.days).filter(x => x.xp || x.ms >= 6e4), all = sum(spent, 'ms');
  const m = min(now), part = Math.min(1, today().ms / 6e4 / goal);
  show(`<main class="page stat ${top ? 'in' : ''}"><h1>Stats</h1>
  <section class="now-row"><svg class="ring" viewBox="0 0 132 132" role="img" aria-label="${m} of ${goal} minutes today"><circle cx="66" cy="66" r="58"/>${part ? `<circle class="go" cx="66" cy="66" r="58" pathLength="100" stroke-dasharray="${part * 100} 100"/>` : ''}<text class="n" x="66" y="73">${m}</text><text x="66" y="92">of ${goal} min</text></svg>
    <div><b class="n">${plural(run, 'day')}</b><small>in a row</small><svg class="week" viewBox="0 0 132 18" role="img" aria-label="Practiced on ${week.filter(has).length} of the last 7 days">${week.map((k, i) => i && has(k) && has(week[i - 1]) ? `<path d="M${9 + (i - 1) * 19} 9h19"/>` : '').join('')}${week.map((k, i) => `<circle class="${has(k) ? 'on' : ''}" cx="${9 + i * 19}" cy="9" r="6"/>`).join('')}</svg></div>
    <div><b class="n">${mins(all)}</b><small>in total</small></div><div><b class="n">${mins(spent.length ? all / spent.length : 0)}</b><small>average per practice day</small></div></section>
  <section><div class="row month"><h2>${date(month + '-01', month.slice(0, 4) === now.slice(0, 4) ? { month: 'long' } : { month: 'long', year: 'numeric' })}</h2><span><button data-act="month" data-arg="-1" aria-label="Previous month" ${month <= first ? 'disabled' : ''}>${icon.left}</button><button data-act="month" data-arg="1" aria-label="Next month" ${month >= now.slice(0, 7) ? 'disabled' : ''}>${icon.right}</button></span></div>
    <div class="grid">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<span>${x}</span>`).join('')}${list.map(cell).join('')}</div>
    <div class="row picked"><b>${picked === now ? 'Today' : date(picked, { day: 'numeric', month: 'long' })}</b><span>${did ? `${min(picked)} min, ${d.neu || 0} new, ${d.rev || 0} reviewed` : '0 min'}</span></div></section>
  <section><h2>Sentences</h2><button class="known" data-act="more" data-arg="dots" aria-expanded="${open === 'dots'}" aria-label="${strong} known well, ${learning} still learning, ${total - c.length} not started"><span class="row"><b class="n">${c.length}</b><small>of ${total}</small></span><span class="dotg">${Array.from({ length: total }, (_, i) => `<i class="${i < strong ? 'k' : i < c.length ? 'l' : ''}"></i>`).join('')}</span>
    ${open === 'dots' ? `<span class="legend"><span><i class="k"></i>${strong} known well</span><span><i class="l"></i>${learning} learning</span><span><i></i>${total - c.length} to come</span></span>` : ''}</button></section>
  <section><h2>Tasks</h2><div class="hard">${hard.map(([t, p]) => `<button class="t-${t}" data-act="more" data-arg="${t}" aria-expanded="${open === t}" aria-label="${TASK[t]}, ${p === null ? 'no answers yet' : `${p}% right`}">${icon[t]}<span class="bar"><i style="width:${p || 0}%"></i></span><b>${p === null ? '' : p + '%'}</b>${open === t ? `<small>${TASK[t]}</small>` : ''}</button>`).join('')}</div></section>
  ${weak.length ? `<section><h2>Weak spots</h2><div>${weak.slice(0, 5).map(phrase).join('')}</div><button class="btn quiet" data-act="weak">Practice</button></section>` : ''}</main>${tabs('stats')}`, top);
}
const weakList = () => E.weakest(S).filter(id => sent[id]).map(id => sent[id]);
// ---------- home screen widget ----------
// Off until the learner turns it on. The code only reads. The key for writing stays on this phone (and in its backups)
const ONLINE = 'https://znqrzkbqccyiirdectxp.supabase.co/functions/v1/proxima-stats';
let sentCopy = '';
async function sendStats(stats = E.widgetStats(S, Object.keys(sent)), w = S.widget) {
  if (!w) return false; const body = JSON.stringify({ code: w.code, key: w.key, stats }); if (body === sentCopy) return true;
  try { const r = await fetch(ONLINE, { method: 'POST', body, keepalive: true }); if (r.ok) sentCopy = body; return r.ok; } catch { return false; } // offline: the next session sends it
}
const random = n => crypto.getRandomValues(new Uint8Array(n)), showCode = c => c.match(/.{4}/g).join('-');
async function Settings() {
  view = 'settings';
  show(`<main class="page"><h1>Settings</h1>
  <section class="sect"><label class="set">Daily goal<select id="goal">${[15, 30, 45, 60].map(m => `<option value="${m}" ${m === S.set.goal ? 'selected' : ''}>${m} minutes</option>`).join('')}</select></label>
  <label class="set">Moving day<input type="date" id="date" value="${S.set.date}"></label></section>
  <section class="sect"><h2>Backup</h2><p class="soft">Your progress is stored only on this phone. Save a copy to Files now and then.</p><button class="btn quiet" data-act="export">Save a backup</button><button class="btn quiet" data-act="import">Restore a backup</button><input type="file" id="file" accept=".json,application/json" hidden></section>
  <section class="sect"><h2>Widget</h2>${S.widget ? `<p class="soft">Paste this code into your widget: hold the widget, tap Edit Widget, then Text.</p><p class="code" aria-label="Your code">${showCode(S.widget.code)}</p><button class="btn quiet" data-act="copycode">Copy the code</button><button class="link" data-act="widgetoff">Turn off and delete the online copy</button>`
    : `<p class="soft">Shows your stats on your home screen, with a Claude widget. For this, the app saves a small copy online: your minutes per day, your daily goal and how many sentences you know. Anyone with your code can see these numbers.</p><button class="btn quiet" data-act="widgeton">Turn on</button>`}</section>
  <section class="sect"><h2>Offline</h2><p class="soft" id="off">Checking offline audio…</p></section></main>${tabs('settings')}`);
  $('#goal').onchange = e => { S.set.goal = +e.target.value; today().goal = S.set.goal; save(); };
  $('#date').onchange = e => { if (e.target.value) { S.set.date = e.target.value; save(); } };
  $('#file').onchange = async e => {
    try { const o = JSON.parse(await e.target.files[0].text()); if (o.v !== 1 || typeof o.cards !== 'object' || !o.days) throw 0;
      if (confirm('Replace the progress on this phone with the backup?')) { S = load(o); save(); sendStats(); Home(); }
    } catch { alert('That file is not a Próxima backup. Choose the .json file you saved from this page.'); }
  };
  const n = window.caches ? (await (await caches.open('audio')).keys()).length : 0;
  if ($('#off')) $('#off').textContent = n >= audioTotal ? 'All audio is saved. The app works without internet.' : `${n} of ${audioTotal} recordings are saved for offline use.`;
}
const audioTotal = new Set([...Object.keys(sent), ...Object.values(say), ...lessons.flatMap(l => l.dialogues.flatMap(d => d.turns.map(t => t.a)))]).size;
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
const mark = t => `<span class="mark">${icon[t]}</span>`; // the same icons as in Stats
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
const typeUI = (en = false) => `<textarea class="type" id="in" rows="1" lang="${en ? 'en' : 'es'}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="Type it in ${en ? 'English' : 'Spanish'}" aria-label="Your answer"></textarea>${en ? '' : `<div class="acc" lang="es">${[...'áéíóúñ'].map(c => `<button data-act="acc" data-arg="${c}">${c}</button>`).join('')}</div>`}`;

const sayUI = (en = false) => `<p class="soft hint">Say it out loud, then check yourself. Or tap the field and dictate it with your keyboard.</p><textarea class="type" id="in" rows="1" lang="${en ? 'en' : 'es'}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="${en ? 'Dictate or type it in English' : 'Dictate it in Spanish'}" aria-label="Dictate your answer, optional"></textarea>`;
const sayBtn = '<button class="btn" id="say" data-act="check">Show the answer</button>';

function Step() {
  view = 'ex'; const q = S.ses; if (q.i >= q.steps.length) return Finish();
  let { t, id } = q.steps[q.i]; if (t === 'wes' || t === 'wen') return WordStep(t, id); const s = sent[id]; if (!s) { q.i++; return Step(); }
  if (q.noSpeak && t === 'speak') { if (q.kind === 'lesson') { q.i++; return Step(); } t = 'type'; } // lessons already have a writing step
  if (q.noAudio && t === 'listen') t = 'tiles';
  const pool = home[id].sentences, typed = t === 'type' || t === 'listen';
  X = { t, s, typed, tl: E.tiles(s, pool), pick: [], done: false, tries: 0 };
  let body, foot = '<button class="btn" data-act="check" disabled>Check</button>';
  if (t === 'tip') { body = `<h1 lang="es">${esc(home[id].title)}</h1>${tip(home[id].tip)}`; foot = '<button class="btn" data-act="go">Got it</button>'; }
  if (t === 'intro') { body = `<h1 class="task">New sentence</h1><div class="mid">${snd(s.id, s.es, 'big')}${slow(s.id, s.es)}</div><div class="es" lang="es">${tapWords(s.es)}</div><p class="ask">${esc(s.en)}</p><p class="soft small">Say it out loud once. Tap a word for its meaning, or to add it to your words.</p>`; foot = '<button class="btn" data-act="go">Continue</button>'; }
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
// A card from the learner's own words
function WordStep(t, w) {
  const q = S.ses, s = wordCard(w); if (!s) { q.i++; return Step(); }
  X = { t, s, word: w, pick: [], done: false }; const x = example(w);
  const gap = x ? `<p class="soft" lang="es">${esc(x.es).replace(new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, 'giu'), '<span class="gap">&nbsp;</span>')}</p>` : '';
  const body = t === 'wes' ? `${task('speak')}<p class="ask">${esc(s.en)}</p>${gap}${sayUI()}` : `${task('mean', 'What does it mean?')}<div class="row"><div class="es" lang="es">${esc(w)}</div>${snd(s.id, w)}</div>${sayUI(true)}`;
  show(frame(body, sayBtn, q.i / q.steps.length)); $('.ex').classList.add(t === 'wes' ? 't-speak' : 't-mean', 'step');
  if (t === 'wen') play(s.id, false, w); else hush(); bindType();
}
const selfCheck = () => ['speak', 'wes', 'wen'].includes(X.t);
// What the answer panel says below the Spanish: for words the full meaning and a sentence from the lessons
const answer = s => { if (!s.w) return esc(s.en); const x = example(s.w); return esc(gloss[s.w]) + (x ? `<span class="exm"><span lang="es">${esc(x.es)}</span> ${esc(x.en)}</span>` : ''); };
// The answer box gets taller with the text, so a long answer stays readable
function grow(f) { f.style.height = 'auto'; f.style.height = f.scrollHeight + 4 + 'px'; const b = $('.exb'), over = ($('.acc') || f).getBoundingClientRect().bottom + 8 - b.getBoundingClientRect().bottom; if (over > 0) b.scrollTop += over; }
function bindType() { const f = $('#in'); if (!f) return; const free = selfCheck(); if (!free || S.set.dictate) f.focus({ preventScroll: true }); f.oninput = () => { grow(f); if (free) $('#say').textContent = f.value.trim() ? 'Check' : 'Show the answer'; else $('[data-act=check]').disabled = !f.value.trim(); }; f.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); X.done ? act.go() : f.value.trim() && act.check(); } }; }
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
  X.undo = JSON.stringify({ card: S.cards[s.id] || null, q, day: today(), slip: S.slip, tasks: S.tasks });
  apply(ok);
  document.activeElement?.blur?.();
  $('.exb').querySelectorAll('button,textarea').forEach(b => { if (!b.matches('.snd,.link')) b.disabled = true; });
  $('#foot').outerHTML = `<div class="fb ${ok ? 'y' : 'n'}" id="foot" role="status"><h2>${ok ? icon.check + ['¡Muy bien!', '¡Eso!', '¡Perfecto!', '¡Órale!'][q.i % 4] : 'Not quite'}</h2>${note ? `<p>${note}</p>` : ''}<div class="row"><div><div class="es" lang="es">${tapWords(o.best && ok ? o.best : s.es)}</div><p class="small">${answer(s)}</p></div>${snd(s.id, s.es)}</div><button class="btn" data-act="go">Continue</button>${!ok && X.typed ? '<button class="link" data-act="override">My answer was also right</button>' : ''}</div>`;
  $('#foot .btn').focus({ preventScroll: true });
  play(s.id, false, s.es);
}
// Shows the answer and lets the learner judge: for speaking, and for translations with other wording
function reveal() {
  if (X.done) return; X.done = true; const { s } = X, v = $('#in')?.value.trim(); document.activeElement?.blur?.();
  if ($('#in')) $('#in').disabled = true;
  $('#foot').outerHTML = `<div class="fb c" id="foot" role="status"><h2>${X.word ? 'Did you know it?' : X.t === 'speak' ? v ? 'Did you say it right?' : 'Did you say this?' : v ? 'Does yours mean the same?' : 'Here is the answer'}</h2><div class="row"><div><div class="es" lang="es">${tapWords(s.es)}</div><p>${answer(s)}</p></div>${snd(s.id, s.es)}</div>${v || selfCheck() ? `<button class="btn" data-act="rate" data-arg="1">${X.t === 'mean' ? 'Yes, same meaning' : 'Yes, I got it'}</button><button class="btn quiet" data-act="rate" data-arg="0">Not yet</button>` : '<button class="btn" data-act="rate" data-arg="0">Continue</button>'}</div>`;
  $('#foot .btn').focus({ preventScroll: true }); play(s.id, false, s.es);
  if (X.dlg) { const b = $('.exb'); b.scrollTop = b.scrollHeight; }
}
function rate(ok) {
  if (!X.dlg) { apply(ok); return Step(); }
  score(ok); if (ok) D.n++; Turn();
}
function apply(ok) {
  const { s } = X, q = S.ses, d = today(); tick();
  if (X.word) { // only a card that is due moves on, so extra practice does not change its dates
    const v = S.vocab[X.word], k = X.t + X.word; if (v && !q.graded[k]) { q.graded[k] = 1; if (!v[X.t] || E.isDue(v[X.t])) v[X.t] = E.schedule(v[X.t] || null, ok); }
  } else E.track(S, s.id, X.t, ok);
  if (q.kind === 'review' && !q.graded[s.id]) { S.cards[s.id] = E.schedule(S.cards[s.id], ok); q.graded[s.id] = 1; d.rev++; }
  if (ok) { q.right++; d.xp += 10; d.ok = (d.ok || 0) + 1; } else { q.wrong++; d.no = (d.no || 0) + 1; E.requeue(q.steps, q.i); }
  q.i++; save();
}
function Finish() {
  const q = S.ses, d = today();
  if (q.kind === 'lesson') { for (const id of new Set(q.steps.map(x => x.id))) if (!S.cards[id]) { S.cards[id] = E.schedule(null, true); q.neu++; d.neu++; } S.parts[q.key] = Date.now(); }
  S.ses = null; save(); last = 0; hush(); endPage(q.neu ? `${q.neu} new sentences` : q.kind === 'review' ? 'Review done' : q.kind === 'words' ? 'Words done' : 'Practice done', q.right, q.wrong, q.neu ? 'They come back tomorrow, just before you forget them.' : q.kind === 'review' ? 'What you knew now waits longer. What you missed returns tomorrow.' : q.kind === 'words' ? 'Each word comes back when it is time to repeat it.' : '');
}
function endPage(title, right, wrong, text) { sendStats();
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
const score = ok => { tick(); E.track(S, '', X.t, ok); ok ? (D.right++, today().xp += 10, today().ok = (today().ok || 0) + 1) : (D.wrong++, today().no = (today().no || 0) + 1); save(); };
function dlgGrade(ok) {
  const { s } = X; score(ok);
  $('#mine').querySelectorAll('button').forEach(b => b.disabled = true);
  $('#foot').outerHTML = `<div class="fb ${ok ? 'y' : 'n'}" id="foot" role="status"><h2>${ok ? icon.check + '¡Muy bien!' : 'Not quite'}</h2><div class="row"><div class="es" lang="es">${tapWords(s.es)}</div>${snd(s.id, s.es)}</div><button class="btn" data-act="${ok ? 'turn' : 'again'}">${ok ? 'Continue' : 'Try again'}</button></div>`;
  play(s.id, false, s.es); const b = $('.exb'); b.scrollTop = b.scrollHeight;
}

// ---------- taps ----------
const act = {
  home: Home, phrases: Phrases, settings: Settings, stats: () => { month = picked = open = ''; Stats(); }, more: k => { open = open === k ? '' : k; Stats(false); }, day: k => { picked = k; Stats(false); },
  month: n => { const [y, m] = month.split('-'); month = E.dayKey(new Date(y, m - 1 + +n, 1, 12)).slice(0, 7); Stats(false); }, lesson: Lesson, part: startPart, dlg: Dialogue,
  weak: () => start('extra', E.practiceSteps(weakList().slice(0, 15), E.TYPES)), 'choose-practice': () => Practice(), many: n => { S.set.many = +n; save(); Practice(false); },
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
    if (selfCheck()) { const v = $('#in').value.trim(); S.set.dictate = !!v; save(); return v && (X.t === 'wen' ? E.checkWord(v, gloss[X.word]) : E.checkSaid(v, X.s)) ? grade(true) : reveal(); } // remembers whether to open the keyboard next time
    if (X.t === 'mean') return E.checkEn($('#in').value, X.s.en) ? grade(true) : reveal(); const v = $('#in')?.value ?? X.pick.map(i => X.tl[i]).join(' '), r = E.check(v, X.s, known); if (!X.typed && r.note) r.ok = r.note === 'accent'; grade(r.ok, r);
  },
  go: () => { if (X.t === 'intro' || X.t === 'tip') { S.ses.i++; tick(); save(); } Step(); },
  override: () => { const u = JSON.parse(X.undo); S.ses = u.q; S.slip = u.slip; S.tasks = u.tasks; S.days[E.dayKey()] = u.day; if (u.card) S.cards[X.s.id] = u.card; else delete S.cards[X.s.id]; apply(true); Step(); },
  noaudio: () => { S.ses.noAudio = 1; save(); Step(); }, nospeak: () => { S.ses.noSpeak = 1; save(); Step(); },
  reveal, rate: v => rate(v === '1'), turn: () => { D.n++; Turn(); }, again: () => Turn(), dmode: m => { S.set.dmode = m; save(); if (!X.done) Turn(); },
  widgeton: async (_, el) => { el.disabled = true; const w = { code: [...random(12)].map(b => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join(''), key: [...random(32)].map(b => b.toString(16).padStart(2, '0')).join('') };
    if (await sendStats(undefined, w)) { S.widget = w; save(); if (view === 'settings') Settings(); } else { el.disabled = false; alert('That did not work. Check your internet connection and try again.'); } },
  widgetoff: async () => { if (!confirm('Delete the online copy? Your widget will stop showing your stats.')) return; if (await sendStats(null)) { delete S.widget; save(); Settings(); } else alert('The online copy could not be deleted. Check your internet connection and try again.'); },
  copycode: async (_, el) => { try { await navigator.clipboard.writeText(showCode(S.widget.code)); el.textContent = 'Copied'; } catch { alert('Copying did not work. Hold the code to select it.'); } },
  export: exportBackup, import: () => $('#file').click(),
  list: k => { list = k; Phrases(); }, words: () => { const n = dueWords(); start('words', E.wordSteps(S.vocab, (n.length ? n : myWords()).slice(0, 15), !n.length)); },
  addword: (w, el) => { S.vocab[w] = { at: Date.now() }; save(); el.outerHTML = '<em>Added</em>'; document.querySelectorAll('.w').forEach(x => { if (x.dataset.arg.toLowerCase() === w) x.classList.add('mine'); }); if (view === 'phrases') $('.seg').outerHTML = switcher(); },
  delword: w => { const v = S.vocab[w]; if ((v.wes || v.wen) && !confirm(`Remove “${w}” and its progress?`)) return; delete S.vocab[w]; save(); Words(false); },
  gloss: (w, el) => {
    const old = $('div.pop'); old?.remove(); if (old?.of === el) return;
    const p = document.createElement('div'); p.className = 'pop'; p.of = el; const k = w.toLowerCase(); p.innerHTML = `<span>${esc(gloss[k] || '…')}</span>${S.vocab[k] ? '<em>In my words</em>' : canAdd(k) ? `<button data-act="addword" data-arg="${k}">Add to my words</button>` : ''}`; document.body.append(p);
    const r = el.getBoundingClientRect(), W = p.offsetWidth; p.style.left = Math.max(8, Math.min(innerWidth - W - 8, r.left + r.width / 2 - W / 2)) + 'px';
    p.style.top = scrollY + (r.top > 60 ? r.top - p.offsetHeight - 6 : r.bottom + 6) + 'px'; p.style.transformOrigin = `${r.left + r.width / 2 - p.offsetLeft}px ${r.top > 60 ? '100%' : '0'}`; // grows out of the word
  },
};
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!['gloss', 'addword'].includes(el?.dataset.act) && !e.target.closest('div.pop')) $('div.pop')?.remove(); if (el && !el.disabled) act[el.dataset.act](el.dataset.arg, el); });
document.addEventListener('touchstart', () => {}, { passive: true }); // lets iPhones show the pressed state right on touch
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.w')) e.target.click(); });
// Keep the Check button above the phone keyboard
const vv = window.visualViewport, fit = () => { const r = document.documentElement; if ($('.ex')) scrollTo(0, 0); r.style.setProperty('--vh', vv.height + 'px'); r.style.setProperty('--vt', vv.offsetTop + 'px'); r.classList.toggle('kb', !!$('.ex') && r.clientHeight - vv.height > 150); const b = $('.exb'); if (view === 'dlg' && b && r.classList.contains('kb')) b.scrollTop = b.scrollHeight; };
if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
  // iPhones move the page while keyboards open, close or swap, sometimes without telling us, so check again afterwards
  const again = () => [100, 400, 900].forEach(ms => setTimeout(fit, ms));
  ['focusin', 'focusout', 'input', 'visibilitychange'].forEach(e => document.addEventListener(e, again)); addEventListener('scroll', () => { if ($('.ex')) again(); });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { last = 0; save(); sendStats(); } else { if (['ex', 'dlg'].includes(view)) last = Date.now(); if (view === 'home') Home(); } });

Home();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || location.search.includes('sw')))
{
  const had = !!navigator.serviceWorker.controller; // the very first visit is not an update
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) return; updated = true; if (view === 'home') Home(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {}); }); // iPhones resume the app without restarting it
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => r.active.postMessage('cache-audio')).catch(() => {});
}
sendStats();
