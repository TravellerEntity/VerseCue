const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=n=>fs.readFileSync(path.join(__dirname,'../dist/'+n+'.js'),'utf8');
const {makeTimeline,clickTimes,line,word,timelineFrame,followLeft}=new Function(src('formats')+'\n'+src('timeline')+'\nreturn {makeTimeline,clickTimes,line,word,timelineFrame,followLeft}')();
test('initial interval partition uses the minimum lanes within the two to six limits',()=>{
 for(const count of [1,2,3,4,5,6,7,13]){
  const lines=Array.from({length:count},(_,i)=>line(String(i),100+i,900));
  lines.push(line('next',900,1800));
  const draft=makeTimeline({mode:'line',lines},0,0,0,2000);
  assert.equal(draft.tracks,Math.max(2,Math.min(6,count)));
  assert.equal(draft.items.at(-1).lane,0);
  assert(draft.items.every(c=>c.lane<6))
 }
});
test('line edits are isolated, untimed gaps survive reordering and track identities never persist',()=>{
 const project={mode:'line',lines:[line('one',100),line('gap'),line('two',500)]};
 const draft=makeTimeline(project,0,0,0,3000);
 draft.home.lane=3;
 draft.revise(draft.home,1000,1400);
 assert.equal(project.lines[0].t,100);
 draft.commit(draft.home);
 assert.deepEqual(project.lines.map(l=>l.text),['two','gap','one']);
 assert.equal(project.lines[2].manualEnd,1400);
 assert.equal(project.lines[2].words[0].t,1000);
 assert.deepEqual(project.cur,[2,0]);
 assert(!JSON.stringify(project).includes('lane'))
});
test('word changes preserve joins, recalculate shared edges and reset imported and manual ends',()=>{
 const project={mode:'word',lines:[line('echo',0,null,[word('ec',0,200),word('ho',200,400,true)]),line('next',800)]};
 const d=makeTimeline(project,0,1,0,3000);
 d.revise(d.home,300,650);
 assert.equal(d.items[0].end,300);
 assert.equal(d.home.end,650);
 d.revise(d.home,300,null);
 assert.equal(d.home.end,400);
 d.revise(d.home,300,null,true);
 assert.equal(d.home.end,800);
 d.commit(d.home);
 assert.equal(project.lines[0].words[1].joined,true);
 assert.equal(project.lines[0].text,'echo')
});
test('editing another word does not commit the proposed start of an untimed word',()=>{
 const project={mode:'word',lines:[line('a b',50)]};
 const d=makeTimeline(project,0,1,300,2000);
 d.revise(d.items[0],60,250);d.commit(d.items[0]);
 assert.equal(project.lines[0].words[1].t,null);
 assert.equal(project.lines[0].words[0].manualEnd,250)
});
const {vocalEnvelope,drawEnergy}=new Function(src('timeline')+';return {vocalEnvelope,drawEnergy}')();
test('vocal display attenuates bass without moving the center of a sung burst',()=>{
 const signal=new Float32Array(12000);
 for(let i=0;i<signal.length;i++)signal[i]=Math.sin(2*Math.PI*i*(i>=4800&&i<7200?1100:60)/12000);
 const values=vocalEnvelope({numberOfChannels:1,length:signal.length,sampleRate:12000,getChannelData:()=>signal});
 assert.equal(values.length,1000);
 assert(values[500]>10*values[100]);
 const loud=Array.from(values,(v,i)=>v>.5?i:-1).filter(i=>i>=0);
 assert(Math.abs(loud[0]-400)<10&&Math.abs(loud.at(-1)-600)<10)
});
test('zoomed waveform keeps a consistent peak position across scales',()=>{
 const values=new Float32Array(500);values[203]=1;
 for(const step of [1/6,.5,1,3,8]){
  let peak=0;
  drawEnergy({fillRect(x,y,w,h){if(h===2)peak=x}},values,2000,100,step,1,1);
  assert(Math.abs(peak*step+100-203)<=step)
 }
});
test('timeline click tones follow line and word starts and merge simultaneous attacks',()=>{
 const song={mode:'word',lines:[line('a b',100,null,[word('a ',100),word('b',250)]),line('c d',400,null,[word('c ',400),word('d',600)])]};
 const model=makeTimeline(song,0,0,0,5000);
 assert.deepEqual(clickTimes(model.items),[[100,true],[250,false],[400,true],[600,false]]);
 model.revise(model.items[1],400,null);
 assert.deepEqual(clickTimes(model.items),[[100,true],[400,true],[600,false]]);
 song.mode='line';
 assert.deepEqual(clickTimes(makeTimeline(song,0,0,0,5000).items),[[100,true],[400,true]])
});
test('applying a different timeline selection preserves the original editor cursor through reordering',()=>{
 const project={mode:'line',cur:[1,0],lines:[line('one',0),line('two',1000),line('three',2000)]};
 const model=makeTimeline(project,0,0,0,5000);
 model.revise(model.items[2],500,null);
 model.commit(model.items[2]);
 assert.deepEqual(project.cur,[2,0]);
 assert.equal(project.lines[project.cur[0]].text,'two')
});
test('click scheduler compensates for speed, skips duplicate frames, and silences pending notes',()=>{
 for(const playbackRate of [.5,1,2]){
  const bands=[],peaks=[],notes=[],toggle={setAttribute(){}},listeners={};
  const audio={currentTime:1,volume:.8,playbackRate,readyState:4,addEventListener:(k,f)=>listeners[k]=f,removeEventListener:k=>delete listeners[k]};
  const context={state:'running',currentTime:5,createBiquadFilter(){
   const band={frequency:{},Q:{},gain:{setTargetAtTime(v){this.target=v}},connect(){}};
   bands.push(band);return band
  },createOscillator(){
   const osc={frequency:{},connect(){},disconnect(){this.silent=true},start(at){this.at=at},stop(){}};
   notes.push(osc);return osc
  },createGain:()=>({gain:{setValueAtTime(){},linearRampToValueAtTime(v){peaks.push(v)},exponentialRampToValueAtTime(){}},connect(){}})};
  const scheduler=new Function('audio','output','$','wordMode','prepareAudio','dlg','jumpTimer','pauseTimer',src('timeline')+';return timingClicks')(audio,{context,transport:{connect(){},disconnect(){}}},()=>toggle,()=>true,()=>{},{},null,null);
  const control=scheduler({revision:1,items:[{part:{t:1020},index:0}]});
  toggle.onclick();control.update();
  assert.equal(notes.length,1);assert.equal(notes[0].at,5+.02/playbackRate);
  listeners.seeking();assert(notes[0].silent);
  assert.equal(peaks[0],.55*audio.volume);
  assert.deepEqual(bands.map(b=>[b.type,b.frequency.value,b.gain.target]),[['peaking',880,-9],['peaking',1320,-9]]);
  toggle.onclick();assert.deepEqual(bands.map(b=>b.gain.target),[0,0]);
  toggle.onclick();assert.equal(bands.length,2);
  control.dispose();assert.deepEqual(bands.map(b=>b.gain.target),[0,0]);
  assert.deepEqual(Object.keys(listeners),[])
 }
});
test('restoring a timing edit recovers linked ends, lanes and cue identity',()=>{
 const project={mode:'word',lines:[line('a b',100,null,[word('a ',100,250),word('b',250,500)])]};
 const model=makeTimeline(project,0,1,0,2000),cue=model.home;
 const before=model.snapshot(cue);
 model.revise(cue,350,600);cue.lane=3;
 const after=model.snapshot(cue);
 assert.equal(cue.l.words[0].end,350);
 model.restore(before);
 assert.equal(cue.l.words[0].end,250);
 assert.equal(cue.part.t,250);
 assert.equal(cue.lane,before.lane);
 assert.equal(cue.end,500);
 model.restore(after);
 assert.equal(cue.end,600);
 assert.equal(cue.lane,3);
 assert.equal(project.lines[0].words[1].t,250)
});
test('undoing an edit to a proposed cue restores row order and its untimed status on commit',()=>{
 const project={mode:'line',lines:[line('first',100),line('blank'),line('last',500)]};
 const model=makeTimeline(project,1,0,300,2000),before=model.snapshot(model.home);
 model.revise(model.home,800,900);
 assert.equal(model.lines[2],model.home.l);
 model.restore(before);
 assert.equal(model.lines[1],model.home.l);
 model.commit(model.items[0]);
 assert.equal(project.lines[1].t,null)
});
test('follow keeps the playhead at 20% even at song boundaries',()=>{
 for(const width of [720,934])for(const scale of [.003,.5,6]){
  const left=followLeft(0,width,scale);
  for(const ms of [0,1000,2000,180000]){
   const at=followLeft(ms,width,scale);
   assert.ok(Math.abs((ms-at)*scale-width*.2)<1e-8);
   assert.ok(Math.abs(at-left-ms)<1e-8)
  }
 }
});
test('timeline camera keeps a zoom anchor stationary and settles at the requested time',()=>{
 const motion={from:1000,to:2500,initial:.2,scale:.8,start:50,duration:150};
 let last=0;
 for(let now=50;now<=200;now++){
  const {left,scale,done}=timelineFrame(motion,now);
  assert.ok(left>=last);
  assert.ok(Math.abs((3000-left)*scale-400)<1e-8);
  assert.equal(done,now===200);
  last=left
 }
 assert.equal(last,2500)
});
test('a backing line stays together as the preceding lead ends and the next starts',()=>{
 const lines=[
  line('lead',0,null,[word('lead',0,400)]),
  line('Just what they sold you',200,null,[word('Just ',200,300),word('what ',300,400),
   word('they ',420,500),word('sold ',500,600),word('you',600,800)]),
  line('next',500,null,[word('next',500,900)])
 ];
 const model=makeTimeline({mode:'word',lines},1,2,420,1000);
 assert.equal(model.tracks,2);
 assert.deepEqual(model.items.map(c=>c.lane),[0,1,1,1,1,1,0])
});
test('overlapping words in one line split only where needed',()=>{
 const lines=[line('one two three',0,null,[word('one ',0,400),word('two ',300,500),word('three',400,600)])];
 const model=makeTimeline({mode:'word',lines},0,0,0,1000);
 assert.deepEqual(model.items.map(c=>c.lane),[0,1,0])
});
test('the six-track limit reclaims pauses before overlapping any clips',()=>{
 const lines=Array.from({length:7},(_,i)=>line('a b',100*i,null,
  [word('a ',100*i,100*i+80),word('b',1000+i*100,1080+i*100)]));
 const model=makeTimeline({mode:'word',lines},0,0,0,2000);
 assert.ok(model.tracks<=6);
 for(const a of model.items)for(const b of model.items){
  if(a!==b&&a.lane===b.lane)assert.ok(a.end<=b.part.t||b.end<=a.part.t)
 }
});
test('ruler and handle scrubs keep the camera fixed and restore playback on release',()=>{
 const code=src('timeline');
 const handlers=code.slice(code.indexOf(' function scrubTo('),code.indexOf(' function player()'));
 const setup=new Function('view','head','audio','seek',`
  let drag=null,motion=null,left=1200;
  const width=800,top=34,audioReady=true,pauseTimer=null;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),duration=()=>8000,toTime=x=>left+10*x;
  const player=()=>{},stopFollowing=()=>{},playAudio=()=>audio.paused=false;
 `+handlers+'return ()=>left');
 for(const paused of [true,false]){
  const seeks=[],audio={paused,pause(){this.paused=true}};
  const view={style:{},clientHeight:130,focus(){},setPointerCapture(){},
   getBoundingClientRect:()=>({left:100,top:200,width:800,height:130})};
  const head={classList:new Set()};
  head.classList.remove=head.classList.delete;
  const camera=setup(view,head,audio,(t,scroll)=>{assert.equal(scroll,false);seeks.push(t)});
  const event={target:paused?head:view,button:0,pointerId:3,clientX:200,clientY:paused?236:209,preventDefault(){}};
  view.onpointerdown(event);
  assert.ok(audio.paused&&head.classList.has('held'));
  view.onpointermove({...event,pointerId:4,clientX:300});
  view.onpointermove({...event,clientX:400,clientY:320});
  view.onpointerup({...event,type:'pointerup',clientX:950});
  assert.deepEqual(seeks,[2200,4200,8000]);
  assert.equal(camera(),1200);
  assert.equal(audio.paused,paused);
  assert.equal(head.classList.size,0)
 }
});
test('line count tracks distinct edits, lane moves, reset, undo and redo',()=>{
 const model=makeTimeline({mode:'line',lines:[line('a',100,300),line('b',400)]},0,0,0,1000);
 const [a,b]=model.items;
 assert.equal(model.changedCount(),0);
 model.revise(b,400,800);
 model.revise(b,400,900);
 assert.equal(model.changedCount(),1);
 const before=model.snapshot(a);
 a.lane=1;
 assert.equal(model.changedCount(),2);
 const after=model.snapshot(a);
 model.restore(before);
 assert.equal(model.changedCount(),1);
 model.restore(after);
 assert.equal(model.changedCount(),2);
 model.revise(b,400,null,true);
 assert.equal(model.changedCount(),1);
 model.restore(before);
 assert.equal(model.changedCount(),0)
});
test('word count includes linked and automatic end changes but excludes metadata loading',()=>{
 const words=[word('a ',100,200),word('b ',200),word('c',300)];
 const model=makeTimeline({mode:'word',lines:[line('a b c',100,null,words)]},0,1,0,0);
 const [,b,c]=model.items;
 const before=model.snapshot(b);
 model.revise(b,250,null);
 model.setLength(900);
 assert.equal(model.changedCount(),2);
 model.restore(before);
 assert.equal(model.changedCount(),0);
 model.revise(c,350,null);
 assert.equal(model.changedCount(),2);
 model.revise(c,300,null);
 assert.equal(model.changedCount(),0)
});
test('desktop exit protects the current draft until discard is confirmed',()=>{
 const ui={discardTimings:{open:false,showModal(){this.open=true},close(){this.open=false}},discardMessage:{}};
 const handlers={};
 let exits=0;
 const app=src('app');
 const panels=app.slice(app.indexOf('function dismissPanel('),app.indexOf('function modal('));
 const confirm=new Function('$','click','finishDialog','hideKeyTip',panels+src('timeline')+';return confirmTimingDiscard')(
  id=>ui[id],(id,fn)=>handlers[id]=fn,()=>exits++,()=>{});
 const model=makeTimeline({mode:'line',lines:[line('first',100,200),line('last',300)]},0,0,0,1000);
 const [first]=model.items,initial=model.snapshot(first);
 assert.equal(confirm(model,'line'),false);
 model.revise(first,100,250);
 assert.equal(confirm(model,'line'),true);
 assert.match(ui.discardMessage.textContent,/1 line\./);
 handlers.keepEditing();
 assert.equal(ui.discardTimings.open,false);
 assert.equal(model.changedCount(),1);
 model.restore(initial);
 assert.equal(confirm(model,'line'),false);
 assert.equal(exits,0);
 const words={changedCount:()=>2};
 assert.equal(confirm(words,'word'),true);
 assert.match(ui.discardMessage.textContent,/2 words\./);
 assert.equal(confirm(words,'word'),true);
 assert.equal(ui.discardTimings.open,false);
 assert.equal(exits,0);
 confirm(words,'word');
 let prevented=false;
 ui.discardTimings.oncancel({preventDefault(){prevented=true}});
 assert.equal(prevented,true);
 assert.equal(ui.discardTimings.open,false);
 assert.equal(exits,0);
 confirm(words,'word');
 handlers.discardChanges();
 assert.equal(exits,1);
 assert.equal(ui.discardTimings.open,false)
});
