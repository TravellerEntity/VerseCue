const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const source=name=>fs.readFileSync(path.join(__dirname,'../dist',name+'.js'),'utf8');
const app=source('app');
const playback=app.slice(app.indexOf('let gradient='),app.indexOf('function reveal('));
function element(){
 const classes=new Set(),props=new Map();
 return {classes,props,classList:{toggle:(x,on)=>on?classes.add(x):classes.delete(x),add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)},
 style:{setProperty:(k,v)=>props.set(k,v),removeProperty:k=>props.delete(k)},
 setAttribute:(k,v)=>props.set(k,v),removeAttribute:k=>props.delete(k)}
}
function setup(option){
 const nodes=[element(),element(),element()],row=element(),list=element();
 row.dataset={i:'0'};row.querySelectorAll=()=>nodes;row.querySelector=s=>nodes[Number(s.match(/\d+/)[0])];
 list.querySelectorAll=s=>s.startsWith('.row')?[row]:[];
 return new Function('nodes','row','list','option',source('formats')+`
 const read=(key,fallback)=>option??fallback,wordMode=()=>true,duration=()=>3000,position=()=>0;
 const audioReady=true,audio={paused:true},lyricRow=()=>row;
 const p={mode:'word',lines:[line('one two three',100,2100,[
  word('one ',100,null),word('two ',500,800,false,false,1500),word('three',1000,2100)
 ])]};
 `+playback+`
 rebuildCues();
 return {nodes,row,sweepFraction,at(ms,paused=false){audio.paused=paused;followAudio(ms,false)}}
 `)(nodes,row,list,option)
}
test('gradient respects inferred boundaries, manual ends, overlaps, pause and seek',()=>{
 const {at,nodes:[a,b,c],row}=setup();
 at(300);assert.equal(a.props.get('--progress'),.5);
 at(500);assert(a.classes.has('filled'));assert(!b.classes.has('filled'));
 at(1000);assert.equal(b.props.get('--progress'),.5);
 at(1200);assert(b.classes.has('sweeping')&&c.classes.has('sweeping'));
 assert(row.classes.has('playing'));assert(!b.classes.has('sung'));
 at(1500);assert(row.classes.has('playing'));assert(b.classes.has('filled'));
 at(700,true);assert(!row.classes.has('playing'));assert(a.classes.has('filled')&&b.classes.has('filled'));assert(!c.classes.size);
 at(0,true);assert(!a.classes.size&&!b.classes.size);
 at(100,true);assert(a.classes.has('filled'));
 at(100);assert(!a.classes.has('filled'));
 at(2500);assert([a,b,c].every(n=>n.classes.has('filled')))
});
test('sweep stays monotone and within 20ms of audio',()=>{
 const {sweepFraction}=setup();
 for(const duration of [80,200,1200,6000]){
  let prev=0;
  for(let ms=0;ms<=duration;ms++){
   const f=sweepFraction(ms,0,duration);
   assert(f>=prev&&Math.abs(f*duration-ms)<=20);prev=f
  }
  assert.equal(prev,1)
 }
});
test('block playback keeps simultaneous highlights and clears them on pause',()=>{
 const {at,nodes:[a,b,c],row}=setup('block');
 at(1200);assert(row.classes.has('playing'));assert(!a.classes.size);
 assert(b.classes.has('sung')&&c.classes.has('sung'));
 at(1200,true);assert(!row.classes.size&&!b.classes.size&&!c.classes.size)
});
test('block mode keeps future words unfilled through playback, pause and seeking',()=>{
 const {at,nodes}=setup('block');
 const upcoming=()=>nodes.map(n=>n.classes.has('upcoming'));
 assert.deepEqual(upcoming(),[true,true,true]);
 at(100);assert.deepEqual(upcoming(),[false,true,true]);
 at(500);assert.deepEqual(upcoming(),[false,false,true]);
 at(1100,true);assert.deepEqual(upcoming(),[false,false,false]);
 at(300,true);assert.deepEqual(upcoming(),[false,true,true]);
 at(0);assert.deepEqual(upcoming(),[true,true,true])
});

