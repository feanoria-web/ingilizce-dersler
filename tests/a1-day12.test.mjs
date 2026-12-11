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
const LESSON = 'lessons/a1/day-12.html';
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
const TEACHING = ['hobby-reading', 'text-questions', 'favourites', 'write-favourite', 'negatives', 'can-cant', 'famous-people', 'my-hero', 'price-tags', 'how-much', 'maths', 'announcements', 'shop-talk', 'dont-understand', 'dictionary-detective', 'signs', 'catalogue', 'linked-sentences'];

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const words = n => {
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
  if (n < 1000) return `${Math.floor(n / 100) === 1 ? 'a' : ONES[Math.floor(n / 100)]} hundred${n % 100 ? ' and ' + words(n % 100) : ''}`;
  return `${ONES[Math.floor(n / 1000)]} thousand${n % 1000 ? (n % 1000 < 100 ? ' and ' : ' ') + words(n % 1000).replace(/^a hundred/, 'one hundred') : ''}`;
};

test('the lesson covers 12 and 13 December in eight parts and every outcome of both plan rows', () => {
  assert.equal(lesson.meta.level, 'A1');
  assert.deepEqual(lesson.blocks.map(b => b.minutes), [50, 50, 50, 60, 50, 50, 50, 60]);
  assert.deepEqual(lesson.blocks.map(b => b.title.split(' · ')[0]), ['12 Aralık', '12 Aralık', '12 Aralık', '12 Aralık', '13 Aralık', '13 Aralık', '13 Aralık', '13 Aralık']);
  for (const block of lesson.blocks) assert.equal(lesson.screens.filter(s => s.block === block.n && !s.extra && s.type !== 'break').reduce((sum, s) => sum + s.min, 0), block.minutes, `block ${block.n}`);
  for (const id of TEACHING) assert.ok(screen(id), id);
  for (const s of lesson.screens.filter(s => s.block > 0 && !s.extra && s.type !== 'break' && !['warm', 'warm2', 'close', 'close-day1'].includes(s.id))) assert.ok(s.sections.some(x => x.type === 'explain' && /^Konu anlatımı/.test(x.title)), `${s.id}: topic explanation`);
  assert.equal(lesson.outcomes.length, 17);
  const text = JSON.stringify(lesson);
  for (const phrase of ['True', 'False', 'The text says', 'How often', 'Who helps him', 'My favourite', 'because', 'documentary', 'actress', "doesn't like", "isn't", "didn't", "I can't", 'Can you', 'very well', 'She lives in', 'I admire', 'How much is this', 'How much are those', 'altogether', "Here's your change", 'plus', 'minus', 'times', 'divided by', 'Attention, please', 'platform', 'delayed', 'Can I try it on', 'What size are you', "I'm just looking", "Sorry, I don't understand", 'Can you speak more slowly', 'What does', 'How do you spell it', 'dictionary', 'SOLD OUT', 'OUT OF ORDER', 'made of', 'leather']) assert.ok(text.includes(phrase), phrase);
  assert.equal(lesson.teacherNotes.length, 0);
  assert.ok(assertPublicLessonHtml(source, 'a1/day-12'));
});

test('every teaching screen is rich: a reading or listening, an activity or game, a speaking, research or writing task and at least fourteen sections', () => {
  for (const id of TEACHING) {
    const s = screen(id);
    assert.ok(s.sections.some(x => ['reading', 'model', 'dialogue'].includes(x.type) || (x.type === 'callout' && /^Dinleme/.test(x.title))), `${id}: reading or listening`);
    assert.ok(s.sections.some(x => ['activity', 'memory', 'poll', 'flip', 'spellGame'].includes(x.type)), `${id}: activity or game`);
    assert.ok(s.sections.some(x => (x.type === 'inputTable' && /^Araştıralım/.test(x.title)) || x.type === 'promptCards' || x.type === 'writer'), `${id}: research, speaking or writing`);
    assert.ok(s.sections.length >= 14, `${id}: ${s.sections.length} sections`);
    assert.ok(s.sections.find(x => x.type === 'explain').paras.length >= 3, `${id}: detailed explanation`);
  }
  assert.ok(sections('reading').length + sections('model').length >= 30);
  assert.ok(sections('callout').filter(x => /^Dinleme/.test(x.title)).length >= 22);
  assert.ok(sections('writer').length >= 10);
  for (const w of sections('writer')) for (const c of w.checks) new RegExp(c.re, 'i');
});

test('the maths, the prices and the dates in the exercises are right', () => {
  const flipped = screen('maths').sections.find(x => x.type === 'flip' && /İşlem/.test(x.title)).items;
  for (const [front, back] of flipped) {
    const m = /^(\d+) ([×+−÷]) ₺?(\d+)$/.exec(front);
    const off = /^50% off ₺(\d+)$/.exec(front);
    const value = m ? { '×': (a, b) => a * b, '+': (a, b) => a + b, '−': (a, b) => a - b, '÷': (a, b) => a / b }[m[2]](+m[1], +m[3]) : +off[1] / 2;
    assert.ok(back.includes(words(value)), `${front} → ${back} (${words(value)})`);
  }
  const caller = sections('caller')[0];
  assert.equal(caller.labels.length, caller.words.length);
  assert.deepEqual(sections('bingoCards')[0].pool, caller.labels);
  for (const [i, label] of caller.labels.entries()) {
    const [, whole] = /^[₺£€$]([\d,]+)/.exec(label);
    assert.ok(caller.words[i].includes(words(+whole.replace(',', ''))), `${label} → ${caller.words[i]}`);
  }
  const shop = screen('how-much').sections.find(x => x.type === 'dialogue');
  assert.match(JSON.stringify(shop), /six hundred and fifty/);
  assert.equal(650 + 2 * 45, 740);
  assert.match(JSON.stringify(shop), /seven hundred and forty lira altogether/);
  const receipt = screen('maths').sections.find(x => x.type === 'model').text;
  assert.match(receipt, /TOTAL ₺500/);
  assert.equal(2 * 15 + 3 * 40 + 210 + 4 * 35, 500);
  const poster = JSON.stringify(screen('signs').sections.find(x => x.id === 'market-poster'));
  assert.match(poster, /Sat 19 & Sun 20 December/);
  assert.equal(new Date(2026, 11, 19).getDay(), 6);
  assert.equal(new Date(2026, 11, 12).getDay(), 6);
});

test('the example texts use no Turkish first names that could belong to students', () => {
  const text = JSON.stringify(lesson.screens.filter(s => s.block > 0));
  for (const name of ['Selin', 'Ayşe', 'Fatma', 'Mehmet', 'Ahmet', 'Elif', 'Zeynep', 'Emre', 'Burak', 'Mert', 'Leyla', 'Firdevs', 'Furkan', 'Berat', 'Deniz', 'Ozan', 'Kemal']) assert.ok(!new RegExp(`\\b${name}\\b`).test(text), name);
});

test('the lesson does not copy sentences from the previous two A1 lessons', async () => {
  for (const previous of ['a1/day-10', 'a1/day-11']) {
    const before = sentences(readStudyLesson(await fs.readFile(path.join(ROOT, `lessons/${previous}.html`), 'utf8')).screens.filter(s => s.block > 0));
    assert.deepEqual([...sentences(lesson.screens.filter(s => s.block > 0))].filter(s => before.has(s)), [], previous);
  }
});

test('the lesson keeps working after publication instrumentation', () => {
  const published = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, LESSON).html, LESSON), LESSON);
  for (const [, attrs, code] of published.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/(json|ld\+json)/.test(attrs) && code.trim()) new vm.Script(code);
});
