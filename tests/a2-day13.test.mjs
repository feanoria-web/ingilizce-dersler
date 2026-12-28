import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { readStudyLesson } from '../scripts/b1-study.mjs';
import { instrumentAssessments } from '../scripts/instrument-assessments.mjs';
import { instrumentBreakReview } from '../scripts/inject-break-review.mjs';
import { instrumentLearning } from '../scripts/instrument-learning.mjs';
import { assertPublicLessonHtml } from '../scripts/extract-teacher-guides.mjs';

const PAGE = 'lessons/a2/day-13.html';
const source = await fs.readFile(new URL('../' + PAGE, import.meta.url), 'utf8');
const lesson = readStudyLesson(source);
const core = lesson.screens.filter(s => s.block > 0 && s.type !== 'break');
const stations = core.filter(s => /İstasyon \d+/.test(s.kicker));

test('the A2 game lesson covers 28 and 29 December in four 100-minute parts', () => {
  assert.equal(lesson.meta.day, 'DAY 13');
  for (const b of lesson.blocks) assert.equal(core.filter(s => s.block === b.n).reduce((n, s) => n + s.min, 0), 100, `block ${b.n}`);
  const text = JSON.stringify(lesson);
  for (const phrase of ['could be', 'Tell me about yourself', 'Please find my CV attached', 'Could you finish this by tomorrow', 'Who\'s calling, please', 'Can I take a message', 'We are pleased to inform you', 'Two truths and a lie']) assert.ok(text.includes(phrase), phrase);
});

test('each of the eleven stations has a topic explanation, a table, practice, a group game and a letter of the final code', () => {
  assert.equal(stations.length, 11);
  let word = '';
  for (const s of stations) {
    const types = s.sections.map(x => x.type);
    assert.equal(types[0], 'explain', s.id);
    assert.match(s.sections[0].title, /^Konu anlatımı: /);
    assert.ok(s.sections[0].paras.length >= 4, s.id);
    assert.ok(types.includes('table') || types.includes('twoCols'), `${s.id}: table`);
    for (const type of ['trTrap', 'activity']) assert.ok(types.includes(type), `${s.id}: ${type}`);
    assert.ok(types.some(t => ['memory', 'speed', 'wheel', 'hangman'].includes(t)) || s.id === 'application-form', `${s.id}: game`);
    word += s.sections.at(-1).text.match(/>([A-Z])<\/b>$/)[1];
  }
  const rooms = core.find(s => s.id === 'escape').sections.find(x => x.type === 'escape').rooms;
  assert.equal(rooms.length, 7);
  assert.ok(rooms.at(-1).code.split('|').includes(word.toLowerCase()), word);
});

test('exercise data is consistent', () => {
  for (const s of core) for (const x of s.sections) {
    if (x.type === 'choice') for (const it of x.items) assert.ok(it.a >= 0 && it.a < it.o.length, it.q);
    if (x.type === 'gap') for (const it of x.items) { assert.equal(it.q.match(/___/g).length, it.a.length, it.q); for (const a of it.a) assert.ok(x.bank.includes(a), a); }
    if (x.type === 'order') for (const it of x.items) assert.deepEqual(it.w.split(' / ').flatMap(w => w.split(' ')).sort(), it.a.split(' ').sort(), it.a);
    if (x.type === 'speed') { assert.ok(x.items.length >= 10); for (const it of x.items) assert.ok(it[1] === 0 || it[1] === 1, it[0]); }
    if (x.type === 'writer') for (const c of x.checks) new RegExp(c.re, 'i');
  }
});

test('publish pipeline: public, tracked and valid scripts', () => {
  assert.doesNotThrow(() => assertPublicLessonHtml(source, 'a2/day-13'));
  const html = instrumentLearning(instrumentBreakReview(instrumentAssessments(source, PAGE).html, PAGE), PAGE);
  for (const [, attrs, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/json/.test(attrs) && code.trim()) new vm.Script(code);
  assert.doesNotMatch(source, /Day 12|DAY 12|day-12-2026/);
});
