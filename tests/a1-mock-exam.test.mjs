import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLessonMetadata } from '../scripts/build-catalog.mjs';
import { assertPublicLessonHtml } from '../scripts/extract-teacher-guides.mjs';
import { instrumentHtml } from '../scripts/inject-access.mjs';
import { instrumentAssessments } from '../scripts/instrument-assessments.mjs';
import { externalizeMedia } from '../scripts/build-mobile.mjs';
import { instrumentBreakReview } from '../scripts/inject-break-review.mjs';
import { instrumentLearning } from '../scripts/instrument-learning.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = 'lessons/a1/mock-exam.html';
const html = await fs.readFile(path.join(ROOT, PAGE), 'utf8');
const downloads = [...html.matchAll(/<a class="btn [a-z]+" href="data:([^;]+);base64,([^"]+)" download="([^"]+)">/g)]
  .map(([, type, data, name]) => ({ type, name, bytes: Buffer.from(data, 'base64') }));
const pages = bytes => (bytes.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length;

test('A1 grammar test is listed in the A1 catalog as a 30-minute test after Ders 13', () => {
  const meta = parseLessonMetadata(html, PAGE);
  assert.equal(meta.title, 'A1 genel gramer testi · 25 soru');
  assert.equal(meta.number, null);
  assert.equal(meta.order, 13.5);
  assert.equal(meta.date, '2026-12-22');
  assert.equal(meta.duration, '30 dk');
  assert.ok(meta.tags.includes('Gramer testi') && meta.tags.includes('Genel tekrar'));
  assert.match(html, /href="\.\.\/\.\.\/index\.html#A1"[^>]*>[\s\S]*?A1 dersleri<\/a>/);
  assert.match(html, /<a href="day-14\.html">A1 Ders 14 · Genel tekrar<\/a>/);
});

test('the page offers the summary, the test (PDF and Word) and the answer key', () => {
  assert.deepEqual(downloads.map(d => [d.name, d.type]), [
    ['A1-Gramer-Ozeti.pdf', 'application/pdf'],
    ['A1-Gramer-Testi.pdf', 'application/pdf'],
    ['A1-Gramer-Testi.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['A1-Gramer-Testi-Cevap-Anahtari.pdf', 'application/pdf'],
  ]);
  const [summary, sheet, word, key] = downloads;
  assert.equal(sheet.bytes.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.equal(key.bytes.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.equal(pages(sheet.bytes), 1);
  assert.equal(pages(summary.bytes), 1);
  assert.equal(pages(key.bytes), 1);
  assert.equal(word.bytes.subarray(0, 4).toString('latin1'), 'PK\u0003\u0004');
  assert.ok(word.bytes.includes(Buffer.from('word/document.xml')));
  for (const d of downloads) assert.ok(d.bytes.length > 20000 && d.bytes.length < 400000, d.name);
  assert.equal((html.match(/<img src="data:image\/jpeg;base64,/g) || []).length, 3, 'summary, test and key are previewed');
});

test('the topic table and the chips describe the 25-question test', () => {
  const body = html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  assert.equal((body.match(/<tr>/g) || []).length, 16);
  assert.match(html, /<span>30 dakika<\/span><span>100 puan<\/span><span>25 soru<\/span><span>A4 · 1 sayfa<\/span>/);
});

test('publish pipeline: public, guarded, and mobile-friendly', async () => {
  assert.doesNotThrow(() => assertPublicLessonHtml(html, 'a1/mock-exam'));
  const assessed = instrumentAssessments(html, PAGE);
  assert.equal(assessed.coverage.family, 'downloads');
  assert.equal(instrumentLearning(instrumentBreakReview(assessed.html, PAGE), PAGE), html, 'a downloads page has no screens to hook');
  const guarded = instrumentHtml(assessed.html, PAGE);
  assert.match(guarded, /id="english-access-guard"/);
  assert.match(guarded, /A1 dersleri/);
  assert.doesNotMatch(guarded, /teacherNotes|A2 dersleri|B1 dersleri/);
  const written = [];
  const mobile = await externalizeMedia(html, PAGE, async name => written.push(name));
  assert.equal(mobile.files, 7, 'four downloads and three previews become separate media files');
  assert.doesNotMatch(mobile.html, /data:application\/pdf|data:application\/vnd/);
  assert.match(mobile.html, /href="\.\.\/\.\.\/assets\/media\/[0-9a-f]{64}\.pdf" download="A1-Gramer-Testi\.pdf"/);
});

test('no real student names appear on the page', () => {
  const text = html.replace(/data:[^"]+/g, '');
  for (const name of ['Ece', 'Ayla', 'Leyla', 'Mert', 'Selma', 'Kaan', 'Emre', 'Elif', 'Burak', 'Zehra', 'Aylin', 'Ayşe', 'Jale', 'Hasan', 'Nilüfer', 'Hakan'])
    assert.doesNotMatch(text, new RegExp(`(^|[^\\p{L}])${name}([^\\p{L}]|$)`, 'u'), name);
});
