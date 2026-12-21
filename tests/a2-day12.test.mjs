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
const LESSON = 'lessons/a2/day-12.html';
const source = await fs.readFile(path.join(ROOT, LESSON), 'utf8');
const lesson = readStudyLesson(source);
const sentences = screens => {
  const out = new Set();
  const walk = v => { if (typeof v === 'string') { for (const s of v.replace(/<[^>]+>/g, '').replace(/\{[a-z]\|([^}]*)\}/g, '$1').split(/(?<=[.?!])\s+/)) if (s.length > 24 && /^[A-Z]/.test(s)) out.add(s.trim()); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(screens);
  return out;
};
const sections = type => lesson.screens.filter(s => s.block > 0).flatMap(s => (s.sections || []).filter(x => x.type === type));
const TEACHING = ['classroom-instructions', 'teacher-explanations', 'word-questions', 'registration', 'school-rules', 'school-life', 'education-background', 'education-views', 'jobs-pictures', 'job-adjectives', 'what-they-do', 'my-job', 'safety', 'make-do', 'dream-job'];

test('the A2 week lesson covers 21 and 22 December in four 100-minute parts and every outcome of both rows', () => {
  assert.equal(lesson.meta.level, 'A2');
  assert.equal(lesson.meta.day, 'DAY 12');
  assert.deepEqual(lesson.blocks.map(b => b.minutes), [100, 100, 100, 100]);
  assert.deepEqual(lesson.blocks.map(b => b.title.split(' · ')[0]), ['21 Aralık', '21 Aralık', '22 Aralık', '22 Aralık']);
  for (const block of lesson.blocks) assert.equal(lesson.screens.filter(s => s.block === block.n && !s.extra && s.type !== 'break').reduce((sum, s) => sum + s.min, 0), 100, `block ${block.n}`);
  for (const id of TEACHING) assert.ok(lesson.screens.some(s => s.id === id), id);
  for (const screen of lesson.screens.filter(s => s.block > 0 && !s.extra && s.type !== 'break' && !['warm', 'warm2', 'close', 'close-day1'].includes(s.id))) assert.ok(screen.sections.some(x => x.type === 'explain' && /^Konu anlatımı/.test(x.title)), `${screen.id}: topic explanation`);
  const text = JSON.stringify(lesson);
  for (const phrase of ["Let's read", "Let's write", "Let's listen", "Let's practise", "Let's repeat", 'Tick', 'Circle', 'Underline', 'Fill in the gaps', 'Work in pairs', 'Take turns', 'You have five minutes', "Time's up", 'What does', 'mean?', 'How do you say', 'How do you pronounce', 'How do you spell', 'in Turkish', 'join the library', 'date of birth', 'email', 'underscore', "You mustn't", "don't have to", 'not allowed', 'No running', 'timetable', 'canteen', 'graduated from', 'worked as', 'Now I work as', 'dormitory', 'library', 'I think', 'In my opinion', "I don't agree", 'firefighter', 'electrician', 'tiring', 'boring', 'difficult', 'easy', 'fun', 'A teacher teaches', 'A doctor treats patients', 'What does a vet do', 'I work as', 'personal', 'Caution: wet floor', 'Wear a helmet', 'Authorised staff only', 'Mind your head', 'Watch out', 'make a mistake', 'applied for', 'Hurry up', 'pay attention', 'Be careful', "I'd like to be", 'My dream job is', 'because']) assert.ok(text.includes(phrase), phrase);
  assert.equal(lesson.teacherNotes.length, 0);
  for (const b of lesson.screens.filter(s => s.type === 'break')) assert.ok(b.next && b.art, `${b.id}: next and art`);
  for (const t of lesson.screens.flatMap(s => (s.sections || []).filter(x => x.type === 'inputTable'))) assert.ok(Array.isArray(t.ph), `${t.title}: ph must be an array`);
  assert.ok(assertPublicLessonHtml(source, 'a2/day-12'));
});

test('every teaching screen has a reading or listening, a class activity or game, and enough practice', () => {
  for (const id of TEACHING) {
    const screen = lesson.screens.find(s => s.id === id);
    assert.ok(screen.sections.some(x => ['reading', 'model', 'dialogue'].includes(x.type) || (x.type === 'callout' && /^Dinleme/.test(x.title))), `${id}: reading or listening`);
    assert.ok(screen.sections.some(x => ['activity', 'memory', 'promptCards', 'poll', 'flip'].includes(x.type)), `${id}: activity`);
    assert.ok(screen.sections.length >= 13, `${id}: ${screen.sections.length} sections`);
    assert.ok(screen.sections.find(x => x.type === 'explain').paras.length >= 4, `${id}: detailed explanation`);
  }
  assert.ok(sections('reading').length + sections('dialogue').length + sections('model').length >= 20);
  assert.ok(sections('callout').filter(x => /^Dinleme/.test(x.title)).length >= 15);
  assert.ok(sections('writer').length >= 15);
  assert.ok(sections('dictation').length >= 15);
  for (const d of sections('dictation')) for (const it of d.items) assert.equal(parseInt(it.hint, 10), it.w.replace(/[.,!?;:]/g, '').split(/\s+/).filter(Boolean).length, it.w);
  for (const g of sections('gap')) if (g.bank) for (const it of g.items) for (const a of it.a) assert.ok(a.split('|').some(v => g.bank.includes(v)), `${g.title}: ${a}`);
});

test('the grammar exercises follow the rules: a / an with jobs, -s with he and she, make and do, mustn\'t and don\'t have to', () => {
  for (const it of sections('choice').flatMap(c => c.items)) {
    const answer = it.o[it.a];
    if (/^(She|He|My \w+|I)('s| is| am|'m) ___ (artist|engineer|accountant|architect)\b/.test(it.q) || /___ (artist|engineer|accountant|architect)\.$/.test(it.q)) assert.equal(answer, 'an', it.q);
    if (/^What does .* ___\?$/.test(it.q)) assert.ok(['do', 'mean'].includes(answer), it.q);
    if (/Everybody ___ mistakes/.test(it.q)) assert.equal(answer, 'makes', it.q);
    if (/It's not necessary|It's free/.test(it.q)) assert.equal(answer, "don't have to", it.q);
  }
  const sort = sections('sort').find(x => x.id === 'make-do-sort');
  const withMake = ['a mistake', 'a decision', 'a phone call', 'friends'];
  for (const [phrase, bucket] of sort.items) assert.equal(bucket, withMake.includes(phrase) ? 0 : 1, phrase);
  const gapVerbs = sections('gap').find(g => g.title === 'Alıştırma: -s, -es, -ies');
  assert.deepEqual(gapVerbs.items.map(it => it.a[0]), ['builds', 'washes', 'studies', 'fixes', 'carries', 'plays', 'has']);
  const timetable = sections('table').find(t => /ders programından/.test(t.title));
  const toMin = t => { const [h, m] = t.split('.').map(Number); return (h < 7 ? h + 12 : h) * 60 + m; };
  for (let i = 1; i < timetable.rows.length; i++) assert.ok(toMin(timetable.rows[i][0].split('–')[0]) >= toMin(timetable.rows[i - 1][0].split('–')[1]), timetable.rows[i][0]);
});

test('the example texts use no Turkish first names that could belong to students', () => {
  const text = JSON.stringify(lesson.screens.filter(s => s.block > 0));
  for (const name of ['Ece', 'Ayla', 'Leyla', 'Mert', 'Selma', 'Kaan', 'Emre', 'Elif', 'Burak', 'Zehra', 'Aylin', 'Ayşe', 'Jale', 'Hasan', 'Emir', 'Nilüfer']) assert.ok(!new RegExp(`(^|[^\\p{L}])${name}([^\\p{L}]|$)`, 'u').test(text), name);
});

test('the lesson does not copy sentences from the previous two A2 lessons', async () => {
  for (const previous of ['a2/day-10', 'a2/day-11']) {
    const before = sentences(readStudyLesson(await fs.readFile(path.join(ROOT, `lessons/${previous}.html`), 'utf8')).screens.filter(s => s.block > 0));
    assert.deepEqual([...sentences(lesson.screens.filter(s => s.block > 0))].filter(s => before.has(s)), [], previous);
  }
});

test('the lesson keeps working after publication instrumentation', () => {
  const published = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, LESSON).html, LESSON), LESSON);
  for (const [, attrs, code] of published.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/(json|ld\+json)/.test(attrs) && code.trim()) new vm.Script(code);
});
