const test=require('node:test'),assert=require('node:assert/strict');
const read=name=>require('node:fs').readFileSync(require('node:path').join(__dirname,'../dist',name+'.js'),'utf8');
const {packProject,unpackProject}=new Function(read('project')+';return {packProject,unpackProject}')();
const song={id:'old',audio:'oldhash',title:'Café',artist:'A',mode:'word',pos:1050,cur:[0,1],
 lines:[{text:'Hello',t:200,end:2000,words:[{text:'Hel',t:200,end:800,manualEnd:950},{text:'lo',t:null,end:null,joined:true,bg:true}]}]};
const media={file:new Blob([new Uint8Array([0,255,1,45])],{type:'audio/mpeg'}),art:new Blob(['art'],{type:'image/png'})};
test('unfinished project preserves split words, manual ends and binary attachments',async()=>{
 const copy=await unpackProject(packProject(song,media));
 assert.equal(copy.song.title,song.title);
 assert.deepEqual(copy.song.cur,song.cur);
 assert.equal(copy.song.pos,1050);
 assert.equal(copy.song.id,undefined);
 assert.equal(copy.song.audio,undefined);
 const [a,b]=copy.song.lines[0].words;
 assert.equal(a.manualEnd,950);assert.equal(a.end,800);
 assert.equal(b.t,null);assert(b.joined&&b.bg);
 for(const key of ['file','art']){
  assert.equal(copy.media[key].type,media[key].type);
  assert.deepEqual(await copy.media[key].arrayBuffer(),await media[key].arrayBuffer())
 }
});
test('empty and audio-free projects work, corrupt uploads fail',async()=>{
 const empty=packProject({...song,mode:'line',lines:[],cur:[0,0]});
 assert.equal((await unpackProject(empty)).media,null);
 await assert.rejects(unpackProject(empty.slice(0,-1)));
 await assert.rejects(unpackProject(new Blob(['bad'])));
 await assert.rejects(unpackProject(packProject({...song,mode:'invalid'})))
});
test('uploading twice creates two independent projects with unique names',async()=>{
 const app=read('app'),picker={files:[packProject(song,media)],click(){}},button={isConnected:true},projects={};
 const choose=new Function('$','projects','unpackProject','crypto',`
 const dlg={open:true},storage=async()=>{},activate=s=>projects[s.id]=s;
 `+app.slice(app.indexOf('function normalize'),app.indexOf('function releaseAudio'))+
 app.slice(app.indexOf('function chooseProject'),app.indexOf('function exportMenu'))+'return chooseProject')(
 id=>id==='projectFile'?picker:button,projects,unpackProject,require('node:crypto').webcrypto);
 for(let i=0;i<2;i++){choose();await picker.onchange()}
 const [a,b]=Object.values(projects);
 assert.equal(b.title,'Café (2)');assert.notEqual(a.id,b.id);
 assert.equal(a.audio,b.audio);assert.notEqual(a.audio,song.audio);
 b.lines[0].t=12;assert.equal(a.lines[0].t,200)
});
test('saved projects preserve the viewing preference without changing sync mode',async()=>{
 for(const viewOnly of [true,false,undefined]){
  const {song:restored}=await unpackProject(packProject({...song,viewOnly}));
  assert.equal(restored.viewOnly,viewOnly===true);
  assert.equal(restored.mode,'word');
  assert.deepEqual(restored.cur,song.cur)
 }
});
test('mode is per project and background playback autosaves do not reset it',()=>{
 const storage={getItem(k){return this[k]},setItem(k,v){this[k]=v}};
 const app=read('app');
 const section=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
 const open=new Function('localStorage',read('formats')+'\n'+
  section('function read(key','const demo=')+section('function loadSongs','const home=')+
  section('const wordMode=','function snapshot')+`
 const projects=loadSongs(),home={},position=()=>0,$=()=>({}),icon=()=>'';
 let p;
 return {projects,save(song,switched=false){p=song;save(false,false,switched)}}` );
 const first=open(storage);
 first.save({...song,id:'default'});
 first.save({...song,id:'import',viewOnly:true});
 const background=open(storage);
 assert.equal(background.projects.default.viewOnly,false);
 assert.equal(background.projects.import.viewOnly,true);
 const current=first.projects.default;
 current.viewOnly=true;first.save(current,true);
 background.save(background.projects.default);
 assert.equal(open(storage).projects.default.viewOnly,true);
 current.viewOnly=false;first.save(current,true);
 const restored=open(storage).projects;
 assert.equal(restored.default.viewOnly,false);
 assert.equal(restored.import.viewOnly,true)
});

