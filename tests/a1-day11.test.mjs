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
const LESSON = 'lessons/a1/day-11.html';
const source = await fs.readFile(path.join(ROOT, LESSON), 'utf8');
const lesson = readStudyLesson(source);
const sentences = screens => {
  const out = new Set();
  const walk = v => { if (typeof v === 'string') { for (const s of v.replace(/<[^>]+>/g, '').replace(/\{[a-z]\|([^}]*)\}/g, '$1').split(/(?<=[.?!])\s+/)) if (s.length > 24 && /^[A-Z]/.test(s)) out.add(s.trim()); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(screens);
  return out;
};
const sections = type => lesson.screens.flatMap(s => (s.sections || []).filter(x => x.type === type));
const TEACHING = ['months', 'month-order', 'seasons', 'ordinals', 'birthdays', 'special-days', 'bayram', 'special-day-text', 'sequence', 'my-special-day', 'weather', 'likes', 'hobby-pictures', 'ask-likes', 'hobby-text', 'likes-talk'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

test('the lesson covers 5 and 6 December in eight parts and every outcome of both plan rows', () => {
  assert.equal(lesson.meta.level, 'A1');
  assert.deepEqual(lesson.blocks.map(b => b.minutes), [50, 50, 50, 60, 50, 50, 50, 60]);
  assert.deepEqual(lesson.blocks.map(b => b.title.split(' · ')[0]), ['5 Aralık', '5 Aralık', '5 Aralık', '5 Aralık', '6 Aralık', '6 Aralık', '6 Aralık', '6 Aralık']);
  for (const block of lesson.blocks) assert.equal(lesson.screens.filter(s => s.block === block.n && !s.extra && s.type !== 'break').reduce((sum, s) => sum + s.min, 0), block.minutes, `block ${block.n}`);
  for (const id of TEACHING) assert.ok(lesson.screens.some(s => s.id === id), id);
  for (const screen of lesson.screens.filter(s => s.block > 0 && !s.extra && s.type !== 'break' && !['warm', 'warm2', 'close', 'close-day1'].includes(s.id))) assert.ok(screen.sections.some(x => x.type === 'explain' && /^Konu anlatımı/.test(x.title)), `${screen.id}: topic explanation`);
  const text = JSON.stringify(lesson);
  for (const phrase of [...MONTHS, 'The month after', 'The month before', 'spring', 'summer', 'autumn', 'winter', 'the fifth of December', 'twelfth', "When's your birthday", 'I was born', 'Republic Day', "Children's Day", 'Ramazan Bayramı', 'Kurban Bayramı', 'First', 'Then', 'After that', 'Finally', "What's the weather like", "It's raining", 'I love', "I don't mind", 'I hate', 'Do you like', 'True', 'False']) assert.ok(text.includes(phrase), phrase);
  assert.equal(lesson.teacherNotes.length, 0);
  assert.ok(assertPublicLessonHtml(source, 'a1/day-11'));
});

test('the months, seasons and ordinal facts in the exercises are right', () => {
  const sort = sections('sort').find(s => s.id === 'month-season');
  const season = Object.fromEntries(sort.items.map(([m, b]) => [m, sort.buckets[b]]));
  for (const m of ['March', 'April', 'May']) assert.match(season[m], /spring/);
  for (const m of ['June', 'July', 'August']) assert.match(season[m], /summer/);
  for (const m of ['September', 'October', 'November']) assert.match(season[m], /autumn/);
  for (const m of ['December', 'January', 'February']) assert.match(season[m], /winter/);
  const table = sections('table').find(t => /Önce · ay · sonra/.test(t.title));
  for (const [before, month, after] of table.rows) {
    const i = MONTHS.indexOf(month);
    assert.equal(before, MONTHS[(i + 11) % 12]);
    assert.equal(after, MONTHS[(i + 1) % 12]);
  }
  const days = sections('table').find(t => /Takvimde önemli günler/.test(t.title)).rows.map(r => r.slice(0, 2).join(' '));
  for (const fact of ['23 April National Sovereignty', '29 October Republic Day', '30 August Victory Day', '19 May Commemoration', '24 November Teachers']) assert.ok(days.some(d => d.startsWith(fact)), fact);
});

test('every teaching screen is rich: a reading or listening, an activity or game, a speaking, research or writing task and at least twelve sections', () => {
  for (const id of TEACHING) {
    const screen = lesson.screens.find(s => s.id === id);
    assert.ok(screen.sections.some(x => ['reading', 'model', 'dialogue'].includes(x.type) || (x.type === 'callout' && /^Dinleme/.test(x.title))), `${id}: reading or listening`);
    assert.ok(screen.sections.some(x => ['activity', 'memory', 'poll', 'flip', 'spellGame'].includes(x.type)), `${id}: activity or game`);
    assert.ok(screen.sections.some(x => (x.type === 'inputTable' && /^Araştıralım/.test(x.title)) || x.type === 'promptCards' || x.type === 'writer'), `${id}: research, speaking or writing`);
    assert.ok(screen.sections.length >= 12, `${id}: ${screen.sections.length} sections`);
  }
  assert.ok(sections('reading').length + sections('model').length >= 25);
  assert.ok(sections('callout').filter(x => /^Dinleme/.test(x.title)).length >= 20);
  assert.ok(sections('writer').length >= 4);
});

test('the example texts use no Turkish first names that could belong to students', () => {
  const text = JSON.stringify(lesson.screens.filter(s => s.block > 0));
  for (const name of ['Selin', 'Ayşe', 'Fatma', 'Mehmet', 'Ahmet', 'Elif', 'Zeynep', 'Emre', 'Burak', 'Mert', 'Leyla', 'Firdevs', 'Furkan', 'Berat']) assert.ok(!new RegExp(`\\b${name}\\b`).test(text), name);
});

test('the lesson does not copy sentences from the previous two A1 lessons', async () => {
  for (const previous of ['a1/day-09', 'a1/day-10']) {
    const before = sentences(readStudyLesson(await fs.readFile(path.join(ROOT, `lessons/${previous}.html`), 'utf8')).screens.filter(s => s.block > 0));
    assert.deepEqual([...sentences(lesson.screens.filter(s => s.block > 0))].filter(s => before.has(s)), [], previous);
  }
});

test('the lesson keeps working after publication instrumentation', () => {
  const published = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, LESSON).html, LESSON), LESSON);
  for (const [, attrs, code] of published.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/(json|ld\+json)/.test(attrs) && code.trim()) new vm.Script(code);
});
