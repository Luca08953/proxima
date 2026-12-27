// Turns content/*.txt into app/data/*.json, records missing audio, and refreshes the offline file list.
// Run: npm run build      (add --no-audio to skip recording)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { words, norm } from './app/engine.js';

const root = path.dirname(new URL(import.meta.url).pathname);
const p = (...a) => path.join(root, ...a);
const VOICE = { main: 'Paulina', other: 'Reed (Spanisch (Mexiko))' };
const problems = [];
const id = s => crypto.createHash('sha1').update(norm(s)).digest('hex').slice(0, 10);

// Word meanings shown when you tap a word
const gloss = {};
for (const f of fs.readdirSync(p('content')).filter(f => f.startsWith('words')).sort())
  for (const l of fs.readFileSync(p('content', f), 'utf8').split('\n')) {
    if (!l.trim() || l.startsWith('#')) continue;
    const i = l.indexOf('=');
    if (i < 0) { problems.push(`${f}: no "=" in "${l}"`); continue; }
    gloss[l.slice(0, i).trim()] = l.slice(i + 1).trim();
  }

const audio = new Map();
const speak = (text, voice) => { const k = id(text) + (voice === 'other' ? 'b' : ''); audio.set(k, { text, voice }); return k; };

function parse(file) {
  const course = { lines: [] }; let line, lesson, dlg;
  const seen = new Map();
  fs.readFileSync(p('content', file), 'utf8').split('\n').forEach((raw, n) => {
    const l = raw.trim(); if (!l || l.startsWith('#')) return;
    const bad = m => problems.push(`${file}:${n + 1} ${m}`);
    const sp = l.indexOf(' '), kind = l.slice(0, sp), rest = l.slice(sp + 1);
    if (/^TIP|^T /.test(l) || (lesson?.tip && !lesson.sentences.length)) if ((l.match(/\*/g) || []).length % 2) bad('a *star* is missing its partner');
    const c = rest.split('|').map(s => s.trim());
    if (kind === 'COURSE') { course.id = c[0]; course.title = c[1]; }
    else if (kind === 'LINE') { line = { title: c[0], sub: c[1], color: c[2], lessons: [] }; course.lines.push(line); }
    else if (kind === 'LESSON') { lesson = { id: `${course.id}/${c[0]}`, title: c[1], sub: c[2], icon: c[3], tip: null, sentences: [], dialogues: [] }; line.lessons.push(lesson); dlg = null; }
    else if (kind === 'TIP') lesson.tip = { title: rest, body: [] };
    else if (kind === 'T') { const [a, b] = rest.split(/\s;\s/); if (!b) bad('table row needs " ; "'); lesson.tip.body.push([a, b]); }
    else if (kind === 'S') {
      const es = c[0].replace(/[[\]]/g, ''), m = c[0].match(/\[(.+?)\]/);
      if (!c[1]) bad('missing English');
      const s = { id: id(es), es, en: c[1] };
      if (m) s.blank = m[1]; else bad('mark one [blank] word');
      for (const x of c.slice(2)) {
        if (x.startsWith('d:')) { s.d = x.slice(2).split(',').map(t => t.trim()); if (s.d.includes(s.blank)) bad('answer is also a wrong choice'); if (!m) bad('d: without a [blank]'); }
        else if (x) s.alt = x.split(' ; ').map(t => t.trim());
      }
      if (seen.has(s.id)) bad(`duplicate sentence: ${es}`); seen.set(s.id, 1);
      speak(es, 'main'); lesson.sentences.push(s);
    }
    else if (kind === 'DIALOGUE') { dlg = { title: c[0], scene: c[1], turns: [] }; lesson.dialogues.push(dlg); }
    else if ((kind === 'A' || kind === 'B') && dlg) dlg.turns.push({ who: kind, es: c[0], en: c[1], a: speak(c[0], kind === 'A' ? 'other' : 'main') });
    else if (lesson?.tip && !lesson.sentences.length) lesson.tip.body.push(l);
    else bad(`cannot read "${l.slice(0, 40)}"`);
  });
  return course;
}

const files = fs.readdirSync(p('content')).filter(f => f.endsWith('.txt') && !f.startsWith('words')).sort();
const courses = files.map(parse);
const all = courses.flatMap(c => c.lines.flatMap(l => l.lessons));
const missing = new Set();
for (const l of all) for (const s of [...l.sentences, ...l.dialogues.flatMap(d => d.turns)])
  for (const w of words(s.es)) if (!gloss[w] && !gloss[w.toLowerCase()]) missing.add(w.toLowerCase());
if (missing.size) problems.push(`words without a meaning in content/words*.txt (${missing.size}): ${[...missing].join(' ')}`);
if (problems.length) { console.error('Please fix:\n- ' + problems.join('\n- ')); process.exit(1); }

// Every word also gets its own recording, for the learner's word list
const say = {}; for (const w of Object.keys(gloss)) { const k = id(w); say[w] = k; if (!audio.has(k)) audio.set(k, { text: w, voice: 'main' }); }

fs.mkdirSync(p('app/data'), { recursive: true }); fs.mkdirSync(p('app/audio'), { recursive: true });
fs.writeFileSync(p('app/data/courses.json'), JSON.stringify({ courses, gloss, say }));

if (!process.argv.includes('--no-audio')) {
  const run = promisify(execFile), out = k => p('app/audio', k + '.m4a');
  const todo = [...audio].filter(([k]) => !fs.existsSync(out(k))), made = todo.length;
  const worker = async () => { // four of these run side by side
    for (let job; (job = todo.pop());) {
      const [k, { text, voice }] = job, tmp = p('app/audio', k + '.aiff');
      await run('say', ['-v', VOICE[voice], '-r', '165', '-o', tmp, text]);
      await run('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '32000', tmp, out(k)]);
      fs.unlinkSync(tmp);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  for (const f of fs.readdirSync(p('app/audio'))) if (!audio.has(f.replace('.m4a', ''))) fs.unlinkSync(p('app/audio', f));
  console.log(`audio: ${made} new, ${audio.size} total`);
}

// Offline list: the version changes whenever any file changes, so the phone picks up updates
const shell = ['index.html', 'style.css', 'app.js', 'engine.js', 'icons.js', 'manifest.webmanifest', 'fonts/familjen.woff2', 'metro-180.png', 'metro-512.png', 'data/courses.json'];
const h = crypto.createHash('sha1'); for (const f of shell) if (fs.existsSync(p('app', f))) h.update(fs.readFileSync(p('app', f)));
const tpl = fs.readFileSync(p('sw.template.js'), 'utf8');
fs.writeFileSync(p('app/sw.js'), tpl.replace('__VERSION__', h.digest('hex').slice(0, 8)).replace('__SHELL__', JSON.stringify(shell)).replace('__AUDIO__', JSON.stringify([...audio.keys()].map(k => `audio/${k}.m4a`))));
console.log(`${all.length} lessons, ${all.reduce((n, l) => n + l.sentences.length, 0)} sentences, ${all.reduce((n, l) => n + l.dialogues.length, 0)} dialogues, ${Object.keys(gloss).length} word meanings`);
