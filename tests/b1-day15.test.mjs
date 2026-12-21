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
const LESSON = 'lessons/b1/day-15.html';
const source = await fs.readFile(path.join(ROOT, LESSON), 'utf8');
const lesson = readStudyLesson(source);
const sentences = screens => {
  const out = new Set();
  const walk = v => { if (typeof v === 'string') { for (const s of v.replace(/<[^>]+>/g, '').replace(/\{[a-z]\|([^}]*)\}/g, '$1').split(/(?<=[.?!])\s+/)) if (s.length > 24 && /^[A-Z]/.test(s)) out.add(s.trim()); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(screens);
  return out;
};
const sections = type => lesson.screens.filter(s => s.block > 0).flatMap(s => (s.sections || []).filter(x => x.type === type));
const TEACHING = ['surgery-booking', 'apologies', 'apology-email', 'symptoms', 'examination', 'doctor-advice', 'medicine-labels', 'leaflet', 'pharmacist', 'service-enquiries', 'formal-enquiry', 'phone-institutions', 'complaints', 'replies', 'purpose', 'forms', 'instructions', 'case-study'];

test('the B1 week lesson covers 21, 22 and 23 December in six 100-minute parts', () => {
  assert.equal(lesson.meta.level, 'B1');
  assert.equal(lesson.meta.day, 'DAY 15');
  assert.deepEqual(lesson.blocks.map(b => b.minutes), [100, 100, 100, 100, 100, 100]);
  assert.deepEqual(lesson.blocks.map(b => b.title.split(' · ')[0]), ['21 Aralık', '21 Aralık', '22 Aralık', '22 Aralık', '23 Aralık', '23 Aralık']);
  for (const block of lesson.blocks) assert.equal(lesson.screens.filter(s => s.block === block.n && !s.extra && s.type !== 'break').reduce((sum, s) => sum + s.min, 0), 100, `block ${block.n}`);
  for (const id of TEACHING) assert.ok(lesson.screens.some(s => s.id === id), id);
  for (const screen of lesson.screens.filter(s => s.block > 0 && !s.extra && s.type !== 'break' && !/^(warm\d?|close(-day\d)?)$/.test(s.id))) assert.ok(screen.sections.some(x => x.type === 'explain' && /^Konu anlatımı/.test(x.title)), `${screen.id}: topic explanation`);
  const text = JSON.stringify(lesson);
  for (const phrase of ['book an appointment', 'Is it urgent', 'a cancellation', 'the waiting list', 'reschedule', 'slipped my mind', 'I got the dates mixed up', 'I should have', 'I am writing to apologise', 'owing to', 'a sore throat', 'It comes and goes', 'It hurts when', 'Breathe in', 'Roll up your sleeve', 'You\'d better', 'advised me not to', 'refer', 'twice daily', 'on an empty stomach', 'Do not exceed', 'EXP', 'Keep out of the sight and reach of children', 'side effects', 'Could you tell me how often', 'over the counter', 'estate agent', 'travel agency', 'dietary requirements', 'I was wondering if', 'Would you mind', 'I am writing to enquire about', 'Yours faithfully', 'fax', 'put you through', 'reference number', 'This is the third time', 'Despite', 'I was promised', 'no choice but to', 'gesture of goodwill', 'As requested, please find attached', 'in order to', 'so as not to', 'so that', 'Reason for application', 'block capitals', 'Delete as applicable', 'N/A', 'For office use only', 'Before you start', 'Once you have', 'will not be processed unless', 'working days']) assert.ok(text.includes(phrase), phrase);
  assert.equal(lesson.teacherNotes.length, 0);
  for (const b of lesson.screens.filter(s => s.type === 'break')) assert.ok(b.next && b.art, `${b.id}: next and art`);
  for (const t of lesson.screens.flatMap(s => (s.sections || []).filter(x => x.type === 'inputTable'))) assert.ok(Array.isArray(t.ph), `${t.title}: ph must be an array`);
  assert.ok(assertPublicLessonHtml(source, 'b1/day-15'));
});

test('every teaching screen has a reading, listening or model text, an activity and enough practice', () => {
  for (const id of TEACHING) {
    const screen = lesson.screens.find(s => s.id === id);
    assert.ok(screen.sections.some(x => ['reading', 'model', 'dialogue'].includes(x.type) || (x.type === 'callout' && /^Dinleme/.test(x.title))), `${id}: text`);
    assert.ok(screen.sections.some(x => ['activity', 'promptCards'].includes(x.type)), `${id}: activity`);
    assert.ok(screen.sections.length >= 14, `${id}: ${screen.sections.length} sections`);
    const explain = screen.sections.find(x => x.type === 'explain');
    assert.ok(explain.paras.length >= 3, `${id}: detailed explanation`);
  }
  assert.ok(sections('reading').length + sections('model').length >= 16);
  assert.ok(sections('dialogue').length >= 8);
  assert.ok(sections('callout').filter(x => /^Dinleme/.test(x.title)).length >= 16);
  assert.ok(sections('writer').length >= 16);
  assert.ok(sections('dictation').length >= 16);
  for (const d of sections('dictation')) for (const it of d.items) assert.equal(parseInt(it.hint, 10), it.w.replace(/[.,!?;:]/g, '').split(/\s+/).filter(Boolean).length, it.w);
  for (const g of sections('gap')) if (g.bank) for (const it of g.items) for (const a of it.a) assert.ok(a.split('|').some(v => g.bank.includes(v)), `${g.title}: ${a}`);
  for (const c of sections('choice')) for (const it of c.items) assert.equal(new Set(it.o).size, it.o.length, it.q);
});

test('the grammar practice keeps purpose, once + present and the formal register right', () => {
  const choiceItems = id => lesson.screens.find(s => s.id === id).sections.filter(x => x.type === 'choice').flatMap(x => x.items);
  for (const it of choiceItems('purpose')) {
    if (/^I'm calling ___ about/.test(it.q)) assert.equal(it.o[it.a], 'to ask', it.q);
    if (/^We left early ___ miss/.test(it.q)) assert.equal(it.o[it.a], 'so as not to', it.q);
    if (/___ my children can/.test(it.q)) assert.equal(it.o[it.a], 'so that', it.q);
  }
  for (const it of choiceItems('instructions')) {
    if (/^Once you ___ the form/.test(it.q)) assert.equal(it.o[it.a], 'have submitted', it.q);
    if (/^After ___ the fee/.test(it.q)) assert.equal(it.o[it.a], 'paying', it.q);
    if (/unless you attach/.test(it.q)) assert.equal(it.o[it.a], 'unless', it.q);
  }
  // trTrap, fix and contrast rows show the wrong form on purpose, and the topic explanation marks it with ✗.
  const modelText = JSON.stringify(lesson.screens.filter(s => s.block > 0).map(s => (s.sections || []).filter(x => !['trTrap', 'contrast', 'fix', 'explain'].includes(x.type))));
  assert.ok(!/Once you will /.test(modelText), 'no will after once');
  assert.ok(!/\bfor to [a-z]+/i.test(modelText), 'no for to + verb');
  const writers = sections('writer');
  for (const w of writers) for (const c of w.checks) new RegExp(c.re, 'i');
  assert.ok(writers.some(w => w.checks.some(c => c.neg)), 'the formal email checks that there are no contractions');
});

test('the labels, leaflets and case dates in the lesson are consistent', () => {
  const label1 = sections('model').find(m => /Etiket 1/.test(m.title)).text;
  assert.match(label1, /every 4–6 hours/);
  assert.match(label1, /Do not take more than 8 tablets in 24 hours/);
  const label2 = sections('model').find(m => /Etiket 2/.test(m.title)).text;
  const course = label2.match(/(\d+) ml three times a day<\/b> for <b>(\d+) days/);
  assert.ok(course, 'dose and course length');
  const bottle = Number(label2.match(/· (\d+) ml/)[1]);
  assert.ok(Number(course[1]) * 3 * Number(course[2]) <= bottle, 'the bottle holds the whole course');
  const leaflet = sections('model').find(m => /Prospektüsten/.test(m.title)).text;
  assert.match(leaflet, /Common<\/b> \(may affect up to 1 in 10 people\)/);
  assert.match(leaflet, /Rare<\/b> \(may affect up to 1 in 1,000 people\)/);
  const text = JSON.stringify(lesson.screens);
  const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  for (const m of text.matchAll(/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?( the)? (\d{1,2})(st|nd|rd|th)?( December)?\b/g)) {
    const d = +m[3];
    if (d >= 1 && d <= 31) assert.equal(weekdays[new Date(2026, 11, d).getDay()], m[1], `${m[0]} December 2026`);
  }
  const close = lesson.screens.find(s => s.id === 'close');
  assert.ok(close.sections.some(x => x.type === 'callout' && /general-exam\.html/.test(x.text) && /28 Aralık/.test(x.text)), 'the close links the exam and names next week');
});

test('the example texts avoid Turkish first names that could belong to students', () => {
  const text = JSON.stringify(lesson.screens.filter(s => s.block > 0));
  for (const name of ['Aylin', 'Sinem', 'Murat', 'Hande', 'Kerem', 'Baran', 'Elif', 'Emre', 'Burak', 'Zeynep', 'Mehmet', 'Ayşe', 'Selin', 'Okan', 'Ali', 'Emir', 'Nilüfer']) assert.ok(!new RegExp(`(^|[^\\p{L}])${name}([^\\p{L}]|$)`, 'u').test(text), name);
});

test('the lesson does not copy sentences from the previous B1 lessons', async () => {
  for (const previous of ['b1/day-13', 'b1/day-14']) {
    const before = sentences(readStudyLesson(await fs.readFile(path.join(ROOT, `lessons/${previous}.html`), 'utf8')).screens.filter(s => s.block > 0));
    assert.deepEqual([...sentences(lesson.screens.filter(s => s.block > 0))].filter(s => before.has(s)), [], previous);
  }
});

test('the lesson keeps working after publication instrumentation', () => {
  const published = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, LESSON).html, LESSON), LESSON);
  for (const [, attrs, code] of published.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/(json|ld\+json)/.test(attrs) && code.trim()) new vm.Script(code);
});
