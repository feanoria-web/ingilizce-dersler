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
const PAGE = 'lessons/a2/classroom-mock-exam.html';
const html = await fs.readFile(path.join(ROOT, PAGE), 'utf8');
const downloads = [...html.matchAll(/<a class="btn [a-z]+" href="data:([^;]+);base64,([^"]+)" download="([^"]+)">/g)]
  .map(([, type, data, name]) => ({ type, name, bytes: Buffer.from(data, 'base64') }));
const pages = bytes => (bytes.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) || []).length;

test('A2 classroom mock exam is listed in the A2 catalog as a 40-minute mock exam after Ders 12', () => {
  const meta = parseLessonMetadata(html, PAGE);
  assert.equal(meta.title, 'A2 deneme sınavı · Sınıf yönergeleri');
  assert.equal(meta.number, null);
  assert.equal(meta.order, 12.5);
  assert.equal(meta.date, '2026-12-22');
  assert.equal(meta.duration, '40 dk');
  assert.ok(meta.tags.includes('Deneme sınavı') && meta.tags.includes('Emir kipi'));
  assert.match(html, /href="\.\.\/\.\.\/index\.html#A2"[^>]*>[\s\S]*?A2 dersleri<\/a>/);
  assert.match(html, /<a href="day-12\.html">A2 Ders 12<\/a>/);
});

test('the page offers the exam as PDF and Word and the answer key as PDF', () => {
  assert.deepEqual(downloads.map(d => [d.name, d.type]), [
    ['A2-Deneme-Sinavi-Sinif-Yonergeleri.pdf', 'application/pdf'],
    ['A2-Deneme-Sinavi-Sinif-Yonergeleri.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['A2-Deneme-Sinavi-Cevap-Anahtari.pdf', 'application/pdf'],
  ]);
  const [sheet, word, key] = downloads;
  assert.equal(sheet.bytes.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.equal(key.bytes.subarray(0, 5).toString('latin1'), '%PDF-');
  assert.equal(pages(sheet.bytes), 2, 'the exam fits on one sheet, printed on both sides');
  assert.equal(pages(key.bytes), 1);
  assert.equal(word.bytes.subarray(0, 4).toString('latin1'), 'PK\u0003\u0004');
  assert.ok(word.bytes.includes(Buffer.from('word/document.xml')));
  for (const d of downloads) assert.ok(d.bytes.length > 20000 && d.bytes.length < 400000, d.name);
  assert.equal((html.match(/<img src="data:image\/jpeg;base64,/g) || []).length, 3, 'two exam pages and the key are previewed');
});

test('the parts table adds up to 100 points, matching the chips', () => {
  const body = html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  const rows = [...body.matchAll(/<tr><th>([A-H])<\/th>[\s\S]*?<td class="pts">(\d+)<\/td><\/tr>/g)];
  assert.deepEqual(rows.map(r => r[1]).join(''), 'ABCDEFGH');
  assert.equal(rows.reduce((sum, r) => sum + Number(r[2]), 0), 100);
  assert.match(html, /<span>40 dakika<\/span><span>100 puan<\/span><span>8 bölüm<\/span><span>A4 · 2 sayfa<\/span>/);
});

test('publish pipeline: public, guarded, and mobile-friendly', async () => {
  assert.doesNotThrow(() => assertPublicLessonHtml(html, 'a2/classroom-mock-exam'));
  const assessed = instrumentAssessments(html, PAGE);
  assert.equal(assessed.coverage.family, 'downloads');
  assert.equal(instrumentLearning(instrumentBreakReview(assessed.html, PAGE), PAGE), html, 'a downloads page has no screens to hook');
  const guarded = instrumentHtml(assessed.html, PAGE);
  assert.match(guarded, /id="english-access-guard"/);
  assert.match(guarded, /A2 dersleri/);
  assert.doesNotMatch(guarded, /teacherNotes|A1 dersleri|B1 dersleri/);
  const written = [];
  const mobile = await externalizeMedia(html, PAGE, async name => written.push(name));
  assert.equal(mobile.files, 6, 'three downloads and three previews become separate media files');
  assert.doesNotMatch(mobile.html, /data:application\/pdf|data:application\/vnd/);
  assert.match(mobile.html, /href="\.\.\/\.\.\/assets\/media\/[0-9a-f]{64}\.pdf" download="A2-Deneme-Sinavi-Sinif-Yonergeleri\.pdf"/);
});

test('no real student names appear on the page', () => {
  const text = html.replace(/data:[^"]+/g, '');
  for (const name of ['Ece', 'Ayla', 'Leyla', 'Mert', 'Selma', 'Kaan', 'Emre', 'Elif', 'Burak', 'Zehra', 'Aylin', 'Ayşe', 'Jale', 'Hasan', 'Nilüfer', 'Hakan'])
    assert.doesNotMatch(text, new RegExp(`(^|[^\\p{L}])${name}([^\\p{L}]|$)`, 'u'), name);
});
