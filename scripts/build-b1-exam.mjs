import fs from 'node:fs/promises';
import assert from 'node:assert/strict';

const dir = new URL('../b1-exam/', import.meta.url);
const read = file => fs.readFile(new URL(file,dir),'utf8');
const json = async file => JSON.parse(await read(file));
export async function examData() {
  const {title:passageTitle,passage,questions} = await json('questions.json');
  const explanations = await json('reasons.json');
  const binary = await json('true-false.json');
  assert.deepEqual([questions.length,explanations.length,binary.length],[40,40,10]);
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
    return screen('b1-q'+(i+1),i+1,title,q,o,answer,reasons,title==='Okuma');
  });
  for(const [i,[title,q,a,yes,no]] of binary.entries())
    screens.push(screen('b1-tf'+(i+1),i+1,title,q,['Doğru','Yanlış'],a,[yes,no],title==='Okuma'));
  screens.push({id:'b1-writing',title:'A problem with a service',block:1,step:41,sections:[]});
  return {passageTitle,passage,screens};
}

export async function renderExam() {
  const data=await examData(), runtime=await read('app.js');
  return (await read('template.html'))
    .replace('/* exam-styles */',await read('style.css'))
    .replace('/* exam-data */',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
    .replace('/* exam-runtime */',()=>runtime);
}
export async function buildB1Exam(){
  await fs.writeFile(new URL('../lessons/b1/general-exam.html',import.meta.url),await renderExam());
}
