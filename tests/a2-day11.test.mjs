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
const LESSON = 'lessons/a2/day-11.html';
const source = await fs.readFile(path.join(ROOT, LESSON), 'utf8');
const lesson = readStudyLesson(source);
const sentences = screens => {
  const out = new Set();
  const walk = v => { if (typeof v === 'string') { for (const s of v.replace(/<[^>]+>/g, '').replace(/\{[a-z]\|([^}]*)\}/g, '$1').split(/(?<=[.?!])\s+/)) if (s.length > 24 && /^[A-Z]/.test(s)) out.add(s.trim()); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(screens);
  return out;
};
const sections = type => lesson.screens.flatMap(s => (s.sections || []).filter(x => x.type === type));
const TEACHING = ['needs', 'quantifiers', 'and-with', 'phone-order', 'bills-forms', 'restaurant-order', 'restaurant-requests', 'comparatives', 'superlatives', 'tickets', 'shop-types', 'famous-markets', 'shopping-preferences', 'new-things', 'order-status'];

test('the A2 week lesson covers 15 and 16 December in four 100-minute parts and every outcome of both rows', () => {
  assert.equal(lesson.meta.level, 'A2');
  assert.deepEqual(lesson.blocks.map(b => b.minutes), [100, 100, 100, 100]);
  assert.deepEqual(lesson.blocks.map(b => b.title.split(' · ')[0]), ['15 Aralık', '15 Aralık', '16 Aralık', '16 Aralık']);
  for (const block of lesson.blocks) assert.equal(lesson.screens.filter(s => s.block === block.n && !s.extra && s.type !== 'break').reduce((sum, s) => sum + s.min, 0), 100, `block ${block.n}`);
  for (const id of TEACHING) assert.ok(lesson.screens.some(s => s.id === id), id);
  for (const screen of lesson.screens.filter(s => s.block > 0 && !s.extra && s.type !== 'break' && !['warm', 'warm2', 'close', 'close-day1'].includes(s.id))) assert.ok(screen.sections.some(x => x.type === 'explain' && /^Konu anlatımı/.test(x.title)), `${screen.id}: topic explanation`);
  const text = JSON.stringify(lesson);
  for (const phrase of ['We need', "don't need any", 'All of', 'None of', 'Most of', 'a little', 'a few', 'by bus', 'on foot', 'with my', "I'd like to order", 'How long will it take', 'Due date', 'VAT', 'signature', 'Are you ready to order', "I'll have the", 'What do you recommend', 'without onions', 'have the bill', 'pay separately', 'cheaper than', 'more expensive than', "isn't as expensive as", 'the cheapest', 'the most expensive', 'too loose', 'Sorry, how much did you say', 'Could you repeat that', "the stationer's", "the butcher's", "the baker's", 'Grand Bazaar', 'Koza Han', 'I prefer', 'The last thing I bought', 'Enjoy your new', 'It really suits you', 'Congratulations on your new', "I'm calling about my order", 'out for delivery', 'tracking number']) assert.ok(text.includes(phrase), phrase);
  assert.equal(lesson.teacherNotes.length, 0);
  for (const b of lesson.screens.filter(s => s.type === 'break')) assert.ok(b.next && b.art, `${b.id}: next and art`);
  for (const t of lesson.screens.flatMap(s => (s.sections || []).filter(x => x.type === 'inputTable'))) assert.ok(Array.isArray(t.ph), `${t.title}: ph must be an array`);
  assert.ok(assertPublicLessonHtml(source, 'a2/day-11'));
});

test('every teaching screen has a reading or listening, a class activity or game, and enough practice', () => {
  for (const id of TEACHING) {
    const screen = lesson.screens.find(s => s.id === id);
    assert.ok(screen.sections.some(x => ['reading', 'model', 'dialogue'].includes(x.type) || (x.type === 'callout' && /^Dinleme/.test(x.title))), `${id}: reading or listening`);
    assert.ok(screen.sections.some(x => ['activity', 'memory', 'promptCards', 'poll', 'flip'].includes(x.type)), `${id}: activity`);
    assert.ok(screen.sections.length >= 12, `${id}: ${screen.sections.length} sections`);
  }
  assert.ok(sections('reading').length + sections('dialogue').length + sections('model').length >= 25);
  assert.ok(sections('callout').filter(x => /^Dinleme/.test(x.title)).length >= 15);
  assert.ok(sections('writer').length >= 12);
  assert.ok(sections('dictation').length >= 15);
});

test('the grammar exercises follow the rules: a little with uncountables, a few with plurals, comparatives with than', () => {
  const sort = sections('sort').find(x => x.id === 'few-little-sort');
  const uncountable = ['honey', 'money', 'salt', 'time', 'butter'];
  for (const [word, bucket] of sort.items) assert.equal(bucket, uncountable.includes(word) ? 1 : 0, word);
  for (const it of sections('gap').flatMap(g => g.items)) for (const a of it.a) for (const option of a.split('|')) {
    if (/^more \w+$/.test(option)) assert.ok(/___ than/.test(it.q), it.q);
  }
  const bill = sections('model').find(m => /elektrik/.test(m.title)).text;
  assert.equal(716.10 + 128.90, 845);
  assert.match(bill, /Total to pay: ₺845\.00/);
  const ticket = sections('model').find(m => /internet bileti/.test(m.title)).text;
  assert.equal(290 + 220, 510);
  assert.match(ticket, /Total paid: ₺510/);
  assert.equal(new Date(2026, 11, 18).getDay(), 5);
  assert.match(ticket, /Friday 18 December/);
  assert.ok(sections('menu').length >= 1);
});

test('the example texts use no Turkish first names that could belong to students', () => {
  const text = JSON.stringify(lesson.screens.filter(s => s.block > 0));
  for (const name of ['Ece', 'Ayla', 'Leyla', 'Mert', 'Selma', 'Kaan', 'Emre', 'Elif', 'Burak', 'Zehra', 'Aylin', 'Ayşe', 'Jale', 'Hasan']) assert.ok(!new RegExp(`\\b${name}\\b`).test(text), name);
});

test('the lesson does not copy sentences from the previous two A2 lessons', async () => {
  for (const previous of ['a2/day-09', 'a2/day-10']) {
    const before = sentences(readStudyLesson(await fs.readFile(path.join(ROOT, `lessons/${previous}.html`), 'utf8')).screens.filter(s => s.block > 0));
    assert.deepEqual([...sentences(lesson.screens.filter(s => s.block > 0))].filter(s => before.has(s)), [], previous);
  }
});

test('the lesson keeps working after publication instrumentation', () => {
  const published = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, LESSON).html, LESSON), LESSON);
  for (const [, attrs, code] of published.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/(json|ld\+json)/.test(attrs) && code.trim()) new vm.Script(code);
});
