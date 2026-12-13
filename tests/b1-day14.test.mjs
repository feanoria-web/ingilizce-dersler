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
const LESSON = 'lessons/b1/day-14.html';
const source = await fs.readFile(path.join(ROOT, LESSON), 'utf8');
const lesson = readStudyLesson(source);
const sentences = screens => {
  const out = new Set();
  const walk = v => { if (typeof v === 'string') { for (const s of v.replace(/<[^>]+>/g, '').replace(/\{[a-z]\|([^}]*)\}/g, '$1').split(/(?<=[.?!])\s+/)) if (s.length > 24 && /^[A-Z]/.test(s)) out.add(s.trim()); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(screens);
  return out;
};
const sections = type => lesson.screens.flatMap(s => (s.sections || []).filter(x => x.type === type));
const TEACHING = ['moving-reasons', 'dream-home', 'tenancy', 'negotiating', 'moving-story', 'commute', 'booking-tickets', 'changes-refunds', 'connections', 'safety-instructions', 'signs-notices', 'timetables', 'announcements', 'transport-media', 'lost-property', 'directions', 'appointments', 'appointments-online'];

test('the B1 week lesson covers 15, 16 and 17 December in six 100-minute parts', () => {
  assert.equal(lesson.meta.level, 'B1');
  assert.deepEqual(lesson.blocks.map(b => b.minutes), [100, 100, 100, 100, 100, 100]);
  assert.deepEqual(lesson.blocks.map(b => b.title.split(' · ')[0]), ['15 Aralık', '15 Aralık', '16 Aralık', '16 Aralık', '17 Aralık', '17 Aralık']);
  for (const block of lesson.blocks) assert.equal(lesson.screens.filter(s => s.block === block.n && !s.extra && s.type !== 'break').reduce((sum, s) => sum + s.min, 0), 100, `block ${block.n}`);
  for (const id of TEACHING) assert.ok(lesson.screens.some(s => s.id === id), id);
  for (const screen of lesson.screens.filter(s => s.block > 0 && !s.extra && s.type !== 'break' && !/^(warm\d?|close(-day\d)?)$/.test(s.id))) assert.ok(screen.sections.some(x => x.type === 'explain' && /^Konu anlatımı/.test(x.title)), `${screen.id}: topic explanation`);
  const text = JSON.stringify(lesson);
  for (const phrase of ['What finally made us decide was', 'Admittedly', 'on balance', 'a deal-breaker', 'as long as', 'a ten-minute walk', 'The tenant is responsible for', 'written consent', 'notice', 'Is there any flexibility on', 'meet halfway', 'By the time', 'It turned out that', "I'm used to", 'get used to', "I'd rather", 'Could you tell me what time', 'Does the price include', 'non-refundable', 'unless', 'provided that', 'entitled to', 'Change at', 'miss the connection', 'Mind the gap', 'In the event of', 'Validate your ticket', 'Left luggage', 'calls at', 'has been delayed by', 'will now depart from', 'final call', 'We apologise for any inconvenience', 'is set to', 'are advised to', 'Has anyone handed in', 'turns up', 'Keep going until you reach', 'Take the second turning on the left', "you've gone too far", 'make an appointment', 'bring it forward', 'put it off', 'Something has come up', 'Reply Y to confirm']) assert.ok(text.includes(phrase), phrase);
  assert.equal(lesson.teacherNotes.length, 0);
  for (const b of lesson.screens.filter(s => s.type === 'break')) assert.ok(b.next && b.art, `${b.id}: next and art`);
  for (const t of lesson.screens.flatMap(s => (s.sections || []).filter(x => x.type === 'inputTable'))) assert.ok(Array.isArray(t.ph), `${t.title}: ph must be an array`);
  assert.ok(assertPublicLessonHtml(source, 'b1/day-14'));
});

test('every teaching screen has a reading, listening or model text, an activity or speaking task, and enough practice', () => {
  for (const id of TEACHING) {
    const screen = lesson.screens.find(s => s.id === id);
    assert.ok(screen.sections.some(x => ['reading', 'model', 'dialogue'].includes(x.type) || (x.type === 'callout' && /^Dinleme/.test(x.title))), `${id}: text`);
    assert.ok(screen.sections.some(x => ['activity', 'promptCards'].includes(x.type)), `${id}: activity`);
    assert.ok(screen.sections.length >= 14, `${id}: ${screen.sections.length} sections`);
    const explain = screen.sections.find(x => x.type === 'explain');
    assert.ok(explain.paras.length >= 3, `${id}: detailed explanation`);
  }
  assert.ok(sections('reading').length + sections('model').length >= 24);
  assert.ok(sections('dialogue').length >= 12);
  assert.ok(sections('callout').filter(x => /^Dinleme/.test(x.title)).length >= 20);
  assert.ok(sections('writer').length >= 16);
  assert.ok(sections('dictation').length >= 18);
  for (const d of sections('dictation')) for (const it of d.items) assert.equal(parseInt(it.hint, 10), it.w.replace(/[.,!?;:]/g, '').split(/\s+/).filter(Boolean).length, it.w);
});

test('the grammar practice keeps unless (= if not), the three used to forms and the narrative tenses apart', () => {
  const choiceItems = id => lesson.screens.find(s => s.id === id).sections.filter(x => x.type === 'choice').flatMap(x => x.items);
  for (const it of choiceItems('changes-refunds')) if (/^The ticket is non-refundable ___|^You'll miss the coach ___/.test(it.q)) assert.equal(it.o[it.a], 'unless', it.q);
  for (const it of choiceItems('commute')) {
    if (/^I ___ take the bus, but now/.test(it.q)) assert.equal(it.o[it.a], 'used to', it.q);
    if (/get used to ___/.test(it.q)) assert.match(it.o[it.a], /ing$/, it.q);
  }
  for (const it of choiceItems('moving-story')) if (/found that/.test(it.q)) assert.match(it.o[it.a], /^had /, it.q);
  // trTrap rows show the wrong Turkish-style sentence on purpose, and the contrast box explains the ✗ form.
  const modelText = JSON.stringify(lesson.screens.map(s => (s.sections || []).filter(x => !['trTrap', 'contrast'].includes(x.type))));
  assert.ok(!/Unless [^.]{0,40} (isn't|doesn't|don't|aren't) /i.test(modelText), 'unless is never followed by a second negative');
  for (const w of sections('writer')) for (const c of w.checks) new RegExp(c.re, 'i');
});

test('the fare conditions, bookings and calendar dates in the lesson are consistent', () => {
  const fare = sections('model').find(m => /Bilet koşulları/.test(m.title)).text;
  assert.match(fare, /FLEX<\/b> · Changes: free of charge/);
  assert.match(fare, /SUPER SAVER<\/b> · Non-refundable[^<]*unless the service is cancelled/);
  const booking = sections('model').find(m => /rezervasyon özeti/.test(m.title)).text;
  assert.match(booking, /2 × Business Flex ₺1,180 = ₺2,360/);
  assert.equal(Math.round(2360 / 3 * 100) / 100, 786.67);
  assert.match(booking, /3 instalments<\/b> of ₺786\.67/);
  const text = JSON.stringify(lesson.screens);
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  for (const [, day, date] of text.matchAll(/(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)( the)? (\d{1,2})(st|nd|rd|th)?\b/g).map(m => [m[0], m[1], m[3]])) {
    if (+date >= 14 && +date <= 31) assert.equal(days[new Date(2026, 11, +date).getDay()], day, `${day} ${date} December 2026`);
  }
  const tenancy = sections('model').find(m => /Sözleşmeden maddeler/.test(m.title)).text;
  assert.match(tenancy, /21,000 TL per month/);
  assert.match(tenancy, /two months' rent/);
  assert.equal(lesson.screens.find(s => s.id === 'tenancy').sections.filter(x => x.type === 'choice')[0].items[0].o[1], '42,000 TL');
});

test('the example texts avoid Turkish first names that could belong to students', () => {
  const text = JSON.stringify(lesson.screens.filter(s => s.block > 0));
  // "Kemal" is left out on purpose: Mustafa Kemal Atatürk may be named in the Atatürk section.
  for (const name of ['Aylin', 'Sinem', 'Murat', 'Hande', 'Kerem', 'Baran', 'Elif', 'Emre', 'Burak', 'Zeynep', 'Mehmet', 'Ayşe', 'Selin', 'Okan', 'Ali']) assert.ok(!new RegExp(`\\b${name}\\b`).test(text), name);
});

test('the lesson does not copy sentences from the previous B1 lessons', async () => {
  for (const previous of ['b1/day-12', 'b1/day-13']) {
    const before = sentences(readStudyLesson(await fs.readFile(path.join(ROOT, `lessons/${previous}.html`), 'utf8')).screens.filter(s => s.block > 0));
    assert.deepEqual([...sentences(lesson.screens.filter(s => s.block > 0))].filter(s => before.has(s)), [], previous);
  }
});

test('the lesson keeps working after publication instrumentation', () => {
  const published = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, LESSON).html, LESSON), LESSON);
  for (const [, attrs, code] of published.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/(json|ld\+json)/.test(attrs) && code.trim()) new vm.Script(code);
});