function projectSession(storage){
 const app=read('app');
 const section=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
 return new Function('localStorage',read('formats')+'\n'+
  section('function read(key','const demo=')+section('function loadSongs','const home=')+
  section('const wordMode=','function clampCursor')+
  section('function switchMode','// Playback follows')+
  section('const histories=','function blank')+`
 const home={},projects=loadSongs(),audio={pause(){}},list={},draw=()=>{},closeDialog=()=>{},loadTrack=()=>{};
 const position=()=>p.pos,$=()=>({}),icon=()=>'',toast=()=>{};
 let p=home,checking=false,undo=[],redo=[];
 return {open:id=>activate(projects[id]),create:activate,current:()=>p,switchMode,
  undo:()=>historyMove(undo,redo),redo:()=>historyMove(redo,undo),save,change}`)(storage)
}
function projectStore(){
 const storage={getItem(k){return this[k]},setItem(k,v){this[k]=v}};
 const session=projectSession(storage);
 session.create({id:'line',title:'Line',mode:'line',lines:[],pos:0,cur:[0,0]});
 session.create({id:'word',title:'Word',mode:'word',cur:[0,1],pos:0,lines:[
  {text:'one two',t:0,end:2500,words:[{text:'one ',t:0,end:750},{text:'two',t:750,end:2000,manualEnd:2100}]}
 ]});
 return storage
}
test('Updated follows project content, independent of playback, cursor, view and save actions',t=>{
 t.mock.timers.enable({apis:['Date'],now:1700000000000});
 const storage=projectStore(),s=projectSession(storage);
 s.open('word');
 const p=s.current(),original=p.changed;
 t.mock.timers.tick(60000);
 p.pos=900;p.cur=[0,1];p.viewOnly=true;
 s.save(false,false,true);s.save(true);
 s.change(()=>p.cur=[0,0]);s.undo();
 assert.equal(p.changed,original);
 assert.equal(JSON.parse(storage['vc:song:word']).changed,original);
 p.viewOnly=false;s.save(false,false,true);
 for(const edit of [
  ()=>{p.title='New title'},()=>{p.artist='Singer'},()=>{p.audio='new recording'},
  ()=>{delete p.audio},()=>{p.draft={i:0,text:'draft',editing:true}},
  ()=>{p.lines[0].words[1].manualEnd=2250},()=>{p.lines[0].words[1].bg=true},
  ()=>{p.lines[0].text='Edited lyric'}
 ]){
  t.mock.timers.tick(60000);edit();s.save();
  assert.equal(p.changed,Date.now())
 }
 t.mock.timers.tick(60000);s.switchMode('line');assert.equal(p.changed,Date.now());
 t.mock.timers.tick(60000);s.undo();assert.equal(p.changed,Date.now())
});
test('opening another project never rewrites either song and each keeps its own undo stack',()=>{
 const storage=projectStore(),s=projectSession(storage);
 const before=storage['vc:song:word'],other=storage['vc:song:line'];
 s.open('line');s.open('word');s.open('line');s.open('word');
 assert.equal(storage['vc:song:word'],before);
 assert.equal(storage['vc:song:line'],other);
 assert.equal(s.current().mode,'word');
 s.change(()=>s.current().lines[0].words[1].manualEnd=2350);
 s.open('line');s.undo();assert.equal(s.current().mode,'line');
 s.open('word');s.undo();assert.equal(s.current().lines[0].words[1].manualEnd,2100);
 s.open('line');s.open('word');s.redo();
 assert.equal(s.current().lines[0].words[1].manualEnd,2350)
});
test('switching to Line and reloading retains ordinary word starts, ends and overrides',()=>{
 const storage=projectStore(),s=projectSession(storage);
 s.open('word');const before=structuredClone(s.current().lines);
 s.switchMode('line');s.open('line');
 const fresh=projectSession(storage);
 fresh.open('word');assert.equal(fresh.current().mode,'line');
 fresh.switchMode('word');assert.deepEqual(fresh.current().lines,before);
 fresh.open('line');assert.equal(fresh.current().mode,'line');
 const again=projectSession(storage);again.open('word');
 assert.equal(again.current().mode,'word');assert.deepEqual(again.current().lines,before)
});
test('stale Line tab cannot overwrite newer Word timings on playback, editing, or reopening',()=>{
 const storage=projectStore(),s=projectSession(storage);
 s.open('word');s.switchMode('line');
 const other=projectSession(storage);other.open('word');other.switchMode('word');
 other.change(()=>other.current().lines[0].words[1].t=1234);
 const latest=storage['vc:song:word'];
 s.save(false,false);assert.equal(s.save(true),false);
 s.open('line');s.open('word');
 assert.equal(s.current().mode,'word');assert.equal(s.current().lines[0].words[1].t,1234);
 assert.equal(storage['vc:song:word'],latest)
});
