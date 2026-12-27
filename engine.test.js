import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import * as E from './app/engine.js';
const { courses, gloss } = JSON.parse(fs.readFileSync('app/data/courses.json'));
const lessons = courses.flatMap(c => c.lines.flatMap(l => l.lessons)), all = lessons.flatMap(l => l.sentences);
const known = w => !!gloss[w], q = { es: 'Quiero un café, por favor.' };
test('answers', () => {
  assert.equal(E.check('quiero un café por favor', q, known).ok, true);
  assert.equal(E.check('Quiero un cafe por favor', q, known).note, 'accent');
  assert.equal(E.check('Quieroo un café por favor', q, known).note, 'typo');
  assert.equal(E.check('Quiere un café por favor', q, known).ok, false);
  assert.equal(E.check('Quiera un café por favor', q, known).ok, false);
  assert.equal(E.check('', q, known).ok, false);
  assert.equal(E.check('Yo soy de Suiza', all.find(s => s.es === 'Soy de Suiza.'), known).ok, true);
});
test('ñ is its own letter, other accents are not', () => { assert.equal(E.strip('mañana está'), 'mañana esta'); assert.equal(E.strip('pingüino año'), 'pinguino año'); });
test('every sentence accepts its own answer, and its tiles and blank work', () => {
  for (const l of lessons) for (const s of l.sentences) {
    for (const o of [s.es, ...(s.alt || [])]) assert.equal(E.check(o, s).note, undefined);
    const t = E.tiles(s, l.sentences); assert.equal(E.check(E.tileWords(s.es).join(' '), s).ok, true);
    const left = [...t]; for (const w of E.tileWords(s.es)) { const i = left.indexOf(w); assert.ok(i >= 0, s.es + ' ' + w); left.splice(i, 1); }
    assert.ok(s.blank, 'no blank: ' + s.es); { const c = E.choices(s, l.sentences); assert.equal(c.length, 4, s.es); assert.equal(new Set(c).size, 4, s.es); assert.ok(c.includes(s.blank), s.es + c); }
  }
});
test('schedule climbs and falls', () => {
  const now = new Date(2027, 0, 5, 23).getTime(); let c = E.schedule(null, true, now);
  assert.equal(E.isDue(c, now), false); assert.equal(E.isDue(c, new Date(2027, 0, 6, 3, 59).getTime()), false); assert.equal(E.isDue(c, new Date(2027, 0, 6, 4).getTime()), true);
  for (let i = 0; i < 9; i++) c = E.schedule(c, true, now); assert.equal(c.st, 5); assert.equal(E.schedule(c, false, now).st, 3);
});
test('streak survives until today is over', () => {
  const t = new Date(2027, 0, 5, 12).getTime(); const d = { '2027-01-04': { xp: 5 }, '2027-01-03': { xp: 5 } };
  assert.equal(E.streak(d, t), 2); assert.equal(E.streak({ ...d, '2027-01-05': { xp: 1 } }, t), 3); assert.equal(E.streak(d, new Date(2027, 0, 6, 1).getTime()), 2); assert.equal(E.streak(d, new Date(2027, 0, 6, 4).getTime()), 0);
});
test('a day ends at 4 in the morning', () => {
  assert.equal(E.dayKey(new Date(2027, 0, 1, 3, 59)), '2026-12-31'); assert.equal(E.dayKey(new Date(2027, 0, 1, 4)), '2027-01-01');
  assert.equal(new Date(E.schedule(null, true, new Date(2027, 0, 6, 1).getTime()).due).getTime(), new Date(2027, 0, 6, 4).getTime());
  for (const [m, d] of [[2, 28], [9, 31]]) for (let h = 0; h < 72; h++) { const t = new Date(2027, m, d - 1, h, 30); const x = new Date(t.getTime()); if (x.getHours() < 4) x.setDate(x.getDate() - 1); assert.equal(E.dayKey(t).slice(8), String(x.getDate()).padStart(2, '0')); } // clock changes
});
test('old progress moves to the 4 o\'clock day once', () => {
  const now = new Date(2026, 11, 24, 0, 20).getTime(), o = E.moveDayStart({ cards: { a: { due: new Date(2026, 11, 25).getTime() } }, days: { '2026-12-23': { xp: 50, ms: 100 }, '2026-12-24': { xp: 20, ms: 10, neu: 1 } } }, now);
  assert.equal(o.cards.a.due, new Date(2026, 11, 25, 4).getTime()); assert.deepEqual(o.days, { '2026-12-23': { xp: 70, ms: 110, neu: 1 } }); assert.equal(o.from4, 1);
  const p = E.moveDayStart({ cards: {}, days: { '2026-12-23': { xp: 50 }, '2026-12-24': { xp: 20 } } }, new Date(2026, 11, 24, 12).getTime()); assert.equal(p.days['2026-12-24'].xp, 20);
});
test('longest streak and calendar month', () => {
  const x = { xp: 10 }; assert.equal(E.longest({}), 0); assert.equal(E.longest({ '2026-12-30': x, '2026-12-31': x, '2027-01-01': x, '2027-01-03': x, '2027-01-04': { xp: 0 } }), 3);
  const m = E.monthDays('2026-12'); assert.equal(m.indexOf('2026-12-01'), 1); assert.equal(m.length, 32); assert.equal(E.monthDays('2027-02').filter(Boolean).length, 28);
});
test('dictated Spanish', () => {
  for (const s of all) for (const o of [s.es, ...(s.alt || [])]) assert.ok(E.checkSaid(o.toLowerCase(), s), o);
  const by = es => all.find(s => s.es.startsWith(es));
  assert.ok(E.checkSaid('Son 90 pesos.', by('Son noventa'))); assert.ok(E.checkSaid('Mi número es 5582.', by('Mi número'))); assert.ok(E.checkSaid('no se', by('No sé')));
  assert.equal(E.checkSaid('Quiere un café, por favor.', by('Quiero un café')), false); assert.equal(E.checkSaid('', by('No sé')), false);
});
test('typed English', () => {
  for (const s of all) assert.ok(E.checkEn(s.en.split(' / ')[0], s.en), s.en);
  assert.ok(E.checkEn("im hungry", "I'm hungry.")); assert.ok(E.checkEn('I am from Switzerland', "I'm from Switzerland.")); assert.ok(E.checkEn('Hello, how are you', 'Hi, how are you? (informal)')); assert.ok(E.checkEn('i can’t today', "I can't today."));
  assert.equal(E.checkEn('I understand', "I don't understand."), false); assert.equal(E.checkEn('', 'Sorry.'), false); assert.equal(E.checkEn('she is my book', 'This is my book.'), false);
});
test('every new sentence gets every exercise type exactly once', () => { for (const l of lessons) for (const p of E.parts(l)) { const st = E.lessonSteps(p); for (const s of p) { const t = st.filter(x => x.id === s.id).map(x => x.t); assert.deepEqual([...t].sort(), ['intro', ...E.TYPES].sort(), s.es); } } });
test('six reviews in a row use all six types', () => { for (const s of all) assert.equal(new Set([1, 2, 3, 4, 5, 6].map(n => E.reviewSteps([{ s, card: { n } }])[0].t)).size, 6); });
test('free practice: every sentence once, only chosen types, spread evenly', () => {
  for (const types of [['speak'], ['speak', 'type'], E.TYPES]) for (const n of [1, 9, 60]) {
    const st = E.practiceSteps(all.slice(0, n), types); assert.equal(new Set(st.map(x => x.id)).size, n); assert.equal(st.length, n); assert.ok(st.every(x => types.includes(x.t)));
    const c = types.map(t => st.filter(x => x.t === t).length); assert.ok(Math.max(...c) - Math.min(...c) <= 1);
  }
});
test('word cards never show the Spanish they ask for, and accept every meaning', () => {
  const { gloss, say } = JSON.parse(fs.readFileSync(new URL('./app/data/courses.json', import.meta.url)));
  for (const [w, g] of Object.entries(gloss)) { const q = E.wordAsk(g); assert.ok(q.trim() && !/[¿:]/.test(q), w + ': ' + q); assert.ok(say[w], w); for (const x of q.split(/[;,]/)) assert.ok(E.checkWord(x, g), w + ': ' + x); assert.ok(E.checkSaid(w, { es: w })); }
  assert.equal(E.wordAsk(gloss.llamas), 'you call'); assert.ok(E.checkWord('eat', gloss.comer)); assert.ok(E.checkWord('my name is', gloss.llamo)); assert.ok(E.checkWord("what's your name", gloss.llamas)); assert.ok(!E.checkWord('dog', gloss.casa)); assert.ok(!E.checkWord('', gloss.casa));
});
test('words are asked both ways, never twice in a row', () => {
  const now = Date.now(); for (let k = 0; k < 200; k++) for (const n of [2, 3, 8, 15]) {
    const v = Object.fromEntries(Array.from({ length: n }, (_, i) => ['w' + i, k % 2 ? { wes: { due: Math.random() < .5 ? now + 1e9 : 0 } } : {}])), st = E.wordSteps(v, Object.keys(v));
    if (!(k % 2)) { assert.equal(st.length, 2 * n); for (let i = 1; i < st.length; i++) assert.notEqual(st[i].id, st[i - 1].id); }
    for (const w in v) assert.deepEqual(st.filter(x => x.id === w).map(x => x.t).sort(), E.wordDue(v[w]).sort());
  }
});
test('the widget copy holds only numbers', () => {
  const o = { days: { '2026-12-25': { xp: 50, ms: 24.9 * 6e4 }, '2026-12-26': { xp: 10, ms: 6e4 }, '2026-12-24': { xp: 0, ms: 5e4 } }, cards: { a: { st: 4 }, b: { st: 1 }, gone: { st: 5 } }, set: { goal: 45 }, vocab: { hola: {} } };
  assert.deepEqual(E.widgetStats(o, ['a', 'b', 'c']), { days: { '2026-12-26': 1, '2026-12-25': 24 }, goal: 45, total: 25, seen: 2, strong: 1, all: 3 });
});
test('weak spots come after mistakes and leave after right answers', () => {
  const o = { slip: {}, tasks: {} }; E.track(o, 'a', 'speak', false); E.track(o, 'b', 'type', false); E.track(o, 'b', 'type', false); assert.deepEqual(E.weakest(o), ['b', 'a']);
  E.track(o, 'a', 'speak', true); assert.equal(E.weakest(o).length, 2); E.track(o, 'a', 'speak', true); assert.deepEqual(E.weakest(o), ['b']); assert.deepEqual(o.tasks.speak, [2, 1]);
  E.track(o, '', 'tiles', true); assert.deepEqual(o.tasks.tiles, [1, 0]); for (let i = 0; i < 200; i++) E.track(o, 'c', 'mean', i % 4 > 0); const [r, w] = o.tasks.mean; assert.ok(r + w <= 60 && r / (r + w) > .65 && r / (r + w) < .85);
});
test('lesson steps cover every sentence', () => { for (const l of lessons) for (const p of E.parts(l)) { const st = E.lessonSteps(p); for (const s of p) assert.ok(st.filter(x => x.id === s.id).length >= 5); } });
test('the same sentence never comes twice in a row, also after mistakes or without speaking', () => {
  const clash = st => st.some((s, i) => i && s.id === st[i - 1].id);
  for (let run = 0; run < 30; run++) for (const l of lessons) for (const p of E.parts(l)) {
    const st = E.lessonSteps(p); assert.equal(clash(st), false, l.id);
    assert.equal(clash(st.filter(x => x.t !== 'speak')), false, l.id + ' without speaking');
    for (const s of p) { const t = st.filter(x => x.id === s.id).map(x => x.t); assert.ok(t.indexOf('listen') < t.indexOf('mean'), 'write what you hear comes first'); }
    for (let i = 0, n = 0; i < st.length; i++) if (st[i].t !== 'intro' && (Math.random() < .3 || i === st.length - 1) && n++ < 40) E.requeue(st, i);
    assert.equal(clash(st), false, l.id + ' with mistakes');
  }
});
