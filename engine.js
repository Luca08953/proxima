// Learning logic: no screen code in here, so it can be tested on its own.
export const DAY = 864e5;
export const words = s => s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || [];
export const strip = s => s.normalize('NFD').replace(/(n)\u0303|[\u0300-\u036f]/gi, (m, n) => n ? n + '\u0303' : '').normalize('NFC');
export const norm = s => words(s.toLowerCase().normalize('NFC')).join(' ');
export const shuffle = (a, r = Math.random) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// A study day runs from 4 in the morning to 4 the next morning, so practising after midnight still counts for the evening
export const DAY_START = 4;
export const dayKey = (t = Date.now()) => { const d = new Date(t); d.setHours(d.getHours() - DAY_START); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const startOfDay = t => { const d = new Date(t); if (d.getHours() < DAY_START) d.setDate(d.getDate() - 1); d.setHours(DAY_START, 0, 0, 0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(startOfDay(t)); d.setDate(d.getDate() + n); return d.getTime(); };

function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return a === b;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let x = a.length - 1, y = b.length - 1; while (x >= i && y >= i && a[x] === b[y]) { x--; y--; }
  if (x - i <= 0 && y - i <= 0) return true;
  return a.length === b.length && x - i === 1 && a[i] === b[i + 1] && a[i + 1] === b[i]; // swapped letters
}

// Compares a typed answer. Returns {ok, note, best}. known(word) tells real words from typos.
export function check(input, s, known = () => false) {
  const inp = norm(input), opts = [s.es, ...(s.alt || [])];
  if (!inp) return { ok: false, best: s.es };
  for (const o of opts) if (norm(o) === inp) return { ok: true, best: o };
  for (const o of opts) if (strip(norm(o)) === strip(inp)) return { ok: true, note: 'accent', best: o };
  for (const o of opts) {
    const a = inp.split(' '), b = norm(o).split(' '); if (a.length !== b.length) continue;
    let typos = 0, fine = true;
    a.forEach((w, i) => {
      if (strip(w) === strip(b[i])) return;
      // A changed ending or another real word is a grammar mistake, not a typo
      if (b[i].length >= 5 && !known(w) && strip(w).at(-1) === strip(b[i]).at(-1) && oneEdit(strip(w), strip(b[i]))) typos++; else fine = false;
    });
    if (fine && typos === 1) return { ok: true, note: 'typo', best: o };
  }
  return { ok: false, best: s.es };
}

// Dictated Spanish: true when the words match; accents and numbers written as digits don't matter.
// Anything else is shown next to the answer for the learner to judge, because dictation can mishear.
const ES = { 1: 'uno', 2: 'dos', 3: 'tres', 4: 'cuatro', 5: 'cinco', 6: 'seis', 7: 'siete', 8: 'ocho', 9: 'nueve', 10: 'diez', 15: 'quince', 20: 'veinte', 40: 'cuarenta', 50: 'cincuenta', 90: 'noventa', 100: 'cien', 150: 'ciento cincuenta', 500: 'quinientos' };
export function checkSaid(input, s) {
  const say = f => strip(norm(input.replace(/%/g, ' por ciento').replace(/\d+/g, f))), said = [say(n => ES[n] || n), say(n => [...n].map(d => ES[d] || d).join(' '))];
  return !!norm(input) && [s.es, ...(s.alt || [])].some(o => said.includes(strip(norm(o))));
}

// Typed English: true when it clearly matches. Anything else is shown next to the answer for the learner to judge,
// because one Spanish sentence has many good translations.
const EN = { "can't": 'cannot', cant: 'cannot', "won't": 'will not', im: 'i am', ive: 'i have', dont: 'do not', whats: 'what is', its: 'it is', thats: 'that is', hello: 'hi', okay: 'ok', shop: 'store', restroom: 'bathroom', toilet: 'bathroom', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 15: 'fifteen', 20: 'twenty', 40: 'forty', 90: 'ninety' };
const normEn = s => norm(s.replace(/\(.*?\)/g, '').replace(/’/g, "'")).split(' ').map(w => EN[w] || w.replace(/n't$/, ' not').replace(/'m$/, ' am').replace(/'re$/, ' are').replace(/'ll$/, ' will').replace(/'ve$/, ' have').replace(/^(it|that|what|how|where|who|there|here|he|she)'s$/, '$1 is')).join(' ').replace(/can not/g, 'cannot').replace(/thank you/g, 'thanks');
export const checkEn = (input, en) => !!norm(input) && en.split(' / ').some(o => normEn(o) === normEn(input));

// Spaced repetition: each correct review moves a sentence one step up this ladder (days until next review)
export const LADDER = [1, 2, 4, 8, 16, 30];
export function schedule(card, ok, now = Date.now()) {
  const st = card ? (ok ? Math.min(card.st + 1, LADDER.length - 1) : Math.max(card.st - 2, 0)) : 0;
  return { st, due: addDays(now, ok ? LADDER[st] : 1), n: (card?.n || 0) + 1, miss: (card?.miss || 0) + (ok ? 0 : 1) };
}
export const isDue = (card, now = Date.now()) => card.due <= now;

export function streak(days, now = Date.now()) {
  let n = 0, t = startOfDay(now);
  if (!days[dayKey(t)]?.xp) t = addDays(t, -1);
  while (days[dayKey(t)]?.xp) { n++; t = addDays(t, -1); }
  return n;
}

// The small copy for the home screen widget: only numbers, never sentences, words or answers
export function widgetStats(o, ids) {
  const min = ms => Math.min(1440, Math.floor((ms || 0) / 6e4)), days = Object.entries(o.days), cards = ids.filter(id => o.cards[id]);
  return { days: Object.fromEntries(days.filter(([, d]) => d.xp).sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 400).map(([k, d]) => [k, min(d.ms)])), goal: o.set.goal,
    total: Math.floor(days.filter(([, d]) => d.xp || d.ms >= 6e4).reduce((a, [, d]) => a + (d.ms || 0), 0) / 6e4), seen: cards.length, strong: cards.filter(id => o.cards[id].st >= 3).length, all: ids.length };
}

