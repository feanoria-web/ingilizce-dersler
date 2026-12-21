import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';
import {examData,renderExam} from '../scripts/build-b1-exam.mjs';
import {instrumentAssessments} from '../scripts/instrument-assessments.mjs';
import {instrumentBreakReview} from '../scripts/inject-break-review.mjs';
import {instrumentLearning} from '../scripts/instrument-learning.mjs';
import {instrumentHtml} from '../scripts/inject-access.mjs';

const page='lessons/b1/general-exam.html';
const data=await examData();
const html=await renderExam();
const graded=instrumentAssessments(html,page);
const q=s=>s.sections[0].items[0];
const scripts=[...graded.html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);

test('B1 exam prep: 40 balanced questions and 10 true-false items, all 180 choices explained',()=>{
  const questions=data.screens.slice(0,50);
  assert.equal(new Set(questions.map(s=>s.id)).size,50);
  const key=questions.slice(0,40).map(s=>'ABCD'[q(s).a]).join('');
  assert.equal(key,'DAACBDABBCCDBDACABDCCBADABCBDBAADCDACCBD');
  for(const letter of 'ABCD')assert.equal(key.split(letter).length-1,10,letter);
  assert.doesNotMatch(key,/(.)\1\1/);
  assert.equal(questions.slice(40).map(s=>q(s).a).join(''),'1000111001');
  assert.equal(questions.flatMap(s=>q(s).reasons).length,180);
  assert.equal(questions.filter(s=>s.reading).length,9);
  assert.equal(questions.slice(0,40).filter(s=>s.reading).length,7);
  assert.equal(graded.coverage.family,'b1-exam');
});

test('every reading answer is stated in the passage and no student first names appear',()=>{
  const text=data.passage;
  for(const fact of ["because I got a job as an engineer at a car factory","The rent is 18,000 lira a month","two months' rent as a deposit","who lives on the ground floor, is very kind","I take the metro and then a factory bus","I'm slowly getting used to it","since November","I'll write a formal complaint","I used to drive everywhere in Manchester","It was installed two weeks late"])assert.ok(text.includes(fact),fact);
  assert.equal(2*18000,36000);
  const all=JSON.stringify(data);
  for(const name of ['Aylin','Sinem','Murat','Hande','Kerem','Baran','Elif','Emre','Burak','Zeynep','Mehmet','Ayşe','Selin','Okan','Ali','Fatma','Ahmet','Nilüfer','Melisa','Yaman','Emir'])assert.ok(!new RegExp(`\\b${name}\\b`).test(all),name);
});

function setup(kind) {
  const marks=[],helps=[];
  const nodes={};
  const element=id=>nodes[id]??={style:{setProperty(){}},classList:{toggle(){}},querySelectorAll(){return []},
    focus(){},scrollIntoView(){},getBoundingClientRect(){return {bottom:0}},offsetHeight:10,add(){},replaceChildren(){}};
  const window={EnglishAssessment:{choice(...a){marks.push(a)},help(...a){helps.push(a)}},scrollTo(){}};
  const context=vm.createContext({window,document:{body:element('body'),getElementById:element,querySelector:element},innerHeight:800,innerWidth:1280,Option:class{}});
  const runtime=scripts[1].replace('  init();',`
    mode=${JSON.stringify(kind)}; start();
    window.run={st,show,check,score};
  `);
  vm.runInContext(scripts[0]+'\n'+runtime,context);
  return {...window.run,marks,helps,nodes};
}
for(const [kind,total] of [['test',40],['binary',10]]){
  test('first checked choice, all reasons, progress and score: '+kind,()=>{
    const {st,show,check,score,marks,helps,nodes}=setup(kind);
    assert.equal(st.list.length,total);
    for(const [i,screen] of st.list.entries()){
      show(i);
      const item=q(screen);
      assert.ok(!nodes.main.innerHTML.includes(item.reasons[0]));
      if(screen.reading)assert.match(nodes.main.innerHTML,/Letter from a new neighbour/);
      check(screen);
      assert.equal(marks.length,i);
      const selected=i===0?(item.a+1)%item.o.length:item.a;
      st.drafts[screen.id]=selected;
      check(screen);
      for(const text of item.reasons)assert.ok(nodes.main.innerHTML.includes(text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')),screen.id);
      assert.equal(marks[i][0],screen.id);
      assert.equal(marks[i][3],selected);
      assert.equal(marks[i][4],item.a);
      st.drafts[screen.id]=item.a;
      check(screen);
      assert.equal(marks.length,i+1);
      assert.equal(helps.length,i+1);
    }
    assert.equal(score(st).correct,total-1);
    assert.equal(score(st).wrong,1);
    assert.equal(score(st).blank,0);
    show(kind==='binary'?10:41);
    assert.ok(nodes.main.innerHTML.includes(kind==='binary'?'9 / 10':'78 / 80'));
  });
}
test('board mode displays all questions and the writing task without solutions or grading',()=>{
  const {show,st,check,marks,nodes}=setup('board');
  assert.equal(st.list.length,40);
  for(const [i,screen] of st.list.entries()){
    show(i);st.drafts[screen.id]=0;check(screen);
    assert.doesNotMatch(nodes.main.innerHTML,/Kontrol et|feedback|data-choice/);
    assert.equal(marks.length,0);
  }
  show(40);assert.match(nodes.main.innerHTML,/A problem with a service/);
  assert.match(nodes.main.innerHTML,/100–140 kelime/);
  show(41);assert.match(nodes.main.innerHTML,/cevapladın mı/);
});
test('generated exam stays in sync and passes through the student access and learning hooks',async()=>{
  const source=await fs.readFile(new URL('../'+page,import.meta.url),'utf8');
  assert.equal(source.replaceAll('\r\n','\n'),html.replaceAll('\r\n','\n'));
  const published=instrumentHtml(instrumentLearning(instrumentBreakReview(graded.html,page),page),page);
  for(const name of ['access-guard','learning-page-bridge','assessment-bridge','break-review-script'])assert.ok(published.includes('english-'+name));
  assert.match(published,/student-only-v1/);
  assert.match(published,/B1 dersleri/);
  assert.match(published,/index\.html#B1/);
  assert.doesNotMatch(published,/teacherNotes|A1 dersleri|A2 dersleri|film club|All about me/);
});
