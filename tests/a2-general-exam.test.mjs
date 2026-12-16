import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';
import {examData,renderExam} from '../scripts/build-a2-exam.mjs';
import {instrumentAssessments} from '../scripts/instrument-assessments.mjs';
import {instrumentBreakReview} from '../scripts/inject-break-review.mjs';
import {instrumentLearning} from '../scripts/instrument-learning.mjs';
import {instrumentHtml} from '../scripts/inject-access.mjs';

const page='lessons/a2/general-exam.html';
const data=await examData();
const html=await renderExam();
const graded=instrumentAssessments(html,page);
const q=s=>s.sections[0].items[0];
const scripts=[...graded.html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);

test('A2 main and alternative keys agree with board key, all 192 choices are explained',()=>{
  const questions=data.screens.slice(0,53);
  assert.equal(new Set(questions.map(s=>s.id)).size,53);
  assert.equal(questions.slice(0,43).map(s=>'ABCD'[q(s).a]).join(''),'BDACCADBACBDCADBCADBCABDADBCBADCABDCDBACBAC');
  assert.equal(questions.slice(43).map(s=>q(s).a).join(''),'0110100110');
  assert.equal(questions.flatMap(s=>q(s).reasons).length,192);
  assert.equal(questions.filter(s=>s.reading).length,10);
});

function setup(kind,include=true) {
  const marks=[],helps=[];
  const nodes={};
  const element=id=>nodes[id]??={style:{setProperty(){}},classList:{toggle(){}},querySelectorAll(){return []},
    focus(){},scrollIntoView(){},getBoundingClientRect(){return {bottom:0}},offsetHeight:10,add(){},replaceChildren(){}};
  const window={EnglishAssessment:{choice(...a){marks.push(a)},help(...a){helps.push(a)}},scrollTo(){}};
  const context=vm.createContext({window,document:{body:element('body'),getElementById:element,querySelector:element},innerHeight:800,innerWidth:1280,Option:class{}});
  const runtime=scripts[1].replace('  init();',`
    mode=${JSON.stringify(kind)};extra=${include}; start();
    window.run={st,show,check,score};
  `);
  vm.runInContext(scripts[0]+'\n'+runtime,context);
  return {...window.run,marks,helps,nodes};
}
for(const [kind,include,total] of [['test',true,40],['test',false,40],['binary',true,10]]){
  test('first checked choice, all reasons, progress and score: '+kind+' '+include,()=>{
    const {st,show,check,score,marks,helps,nodes}=setup(kind,include);
    assert.equal(st.list.length,total);
    if(kind==='test') assert.equal(st.list[37].id,include?'a2-q38':'a2-q41');
    for(const [i,screen] of st.list.entries()){
      show(i);
      const item=q(screen);
      assert.ok(!nodes.main.innerHTML.includes(item.reasons[0]));
      check(screen);
      assert.equal(marks.length,i);
      const selected=i===0?(item.a+1)%item.o.length:item.a;
      st.drafts[screen.id]=selected;
      check(screen);
      for(const text of item.reasons)assert.ok(nodes.main.innerHTML.includes(text));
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
  for(const [i,screen] of st.list.entries()){
    show(i);st.drafts[screen.id]=0;check(screen);
    assert.doesNotMatch(nodes.main.innerHTML,/Kontrol et|feedback|data-choice/);
    assert.equal(marks.length,0);
  }
  show(40);assert.match(nodes.main.innerHTML,/A weekend in Bursa/);
  show(41);assert.match(nodes.main.innerHTML,/kontrol et/);
});
test('generated exam stays in sync and passes through the student access and learning hooks',async()=>{
  const source=await fs.readFile(new URL('../'+page,import.meta.url),'utf8');
  assert.equal(source.replaceAll('\r\n','\n'),html.replaceAll('\r\n','\n'));
  const published=instrumentHtml(instrumentLearning(instrumentBreakReview(graded.html,page),page),page);
  for(const name of ['access-guard','learning-page-bridge','assessment-bridge','break-review-script'])assert.ok(published.includes('english-'+name));
  assert.match(published,/student-only-v1/);
  assert.doesNotMatch(published,/teacherNotes|A2-Ogretmen/);
});
