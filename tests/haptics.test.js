const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../dist/app.js'),'utf8');
function setup(){
 const events={},calls=[],navigator={vibrate:ms=>calls.push(ms)};
 let now=0;
 const $=id=>({addEventListener:(name,fn)=>events[id+name]=fn});
 const context=vm.createContext({$,window:$('window'),navigator,performance:{now:()=>now}});
 vm.runInContext(source.slice(source.indexOf('function pulse('),source.indexOf('// Preview the thumb')),context);
 events.input=context.scrubTick;
 function fire(key,x=0,dt=50){
  now+=dt;
  events[key]({isPrimary:true,button:0,clientX:x,pointerId:1,detail:1})
 }
 return {fire,calls,navigator}
}
test('playback and sync use different pulses, missing vibration is safe',()=>{
 const {fire,calls,navigator}=setup();
 for(const id of ['rewind','play','forward','prev','next'])fire(id+'click');
 assert.deepEqual(calls,[10,10,10,18,18]);
 delete navigator.vibrate;fire('playclick');
 navigator.vibrate=()=>{throw Error('blocked')};fire('nextclick')
});
test('tap, drag, rapid updates and cancellation',()=>{
 const {fire,calls}=setup();
 fire('seekpointerdown');fire('seekpointermove',1);fire('windowpointerup');
 assert.deepEqual(calls,[7]);
 fire('seekpointerdown');fire('seekpointermove',12);fire('windowpointercancel');fire('windowpointerup');
 assert.deepEqual(calls,[7,7]);
 fire('seekpointerdown');fire('input');fire('seekpointermove',10);fire('input');fire('input',0,5);fire('input');fire('windowpointerup');
 assert.deepEqual(calls,[7,7,7,4,4,7])
});
test('scrub emphasis follows only dragged cues and clears on release, cancellation or blur',()=>{
 const events={},timeline={addEventListener:(k,fn)=>events[k]=fn};
 const context=vm.createContext({$:()=>timeline,window:{addEventListener:(k,fn)=>events[k]=fn},
  performance:{now:()=>0},audio:{paused:false},pulse(){},updatePlayer(){},previewTime:null,timingManually:false});
 const follow=fs.readFileSync(require('node:path').join(__dirname,'../dist/follow.js'),'utf8');
 vm.runInContext(follow+'\n'+source.slice(source.indexOf('const timeline='),source.indexOf("$('seek').onchange")),context);
 const active=new Set();
 context.cues=['word1','word2','line'].map((name,i)=>({
  t:i*100,end:i*100+90,through:i*100+90,
  node:{closest(selector){
   assert.equal(selector,'.word, .lyric');
   return {classList:{add:()=>active.add(name),remove:()=>active.delete(name)}}
  }}
 }));
 const pointer={pointerId:1,button:0,isPrimary:true,clientX:0};
 const input=valueAsNumber=>timeline.oninput({target:{valueAsNumber}});
 for(const end of ['pointerup','pointercancel','blur']){
  events.pointerdown(pointer);input(20);assert.equal(active.size,0);
  events.pointermove({...pointer,clientX:10});input(40);assert.deepEqual([...active],['word1']);
  input(100);assert.deepEqual([...active],['word2']);
  input(195);assert.equal(active.size,0);
  input(220);assert.deepEqual([...active],['line']);
  events[end](pointer);assert.equal(active.size,0)
 }
});
test('paused input bursts render the latest position once and flush on release',()=>{
 const events={},timeline={addEventListener:(k,fn)=>events[k]=fn},painted=[];
 let pending=null;
 const context=vm.createContext({$:()=>timeline,window:{addEventListener:(k,fn)=>events[k]=fn},
  performance:{now:()=>0},pulse(){},audio:{paused:true},previewTime:null,timingManually:false,
  cues:[],playingGroup:()=>null,updatePlayer:()=>painted.push(context.previewTime),
  requestAnimationFrame(fn){assert.equal(pending,null);pending=fn;return 1},
  cancelAnimationFrame(){pending=null}});
 vm.runInContext(source.slice(source.indexOf('const timeline='),source.indexOf("$('seek').onchange")),context);
 const e={pointerId:1,button:0,isPrimary:true,clientX:0};
 events.pointerdown(e);events.pointermove({...e,clientX:20});
 const input=valueAsNumber=>timeline.oninput({target:{valueAsNumber}});
 input(100);input(110);input(120);
 assert.deepEqual(painted,[]);
 pending();pending=null;
 input(155);events.pointerup(e);
 assert.equal(pending,null);assert.deepEqual(painted,[120,155])
});