test('breaks include exactly five seconds, respect overlaps and never trail the last cue',()=>{
 const gaps=new Function('read',playback+'return lyricBreaks')(()=>null);
 const ranges=times=>gaps(times.map(([t,end])=>({t,end}))).map(g=>[g.t,g.end]);
 assert.deepEqual(ranges([]),[]);
 assert.deepEqual(ranges([[4999,6000],[10999,12000]]),[]);
 assert.deepEqual(ranges([[5000,12000],[6000,7000],[17000,17500]]),[[0,5000],[12000,17000]]);
 assert.deepEqual(ranges([[0,15000],[300,500],[10000,11000]]),[])
});
for(const mode of ['line','word'])for(const highlight of ['block','gradient']){
 test(mode+' '+highlight+' breaks follow seeks, disappear in Edit and leave exports unchanged',async()=>{
  const rows=[0,1].map(i=>({...element(),dataset:{i},before(){},querySelectorAll:()=>[element()]}));
  const list={...element(),querySelectorAll:s=>s.startsWith('.row')?rows:[]};
  const api=new Function('list','rows','mode','highlight','element','jsyaml',source('formats')+'\n'+source('project')+`
   const document={createElement:()=>({...element(),lastElementChild:{firstElementChild:{}},remove(){}})},read=()=>highlight;
   let jumped;const seek=ms=>jumped=ms;
   const audioReady=true,audio={paused:true},duration=()=>40000,position=()=>0,wordMode=()=>mode==='word';
   const p={title:'Test',artist:'',mode,viewOnly:true,cur:[0,0],pos:0,
    lines:[line('One',5000,6000,[word('One',5000,6000)]),line('Two',12000,14000,[word('Two',12000,14000)])]};
   const lyricRow=i=>rows[i];
   `+playback+`
   return {rebuildCues,clock:()=>breaks.map(g=>g.row.lastElementChild.firstElementChild.textContent),
    starts:()=>scrollCues.map(c=>c.t),jump(i){breaks[i].row.onclick();return jumped},
    hide(){showCountdown=false},edit(){p.viewOnly=false;rebuildCues()},
    at(ms){followAudio(ms);return breaks.map(g=>g.row.props.get('--break-progress'))},
    async outputs(){return [await packProject(p).arrayBuffer(),...['txt','lrc','enhanced','vtt','srt','ttml','lyricsfile'].map(fmt=>exportFile(p,fmt,duration()))]}}
   `)(list,rows,mode,highlight,element,require('../dist/yaml.js'));
  const original=await api.outputs();
  api.rebuildCues();api.rebuildCues();
  assert.deepEqual(api.at(9000),[1,.5]);
  assert.deepEqual(api.clock(),['',3]);
  assert.deepEqual(api.starts(),[0,5000,6000,12000]);
  assert.equal(api.jump(1),6000);assert.equal(api.jump(0),0);
  api.at(11825);assert.deepEqual(api.clock(),['',1]);
  api.at(12000);assert.deepEqual(api.clock(),['','']);
  api.hide();assert.deepEqual(api.at(9000),[1,.5]);assert.deepEqual(api.clock(),['','']);
  assert.deepEqual(api.at(39000),[1,1]);
  assert.deepEqual(api.at(2500),[.5,0]);
  assert.deepEqual(await api.outputs(),original);
  api.edit();assert.deepEqual(api.at(2500),[])
 })
}
test('countdown slides in once, retains the digit on exit and survives a rapid seek back',()=>{
 const animations=[],motion={matches:false};
 const label={animate(frames,options){
  const animation={frames,options,cancel(){this.cancelled=true}};
  animations.push(animation);return animation
 }};
 const gap={row:{lastElementChild:{firstElementChild:label}}};
 const update=new Function('reducedMotion','getComputedStyle',
  app.slice(app.indexOf('function updateCountdown'),app.indexOf('function paintBreaks'))+'return updateCountdown'
 )(motion,()=>({opacity:'.5',transform:'translateX(-5px)'}));
 update(gap,6);update(gap,5);
 assert.equal(animations.length,1);
 assert.equal(animations[0].frames[0].transform,'translateX(-100%)');
 update(gap,'');assert.equal(label.textContent,5);
 assert.equal(animations[1].frames[0].opacity,'.5');
 update(gap,3);animations[1].onfinish();assert.equal(label.textContent,3);
 animations[2].onfinish();update(gap,'');animations[3].onfinish();
 assert.equal(label.textContent,'');
 motion.matches=true;update(gap,4);update(gap,'');
 assert.equal(animations.length,4);assert.equal(label.textContent,'')
});

test('View leads only break edges by 175 ms',()=>{
 const scrollTime=new Function(app.slice(app.indexOf('function scrollTime('),app.indexOf('function updatePlayer('))+'return scrollTime')();
 const group=new Function(source('follow')+';return playingGroup')();
 const rows=[0,1000,2000,7000].map((t,i)=>({t,end:[1000,2000,7000,8500][i],through:8500}));
 for(const row of rows.slice(1)){
  const lead=row.t===1000?0:175,gaps=[{t:2000,end:7000}];
  assert.notEqual(group(rows,scrollTime(row.t-lead-1,true,gaps)),row);
  assert.equal(group(rows,scrollTime(row.t-lead,true,gaps)),row);
  assert.notEqual(group(rows,scrollTime(row.t-175,false,gaps)),row)
 }
});
