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
const LESSON = 'lessons/b1/day-12.html';
const source = await fs.readFile(path.join(ROOT, LESSON), 'utf8');
const lesson = readStudyLesson(source);
const sentences = screens => {
  const out = new Set();
  const walk = v => { if (typeof v === 'string') { for (const s of v.replace(/<[^>]+>/g, '').replace(/\{[a-z]\|([^}]*)\}/g, '$1').split(/(?<=[.?!])\s+/)) if (s.length > 24 && /^[A-Z]/.test(s)) out.add(s.trim()); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(screens);
  return out;
};
const sections = type => lesson.screens.flatMap(s => (s.sections || []).filter(x => x.type === type));
const TEACHING = ['job-stats', 'trending-jobs', 'career-choice', 'job-ads', 'which-job', 'ask-info', 'application', 'cv-table', 'appointment', 'interview-skills', 'conditions', 'clarify', 'roles', 'workplace-talk', 'messages', 'work-diary', 'group-decisions', 'meetings'];

test('the B1 week lesson covers 30 November, 1 and 2 December in six 100-minute parts', () => {
  assert.equal(lesson.meta.level, 'B1');
  assert.deepEqual(lesson.blocks.map(b => b.minutes), [100, 100, 100, 100, 100, 100]);
  assert.deepEqual(lesson.blocks.map(b => b.title.split(' · ')[0]), ['30 Kasım', '30 Kasım', '1 Aralık', '1 Aralık', '2 Aralık', '2 Aralık']);
  for (const block of lesson.blocks) assert.equal(lesson.screens.filter(s => s.block === block.n && !s.extra && s.type !== 'break').reduce((sum, s) => sum + s.min, 0), 100, `block ${block.n}`);
  for (const id of TEACHING) assert.ok(lesson.screens.some(s => s.id === id), id);
  for (const screen of lesson.screens.filter(s => s.block > 0 && !s.extra && s.type !== 'break' && !/^(warm\d?|close(-day\d)?)$/.test(s.id))) assert.ok(screen.sections.some(x => x.type === 'explain' && /^Konu anlatımı/.test(x.title)), `${screen.id}: topic explanation`);
  const text = JSON.stringify(lesson);
  for (const phrase of ['bar chart', 'per cent', 'rose sharply', 'in demand', 'What matters most to me', 'essential', 'desirable', 'full-time', 'Could you tell me whether', 'I am writing to apply for the position of', 'Please find attached', 'Yours faithfully', 'Personal details', 'Work experience', 'Would Thursday', 'reschedule', "I'm familiar with", 'probation period', 'annual leave', "I didn't quite catch that", 'in charge of', 'report to', 'Can I take a message', 'She said she', 'asked you to', 'learning diary', "Why don't we", 'the agenda', 'the minutes']) assert.ok(text.includes(phrase), phrase);
  assert.equal(lesson.teacherNotes.length, 0);
  assert.ok(assertPublicLessonHtml(source, 'b1/day-12'));
});

test('every teaching screen has a reading, listening or model text, an activity or speaking task, and enough practice', () => {
  for (const id of TEACHING) {
    const screen = lesson.screens.find(s => s.id === id);
    assert.ok(screen.sections.some(x => ['reading', 'model', 'dialogue'].includes(x.type) || (x.type === 'callout' && /^Dinleme/.test(x.title))), `${id}: text`);
    assert.ok(screen.sections.some(x => ['activity', 'promptCards'].includes(x.type)), `${id}: activity`);
    assert.ok(screen.sections.length >= 12, `${id}: ${screen.sections.length} sections`);
    const explain = screen.sections.find(x => x.type === 'explain');
    assert.ok(explain.paras.length >= 3, `${id}: detailed explanation`);
  }
  assert.ok(sections('reading').length + sections('model').length >= 20);
  assert.ok(sections('callout').filter(x => /^Dinleme/.test(x.title)).length >= 16);
  assert.ok(sections('writer').length >= 7);
});

test('the formal writing checkers reject contractions and the model letters follow the rules they teach', () => {
  const formalWriters = sections('writer').filter(w => /application|information/i.test(w.titleTR));
  assert.ok(formalWriters.length >= 2);
  for (const w of formalWriters) {
    const neg = w.checks.find(c => c.neg);
    assert.ok(neg && new RegExp(neg.re).test("I'm writing") && new RegExp(neg.re).test("It's great"), w.titleTR);
  }
  for (const m of sections('model').filter(m => /Dear (Ms|Mr|Sir)/.test(m.text))) {
    assert.ok(!/\b(I'm|can't|don't|I'd|I've)\b/.test(m.text.replace(/<[^>]+>/g, ' ')), m.title);
    assert.ok(/Yours (sincerely|faithfully)/.test(m.text), m.title);
    if (/Dear Sir or Madam/.test(m.text)) assert.match(m.text, /Yours faithfully/);
  }
});

test('reported speech answers move the tense back', () => {
  const items = sections('gap').filter(g => /dolaylı anlatım/.test(g.title)).flatMap(g => g.items);
  assert.ok(items.length >= 8);
  for (const it of items) for (const a of it.a) for (const option of a.split('|')) assert.ok(!/^(will|can|is|am|are|have)$/.test(option), `${it.q}: ${option}`);
});

test('the example texts avoid Turkish first names that could belong to students', () => {
  const text = JSON.stringify(lesson.screens.filter(s => s.block > 0));
  for (const name of ['Aylin', 'Sinem', 'Murat', 'Hande', 'Kemal', 'Kerem', 'Baran', 'Elif', 'Emre', 'Burak', 'Zeynep', 'Mehmet', 'Ayşe', 'Selin', 'Okan', 'Ali']) assert.ok(!new RegExp(`\\b${name}\\b`).test(text), name);
});

test('the lesson does not copy sentences from the previous B1 lessons', async () => {
  for (const previous of ['b1/day-10', 'b1/day-11']) {
    const before = sentences(readStudyLesson(await fs.readFile(path.join(ROOT, `lessons/${previous}.html`), 'utf8')).screens.filter(s => s.block > 0));
    // fixed formal-letter formulas are taught on purpose; they are not copied content
    const formulas = /look forward to hearing from you|I would be grateful if you could|I am writing to apply/;
    assert.deepEqual([...sentences(lesson.screens.filter(s => s.block > 0))].filter(s => before.has(s) && !formulas.test(s)), [], previous);
  }
});

test('the lesson keeps working after publication instrumentation', () => {
  const published = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, LESSON).html, LESSON), LESSON);
  for (const [, attrs, code] of published.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/(json|ld\+json)/.test(attrs) && code.trim()) new vm.Script(code);
});
