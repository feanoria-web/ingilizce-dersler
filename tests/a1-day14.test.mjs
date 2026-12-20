import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { readStudyLesson } from '../scripts/b1-study.mjs';
import { instrumentAssessments } from '../scripts/instrument-assessments.mjs';
import { instrumentBreakReview } from '../scripts/inject-break-review.mjs';
import { instrumentLearning } from '../scripts/instrument-learning.mjs';
import { assertPublicLessonHtml } from '../scripts/extract-teacher-guides.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LESSON = 'lessons/a1/day-14.html';
const source = await fs.readFile(path.join(ROOT, LESSON), 'utf8');
const lesson = readStudyLesson(source);
const sentences = screens => {
  const out = new Set();
  const walk = v => { if (typeof v === 'string') { for (const s of v.replace(/<[^>]+>/g, '').replace(/\{[a-z]\|([^}]*)\}/g, '$1').split(/(?<=[.?!])\s+/)) if (s.length > 24 && /^[A-Z]/.test(s)) out.add(s.trim()); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(screens);
  return out;
};
const sections = type => lesson.screens.flatMap(s => (s.sections || []).filter(x => x.type === type));
const screen = id => lesson.screens.find(s => s.id === id);
const TEACHING = ['to-be', 'have-got', 'this-that', 'present-simple', 'frequency-likes', 'can-imperatives', 'present-continuous', 'past-simple', 'ataturk', 'places', 'food-shopping', 'adjectives-compare', 'social-questions'];

test('the review lesson covers Saturday 26 December in four parts, the grammar of lessons 1–13 and the plan row of the day', () => {
  assert.equal(lesson.meta.level, 'A1');
  assert.equal(new Date(2026, 11, 26).getDay(), 6);
  assert.deepEqual(lesson.blocks.map(b => b.minutes), [50, 50, 50, 60]);
  assert.deepEqual(lesson.blocks.map(b => b.title.split(' · ')[0]), ['26 Aralık', '26 Aralık', '26 Aralık', '26 Aralık']);
  for (const block of lesson.blocks) assert.equal(lesson.screens.filter(s => s.block === block.n && !s.extra && s.type !== 'break').reduce((sum, s) => sum + s.min, 0), block.minutes, `block ${block.n}`);
  for (const id of TEACHING) assert.ok(screen(id), id);
  for (const s of lesson.screens.filter(s => s.block > 0 && !s.extra && s.type !== 'break' && !['warm', 'close'].includes(s.id))) assert.ok(s.sections.some(x => x.type === 'explain' && /^Konu anlatımı/.test(x.title)), `${s.id}: topic explanation`);
  assert.equal(lesson.outcomes.length, 18);
  const text = JSON.stringify(lesson);
  for (const phrase of ['Are you', 'have got', 'has got', 'Whose', 'These', 'Those', 'doesn’t', 'How often', 'always', 'never', 'can’t', 'Turn left', 'opposite', 'is wearing', 'was born', 'didn’t', 'Did you', 'I’ve been to', 'I’ve never been to', 'Republicanism', 'Secularism', 'Head Teacher', 'There is', 'There are', 'Is there', 'some', 'any', 'How much', 'How many', 'a loaf of', 'Here you are', 'Can I have', 'than', 'more comfortable', 'better', 'worse', 'Would you like to', 'I’d love to', 'Me neither', 'Can you repeat that', 'registration', 'Wish you were here']) assert.ok(text.includes(phrase), phrase);
  assert.equal(lesson.teacherNotes.length, 0);
  assert.ok(assertPublicLessonHtml(source, 'a1/day-14'));
});

test('every review step is rich and links back to the lessons where the topic was taught', () => {
  for (const id of TEACHING) {
    const s = screen(id);
    assert.ok(s.sections.some(x => ['reading', 'model', 'dialogue'].includes(x.type)) || s.sections.some(x => x.type === 'callout' && /^Dinleme/.test(x.title)), `${id}: reading or listening`);
    assert.ok(s.sections.some(x => x.type === 'callout' && /^Dinleme/.test(x.title)), `${id}: listening`);
    assert.ok(s.sections.some(x => ['activity', 'memory', 'poll', 'flip', 'spellGame'].includes(x.type)), `${id}: activity or game`);
    assert.ok(s.sections.some(x => x.type === 'promptCards'), `${id}: speaking`);
    assert.ok(s.sections.some(x => x.type === 'writer'), `${id}: writing`);
    assert.ok(s.sections.some(x => x.type === 'table'), `${id}: table`);
    assert.ok(s.sections.length >= 17, `${id}: ${s.sections.length} sections`);
    assert.ok(s.sections.find(x => x.type === 'explain').paras.length >= 4, `${id}: detailed explanation`);
    const ref = s.sections.find(x => x.type === 'callout' && /^Ayrıntı için/.test(x.title));
    assert.ok(ref, `${id}: link back`);
    for (const [, n] of ref.text.matchAll(/href="day-(\d\d)\.html"/g)) assert.ok(Number(n) >= 1 && Number(n) <= 13, `${id}: lesson ${n}`);
  }
  assert.ok(sections('reading').length + sections('model').length >= 14);
  assert.ok(sections('callout').filter(x => /^Dinleme/.test(x.title)).length >= 14);
  assert.ok(sections('writer').length >= 13);
  for (const w of sections('writer')) for (const c of w.checks) new RegExp(c.re, 'i');
});

test('the exercises are consistent: listening hints, word orders, gaps, choices and dates', () => {
  for (const l of sections('listen')) for (const it of l.items) assert.equal(it.hint, `${it.text.trim().split(/\s+/).length} kelime`, it.text);
  for (const o of sections('order')) for (const it of o.items) assert.deepEqual(it.w.split(' / ').flatMap(w => w.split(' ')).sort(), it.a.split(' ').sort(), it.a);
  for (const g of sections('gap')) for (const it of g.items) {
    assert.equal((it.q.match(/___/g) || []).length, it.a.length, it.q);
    if (g.bank) for (const a of it.a) assert.ok(a.split('|').some(alt => g.bank.includes(alt)), `bank: ${a}`);
  }
  for (const c of sections('choice')) for (const it of c.items) assert.ok(it.a >= 0 && it.a < it.o.length, it.q);
  for (const c of sections('callout').filter(x => /^Dinleme/.test(x.title))) assert.match(c.text, /data-say="[^"]{40,}"/, c.title);
  for (const s of sections('stepper')) for (const st of s.steps) assert.ok(Array.isArray(st.p));
  const ataturk = JSON.stringify(screen('ataturk'));
  for (const fact of ['1881', '1919', '1920', '1922', '1923', '1926', '1928', '1934', '1938', 'Ali Rıza', 'Zübeyde', '9.05']) assert.ok(ataturk.includes(fact), fact);
  assert.ok(screen('final-quiz').extra);
  assert.ok(screen('grammar-quiz').extra);
});

test('the example texts use no Turkish first names that could belong to students', () => {
  const text = JSON.stringify(lesson.screens.filter(s => s.block > 0));
  for (const name of ['Selin', 'Ayşe', 'Fatma', 'Mehmet', 'Ahmet', 'Elif', 'Zeynep', 'Emre', 'Burak', 'Mert', 'Leyla', 'Firdevs', 'Furkan', 'Berat', 'Deniz', 'Ozan', 'Kerem', 'Melike', 'Esra', 'Sena', 'Hira', 'Nehir', 'İrem', 'Nilüfer']) assert.ok(!new RegExp(`(^|[^\\p{L}])${name}(?![\\p{L}])`, 'u').test(text), name);
  for (const m of text.matchAll(/Mustafa/g)) assert.equal(text.slice(m.index, m.index + 13), 'Mustafa Kemal', 'Mustafa only as Atatürk’s name');
});

test('the review does not copy sentences from the previous two A1 lessons', async () => {
  for (const previous of ['a1/day-12', 'a1/day-13']) {
    const before = sentences(readStudyLesson(await fs.readFile(path.join(ROOT, `lessons/${previous}.html`), 'utf8')).screens.filter(s => s.block > 0));
    assert.deepEqual([...sentences(lesson.screens.filter(s => s.block > 0))].filter(s => before.has(s)), [], previous);
  }
});

test('the summary is a grammar map of all thirteen review steps and the page keeps its own storage key', () => {
  for (const id of TEACHING) assert.ok(source.includes(`["${id}"]`), `summary map: ${id}`);
  assert.match(source, /const KEEP = new Set\(\["stepper", "explain", "persons", "table"/);
  assert.match(source, /const KEY = "hudavendigar-a1-day-14-2026";/);
  assert.match(source, /A1 · DAY 14 <span>14<\/span>/);
  assert.doesNotMatch(source, /DAY 13|Day 13|hudavendigar-a1-day-13/);
  assert.ok(JSON.stringify(screen('close')).includes('general-exam.html'));
});

test('the lesson keeps working after publication instrumentation', () => {
  const published = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, LESSON).html, LESSON), LESSON);
  for (const [, attrs, code] of published.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/(json|ld\+json)/.test(attrs) && code.trim()) new vm.Script(code);
});
