'use strict';
const $=id=>document.getElementById(id),audio=$('audio'),list=$('list'),dlg=$('dialog'),pop=$('pop');
// Upright rocket with a circular window and exhaust.
symbols.rocket='M480-909Q500-909 516-893Q700-718 700-478L824-337Q840-319 840-296V-153Q840-110 800-110Q786-110 771-120L636-210H324L189-120Q174-110 160-110Q120-110 120-153V-296Q120-319 136-337L260-478Q260-718 444-893Q460-909 480-909ZM480-798Q340-650 340-470V-290H620V-470Q620-650 480-798ZM200-280V-227L260-267V-356ZM760-280L700-356V-267L760-227ZM480-575A68 68 0 1 1 480-439A68 68 0 1 1 480-575ZM383-161H577Q566-84 480-28Q394-84 383-161Z';
// Published with changes: two circular arrows framing a check.
symbols.published_with_changes='M440-834A356 356 0 0 0 124-480Q124-339 221-236L144-159H360V-375L278-293A276 276 0 0 1 440-753ZM520-126A356 356 0 0 0 836-480Q836-621 739-724L816-801H600V-585L682-667A276 276 0 0 1 520-207ZM425-326L285-466L341-522L425-438L621-634L677-578Z';
symbols.midnight='M456-870A390 390 0 1 0 870-456A320 320 0 0 1 456-870ZM704-880L739-779L840-744L739-709L704-608L669-709L568-744L669-779Z';
function icon(name){
 return '<svg viewBox="0 -960 960 960" aria-hidden="true" focusable="false" fill="currentColor"><path d="'+symbols[name]+'"/></svg>'
}
document.querySelectorAll('[data-i]').forEach(n=>{if(n.title&&!n.textContent)n.setAttribute('aria-label',n.title);n.innerHTML=icon(n.dataset.i)+n.innerHTML});
const click=(id,fn)=>$(id).onclick=fn;
const button=(id,txt,ic='',cls='')=>'<button id="'+id+'" class="'+cls+'">'+(ic?icon(ic):'')+txt+'</button>';
const primary=(id,txt,ic='',destructive=false)=>button(id,txt,ic,destructive?'primary destructive':'primary');
const actions=(html,back='Cancel')=>'<div class="error" id="err" role="alert"></div><div class="buttons">'+button('cancel',back)+html+'</div>';
function modeLabel(name){
 const symbol={Edit:'edit',View:'headphones',Line:'format_align_left',Word:'match_word'}[name.split(' ')[0]];
 return '<span class="modeLabel">'+icon(symbol)+name+'</span>'
}
function toast(msg){
 const stack=$('toast'),item=document.createElement('button');
 item.className='notice';
 item.type='button';
 item.innerHTML='<span>'+esc(msg).replace('Edit mode',()=>modeLabel('Edit mode'))+'</span>'+icon('close');
 item.setAttribute('aria-label',msg+' — Dismiss');
 const motion=matchMedia('(prefers-reduced-motion: no-preference)').matches;
 function shift(distance){
  if(!motion)return;
  for(const other of stack.children){
   if(other!==item)other.animate([{translate:'0 '+distance+'px'},{translate:'0 0'}],
    {duration:310,easing:'cubic-bezier(.16,1,.3,1)'})
  }
 }
 stack.append(item);
 shift(item.offsetHeight+8);
 if(motion)item.animate([{transform:'translateY(calc(100% + 12px))',opacity:0},{transform:'none',opacity:1}],
  {duration:320,easing:'cubic-bezier(.16,1,.3,1)'});
 const timer=setTimeout(()=>dismiss(),5000);
 function dismiss(x=0,y=0){
  if(item.inert)return;
  item.inert=true;
  clearTimeout(timer);
  const remove=()=>{shift(-item.offsetHeight-8);item.remove()};
  if(!motion)return remove();
  const swipe=Math.hypot(x,y)>18;
  const end=swipe?'translate('+x+'px,'+y+'px)':'translateY(10px)';
  item.animate([{opacity:1},{opacity:0,transform:end}],{duration:150,easing:'ease-out'}).finished.then(remove,remove)
 }
 item.onclick=()=>dismiss();
 let start;
 item.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  item.setPointerCapture(e.pointerId);start=e
 };
 item.onpointercancel=()=>{start=null};
 item.onpointerup=e=>{
  if(start?.pointerId!==e.pointerId)return;
  const x=e.clientX-start.clientX,y=e.clientY-start.clientY;
  start=null;
  if(Math.hypot(x,y)>18)dismiss(x,y)
 }
}
function message(str){if(dlg.open&&!dlg.inert&&$('err'))$('err').textContent=str;else toast(str)}
function closePop(){
 pop.inert=true;pop.hidden=true;
 if(pop.anchor===$('song'))$('song').setAttribute('aria-expanded','false')
}
function closeDialog(){
 if(dlg.open&&!dlg.inert&&dlg.querySelector?.('#timeStudio')?.confirmDiscard?.())return;
 finishDialog()
}
function finishDialog(){cloud.cancel();dismissPanel(dlg);closePop()}
function dismissPanel(panel,afterClose){
 if(!panel.open||panel.inert)return;
 const motion=panel.getAnimations?.({subtree:true}).filter(a=>a.animationName?.startsWith('panel'))||[];
 if(!motion.length){panel.close();afterClose?.();return}
 panel.inert=true;
 const token=panel.dismissal={};
 const time=motion.find(a=>a.animationName!=='panelGroup')?.currentTime||0;
 for(const a of motion){
  a.reverse();
  // Hold earlier drawer groups still until their part of the reversal.
  a.currentTime=time
 }
 Promise.allSettled(motion.map(a=>a.finished)).then(()=>{
  if(panel.dismissal!==token)return;
  panel.close();
  panel.inert=false;
  delete panel.dismissal
  afterClose?.()
 })
}
function showPanel(panel){
 if(panel.dismissal){
  delete panel.dismissal;
  panel.inert=false;
  for(const a of panel.getAnimations({subtree:true}))if(a.playbackRate<0||a.animationName?.startsWith('panel')){
   a.playbackRate=1;a.play()
  }
 }else if(!panel.open)panel.showModal()
}
function modal(title,html,headerAction=''){
 closePop();
 dlg.innerHTML='<div class="panelrow"><h2 id="heading">'+esc(title)+'</h2>'+headerAction+'<button id="x" aria-label="Close">'+icon('close')+'</button></div>'+html;
 click('x',closeDialog);if($('cancel'))click('cancel',closeDialog);
 if(!dlg.open||dlg.dismissal)showPanel(dlg);
 else if(matchMedia('(prefers-reduced-motion: no-preference)').matches){
  // A new step in an open dialog keeps its backdrop and focus context.
  dlg.animate([{opacity:.7,transform:'translateY(5px)'},{opacity:1,transform:'none'}],
   {duration:150,easing:'ease-out'})
 }
 dlg.scrollTop=0
}
function confirmAction(title,msg,label,fn,{destructive=false}={}){
 modal(title,'<p>'+esc(msg)+'</p>'+actions(primary('confirm',label,'',destructive)));
 click('confirm',()=>{closeDialog();fn()})
}
function menuBounds(r,w,h,align,width,height,drawerX=0){
 // Account for the drawer still sliding when its song card is tapped.
 const triggerX=r.left-drawerX;
 const above=r.bottom+h+14>height;
 const right=align==='right'||(align==='auto'&&triggerX+w>width);
 const center=triggerX+r.width/2;
 const left=align==='center'?center-w/2:right?triggerX+r.width-w:triggerX;
 const x=Math.max(9,Math.min(width-w-9,left));
 const y=Math.max(9,Math.min(height-h-9,above?r.top-h-6:r.bottom+6));
 // Keep the pivot pointed at the trigger even near a viewport edge.
 const pivot=Math.max(0,Math.min(w,center-x));
 return {x,y,origin:pivot+'px '+(above?'bottom':'top')}
}
function menu(el,options){
 pop.classList.toggle("speedMenu",el===$("speed"));
 if(!pop.hidden&&pop.anchor===el)return closePop();
 const song=el===$('song'), desktopMenu=!compact.matches&&(song||el.matches('.more'));
 pop.classList.toggle('editorMenu',desktopMenu);
 pop.anchor=el;
 if(el===$('song'))el.setAttribute('aria-expanded','true');
 const parent=drawer.open?drawer:document.body;
 if(pop.parentNode!==parent)parent.append(pop);
 pop.innerHTML=options.map((o,i)=>o?button('opt'+i,esc(o[0]),o[1],o[3]||''):'<hr>').join('');
 options.forEach((o,i)=>{if(o)click('opt'+i,()=>{closeDrawer();o[2]()})});
 pop.inert=false;pop.hidden=false;const r=el.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
 const bounds=menuBounds(r,w,h,desktopMenu?(song?'center':'right'):'auto',innerWidth,innerHeight,drawer.open?drawer.getBoundingClientRect().left:0);
 pop.style.left=bounds.x+'px';
 pop.style.top=bounds.y+'px';
 pop.style.transformOrigin=bounds.origin;
 pop.querySelector('button')?.focus({preventScroll:true})
}
document.addEventListener('pointerdown',e=>{if(!pop.contains(e.target)&&!pop.anchor?.contains(e.target))closePop()});
window.addEventListener('resize',closePop);list.onscroll=()=>{if(!drawer.open)closePop()};
function read(key,def=null){try{return JSON.parse(localStorage.getItem('vc:'+key))??def}catch{return def}}
function write(key,data){try{localStorage.setItem('vc:'+key,JSON.stringify(data));return true}catch{return false}}
const demo=()=>({
 id:crypto.randomUUID(),title:'Tidal Light',artist:'Mira Vale',demo:true,mode:'line',pos:15980,cur:[3,0],
 lines:plain(`We left our shoes beside the road
And walked until the pavement broke
The moon was low, the tide was high
You drew a line across the sky
I watched the water take your hand
And write our names into the sand
Stay a little longer in the tidal light
Let the ocean keep us here tonight
Every wave is pulling us closer
Every star is falling into view
The morning train went rolling by
A silver thread against the sky
You said the night was ours to keep
We counted headlights in the deep
Stay a little longer in the tidal light
Let the ocean keep us here tonight
Every wave is pulling us closer
Every star is falling into view
When the last blue fades to white
Meet me in the tidal light`).map((l,i)=>i<3?line(l.text,[3980,7980,11980][i]):l)
});
// Keep songs separate so a timing edit writes only the active project.
function loadSongs(id){
 const songs={};
 try{
 for(const key of id?['vc:song:'+id]:Object.keys(localStorage)){
 if(!key.startsWith('vc:song:'))continue;
 const song=read(key.slice(3));
 if(!song?.id||!Array.isArray(song.lines))continue;
 song.lines=song.lines.map(([txt,t,end,ws,manualEnd])=>{
  const l=line(txt,t,end,ws?.map(w=>word(...w)));
  if(manualEnd!=null)l.manualEnd=manualEnd;
  return l
 });
 if(song.mode!=='word'&&song.mode!=='line'){
  song.mode=song.lines.some(l=>l.words.some((w,j)=>j&&w.t!=null||w.end!=null||w.manualEnd!=null))?'word':'line'
 }
 const resume=read('resume:'+song.id);
 if(resume&&resume.revision===song.revision&&resume.mode===song.mode){
  song.pos=resume.pos;song.cur=resume.cur
 }
 song.viewOnly=read('viewOnly:'+song.id)===true;
 songs[song.id]=song
 }
 }catch{}
 return songs
}
const home={id:null,title:'No project open',artist:'',mode:'line',cur:[0,0],lines:[],pos:0};
let projects=loadSongs(),p=projects[read('current')]||Object.values(projects)[0]||home;
let undo=[],redo=[],checking=false,errors=new Map(),rate=read('speed',1),audioReady=false,loadId=0,url,artURL,bars=null,dbPromise;
const duration=()=>audioReady&&Number.isFinite(audio.duration)?Math.round(audio.duration*1000):0;
let previewTime=null,pendingTime=null;
const position=()=>audioReady?(previewTime??pendingTime??Math.round(audio.currentTime*1000)):p.pos||0;
const wordMode=()=>p.mode==='word';
function save(manual=false,modified=true,modeChanged=false){
 if(p===home)return false;
 p.pos=position();
 // Playback, cursor movement and visibility events never rewrite the lyrics.
 const existing=!!projects[p.id];
 if(existing&&!modified){
  const ok=write('resume:'+p.id,{revision:p.revision,mode:p.mode,pos:p.pos,cur:p.cur})&&
   (!modeChanged||write('viewOnly:'+p.id,!!p.viewOnly));
  if(!ok)toast('Could not save playback preferences.');
  return ok
 }
 const stored=read('song:'+p.id);
 if(existing&&(stored?.revision!==p.revision||stored?.changed!==p.changed)){
  $('status').innerHTML=icon('warning')+'Not saved';
  toast('Project changed elsewhere. Export a .verspin copy before reloading.');
  return false
 }
 // Only an explicit switch or an imported project should write this preference.
 // A background tab saving playback position may still have the old mode.
 const {viewOnly,...song}=p;
 const record=localRecord(song);
 // A full save can also come from Ctrl+S, undo or a cursor-only timing step.
 // Compare the persisted content, ignoring playback and editor preferences.
 const edited=!stored||projectContent(record)!==projectContent(stored);
 record.changed=edited?Date.now():stored.changed;
 record.revision=crypto.randomUUID();
 const storeMode=modeChanged||(!existing&&viewOnly);
 projects[p.id]=p;
 const saved=write('song:'+p.id,record);
 if(saved){p.revision=record.revision;p.changed=record.changed}
 const ok=saved&&write('current',p.id)&&
  (!storeMode||write('viewOnly:'+p.id,!!viewOnly));
 $('status').innerHTML=ok?icon('check_circle')+'Saved locally':icon('warning')+'Save failed';
 if(!ok)toast('Browser storage is unavailable or full. Export a backup.');
 else if(manual)toast('Saved “'+p.title+'” in this browser');
 return ok
}
function projectContent({pos,cur,viewOnly,revision,changed,...content}){
 // Old records omit join flags. Match the whitespace inference in line().
 for(const [,,,words] of content.lines){
  if(words)words.forEach((w,j)=>{
   w[3]??=j>0&&!/\s$/.test(words[j-1][0])&&!/^\s/.test(w[0])
  })
 }
 return JSON.stringify(content)
}
function localRecord(song){
 const packed=song.lines.map(l=>{
  const data=[l.text,l.t,l.end];
  // A Line project can still have a complete Word track. Only omit redundant data.
  if(song.mode==='word'||l.words.some((w,j)=>w.joined||w.bg||w.end!=null||
   w.manualEnd!=null||(j?w.t!=null:w.t!==l.t))){
   data.push(l.words.map(w=>{
    const fields=[w.text,w.t,w.end,w.joined];
    if(w.bg||w.manualEnd!=null)fields.push(!!w.bg);
    if(w.manualEnd!=null)fields.push(w.manualEnd);
    return fields
   }))
  }
  if(l.manualEnd!=null)data[4]=l.manualEnd;
  return data
 });
 return {...song,lines:packed}
}
function snapshot(){return JSON.stringify({mode:p.mode,cur:p.cur,lines:p.lines})}
function change(fn,follow=true,only=null){
 undo.push(snapshot());if(undo.length>80)undo.shift();redo=[];
 // Imported adjacent cues can encode the same boundary twice. If the
 // following start changes, let the planner infer that edge from now on.
 const shared=new Map();
 p.lines.forEach((l,i)=>{
  const next=p.lines[i+1];
  if(!next)return;
  const end=next.t,wordEnd=next.words[0]?.t;
  if((end!=null&&l.end===end)||(wordEnd!=null&&l.words.at(-1)?.end===wordEnd))
   shared.set(l,{end,wordEnd})
 });
 fn();
 if(shared.size)p.lines.forEach((l,i)=>{
  const edge=shared.get(l);
  if(!edge)return;
  const next=p.lines[i+1],last=l.words.at(-1);
  if(l.end===edge.end&&next?.t!==edge.end)l.end=null;
  if(last&&last.end===edge.wordEnd&&next?.words[0]?.t!==edge.wordEnd)last.end=null
 });
 draw(follow,only);save()
}
function historyMove(from,to){
 if(p.viewOnly||!from.length)return;
 to.push(snapshot());Object.assign(p,JSON.parse(from.pop()));draw(true);save()
}
function clampCursor(){
 let i=Math.min(Math.max(0,p.cur[0]),Math.max(0,p.lines.length-1));
 p.cur=[i,wordMode()?Math.min(Math.max(0,p.cur[1]),Math.max(0,(p.lines[i]?.words.length||1)-1)):0]
}
function firstOpen(){
 for(let [i,l] of p.lines.entries()){
 if(!wordMode()&&l.t==null)return [i,0];
 if(wordMode()){const j=l.words.findIndex(w=>w.t==null);if(j>=0)return [i,j]}
 }return [0,0]
}
function target(i=p.cur[0],j=p.cur[1]){return wordMode()?p.lines[i]?.words[j]:p.lines[i]}
function neighbor(dir){
 const [i,j]=p.cur;
 if(wordMode()&&p.lines[i]?.words[j+dir])return [i,j+dir];
 if(p.lines[i+dir])return [i+dir,wordMode()&&dir<0?p.lines[i+dir].words.length-1:0];
 return null
}
function setTime(i,j,t){
 const l=p.lines[i],part=target(i,j);
 if(part.t===t)return;
 if(t==null||t>=part.manualEnd)delete part.manualEnd;
 if(t>=l.manualEnd||j===0&&t==null)delete l.manualEnd;
 if(wordMode()){
  if(t==null&&part===l.words.at(-1)&&l.end===part.end)l.end=null;
  const prev=l.words[j-1];
  // Move a shared edge, but preserve gaps and independent overlapping voices.
  if(prev&&prev.end!=null&&prev.end===part.t&&!!prev.bg===!!part.bg){
   prev.end=t!=null&&t>prev.t?t:null
  }
  part.t=t;
  if(t==null||part.end<=t)part.end=null
 }
 if(!wordMode()||j===0){l.t=t;l.words[0].t=t}
 if(t!=null&&l.end!=null&&t>=l.end)l.end=null;
 if(!wordMode()&&t==null)l.end=null
}
function sync(dir){
 if(p.viewOnly)return;
 if(!p.lines.length)return p.draft?$('draftText').focus():openDrawer();
 if(dir<0){
  const cursor=neighbor(-1);
  if(!cursor)return toast('Already at the start');
  const [i,j]=cursor;
  const start=target(i,j)?.t;
  if(audioReady&&Number.isSafeInteger(start)&&start>=0&&start<duration())seek(Math.max(0,start-2000),false);
  return change(()=>{
   timingManually=true;
   p.cur=cursor;
   if(!wordMode())p.lines[i]=untimed(p.lines[i]);
   else{
    // Keep adjacent words intact even when they shared a boundary.
    const l=p.lines[i],w=l.words[j];
    if(w===l.words.at(-1)&&l.end===w.end)l.end=null;
    w.t=w.end=null;
    delete w.manualEnd;
    if(j===0)l.t=null;
    if(l.words.length===1){l.end=null;delete l.manualEnd}
   }
  },true,[p.cur[0],i])
 }
 if(!audioReady)return audioChooser(true);
 const at=position();
 if(at>=duration())return toast('Seek before the end of the track.');
 change(()=>{
  timingManually=true;
  setTime(...p.cur,at);
  const next=neighbor(1);if(next)p.cur=next;else toast('Last '+p.mode+' synced')
 },true,[p.cur[0]])
}
function switchMode(mode){
 if(p.viewOnly||mode===p.mode)return;
 // Line sync uses the line starts without converting or erasing the word cues.
 change(()=>{
  p.mode=mode;p.cur[1]=0;
  const l=p.lines[p.cur[0]];
  if(mode==='word'&&l?.t!=null&&l.words.length>1)p.cur[1]=1
 })
}
// Playback follows the audio clock without changing the manual edit target.
let gradient=read('highlight','gradient')!=='block';
let filledCount=0, moving=new Set(), playingRows=new Set();
let cues=[],activeCues=[],timingManually=false;
let windowStart=Infinity,windowEnd=-Infinity;
function clearHighlights(){
 for(const {row,element} of activeCues){
  row.classList.remove('playing');
  element.classList.remove('sung');
  element.removeAttribute('aria-current')
 }
 activeCues=[]
}
// Blend a small amount of smoothstep into the linear audio clock.
// The largest displacement is under 2% of a cue, capped at 20 ms.
function sweepFraction(ms,start,end){
 if(ms>=end)return 1;
 if(ms<=start)return 0;
 const x=(ms-start)/(end-start);
 return x+Math.min(.2,200/(end-start))*x*(1-x)*(2*x-1)
}
// Align each italic fragment's dimmer gradient with the cue's continuous sweep.
// Inline backgrounds span the concatenated widths of their wrapped fragments.
function alignAsides(node){
 const parts=node.querySelectorAll('em');
 if(!parts.length)return;
 let width=0;
 const boxes=Array.from(node.getClientRects(),rect=>{
  const start=width;
  width+=rect.width;
  return {rect,start}
 });
 const offsets=Array.from(parts,part=>{
  const r=part.getClientRects()[0];
  if(!r)return 0;
  const box=boxes.find(({rect})=>r.top<rect.bottom&&r.bottom>rect.top);
  return box?box.start+r.left-box.rect.left:0
 });
 node.style.setProperty('--cue-width',width+'px');
 parts.forEach((part,i)=>part.style.setProperty('--cue-offset',offsets[i]+'px'))
}
function paintCue(cue,fraction){
 const node=cue.node;
 if(!node)return;
 const entering=p.viewOnly&&fraction>0&&fraction<1&&!node.classList.contains('sweeping');
 node.classList.toggle('filled',fraction===1);
 node.classList.toggle('sweeping',fraction>0&&fraction<1);
 if(fraction>0&&fraction<1){
  if(entering)alignAsides(node);
  node.style.setProperty('--progress',fraction)
 }
 else node.style.removeProperty('--progress')
}
function followGradient(ms,playing){
 // Touch only crossed starts and currently moving gradients on each frame.
 while(filledCount>0&&cues[filledCount-1].t>ms)paintCue(cues[--filledCount],0);
 while(filledCount<cues.length&&cues[filledCount].t<=ms)paintCue(cues[filledCount++],1);
 const next=new Set();
 if(playing){
  for(let k=filledCount-1;k>=0&&cues[k].through>ms;k--){
   const cue=cues[k];
   if(!cue.node||cue.end<=ms)continue;
   next.add(cue);
   paintCue(cue,sweepFraction(ms,cue.t,cue.end));
   if(!moving.has(cue))cue.node.setAttribute('aria-current','time')
  }
 }
 for(const cue of moving)if(!next.has(cue)){
  cue.node.removeAttribute('aria-current');
  paintCue(cue,ms>=cue.t?1:0)
 }
 // More than one overlapping word may keep the same row highlighted.
 const rows=new Set();
 for(const cue of next)rows.add(cue.row);
 for(const row of playingRows)if(!rows.has(row))row.classList.remove('playing');
 for(const row of rows)if(!playingRows.has(row))row.classList.add('playing');
 playingRows=rows;
 moving=next
}
// Preview decorations live outside the project and the lyric highlight cursor.
let breaks=[],scrollCues=[];
let showCountdown=read('showCountdown',true)!==false;
let showBreaks=read('showBreaks',true)!==false;
const breakDurations=[2,3,4,5,10];
let minimumBreak=read('minimumBreak',5);
if(!breakDurations.includes(minimumBreak))minimumBreak=5;
function lyricBreaks(sorted){
 if(!showBreaks)return [];
 const gaps=[];
 let through=0;
 for(const cue of sorted){
  if(cue.t-through>=minimumBreak*1000)gaps.push({t:through,end:cue.t,before:cue});
  through=Math.max(through,cue.t,cue.end??cue.t)
 }
 return gaps
}
function buildBreaks(){
 for(const gap of breaks)gap.row.remove();
 breaks=[];
 scrollCues=cues;
 if(!p.viewOnly)return;
 const seen=new Set();
 const gaps=lyricBreaks(cues);
 if(!gaps.length)return;
 scrollCues=[];
 let n=0;
 for(const cue of cues){
  const gap=gaps[n];
  if(gap?.before===cue){
   const inline=seen.has(cue.i);
   const row=document.createElement('button');
   row.className=inline?'lyricBreak inlineBreak':'lyricBreak row';
   row.setAttribute('aria-label','Jump to break at '+time(gap.t));
   row.innerHTML='<span class="breakDots"><span></span><span></span><span></span></span><span class="breakReveal"><span class="breakSeconds mono"></span></span>';
   row.onclick=()=>seek(gap.t);
   if(inline){
    const word=cue.node.closest('.word');
    (word.closest('.splitPoint')||word).before(row)
   }else cue.row.before(row);
   breaks.push({row,t:gap.t,end:gap.end});
   scrollCues.push({row,t:gap.t,end:gap.end,i:-(++n)})
  }
  seen.add(cue.i);
  // Separate the two halves of a lyric with a long pause inside it.
  scrollCues.push({...cue,i:cue.i+n*p.lines.length})
 }
}
function updateCountdown(gap,seconds){
 const label=gap.row.lastElementChild.firstElementChild;
 const wasVisible=!!gap.seconds;
 gap.seconds=seconds;
 if(seconds&&wasVisible){
  label.textContent=seconds;
  return
 }
 const outgoing=gap.animation&&!seconds?getComputedStyle(label):null;
 const start=outgoing?{opacity:outgoing.opacity,transform:outgoing.transform}:{opacity:1};
 gap.animation?.cancel();
 gap.animation=null;
 if(!label.animate||reducedMotion.matches||(!seconds&&!wasVisible)){
  label.textContent=seconds;
  return
 }
 // Retain the last digit through the fade. A new seek can interrupt either direction.
 if(seconds)label.textContent=seconds;
 const animation=gap.animation=seconds?
  label.animate([{opacity:0,transform:'translateX(-100%)'},{opacity:1,transform:'translateX(0)'}],
   {duration:170,easing:'cubic-bezier(.2,0,0,1)'}):
  label.animate([start,{opacity:0,transform:start.transform||'none'}],{duration:110,fill:'forwards'});
 animation.onfinish=()=>{
  if(gap.animation!==animation)return;
  if(!gap.seconds)label.textContent='';
  gap.animation=null;
  animation.cancel()
 }
}
function paintBreaks(ms){
 for(const gap of breaks){
  const seconds=showCountdown&&ms>=gap.t&&ms<gap.end?Math.ceil((gap.end-ms)/1000):'';
  if(seconds!==gap.seconds)updateCountdown(gap,seconds);
  const progress=sweepFraction(ms,gap.t,gap.end);
  if(progress===gap.progress)continue;
  gap.progress=progress;
  gap.row.style.setProperty('--break-progress',progress)
 }
}
function rebuildCues(){
 for(const row of playingRows)row.classList.remove('playing');
 playingRows.clear();
 filledCount=0;moving.clear();
 list.classList.toggle('gradient',gradient);
 const rows=new Map(Array.from(list.querySelectorAll('.row[data-i]:not(.draft)'),r=>[+r.dataset.i,r]));
 if(gradient)for(const node of list.querySelectorAll('.ink.filled,.ink.sweeping,.ink[aria-current]')){
  node.classList.remove('filled','sweeping');node.removeAttribute('aria-current');node.style.removeProperty('--progress')
 }
 clearHighlights();
 windowStart=Infinity;windowEnd=-Infinity;
 cues=[];
 const words=wordMode(),plan=timingPlan(p,duration());
 p.lines.forEach((l,i)=>{
  const nodes=rows.get(i)?.querySelectorAll(gradient?'.ink':words?'.word':'.lyric');
  (words?l.words:[l]).forEach((item,j)=>{
   if(item.t==null)return;
   cues.push({i,row:rows.get(i),node:nodes?.[j],j:words?j:null,t:item.t,end:words?plan[i].ends[j]:plan[i].end})
  })
 });
 cues.sort((a,b)=>a.t-b.t);
 buildBreaks();
 // Prefix maxima let a seek find long notes under any number of shorter ones.
 let through=-Infinity;
 for(const cue of cues)cue.through=through=Math.max(through,cue.end);
 if(!gradient){
  for(const cue of cues)cue.node?.classList.remove('upcoming');
  filledCount=cues.length
 }
 followAudio(position())
}
function followAudio(ms){
 paintBreaks(ms);
 const playing=audioReady&&!audio.paused&&!audio.ended;
 list.classList.toggle('following',playing);
 if(gradient)return followGradient(ms,playing);
 // Update only starts crossed by playback or seeking, including paused scrubs.
 while(filledCount>0&&cues[filledCount-1].t>ms)cues[--filledCount].node?.classList.add('upcoming');
 while(filledCount<cues.length&&cues[filledCount].t<=ms)cues[filledCount++].node?.classList.remove('upcoming');
 if(!playing){
  clearHighlights();
  windowStart=Infinity;windowEnd=-Infinity;
  return
 }
 if(ms>=windowStart&&ms<windowEnd)return;
 let lo=0,hi=cues.length;
 while(lo<hi){
  const mid=(lo+hi)>>>1;
  if(cues[mid].t<=ms)lo=mid+1;else hi=mid
 }
 clearHighlights();
 windowStart=ms;windowEnd=cues[lo]?.t??Infinity;
 for(let k=lo-1;k>=0&&cues[k].through>ms;k--){
  const {i,j,end}=cues[k];
  if(ms>=end)continue;
  windowEnd=Math.min(windowEnd,end);
  const row=lyricRow(i);
  if(!row||row.classList.contains('draft'))continue;
  const element=j==null?row:row.querySelector('[data-j="'+j+'"]');
  if(!element)continue;
  row.classList.add('playing');
  if(j!=null)element.classList.add('sung');
  element.setAttribute('aria-current','time');
  activeCues.push({row,element})
 }
}
function reveal(active=list.querySelector('.chosen')||list.querySelector('.active')){
 if(!active)return;
 const r=active.getBoundingClientRect(),area=list.getBoundingClientRect();
 if(r.top<area.top+2||r.bottom>area.bottom-12)list.scrollTop+=r.top-area.top-(area.height-r.height)*.4
}
function lyricRow(i){return list.querySelector('.row[data-i="'+i+'"]')}
function addLine(i,editing=false){
 if(p.draft?.text.trim())return $('draftText').focus();
 p.draft={i,editing,text:editing?editText(p.lines[i]):''};
 draw();save();
 reveal($('draftText').parentElement);
 $('draftText').focus({preventScroll:true})
}
function renderDraft(){
 const draft=p.draft;
 draft.i=Math.min(draft.i,p.lines.length);
 const row=document.createElement('div');
 row.className='row draft';
 row.innerHTML='<span class="stamp" aria-hidden="true">'+time(null)+'</span><input class="lyric" id="draftText" aria-label="New lyric line" placeholder="Type lyrics…" autocomplete="off" enterkeyhint="done"><button class="more" aria-label="Discard new line">'+icon('close')+'</button>';
 const original=draft.editing?lyricRow(draft.i):null;
 if(original){
  row.dataset.i=draft.i;
  row.querySelector('.stamp').textContent=original.querySelector('.stamp').textContent;
  row.querySelector('input').ariaLabel='Edit lyric line';
  row.querySelector('button').ariaLabel='Save edit';
  row.querySelector('button').innerHTML=icon('check');
  original.replaceWith(row)
 }else list.insertBefore(row,lyricRow(draft.i)||$('add'));
 const field=row.querySelector('input'),actionButton=row.querySelector('button');
 field.value=draft.text;
 field.oninput=()=>{draft.text=field.value;save()};
 function cancel(){
  field.onblur=null;delete p.draft;
  if(original)draw(false,[draft.i]);
  else{row.remove();if(!p.lines.length)draw()}
  save()
 }
 function commit(){
  if(p.draft!==draft||!row.isConnected)return;
  const text=field.value.trim();
  if(text&&!/[^|\s]/.test(text))return cancel();
  if(original){
   if(text===editText(p.lines[draft.i]))return cancel();
   field.onblur=null;delete p.draft;
   if(!text)return deleteLine(draft.i);
   return applyEdit(draft.i,text)
  }
  if(!text)return cancel();
  field.onblur=null;
  const i=draft.i;
  // Keep adjacent click targets mounted when focus moves to another row.
  const previous=p.cur[0];
  const rows=list.querySelectorAll('.row[data-i]');
  for(let k=rows.length-1;k>=i;k--){
   const other=rows[k];
   other.dataset.i=k+1;
   other.querySelector('.stamp').ariaLabel='Edit time for line '+(k+2);
   other.querySelector('.more').ariaLabel='Options for line '+(k+2)
  }
  row.dataset.i=i;
  delete p.draft;
  change(()=>{p.lines.splice(i,0,line(text));p.cur=[i,0]},false,[previous>=i?previous+1:previous])
 }
 actionButton.onpointerdown=e=>e.preventDefault();
 actionButton.onclick=original?commit:cancel;
 field.onblur=e=>{if(!field.value.trim()||e.relatedTarget!==actionButton)commit()};
 actionButton.onblur=e=>{if(e.relatedTarget!==field)commit()};
 field.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Enter'||e.key==='Escape'){
   e.preventDefault();e.stopPropagation();
   if(e.key==='Escape')cancel();else commit()
  }else if((e.ctrlKey||e.metaKey)&&/^[zy]$/i.test(e.key))e.stopPropagation()
 }
}
function lyricHTML(words,wm,selected,viewOnly=false,aside=viewOnly?parentheticalText(words):null){
 // Match across cue boundaries, but keep every word node and its timing index.
 const html=words.map((w,j)=>{
  const split=words[j+1]?.joined;
  const text=w.text.trimEnd();
  let part=aside?aside.render(text,w.text.length):esc(text);
  if(wm){
   // Paint a fully italic word once, without a nested text-clipping layer.
   const italic=aside&&/^(?:<em>[^<]*<\/em>)+$/.test(part);
   const letters=!gradient?part:italic?'<em class="ink">'+part.replaceAll(/<\/?em>/g,'')+'</em>':
    '<span class="ink">'+part+'</span>';
   part='<span class="word '+(w.t!=null?'timed ':'')+(selected===j?'chosen':'')+'" data-j="'+j+'"'+(viewOnly?'':' title="'+time(w.t)+'"')+'>'+letters+'</span>'
  }
  if(split){
   if(showSplits&&!viewOnly)part='<span class="splitPart">'+part+'<span class="join" aria-hidden="true"></span></span><wbr>';
   else if(/[-‐‑]$/.test(text)||/^[-‐‑]/.test(words[j+1].text))part+='<wbr>';
   else if(wm)part='<span class="splitPoint">'+part+'</span>';
   else part+='&shy;'
  }
  return part+esc(w.text.slice(text.length))
 }).join('');
 return gradient&&!wm?'<span class="ink">'+html+'</span>':html
}
function parentheticalText(words){
 const line=words.map(w=>w.text).join('');
 if(!line.includes('(')||!line.includes(')'))return null;
 const stack=[],edges=new Map();
 const first=line.search(/\S/),last=line.trimEnd().length-1;
 let whole=false;
 for(let i=first;i<=last;i++){
  if(line[i]==='(')stack.push(i);
  else if(line[i]===')'&&stack.length){
   const start=stack.pop();
   edges.set(start,1);edges.set(i,-1);
   if(start===first&&i===last)whole=true
  }
 }
 // Separate parenthesized phrases can also cover an entire line.
 let fullyItalic=true,level=0;
 for(let i=first;i<=last;i++){
  if(edges.has(i))level+=edges.get(i);
  else if(!level&&/\S/.test(line[i])){fullyItalic=false;break}
 }
 let offset=0,depth=0;
 return {fullyItalic,render(text,length){
  let html='',run='';
  function flush(){
   if(run)html+=depth?'<em>'+esc(run)+'</em>':esc(run);
   run=''
  }
  for(let j=0;j<text.length;j++){
   const i=offset+j,edge=edges.get(i);
   if(edge===1){flush();depth++}
   if(!whole||(i!==first&&i!==last))run+=text[j];
   if(edge===-1){flush();depth--}
  }
  flush();offset+=length;
  return html
 }}
}
// Independently scaled word boxes cannot rely on soft hyphens between them.
// Check layout only after reflow. The hyphen itself takes no layout space.
function markWrappedSplits(points){
 const wrapped=points.map(point=>{
  const next=point.nextElementSibling;
  // Compare baselines with tolerance for fractional line heights.
  return !!next&&next.offsetTop+next.offsetHeight>point.offsetTop+point.offsetHeight+1
 });
 points.forEach((point,i)=>point.classList.toggle('wrapped',wrapped[i]))
}
const splitLayout=new ResizeObserver(entries=>{
 const lines=new Set(entries.map(entry=>entry.target.closest('.lyric')).filter(Boolean));
 markWrappedSplits([...lines].flatMap(line=>[...line.querySelectorAll('.splitPoint')]))
});
new ResizeObserver(()=>{
 if(p.viewOnly)for(const {node} of moving)alignAsides(node)
}).observe(list);
function watchSplits(){
 splitLayout.disconnect();
 if((showSplits&&!p.viewOnly)||!wordMode())return;
 for(const point of list.querySelectorAll('.splitPoint')){
  splitLayout.observe(point.closest('.lyric'));
  splitLayout.observe(point)
 }
}
function displayMode(viewOnly){
 const toggle=$('editMode');
 toggle.setAttribute('aria-checked',String(!viewOnly));
 toggle.dataset.targetMode=viewOnly?'Edit mode':'View mode'
}
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let switching=false;
click('editMode',async()=>{
 if(switching||p===home)return;
 const song=p,viewOnly=!p.viewOnly;
 switching=true;
 displayMode(viewOnly);
 // A single opaque layer covers the player, list, banners and safe area together.
 const fade=document.createElement('div');
 fade.className='modeFade';
 fade.style.top=document.querySelector('header').getBoundingClientRect().bottom+'px';
 const animate=!reducedMotion.matches&&fade.animate;
 try{
  if(animate){
   document.body.append(fade);
   await fade.animate([{opacity:0},{opacity:1}],120).finished
  }
  if(p!==song)return;
  p.viewOnly=viewOnly;
  draw();updatePlayer();save(false,false,true);
  if(animate)await fade.animate([{opacity:1},{opacity:0}],120).finished
 }finally{
  fade.remove();switching=false;displayMode(!!p.viewOnly)
 }
});
function draw(follow=false,only=null){
 const empty=p===home,viewOnly=!!p.viewOnly;
 document.body.classList.toggle('viewOnly',viewOnly);
 displayMode(viewOnly);
 $('editMode').disabled=empty;
 document.body.classList.toggle('noProject',empty);
 for(const id of ['export','song','lineMode','wordMode','import','plainText','clearTimings']){
  $(id).disabled=empty||viewOnly&&['lineMode','wordMode','import','clearTimings'].includes(id)
 }
 for(const control of document.querySelectorAll('footer button:not(#playerAppearance,.notice),footer input:not(#seek)'))control.disabled=empty;
 clampCursor();
 const [ci,cj]=p.cur,wm=wordMode();
 $('name').textContent=p.title;$('artist').textContent=p.artist||(p.audio?'Local audio':'Add audio');
 $('lineMode').setAttribute('aria-pressed',!wm);$('wordMode').setAttribute('aria-pressed',wm);
 $('undo').disabled=viewOnly||!undo.length;$('redo').disabled=viewOnly||!redo.length;
 $('prev').innerHTML=icon(wm?'move_selection_left':'arrow_upward');$('next').innerHTML=icon(wm?'move_selection_right':'arrow_downward');
 $('prev').disabled=!neighbor(-1);
 for(let [id,desc] of [['prev','Go back and clear timing for the previous '+p.mode],['next','Sync current '+p.mode+' and advance']]){
 $(id).title=desc;$(id).setAttribute('aria-label',desc)
 }
 errors=checking&&!viewOnly?checkProject(p,checking):new Map();
 $('issues').hidden=!errors.size;
 if(errors.size){
 $('issues').innerHTML='<span>'+errors.size+' '+(errors.size===1?'line needs':'lines need')+' attention before export</span>'+button('jumpIssue','Find next');
 click('jumpIssue',()=>{p.cur=issueCursor([...errors.keys()].find(i=>i>ci)??errors.keys().next().value);draw(true)})
 }
 if(empty){
  splitLayout.disconnect();
  $('status').textContent='';
  $('artist').textContent='';
  list.innerHTML='<div class="startSong"><div class="startIcon">'+icon('music_note')+'</div><h2>Verspin</h2><p>Sync lyrics to music by line or word. Tap the button to get started now, or import an existing project from the <span role="img" aria-label="Load">'+icon('folder_open')+'</span>&nbsp;menu.</p>'+primary('createSong','New project','add')+'<small><a href="privacy.html">Privacy Policy</a> · <a href="terms.html">Terms of Use</a></small></div>';
  click('createSong',()=>songForm());
  rebuildCues();
  return
 }
 const old=list.scrollTop;
 function rowHTML(l,i){
 const active=!viewOnly&&ci===i,done=wm?l.words.every(w=>w.t!=null):l.t!=null,err=errors.get(i);
 const stamp=wm&&active?l.words[cj]?.t:l.t;
 const aside=viewOnly?parentheticalText(l.words):null;
 const lyric=lyricHTML(l.words,wm,active?cj:-1,viewOnly,aside);
 if(viewOnly)return '<div data-i="'+i+'" class="row'+(done?' done':'')+'"><div class="lyric'+(aside?.fullyItalic?' backingLine':'')+'">'+lyric+'</div></div>';
 return '<div data-i="'+i+'" class="row'+(active?' active':'')+(done?' done':'')+(err?' invalid':'')+'">'+
 '<button class="stamp" title="Edit start time" aria-label="Edit time for line '+(i+1)+'">'+time(stamp)+'</button><div class="lyric">'+lyric+(err?'<small>'+esc(err)+'</small>':'')+'</div><button class="more" aria-label="Options for line '+(i+1)+'">'+icon('more_vert')+'</button></div>'
 }
 if(!viewOnly&&only&&!checking&&p.lines.length){
 const inserting=list.querySelector('.draft[data-i]');
 for(const i of new Set([...only,ci]))if(lyricRow(i)){
 const row=lyricRow(i);
 if(!inserting||row.classList.contains('draft'))row.outerHTML=rowHTML(p.lines[i],i);
 else{
  const template=document.createElement('template');
  template.innerHTML=rowHTML(p.lines[i],i);
  const next=template.content.firstElementChild;
  row.className=next.className;
  row.firstElementChild.textContent=next.firstElementChild.textContent;
  row.querySelector('.lyric').innerHTML=next.querySelector('.lyric').innerHTML
 }
 }
 watchSplits();rebuildCues();if(follow&&(audio.paused||timingManually&&!cues.length))reveal();
 return
 }
 if(viewOnly){
  list.innerHTML=p.lines.map(rowHTML).join('')||'<div class="empty">'+icon('lyrics')+'<h2>No lyrics yet</h2><p>Switch to '+modeLabel('Edit mode')+' to add lyrics.</p></div>'
  list.insertAdjacentHTML('afterbegin','<div class="viewerSong"><span class="viewerArt" aria-hidden="true">'+$('cover').innerHTML+'</span>'+
   '<div class="track"><div class="title"><strong>'+esc(p.title)+'</strong></div><span class="cut">'+esc($('artist').textContent)+'</span></div></div>');
 }else{
  list.innerHTML=p.lines.map(rowHTML).join('')+(p.lines.length||p.draft?button('add','Add line','add'):'<div class="empty">'+icon('lyrics')+'<h2>Add your lyrics</h2><p>Choose Import lyrics in the menu or start with a single line.</p>'+button('add','Add a line','add')+'</div>');
  if(p.draft)renderDraft();
  click('add',()=>addLine(p.lines.length));
 }
 list.scrollTop=old;
 watchSplits();rebuildCues();if(follow&&(audio.paused||timingManually&&!cues.length))reveal()
}
list.onclick=e=>{
 if(e.target.closest('.lyricBreak'))return;
 let row=e.target.closest('.row[data-i]:not(.draft)');if(!row)return;
 let i=Number(row.dataset.i),w=e.target.closest('.word'),j=w?+w.dataset.j:wordMode()&&i===p.cur[0]?p.cur[1]:0;
 if(e.target.closest('.more'))return lineOptions(i,e.target.closest('.more'));
 if(e.target.closest('.stamp'))return editTime(i,j);
 if(wordMode()&&!w&&i!==p.cur[0])j=Math.max(0,p.lines[i].words.findIndex(w=>w.t==null));
 if(wordMode()&&e.target.closest('.join'))return;
 const start=w?target(i,j).t:p.lines[i].t;
 if(start!=null&&audioReady)seek(start,false);
 if(p.viewOnly)return;
 timingManually=!audio.paused;
 const oldIndex=p.cur[0];p.cur=[i,j];draw(false,[oldIndex]);save(false,false)
};
function lineOptions(i,el){
 let l=p.lines[i];
 menu(el,[
 ['Edit line','edit',()=>addLine(i,true)],
 ['Edit time','schedule',()=>editTime(i,i===p.cur[0]?p.cur[1]:0)],
 l.t!=null?['Play from here','play_arrow',()=>{p.cur=[i,0];draw();seek(l.t);playAudio()}]:null,
 ['Insert above','add_row_above',()=>addLine(i)],
 ['Insert below','add_row_below',()=>addLine(i+1)],
 ['Clear line timing','ink_eraser',()=>change(()=>{p.lines[i]=untimed(l);p.cur=[i,0]})],
 ['Delete line','delete',()=>deleteLine(i),'bad']
 ])
}
function deleteLine(i){change(()=>{if(p.draft&&i<p.draft.i)p.draft.i--;p.lines.splice(i,1);if(i<p.cur[0])p.cur[0]--;else if(i===p.cur[0])p.cur[1]=0});toast('Line deleted · Use Undo to restore')}
function applyEdit(i,text){
 const old=p.lines[i];
 change(()=>{
 let l=line(text,old?.t??null,old?.end??null);
 if(old?.manualEnd!=null)l.manualEnd=old.manualEnd;
 let selected=0;
 if(old&&(wordMode()||old.words.some((w,j)=>(j>0&&w.t!=null)||w.end!=null||w.manualEnd!=null))){
  const a=old.words,b=l.words;
  let start=0,x=a.length-1,y=b.length-1;
  function copy(j,k){
   b[j].t=a[k].t;b[j].end=a[k].end;b[j].manualEnd=a[k].manualEnd;
   if(a[k].bg)b[j].bg=true;
   if(i===p.cur[0]&&k===p.cur[1])selected=j
  }
  const same=(j,k)=>b[j].text.trim()===a[k].text.trim();
  while(start<=x&&start<=y&&same(start,start)){copy(start,start);start++}
  while(x>=start&&y>=start&&same(y,x)){copy(y--,x--)}
  if(l.text===old.text&&start<=y){
   // For split/merge edits, carry over only boundaries at the same text offset.
   let offset=0;
   const starts=new Map(),ends=new Map();
   for(const w of a){starts.set(offset,w);offset+=w.text.length;ends.set(offset,w)}
   offset=0;
   let bg=false;
   for(const w of b){
    const source=starts.get(offset);
    if(source)bg=!!source.bg;
    w.t=source?.t??null;
    if(bg)w.bg=true;
    offset+=w.text.length;
    w.end=ends.get(offset)?.end??null;
    w.manualEnd=ends.get(offset)?.manualEnd
   }
  }else if(x===y)for(let j=start;j<=x;j++)copy(j,j);
  else for(let j=start;j<=y;j++)b[j].t=null;
  if(b[0].t!==a[0].t)l.t=b[0].t;
  const missing=b.findIndex((w,j)=>j>=start&&j<=y&&w.t==null);
  if(missing>=0)selected=missing;
  else if(i!==p.cur[0])selected=Math.max(0,b.findIndex(w=>w.t==null))
 }
 p.lines.splice(i,1,l);p.cur=[i,wordMode()?selected:0]
 },false,[p.cur[0],i])
}
// Snapshot the cue as it looked when the editor opened.
function timePreview(i,j){
 const source=lyricRow(i),row=source.cloneNode(false);
 const lyric=source.querySelector('.lyric').cloneNode(true);
 if(wordMode())lyric.replaceChildren(lyric.querySelector('[data-j="'+j+'"]'));
 else lyric.querySelector('small')?.remove();
 row.removeAttribute('data-i');
 row.append(lyric);
 const preview=document.createElement('div');
 preview.className=gradient?'timePreview gradient':'timePreview';
 preview.classList.toggle('following',list.classList.contains('following'));
 preview.append(row);
 return preview
}
// Preview the automatic end without committing the proposed start or manual override.
function endHint(i,j,start){
 const fallback='MM:SS.mmm',length=duration();
 if(!Number.isSafeInteger(start)||start<0||(length&&start>=length))return fallback;
 const lines=p.lines.slice(),l=lines[i]={...lines[i]};
 if(wordMode()){
  l.words=l.words.slice();
  l.words[j]={...l.words[j],t:start,manualEnd:null};
  if(j===0)l.t=start
 }else{
  l.t=start;l.manualEnd=null
 }
 const plan=timingPlan({...p,lines},length)[i];
 const end=wordMode()?plan.ends[j]:plan.end;
 return end>start?time(end):fallback
}
function editTime(i,j){
 function field(id,label,value){
  return '<label for="'+id+'">'+label+'</label><div class="timeField">'+
   '<input id="'+id+'" class="mono" placeholder="MM:SS.mmm" autocomplete="off" value="'+(value==null?'':time(value))+'">'+
   button(id+'Now','Use player time','schedule','accent')+'</div>'
 }
 if(!compact.matches)return desktopTime(i,j,field);
 const part=target(i,j),at=position(),preview=timePreview(i,j);
 modal('Edit '+p.mode+' time',field('clock','Start time',part.t??at)+field('endClock','End time',part.manualEnd)+
  actions(primary('apply','Save timings')));
 dlg.querySelector('.panelrow').after(preview);
 const refreshHint=()=>{$('endClock').placeholder=endHint(i,j,parseTime($('clock').value))};
 $('clock').oninput=refreshHint;
 refreshHint();
 for(const id of ['clock','endClock']){
  click(id+'Now',()=>{$(id).value=time(position());if(id==='clock')refreshHint();message('')});
  $(id).onkeydown=e=>{if(e.key==='Enter')$('apply').click()}
 }
 function commit(t,end){
  closeDialog();
  change(()=>{
   p.cur=[i,j];setTime(i,j,t);
   if(end==null)delete part.manualEnd;
   else part.manualEnd=end
  })
 }
 click('apply',()=>{
  const start=parseTime($('clock').value),raw=$('endClock').value.trim(),end=parseTime(raw);
  if(!Number.isSafeInteger(start)||start<0||duration()&&start>=duration())return message('Enter a valid start time within the song.');
  if(raw&&(!Number.isSafeInteger(end)||end<=start||duration()&&end>duration()))return message('End time must be after the start and within the song.');
  commit(start,end)
 })
}

