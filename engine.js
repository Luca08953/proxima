// Learning logic: no screen code in here, so it can be tested on its own.
export const DAY = 864e5;
export const words = s => s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) || [];
export const strip = s => s.normalize('NFD').replace(/(n)\u0303|[\u0300-\u036f]/gi, (m, n) => n ? n + '\u0303' : '').normalize('NFC');
export const norm = s => words(s.toLowerCase().normalize('NFC')).join(' ');
export const shuffle = (a, r = Math.random) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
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

// Speech: share of the target words that were heard, in order
const DIGITS = { 1: 'uno', 2: 'dos', 3: 'tres', 4: 'cuatro', 5: 'cinco', 6: 'seis', 7: 'siete', 8: 'ocho', 9: 'nueve', 10: 'diez', 15: 'quince', 20: 'veinte', 40: 'cuarenta', 50: 'cincuenta', 80: 'ochenta', 90: 'noventa', 100: 'cien', 150: 'ciento cincuenta', 200: 'doscientos', 500: 'quinientos' };
export function heard(said, target) {
  said = said.replace(/\d+/g, n => DIGITS[n] || n);
  const a = strip(norm(said)).split(' '), b = strip(norm(target)).split(' ');
  const t = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) t[i][j] = a[i - 1] === b[j - 1] ? t[i - 1][j - 1] + 1 : Math.max(t[i - 1][j], t[i][j - 1]);
  return t[a.length][b.length] / b.length;
}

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

// Splits a lesson into even parts of about 8 sentences
export const parts = l => { const n = l.sentences.length, size = Math.ceil(n / Math.max(1, Math.round(n / 8))); return Array.from({ length: Math.ceil(n / size) }, (_, i) => l.sentences.slice(i * size, (i + 1) * size)); };

// New sentences: hear it, build it, then harder and harder recall, spread out in small groups
export function lessonSteps(sents, r = Math.random) {
  const out = [], step = (t, s) => out.push({ t, id: s.id });
  for (let g = 0; g < sents.length; g += 4) {
    const grp = sents.slice(g, g + 4);
    for (let i = 0; i < grp.length; i += 2) {
      const pair = grp.slice(i, i + 2);
      pair.forEach(s => step('intro', s)); shuffle(pair, r).forEach(s => step('tiles', s));
    }
    shuffle(grp, r).forEach(s => step(s.blank ? 'blank' : 'listen', s));
    shuffle(grp, r).forEach((s, i) => step(i % 2 ? 'listen' : 'speak', s));
  }
  shuffle(sents, r).forEach(s => step('type', s));
  return out;
}
export function reviewSteps(items, r = Math.random) {
  return shuffle(items, r).map(({ s, card }, i) => {
    const pool = card.st === 0 ? ['tiles', s.blank ? 'blank' : 'tiles', 'listen'] : card.st === 1 ? ['listen', 'type', 'speak'] : ['type', 'type', 'speak'];
    return { t: pool[i % pool.length], id: s.id };
  });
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
