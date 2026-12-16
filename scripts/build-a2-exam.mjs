import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const dir = new URL('../a2-exam/', import.meta.url);
const read = file => fs.readFile(new URL(file,dir),'utf8');
const json = async file => JSON.parse(await read(file));
export async function examData() {
  const {passage,questions} = await json('questions.json');
  const first = await json('reasons-01-20.json'), last = await json('reasons-21-40.json');
  const binary = await json('true-false.json');
  assert.deepEqual([questions.length,first.length,last.length,binary.length],[43,20,23,10]);
  const explanations = [...first, ...last];
  function screen(id,step,title,q,o,a,reasons,reading) {
    assert.ok(Number.isInteger(a) && a>=0 && a<o.length,id);
    assert.ok(o.length===reasons.length && new Set(o).size===o.length && new Set(reasons).size===o.length,id);
    assert.ok([title,q,...o,...reasons].every(text=>typeof text==='string' && text.trim()),id);
    assert.ok(reasons.every(reason=>reason.length>38),id);
    return {id,step,block:1,title,reading,sections:[{type:'mcq',items:[{q,o,a,reasons}]}]};
  }
  const screens = questions.map(([title,q,...o],i)=>{
    const {answer,reasons}=explanations[i];
    assert.equal(o.length,4);
    return screen('a2-q'+(i+1),i<40?i+1:i-2,title,q,o,answer,reasons,i>=35);
  });
  for(const [i,[title,q,a,yes,no]] of binary.entries())
    screens.push(screen('a2-tf'+(i+1),i+1,title,q,['Doğru','Yanlış'],a,[yes,no],i>=8));
  screens.push({id:'a2-writing',title:'A weekend in Bursa',block:1,step:41,sections:[]});
  return {passage,screens};
}

export async function renderExam() {
  const data=await examData(), runtime=await read('app.js');
  return (await read('template.html'))
    .replace('/* exam-styles */',await read('style.css'))
    .replace('/* exam-data */',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
    .replace('/* exam-runtime */',()=>runtime);
}
export async function buildA2Exam(){
  await fs.writeFile(new URL('../lessons/a2/general-exam.html',import.meta.url),await renderExam());
}
