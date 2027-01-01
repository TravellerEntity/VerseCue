'use strict';
// Store the decoded sample envelope separately from the small overview bars.
// A min/max pyramid preserves short transients when zooming out.
const timelineAudio=new WeakMap();
function peakLevels(buffer){
 const n=buffer.length,rate=buffer.sampleRate,levels=[];
 let low=buffer.getChannelData(0).slice(),high=low;
 for(let c=1;c<buffer.numberOfChannels;c++){
  if(c===1)high=low.slice();
  const data=buffer.getChannelData(c);
  for(let k=0;k<n;k++){
   low[k]=Math.min(low[k],data[k]);high[k]=Math.max(high[k],data[k])
  }
 }
 for(let step=1;;step*=4){
  levels.push({low,high,step});
  if(low.length<=128)break;
  const a=new Float32Array(Math.ceil(low.length/4)),b=new Float32Array(a.length);
  for(let k=0;k<low.length;k++){
   const i=k>>2;
   if(k%4===0){a[i]=low[k];b[i]=high[k]}
   else{a[i]=Math.min(a[i],low[k]);b[i]=Math.max(b[i],high[k])}
  }
  low=a;high=b
 }
 return {levels,rate}
}
function timelinePeaks(file){
 if(!timelineAudio.has(file)){
  timelineAudio.set(file,file.arrayBuffer().then(bytes=>new OfflineAudioContext(1,1,12000).decodeAudioData(bytes)).then(peakLevels))
 }
 return timelineAudio.get(file)
}
function makeTimeline(project,i,j,at,length){
 const words=project.mode==='word',lines=structuredClone(project.lines),items=[];
 const anchor=words?lines[i].words[j]:lines[i];
 // Never write a proposed cursor time back to a different, untouched cue.
 const missing=anchor.t==null;
 if(missing){anchor.t=Math.max(0,Math.min(at,length?length-1:Infinity));if(words&&!j)lines[i].t=anchor.t}
 const original=lines.slice();
 const untouched=missing?structuredClone(project.lines[i]):null;
 let proposed=missing;
 for(const l of lines){
  (words?l.words:[l]).forEach((part,index)=>{
   if(part.t!=null)items.push({l,part,index,key:items.length,lane:0})
  })
 }
 const home=items.find(c=>c.part===anchor);
 let tracks=2;
 function calculate(){
  const plan=timingPlan({mode:project.mode,lines},length);
  const order=new Map(lines.map((l,k)=>[l,k]));
  for(const c of items){
   const row=plan[order.get(c.l)];
   c.end=words?row.ends[c.index]:row.end
  }
 }
 calculate();
 const edges=[];
 for(const c of items.slice().sort((a,b)=>a.part.t-b.part.t)){
  let lane=edges.findIndex(t=>t<=c.part.t);
  if(lane<0)lane=edges.length;
  if(lane>=6)lane=edges.indexOf(Math.min(...edges));
  edges[lane]=Math.max(edges[lane]||0,c.end);
  c.lane=lane
 }
 tracks=Math.max(2,edges.length);
 function revise(c,start,end,reset=false){
  const a=c.part,old=a.t,l=c.l;
  if(c===home)proposed=false;
  if(old!==start){
   if(words){
    const prev=l.words[c.index-1];
    if(prev&&prev.end!=null&&prev.end===old&&!!prev.bg===!!a.bg)
     prev.end=start>prev.t?start:null;
    if(!c.index)l.t=start;
    if(start==null&&a===l.words.at(-1)&&a.end===l.end)l.end=null;
    if(start!=null&&start>=l.end)l.end=null;
    if(start>=l.manualEnd||(!c.index&&start==null))delete l.manualEnd
   }else{
    l.words[0].t=start;
    if(start!=null&&start>=l.words[0].manualEnd)delete l.words[0].manualEnd
   }
   a.t=start;
   if(start==null||a.end<=start)a.end=null;
   // Reorder timed lines only. Untimed slots and word spelling stay intact.
   if((!words||!c.index)&&start!=null){
    const sorted=original.filter(row=>row.t!=null).sort((x,y)=>x.t-y.t);
    let k=0;
    original.forEach((row,n)=>{lines[n]=row.t==null?row:sorted[k++]})
   }
  }
  if(end==null)delete a.manualEnd;else a.manualEnd=end;
  if(reset)a.end=null;
  calculate()
 }
 function commit(c){
  if(proposed&&c!==home){
   // Selecting a neighbour is not consent to timestamp the untimed original.
   if(words){
    Object.assign(home.part,untouched.words[home.index]);
    if(!home.index)home.l.t=untouched.t
   }else{
    home.l.t=untouched.t;home.l.words[0].t=untouched.words[0].t
   }
   if(!words||!home.index){lines.splice(lines.indexOf(home.l),1);lines.splice(i,0,home.l)}
  }
  if(project.draft&&original[project.draft.i])project.draft.i=lines.indexOf(original[project.draft.i]);
  project.lines=lines;project.cur=[lines.indexOf(c.l),c.index]
 }
 return {items,home,tracks,revise,commit,lines,missing,setLength(value){length=value;calculate()}}
}
function desktopTime(i,j,field){
 let length=duration();
 const model=makeTimeline(p,i,j,position(),length);
 const {items,home}=model;
 const laneFree=(cue,lane)=>!items.some(c=>c!==cue&&c.lane===lane&&c.part.t<cue.end&&cue.part.t<c.end);
 function settle(c){
  if(laneFree(c,c.lane))return;
  for(let k=0;k<tracks;k++)if(laneFree(c,k)){c.lane=k;return}
 }
 let active=home,tracks=model.tracks,drag=null,peaks=null,frame=0,disposed=false;
 let limit=length||Infinity;
 const zoomButton=(id,name,sign)=>'<button id="'+id+'" aria-label="'+name+'" title="'+name+'" aria-keyshortcuts="'+(sign==='+'?'Plus':'-')+'">'+sign+'</button>';
 modal('Edit '+p.mode+' time',
  '<section id="timeStudio"><div class="editCaption"><strong id="cueName"></strong><button id="homeCue">Original '+p.mode+'</button></div>'+
  '<div class="editFields"><div>'+field('clock','Start time',null)+'</div><div><button id="autoEnd" title="Follow the next cue or song boundary">Auto</button>'+field('endClock','End time',null)+'</div></div>'+
  '<div id="timeViewport" tabindex="0" aria-label="Timing tracks"><canvas aria-hidden="true"></canvas><div id="timeClips"></div><div id="timeHead"></div></div>'+
  '<div class="editTools"><div class="zoomGroup">'+zoomButton('lessTime','Zoom out','−')+zoomButton('moreTime','Zoom in','+')+'</div>'+
  '<button id="addLane">'+icon('add')+'Add track</button><small id="waveNotice"></small>'+
  '<button id="timePlay" class="accent"></button><span id="timePosition" class="mono"></span></div></section>'+
  actions(button('clear','Clear')+primary('apply','Apply')));
 const studio=$('timeStudio'),view=$('timeViewport'),container=$('timeClips'),canvas=view.querySelector('canvas');
 const ctx=canvas.getContext('2d'),clock=$('clock'),endClock=$('endClock'),head=$('timeHead');
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const laneHeight=52,top=34;
 const nodes=new Map();
 let width=view.clientWidth||800;
 let scale=clamp(width/Math.max(1800,(home.end-home.part.t)*3),.02,1);
 let left=(home.part.t+home.end)/2-width/scale/2;
 const x=t=>(t-left)*scale;
 const toTime=px=>Math.round(left+px/scale);
 function bounds(){
  const last=length||items.reduce((end,c)=>Math.max(end,c.end||0),position())+30000;
  left=clamp(left,-width*.45/scale,Math.max(-width*.45/scale,last-width*.55/scale))
 }
 function center(c){
  left=c.part.t-width/scale*.5+Math.min((c.end-c.part.t)/2,width/scale*.3);
  paint()
 }
 function zoom(factor,px=width/2){
  const fixed=left+px/scale;
  scale=clamp(scale*factor,.003,6);
  left=fixed-px/scale;paint()
 }
 function paint(){
  if(disposed)return;
  width=view.clientWidth||width;bounds();
  view.style.height=(top+tracks*laneHeight+6)+'px';
  const h=view.clientHeight,dpr=window.devicePixelRatio||1;
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(h*dpr);
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const style=getComputedStyle(view),color=name=>style.getPropertyValue('--'+name);
  const step=[1,2,5,10,20,50,100,200,250,500,1000,2000,5000,10000,15000,30000,60000,120000].find(n=>n*scale>=89)||120000;
  ctx.font='500 11px "Noto Sans Mono",monospace';ctx.textAlign='center';
  const last=toTime(width);
  const decimals=step>=1000?0:step%100===0?1:step%10===0?2:3;
  for(let t=Math.max(0,Math.ceil(left/step)*step);t<=last&&t<=limit;t+=step){
   const px=Math.round(x(t))+.5;
   ctx.fillStyle=color('muted');
   const [whole,fraction]=time(t).split('.');
   ctx.fillText(whole+(decimals?'.'+fraction.slice(0,decimals):''),px,19);
   ctx.globalAlpha=.45;ctx.fillStyle=color('edge');ctx.fillRect(px,25,1,h-25);
   ctx.globalAlpha=1
  }
  ctx.fillStyle=color('edge');ctx.globalAlpha=.55;
  for(let k=0;k<tracks;k++)ctx.fillRect(0,top+k*laneHeight-2,width,1);
  if(peaks){
   const samples=peaks.rate/(scale*1000);
   const level=peaks.levels.filter(l=>l.step<=samples).at(-1)||peaks.levels[0];
   const rate=peaks.rate/1000/level.step,mid=(top+h)/2,amp=(h-top)*.49;
   ctx.fillStyle=color('accent');ctx.globalAlpha=.32;
   for(let n=0;n<width;n++){
    const a=Math.floor((left+n/scale)*rate),b=Math.ceil((left+(n+1)/scale)*rate);
    if(a<0||a>=level.low.length)continue;
    let min=0,max=0;
    for(let k=a;k<b&&k<level.low.length;k++){min=Math.min(min,level.low[k]);max=Math.max(max,level.high[k])}
    ctx.fillRect(n,mid-max*amp,1,Math.max(1,(max-min)*amp))
   }
  }
  ctx.globalAlpha=1;
  const visible=new Set();
  for(const c of items){
   if(c.part.t==null)continue;
   const a=x(c.part.t),b=x(c.end);
   if(b<0||a>width)continue;
   visible.add(c);
   let el=nodes.get(c);
   if(!el){
    el=document.createElement('button');el.className='timeClip';el.dataset.key=c.key;
    el.innerHTML='<i data-edge="start"></i><span></span><i data-edge="end"></i>';
    el.children[1].textContent=c.part.text.trim();
    el.onclick=e=>{if(e.detail===0)select(c)};
    nodes.set(c,el);container.append(el)
   }
   el.classList.toggle('origin',c===home);
   el.classList.toggle('picked',c===active);
   el.setAttribute('aria-pressed',String(c===active));
   el.title=c.part.text.trim()+' · '+time(c.part.t)+' – '+time(c.end);
   el.style.left=a+'px';el.style.width=Math.max(5,b-a-2)+'px';
   el.style.top=(top+4+c.lane*laneHeight)+'px';
   el.style.setProperty('--indent',Math.max(0,-a+10)+'px')
  }
  for(const [c,el] of nodes)if(!visible.has(c)){el.remove();nodes.delete(c)}
  $('addLane').disabled=tracks>=6;
  $('lessTime').disabled=scale<=.003;$('moreTime').disabled=scale>=6;
  player()
 }
 function fields(typing=false){
  const a=active.part;
  $('cueName').textContent=a.text.trim();
  $('homeCue').hidden=active===home;
  if(!typing){
   clock.value=a.t==null?'':time(a.t);
   endClock.value=a.manualEnd==null?'':time(a.manualEnd)
  }
  endClock.placeholder=active.end==null?'MM:SS.mmm':time(active.end);
  const auto=$('autoEnd');
  auto.textContent=a.manualEnd!=null?'Manual':a.end!=null?'Imported':'Auto';
  auto.setAttribute('aria-pressed',String(a.manualEnd==null&&a.end==null));
  auto.title=auto.textContent==='Auto'?'End follows timing automatically':'Reset to automatic end';
  message('')
 }
 function select(c){
  active=c;fields();paint()
 }
 function typed(final=false){
  const t=parseTime(clock.value),raw=endClock.value.trim(),end=parseTime(raw);
  if(!Number.isSafeInteger(t)||t<0||t>=limit){
   if(final)message('Enter a valid start time within the song.');
   return false
  }
  if(raw&&(!Number.isSafeInteger(end)||end<=t||end>limit)){
   if(final)message('End time must be after the start and within the song.');
   return false
  }
  model.revise(active,t,end);
  fields(true);
  if(x(t)<0||x(t)>width)center(active);else paint();
  return true
 }
 for(const input of [clock,endClock]){
  input.oninput=()=>typed();
  input.onchange=()=>{if(typed(true)){settle(active);fields();paint()}};
  click(input.id+'Now',()=>{input.value=time(position());typed(true)})
 }
 click('autoEnd',()=>{model.revise(active,active.part.t,null,true);fields();paint()});
 click('homeCue',()=>{select(home);center(home)});
 click('addLane',()=>{tracks=Math.min(6,tracks+1);paint()});
 click('lessTime',()=>zoom(1/1.35));click('moreTime',()=>zoom(1.35));
 view.addEventListener('wheel',e=>{
  e.preventDefault();
  if(drag)return;
  const delta=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*(e.deltaMode===1?16:e.deltaMode===2?width:1);
  if(e.ctrlKey||e.metaKey)zoom(Math.exp(-clamp(delta,-240,240)*.0025),e.clientX-view.getBoundingClientRect().left);
  else{left+=delta/scale;paint()}
 },{passive:false});
 function key(e){
  if(!dlg.open||!studio.isConnected||drag)return;
  if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();$('apply').click();return}
  if(['+','=','-'].includes(e.key)){
   e.preventDefault();zoom(e.key==='-'?1/1.35:1.35)
  }
 }
 dlg.addEventListener('keydown',key);
 view.onpointerdown=e=>{
  if(e.button!==0||drag)return;
  e.preventDefault();view.focus({preventScroll:true});
  const node=e.target.closest('.timeClip'),c=node&&items[+node.dataset.key];
  if(c)select(c);
  const edge=e.target.dataset.edge;
  drag={id:e.pointerId,c,edge,px:e.clientX,py:e.clientY,left,start:c?.part.t,end:c?.end,manual:c?.part.manualEnd,lane:c?.lane};
  view.setPointerCapture(e.pointerId);
  view.style.cursor=c?(edge?'ew-resize':'grabbing'):'grabbing'
 };
 view.onpointermove=e=>{
  const d=drag;
  if(!d||d.id!==e.pointerId)return;
  const dx=e.clientX-d.px,dy=e.clientY-d.py;
  if(!d.moved&&Math.hypot(dx,dy)<3)return;
  d.moved=true;
  if(!d.c){left=d.left-dx/scale;paint();return}
  const delta=Math.round(dx/scale),c=d.c;
  if(d.edge==='end')model.revise(c,d.start,clamp(d.end+delta,d.start+1,limit));
  else if(d.edge==='start'){
   const t=clamp(d.start+delta,0,Math.min(limit,d.end)-1);
   model.revise(c,t,d.manual);
   if(c.end!==d.end)model.revise(c,t,d.end)
  }else{
   c.lane=clamp(d.lane+Math.round(dy/laneHeight),0,tracks-1);
   const t=clamp(d.start+delta,0,Math.max(0,limit-(d.end-d.start)));
   const end=t+d.end-d.start;
   if(t===d.start&&!d.changed){paint();return}
   d.changed=true;
   model.revise(c,t,d.manual==null?null:end);
   if(c.end!==end)model.revise(c,t,end)
  }
  fields();paint()
 };
 function release(e){
  if(!drag||e.pointerId!==drag.id)return;
  if(drag.c&&drag.moved){settle(drag.c);paint()}
  if(!drag.c&&!drag.moved&&audioReady&&e.type==='pointerup')seek(toTime(e.clientX-view.getBoundingClientRect().left),false);
  drag=null;view.style.cursor=''
 }
 view.onpointerup=view.onpointercancel=view.onlostpointercapture=release;
 function player(){
  const at=position(),px=x(at);
  head.hidden=!audioReady||px<0||px>width;
  head.style.left=px+'px';
  const readout=$('timePosition');
  if(readout.textContent!==time(at))readout.textContent=time(at);
  const play=$('timePlay'),state=audio.paused?'Play':'Pause';
  if(play.title!==state){
   play.title=state;play.setAttribute('aria-label',state);
   play.innerHTML=icon(state==='Play'?'play_arrow':'pause')
  }
  play.disabled=!audioReady
 }
 function tick(){
  if(!dlg.open||!studio.isConnected)return dispose();
  player();frame=requestAnimationFrame(tick)
 }
 click('timePlay',()=>{
  if(audio.paused&&(x(position())<0||x(position())>width))seek(active.part.t,false);
  togglePlay()
 });
 function save(){
  closeDialog();change(()=>model.commit(active))
 }
 click('clear',()=>{model.revise(active,null,null);save()});
 click('apply',()=>{if(typed(true))save()});
 const observer=new ResizeObserver(paint);
 function dispose(){
  disposed=true;cancelAnimationFrame(frame);observer.disconnect();
  audio.removeEventListener('loadedmetadata',ready);
  dlg.removeEventListener('keydown',key);dlg.removeEventListener('close',dispose)
 }
 dlg.addEventListener('close',dispose);
 observer.observe(view);
 paint();fields();tick();
 const notice=$('waveNotice');
 function ready(){
  if(disposed)return;
  length=duration();limit=length||Infinity;model.setLength(length);
  fields(true);paint();
  const file=currentMedia?.file;
  notice.textContent=file?'Loading waveform…':'No audio';
  if(file)timelinePeaks(file).then(result=>{
   if(disposed)return;
   peaks=result;notice.textContent='';paint()
  }).catch(()=>{notice.textContent='Waveform unavailable'})
 }
 if(!audioReady&&(p.demo||p.audio)){
  notice.textContent='Loading audio…';
  audio.addEventListener('loadedmetadata',ready,{once:true})
 }else ready()
}