export function longest(days) {
  let best = 0, n = 0, prev = '';
  for (const k of Object.keys(days).filter(k => days[k].xp).sort()) { const [y, m, d] = k.split('-'); n = prev && dayKey(new Date(y, m - 1, d - 1, 12)) === prev ? n + 1 : 1; prev = k; best = Math.max(best, n); }
  return best;
}
// The day keys of a month ('2026-12'), with empty places first so that weeks start on Monday
export function monthDays(ym) {
  const [y, m] = ym.split('-').map(Number), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, n = new Date(y, m, 0).getDate();
  return [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)];
}
// One-time change for progress saved when days still ended at midnight
export function moveDayStart(o, now = Date.now()) {
  for (const c of Object.values(o.cards || {})) { const d = new Date(c.due); if (d.getHours() < DAY_START) c.due = d.setHours(DAY_START, 0, 0, 0); }
  const d = new Date(now), old = dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)), key = dayKey(now), days = o.days || {};
  if (old !== key && days[old]) { const a = days[key] || {}, b = days[old]; days[key] = Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => [k, (a[k] || 0) + (b[k] || 0)])); delete days[old]; }
  o.from4 = 1; return o;
}

// The learner's own words. A meaning like "you call; ¿cómo te llamas? what's your name" becomes the question "you call",
// so the card never shows the Spanish it asks for.
const senses = g => g.split(';').map(x => x.trim());
export const wordAsk = g => { const plain = senses(g).filter(x => !/[:¿]/.test(x)); return plain.length ? plain.join('; ') : g.replace(/^.*?[:?]\s*/, ''); };
export function checkWord(input, g) { // any one of the meanings is enough, with or without "to" and "the"
  const bare = x => normEn(x).replace(/^(to|the|a|an) (?=.)/, ''), all = senses(g).map(x => x.replace(/^¿.*?\?\s*|^[^:(]*:\s*/, ''));
  return !!norm(input) && all.flatMap(x => [x, ...x.split(',')]).some(x => norm(x) && bare(x) === bare(input));
}
// Two directions: 'wes' asks for the Spanish, 'wen' for the English. Each has its own review dates.
export const wordDue = (v, now = Date.now()) => ['wes', 'wen'].filter(t => !v[t] || isDue(v[t], now));
export function wordSteps(vocab, names, all = false, r = Math.random, now = Date.now()) {
  const list = shuffle(names, r), out = [];
  for (let n = 0; n < 2; n++) {
    const round = list.map((id, i) => ({ t: ['wes', 'wen'][(i + n) % 2], id })).filter(x => all || wordDue(vocab[x.id], now).includes(x.t));
    if (round.length > 1 && round[0].id === out.at(-1)?.id) round.push(round.shift()); out.push(...round);
  }
  return out;
}

// Weak spots. A mistake adds 2 to a sentence, a right answer takes 1 away, so it leaves the list once it sticks.
// Per task it counts [right, wrong] and halves both now and then, so recent answers matter most.
export function track(o, id, t, ok) {
  if (id) { const n = Math.max(0, (o.slip[id] || 0) + (ok ? -1 : 2)); if (n) o.slip[id] = Math.min(n, 8); else delete o.slip[id]; }
  const c = o.tasks[t] ??= [0, 0]; c[ok ? 0 : 1]++; if (c[0] + c[1] > 60) o.tasks[t] = c.map(x => x / 2);
}
export const weakest = o => Object.entries(o.slip).sort((a, b) => b[1] - a[1]).map(x => x[0]);

// Splits a lesson into even parts of about 8 sentences
export const parts = l => { const n = l.sentences.length, size = Math.ceil(n / Math.max(1, Math.round(n / 8))); return Array.from({ length: Math.ceil(n / size) }, (_, i) => l.sentences.slice(i * size, (i + 1) * size)); };

// Every sentence goes through every type in its lesson, and rotates through all of them again in reviews.
export const TYPES = ['tiles', 'blank', 'listen', 'mean', 'speak', 'type'];
// Splits a list into even chunks of about n, never leaving one sentence alone
const chunks = (a, n) => { const k = Math.max(1, Math.floor(a.length / n)); return Array.from({ length: k }, (_, i) => a.slice(Math.floor(i * a.length / k), Math.floor((i + 1) * a.length / k))); };
// Small groups first: meet it, build it, fill the gap, write what you hear, then translate it by ear. At the end, say and write
// everything from English, mixed. The same sentence never comes twice in a row.
export function lessonSteps(sents, r = Math.random) {
  const out = [], step = (t, s) => out.push({ t, id: s.id });
  const apart = a => { // shuffled, with the sentence just seen moved to the end
    const b = shuffle(a, r), at = b.findIndex(s => s.id === out.at(-1)?.id); if (at >= 0) b.push(...b.splice(at, 1)); return b;
  };
  for (const grp of chunks(sents, 4)) {
    for (const few of chunks(grp, 2)) { few.forEach(s => step('intro', s)); apart(few).forEach(s => step('tiles', s)); }
    for (const t of ['blank', 'listen', 'mean']) apart(grp).forEach(s => step(t, s));
  }
  const last = apart(sents), end = ['speak', 'type'];
  for (let n = 0; n < 2; n++) last.forEach((s, i) => step(end[(i + n) % 2], s));
  return out;
}
// A missed exercise comes back about four steps later, with other sentences on both sides
export function requeue(steps, i, r = Math.random) {
  const again = { ...steps[i] }, other = x => x?.id !== again.id;
  for (let at = Math.min(i + 4, steps.length); at <= steps.length; at++) if (at > i + 1 && other(steps[at - 1]) && other(steps[at])) { steps.splice(at, 0, again); return; }
  for (let at = steps.length; at > i + 1; at--) if (other(steps[at - 1]) && other(steps[at])) { steps.splice(at, 0, again); return; }
  const fill = shuffle(steps.filter(s => other(s) && !['intro', 'tip'].includes(s.t)), r)[0]; // nothing left in between: repeat another one first
  if (fill) steps.push({ ...fill }); steps.push(again);
}
// One exercise per sentence: the next type in its own rotation, so six reviews cover all six
const ROTATION = ['listen', 'mean', 'speak', 'type', 'blank', 'tiles'];
export function reviewSteps(items, r = Math.random, shift = 0) {
  return shuffle(items, r).map(({ s, card }) => {
    const own = [...s.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    return { t: ROTATION[(own + card.n + shift) % ROTATION.length], id: s.id };
  });
}

// Free practice: every sentence once, with the chosen types spread evenly and mixed
export function practiceSteps(sents, types, r = Math.random) {
  const ts = shuffle(types, r); return shuffle(shuffle(sents, r).map((s, i) => ({ t: ts[i % ts.length], id: s.id })), r);
}

export function tiles(s, pool, r = Math.random) {
  const w = tileWords(s.es), own = new Set(w.map(x => x.toLowerCase()));
  const extra = [...new Set(pool.flatMap(x => tileWords(x.es)))].filter(x => !own.has(x.toLowerCase()));
  return shuffle([...w, ...shuffle(extra, r).slice(0, w.length < 3 ? 4 : 3)], r);
}
const NAMES = /^(Alex|Suiza|México|Sofía|Guadalajara|IPADE|Ciudad|Roma|Oaxaca)$/;
export const tileWords = es => words(es).map(w => NAMES.test(w) ? w : w.toLowerCase());

export function choices(s, pool, r = Math.random) {
  let d = s.d;
  if (!d) d = shuffle([...new Set(pool.filter(x => x.blank && x.id !== s.id).map(x => x.blank.toLowerCase()))].filter(b => b !== s.blank.toLowerCase()), r).slice(0, 3);
  const cap = /^\p{Lu}/u.test(s.blank);
  return shuffle([s.blank, ...d], r).map(x => cap ? x[0].toUpperCase() + x.slice(1) : NAMES.test(x) ? x : x[0].toLowerCase() + x.slice(1));
}
