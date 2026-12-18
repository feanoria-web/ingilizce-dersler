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
const LESSON = 'lessons/a1/day-13.html';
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
const TEACHING = ['pictures', 'invite-message', 'suggestions', 'offers', 'phone-invite', 'dialogue-order', 'invitation-card', 'ataturk-ideas', 'ataturk-words', 'write-invitation', 'travel-words', 'travel-talk', 'trip-text', 'phone-call', 'dictionary-travel', 'wrong-sentences', 'postcards', 'write-postcard'];

test('the lesson covers 19 and 20 December in eight parts and every outcome of both plan rows', () => {
  assert.equal(lesson.meta.level, 'A1');
  assert.deepEqual(lesson.blocks.map(b => b.minutes), [50, 50, 50, 60, 50, 50, 50, 60]);
  assert.deepEqual(lesson.blocks.map(b => b.title.split(' · ')[0]), ['19 Aralık', '19 Aralık', '19 Aralık', '19 Aralık', '20 Aralık', '20 Aralık', '20 Aralık', '20 Aralık']);
  for (const block of lesson.blocks) assert.equal(lesson.screens.filter(s => s.block === block.n && !s.extra && s.type !== 'break').reduce((sum, s) => sum + s.min, 0), block.minutes, `block ${block.n}`);
  for (const id of TEACHING) assert.ok(screen(id), id);
  for (const s of lesson.screens.filter(s => s.block > 0 && !s.extra && s.type !== 'break' && !['warm', 'warm2', 'close', 'close-day1'].includes(s.id))) assert.ok(s.sections.some(x => x.type === 'explain' && /^Konu anlatımı/.test(x.title)), `${s.id}: topic explanation`);
  assert.equal(lesson.outcomes.length, 18);
  const text = JSON.stringify(lesson);
  for (const phrase of ['There are', 'on the left', 'in the middle', 'Would you like to come', 'voice message', "Let’s", 'How about', 'Why don’t we', 'Good idea', 'Would you like some', 'Shall I', 'No, thank you', 'Are you free', 'I’d love to', 'I’m afraid I can’t', 'RSVP', 'You’re invited', 'Republicanism', 'Secularism', 'Six Arrows', 'Peace at home, peace in the world', 'by train', 'on foot', 'How long does it take', 'return', 'platform', 'Doesn’t say', 'How can I help you', 'Can you spell that', 'double', 'dictionary', 'because', 'First', 'Finally', 'Greetings from', 'Wish you were here', 'Thanks for your e-mail', 'Take care']) assert.ok(text.includes(phrase), phrase);
  assert.equal(lesson.teacherNotes.length, 0);
  assert.ok(assertPublicLessonHtml(source, 'a1/day-13'));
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

test('the exercises are consistent: listening hints, word orders, gaps, choices and dates', () => {
  for (const l of sections('listen')) for (const it of l.items) assert.equal(it.hint, `${it.text.trim().split(/\s+/).length} kelime`, it.text);
  for (const o of sections('order')) for (const it of o.items) assert.deepEqual(it.w.split(' / ').flatMap(w => w.split(' ')).sort(), it.a.split(' ').sort(), it.a);
  for (const g of sections('gap')) for (const it of g.items) assert.equal((it.q.match(/___/g) || []).length, it.a.length, it.q);
  for (const c of sections('choice')) for (const it of c.items) assert.ok(it.a >= 0 && it.a < it.o.length, it.q);
  for (const c of sections('callout').filter(x => /^Dinleme/.test(x.title))) assert.match(c.text, /data-say="[^"]{40,}"/, c.title);
  for (const s of sections('stepper')) for (const st of s.steps) assert.ok(Array.isArray(st.p));
  // the invitations and the plan dates fall on the right weekdays
  assert.equal(new Date(2026, 11, 19).getDay(), 6);
  assert.equal(new Date(2026, 11, 20).getDay(), 0);
  assert.equal(new Date(2027, 0, 9).getDay(), 6);
  assert.equal(new Date(2027, 1, 14).getDay(), 0);
  assert.equal(new Date(2027, 0, 23).getDay(), 6);
  const card = JSON.stringify(screen('invitation-card'));
  assert.match(card, /Sat(urday)? 9 January/);
  assert.match(card, /Sun(day)? 14 February/);
  assert.match(JSON.stringify(screen('write-invitation')), /Saturday 23 January|Sat 23 Jan/);
  const ataturk = JSON.stringify(screen('ataturk-ideas'));
  for (const year of ['1923', '1924', '1928', '1934', '1937']) assert.ok(ataturk.includes(year), year);
  const quiz = lesson.screens.find(s => s.id === 'final-quiz');
  assert.ok(quiz.extra);
});

test('the example texts use no Turkish first names that could belong to students', () => {
  const text = JSON.stringify(lesson.screens.filter(s => s.block > 0));
  for (const name of ['Selin', 'Ayşe', 'Fatma', 'Mehmet', 'Ahmet', 'Elif', 'Zeynep', 'Emre', 'Burak', 'Mert', 'Leyla', 'Firdevs', 'Furkan', 'Berat', 'Deniz', 'Ozan', 'Kerem', 'Melike', 'Esra', 'Sena', 'Hira', 'Nehir', 'İrem']) assert.ok(!new RegExp(`(^|[^\\p{L}])${name}(?![\\p{L}])`, 'u').test(text), name);
  for (const m of text.matchAll(/Mustafa/g)) assert.equal(text.slice(m.index, m.index + 14), 'Mustafa Kemal', 'Mustafa only as Atatürk’s name');
});

test('the lesson does not copy sentences from the previous two A1 lessons', async () => {
  for (const previous of ['a1/day-11', 'a1/day-12']) {
    const before = sentences(readStudyLesson(await fs.readFile(path.join(ROOT, `lessons/${previous}.html`), 'utf8')).screens.filter(s => s.block > 0));
    assert.deepEqual([...sentences(lesson.screens.filter(s => s.block > 0))].filter(s => before.has(s)), [], previous);
  }
});

test('the summary covers all eighteen teaching steps and the page keeps its own storage key', () => {
  for (const id of TEACHING) assert.ok(source.includes(`["${id}"]`), `summary map: ${id}`);
  assert.match(source, /const KEY = "hudavendigar-a1-day-13-2026";/);
  assert.doesNotMatch(source, /DAY 12|Day 12|day-12/);
});

test('the lesson keeps working after publication instrumentation', () => {
  const published = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, LESSON).html, LESSON), LESSON);
  for (const [, attrs, code] of published.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/(json|ld\+json)/.test(attrs) && code.trim()) new vm.Script(code);
});
