const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const source=name=>fs.readFileSync(path.join(__dirname,'../dist',name+'.js'),'utf8');
const app=source('app');
const section=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
const {parseFile,editText,line,word,timingPlan}=new Function('jsyaml',source('formats')+
 '\nreturn {parseFile,editText,line,word,timingPlan}')(require('../dist/yaml.js'));
const lrc='[ti:Song]\n[00:01.00]<00:01.00>Sun<00:02.00>rise<00:04.00>\n[00:04.00]<00:04.00>Next<00:06.00>';
const srt='1\n00:00:01,000 --> 00:00:04,000\nSun|rise\n\n2\n00:00:04,000 --> 00:00:06,000\nNext';
const vtt='WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nSun<00:00:02.000><c.green>rise</c>';
const yaml=JSON.stringify({lines:[{text:'Sunrise',start_ms:1000,end_ms:4000,words:[
 {text:'Sun',start_ms:1000,end_ms:2000},{text:'rise',start_ms:2000,end_ms:4000}]}]});
for(const [ext,src] of Object.entries({lrc,srt,vtt,yaml,txt:'Sun|rise'})){
 test(ext+' preserves splits both with and without timing',()=>{
  const timed=parseFile(src,'song.'+ext),bare=parseFile(src,'song.'+ext,false);
  const l=timed.lines[0];
  if(ext!=='txt')assert.deepEqual([l.t,l.end],[1000,4000]);
  if(timed.mode==='word')assert.deepEqual(l.words.map(w=>[w.t,w.end]),[[1000,2000],[2000,4000]]);
  assert.equal(bare.mode,timed.mode);
  assert.equal(bare.title,timed.title);
  assert.equal(editText(l),'Sun|rise');
  assert.deepEqual(bare.lines.map(editText),timed.lines.map(editText));
  for(const row of bare.lines)for(const item of [row,...row.words]){
   assert.equal(item.t,null);assert.equal(item.end,null);assert.equal(item.manualEnd,undefined)
  }
 })
}
function editor(p){
 return new Function('p',source('formats')+'\n'+section('function snapshot','function clampCursor')+
 section('function target','function switchMode')+`
 const audioReady=false,wordMode=()=>p.mode==='word',draw=()=>{},save=()=>{};
 let undo=[],redo=[],timingManually;
 return {change,setTime,sync,undo:()=>historyMove(undo,redo)}
 `)(p)
}
for(const [ext,src] of Object.entries({srt,lrc})){
 test(ext+' shared edges follow insertion, retiming, undo, deletion and reorder',()=>{
  const p=parseFile(src,'song.'+ext),{change,setTime,undo}=editor(p);
  const end=()=>{const c=timingPlan(p,30000)[0];return c.ends.at(-1)??c.end};
  assert.equal(end(),4000);
  change(()=>p.lines.splice(1,0,line('New')));
  change(()=>setTime(1,0,3000));
  assert.equal(end(),3000);
  change(()=>setTime(1,0,3500));
  assert.equal(end(),3500);
  undo();undo();undo();
  assert.equal(end(),4000);
  change(()=>p.lines.pop());
  assert.equal(end(),ext==='lrc'?5000:11000);
  undo();
  change(()=>p.lines.reverse());
  assert.equal(timingPlan(p,30000)[1].end,ext==='lrc'?5000:11000)
 })
}
test('independent imported gaps and manual overrides are retained',()=>{
 const p=parseFile(srt.replace('04,000','03,000'),'x.srt');
 const {change,setTime}=editor(p);
 change(()=>setTime(1,0,5000));
 assert.equal(timingPlan(p)[0].end,3000);
 p.lines[0].manualEnd=5500;
 change(()=>p.lines.pop());
 assert.equal(timingPlan(p,30000)[0].end,5500)
});
test('earlier manual intervals do not set a later word’s end',()=>{
 const l=line('one two',0,null,[word('one ',0),word('two',1000)]);
 const p={mode:'word',lines:[l,line('next',4500)]};
 for(const t of [2200,5200]){
  l.words[0].manualEnd=t;
  assert.deepEqual(timingPlan(p)[0],{end:Math.max(t,4500),ends:[t,4500]})
 }
});
test('clearing then resyncing a final word removes its duplicate imported line end',()=>{
 const p=parseFile(lrc,'song.lrc'),{sync,change,setTime}=editor(p);
 p.cur=[1,0];sync(-1);
 change(()=>setTime(0,1,2500));
 change(()=>setTime(1,0,5500));
 assert.equal(timingPlan(p)[0].ends.at(-1),5500)
});
test('file picker respects the switch and defaults back to on when reopened',async()=>{
 let pending;
 const p={id:'a',lines:[]},handlers={},file={click(){},files:[{name:'x.lrc',text:async()=>lrc}]};
 const elements={lyricFile:file,paste:{}};
 const modal=(title,html)=>{
  assert.equal(html.includes('Importing replaces the current lyrics and timings.'),p.lines.length>0);
  assert.match(html,/Choose lyrics file[\s\S]*role="switch" aria-checked="true"[\s\S]*<hr>[\s\S]*Or paste plain text/);
  elements.importTiming={checked:'true',getAttribute(){return this.checked},setAttribute(k,v){this.checked=v}}
 };
 const open=new Function('p','modal','$','click','parseFile','confirmAction',`
 const button=(id,label)=>label,actions=button,primary=button,icon=button,read=button,write=button,toast=button,closeDialog=button;
 const dlg={open:true},change=fn=>fn(),list={},firstOpen=()=>[0,0];let checking;
 `+section('function openImport','function download')+'return openImport')(p,modal,id=>elements[id],(id,fn)=>handlers[id]=fn,parseFile,(title,msg,label,commit,options)=>{pending={msg,commit,options}});
 open();elements.importTiming.onclick();handlers.browse();await file.onchange();
 assert.equal(pending,undefined);
 assert.equal(p.lines[0].words[1].t,null);
 assert.equal(editText(p.lines[0]),'Sun|rise');
 open();handlers.browse();await file.onchange();
 assert.equal(pending.options.destructive,true);
 assert.equal(pending.msg,'Importing this file will delete all 2 lines in this project and add 2 new ones. You can undo this change.');
 assert.equal(p.lines[0].words[1].t,null);
 pending.commit();
 assert.deepEqual([p.lines[0].words[1].t,p.lines[0].words[1].end],[2000,4000]);
 file.files=[{name:'test.txt',text:async()=>'One'}];
 open();handlers.browse();await file.onchange();
 assert.match(pending.msg,/delete all 2 lines in this project and add 1 new one\./);
 pending.commit();
 open();handlers.browse();await file.onchange();
 assert.match(pending.msg,/delete the 1 line in this project and add 1 new one\./)
});
test('save and reload retain explicit ends without freezing calculated ones',()=>{
 const storage={getItem(k){return this[k]},setItem(k,v){this[k]=v}};
 const saveAndLoad=new Function('p','localStorage',source('formats')+'\n'+
  section('function read(key','const demo=')+section('function loadSongs','const home=')+
  section('const wordMode=','function snapshot')+`
 const home={},projects={},position=()=>0,$=()=>({}),icon=()=>'';
 save();return loadSongs()[p.id]`);
 const p={...parseFile(lrc,'lyrics.lrc'),id:'roundtrip'};
 const restored=saveAndLoad(p,storage);
 assert.deepEqual(timingPlan(restored),timingPlan(p));
 const {change}=editor(restored);
 change(()=>restored.lines.pop());
 const reopened=saveAndLoad(restored,storage);
 assert.equal(reopened.lines[0].words[1].end,null);
 assert.equal(timingPlan(reopened,30000)[0].end,5000);
 reopened.lines.push(line('New',6400));
 assert.equal(timingPlan(reopened,30000)[0].end,6400)
});
