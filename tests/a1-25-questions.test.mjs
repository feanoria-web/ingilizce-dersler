import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { readStudyLesson } from '../scripts/b1-study.mjs';
import { parseLessonMetadata } from '../scripts/build-catalog.mjs';
import { instrumentAssessments } from '../scripts/instrument-assessments.mjs';
import { instrumentBreakReview } from '../scripts/inject-break-review.mjs';
import { instrumentLearning } from '../scripts/instrument-learning.mjs';
import { assertPublicLessonHtml } from '../scripts/extract-teacher-guides.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = 'lessons/a1/25-questions.html';
const source = await fs.readFile(path.join(ROOT, PAGE), 'utf8');
const lesson = readStudyLesson(source);
const questions = lesson.screens.filter(s => s.qn);

test('the page has 25 questions in three parts and is listed after Ders 14', () => {
  const meta = parseLessonMetadata(source, PAGE);
  assert.equal(meta.title, '25 soru, 25 konu anlatımı');
  assert.equal(meta.number, null);
  assert.equal(meta.order, 14.5);
  assert.deepEqual(questions.map(s => s.qn), Array.from({ length: 25 }, (_, i) => i + 1));
  assert.deepEqual([1, 2, 3].map(b => questions.filter(s => s.block === b).length), [15, 5, 5]);
  assert.equal(lesson.screens.at(-1).id, 'sonuc');
});

test('every question is followed directly by its own topic explanation and practice', () => {
  for (const s of questions) {
    const types = s.sections.map(x => x.type), at = types.indexOf('choice');
    assert.equal(s.sections[at].items.length, 1, s.id);
    assert.equal(types[at + 1], 'explain', `${s.id}: the explanation comes right after the question`);
    assert.match(s.sections[at + 1].title, /^Konu anlatımı: /);
    assert.ok(s.sections[at + 1].paras.length >= 4, s.id);
    for (const type of ['table', 'examples', 'trTrap', 'order', 'callout']) assert.ok(types.includes(type), `${s.id}: ${type}`);
    assert.equal(s.sections[types.lastIndexOf('choice')].items.length, 4, s.id);
    if (s.block === 3) assert.equal(types[0], 'model', `${s.id}: the reading text comes before the question`);
  }
});

test('answers, word orders and lesson links are consistent', () => {
  for (const s of questions) for (const x of s.sections) {
    if (x.type === 'choice') for (const it of x.items) {
      assert.ok(it.a >= 0 && it.a < it.o.length && new Set(it.o).size === it.o.length, it.q);
      assert.ok(it.why.length > 3, it.q);
    }
    if (x.type === 'order') for (const it of x.items) assert.deepEqual(it.w.split(' / ').flatMap(w => w.split(' ')).sort(), it.a.split(' ').sort(), it.a);
    if (x.type === 'table') for (const row of x.rows) assert.equal(row.length, x.head.length, x.title);
    if (x.type === 'callout') for (const [, n] of x.text.matchAll(/href="day-(\d\d)\.html"/g)) assert.ok(+n >= 1 && +n <= 14);
  }
  const key = questions.map(s => 'abc'[s.sections.find(x => x.type === 'choice').items[0].a]).join('');
  for (const letter of 'abc') assert.ok(key.split(letter).length - 1 >= 7, letter);
  assert.doesNotMatch(key, /(.)\1\1/);
});

test('publish pipeline: public, graded, tracked, and valid scripts', () => {
  assert.doesNotThrow(() => assertPublicLessonHtml(source, 'a1/25-questions'));
  const assessed = instrumentAssessments(source, PAGE);
  assert.equal(assessed.coverage.family, 'component-lessons');
  const html = instrumentLearning(instrumentBreakReview(assessed.html, PAGE), PAGE);
  assert.match(html, /EnglishLearningPageBridge\?\.registerComponent/);
  for (const [, attrs, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) if (!/application\/json/.test(attrs) && code.trim()) new vm.Script(code);
  assert.doesNotMatch(source, /DAY 14|26 Aralık cumartesi/);
});
