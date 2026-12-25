// Simulated UI state transitions. No browser, audio device or network required.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const elements={},get=id=>elements[id]??={style:{},textContent:'',pause(){},removeAttribute(){},
  scrollIntoView(){},replaceChildren(){},getContext(){return {beginPath(){},lineTo(){},stroke(){},clearRect(){},fillRect(){}}}};
get('question').textContent='Project?';
let timer, length=480000, data={mock:false};
const s={document:{getElementById:get,querySelectorAll:()=>[],createElement:()=>({})},
  window:{scrollTo(){}},matchMedia:()=>({matches:true}),performance,DOMException,Blob,URL,FormData,AbortSignal,
  navigator:{mediaDevices:{getUserMedia:async()=>({getTracks:()=>[]})}},
  AudioContext:class{createAnalyser(){return {getByteTimeDomainData(){}}}createMediaStreamSource(){return {connect(){}}}async close(){}},
  OfflineAudioContext:class{async decodeAudioData(){return {duration:length/16000,length,numberOfChannels:1,getChannelData:()=>new Float32Array(length).fill(.01)}}},
  MediaRecorder:class{static isTypeSupported(){return true}start(){this.state='recording'}stop(){this.onstop()}},
  setTimeout:(fn,ms)=>{timer={fn,ms}},clearTimeout(){},cancelAnimationFrame(){},requestAnimationFrame(){},
  fetch:async()=>({ok:true,json:async()=>data})};
const run=code=>vm.runInNewContext(code,s);
run(fs.readFileSync('static/app.js','utf8'));
const flush=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 await flush();
 await get('record').onclick();
 assert.equal(timer.ms,30000);
 length=481000;
 timer.fn();await flush();
 assert.equal(run('clip.size'),960044);
 assert.equal(get('submit').hidden,false);
 data={score:6,correctness:2,relevance:2,structure:1,completeness:1,missing_points:[],filler_words:[],next_question:'Why?'};
 await get('submit').onclick();get('retry').onclick();
 length=16000;
 await run('prepare(new Blob())');
 data={...data,score:7};
 await get('submit').onclick();
 assert.match(get('comparison').textContent,/Last attempt 6/);
 get('next').onclick();assert.equal(get('question').textContent,'Why?');
 length=490000;await run('prepare(new Blob())');
 assert.match(get('info').textContent,/30 seconds/);
 s.navigator.mediaDevices=null;await get('record').onclick();
 assert.match(get('info').textContent,/Microphone unavailable/);
 console.log('UI logic passed');
})().catch(e=>{console.error(e);process.exitCode=1});
