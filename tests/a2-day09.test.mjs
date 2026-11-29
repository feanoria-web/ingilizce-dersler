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
const LESSON = 'lessons/a2/day-09.html';
const source = await fs.readFile(path.join(ROOT, LESSON), 'utf8');
const lesson = readStudyLesson(source);
const sentences = screens => {
  const out = new Set();
  const walk = v => { if (typeof v === 'string') { for (const s of v.replace(/<[^>]+>/g, '').replace(/\{[a-z]\|([^}]*)\}/g, '$1').split(/(?<=[.?!])\s+/)) if (s.length > 24 && /^[A-Z]/.test(s)) out.add(s.trim()); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(screens);
  return out;
};
const sections = type => lesson.screens.flatMap(s => (s.sections || []).filter(x => x.type === type));
const TEACHING = ['hobby-verbs', 'abilities', 'cinema-theatre', 'music', 'famous-writer', 'book-covers', 'film-types', 'film-review', 'characters', 'book-chat', 'food-shopping', 'quantities'];

test('the A2 week lesson covers 30 November and 1 December in four 100-minute parts and every outcome of both rows', () => {
  assert.equal(lesson.meta.level, 'A2');
  assert.deepEqual(lesson.blocks.map(b => b.minutes), [100, 100, 100, 100]);
  assert.deepEqual(lesson.blocks.map(b => b.title.split(' · ')[0]), ['30 Kasım', '30 Kasım', '1 Aralık', '1 Aralık']);
  for (const block of lesson.blocks) assert.equal(lesson.screens.filter(s => s.block === block.n && !s.extra && s.type !== 'break').reduce((sum, s) => sum + s.min, 0), 100, `block ${block.n}`);
  for (const id of TEACHING) assert.ok(lesson.screens.some(s => s.id === id), id);
  for (const screen of lesson.screens.filter(s => s.block > 0 && !s.extra && s.type !== 'break' && !['warm', 'warm2', 'close', 'close-day1'].includes(s.id))) assert.ok(screen.sections.some(x => x.type === 'explain' && /^Konu anlatımı/.test(x.title)), `${screen.id}: topic explanation`);
  const text = JSON.stringify(lesson);
  for (const phrase of ['take photos', 'play chess', 'do crosswords', "I can't cook", "I'm good at", 'How often do you go to the', 'jazz', 'classical music', 'folk music', 'Agatha Christie', 'cookbook', 'self-help', 'horror film', 'thriller', 'comedy', 'review', 'villain', 'narrator', 'crime novel', 'historical novel', 'adventure', "children's book", "What's it about", 'fruit', 'vegetables', 'a few', 'a little', 'a lot of', 'very little', 'too much', 'countable', 'uncountable']) assert.ok(text.includes(phrase), phrase);
  assert.equal(lesson.teacherNotes.length, 0);
  assert.ok(assertPublicLessonHtml(source, 'a2/day-09'));
});

test('every teaching screen has a reading or listening, a class activity or game, and enough practice', () => {
  for (const id of TEACHING) {
    const screen = lesson.screens.find(s => s.id === id);
    assert.ok(screen.sections.some(x => ['reading', 'model', 'dialogue'].includes(x.type) || (x.type === 'callout' && /^Dinleme/.test(x.title))), `${id}: reading or listening`);
    assert.ok(screen.sections.some(x => ['activity', 'memory', 'promptCards', 'poll', 'flip'].includes(x.type)), `${id}: activity`);
    assert.ok(screen.sections.length >= 12, `${id}: ${screen.sections.length} sections`);
  }
  assert.ok(sections('reading').length >= 12);
  assert.ok(sections('callout').filter(x => /^Dinleme/.test(x.title)).length >= 13);
  assert.ok(sections('writer').length >= 3);
});

test('the quantity exercises follow the rules: a few with plurals, a little and much with uncountable nouns', () => {
  const uncountable = /\b(milk|water|salt|sugar|money|cheese|bread|advice|information|time|petrol)\b/;
  for (const it of sections('gap').flatMap(g => g.items)) for (const a of it.a) for (const option of a.split('|')) {
    if (option === 'a few') assert.ok(!uncountable.test(it.q.split('___')[1] || ''), it.q);
    if (option === 'a little') assert.ok(!/___ \w+s\b/.test(it.q) || uncountable.test(it.q), it.q);
  }
  assert.ok(sections('reading').some(r => r.id === 'student-flat'));
});

test('the example texts use no Turkish first names that could belong to students', () => {
  const text = JSON.stringify(lesson.screens.filter(s => s.block > 0));
  for (const name of ['Ece', 'Ayla', 'Leyla', 'Mert', 'Selma', 'Kaan', 'Emre', 'Elif', 'Burak', 'Zehra', 'Aylin', 'Ayşe', 'Jale', 'Hasan']) assert.ok(!new RegExp(`\\b${name}\\b`).test(text), name);
});

test('the lesson does not copy sentences from the previous two A2 lessons', async () => {
  for (const previous of ['a2/day-07', 'a2/day-08']) {
    const before = sentences(readStudyLesson(await fs.readFile(path.join(ROOT, `lessons/${previous}.html`), 'utf8')).screens.filter(s => s.block > 0));
    assert.deepEqual([...sentences(lesson.screens.filter(s => s.block > 0))].filter(s => before.has(s)), [], previous);
  }
});

test('the lesson keeps working after publication instrumentation', () => {
  const published = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, LESSON).html, LESSON), LESSON);
  for (const [, attrs, code] of published.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/(json|ld\+json)/.test(attrs) && code.trim()) new vm.Script(code);
});