function database(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
 const req=indexedDB.open('versecue',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('songs');
 req.onerror=()=>reject(req.error);req.onsuccess=()=>resolve(req.result)
 });return dbPromise
}
async function storage(op,key,value){
 const db=await database();
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('songs',op==='get'?'readonly':'readwrite'),store=tx.objectStore('songs');
 let req=op==='put'?store.put(value,key):store[op](key);
 tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=()=>reject(tx.error)
 })
}
function tags(file){
 return new Promise(resolve=>{
 const timer=setTimeout(()=>resolve({}),2200);
 const done=val=>{clearTimeout(timer);resolve(val)};
 try{jsmediatags.read(file,{onSuccess:r=>done(r.tags),onError:()=>done({})})}catch{done({})}
 })
}
function normalize(s){return s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()}
function exists(title,artist,hash){
 return Object.values(projects).find(s=>hash&&s.audio===hash)||Object.values(projects).find(s=>normalize(s.title)===normalize(title)&&normalize(s.artist)===normalize(artist))
}
function releaseAudio(hash){
 if(hash&&!Object.values(projects).some(song=>song.audio===hash))
  storage('delete',hash).catch(()=>{})
}
const histories=new WeakMap();
function selectProject(song){
 histories.set(p,{undo,redo});
 if(projects[song.id]&&song!==p){
  const latest=loadSongs(song.id)[song.id];
  if(latest){
   if(latest.revision!==song.revision||latest.changed!==song.changed){
    song=projects[song.id]=latest
   }else{
    song.viewOnly=latest.viewOnly;
    song.pos=latest.pos;song.cur=latest.cur
   }
  }
 }
 p=song;
 ({undo,redo}=histories.get(p)||{undo:[],redo:[]})
}
function activate(song,temp,onReady,mediaChanged=false){
 const opening=!!projects[song.id]&&!mediaChanged;
 closeDialog();audio.pause();
 if(song!==p&&projects[p.id])save(false,false);
 selectProject(song);checking=false;list.scrollTop=0;
 loadTrack(temp,onReady);draw(true);
 if(opening)rememberCurrent();
 else save()
}
function rememberCurrent(){
 if(p===home)return;
 const ok=write('current',p.id);
 $('status').innerHTML=ok?icon('check_circle')+'Saved locally':icon('warning')+'Save failed'
}
function blank(title,artist=''){return {id:crypto.randomUUID(),title,artist,mode:'line',cur:[0,0],lines:[],pos:0}}
function autosaveNote(){
 return '<p class="autosaveNote">'+icon('published_with_changes')+'<em>Autosaves in this browser</em></p>'
}
function songForm(edit=false){
 modal(edit?'Song details':'New project',(!edit?button('chooseSong','Open audio file','audio_file','wide outlined')+'<p>Metadata and album art will be automatically pulled from the audio file if available.</p><hr><p>Or enter them yourself to start working without an audio file. You can upload one later.</p>':'')+
 '<label for="titleInput">Song title</label><input id="titleInput" maxlength="200" value="'+esc(edit?p.title:'')+'"><label for="artistInput">Artist (optional)</label><input id="artistInput" maxlength="200" value="'+esc(edit?p.artist:'')+'">'+actions(primary('apply',edit?'Save':'Create project'))+
 (edit?'':autosaveNote()+'<hr><p>Or open the demo project to test out the editor now.</p>'+button('openDemo','Open demo','rocket','wide outlined')));
 if(!edit){
  click('chooseSong',()=>pickAudio(false));
  click('openDemo',()=>{
   const song=demo(),base=song.title;
   let n=2;
   while(exists(song.title,song.artist))song.title=base+' ('+(n++)+')';
   activate(song)
  })
 }
 click('apply',()=>{
 const title=$('titleInput').value.trim(),artist=$('artistInput').value.trim();
 if(!title)return message('Enter a title.');
 const other=exists(title,artist);
 if(other&&(!edit||other.id!==p.id)){
 if(edit)return message('A project already exists for this song.');
 return confirmAction('Open existing project?','This song already has a project in this browser.','Load project',()=>activate(other))
 }
 if(edit){p.title=title;p.artist=artist;publishTrack();closeDialog();save();draw()}
 else activate(blank(title,artist))
 })
}
function projectSearch(id){
 return '<div class="projectSearch">'+icon('search')+'<input id="'+id+'" type="search" placeholder="Search title or artist" aria-label="Search projects"></div>'
}
function savedSongs(){
 const songs=Object.values(projects).sort((a,b)=>b.changed-a.changed);
 modal('Load project',projectSearch('find')+'<div id="songs"></div><hr>'+autosaveNote()+'<div class="error" id="err" role="alert"></div><div class="projectActions">'+button('newSong','New project','add','primary')+button('uploadProject','Upload project','upload_file','outlined')+'</div>'+cloud.driveButton());
 click('cloudProjects',cloud.open);
 function show(){
 const q=normalize($('find').value),res=songs.filter(s=>normalize(s.title+' '+s.artist).includes(q));
 $('songs').innerHTML=res.map((s,i)=>{
 const parts=s.mode==='word'?s.lines.flatMap(l=>l.words):s.lines;
 return '<div class="split">'+button('load'+i,'<span class="track"><span class="cut">'+esc(s.title)+'</span><small class="cut">'+esc(s.artist||'Local project')+' · '+parts.filter(w=>w.t!=null).length+'/'+parts.length+' '+s.mode+'s'+(s.demo?' · Demo':'')+'</small></span>',s.id===p.id?'check':'music_note','choice')+'<button id="del'+i+'" aria-label="Delete '+esc(s.title)+'">'+icon('delete')+'</button></div>'
 }).join('')||'<p style="padding:18px 0">No matching projects in this browser.</p>';
 res.forEach((s,i)=>{
 click('load'+i,()=>activate(s));
 click('del'+i,()=>confirmAction('Delete project?','Permanently delete “'+s.title+'”, its lyrics, timings and saved audio from this browser? This cannot be undone.','Delete',()=>{
 try{localStorage.removeItem('vc:song:'+s.id);localStorage.removeItem('vc:resume:'+s.id);localStorage.removeItem('vc:draft:'+s.id);localStorage.removeItem('vc:viewOnly:'+s.id)}catch{}
 delete projects[s.id];releaseAudio(s.audio);
 if(s.id===p.id)activate(Object.values(projects)[0]||home);else save(false,false);
 if(p===home){try{localStorage.removeItem('vc:current')}catch{}}
 else savedSongs()
 },{destructive:true}))
 })
 }
 show();$('find').oninput=show;click('newSong',()=>songForm());
 click('uploadProject',()=>chooseProject())
}
function audioChooser(attachOnly=false){
 if(p===home)return pickAudio(false);
 const attached=p.audio||p.demo;
 const intro=attachOnly?'Upload a copy of this track from your device to use the playback controls.':
  attached?'Upload a different version of this track from your device to replace the currently attached one. (Lyrics and timings will be saved.)':
  'Upload a copy of this track from your device to use with these lyrics.';
 const alternative=attached?'Or send it to a new project to preserve the track attached to this one.':'Or send it to a new project.';
 modal('Choose audio','<p>'+intro+'</p>'+
  button('fileAttach',attachOnly||!attached?'Open audio file':'Use with these lyrics',attachOnly||!attached?'audio_file':'replace_audio','wide primary')+
  (attachOnly?'':'<hr><p>'+alternative+'</p>'+button('fileOpen','Open as a new project','audio_file','wide outlined'))+
  autosaveNote());
 click('fileAttach',()=>pickAudio(true));
 if(!attachOnly)click('fileOpen',()=>pickAudio(false,true))
}
function pickAudio(attach,copyIfSame=false){
 $('audioFile').value='';
 $('audioFile').onchange=()=>{let file=$('audioFile').files[0];if(file)acceptAudio(file,attach,copyIfSame)};
 $('audioFile').click()
}
async function acceptAudio(file,attach,copyIfSame=false){
 closeDialog();let owner=p;
 if(!attach||!owner.audio)toast('Opening audio…');
 try{
 const [metadata,bytes]=await Promise.all([tags(file),file.arrayBuffer()]);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(owner!==p)return;
 let title=String(metadata.title||file.name.replace(/\.[^.]+$/,'')),artist=String(metadata.artist||'');
 const copy=copyIfSame&&owner.audio===hash;
 const prior=exists(title,artist,hash);
 if(attach&&prior&&prior.id!==owner.id&&owner.audio!==hash)return confirmAction('Song already saved','This recording already has its own project. Open it to avoid overwriting your timings.','Load project',()=>activate(prior));
 if(!attach||owner.demo){
  // Reuse the recording, never the project or its editable cue objects.
  if(prior?.audio===hash&&!exists(title,artist)){
   title=prior.title;artist=prior.artist
  }
  const base=title;
  let n=2;
  while(exists(title,artist))title=base+' ('+(n++)+')'
 }
 const use=async()=>{
 const next=attach&&!owner.demo?owner:blank(title,artist);
 if(copy||(attach&&owner.demo)){
  next.lines=structuredClone(owner.lines);
  next.mode=owner.mode;
  next.cur=[...owner.cur]
 }
 const old=next.audio;
 let art=metadata.picture;
 const blob=art?.data?.length&&/^image\/(jpeg|jpg|png|webp)$/i.test(art.format)?new Blob([new Uint8Array(art.data)],{type:art.format}):null;
 const data={file,art:blob,album:metadata.album||'',artist:metadata.artist||''};
 let stored=true;
 try{await storage('put',hash,data)}catch{stored=false}
 if(p!==owner)return;
 delete next.demo;next.audio=hash;
 if(old!==hash)next.pos=0;
 activate(next,data,()=>toast(stored?'Audio loaded':'Audio storage full. Reattach the file next time.'),true);
 if(old!==hash&&stored)releaseAudio(old)
 };
 if(attach&&owner.audio&&owner.audio!==hash)return confirmAction('Replace audio?',"Keep all lyrics and timings, and replace the audio for this project. You can't undo this. Keep a copy of the current audio on your device if you want to preserve it.",'Replace',use,{destructive:true});
 await use()
 }catch(e){toast('Could not open this audio. Try a smaller MP3, WAV or M4A file.')}
}
let currentMedia=null;
async function loadTrack(temp,onReady){
 currentMedia=temp||null;clearSession();
 audio.oncanplay=null;
 clearTimeout(jumpTimer);clearTimeout(pauseTimer);
 jumpTimer=pauseTimer=null;
 const id=++loadId;
 previewTime=pendingTime=null;
 audioReady=false;audio.pause();audio.removeAttribute('src');audio.load();
 if(url)URL.revokeObjectURL(url);if(artURL)URL.revokeObjectURL(artURL);
 bars=null;$('cover').innerHTML=p.demo?'<img src="cover.svg" alt="">':icon('music_note');
 updatePlayer();
 if(!p.demo&&!p.audio)return;
 // Use a complete local Blob for seeking even when the host ignores HTTP range requests.
 let data=temp;
 if(p.demo){
 try{
 const response=await fetch('tidal.mp3');
 if(!response.ok)throw Error();
 data={file:new Blob([await response.blob()],{type:'audio/mpeg'})};
 }catch{if(id===loadId)toast('Could not load the practice track. Reload to try again.');return}
 }else if(!data)data=await storage('get',p.audio).catch(()=>null);
 if(id!==loadId)return;
 if(!p.demo&&!data?.file){toast('Reattach this song’s audio to continue.');return}
 currentMedia=data;
 if(session&&!p.demo&&data.album===undefined){
  tags(data.file).then(meta=>{
   if(id!==loadId||currentMedia!==data)return;
   data.album=meta.album||'';data.artist=meta.artist||'';
   if(audioReady)publishTrack()
  })
 }
 if(data?.art){artURL=URL.createObjectURL(data.art);$('cover').innerHTML='<img alt="" src="' +artURL+'">';
  const art=list.querySelector('.viewerArt');
  if(art)art.innerHTML=$('cover').innerHTML
 }
 audio.onloadedmetadata=()=>{
 if(id!==loadId)return;audioReady=true;publishTrack();
 audio.playbackRate=rate;rebuildCues();seek(p.pos||0);
 if(checking)draw()
 };
 audio.onerror=()=>{if(id===loadId){audioReady=false;clearSession();toast('Unable to play this format. Try an MP3 or WAV.')}};
 if(onReady)audio.oncanplay=()=>{
  if(id!==loadId||audio.error)return;
  audio.oncanplay=null;
  onReady()
 };
 audio.src=url=URL.createObjectURL(data.file);
 if(p.demo||data.file.size<65000000)try{
 const bytes=await data.file.arrayBuffer();
 if(id!==loadId)return;
 let buffer=await new OfflineAudioContext(1,1,12000).decodeAudioData(bytes);
 if(id!==loadId)return;
 const arr=buffer.getChannelData(0),values=[],count=1600,step=Math.max(1,Math.floor(arr.length/count));
 for(let i=0;i<count;i++){let sum=0;for(let j=i*step;j<(i+1)*step&&j<arr.length;j++)sum+=arr[j]**2;values.push(Math.sqrt(sum/step))}
 bars=values;renderWave()
 }catch{}
}
function openImport(){
 const replacesLyrics=p.lines.length>0;
 const unfinished=!!p.draft?.text.trim();
 const note=(replacesLyrics?'<p>Importing replaces the current lyrics and timings. You can undo this change.</p>':'')+
  (unfinished?'<p>Importing discards your unfinished line.</p>':'');
 modal('Import lyrics',button('browse','Choose lyrics file','upload_file','outlined wide')+'<p class="hint">LRC, SRT, TTML, Lyricsfile YAML, VTT or TXT</p>'+
  '<button id="importTiming" class="choice" role="switch" aria-checked="true">'+icon('schedule')+
  'Import timing<span class="switchTrack" aria-hidden="true"></span></button><hr>'+
  '<label for="paste">Or paste plain text</label><textarea id="paste" placeholder="One line of lyrics per row…"></textarea>'+note+actions(primary('apply','Import lyrics','',replacesLyrics||unfinished)));
 const timing=$('importTiming');
 timing.onclick=()=>timing.setAttribute('aria-checked',String(timing.getAttribute('aria-checked')!=='true'));
 const key='draft:'+p.id;
 $('paste').value=read(key,'');$('paste').oninput=()=>write(key,$('paste').value);
 function apply(src,name,fromFile=false){
 try{
 if(src.length>2000000)throw Error('Choose a lyrics file smaller than 2 MB.');
 const data=parseFile(src,name,timing.getAttribute('aria-checked')==='true');
 const oldCount=p.lines.length,newCount=data.lines.length;
 function commit(){
  write(key,'');
  change(()=>{delete p.draft;p.lines=data.lines;p.mode=data.mode;p.cur=firstOpen();checking=false;list.scrollTop=0});
  toast('Imported '+newCount+(newCount===1?' line':' lines'))
 }
 if(fromFile&&oldCount){
  const removed=oldCount===1?'the 1 line':'all '+oldCount+' lines';
  const added=newCount===1?'1 new one':newCount+' new ones';
  return confirmAction('Replace lyrics?','Importing this file will delete '+removed+' in this project and add '+added+'. You can undo this change.','Import lyrics',commit,{destructive:true})
 }
 closeDialog();commit()
 }catch(e){message(e.message.slice(0,200))}
 }
 click('apply',()=>apply($('paste').value,'lyrics.txt'));
 click('browse',()=>{
 const file=$('lyricFile');file.value='';
 file.onchange=async()=>{let f=file.files[0];if(f)try{const text=await f.text();if(dlg.open&&!dlg.inert&&$('importTiming')===timing)apply(text,f.name,true)}catch{message('Could not read this file.')}};
 file.click()
 })
}
function download(fmt){
 const data=exportFile(p,fmt,duration()),ext=fmt==='enhanced'?'lrc':fmt==='lyricsfile'?'lyricsfile.yaml':fmt;
 downloadBlob(new Blob([data],{type:'text/plain;charset=utf-8'}),ext)
}
function downloadBlob(blob,ext){
 const a=document.createElement('a');
 a.download=(p.artist?p.artist+' - ':'').concat(p.title).replace(/[\\/:*?"<>|]/g,'_')+'.'+ext;
 a.href=URL.createObjectURL(blob);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 closeDialog()
}
function issueCursor(i){
 const j=exportsWords(p,checking)?p.lines[i].words.findIndex(w=>w.t==null||!Number.isSafeInteger(w.t)||w.t<0):0;
 return [i,Math.max(0,j)]
}
function chooseProject(){
 const picker=$('projectFile'),button=$('uploadProject');
 picker.value='';
 picker.onchange=async()=>{
  const file=picker.files[0];
  if(!file)return;
  button.disabled=true;
  try{
   const {song,media}=await unpackProject(file);
   song.id=crypto.randomUUID();
   let stored=true;
   if(media){
    const bytes=await media.file.arrayBuffer();
    song.audio=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(!dlg.open||!button.isConnected)return;
    try{await storage('put',song.audio,media)}catch{stored=false}
   }
   if(!dlg.open||!button.isConnected)return;
   const base=song.title;
   let n=2;
   while(exists(song.title,song.artist))song.title=base+' ('+(n++)+')';
   activate(song,media);
   if(!stored)toast('Audio storage full. Keep your project file to reload the recording.')
  }catch{if(button.isConnected)message('Could not open this file. Choose a valid Verspin project file.')}
  finally{button.disabled=false}
 };
 picker.click()
}
function exportMenu(){
 const formats=[['lrc','LRC · Line timestamps'],['srt','SRT · Subtitles'],['ttml','TTML · Timed text'],['lyricsfile','Lyricsfile · YAML'],['vtt','WebVTT · Subtitles'],['txt','TXT · Plain text']];
 if(wordMode())formats.unshift(['enhanced','Enhanced LRC · Word timestamps']);
 modal('Export','<p>'+esc(p.title)+' · '+p.lines.length+' lines</p><h3>Verspin project</h3><p>Use this to back up an editable copy of the current project outside this browser in a file on your device. Restore it on any device with the "Upload project" button in the Load Project menu. Includes all lyrics and timing, plus any attached audio and artwork. Downloading unfinished projects is supported.</p>'+
 button('projectDownload','Download .verspin','download','wide outlined')+
 (p.lines.length?'<hr><h3>Lyrics</h3><label for="format">File format</label><div class="formatPicker"><select id="format">'+formats.map(([v,k])=>'<option value="'+v+'">'+k+'</option>').join('')+'</select>'+icon('keyboard_arrow_down')+'</div><p id="formatNote" style="margin-top:15px"></p>'+actions(primary('getFile','Download','download')):'<div id="err" class="error" role="alert"></div>'));
 click('projectDownload',()=>{
  if(p.audio&&!currentMedia)return message('Reattach the missing audio or detach it before exporting.');
  downloadBlob(packProject({...p,pos:position()},p.demo?null:currentMedia),'verspin')
 });
 if(!p.lines.length)return;
 $('format').onchange=()=>{
 const f=$('format').value;
 $('formatNote').textContent=f==='txt'?'Plain text excludes all timing.':exportsWords(p,f)?'Includes word-by-word timing.':wordMode()?'This format saves line timing only.':'Includes line timing.'
 };$('format').onchange();click('getFile',()=>{
  const fmt=$('format').value;
  const issues=checkProject(p,fmt);
  if(issues.size){
   closeDialog();
   if(p.viewOnly)return toast('Switch to Edit mode to fix line '+(issues.keys().next().value+1)+' before export.');
   checking=fmt;
   const i=issues.keys().next().value;
   p.cur=issueCursor(i);draw(true);toast(issues.get(i));return
  }
  if(checking){checking=false;draw()}
  download(fmt)
 })
}


// The waveform geometry only changes on resize or when new samples arrive.
let waveShape;
function buildWave(w,h){
 const step=w<360?3:4,n=Math.max(1,Math.floor(w/step)),levels=[];
 let high=.00001,low=1;
 for(let i=0;i<n;i++){
 let amp=0,from=Math.floor(i*1600/n),to=Math.floor((i+1)*1600/n);
 if(bars)for(let j=from;j<to;j++)amp+=bars[j];
 amp/=Math.max(1,to-from);high=Math.max(high,amp);low=Math.min(low,amp);levels.push(amp)
 }
 const path=new Path2D();
 for(let i=0;i<n;i++){
  const at=(i+.5)*w/n;
  const height=bars?Math.max(3,(h-7)*Math.pow(Math.max(0,(levels[i]-low*.9)/(high-low*.9)),.85)):4;
  path.roundRect(at-step*.31,(h-height)/2,step*.62,height,2)
 }
 return {w,h,bars,n,path}
}
// The played portion travels toward the beginning while the remaining track stays still.
// Reverse from the current height when playback changes mid-transition.
let waveLevel=0,waveStart=0,waveTarget=0,waveSince=0;
function waveHeight(playing,now,instant){
 const target=playing?1:0;
 if(instant)return waveLevel=waveStart=waveTarget=target;
 if(target!==waveTarget){
  waveStart=waveLevel;
  waveTarget=target;
  waveSince=now
 }
 const t=Math.min(1,(now-waveSince)/260);
 waveLevel=waveStart+(target-waveStart)*t*t*(3-2*t);
 return waveLevel
}
function renderProgress(ctx,w,h,x,style,transfer=false){
 const accent=style.getPropertyValue('--accent'),y=h/2;
 const thumb=Math.max(2,Math.min(w-2,x)),end=transfer?Math.min(w-2,x):thumb-8;
 const playing=audioReady&&!audio.paused&&!audio.ended;
 const now=performance.now();
 const level=transfer?1:waveHeight(playing,now,reducedMotion.matches||!audioReady);
 const phase=reducedMotion.matches?0:now/1000*2*Math.PI;
 ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=4;
 const start=transfer?(x>0?x+8:2):thumb+8;
 if(start<w-2){
  ctx.strokeStyle=style.getPropertyValue('--wave');
  ctx.beginPath();ctx.moveTo(start,y);ctx.lineTo(w-2,y);ctx.stroke()
 }
 if(end>2){
  ctx.strokeStyle=accent;
  ctx.beginPath();ctx.moveTo(2,y);
  if(level>0){
   for(let i=3;i<end;i++){
    const amplitude=4*level*Math.min(1,(i-2)/10,(end-i)/10);
    ctx.lineTo(i,y+amplitude*Math.sin((i-2)*Math.PI/12+phase))
   }
  }
  ctx.lineTo(end,y);ctx.stroke()
 }
 ctx.fillStyle=accent;
 if(thumb+10<w){
  ctx.beginPath();ctx.arc(w-2,y,2,0,2*Math.PI);ctx.fill()
 }
 if(transfer)return;
 const height=Math.min(28,h-2);
 ctx.beginPath();ctx.roundRect(thumb-2,y-height/2,4,height,2);ctx.fill()
}
function renderWave(){
 const canvas=$('wave').querySelector('canvas'),w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const dpr=window.devicePixelRatio||1,ctx=canvas.getContext('2d');
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const x=duration()?position()/duration()*w:0,s=getComputedStyle(document.documentElement);
 if(p.viewOnly)return renderProgress(ctx,w,h,x,s);
 waveHeight(false,0,true);
 if(!waveShape||waveShape.bars!==bars||waveShape.w!==w||waveShape.h!==h)waveShape=buildWave(w,h);
 const {path,n}=waveShape,split=Math.round(x*n/w)*w/n;
 const mint=s.getPropertyValue('--accent'),gray=s.getPropertyValue('--wave');
 function paintPart(left,width,color){
  if(width<=0)return;
  ctx.save();ctx.beginPath();ctx.rect(left,0,width,h);ctx.clip();
  ctx.fillStyle=color;ctx.fill(path);ctx.restore()
 }
 paintPart(0,split,mint);
 paintPart(split,w-split,gray);
 ctx.fillStyle=mint;ctx.beginPath();ctx.roundRect(Math.max(0,Math.min(w-4,x-2)),0,4,h,3);ctx.fill()
}
const followLines=createFollower(list,$("backToLine"));
let raf;
function playerTime(ms){
 const stamp=time(ms);
 return p.viewOnly?stamp.slice(0,-4):stamp
}
// Look ahead only for scrolling. Keep cue overlaps and the playback clock intact.
function scrollTime(at,viewOnly,gaps){
 if(!viewOnly)return at;
 // Only look ahead as far as the first lyric after a break.
 const gap=gaps.find(g=>at+175>=g.t&&at<g.end);
 return gap?Math.min(at+175,gap.end):at
}
function updatePlayer(){
 const at=position(),end=duration();
 const targetTime=scrollTime(at,p.viewOnly,breaks);
 followLines(scrollCues,targetTime,audioReady&&!audio.paused&&!audio.ended,(!p.viewOnly&&p.draft)||!pop.hidden||dlg.open||drawer.open,!!scrub?.dragged);
 renderWave();
 followAudio(at);
 $('elapsed').textContent=playerTime(at);$('total').textContent=playerTime(end);
 $('seek').max=end||1;$('seek').value=at;$('seek').disabled=!end;$('seek').setAttribute('aria-valuetext',playerTime(at));
}
function loop(){
 updatePlayer();
 if(!audio.paused)raf=requestAnimationFrame(loop);
 else if(p.viewOnly&&waveLevel>0)raf=requestAnimationFrame(settleWave)
}
function settleWave(){
 if(!p.viewOnly||!audio.paused||!$('wave').clientWidth)return;
 renderWave();
 if(waveLevel>0)raf=requestAnimationFrame(settleWave)
}
function seek(t,scroll=true){
 timingManually=!scroll;
 if(!audioReady)return audioChooser(true);
 previewTime=null;
 pendingTime=Math.max(0,Math.min(t,duration()));
 // Show the destination immediately, but move the audio only at silence.
 clearTimeout(jumpTimer);
 if(!audio.paused&&output){
  fadePlayback(0);
  jumpTimer=setTimeout(commitJump,24)
 }else commitJump();
 updatePlayer()
}
// The media element keeps the user's volume and playback clock. Only the
// output stage changes when the main dialog opens.
let output;
let jumpTimer=null,pauseTimer=null;
function fadePlayback(level){
 if(!output)return;
 const {context,transport}=output;
 transport.gain.setTargetAtTime(level,context.currentTime,level ? .009 : .004)
}
function fadeInWhenReady(){
 if(!audio.paused&&!audio.seeking&&!jumpTimer&&!pauseTimer&&audio.readyState>=3)fadePlayback(1)
}
function commitJump(){
 jumpTimer=null;
 audio.currentTime=pendingTime/1000;
 if(!audio.seeking){pendingTime=null;fadeInWhenReady()}
}
function updateModalAudio(){
 if(!output)return;
 const {context,gain,filter}=output;
 const open=dlg.open&&!dlg.querySelector?.('#timeStudio, .timePreview');
 if(output.open===open)return;
 output.open=open;
 const now=context.currentTime,nyquist=context.sampleRate/2;
 gain.gain.setTargetAtTime(open ? .7 : 1,now,.035);
 filter.frequency.setTargetAtTime(open?Math.min(7000,nyquist):nyquist,now,.035)
}
function prepareAudio(){
 if(!output){
  // Create once, from a playback gesture, and reuse across track changes.
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context)return;
  let context;
  try{
   context=new Context();
   const filter=context.createBiquadFilter(),gain=context.createGain();
   filter.type='lowpass';
   filter.Q.value=-3;
   filter.frequency.value=context.sampleRate/2;
   const transport=context.createGain();
   transport.gain.value=0;
   filter.connect(gain);gain.connect(transport);transport.connect(context.destination);
   context.createMediaElementSource(audio).connect(filter);
   output={context,filter,gain,transport,open:false};
   updateModalAudio()
  }catch{context?.close();return}
 }
 if(output.context.state!=='running')output.context.resume().catch(()=>{})
}
function playAudio(){
 timingManually=false;
 if(!audioReady)return audioChooser(true);
 clearTimeout(pauseTimer);pauseTimer=null;
 prepareAudio();
 if(!audio.paused)return fadeInWhenReady();
 if(output){
  output.transport.gain.cancelScheduledValues(output.context.currentTime);
  output.transport.gain.value=0
 }
 audio.play().catch(()=>toast('Could not play this audio.'))
}
function togglePlay(){
 if(audio.paused||pauseTimer)return playAudio();
 if(!output)return audio.pause();
 fadePlayback(0);
 pauseTimer=setTimeout(()=>{pauseTimer=null;audio.pause()},24)
}
function setRate(value){rate=value;audio.playbackRate=value;write('speed',rate);$('speed').innerHTML=value+'×'+icon('keyboard_arrow_down')}
function playState(){
 const playing=!audio.paused;
 if(!playing)timingManually=false;
 $('play').innerHTML=icon(playing?'pause':'play_arrow');$('play').setAttribute('aria-label',playing?'Pause':'Play');
 if(tipOwner===$('play'))showKeyTip(tipOwner);
 cancelAnimationFrame(raf);loop()
}
audio.onplay=audio.onpause=playState;
audio.onplaying=fadeInWhenReady;
audio.onseeked=()=>{
 if(jumpTimer||audio.seeking||!audioReady)return;
 pendingTime=null;fadeInWhenReady();updatePlayer()
};
new ResizeObserver(renderWave).observe($('wave'));

 document.addEventListener('pointerup',e=>{if(e.target.closest('button')&&!dlg.open)document.activeElement?.blur()});
// Haptics are optional. Never let device restrictions interrupt playback.
function pulse(ms){
 try{navigator.vibrate?.(ms)}catch{}
}
for(const id of ['rewind','play','forward','prev','next']){
 $(id).addEventListener('click',e=>{
  if(e.detail>0)pulse(id==='prev'||id==='next'?18:10)
 })
}
const timeline=$('seek');
let scrub=null,scrubTarget=null;
function focusScrub(target){
 if(target===scrubTarget)return;
 // Keep the faster gradient timing through the outgoing glow.
 if(scrubTarget?.matches?.('.gradient .word')){
  const previous=scrubTarget;
  setTimeout(()=>{if(previous!==scrubTarget)previous.classList.remove('scrubGlow')},60)
 }
 scrubTarget?.classList.remove('scrubFocus');
 scrubTarget=target;
 if(scrubTarget?.matches?.('.gradient .word'))scrubTarget.classList.add('scrubGlow');
 scrubTarget?.classList.add('scrubFocus')
}
function endScrub(){
 if(scrub?.frame!=null){
  cancelAnimationFrame(scrub.frame);
  updatePlayer()
 }
 scrub=null;
 focusScrub(null)
}
timeline.addEventListener('pointerdown',e=>{
 if(timeline.disabled||!e.isPrimary||e.button!==0)return;
 scrub={id:e.pointerId,x:e.clientX,moved:false,dragged:false,last:performance.now()};
 pulse(7)
});
timeline.addEventListener('pointermove',e=>{
 if(scrub?.id===e.pointerId&&Math.abs(e.clientX-scrub.x)>=3)scrub.moved=true
});
function scrubTick(){
 if(!scrub?.moved)return;
 scrub.dragged=true;
 const now=performance.now();
 if(now-scrub.last>=45){pulse(4);scrub.last=now}
}
// A pointer can be released outside the range on desktop.
window.addEventListener('pointerup',e=>{
 if(scrub?.id!==e.pointerId)return;
 if(scrub.dragged)pulse(7);
 endScrub()
},true);
window.addEventListener('pointercancel',e=>{
 if(scrub?.id===e.pointerId)endScrub()
},true);
window.addEventListener('blur',endScrub);
// Preview the thumb while dragging. Commit one seek on release.
timeline.oninput=e=>{
 scrubTick();
 timingManually=false;
 previewTime=e.target.valueAsNumber;
 if(scrub?.dragged){
  const cue=playingGroup(cues,previewTime);
  focusScrub(cue?.node?.closest('.word, .lyric')??null);
  // Playback already paints once per frame. Coalesce paused input bursts too.
  if(audio.paused&&scrub.frame==null)scrub.frame=requestAnimationFrame(()=>{
   scrub.frame=null;
   updatePlayer()
  });
  return
 }
 updatePlayer()
};
$('seek').onchange=e=>{if(previewTime!=null){seek(e.target.valueAsNumber);save(false,false)}};
$('seek').onpointercancel=()=>{previewTime=null;updatePlayer()};
$('seek').onpointerup=()=>{if(previewTime!=null){seek(previewTime);save(false,false)}$('seek').blur()};
const volumeButton=$('mute'),volumePanel=$('volumePanel'),volumeSlider=$('volume');
function setVolume(v){
 // A squared gain curve gives finer control at low listening levels.
 audio.volume=(v/100)**2;audio.muted=v===0;
 volumeSlider.value=v;
 volumeSlider.style.setProperty('--level',v+'%');
 volumeSlider.setAttribute('aria-valuetext',v+'%');
 $('volumeLevel').value=v+'%';
 const symbol=v===0?'volume_off':v<=33?'volume_mute':v<=66?'volume_down':'volume_up';
 volumeButton.innerHTML=icon(symbol);
 volumeButton.title='Volume '+v+'%';
 volumeButton.setAttribute('aria-label',volumeButton.title);
 write('volume',v)
}
function showVolume(open){
 volumePanel.inert=!open;volumePanel.hidden=!open;
 volumeButton.setAttribute('aria-expanded',open);
 if(open){closePop();volumeSlider.focus({preventScroll:true})}
}
volumeSlider.oninput=e=>setVolume(e.target.valueAsNumber);
volumeButton.onclick=()=>showVolume(volumePanel.hidden);
for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
 if(!volumePanel.hidden&&!$('volumeControl').contains(e.target))showVolume(false)
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!volumePanel.hidden){
  showVolume(false);volumeButton.focus({preventScroll:true})
 }
});
click('playerAppearance',themeDialog);
click('play',togglePlay);click('forward',()=>seek(position()+5000));click('rewind',()=>seek(position()-5000));
const playbackRates=[.5,.75,1,1.25,1.5,1.75,2];
click('speed',()=>{

 menu($('speed'),playbackRates.map(v=>[v+'×',v===rate?'check':'',()=>setRate(v),v===rate?'accent':'']))
});
click('next',()=>sync(1));click('prev',()=>sync(-1));
for(const mode of ['line','word'])click(mode+'Mode',()=>{
 closeDrawer();switchMode(mode)
});
click('undo',()=>historyMove(undo,redo));click('redo',()=>historyMove(redo,undo));
click('load',savedSongs);click('export',exportMenu);
function detach(){
 confirmAction('Detach audio?','Keep your lyrics and timings without the audio. You can attach another recording later.','Detach',()=>{
 const old=p.audio;delete p.demo;delete p.audio;p.pos=0;
 activate(p,null,null,true);releaseAudio(old)
 },{destructive:true})
}
function songOptions(){
 menu($('song'),[
 ['Choose audio','headphones',audioChooser],
 ...(p.demo||p.audio?[['Detach audio','link_off',detach]]:[]),
 ['Edit song details','edit',()=>songForm(true)]
 ])
}
click('song',songOptions);
let theme;try{theme=localStorage.getItem('vc:theme')||'dark'}catch{theme='dark'}
function paint(){applyTheme(theme);renderWave()}
let showSplits=read('showSplits',true)!==false;
function applySplitVisibility(){
 $('splitMarkers')?.setAttribute('aria-checked',String(showSplits))
}
applySplitVisibility();
function themeDialog(){
 const choices=(items,current)=>items.map(([id,title,ic])=>button(id,title+(current===id?icon('check'):''),ic,'choice '+(current===id?'accent':''))).join('');
 modal('Appearance',choices([['light','Light','light_mode'],['dark','Dark','dark_mode'],['midnight','Midnight','midnight'],['system','Follow system','settings_brightness']],theme)+
  '<hr>'+choices([['gradient','Gradient highlight','contrast'],['block','Block highlight','match_word']],gradient?'gradient':'block')+
  '<hr><button id="splitMarkers" class="choice" role="switch">'+icon('format_align_left')+
  'Show word split markers<span class="switchTrack" aria-hidden="true"></span></button>'+
  '<button id="breakSetting" class="choice" role="switch" aria-checked="'+showBreaks+'">'+icon('more_vert')+
  'Show instrumental breaks<span class="switchTrack" aria-hidden="true"></span></button>'+
  '<button id="countdownSetting" class="choice" role="switch" aria-checked="'+showCountdown+'">'+icon('schedule')+
  'Show countdown during breaks<span class="switchTrack" aria-hidden="true"></span></button>'+
  '<label class="choice durationRow" for="minimumBreak">'+icon('pause')+'Minimum break duration'+
  '<span class="formatPicker"><select id="minimumBreak">'+breakDurations.map(n=>'<option value="'+n+'"'+(n===minimumBreak?' selected':'')+'>'+n+'s</option>').join('')+
  '</select>'+icon('keyboard_arrow_down')+'</span></label>',
  '<button id="appearanceHelp" aria-label="Help" title="Help">'+icon('help')+'</button>');
 click('appearanceHelp',()=>help(true));
 const durationPicker=$('minimumBreak');
 function updateBreakOptions(){
  durationPicker.disabled=$('countdownSetting').disabled=!showBreaks
 }
 updateBreakOptions();
 click('breakSetting',()=>{
  showBreaks=!showBreaks;
  $('breakSetting').setAttribute('aria-checked',String(showBreaks));
  updateBreakOptions();
  write('showBreaks',showBreaks);draw()
 });
 durationPicker.onchange=()=>{
  minimumBreak=Number(durationPicker.value);
  write('minimumBreak',minimumBreak);draw()
 };
 click('countdownSetting',()=>{
  showCountdown=!showCountdown;
  $('countdownSetting').setAttribute('aria-checked',String(showCountdown));
  write('showCountdown',showCountdown);paintBreaks(position())
 });
 applySplitVisibility();
 click('splitMarkers',()=>{
  showSplits=!showSplits;
  applySplitVisibility();
  write('showSplits',showSplits);draw()
 });
 function select(previous,id){
  if(previous===id)return;
  $(previous).classList.remove('accent');
  $(id).classList.add('accent');
  $(id).append($(previous).lastElementChild)
 }
 for(const id of ['gradient','block'])click(id,()=>{
  select(gradient?'gradient':'block',id);
  gradient=id==='gradient';write('highlight',id);draw()
 });
 for(let id of ['light','dark','midnight','system'])click(id,()=>{
  select(theme,id);theme=id;try{localStorage.setItem('vc:theme',id)}catch{}paint()
 })
}
function legal(section){
 modal('Legal',$('legalText').innerHTML);
 if(section)dlg.querySelector('[data-policy="'+section+'"]').open=true;
 for(const summary of dlg.querySelectorAll('summary'))summary.insertAdjacentHTML('afterbegin',icon('keyboard_arrow_down'))
}
function licenses(){
 const credits=[['Google Sans','SIL Open Font License 1.1','google-sans'],['Google Sans Flex','SIL Open Font License 1.1','flex'],['Noto Sans Mono','SIL Open Font License 1.1','noto-sans-mono'],['Material Symbols Rounded','Apache 2.0','icons'],['js-yaml','MIT','yaml'],['jsmediatags','BSD 3-Clause','tags']];
 modal('Licenses & credits','<p>Open a component to read its copyright notice and license.</p>'+credits.map(([name,type,id])=>'<details class="license"><summary>'+icon('keyboard_arrow_down')+esc(name)+' · '+type+'</summary><pre id="lic-'+id+'"></pre></details>').join('')+
 '<h3>Practice song</h3><p>“Tidal Light” is an original demo with fictional artist credit Mira Vale, an AI-generated instrumental backing track, original practice lyrics and custom cover art.</p>');
 for(let [,,id] of credits){
 const filename=id+'-license.'+(id==='tags'?'md':'txt'),pre=$('lic-'+id);
 fetch(filename).then(r=>{if(!r.ok)throw Error();return r.text()}).then(t=>pre.textContent=t).catch(()=>pre.innerHTML='<a href="'+filename+'">Read license</a>')
 }
}
const shortcuts={
 apply:['Enter'],zoomIn:['+'],zoomOut:['−'],zoomMod:['Mod'],
 play:['Space'],down:['↓'],up:['↑'],right:['→'],left:['←'],
 undo:['Mod','Z'],redo:['Mod','Shift','Z'],redoAlt:['Mod','Y'],save:['Mod','S']
};
function shortcutModifiers(device){
 const platform=device.userAgentData?.platform||device.platform||device.userAgent||'';
 if(/mac|iphone|ipad|ipod/i.test(platform))return ['Meta'];
 if(/win32|win64|windows|linux|cros|chrome os/i.test(platform))return ['Control'];
 return ['Control','Meta']
}
const modifiers=shortcutModifiers(navigator);
function keycaps(id){
 const labels={Control:'Ctrl',Meta:'⌘'};
 const cap=key=>'<kbd>'+(labels[key]||key)+'</kbd>';
 return '<span class="keys">'+shortcuts[id].map(key=>key==='Mod'?
  modifiers.map(cap).join(' / '):cap(key)).join(' + ')+'</span>'
}
// Native title tooltips cannot render individual keycaps.
const keyTip=document.createElement('div');
keyTip.id='keyTip';keyTip.hidden=true;keyTip.setAttribute('aria-hidden','true');
document.body.append(keyTip);
let tipOwner=null;
function hideKeyTip(){tipOwner=null;keyTip.hidden=true}
function showKeyTip(el){
 tipOwner=el;
 const host=el.closest('dialog')||document.body;
 if(keyTip.parentNode!==host)host.append(keyTip);
 keyTip.innerHTML=el.id==='editMode'?'Switch to '+modeLabel(el.dataset.targetMode):esc(el.dataset.tip||el.getAttribute('aria-label')||el.textContent)+keycaps(el.dataset.shortcut||el.id);
 keyTip.hidden=false;
 const r=el.getBoundingClientRect();
 // A modal can establish its own containing block. Anchor the tip explicitly
 // to its scrollable padding box, keeping viewport coordinates outside it.
 const modalHost=host!==document.body;
 const box=modalHost?host.getBoundingClientRect():{left:0,top:0};
 const left=modalHost?box.left+host.clientLeft:0;
 const top=modalHost?box.top+host.clientTop:0;
 const width=modalHost?host.clientWidth:innerWidth;
 const height=modalHost?host.clientHeight:innerHeight;
 Object.assign(keyTip.style,{position:modalHost?'absolute':'fixed',left:'0px',top:'0px',width:'max-content'});
 const x=Math.max(6,Math.min(width-keyTip.offsetWidth-6,r.left-left+(r.width-keyTip.offsetWidth)/2));
 const y=r.top-top<height/2?r.bottom-top+6:r.top-top-keyTip.offsetHeight-6;
 keyTip.style.left=(x+(modalHost?host.scrollLeft:0))+'px';
 keyTip.style.top=(y+(modalHost?host.scrollTop:0))+'px'
}
function bindKeyTip(el,id=el.id){
 el.dataset.shortcut=id;
 const keys=({zoomIn:'Plus',zoomOut:'-'})[id]||shortcuts[id]?.join('+');
 el.removeAttribute('title');
 if(keys)el.setAttribute('aria-keyshortcuts',keys.includes('Mod')?modifiers.map(mod=>keys.replace('Mod',mod)).join(' '):keys);
 el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')showKeyTip(el)});
 el.addEventListener('focus',()=>{if(el.matches(':focus-visible'))showKeyTip(el)});
 for(const event of ['pointerleave','blur','pointerdown'])el.addEventListener(event,hideKeyTip)
}
for(const id of ['undo','redo','play','editMode'])bindKeyTip($(id));
window.addEventListener('resize',hideKeyTip);
window.addEventListener('blur',hideKeyTip);
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideKeyTip()});
const helpOverlay=$('helpOverlay');
function closeHelp(){dismissPanel(helpOverlay)}
helpOverlay.addEventListener('cancel',e=>{e.preventDefault();closeHelp()});
// Compare the actual unwrapped text with its content box, including during
// dialog scale animations. Both examples share the largest size that fits.
function fitExamples(panel){
 const boxes=panel.querySelectorAll('.lyricExample');
 if(!panel.open||!boxes.length)return;
 const first=boxes[0],area=first.firstElementChild,ink=area.firstElementChild;
 first.style.removeProperty('font-size');
 const available=area.getBoundingClientRect().width;
 if(!available)return;
 let high=parseFloat(getComputedStyle(first).fontSize),low=0;
 if(ink.getBoundingClientRect().width>available){
  while(high-low>.05){
   const mid=(high+low)/2;
   first.style.fontSize=mid+'px';
   if(ink.getBoundingClientRect().width>available)high=mid;
   else low=mid
  }
  first.style.fontSize=low+'px'
 }
 boxes[1].style.fontSize=first.style.fontSize
}
const helpResize=new ResizeObserver(entries=>{
 for(const {target} of entries)fitExamples(target)
});
for(const panel of [dlg,helpOverlay])helpResize.observe(panel);
function refitHelp(){fitExamples(dlg);fitExamples(helpOverlay)}
window.addEventListener('resize',refitHelp);
document.fonts.addEventListener('loadingdone',refitHelp);
function help(overAppearance=false){
 const example=text=>{
  const html=parentheticalText([{text}]).render(text,text.length);
  // Apply the sweep to the inline text so each sample uses its own width.
  const sample=/^<em>[^<]*<\/em>$/.test(html)
   ?html.replace('<em>','<em class="ink sweeping">')
   :'<span class="ink sweeping">'+html+'</span>';
  return '<div class="lyric gradient lyricExample"><span class="sampleWidth">'+sample+'</span></div>'
 };
 const rows=[
  ['play','Play or pause'],['down','Sync line and advance'],['up','Clear previous line timing'],
  ['right','Sync word and advance'],['left','Clear previous word timing'],
  ['undo','Undo'],['redo','Redo'],['redoAlt','Redo'],['save','Save']
 ].map(([id,label])=>'<li>'+keycaps(id)+'<span>'+label+'</span></li>').join('');

 const content=`
  <h3>1. Open your song</h3>
  <p>Tap <strong>New project</strong>, then <strong>Open audio file</strong>. Choose the recording you want to sync the lyrics to. If you’d like to practice first, tap <strong>Open demo</strong> instead.</p>

  <h3>2. Add the lyrics</h3>
  <p>Open the menu at the top left and choose <strong>Import lyrics</strong>. Paste the lyrics with each line on a separate row. If the chorus repeats, include it each time it’s sung. Tap <strong>Import lyrics</strong>.</p>
  <p>If you already have a lyrics file, tap <strong>Choose lyrics file</strong> instead. To keep the words but redo the timing yourself, turn off <strong>Import timing</strong> before you choose the file.</p>

  <h3>3. Sync as you listen</h3>
  <p>Open the menu again and choose a <strong>Sync mode</strong>. Tap the first line or word, then press <strong>Play</strong>. The outline shows you which line or word to listen for next.</p>
  <p><strong>${modeLabel('Line')}</strong> — Tap the <span class="syncSample" role="img" aria-label="down arrow">${icon('arrow_downward')}</span>&nbsp;button as the singer starts each line.</p>
  <p><strong>${modeLabel('Word')}</strong> — Tap the <span class="syncSample" role="img" aria-label="right arrow">${icon('move_selection_right')}</span>&nbsp;button as the singer starts each word.</p>
  <p>Each tap sets the start time and moves the outline forward. If there’s a break in the singing, wait until you hear the next line before you tap again.</p>
  <p>If you tap too early or too late, tap the other sync arrow. This clears the time you just set and takes you back two seconds so you can try again.</p>

  <h3>4. Check your timing in <strong>${modeLabel('Edit mode')}</strong></h3>
  <p>Drag the playback bar back a few seconds and press <strong>Play</strong>. Watch for each line or word to light up just as you hear it.</p>
  <p>To make a correction, pause the song and tap the line or word you want to change. Tap the time beside the line, change the start or end time and tap <strong>Save timings</strong>. Play that part again to check your timing.</p>

  <h3>5. Export your lyrics</h3>
  <p>Tap <strong>Export</strong> and choose a file format under <strong>Lyrics</strong>. For example, choose <strong>LRC</strong> to save the start time of each line or <strong>Enhanced LRC</strong> to save the timing of each word. Enhanced LRC is available in <strong>${modeLabel('Word mode')}</strong>. Tap <strong>Download</strong>.</p>
  <p>To keep an editable copy of the whole project, tap <strong>Download .verspin</strong> in the same dialog. You can do this even if you haven’t finished syncing the song.</p>

  <h3>Sing along in <strong>${modeLabel('View mode')}</strong></h3>
  <p>Tap the pencil beside <strong>Export</strong> to hide the editing controls. Press <strong>Play</strong> and follow along as the lyrics light up. Tap the headphones to go back to <strong>${modeLabel('Edit mode')}</strong>.</p>

  <h3>Use parentheses for backing vocals</h3>
  <p>Put parentheses around backing vocals, echoes or ad-libs and sync them just as you would the rest of the lyrics. You’ll still see the parentheses in <strong>${modeLabel('Edit mode')}</strong>.</p>
  <p>In <strong>${modeLabel('View mode')}</strong>, the words inside the parentheses appear in italics and are slightly dimmer until they light up. For example, if you type “The quick brown fox (Brown fox)” on one line, it looks like this.</p>
  ${example('The quick brown fox (Brown fox)')}
  <p>If you put “(Brown fox)” on a line of its own, it looks like this instead.</p>
  ${example('(Brown fox)')}

  <h3>Slow down a fast part</h3>
  <p>If it’s hard to tap in time with the singer, tap <strong>1×</strong> and choose a slower speed. When you’re done syncing that part, tap the speed again and choose <strong>1×</strong> to hear it at the original speed.</p>

  <h3>Sync syllables</h3>
  <p>Tap the three dots beside a line and choose <strong>Edit line</strong>. Type <kbd>|</kbd> wherever you want to split a word, as in <strong>but|ter|fly</strong>. Tap the check mark to save the line.</p>
  <p>In <strong>${modeLabel('Word mode')}</strong>, tap once for each syllable as you hear it. When you export the lyrics, the syllables still form a single word.</p>

  <h3>Adjust timing on the timeline</h3>
  <p>The timeline is currently available only on computers and tablets. In <strong>${modeLabel('Edit mode')}</strong>, tap a line or word, then tap the time beside the line. If you don’t see the timeline below the start and end times, try making the window wider or turning your tablet sideways.</p>
  <p>Each block shows when a line or word starts and ends. Tap any block to select it. The first block you selected stays highlighted so you can find it again. The times above the timeline always belong to the selected block.</p>
  <p>The waveform behind the blocks shows where the recording gets louder and quieter. Tap an empty spot just before the part you want to hear, then press <strong>Play</strong>. Watch where the thin vertical line is when you hear the singer start the word.</p>
  <p>If a word starts and ends too late, drag the middle of its block to the left. This moves both times by the same amount. If it starts on time but stays lit too long, drag just the right edge to the left. Drag the left edge to change only the start time.</p>
  <p>You can also type a time in either box or pause the song and tap <strong>Use player time</strong> beside the box you want to change.</p>
  <p>Verspin usually ends a word when the next one starts. Drag the right edge of a block or enter an end time to set it manually. Tap <strong>Reset to auto</strong> beside <strong>End time</strong> to restore automatic timing.</p>
  <p>Drag the playhead or the time ruler to seek. Drag the background below the ruler or scroll to move along the song. To zoom in or out, tap <strong>+</strong> or <strong>−</strong> below the timeline, press ${keycaps('zoomIn')} or ${keycaps('zoomOut')}, or hold ${keycaps('zoomMod')} while you scroll.</p>
  <p>If two lines overlap, drag one block up or down to another track so you can see both. Tap <strong>Add track</strong> if you need more room. You can have up to six tracks.</p>
  <p>Tap <strong>Save timings</strong> to keep all the timing changes you made, or <strong>Cancel</strong> to discard them. Moving a line to an earlier start time can change its place in the lyrics. Moving it straight up or down won’t. When you close the timeline, the tracks disappear and the lyrics go back to a single list.</p>

  <hr style="margin-block:20px">
  <h3 id="appearanceGuide">Appearance</h3>
  <p>Open the menu and tap <strong>Appearance</strong> to change how Verspin looks.</p>
  <p>Choose <strong>Light</strong> for a pale background, <strong>Dark</strong> for dark gray or <strong>Midnight</strong> for black. <strong>Follow system</strong> changes the theme when your device switches between light and dark mode. On some phones, it uses Midnight for dark mode.</p>
  <p>With <strong>Gradient highlight</strong>, the highlight moves across each line or word as it’s sung. With <strong>Block highlight</strong>, the entire line or word lights up at once.</p>
  <p><strong>Show word split markers</strong> puts a thin line between syllables you’ve split in <strong>${modeLabel('Edit mode')}</strong>. Turning it off hides the markers and keeps the timing of each syllable.</p>
  <p><strong>Show instrumental breaks</strong> shows three dots in <strong>${modeLabel('View mode')}</strong> when the singing stops. Tap the dots to play from the start of the break.</p>
  <p>Turn on <strong>Show countdown during breaks</strong> to see how many seconds are left before the next line starts.</p>
  <p><strong>Minimum break duration</strong> determines which pauses count as breaks. For example, choose <strong>5s</strong> to show the dots only when there are at least five seconds between lines.</p>
  <hr style="margin-block:20px">
  <h3>Keyboard shortcuts</h3>
  <ul class="shortcutList">${rows}</ul>
  <h3>Storage</h3>
  <p>Verspin saves your projects automatically in this browser. Tap <strong>Load</strong> to find a project by song title or artist. Clearing your browser’s site data can erase your projects, so make a backup first.</p>
  <p>To open a <strong>.verspin</strong> file you downloaded earlier, tap <strong>Load</strong>, then <strong>Upload project</strong> and choose the file on your device.</p>
  <p>To back up a project to Google Drive, open <strong>Cloud sync</strong> in the menu and sign in. Tap <strong>Load</strong>, then <strong>Cloud projects</strong>. Choose <strong>This device</strong> to upload a project or <strong>Google Drive</strong> to download one.</p>
  <p>If you make more changes, upload the project again to update your backup. Verspin doesn’t send changes to Google Drive automatically.</p>`;
 if(!overAppearance){
  modal('How to sync',content);
  fitExamples(dlg);
  return
 }
 helpOverlay.innerHTML='<div class="panelrow"><h2 id="helpTitle">How to sync</h2><button id="closeHelp" aria-label="Close Help">'+icon('close')+'</button></div>'+content;
 click('closeHelp',closeHelp);
 showPanel(helpOverlay);
 fitExamples(helpOverlay);
 helpOverlay.scrollTop=helpOverlay.querySelector('#appearanceGuide').offsetTop-74
}
const drawer=$('drawer');
// Observe native Escape dismissals too.
const modalObserver=new MutationObserver(updateModalAudio);
modalObserver.observe(dlg,{attributeFilter:['open'],childList:true});
function placeSong(){
 closePop();
 $(compact.matches?'mobileSong':'barSong').append($('song'))
}
$('song').setAttribute('aria-expanded','false');
compact.addEventListener('change',placeSong);placeSong();
function openDrawer(){
 closePop();showPanel(drawer);drawer.querySelector('.drawerBody').scrollTop=0;
 $('menu').setAttribute('aria-expanded','true')
}
function closeDrawer(){
 closePop();
 dismissPanel(drawer);
 $('menu').setAttribute('aria-expanded','false')
}
click('menu',openDrawer);click('closeMenu',closeDrawer);
dlg.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
drawer.addEventListener('cancel',e=>{
 e.preventDefault();
 closeDrawer()
});
// One Back step for the whole modal flow, including drawer-to-dialog handoffs.
// Help over Appearance adds a second step.
let removingStep=false;
function syncDialogHistory(){
 if(removingStep)return;
 const overlay=$('cloudOverlay');
 const depth=overlay.open&&!overlay.inert||helpOverlay.open&&!helpOverlay.inert?2:(dlg.open&&!dlg.inert)||(drawer.open&&!drawer.inert)?1:0;
 const current=Number(history.state?.verseCueDialog)||0;
 if(depth>current){
  history.pushState({verseCueDialog:depth},'')
 }else if(depth<current){
  removingStep=true;
  history.go(depth-current)
 }
}
const dialogHistory=new MutationObserver(syncDialogHistory);
for(const panel of [dlg,drawer,helpOverlay,$('cloudOverlay')])dialogHistory.observe(panel,{attributeFilter:['open','inert']});
window.addEventListener('popstate',event=>{
 const cleanup=removingStep;
 removingStep=false;
 if(!cleanup&&$('cloudOverlay').open&&event.state?.verseCueDialog!==2)cloud.cancel();
 if(!cleanup&&helpOverlay.open&&!helpOverlay.inert&&event.state?.verseCueDialog!==2)closeHelp();
 if(!cleanup&&!event.state?.verseCueDialog){
  if(dlg.open&&!dlg.inert)closeDialog();
  else if(drawer.open)closeDrawer()
 }
 syncDialogHistory()
});
window.addEventListener('pageshow',syncDialogHistory);
drawer.addEventListener('click',e=>{
 if(e.target===drawer&&e.clientX>=drawer.getBoundingClientRect().right)closeDrawer()
});
drawer.querySelector('.drawerBody').addEventListener('scroll',closePop);
const sections=[
 [
  ['import','Import lyrics','upload_file',openImport],
  ['plainText','Save plain text','description',()=>p.lines.length?download('txt'):toast('Add lyrics first.')],
  ['clearTimings','Clear timings','ink_eraser',()=>confirmAction('Clear all timings?','This keeps the lyrics and removes every start and end time. You can undo this.','Clear timings',()=>change(()=>{p.lines=p.lines.map(untimed);p.cur=[0,0];checking=false}),{destructive:true})]
 ],
 [
  ['drawerNew','New project','add',()=>songForm()],
  ['drawerAudio','Open audio','audio_file',audioChooser],
  ['drawerLoad','Load project','folder_open',savedSongs],
  ['drawerCloud','Cloud sync','cloud',()=>cloud.settings()]
 ],
 [
  ['drawerTheme','Appearance','contrast',themeDialog],
  ['drawerHelp','Help &amp; shortcuts','help',help],
  ['drawerLicenses','Licenses & credits','info',licenses],
  ['drawerLegal','Legal','description',legal]
 ]
];
$('drawerItems').innerHTML=sections.map(group=>'<div class="navGroup">'+group.map(([id,title,ic])=>button(id,title,ic)).join('')+'</div>').join('');
for(const [id,,,fn] of sections.flat())click(id,()=>{closeDrawer();fn()});
document.addEventListener('keydown',e=>{
 if(p===home||dlg.open||drawer.open)return;
 if(e.key==='Escape')return closePop();
 if(!pop.hidden)return;
 const cmd=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
 if(cmd&&['s','z','y'].includes(k)){
 e.preventDefault();if(k==='s')save(true);else if(k==='y'||e.shiftKey)historyMove(redo,undo);else historyMove(undo,redo);return
 }
 if(e.target.matches('input,textarea,select')||cmd||e.altKey)return;
 if(e.code==='Space'&&(!e.target.matches('button:focus-visible')||e.target===$('play'))){e.preventDefault();if(!e.repeat)togglePlay();return}
 if(p.viewOnly||switching)return;
 const dirs=wordMode()?['ArrowLeft','ArrowRight']:['ArrowUp','ArrowDown'];
 if(dirs.includes(e.key)){e.preventDefault();if(!e.repeat)sync(e.key===dirs[0]?-1:1)}
});
// System media controls share the player's clock and seek behavior.
const session=navigator.mediaSession;
function clearSession(){
 if(!session)return;
 try{session.metadata=null;session.playbackState='none';session.setPositionState?.()}catch{}
}
function publishTrack(){
 if(!session||!currentMedia||!audioReady)return;
 const cover=currentMedia.art?{src:artURL,type:currentMedia.art.type}:
  p.demo?{src:'cover.svg',type:'image/svg+xml',sizes:'any'}:
  {src:'media-cover.png',type:'image/png',sizes:'576x576'};
 try{
  session.metadata=new MediaMetadata({
   title:p.title,artist:p.artist?.trim()||currentMedia.artist?.trim()||'From Verspin',
   album:currentMedia.album||'',artwork:[cover]
  })
 }catch{}
 syncSession()
}
function syncSession(){
 if(!audioReady||!session)return;
 const {duration,currentTime,playbackRate,paused}=audio;
 try{session.playbackState=paused?'paused':'playing'}catch{}
 if(Number.isFinite(duration)&&duration>0)try{
  session.setPositionState?.({duration,position:Math.max(0,Math.min(currentTime,duration)),playbackRate})
 }catch{}
}
if(session){
 const handlers={
  play:playAudio,
  pause:()=>{if(!audio.paused&&!pauseTimer)togglePlay()},
  seekbackward:()=>seek(position()-5000),
  seekforward:()=>seek(position()+5000),
  seekto:({seekTime})=>{if(Number.isFinite(seekTime))seek(Math.round(seekTime*1000))}
 };
 // Some system players expose only track buttons for a single recording.
 handlers.previoustrack=handlers.seekbackward;
 handlers.nexttrack=handlers.seekforward;
 for(const [action,handler] of Object.entries(handlers)){
  try{session.setActionHandler(action,details=>{if(audioReady)handler(details)})}catch{}
 }
 for(const event of ['play','playing','pause','seeked','ratechange','durationchange','ended']){
  audio.addEventListener(event,syncSession)
 }
}
window.addEventListener('pagehide',()=>save(false,false));
document.addEventListener('visibilitychange',()=>{if(document.hidden)save(false,false)});
setInterval(()=>{if(!audio.paused&&!scrub?.dragged)save(false,false)},4000);
for(const query of [systemTheme,compact,hdrScreen,hdrVideo])query.addEventListener('change',paint);
paint();setRate(rate);setVolume(read('volume',80));loadTrack();draw(true);rememberCurrent();
const policyPage=location.pathname.match(/\/(privacy|terms)\.html$/);
if(policyPage){
 // Closing the dialog returns to the editor URL. Keep the direct link on reload.
 if(!history.state?.verseCueDialog){
  history.replaceState(null,'','./');
  history.pushState({verseCueDialog:1},'',policyPage[1]+'.html')
 }
 legal(policyPage[1])
}

