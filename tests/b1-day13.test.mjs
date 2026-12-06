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
const LESSON = 'lessons/b1/day-13.html';
const source = await fs.readFile(path.join(ROOT, LESSON), 'utf8');
const lesson = readStudyLesson(source);
const sentences = screens => {
  const out = new Set();
  const walk = v => { if (typeof v === 'string') { for (const s of v.replace(/<[^>]+>/g, '').replace(/\{[a-z]\|([^}]*)\}/g, '$1').split(/(?<=[.?!])\s+/)) if (s.length > 24 && /^[A-Z]/.test(s)) out.add(s.trim()); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(screens);
  return out;
};
const sections = type => lesson.screens.flatMap(s => (s.sections || []).filter(x => x.type === type));
const TEACHING = ['meeting-notes', 'instructions', 'success-story', 'family-structures', 'friends-neighbours', 'hospitality', 'join-discussion', 'changes', 'problems', 'agree-disagree', 'manners-radio', 'ataturkculuk', 'necessity', 'rules-interview', 'house-ads', 'moving'];

test('the B1 week lesson covers 7, 8 and 9 December in six 100-minute parts', () => {
  assert.equal(lesson.meta.level, 'B1');
  assert.deepEqual(lesson.blocks.map(b => b.minutes), [100, 100, 100, 100, 100, 100]);
  assert.deepEqual(lesson.blocks.map(b => b.title.split(' · ')[0]), ['7 Aralık', '7 Aralık', '8 Aralık', '8 Aralık', '9 Aralık', '9 Aralık']);
  for (const block of lesson.blocks) assert.equal(lesson.screens.filter(s => s.block === block.n && !s.extra && s.type !== 'break').reduce((sum, s) => sum + s.min, 0), 100, `block ${block.n}`);
  for (const id of TEACHING) assert.ok(lesson.screens.some(s => s.id === id), id);
  for (const screen of lesson.screens.filter(s => s.block > 0 && !s.extra && s.type !== 'break' && !/^(warm\d?|close(-day\d)?)$/.test(s.id))) assert.ok(screen.sections.some(x => x.type === 'explain' && /^Konu anlatımı/.test(x.title)), `${screen.id}: topic explanation`);
  const text = JSON.stringify(lesson);
  for (const phrase of ['It was decided that', 'Any other business', 'Make sure you', 'Be careful not to', 'The turning point came when', 'managed to', 'extended family', 'mother-in-law', 'keep in touch', 'Make yourself at home', 'Thanks for having us', 'Can I just come in here', 'used to', 'no longer', 'The problem is that', 'due to', 'I agree up to a point', "I'm afraid I see it differently", 'considered rude', 'unwritten rule', 'Sovereignty belongs unconditionally to the nation', 'Peace at home, peace in the world', 'Secularism', "mustn't", "don't have to", 'Could I ask you a few questions', 'bills included', 'arrange a viewing', 'downsize', 'commute']) assert.ok(text.includes(phrase), phrase);
  assert.equal(lesson.teacherNotes.length, 0);
  assert.ok(assertPublicLessonHtml(source, 'b1/day-13'));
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
  assert.ok(sections('reading').length + sections('model').length >= 20);
  assert.ok(sections('callout').filter(x => /^Dinleme/.test(x.title)).length >= 16);
  assert.ok(sections('writer').length >= 10);
  assert.ok(sections('dictation').length >= 16);
});

test('the necessity practice keeps mustn\'t (forbidden) and don\'t have to (not necessary) apart', () => {
  const screen = lesson.screens.find(s => s.id === 'necessity');
  const items = screen.sections.filter(x => x.type === 'choice').flatMap(x => x.items);
  const forbidden = items.filter(it => /yasak/.test(it.q));
  const optional = items.filter(it => /gerek yok/.test(it.q));
  assert.ok(forbidden.length >= 1 && optional.length >= 1);
  for (const it of forbidden) assert.match(it.o[it.a], /mustn't|not allowed/, it.q);
  for (const it of optional) assert.match(it.o[it.a], /don't have to|needn't/, it.q);
  const gaps = screen.sections.filter(x => x.type === 'gap').flatMap(x => x.items).filter(it => /\(yasak\)/.test(it.q));
  for (const it of gaps) for (const a of it.a) assert.ok(!/don't have to/.test(a), it.q);
  for (const w of sections('writer')) for (const c of w.checks) new RegExp(c.re, 'i');
});

test('the Atatürk section is deep and historically accurate', () => {
  const screen = lesson.screens.find(s => s.id === 'ataturkculuk');
  assert.ok(screen.sections.length >= 16);
  assert.ok(screen.sections.some(x => x.type === 'reading'));
  assert.ok(screen.sections.some(x => x.type === 'callout' && /^Dinleme/.test(x.title)));
  const text = JSON.stringify(screen);
  for (const principle of ['Republicanism', 'Nationalism', 'Populism', 'Statism', 'Secularism', 'Reformism']) assert.ok(text.includes(principle), principle);
  for (const fact of ['1923', '1928', '1934', '1937']) assert.ok(text.includes(fact), fact);
  assert.ok(!/(women|kadın)[^.]{0,60}(vote|seçme)[^.]{0,60}1930[^.]{0,20}(general|genel)/i.test(text));
});

test('the example texts avoid Turkish first names that could belong to students', () => {
  const text = JSON.stringify(lesson.screens.filter(s => s.block > 0));
  // "Kemal" is left out on purpose: Mustafa Kemal Atatürk may be named in the Atatürk section.
  for (const name of ['Aylin', 'Sinem', 'Murat', 'Hande', 'Kerem', 'Baran', 'Elif', 'Emre', 'Burak', 'Zeynep', 'Mehmet', 'Ayşe', 'Selin', 'Okan', 'Ali']) assert.ok(!new RegExp(`\\b${name}\\b`).test(text), name);
});

test('the lesson does not copy sentences from the previous B1 lessons', async () => {
  for (const previous of ['b1/day-11', 'b1/day-12']) {
    const before = sentences(readStudyLesson(await fs.readFile(path.join(ROOT, `lessons/${previous}.html`), 'utf8')).screens.filter(s => s.block > 0));
    assert.deepEqual([...sentences(lesson.screens.filter(s => s.block > 0))].filter(s => before.has(s)), [], previous);
  }
});

test('the lesson keeps working after publication instrumentation', () => {
  const published = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, LESSON).html, LESSON), LESSON);
  for (const [, attrs, code] of published.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/(json|ld\+json)/.test(attrs) && code.trim()) new vm.Script(code);
});
