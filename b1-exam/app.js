(() => {
  'use strict';
  const S = LESSON.screens;
  const $ = id => document.getElementById(id);
  const main = $('main'), jump = $('screen-select');
  const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
  const key = screen => screen.id;
  const timer = { end:0, left:0 };
  const modes = {
    test:['Sınav','Her soruda bir şık seç ve cevabını kontrol et. İlk kontrolün puana yansır. Her şıkkın neden doğru ya da yanlış olduğunu Türkçe okuyabilirsin. Yazma bölümünü öğretmenin değerlendirir.','Hazırlığa başla'],
    binary:['Doğru / Yanlış','10 ifadeyi değerlendir. Her cevabın açıklamasını oku. Bu alıştırma sınav puanını etkilemez.','Tekrara başla'],
    board:['Tahta','Cevaplarını kâğıda yaz. Tahtada çözümler gizli kalır. Öğretmen ok tuşlarıyla ilerler, P ile perdeyi açar veya kapatır.','Tahtada başlat']
  };
  const sessions = new Map();
  let mode='test', st={idx:-1}, minutes=75;
  const isBoard=()=>mode==='board';
  const isTF=()=>mode==='binary';
  function sequence(kind){
    return kind==='binary' ? S.slice(40,50) : S.slice(0,40);
  }
  function sessionKey(){return mode}
  function create(){
    return {idx:-1,pos:0,list:sequence(mode),answers:{},drafts:{},explained:new Set(),writing:'',
      attempt:'b1-'+Date.now(),left:minutes*60};
  }
  const validChoice = value => Number.isInteger(value);
  function itemFor(screen){return screen.sections[0].items[0]}
  function score(state){
    const answered=state.list.filter(s=>validChoice(state.answers[s.id]));
    const correct=answered.filter(s=>state.answers[s.id]===itemFor(s).a).length;
    return {correct,wrong:answered.length-correct,blank:state.list.length-answered.length};
  }
  function chrome(home){
    document.body.classList.toggle('home',home);
    document.body.classList.toggle('active',!home);
    document.body.classList.toggle('board',!home&&isBoard());
    $('clock').hidden=home||!isBoard();
    $('menu').hidden=home;
    $('controls').hidden=home;
    main.style.setProperty('--fit',1);
    main.classList.toggle('split',false);
  }
  function home(){
    if(timer.end)pauseBoard();
    if(isBoard() && st.list)st.left=timer.left;
    st={idx:-1};
    chrome(true);
    jump.replaceChildren();
    const saved=sessions.get(sessionKey());
    main.innerHTML=`
      <div class="emblem" aria-hidden="true">B1</div>
      <h1 aria-label="B1 sınav hazırlığı">Sınav hazırlığı</h1>
      <p class="lede">1–14. dersler · 40 soru · 80 puan　/　Yazma · 20 puan</p>
      <div role="group" class="modes" aria-label="Çalışma biçimi">${Object.keys(modes).map(m=>`<button data-mode="${m}" aria-pressed="${m===mode}">${modes[m][0]}</button>`).join('')}</div>
      <p class="copy">${modes[mode][1]}</p>
      <div class="inline">
        ${isBoard()?`<label>Süre <select id="duration" ${saved?'disabled':''}>${[45,60,75,90].map(x=>`<option value="${x}" ${x===(saved?.minutes||minutes)?'selected':''}>${x} dk</option>`).join('')}</select></label>`:''}
      </div>
      <button id="begin" class="primary">${saved?'Devam et':modes[mode][2]} ${arrow}</button>
      ${saved?'<div><button class="link" id="fresh">Baştan başla</button></div>':''}`;
    main.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;home();main.querySelector('[aria-pressed=true]').focus({preventScroll:true})});
    if($('duration'))$('duration').onchange=e=>{minutes=+e.target.value};
    $('begin').onclick=start;
    if(saved)$('fresh').onclick=resetPrompt;
    window.scrollTo(0,0);
  }
  function start(){
    const saved=sessions.get(sessionKey());
    st=saved||create();
    if(!saved)st.minutes=minutes;
    sessions.set(sessionKey(),st);
    chrome(false);
    jump.replaceChildren();
    for(const [pos,s] of st.list.entries())jump.add(new Option((isTF()?'İfade ':'Soru ')+(pos+1),S.indexOf(s)));
    if(!isTF())jump.add(new Option('Yazma',50));
    jump.add(new Option(isBoard()?'Son kontrol':'Sonuçlar',51));
    if(isBoard()){
      timer.left=st.left;
      timer.end=timer.left ? Date.now()+timer.left*1000 : 0;
      tick();
    }
    show(st.pos);
  }
  function resetPrompt(){
    $('restart').returnValue='cancel';
    $('restart').showModal();
  }
  function show(pos){
    const count=st.list.length, end=count+(isTF()?0:1);
    if(pos<0||pos>end)return;
    st.pos=pos;
    const screen=st.list[pos];
    st.idx=screen?S.indexOf(screen):pos===end?51:50;
    jump.selectedIndex=pos;
    $('prev').disabled=pos===0;
    $('next').disabled=pos===end;
    $('next').textContent=pos===end?'Son':pos===end-1?(isBoard()?'Kontrol':'Sonuçlar'):pos===count-1?'Yazma':'İleri';
    main.classList.toggle('split',false);
    if(screen)question(screen);
    else if(pos===end)results();
    else writing();
    fit();
    window.scrollTo(0,0);
  }
  const B = {
    mcq(el,section,screen){
      if(isBoard())return;
      el.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{
        if(validChoice(st.answers[screen.id]))return;
        st.drafts[screen.id]=Number(b.dataset.choice);
        el.querySelectorAll('[data-choice]').forEach(btn=>{
          btn.classList.toggle('pick',btn===b);
          btn.setAttribute('aria-pressed',String(btn===b));
        });
        $('check').disabled=false;
      });
      if($('check'))$('check').onclick=()=>check(screen);
    }
  };
  function check(screen){
    if(isBoard()||screen!==st.list[st.pos])return;
    const id=key(screen),item=itemFor(screen),selected=st.drafts[id];
    if(validChoice(st.answers[id])||!validChoice(selected)||!item.o[selected])return;
    st.answers[id] = selected;
    question(screen);
    if(!st.explained.has(id)){
      st.explained.add(id);
    }
    const feedback=$('feedback');
    if(feedback.getBoundingClientRect().bottom>innerHeight-$('controls').offsetHeight)
      feedback.scrollIntoView({block:'start'});
    feedback.focus({preventScroll:true});
  }
  function explanation(item,selected){
    const right=item.a===selected;
    const label=i=>isTF()?item.o[i]:'ABCD'[i]+' · '+item.o[i];
    const reason=i=>`<div class="reason"><strong><b class="${i===item.a?'good':'bad'}">${i===item.a?'Doğru':'Yanlış'}</b>${escape(label(i))}${i===selected?' · Seçimin':''}</strong>${escape(item.reasons[i])}</div>`;
    const other=item.o.map((_,i)=>i).filter(i=>i!==selected&&i!==item.a);
    return `<section id="feedback" role="status" tabindex="-1" class="feedback paper">
      <h2 class="${right?'ok':'no'}">${right?'Doğru cevap!':isTF()?'Yanlış cevap. Bu ifade '+(item.a?'yanlış.':'doğru.'):'Yanlış cevap. Doğrusu '+'ABCD'[item.a]+'.'}</h2>
      <div style="margin-top:18px">${reason(selected)}${right?'':reason(item.a)}</div>
      ${other.length?(isTF()?reason(other[0]):`<details><summary>Diğer şıklar neden yanlış?</summary>${other.map(reason).join('')}</details>`):''}
    </section>`;
  }
  function question(screen){
    const item=itemFor(screen),count=st.list.length,id=key(screen);
    const answer=st.answers[id],graded=validChoice(answer),choice=graded?answer:st.drafts[id];
    const total=score(st), number=st.pos+1;
    main.innerHTML=`<div class="row">
      <div class="kicker">${isTF()?'İfade':'Soru'} ${number} / ${count} · ${escape(screen.title)}</div>
      ${isBoard()?'':`<span class="sub">${total.correct} doğru · ${total.wrong} yanlış · ${total.blank} kalan</span>`}</div>
      <div class="progress"><i style="width:${100*number/count}%"></i></div>
      ${screen.reading?`<article class="reading-text" lang="en"><strong>${escape(LESSON.passageTitle)}</strong>${escape(LESSON.passage)}</article>`:''}
      <section class="question q-item" data-i="0">
      ${isTF()?'<p class="instruction">'+(screen.reading?'Metne göre bu ifade doğru mu, yanlış mı?':'İfade doğru mu, yanlış mı?')+'</p>':''}
      <h1 lang="en">${escape(item.q).replace('   B:', '\nB:')}</h1>
      <div class="answers" role="group" aria-label="Seçenekler">
      ${item.o.map((option,i)=>{
        const chosen=choice===i;
        const state=graded?i===item.a?'right':chosen?'wrong':'':chosen?'pick':'';
        const tagName=isBoard()?'div':'button';
        const status=graded?(i===item.a?(chosen?'✓ Seçimin':'✓ Doğru'):chosen?'✕ Seçimin':''):'';
        return `<${tagName} class="option ${state}" ${isBoard()?'':`data-choice="${i}" aria-pressed="${chosen}" aria-disabled="${graded}"`}>
          ${isTF()?'':`<span class="badge">${'ABCD'[i]}</span>`}<span class="answer-label" lang="${isTF()?'tr':'en'}">${escape(option)}</span>
          ${status?`<span class="tag">${status}</span>`:''}</${tagName}>`;
      }).join('')}</div></section>
      ${isBoard()?'':graded?explanation(item,answer):`<div class="actions"><button class="primary" id="check" ${validChoice(choice)?'':'disabled'}>Kontrol et</button></div>`}`;
    main.classList.toggle('split',!!screen.reading&&isBoard());
    if(!isBoard()) B.mcq(main,screen.sections[0],screen,0);
  }
  function writing(){
    main.innerHTML=`<section class="write"><div class="row"><div class="kicker">Yazma · 20 puan · 100–140 kelime</div></div>
      <h1 lang="en">A problem with a service</h1>
      <p>Bir hizmetle (internet, kargo, kurs, tamir, kiralık ev …) ilgili bir sorun yaşadın. Şirkete ya da kuruma İngilizce resmî bir e-posta yaz. Resmî bir hitap (Dear Sir or Madam, / Dear Mr …,) ve kapanış (Yours faithfully, / Yours sincerely,) kullan; kısaltma (I'm, don't) kullanma.</p>
      <ol class="paper" style="padding-left:2.7em">
        <li>Kim olduğunu ve neden yazdığını belirt (I am writing to complain about … / to enquire about …).</li>
        <li>Ne olduğunu anlat: ne zaman, nerede, ne oldu (geçmiş zamanlar: past simple, past continuous, past perfect).</li>
        <li>Şimdiye kadar ne yaptığını yaz (I have called you twice … / Despite …, the problem has still not been solved).</li>
        <li>Ne istediğini ve ne zamana kadar istediğini yaz (I would be grateful if … / If …, I will … / I look forward to hearing from you.).</li>
      </ol>
      ${isBoard()?'':`<textarea id="email" maxlength="3000" lang="en" placeholder="Dear Sir or Madam, …" aria-label="İngilizce e-posta taslağı"></textarea>
      <div class="row"><strong id="words"></strong><span class="sub">Taslak bu sayfada kalır. Yenilemeden önce kopyala veya kâğıda yaz.</span></div>`}</section>`;
    if(!isBoard()){
      const input=$('email');
      input.value=st.writing;
      input.oninput=()=>{
        st.writing=input.value;
        const n=(input.value.match(/\S+/g)||[]).length;
        $('words').textContent=n+' kelime'+(n>=100&&n<=140?' ✓':'');
      };
      input.oninput();
    }
  }
  function results(){
    if(isBoard()){
      main.innerHTML='<section class="write"><h1>Cevaplarını kontrol et.</h1><p>Adını ve soyadını yazdın mı? 40 sorunun hepsini cevapladın mı?</p><p>E-postanda dört maddeye de değindin mi? Resmî bir hitap ve kapanış kullandın mı?</p></section>';
      return;
    }
    const {correct,wrong,blank}=score(st);
    const firstBlank=st.list.findIndex(s=>!validChoice(st.answers[s.id]));
    const firstWrong=st.list.findIndex(s=>validChoice(st.answers[s.id])&&st.answers[s.id]!==itemFor(s).a);
    main.innerHTML=`<section class="result"><h1>${isTF()?'Doğru / Yanlış':'Test'} · ${blank?'Ara sonuç':'Sonuçlar'}</h1>
      <div class="score">${isTF()?correct+' / 10':correct*2+' / 80'}</div>
      <p>${correct} doğru · ${wrong} yanlış · ${blank} kontrol edilmemiş soru</p>
      <div class="numbers">${st.list.map((s,i)=>{
        const a=st.answers[s.id],grade=!validChoice(a)?'':a===itemFor(s).a?'good':'bad';
        const status=grade==='good'?'doğru':grade==='bad'?'yanlış':'kontrol edilmedi';
        return `<button data-pos="${i}" aria-label="Soru ${i+1}, ${status}" class="${grade}">${i+1}${grade==='good'?' ✓':grade?' ×':''}</button>`;
      }).join('')}</div>
      <p>${isTF()?'Tekrar puanı sınav hazırlığından ayrıdır.':'Yazma bölümü 20 puan. Öğretmenin ayrıca değerlendirecek.'}<br>Soru numarasına dokunarak çözümüne dönebilirsin.</p>
      <div class="inline">
        ${blank?`<button class="primary" data-pos="${firstBlank}">Eksikleri tamamla</button>`:''}
        ${wrong?`<button data-pos="${firstWrong}">İlk yanlışa git</button>`:''}
        ${isTF()?'':'<button data-pos="40">Yazma</button>'}
        <button id="switch">${isTF()?'40 soruya geç':'Doğru / Yanlış çalış'}</button>
        <button id="fresh">Baştan başla</button>
      </div></section>`;
    main.querySelectorAll('[data-pos]').forEach(b=>b.onclick=()=>show(+b.dataset.pos));
    $('switch').onclick=()=>{mode=isTF()?'test':'binary';home()};
    $('fresh').onclick=resetPrompt;
  }
  function fit(){
    main.style.setProperty('--fit',1);
    if(!isBoard()||innerWidth<=800||!st.list)return;
    const available=innerHeight-document.querySelector('.mast').offsetHeight-$('controls').offsetHeight-6;
    if(main.offsetHeight>available)main.style.setProperty('--fit',Math.max(.74,available/main.offsetHeight));
  }
  function veil(){
    $('shade').querySelector('h2').textContent=timer.left?'Perde kapalı':'Süre doldu';
    $('shade-info').textContent=!timer.left?'Kâğıdını teslim et.':timer.end?'Süre devam ediyor.':'Süre duraklatıldı.';
    if(!$('shade').open)$('shade').showModal();
  }
  function tick(){
    if(!isBoard()||!st.list)return;
    if(timer.end){
      timer.left=Math.max(0,Math.ceil((timer.end-Date.now())/1000));
      if(!timer.left){timer.end=0;veil()}
    }
    $('time').textContent=[Math.floor(timer.left/60),timer.left%60].map(x=>String(x).padStart(2,'0')).join(':');
    $('time').style.color=timer.left<=300?'#b21839':'';
    $('pause').disabled=!timer.left;
    $('pause').textContent=timer.end?'Duraklat':timer.left?'Sürdür':'Bitti';
  }
  function pauseBoard(){
    tick();
    timer.end=0;
    tick();
  }
  async function full(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{
      $('full').title='Tarayıcının tam ekran özelliğini kullan';
      $('full').textContent='F11';
    }
  }
  function init(){
    $('menu').onclick=home;
    $('prev').onclick=()=>show(st.pos-1);
    $('next').onclick=()=>show(st.pos+1);
    jump.onchange=()=>{show(jump.selectedIndex);jump.blur()};
    $('restart').onclose=()=>{
      if($('restart').returnValue==='reset'){
        sessions.delete(sessionKey());
        home();
      }
    };
    $('full').onclick=full;
    document.addEventListener('fullscreenchange',()=>{
      const label=document.fullscreenElement?'Tam ekrandan çık':'Tam ekran';
      $('full').title=label+' (F)';
      $('full').setAttribute('aria-label',label);
    });
    $('pause').onclick=()=>{
      if(timer.end)pauseBoard();
      else if(timer.left){timer.end=Date.now()+timer.left*1000;tick()}
    };
    $('curtain').onclick=veil;
    $('uncover').onclick=()=>$('shade').close();
    document.addEventListener('keydown',e=>{
      if(e.altKey||e.metaKey||e.ctrlKey||e.repeat||['TEXTAREA','INPUT','SELECT'].includes(e.target.tagName)||$('restart').open)return;
      const k=e.key.toLowerCase();
      if(k==='f'){full();return}
      if(!st.list)return;
      if(k==='p'&&isBoard()){$('shade').open?$('shade').close():veil();return}
      if($('shade').open)return;
      if(k==='arrowleft')show(st.pos-1);
      if(k==='arrowright')show(st.pos+1);
    });
    window.addEventListener('resize',fit);
    setInterval(tick,400);
    home();
  }
  init();
})();
