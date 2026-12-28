'use strict';
const $ = id => document.getElementById(id);
let bank = {'Project interview':[$('question').textContent],'HR interview':['Tell me about yourself and why you want this internship.'],'Python':['When would you use a tuple instead of a list in Python?'],'Data structures':['How does a stack differ from a queue?']};
let qIndex = 0;
fetch('/api/questions').then(r=>r.json()).then(d=>{ if(d.questions) bank=d.questions; }).catch(()=>{});
function topicQs(){ return bank[$('topic').value] || Object.values(bank)[0]; }
let demo=true, busy=false, rec, stream, context, frame, deadline, clip, previous, count=1, player;
let serverMock=true, languages={'te-IN':'Telugu','hi-IN':'Hindi','ta-IN':'Tamil','kn-IN':'Kannada','ml-IN':'Malayalam','bn-IN':'Bengali','mr-IN':'Marathi','gu-IN':'Gujarati','pa-IN':'Punjabi','od-IN':'Odia','en-IN':'English (Indian)'};
function byokKey(){ return $('byokKey').value.trim(); }
function langCode(){ return $('language').value || 'te-IN'; }
function langName(){ return languages[langCode()] || 'Telugu'; }
function fillLanguages(selected){
  $('language').replaceChildren(...Object.entries(languages).map(([code,name])=>{
    const o=document.createElement('option'); o.value=code; o.textContent='My language: '+name; return o;
  }));
  $('language').value=languages[selected]?selected:'te-IN';
  updateHint();
}
function updateHint(){
  $('speakHint').textContent=langCode()==='en-IN'
    ? 'Answer in English. You have 30 seconds.'
    : 'Answer in '+langName()+', English, or a mix of both. You have 30 seconds.';
}
const cache = new Map();
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function art() {
  const g=$('art').getContext('2d');
  for(let i=0;i<62;i++){
    g.beginPath();
    g.strokeStyle='hsla('+(259+i*0.78)+',95%,79%,.45)';
    for(let x=0;x<=800;x+=3){
      const y=260+(i-31)*1.5+Math.sin(x/84+i*.043)*Math.exp(-(((x-410)/242)**2))*(180+32*Math.cos(i/9));
      g.lineTo(x,y);
    }
    g.stroke();
  }
}
art();
function bars(data){
  const g=$('wave').getContext('2d');
  g.clearRect(0,0,1600,125);
  for(let i=0;i<160;i++){
    const h=data?Math.max(5,Math.abs(data[i]-128)*1.25):5+Math.abs(Math.sin(i*.43)*Math.cos(i*.12))*18;
    g.fillStyle=data?'#baf399':'#626874';
    g.fillRect(i*10,62-h/2,4,h);
  }
}
bars();
function notice(msg,error=false){
  $('info').textContent=msg;
  $('info').style.color=error?'#ffadad':'';
}
function hint(){
  notice(demo?'Demo mode · Recordings stay on this device. The example uses a fixed answer.':
    'Review your recording first. Get feedback sends it to Sarvam AI.');
}
function lock(value){
  busy=value;
  document.querySelectorAll('button,select,input').forEach(el=>el.disabled=value);
}
async function request(path,body){
  const headers=typeof body==='string'?{'Content-Type':'application/json'}:{};
  if(byokKey())headers['X-Sarvam-Api-Key']=byokKey();
  const r=await fetch('/api/'+path,{method:body?'POST':'GET',body,headers,signal:AbortSignal.timeout(110000)});
  const result=await r.json();
  if(!r.ok)throw Error(typeof result.detail==='string'?result.detail:'Request failed. Please retry.');
  return result;
}
function stopAudio(){
  $('review').pause();
  if(player)player.pause();
  window.speechSynthesis?.cancel();
  $('play').textContent='▶　Play question';
  $('listen').textContent='▶　Listen to answer';
  $('listenTranslated').textContent='▶　Listen in your language';
}
async function say(id,text,lang='en-IN'){
  const playing=$(id).textContent.includes('Stop');
  stopAudio();
  if(playing)return;
  lock(true);
  try{
    $(id).textContent='Loading…';
    if(demo){
      if(!window.speechSynthesis)throw Error('Browser voice unavailable.');
      const utter=new SpeechSynthesisUtterance(text);
      utter.lang=lang;
      utter.onend=stopAudio;
      utter.onerror=()=>{stopAudio();notice('Browser voice unavailable. Read the text instead.',true)};
      speechSynthesis.speak(utter);
      notice('Demo mode · Playing with browser voice.');
    }else{
      const cacheKey=lang+'|'+text;
      if(!cache.has(cacheKey)){
        const result=await request('question',JSON.stringify({text,language_code:lang}));
        if(!result.audio)throw Error(result.note||'Voice unavailable.');
        if(cache.size>=6)cache.delete(cache.keys().next().value);
        cache.set(cacheKey,result.audio);
      }
      player=new Audio('data:audio/wav;base64,'+cache.get(cacheKey));
      player.onended=stopAudio;
      await player.play();
    }
    $(id).textContent='■　Stop playback';
  }catch(e){stopAudio();notice((e&&e.message?e.message+' ':'')+'You can still practice from the text.',true)}
  finally{lock(false)}
}
$('play').onclick=()=>say('play',$('question').textContent,'en-IN');
$('listen').onclick=()=>say('listen',$('improved').textContent,'en-IN');
$('listenTranslated').onclick=()=>say('listenTranslated',$('translated').textContent,langCode());
$('language').onchange=()=>{updateHint();previous=null};
$('byokKey').oninput=()=>{
  demo=serverMock&&!byokKey();
  $('mode').textContent=byokKey()?'Sarvam live · your key':(serverMock?'Demo / mock mode':'Sarvam live');
  $('sample').hidden=!demo||$('topic').selectedIndex!==0;
  hint();
};
$('review').onplay=()=>{player?.pause();window.speechSynthesis?.cancel()};
function clearClip(){
  stopAudio();
  if(clip)URL.revokeObjectURL($('review').src);
  clip=null;
  $('review').removeAttribute('src');
  $('review').hidden=$('submit').hidden=true;
  $('recordLabel').textContent='Start recording';
  $('timer').textContent='00:30';
  $('timer').style.color='';
  bars();
}
// Convert browser codecs to a single bounded PCM format before upload.
async function prepare(blob,recorded=false){
  lock(true);
  try{
    if(blob.size>12*1024*1024)throw Error('Choose a file under 12 MB.');
    const offline=new OfflineAudioContext(1,1,16000);
    const decoded=await offline.decodeAudioData(await blob.arrayBuffer());
    if(!recorded && decoded.duration>30)throw Error('Choose a clip of 30 seconds or less.');
    const n=Math.min(decoded.length,480000);
    if(n<4000)throw Error('That recording was too short. Try again.');
    const bytes=new ArrayBuffer(44+n*2),v=new DataView(bytes);
    function tag(pos,str){[...str].forEach((ch,i)=>v.setUint8(pos+i,ch.charCodeAt(0)))}
    tag(0,'RIFF');tag(8,'WAVEfmt ');tag(36,'data');
    for(const [k,val] of [[4,36+n*2],[16,16],[24,16000],[28,32000],[40,n*2]])v.setUint32(k,val,true);
    for(const [k,val] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(k,val,true);
    const channels=Array.from({length:decoded.numberOfChannels},(_,i)=>decoded.getChannelData(i));
    let peak=0;
    for(let i=0;i<n;i++){
      let x=0;
      for(const c of channels)x+=c[i]/channels.length;
      peak=Math.max(peak,Math.abs(x));
      v.setInt16(44+2*i,Math.max(-1,Math.min(1,x))*32767,true);
    }
    if(peak<.001)throw Error('No sound detected. Check your input and try again.');
    clearClip();
    clip=new Blob([bytes],{type:'audio/wav'});
    $('review').src=URL.createObjectURL(clip);
    $('review').hidden=false;
    $('submit').hidden=false;
    $('recordLabel').textContent='Record again';
    $('timer').textContent=(n/16000).toFixed(1)+'s';
    hint();
  }catch(e){notice(e instanceof DOMException?'Cannot decode audio. Try a WAV file.':e.message,true)}
  finally{lock(false)}
}
function release(){
  clearTimeout(deadline);cancelAnimationFrame(frame);
  stream?.getTracks().forEach(t=>t.stop());
  context?.close().catch(()=>{});
  context=stream=rec=null;
  bars();
}
function finish(){
  if(rec?.state==='recording'){ $('record').disabled=true;rec.stop() }
}
$('record').onclick=async()=>{
  if(rec)return finish();
  if(busy)return;
  stopAudio();lock(true);
  try{
    const chunks=[];
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
    context=new AudioContext();
    const analyser=context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const mimeType=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(m=>MediaRecorder.isTypeSupported(m));
    rec=new MediaRecorder(stream,mimeType?{mimeType}:{});
    rec.ondataavailable=e=>chunks.push(e.data);
    rec.onstop=()=>{
      const blob=new Blob(chunks,{type:rec.mimeType});
      release();clearClip();prepare(blob,true);
    };
    rec.onerror=()=>{rec.onstop=null;release();lock(false);clearClip();notice('Recording failed. Try an upload.',true)};
    rec.start();clearClip();setStep(2);
    $('record').disabled=false;
    $('recordLabel').textContent='Stop recording';
    notice('Recording… Stop whenever you finish.');
    const start=performance.now(),data=new Uint8Array(256);
    deadline=setTimeout(finish,30000);
    function tick(){
      const left=Math.max(0,Math.ceil(30-(performance.now()-start)/1000));
      $('timer').textContent='00:'+String(left).padStart(2,'0');
      $('timer').style.color=left<=5?'#ff9393':'';
      analyser.getByteTimeDomainData(data);bars(data);
      frame=requestAnimationFrame(tick);
    }
    tick();
  }catch{
    release();lock(false);
    notice('Microphone unavailable. Allow mic access on HTTPS or localhost, or upload audio.',true);
  }
};
$('upload').onclick=()=>$('file').click();
$('file').onchange=e=>{
  const file=e.target.files[0];
  if(file){stopAudio();prepare(file)}
  e.target.value='';
};
function reveal(id){
  const el=$(id);
  el.hidden=false;
  if(!reduced){
    if(window.gsap)gsap.from(el,{opacity:0,y:12,duration:.28});
    else el.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1}],280);
  }
  el.scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});
}
function setStep(n){
  [1,2,3].forEach(i=>$('step'+i)?.classList.toggle('active',i===n));
}
function show(d){
  stopAudio();
  setStep(3);
  $('desk').hidden=true;
  const isMock=Boolean(d.mock||d.feedback_mock);
  $('title').textContent=d.mock?'Coach feedback · MOCK (demo)':(d.feedback_mock?'Coach feedback · MOCK feedback':'Coach feedback');
  $('score').textContent=d.score+'/10';
  const metrics=['correctness','relevance','structure','completeness'];
  $('metrics').replaceChildren(...metrics.map((key,i)=>{
    const max=i===0?4:2;
    const val=Math.max(0,Math.min(max,Number(d[key])||0));
    const card=document.createElement('div');card.className='metric-card';
    const top=document.createElement('div');top.className='metric-top';
    const lbl=document.createElement('span');lbl.textContent=key;
    const num=document.createElement('b');num.textContent=val+'/'+max;
    top.append(lbl,num);
    const bar=document.createElement('div');bar.className='bar';
    const fill=document.createElement('i');fill.style.width=Math.round((val/max)*100)+'%';
    bar.appendChild(fill);
    card.append(top,bar);
    return card;
  }));
  $('comparison').textContent=demo?'DEMO: this is a fixed sample for the project question. Your recording was not evaluated, and the transcript below is not yours.':
    previous?'Last attempt '+previous.score+'/10 → '+d.score+'/10. '+metrics.map(k=>k+' '+previous[k]+' → '+d[k]).join(' · '):'';
  if(!isMock&&!demo)previous=d;
  $('transcriptTitle').textContent=isMock?'Transcript · DEMO sample (not your recording)':'Transcript';
  const tn=$('transcriptNote');tn.hidden=!isMock;
  tn.textContent=isMock?'Demo mode shows a fixed example answer so you can preview the feedback layout. Add your own Sarvam API key above for real transcription of your voice.':'';
  $('transcript').textContent=d.transcript;
  $('dictateTitle').textContent='Clean written version · Sarvam Dictate'+(d.dictate_mock?' · MOCK':'');
  $('dictateText').textContent=d.dictate_text||'';
  const pr=d.prism||{};$('prismLine').textContent=pr.label?('Sarvam Prism readiness: '+pr.label+(pr.probability?' ('+Math.round(pr.probability*100)+'% confidence)':'')+(d.prism_mock?' · MOCK':'')):'';
  const tf=d.token_factory||{};$('tfLine').textContent=tf.label?('Token Factory concept coverage: '+tf.label+(d.token_factory_mock?' · MOCK':'')):'';
  $('clarity').textContent=d.clarity;
  $('missing').replaceChildren(...(d.missing_points.length?d.missing_points:['No obvious gaps identified.']).map(t=>{
    const li=document.createElement('li');li.textContent=t;return li;
  }));
  $('fillers').textContent=(d.filler_words||[]).join(', ')||'None identified';
  $('fillerCount').textContent='Filler count: '+(d.filler_count ?? (d.filler_words||[]).length);
  $('improved').textContent=d.corrected_answer||'';
  $('improvedBox').hidden=!d.corrected_answer;
  const showTranslation=Boolean(d.translated_answer)&&d.translated_language!=='en-IN'&&d.translated_answer!==d.corrected_answer;
  $('translatedTitle').textContent='Same answer in '+(d.translated_language_name||langName())+(d.translate_mock?' · MOCK':'');
  $('translated').textContent=showTranslation?d.translated_answer:'';
  $('translatedBox').hidden=!showTranslation;
  $('nextText').textContent=d.next_question;
  $('next').hidden=demo;
  $('retry').textContent=demo?'Back to practice':'Retry question';
  if(d.note)notice(d.note,true);
  else if(d.translate_note)notice(d.translate_note);
  reveal('feedback');
}
$('submit').onclick=async()=>{
  stopAudio();lock(true);notice('Transcribing and reviewing your answer…');
  const form=new FormData();
  form.append('question',$('question').textContent);form.append('language_code',langCode());form.append('file',clip,'answer.wav');
  try{show(await request('answer',form))}
  catch(e){notice(e.message+' Your clip is ready to resend.',true)}
  finally{lock(false)}
};
$('dubBtn').onclick=async()=>{
  if(!clip){notice('Record your answer first, then dub it.',true);return}
  lock(true);notice('Dubbing your answer with Sarvam Content Studio… about a minute.');
  const form=new FormData();
  form.append('language_code',langCode());
  form.append('target_language_code',langCode()==='en-IN'?'hi-IN':'en-IN');
  form.append('file',clip,'answer.wav');
  try{
    const d=await request('dub',form);
    $('dubNote').textContent=d.note||'';
    if(d.audio_url){const a=$('dubAudio');a.src=d.audio_url;a.hidden=false;a.play().catch(()=>{})}
    notice(d.note||'Dubbing done.',Boolean(d.mock));
  }catch(e){notice(e.message,true)}
  finally{lock(false)}
};
$('sample').onclick=()=>show({
  mock:true,
  score:6,correctness:3,relevance:2,structure:1,completeness:0,
  transcript:'Nenu StudyLens build chesanu. Basically PDF upload chesi questions adagachu. FastAPI and RAG use chesanu.',
  clarity:'You named the tools. Start with the problem your project solves.',
  missing_points:['Describe who needs the app.','Explain how you check the answer against the document.'],
  filler_words:['Basically'],corrected_answer:'I built StudyLens to help people find answers in PDF documents. Users upload a PDF and ask questions about it. I used FastAPI and retrieval-augmented generation to find relevant passages and generate answers based on the document.',
  translated_answer:'[MOCK translation] In the live app, Sarvam Mayura translates this corrected answer into your selected language here.',translated_language_name:'your language',translate_mock:true,
  next_question:'How do you check whether an answer is supported by the PDF?'
});
function reset(text){
  clearClip();hint();setStep(1);
  $('question').textContent=text;
  $('number').textContent='QUESTION '+String(count).padStart(2,'0');
  $('feedback').hidden=true;$('desk').hidden=false;
  window.scrollTo(0,0);
}
$('topic').onchange=()=>{$('sample').hidden=!demo||$('topic').selectedIndex!==0;previous=null;count=1;qIndex=0;reset(topicQs()[0])};
$('nextQ').onclick=()=>{previous=null;qIndex=(qIndex+1)%topicQs().length;count=qIndex+1;reset(topicQs()[qIndex])};
$('retry').onclick=()=>reset($('question').textContent);
$('next').onclick=()=>{previous=null;count++;reset($('nextText').textContent)};
$('resumeUpload').onclick=()=>$('resumeFile').click();
$('resumeFile').onchange=e=>{
  const f=e.target.files[0];
  $('resumeFileName').textContent=f?f.name:'';
};
$('genResume').onclick=async()=>{
  const text=$('resumeText').value.trim();
  const file=$('resumeFile').files[0];
  const role=$('targetRole').value.trim()||'Software / Data Intern';
  if(!file && text.length<20){
    $('resumeStatus').textContent='Paste a short resume/project summary or upload a PDF first.';
    $('resumeStatus').style.color='#ffadad';
    return;
  }
  stopAudio();lock(true);
  $('resumeStatus').textContent='Analyzing resume and generating tailored questions…';
  $('resumeStatus').style.color='';
  const form=new FormData();
  form.append('role',role);
  form.append('resume_text',text);
  form.append('language_code',langCode());
  if(file)form.append('file',file,file.name);
  try{
    const d=await request('resume',form);
    const key='Resume tailored';
    bank[key]=d.questions;
    if(![...$('topic').options].some(o=>o.value===key)){
      const opt=document.createElement('option');opt.value=key;opt.textContent=key;$('topic').appendChild(opt);
    }
    $('topic').value=key;
    $('sample').hidden=true;
    previous=null;count=1;qIndex=0;
    reset(d.questions[0]);
    $('resumeStatus').textContent=(d.mock?'[MOCK] ':'')+(d.summary||'Tailored questions loaded.');
    $('resumeStatus').style.color='#baf399';
    $('resumeSkills').replaceChildren(...(d.skills||[]).map(s=>{
      const el=document.createElement('span');el.textContent=s;return el;
    }));
  }catch(e){
    $('resumeStatus').textContent=e.message;
    $('resumeStatus').style.color='#ffadad';
  }finally{lock(false)}
};
lock(true);
fillLanguages('te-IN');
request('health').then(d=>{
  serverMock=d.mock;
  demo=d.mock&&!byokKey();
  if(d.languages){languages=d.languages;fillLanguages(d.default_language||'te-IN');}
  $('mode').textContent=demo?'Demo / mock mode':'Sarvam live · '+(d.mode||'connected');
  $('sample').hidden=!demo;
  lock(false);hint();
}).catch(()=>{$('mode').textContent='Offline';notice('Start the FastAPI server and reload this page.',true)});
if(!reduced && window.gsap && window.Lenis && matchMedia('(pointer:fine)').matches){
  const scroll=new Lenis({duration:.6,autoRaf:true});
  gsap.from('.hero,#desk',{y:10,opacity:0,duration:.32,stagger:.08});
  window.addEventListener('pagehide',()=>scroll.destroy(),{once:true});
}
