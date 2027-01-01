const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const source=name=>fs.readFileSync(path.join(__dirname,'../dist',name+'.js'),'utf8');
const app=source('app');
const section=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)));
test('shortcut labels follow the platform with a dual fallback',()=>{
 const detect=new Function(section('function shortcutModifiers','const modifiers=')+'return shortcutModifiers')();
 assert.deepEqual(detect({platform:'MacIntel'}),['Meta']);
 assert.deepEqual(detect({platform:'Win32'}),['Control']);
 assert.deepEqual(detect({}),['Control','Meta'])
});
for(const mode of ['line','word'])test('step back across lines and undo in '+mode+' mode',()=>{
 const edit=new Function('mode',source('formats')+'\n'+
 section('function snapshot','function clampCursor')+
 section('function target','function switchMode')+ `
 const p={mode,cur:[1,0],lines:[line('one two',100,900,[word('one ',100,400),word('two',400,900,false,false,850)]),line('next',1000)]};
 const audioReady=false,wordMode=()=>mode==='word',draw=()=>{},save=()=>{},toast=()=>{};
 let timingManually=false,undo=[],redo=[];
 return {p,sync,undo:()=>historyMove(undo,redo)}`)(mode);
 const original=JSON.stringify(edit.p);
 edit.sync(-1);
 const l=edit.p.lines[0];
 assert.deepEqual(edit.p.cur,[0,mode==='word'?1:0]);
 assert.equal(l.words[1].t,null);
 assert.equal(l.words[1].end,null);
 assert.equal(l.words[1].manualEnd,undefined);
 assert.equal(l.words[0].end,mode==='word'?400:null);
 assert.equal(l.t,mode==='word'?100:null);
 edit.undo();
 assert.equal(JSON.stringify(edit.p),original)
});
test('split switch defaults on and remembers visibility across reloads',()=>{
 let saved,checked,draws=0;
 function open(){
  const handlers={};
  const read=(key,fallback)=>saved??fallback,write=(key,value)=>{saved=value};
  const $=()=>({setAttribute:(key,value)=>{checked=value}});
  const click=(id,fn)=>handlers[id]=fn;
  new Function('read','write','draw','$','click',
   'let showCountdown=true,showBreaks=true,minimumBreak=5,breakDurations=[2,3,4,5,10];const theme="dark",gradient=true,modal=()=>{},icon=()=>"",button=()=>"";'+
   section('let showSplits','function licenses')+'themeDialog()')(read,write,()=>draws++,$,click);
  return handlers.splitMarkers
 }
 const toggle=open();
 assert.deepEqual([draws,checked],[0,'true']);
 toggle();
 assert.deepEqual([draws,checked,saved],[1,'false',false]);
 const again=open();
 assert.deepEqual([draws,checked],[1,'false']);
 again();
 assert.deepEqual([draws,checked,saved],[2,'true',true])
});
test('Appearance stays open and moves both checkmarks in place',()=>{
 const handlers={},buttons={},check={},tick={};
 const $=id=>buttons[id]??={classList:{remove(){},add(){}},append(node){this.lastElementChild=node},setAttribute(){}};
 $('dark').lastElementChild=check;$('gradient').lastElementChild=tick;
 new Function('$','click',`let theme='dark',gradient=true,showSplits=true,showCountdown=true,showBreaks=true,minimumBreak=5,breakDurations=[2,3,4,5,10];
 const modal=()=>{},button=iconStub,icon=iconStub,applySplitVisibility=()=>{},write=()=>{},draw=()=>{},paint=()=>{};
 function iconStub(){return ''}
 `+section('function themeDialog','function licenses')+'themeDialog()')($,(id,fn)=>handlers[id]=fn);
 handlers.light();handlers.block();handlers.splitMarkers();handlers.system();handlers.gradient();
 assert.equal($('system').lastElementChild,check);
 assert.equal($('gradient').lastElementChild,tick)
});
test('popups pivot toward the trigger above, below and during drawer motion',()=>{
 const bounds=new Function(section('function menuBounds','function menu(')+'return menuBounds')();
 const card={left:350,width:300,top:10,bottom:60};
 assert.deepEqual(bounds(card,200,250,'center',1000,800),{x:400,y:66,origin:'100px top'});
 const more={left:900,width:40,top:600,bottom:640};
 assert.deepEqual(bounds(more,200,320,'right',1000,800),{x:740,y:274,origin:'180px bottom'});
 const mobile={...card,left:18};
 assert.deepEqual(bounds({...mobile,left:-62},200,250,'auto',390,800,-80),
  bounds(mobile,200,250,'auto',390,800));
 assert.equal(bounds({...card,left:0,width:60},200,250,'center',390,800).origin,'21px top')
});
test('dialog actions stay synchronous and replacement steps honor reduced motion',()=>{
 let motion=false,animations=0;
 const dlg={showModal(){this.open=true},close(){this.open=false},animate(){animations++}};
 const {modal,closeDialog}=new Function('dlg','matchMedia',`
 const cloud={cancel(){}},audio={pause(){throw Error('Dialog paused playback')}},esc=s=>s,icon=esc,closePop=()=>{},click=()=>{},$=()=>null;
 `+section('function closeDialog','function confirmAction')+'return {modal,closeDialog}')(dlg,()=>({matches:motion}));
 modal('One','');modal('Two','');assert.equal(animations,0);
 motion=true;modal('Three','');assert.equal(animations,1);
 closeDialog();assert.equal(dlg.open,false);
 modal('Four','');assert.equal(dlg.open,true)
});
test('autosave notices follow the project and audio actions',()=>{
 const p={audio:'old'},handlers={},picked=[];
 let html;
 const forms=new Function('p','modal','click','pickAudio',`
 const symbols={};
 `+source('cloud')+`
 const home={},projects={},$=()=>({value:''}),normalize=s=>s,esc=s=>s,icon=name=>name;
 `+section('const button=', 'function toast(')+section('function autosaveNote','function pickAudio')+
 'return {songForm,savedSongs,audioChooser}')(p,(_,body)=>{html=body},(id,fn)=>handlers[id]=fn,(...args)=>picked.push(args));
 forms.songForm();
 assert.match(html,/Create project.*published_with_changes<em>Autosaves in this browser<\/em><\/p><hr>/);
 forms.songForm(true);assert.doesNotMatch(html,/autosaveNote/);
 forms.savedSongs();assert.match(html,/<hr>.*Autosaves in this browser<\/em><\/p>.*New project.*Upload project.*Cloud projects<\/button>$/);
 forms.audioChooser();
 assert.match(html,/wide primary.*replace_audioUse with these lyrics.*<hr>.*wide outlined.*audio_fileOpen as a new project.*Autosaves in this browser/);
 handlers.fileAttach();handlers.fileOpen();
 delete p.audio;forms.audioChooser(true);
 assert.match(html,/playback controls.*wide primary.*audio_fileOpen audio file.*Autosaves in this browser/);
 assert.doesNotMatch(html,/id="fileOpen"/);
 handlers.fileAttach();
 assert.deepEqual(picked,[[true],[false,true],[true]]);
});
test('a different recording with matching tags only replaces audio after confirmation',async()=>{
 const p={id:'one',title:'Track',artist:'Band',audio:'old',lines:[{t:1500,text:'Text'}]};
 let active,confirmation,ready;const messages=[];
 const accept=new Function('p','activate','confirmAction','crypto','toast',`
 const projects={one:p},tags=()=>({title:p.title,artist:p.artist}),audio={pause(){}},
 closeDialog=()=>{},storage=async()=>{};
 `+section('function normalize','function activate')+section('function blank','function autosaveNote')+
 section('async function acceptAudio','async function loadTrack')+'return acceptAudio')(p,(song,data,cb)=>{active=song;ready=cb},
 (_,message,label,use)=>{confirmation={message,use}},require('node:crypto').webcrypto,msg=>messages.push(msg));
 const file={arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer};
 await accept(file,false,true);
 assert.equal(active.title,'Track (2)');assert.equal(p.audio,'old');assert.equal(confirmation,undefined);
 messages.length=0;
 await accept(file,true);
 assert.deepEqual(messages,[]);
 assert.match(confirmation.message,/You can't undo this\. Keep a copy of the current audio on your device if you want to preserve it\./);
 assert.equal(p.audio,'old');
 await confirmation.use();
 assert.deepEqual(messages,[]);ready();assert.deepEqual(messages,['Audio loaded']);
 assert.equal(active,p);assert.notEqual(p.audio,'old');assert.deepEqual(p.lines,[{t:1500,text:'Text'}])
});
test('identical audio creates independent blank or timed projects and is retained until unused',async()=>{
 const crypto=require('node:crypto'),bytes=Buffer.from('recording');
 const hash=crypto.createHash('sha256').update(bytes).digest('hex');
 const owner={id:'one',title:'Song',artist:'Band',audio:hash,mode:'word',cur:[0,1],
  lines:[{text:'Hello',t:1,words:[{t:1,end:50},{t:50,manualEnd:120,joined:true}]}]};
 const projects={first:{...owner,lines:[],title:'Song (2)'},one:owner};
 const deleted=[];
 const api=new Function('p','projects','storage','crypto',`
 const tags=()=>({title:'Song',artist:'Band'}),audio={pause(){}},closeDialog=()=>{},toast=()=>{};
 let active;
 function activate(song){active=song;projects[song.id]=song}
 `+section('function normalize','function activate')+section('function blank','function autosaveNote')+
 section('async function acceptAudio','async function loadTrack')+
 'return {acceptAudio,releaseAudio,current:()=>active}')(owner,projects,async(op,h)=>{if(op==='delete')deleted.push(h)},crypto.webcrypto);
 const file={arrayBuffer:async()=>bytes};
 await api.acceptAudio(file,false);
 const fresh=api.current();
 assert.equal(fresh.title,'Song (3)');assert.deepEqual(fresh.lines,[]);
 await api.acceptAudio(file,false,true);
 const copy=api.current();
 assert.equal(copy.title,'Song (4)');assert.equal(copy.mode,'word');
 assert.deepEqual(copy.lines,owner.lines);assert.notEqual(copy.id,fresh.id);
 copy.lines[0].words[1].manualEnd=999;
 assert.equal(owner.lines[0].words[1].manualEnd,120);
 delete projects.one;api.releaseAudio(hash);assert.deepEqual(deleted,[]);
 delete projects.first;delete projects[fresh.id];delete projects[copy.id];
 api.releaseAudio(hash);assert.deepEqual(deleted,[hash])
});
test('modal audio ramps once across a drawer handoff and restores on dismissal',()=>{
 const dlg={open:false},drawer={open:false},audio={volume:.6},levels=[],cutoffs=[];
 const node=values=>({connect(){},setTargetAtTime(v){values.push(v)}});
 let sources=0;
 class AudioContext{
  state='running';sampleRate=48000;currentTime=0;
  createGain(){return {connect(){},gain:node(levels)}}
  createBiquadFilter(){return {connect(){},frequency:node(cutoffs),Q:{}}}
  createMediaElementSource(){sources++;return node([])}
 }
 const api=new Function('window','audio','drawer','dlg',section('let output;','function playAudio')+
 'return {prepareAudio,updateModalAudio}')({AudioContext},audio,drawer,dlg);
 api.prepareAudio();api.prepareAudio();
 drawer.open=true;api.updateModalAudio();
 assert.deepEqual(levels,[]);assert.deepEqual(cutoffs,[]);
 drawer.open=false;dlg.open=true;api.updateModalAudio();
 dlg.open=false;api.updateModalAudio();
 assert.equal(sources,1);assert.equal(audio.volume,.6);
 assert.deepEqual(levels,[.7,1]);assert.deepEqual(cutoffs,[7000,24000])
});
test('transport fades coalesce skips and handle pause, resume and paused seeks',()=>{
 const levels=[],timers=new Set();
 const audio={paused:false,currentTime:1,readyState:4,pause(){this.paused=true},play(){this.paused=false;return Promise.resolve()}};
 const api=new Function('audio','levels','setTimeout','clearTimeout',`
 let timingManually=false,audioReady=true,previewTime=null,pendingTime=null;
 const duration=()=>30000,updatePlayer=()=>{};
 `+section('function seek(t','function playAudio')+
 section('function playAudio','function setRate')+`
 output={context:{state:'running',currentTime:0},transport:{gain:{cancelScheduledValues(){},setTargetAtTime(v){levels.push(v)}}}};
 return {seek,togglePlay,fadeInWhenReady}
 `)(audio,levels,fn=>{timers.add(fn);return fn},fn=>timers.delete(fn));
 function flush(){for(const fn of timers)fn();timers.clear()}
 api.seek(5000);api.seek(8500);
 assert.equal(audio.currentTime,1);assert.equal(timers.size,1);assert.equal(levels.at(-1),0);
 flush();assert.equal(audio.currentTime,8.5);assert.equal(levels.at(-1),1);
 api.togglePlay();assert.equal(levels.at(-1),0);assert.equal(audio.paused,false);
 flush();assert(audio.paused);
 api.seek(2500);assert.equal(audio.currentTime,2.5);assert(audio.paused);
 api.togglePlay();api.fadeInWhenReady();assert.equal(levels.at(-1),1);
 api.togglePlay();api.togglePlay();flush();assert(!audio.paused);
 audio.seeking=true;api.seek(500);flush();assert.equal(levels.at(-1),0);
 audio.seeking=false;api.fadeInWhenReady();assert.equal(levels.at(-1),1)
});
for(const mode of ['line','word'])test('back sync seeks before clearing in '+mode+' mode',()=>{
 const back=new Function('mode','start',source('formats')+'\n'+section('function target','function switchMode')+`
 const p={mode,cur:[1,0],lines:[line('one two',mode==='line'?start:100,null,[word('one ',mode==='line'?start:100),word('two',start)]),line('next',9000)]};
 const wordMode=()=>mode==='word',audioReady=true,duration=()=>10000,change=fn=>fn(),calls=[];
 let timingManually=false;
 function seek(ms,scroll){calls.push([ms,scroll,target(...neighbor(-1)).t])}
 sync(-1);
 return [calls,target().t]`);
 for(const t of [0,1300,2000,6123])assert.deepEqual(back(mode,t),[[[Math.max(0,t-2000),false,t]],null]);
 for(const t of [null,-1,10000,NaN])assert.deepEqual(back(mode,t),[[],null])
});
for(const gradient of [true,false])test('manual breaks stay with the preceding syllable, gradient='+gradient,()=>{
 const render=new Function('gradient','showSplits','wm',source('formats')+
  section('function lyricHTML','const splitLayout')+
  `const l=line('one ex|am|ple here');return [lyricHTML(l.words,wm,2),editText(l)]`);
 for(const wm of [true,false]){
  const [visible]=render(gradient,true,wm);
  const [hidden,original]=render(gradient,false,wm);
  assert.equal(original,'one ex|am|ple here');
  assert.equal(visible.replace(/<span class="join"[^>]*><\/span><\/span><wbr>/g,'|').replace(/<[^>]+>/g,''),original);
  assert.doesNotMatch(hidden,/class="join"/);
  if(wm){
   assert.equal(hidden.match(/class="splitPoint"/g).length,2);
   assert.equal(hidden.match(/data-j=/g).length,5)
  }else assert.equal(hidden.replace(/<[^>]+>/g,''),'one ex&shy;am&shy;ple here')
 }
});
test('word hyphens follow actual wrapping and disappear when a line widens',()=>{
 const mark=new Function(section('function markWrappedSplits','const splitLayout')+'return markWrappedSplits')();
 const flags=[];
 const points=[0,1].map(i=>({offsetTop:10,offsetHeight:25,
  nextElementSibling:{offsetTop:i?34:10,offsetHeight:24},
  classList:{toggle:(name,value)=>{assert.equal(name,'wrapped');flags[i]=value}}}));
 mark(points);assert.deepEqual(flags,[false,true]);
 points[1].nextElementSibling.offsetTop=10;
 mark(points);assert.deepEqual(flags,[false,false])
});
test('View keeps word highlighting and precision for seeking while hiding edit hints and milliseconds',()=>{
 const render=new Function('p',source('formats')+'\n'+
  section('function lyricHTML','const splitLayout')+section('function playerTime','function updatePlayer')+`
 const gradient=true,showSplits=true;
 return [lyricHTML(line('ex|ample').words,true,-1,p.viewOnly),playerTime(65999)]`);
 const [view,elapsed]=render({viewOnly:true});
 assert.equal(elapsed,'01:05');
 assert.equal(view.match(/class="ink"/g).length,2);
 assert.doesNotMatch(view,/title=|class="join"|chosen/);
 const [edit,exact]=render({viewOnly:false});
 assert.match(edit,/class="join"/);
 assert.equal(exact,'01:05.999')
});
for(const wm of [false,true])for(const gradient of [false,true]){
 test('View formats balanced parentheses without changing cues, word='+wm+', gradient='+gradient,()=>{
  const render=new Function('wm','gradient',source('formats')+'\n'+section('function lyricHTML','const splitLayout')+`
   const showSplits=true;
   return (txt,view=true)=>lyricHTML(line(txt).words,wm,-1,view)`)(wm,gradient);
  const compact=html=>html.replaceAll('<em class="ink">','<em>').replace(/<\/?span[^>]*>/g,'').replaceAll('</em><em>','');
  assert.equal(compact(render('Start (one two), end')),'Start <em>(one</em> <em>two)</em>, end');
  assert.equal(compact(render('(one (two) three)')),'<em>one</em> <em>(two)</em> <em>three</em>');
  assert.equal(compact(render('(one) (two)')),'<em>(one)</em> <em>(two)</em>');
  assert.equal(compact(render('a(b)c(d)e')),'a<em>(b)</em>c<em>(d)</em>e');
  assert.equal(compact(render(') unmatched (')),') unmatched (');
  assert.equal(compact(render('(one two)',false)),'(one two)');
  assert.equal(compact(render('(<test>)')),'<em>&lt;test&gt;</em>');
  if(wm)assert.equal(render('(ex|ample here)').match(/data-j=/g).length,3);
  if(wm&&gradient){
   const words=render('(off my shelf)');
   assert.equal(words.match(/<em class="ink">/g).length,3);
   assert.doesNotMatch(words,/<span class="ink"><em>/)
  }
 })
}
test('break countdown defaults on and persists separately from split markers',()=>{
 const prefs={},handlers={};
 function open(){
  const render=new Function('read','write','click',`
   let theme='dark',gradient=true,html;
   const modal=(_,content)=>html=content,button=()=>'',icon=()=>'',applySplitVisibility=()=>{};
   const $=()=>({setAttribute(){}}),paintBreaks=()=>{},position=()=>0;
  `+section('let showCountdown','function lyricBreaks')+section('function themeDialog','function licenses')+
  'themeDialog();return html');
  return render((k,d)=>prefs[k]??d,(k,v)=>prefs[k]=v,(id,fn)=>handlers[id]=fn)
 }
 assert.match(open(),/id="countdownSetting"[^>]+aria-checked="true"/);
 handlers.countdownSetting();
 assert.deepEqual(prefs,{showCountdown:false});
 assert.match(open(),/id="countdownSetting"[^>]+aria-checked="false"/);
 handlers.countdownSetting();
 assert.equal(prefs.showCountdown,true)
})
test('dismissal reverses from the current frame and waits for the backdrop',async()=>{
 const dismiss=new Function(section('function dismissPanel','function showPanel')+'return dismissPanel')();
 const done=Promise.withResolvers();
 const animations=['panelMove','panelFade','panelShade'].map((animationName,i)=>({
  animationName,currentTime:94,reverse(){this.reversed=true},finished:i===2?done.promise:Promise.resolve()
 }));
 const panel={open:true,getAnimations:()=>animations,close(){this.open=false}};
 dismiss(panel);
 await new Promise(setImmediate);
 assert.ok(panel.open&&panel.inert);
 assert.ok(animations.every(a=>a.reversed&&a.currentTime===94));
 done.resolve();await new Promise(setImmediate);
 assert.ok(!panel.open&&!panel.inert);
 panel.open=true;animations.length=0;dismiss(panel);
 assert.equal(panel.open,false)
});

test('instrumental break preferences persist and include the exact minimum',()=>{
 const prefs={};
 function open(){
  const fields={},handlers={};
  const $=id=>fields[id]??={setAttribute(k,v){this[k]=v}};
  const render=new Function('read','write','$','click',`
   let theme='dark',gradient=true,html;
   const modal=(_,content)=>html=content,button=()=>'',icon=()=>'',applySplitVisibility=()=>{},draw=()=>{};
  `+section('let showCountdown','function buildBreaks')+section('function themeDialog','function licenses')+
  'themeDialog();return {html,has:t=>lyricBreaks([{t}]).length>0}');
  const api=render((k,d)=>prefs[k]??d,(k,v)=>prefs[k]=v,$,(id,fn)=>handlers[id]=fn);
  return {...api,picker:$('minimumBreak'),toggle:handlers.breakSetting}
 }
 const app=open();
 assert.match(app.html,/Show instrumental breaks/);
 assert.match(app.html,/value="5" selected/);
 assert.deepEqual([...app.html.matchAll(/<option value="(\d+)"/g)].map(m=>+m[1]),[2,3,4,5,10]);
 for(const n of [2,3,4,5,10]){
  app.picker.value=String(n);app.picker.onchange();
  assert.equal(app.has(n*1000-1),false);
  assert.equal(app.has(n*1000),true);
  assert.equal(open().has(n*1000-1),false);
  assert.equal(open().has(n*1000),true)
 }
 app.toggle();
 assert.equal(app.picker.disabled,true);
 assert.equal(open().has(20000),false);
 app.toggle();
 assert.equal(app.picker.disabled,false);
 assert.match(open().html,/value="10" selected/)
});
test('Back closes Help over Appearance before leaving the settings',()=>{
 const dlg={open:true},drawer={},helpOverlay={},states=[null],window={addEventListener(_,fn){this.back=fn}};
 const history={get state(){return states.at(-1)},pushState(s){states.push(s)},back(){states.pop();window.back({state:this.state})}};
 const sync=new Function('window','history','dlg','drawer','helpOverlay',`
  const $=()=>({});
  history.go=()=>history.back();
  const MutationObserver=class{observe(){}},closeHelp=()=>helpOverlay.open=false,closeDialog=()=>dlg.open=false;
 `+section('let removingStep','window.addEventListener(\'pageshow\'')+'return syncDialogHistory')(window,history,dlg,drawer,helpOverlay);
 sync();helpOverlay.open=true;sync();
 assert.equal(states.length,3);
 history.back();assert.equal(helpOverlay.open,false);assert.equal(dlg.open,true);
 helpOverlay.open=true;sync();helpOverlay.inert=true;sync();
 assert.equal(states.length,2);assert.equal(dlg.open,true);
 history.back();assert.equal(dlg.open,false);assert.equal(states.length,1)
});

test('Help samples share the largest fitting size and grow back on resize',()=>{
 const fit=new Function('getComputedStyle',section('function fitExamples','const helpResize')+'return fitExamples')(()=>({fontSize:'24px'}));
 let width=240;
 const first={style:{removeProperty(){this.fontSize=''}}},second={style:{}};
 const font=()=>parseFloat(first.style.fontSize)||24;
 first.firstElementChild={getBoundingClientRect:()=>({width}),firstElementChild:{getBoundingClientRect:()=>({width:font()*16})}};
 for(width of [240,305,490,205,530]){
  fit({open:true,querySelectorAll:()=>[first,second]});
  assert.equal(first.style.fontSize,second.style.fontSize);
  assert.ok(font()*16<=width);
  assert.ok(Math.min(24,width/16)-font()<.05)
 }
});
test('stacked toasts dismiss independently by tap, swipe or five-second timer',()=>{
 const timers=new Map(),children=[],stack={children,append:item=>children.push(item)};
 const document={createElement:()=>({setAttribute(){},setPointerCapture(){},remove(){children.splice(children.indexOf(this),1)}})};
 const show=new Function('document','$','setTimeout','clearTimeout',`
 const matchMedia=()=>({matches:false}),esc=s=>s,icon=()=>'';`+
 section('function toast(','function message(')+'return toast')(document,()=>stack,(fn,ms)=>{timers.set(fn,ms);return fn},fn=>timers.delete(fn));
 show('first');show('second');show('third');
 const [first,second,third]=children;
 assert.deepEqual([...timers.values()],[5000,5000,5000]);
 second.onclick();
 first.onpointerdown({pointerId:1,isPrimary:true,button:0,clientX:0,clientY:0});
 first.onpointerup({pointerId:1,clientX:30,clientY:0});
 assert.deepEqual(children,[third]);assert.equal(timers.size,1);
 timers.keys().next().value();
 assert.equal(children.length,0)
});
test('viewer indents only lines entirely covered by balanced parentheses',()=>{
 const isBacking=new Function(section('function parentheticalText','// Independently scaled')+
  'return text=>!!parentheticalText([{text}])?.fullyItalic')();
 for(const text of ['(one two)','(one) (two)',' (one (two)) '])assert.equal(isBacking(text),true);
 for(const text of ['main (echo)','(echo) main','(one) main (two)','(unfinished','plain'])assert.equal(isBacking(text),false)
});
test('viewer wave eases both ways, reverses without jumping and respects reduced motion',()=>{
 const height=new Function(section('let waveLevel','function renderProgress')+'return waveHeight')();
 assert.equal(height(true,100),0);
 assert.equal(height(true,230),.5);
 assert.equal(height(false,230),.5);
 assert.equal(height(false,360),.25);
 assert.equal(height(false,490),0);
 assert.equal(height(true,500),0);
 assert.equal(height(true,760),1);
 assert.equal(height(false,770,true),0)
});
test('a typed hyphen on either side of a split replaces the automatic hyphen',()=>{
 const render=new Function('text','wm','gradient','view','showSplits',source('formats')+
 section('function lyricHTML','const splitLayout')+'return lyricHTML(line(text).words,wm,-1,view)');
 for(const wm of [true,false])for(const gradient of [true,false])for(const view of [true,false]){
  for(const text of ['re-|enter','re|-enter']){
   const html=render(text,wm,gradient,view,false);
   assert.doesNotMatch(html,/splitPoint|&shy;/);
   assert.match(html,/<wbr>/);
   assert.equal(html.replace(/<[^>]+>/g,''),'re-enter');
   assert.match(render(text,wm,gradient,false,true),/class="join"/)
  }
 }
});
