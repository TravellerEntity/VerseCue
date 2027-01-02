'use strict';
const timelineAudio=new WeakMap();
// One energy sample per millisecond. Keep the smoothing window in audio time
// so zooming doesn't turn syllables into a series of individual oscillations.
function vocalEnvelope(buffer){
 const rate=buffer.sampleRate,n=buffer.length;
 const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
 const power=new Float64Array(Math.ceil(n*1000/rate));
 // Two Butterworth sections attenuate bass and high percussion in the display.
 function filter(hz,high){
  const k=Math.tan(Math.PI*Math.min(hz,rate*.45)/rate);
  const a=1/(1+Math.SQRT2*k+k*k);
  const b0=(high?1:k*k)*a,b1=(high?-2:2)*b0;
  const a1=2*(k*k-1)*a,a2=(1-Math.SQRT2*k+k*k)*a;
  let u=0,v=0;
  return x=>{
   const y=b0*x+u;
   u=b1*x-a1*y+v;v=b0*x-a2*y;
   return y
  }
 }
 const hp=filter(320,true),lp=filter(3800,false);
 for(let i=0;i<n;i++){
  let mono=0;
  for(let j=0;j<channels.length;j++)mono+=channels[j][i];
  const y=lp(hp(mono/channels.length));
  power[Math.floor(i*1000/rate)]+=y*y
 }
 // Center the averaging window on the displayed time to avoid shifting peaks.
 const values=new Float32Array(power.length),sample=[];
 let sum=0;
 for(let i=-8;i<power.length;i++){
  sum+=(power[i+8]||0)-(power[i-9]||0);
  if(i<0)continue;
  values[i]=Math.sqrt(Math.max(0,sum)/17);
  if(i%10===0&&values[i]>0)sample.push(values[i])
 }
 sample.sort((a,b)=>a-b);
 const ref=sample[Math.floor(sample.length*.975)]||1;
 for(let i=0;i<values.length;i++)values[i]=Math.tanh(values[i]/ref*1.25);
 return values
}
function drawEnergy(ctx,values,width,start,msPerPixel,mid,height){
 for(let i=0;i<width;i++){
  const t=start+i*msPerPixel,a=Math.floor(t);
  if(a<0||a>=values.length)continue;
  let value=values[a];
  if(msPerPixel<1)value+=((values[a+1]??value)-value)*(t-a);
  else for(let j=a+1;j<Math.min(values.length,t+msPerPixel);j++)value=Math.max(value,values[j]);
  const size=value*height;
  ctx.fillRect(i,mid-size,1,2*size)
 }
}
function timelinePeaks(file){
 if(!timelineAudio.has(file)){
  timelineAudio.set(file,file.arrayBuffer().then(bytes=>new OfflineAudioContext(1,1,12000).decodeAudioData(bytes)).then(vocalEnvelope))
 }
 return timelineAudio.get(file)
}
// Reserve a line across its word boundaries, including short pauses. Split
// simultaneous parts within the line into separate non-overlapping runs.
function assignTimelineLanes(items){
 const sorted=items.slice().sort((a,b)=>a.part.t-b.part.t);
 const lines=new Map(),edges=[];
 for(const c of sorted){
  if(!lines.has(c.l))lines.set(c.l,[]);
  const runs=lines.get(c.l);
  let run=runs.find(r=>r.end<=c.part.t);
  if(!run){run={parts:[],end:c.end};runs.push(run)}
  run.parts.push(c);run.end=c.end
 }
 const runs=[...lines.values()].flat().sort((a,b)=>a.parts[0].part.t-b.parts[0].part.t);
 for(const run of runs){
  let lane=edges.findIndex(end=>end<=run.parts[0].part.t);
  if(lane<0)lane=edges.length;
  if(lane===6){
   // At the limit, reclaim gaps rather than overlap clips unnecessarily.
   edges.length=0;
   const preferred=new Map();
   for(const c of sorted){
    let k=preferred.get(c.l);
    if(k==null||edges[k]>c.part.t)k=edges.findIndex(end=>end<=c.part.t);
    if(k<0)k=edges.length<6?edges.length:edges.indexOf(Math.min(...edges));
    edges[k]=Math.max(edges[k]??0,c.end);
    preferred.set(c.l,k);c.lane=k
   }
   break
  }
  edges[lane]=run.end;
  for(const c of run.parts)c.lane=lane
 }
 return Math.max(2,edges.length)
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
 let tracks=2,revision=0;
 function calculate(){
  revision++;
  const plan=timingPlan({mode:project.mode,lines},length);
  const order=new Map(lines.map((l,k)=>[l,k]));
  for(const c of items){
   const row=plan[order.get(c.l)];
   c.end=words?row.ends[c.index]:row.end
  }
 }
 calculate();
 tracks=assignTimelineLanes(items);
 // Use stable cue keys, since changing a start can reorder the lines.
 const opening=items.map(({part,lane,end})=>({t:part.t,end:part.end,manual:part.manualEnd,lane,resolved:end}));
 const openingLines=structuredClone(lines);
 function setLength(value){
  if(length===value)return;
  length=value;
  // Loading audio can change automatic ends without a user edit.
  const plan=timingPlan({mode:project.mode,lines:openingLines},length);
  const order=new Map(original.map((l,k)=>[l,k]));
  for(const c of items){
   const row=plan[order.get(c.l)];
   opening[c.key].resolved=words?row.ends[c.index]:row.end
  }
  calculate()
 }
 function changedCount(){
  let count=0;
  for(const c of items){
   const before=opening[c.key],part=c.part;
   if(part.t!==before.t||c.lane!==before.lane||c.end!==before.resolved||
      (part.end??null)!==(before.end??null)||(part.manualEnd??null)!==(before.manual??null))count++
  }
  return count
 }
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
 // A revision can change neighbouring words and reorder rows. Preserve
 // object identities used by the clips, lyrics preview and project cursor.
 function snapshot(c){
  const timing=[c.l,...c.l.words].map(({t,end,manualEnd})=>[t,end,manualEnd]);
  return {c,timing,order:lines.slice(),lane:c.lane,proposed}
 }
 function restore(state){
  const {c,timing,order}=state;
  [c.l,...c.l.words].forEach((part,k)=>{
   const [t,end,manualEnd]=timing[k];
   part.t=t;part.end=end;
   if(manualEnd===undefined)delete part.manualEnd;else part.manualEnd=manualEnd
  });
  order.forEach((row,k)=>lines[k]=row);
  proposed=state.proposed;c.lane=state.lane;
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
  // Preserve the main editor's cursor even if the timeline reordered its line.
  const cursor=project.cur;
  project.lines=lines;
  project.cur=cursor?[lines.indexOf(original[cursor[0]]),cursor[1]]:[lines.indexOf(c.l),c.index]
 }
 return {get revision(){return revision},items,home,tracks,snapshot,restore,revise,commit,lines,missing,setLength,changedCount}
}
// Group simultaneous starts so a line accent wins over a word at the same time.
function clickTimes(items){
 const starts=new Map();
 for(const {part,index} of items){
  if(part.t!=null)starts.set(part.t,index===0||!!starts.get(part.t))
 }
 return [...starts].sort((a,b)=>a[0]-b[0])
}
function timingClicks(model){
 const toggle=$('cueClicks'),live=new Set();
 toggle.title=wordMode()?'High click for the first word of a line, low click for the rest':'High click at the start of each line';
 let enabled=false,events=[],revision=-1,until=null;
 function stop(){
  for(const osc of live){osc.disconnect();osc.stop()}
  live.clear();until=null
 }
 const low=880,high=1320;
 function mix(){
  if(!enabled&&!output?.clickEQ)return;
  const {context,transport}=output;
  // Keep the click oscillators on a separate path. Reuse the music EQ across dialogs.
  if(!output.clickEQ){
   const bands=[low,high].map(hz=>{
    const band=context.createBiquadFilter();
    band.type='peaking';band.frequency.value=hz;band.Q.value=4.5;band.gain.value=0;
    return band
   });
   transport.disconnect(context.destination);
   transport.connect(bands[0]);bands[0].connect(bands[1]);bands[1].connect(context.destination);
   output.clickEQ=bands
  }
  for(const band of output.clickEQ)band.gain.setTargetAtTime(enabled?-9:0,context.currentTime,.012)
 }
 function sound(context,when,accent){
  const osc=context.createOscillator(),env=context.createGain();
  osc.type='sine';osc.frequency.value=accent?high:low;
  env.gain.setValueAtTime(0,when);
  const peak=.55*audio.volume;
  env.gain.linearRampToValueAtTime(peak,when+.003);
  env.gain.setValueAtTime(peak,when+.007);
  env.gain.exponentialRampToValueAtTime(Math.max(.000001,peak*.002),when+.078);
  env.gain.linearRampToValueAtTime(0,when+.082);
  osc.connect(env);env.connect(context.destination);
  live.add(osc);osc.onended=()=>{live.delete(osc);osc.disconnect();env.disconnect()};
  osc.start(when);osc.stop(when+.082)
 }
 function update(){
  if(!enabled)return;
  const context=output?.context;
  if(!context||context.state!=='running'||audio.paused||audio.ended||audio.muted||!audio.volume||audio.seeking||jumpTimer||pauseTimer||audio.readyState<3||dlg.inert){
   stop();return
  }
  const now=audio.currentTime*1000,speed=audio.playbackRate;
  if(revision!==model.revision){
   const editing=revision!==-1;
   stop();events=clickTimes(model.items);revision=model.revision;
   if(editing)until=now
  }
  // Schedule on the Web Audio clock, converting song milliseconds at the current rate.
  const from=Math.max(until??-Infinity,now-35*speed);
  until=now+60*speed;
  for(const [t,accent] of events){
   if(t>=until)break;
   if(t>=from)sound(context,context.currentTime+Math.max(0,t-now)/(1000*speed),accent)
  }
 }
 const resetEvents=['pause','seeking','ratechange','waiting','ended'];
 for(const event of resetEvents)audio.addEventListener(event,stop);
 toggle.onclick=()=>{
  if(!enabled){
   prepareAudio();
   if(!output)return message('This browser can’t play timing clicks.')
  }
  enabled=!enabled;toggle.setAttribute('aria-checked',String(enabled));
  stop();mix();update()
 };
 return {update,dispose(){
  stop();enabled=false;mix();
  for(const event of resetEvents)audio.removeEventListener(event,stop)
 }}
}
function timelineLyrics(model,jump,release){
 let groups=[],focus=null,slide=null,expected=0;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const box=$('studioLyrics'),words=wordMode(),rows=new Map(),targets=new Map();
 let ordered=[],previous=new Set(),lastRevision=-1;
 box.classList.toggle('gradient',gradient);
 for(const line of model.lines){
  const row=document.createElement('div');
  row.className='row'+((words?line.words.every(w=>w.t!=null):line.t!=null)?' done':'');
  row.innerHTML='<div class="lyric">'+lyricHTML(line.words,words,-1)+'</div>';
  rows.set(line,row);box.append(row);
  const nodes=row.querySelectorAll(words?'.word':'.lyric');
  (words?line.words:[line]).forEach((part,k)=>{
   const element=nodes[k],node=gradient?element.querySelector('.ink'):element;
   targets.set(part,{element,node,row})
  })
 }
 for(const c of model.items){
  const {element}=targets.get(c.part);
  element.dataset.cue=c.key;
  element.removeAttribute('title')
 }
 for(const el of box.querySelectorAll('[title]'))el.removeAttribute('title');
 box.addEventListener('wheel',release,{passive:true});
 box.addEventListener('pointerdown',release);
 box.addEventListener('scroll',()=>{
  if(Math.abs(box.scrollTop-expected)>.5)release()
 });
 box.onclick=e=>{
  const target=e.target.closest('[data-cue]')||(!words&&e.target.closest('.row')?.querySelector('[data-cue]'));
  if(target)jump(model.items[+target.dataset.cue])
 };
 function layout(){
  focus=slide=null;
  markWrappedSplits([...box.querySelectorAll('.splitPoint')])
 }
 // Height-only changes preserve the center via symmetric CSS padding.
 let layoutWidth=box.clientWidth;
 const observer=new ResizeObserver(()=>{
  if(layoutWidth!==box.clientWidth){layoutWidth=box.clientWidth;layout()}
 });observer.observe(box);
 function reveal(c){
  // Layout offsets stay stable during the dialog's opening scale animation.
  const element=targets.get(c.part).element;
  let y=element.offsetHeight/2;
  for(let node=element;node&&node!==box;node=node.offsetParent)y+=node.offsetTop;
  box.scrollTop=y-box.clientHeight/2;expected=box.scrollTop
 }
 function follow(ms,restart){
  const group=playingGroup(groups,ms)||groups.findLast(g=>g.t<=ms)||groups[0];
  if(!group)return;
  const now=performance.now();
  if(restart||group!==focus){
   focus=group;
   const from=box.scrollTop;
   const to=(group.top.offsetTop+group.bottom.offsetTop+group.bottom.offsetHeight-box.clientHeight)/2;
   slide={from,to,start:now}
  }
  if(!slide)return;
  const t=reduced.matches?1:Math.min(1,(now-slide.start)/220);
  box.scrollTop=slide.to+(slide.from-slide.to)*(1-t)**3;
  expected=box.scrollTop;
  if(t===1)slide=null
 }
 function render(ms){
  const playing=audioReady&&!audio.paused&&!audio.ended;
  box.classList.toggle('following',playing);
  if(lastRevision!==model.revision){
   lastRevision=model.revision;
   if(ordered.some((line,k)=>line!==model.lines[k])){
    const offset=box.scrollTop;
    box.replaceChildren(...model.lines.map(l=>rows.get(l)));
    box.scrollTop=offset;layout()
   }
   ordered=model.lines.slice();
   const indices=new Map(ordered.map((l,i)=>[l,i]));
   groups=playbackGroups(model.items.map(c=>({row:rows.get(c.l),i:indices.get(c.l),t:c.part.t,end:c.end})).sort((a,b)=>a.t-b.t));
   focus=slide=null;expected=box.scrollTop
  }
  const current=new Set();
  for(const c of model.items){
   const {row,node,element,state}=targets.get(c.part);
   const started=c.part.t!=null&&ms>=c.part.t;
   const singing=playing&&started&&ms<c.end;
   const next=singing?2:started?1:0;
   if(singing)current.add(row);
   if(state===next&&(!singing||!gradient))continue;
   const target=targets.get(c.part);target.state=next;
   if(gradient)paintCue(target,singing?sweepFraction(ms,c.part.t,c.end):next);
   else{
    element.classList.toggle('upcoming',!started);
    if(words)element.classList.toggle('sung',singing)
   }
   if(singing)node.setAttribute('aria-current','time');else node.removeAttribute('aria-current')
  }
  for(const row of previous)if(!current.has(row))row.classList.remove('playing');
  for(const row of current)if(!previous.has(row))row.classList.add('playing');
  previous=current
 }
 layout();reveal(model.home);
 return {render,reveal,follow,dispose:()=>observer.disconnect()}
}
// Interpolate the visible time span so a zoom anchor stays under the pointer.
function timelineFrame(motion,now){
 const t=Math.min(1,Math.max(0,(now-motion.start)/motion.duration));
 const remaining=(1-t)**3;
 return {left:motion.to+(motion.from-motion.to)*remaining,
  scale:1/(1/motion.scale+(1/motion.initial-1/motion.scale)*remaining),done:t===1}
}
function followLeft(ms,width,scale){return ms-width*.2/scale}

// A separate modal keeps the timeline draft and undo stack mounted.
function confirmTimingDiscard(model,mode){
 const prompt=$('discardTimings');
 // A second browser Back dismisses the warning, just like Escape.
 if(prompt.open){dismissPanel(prompt);return true}
 const count=model.changedCount();
 if(!count)return false;
 const units=count+' '+mode+(count===1?'':'s');
 $('discardMessage').textContent='You have unsaved timing changes to '+units+'. If you exit now, those changes will be lost.';
 prompt.oncancel=e=>{e.preventDefault();dismissPanel(prompt)};
 click('keepEditing',()=>dismissPanel(prompt));
 click('discardChanges',()=>dismissPanel(prompt,finishDialog));
 hideKeyTip();
 showPanel(prompt);
 return true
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
 const zoomButton=(id,name,sign)=>'<button id="'+id+'" aria-label="'+name+'">'+sign+'</button>';
 modal('Edit '+p.mode+' time',
  '<section id="timeStudio"><div class="studioWindow"><div id="studioLyrics" tabindex="0" aria-label="Lyrics preview"></div><button id="homeCue" hidden>To original '+p.mode+'</button></div>'+
  '<div class="editFields"><div>'+field('clock','Start time',null)+'</div><div><button id="autoEnd" disabled>Reset to auto</button>'+field('endClock','End time',null)+'</div></div>'+
  '<div id="timeViewport" tabindex="0" aria-label="Timing tracks"><canvas aria-hidden="true"></canvas><div id="timeClips"></div><div id="timeHead"></div></div>'+
  '<div class="editTools"><div class="zoomGroup">'+zoomButton('lessTime','Zoom out','−')+zoomButton('moreTime','Zoom in','+')+'</div>'+
  '<div class="zoomGroup speedGroup"><select id="studioSpeed" aria-label="Playback speed">'+playbackRates.map(v=>'<option value="'+v+'">'+v+'×</option>').join('')+'</select>'+icon('keyboard_arrow_down')+'</div>'+
  '<button id="addLane">'+icon('add')+'Add track</button><small id="waveNotice"></small>'+
  '<button id="cueClicks" role="switch" aria-checked="false" title="Play a high click at each line start and a lower click on other words">'+icon('hearing')+'Clicks<span class="switchTrack"></span></button>'+
  '<button id="timeFollow" aria-pressed="false">'+icon('edit_audio')+'Follow song</button>'+
  '<button id="timePlay" class="accent"></button><span id="timePosition" class="mono"></span></div></section>'+
  actions(primary('apply','Save timings')));
 dlg.querySelector('.buttons').insertAdjacentHTML('afterbegin',
  '<div class="quick" style="margin-right:auto"><button id="timeUndo" aria-label="Undo" disabled>'+icon('undo')+
  '</button><button id="timeRedo" aria-label="Redo" disabled>'+icon('redo')+'</button></div><span id="timingCount" role="status"></span>');
 $('apply').dataset.tip='Apply';
 for(const [id,key] of Object.entries({timeUndo:'undo',timeRedo:'redo',timePlay:'play',lessTime:'zoomOut',moreTime:'zoomIn',apply:'apply'}))bindKeyTip($(id),key);
 const studio=$('timeStudio'),view=$('timeViewport'),container=$('timeClips'),canvas=view.querySelector('canvas');
 const ctx=canvas.getContext('2d'),clock=$('clock'),endClock=$('endClock'),head=$('timeHead');
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const speed=$('studioSpeed');
 speed.value=String(rate);
 speed.onchange=()=>setRate(Number(speed.value));
 const clicks=timingClicks(model);
 let following=false,motion=null,approach=null;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const lyrics=timelineLyrics(model,jumpToCue,stopFollowing);
 function setFollowing(on){
  following=on;approach=null;
  const button=$('timeFollow');
  button.setAttribute('aria-pressed',String(on));
  button.innerHTML=on?icon('visibility')+'Stop':icon('edit_audio')+'Follow song';
  if(on){
   motion=null;
   const at=position();
   if(!reduced.matches)approach={from:left,start:performance.now()};
   lyrics.render(at);lyrics.follow(at,true);paint()
  }
 }
 function stopFollowing(){if(following)setFollowing(false)}
 click('timeFollow',()=>setFollowing(!following));
 const top=34,laneHeight=48;
 const laneY=k=>top+4+k*laneHeight;
 // Keep existing rows at fixed offsets from the ruler. Reveal each new
 // bottom row by extending the viewport and taking equal space from lyrics.
 let trackSpace=tracks*laneHeight,growth=null;
 function sizeViewport(){
  view.style.height=(top+trackSpace)+'px';
  studio.style.setProperty('--added-tracks-height',(trackSpace-model.tracks*laneHeight)+'px')
 }
 sizeViewport();
 function resizeTracks(count){
  tracks=count;
  const to=tracks*laneHeight;
  growth=reduced.matches?null:{from:trackSpace,to,start:performance.now()};
  if(!growth){trackSpace=to;sizeViewport()}
 }

 const nodes=new Map();
 let width=view.clientWidth||800;
 let scale=clamp(width/Math.max(1800,(home.end-home.part.t)*3),.02,1);
 let left=(home.part.t+home.end)/2-width/scale/2;
 const x=t=>(t-left)*scale;
 const toTime=px=>Math.round(left+px/scale);
 function bounded(value,zoom){
  const last=length||items.reduce((end,c)=>Math.max(end,c.end||0),position())+30000;
  return clamp(value,-width*.45/zoom,Math.max(-width*.45/zoom,last-width*.2/zoom))
 }
 function glide(to,targetScale=scale,duration=240){
  stopFollowing();
  to=bounded(to,targetScale);
  if(reduced.matches){motion=null;left=to;scale=targetScale;paint();return}
  motion={from:left,to,initial:scale,scale:targetScale,start:performance.now(),duration}
 }
 function center(c){
  glide(c.part.t-width/scale*.5+Math.min((c.end-c.part.t)/2,width/scale*.3))
 }
 function zoom(factor,px=width/2){
  const target=clamp((motion?.scale??scale)*factor,.003,6);
  glide(left+px/scale-px/target,target,150)
 }
 function paint(){
  if(disposed)return;
  width=view.clientWidth||width;
  if(following){
   const target=followLeft(position(),width,scale);
   if(approach){
    const t=Math.min(1,(performance.now()-approach.start)/220);
    left=target+(approach.from-target)*(1-t)**3;
    if(t===1)approach=null
   }else left=target
  }else left=bounded(left,scale);
  const focus=!!peaks;
  view.classList.toggle('voiceFocus',!!focus);
  const h=view.clientHeight,dpr=window.devicePixelRatio||1;
  const pixels=Math.round(width*dpr),rows=Math.round(h*dpr);
  if(canvas.width!==pixels||canvas.height!==rows){
   canvas.width=pixels;canvas.height=rows
  }else ctx.clearRect(0,0,width+1,h+1);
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
  for(let k=0;k<tracks;k++)ctx.fillRect(0,top+k*laneHeight,width,1);
  if(focus){
   ctx.fillStyle=color('accent');ctx.globalAlpha=.77;
   drawEnergy(ctx,peaks,width,left,1/scale,top+(h-top)/2,Math.min(92,(h-top)*.49))
   const a=x(active.part.t),b=x(active.end);
   ctx.fillStyle=color('accent');ctx.globalAlpha=.11;
   ctx.fillRect(a,30,b-a,h-30);
   ctx.globalAlpha=.94;
   for(const edge of [a,b])ctx.fillRect(Math.round(edge),30,1,h-30)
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
   if(el.dataset.revision!==String(model.revision)){
    el.dataset.revision=model.revision;
    el.title=c.part.text.trim()+' · '+time(c.part.t)+' – '+time(c.end)
   }
   el.style.left=a+'px';el.style.width=Math.max(5,b-a-2)+'px';
   el.style.top=laneY(c.lane)+'px';
   el.style.setProperty('--indent',Math.max(0,-a+10)+'px')
  }
  for(const [c,el] of nodes)if(!visible.has(c)){el.remove();nodes.delete(c)}
  $('addLane').disabled=tracks>=6;
  $('lessTime').disabled=scale<=.003;$('moreTime').disabled=scale>=6;
  player()
 }
 function updateCount(){
  const count=model.changedCount(),label=$('timingCount');
  const text=count+' '+p.mode+(count===1?'':'s')+' changed';
  if(label.textContent!==text)label.textContent=text
 }
 function fields(typing=false){
  const a=active.part;

  $('homeCue').hidden=active===home;
  if(!typing){
   clock.value=a.t==null?'':time(a.t);
   endClock.value=a.manualEnd==null?'':time(a.manualEnd)
  }
  endClock.placeholder=active.end==null?'MM:SS.mmm':time(active.end);
  $('autoEnd').disabled=a.manualEnd==null;
  updateCount();
  message('')
 }
 function select(c){
  stopFollowing();motion=null;active=c;fields();paint()
 }
 const past=[],future=[];
 let typing=null;
 function capture(c=active){return {...model.snapshot(c),tracks}}
 function buttons(){
  $('timeUndo').disabled=!past.length;
  $('timeRedo').disabled=!future.length
 }
 function record(before,input=null){
  const after=capture(before.c);
  if(before.tracks===tracks&&before.lane===after.lane&&
     JSON.stringify(before.timing)===JSON.stringify(after.timing))return;
  if(!input||typing!==input){
   past.push(before);
   if(past.length>100)past.shift()
  }
  typing=input;future.length=0;buttons()
 }
 function move(from,to){
  if(drag||!from.length)return;
  stopFollowing();motion=null;typing=null;
  const state=from.pop();
  to.push(capture(state.c));
  model.restore(state);
  if(tracks!==state.tracks)resizeTracks(state.tracks);
  active=state.c;
  fields();buttons();
  if(x(active.part.t)<0||x(active.part.t)>width)center(active);else paint()
 }
 click('timeUndo',()=>move(past,future));
 click('timeRedo',()=>move(future,past));
 function typed(final=false,input=null){
  stopFollowing();
  const t=parseTime(clock.value),raw=endClock.value.trim(),end=parseTime(raw);
  if(!Number.isSafeInteger(t)||t<0||t>=limit){
   if(final)message('Enter a valid start time within the song.');
   return false
  }
  if(raw&&(!Number.isSafeInteger(end)||end<=t||end>limit)){
   if(final)message('End time must be after the start and within the song.');
   return false
  }
  const before=capture();
  model.revise(active,t,end);
  settle(active);record(before,input);
  fields(true);
  if(x(t)<0||x(t)>width)center(active);else paint();
  return true
 }
 for(const input of [clock,endClock]){
  input.oninput=()=>typed(false,input);
  input.onblur=()=>{typing=null};
  input.onchange=()=>{if(typed(true))fields()};
  click(input.id+'Now',()=>{input.value=time(position());typed(true)})
 }
 click('autoEnd',()=>{stopFollowing();const before=capture();model.revise(active,active.part.t,null,true);record(before);fields();paint()});
 function jumpToCue(c){
  if(c.part.t==null)return;
  select(c);center(c);
  if(audioReady)seek(c.part.t,false)
 }
 click('homeCue',()=>{jumpToCue(home);lyrics.reveal(home)});
 click('addLane',()=>{const before=capture();resizeTracks(Math.min(6,tracks+1));record(before);paint()});
 click('lessTime',()=>zoom(1/1.35));click('moreTime',()=>zoom(1.35));
 view.addEventListener('wheel',e=>{
  e.preventDefault();
  if(drag)return;
  const delta=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*(e.deltaMode===1?16:e.deltaMode===2?width:1);
  if(e.ctrlKey||e.metaKey)zoom(Math.exp(-clamp(delta,-240,240)*.0025),e.clientX-view.getBoundingClientRect().left);
  else{
   const target=motion?.scale??scale;
   glide((motion?.to??left)+delta/target,target,110)
  }
 },{passive:false});
 function key(e){
  if(!dlg.open||!studio.isConnected||drag)return;
  const k=e.key.toLowerCase();
  let id;
  if(e.ctrlKey||e.metaKey){
   if(k==='z'||k==='y')id=k==='y'||e.shiftKey?'timeRedo':'timeUndo'
  }else if(!e.altKey){
   if(k==='enter'&&e.target.matches('input'))id='apply';
   if(e.code==='Space'||k===' ')id='timePlay';
   if(k==='+'||k==='=')id='moreTime';
   if(k==='-')id='lessTime'
  }
  if(!id)return;
  e.preventDefault();e.stopPropagation();
  if(!e.repeat||id!=='timePlay')$(id).click()
 }
 dlg.addEventListener('keydown',key);
 // Scrubbing owns the pointer until release, even outside the ruler.
 // Pause the clock while held so seeks are immediate and stay under the pointer.
 function scrubTo(e){
  const rect=view.getBoundingClientRect();
  const px=clamp((e.clientX-rect.left)*width/rect.width,0,width);
  const at=clamp(toTime(px),0,duration());
  if(at!==drag.at){drag.at=at;seek(at,false);player()}
 }
 view.onpointerdown=e=>{
  if(e.button!==0||drag)return;
  stopFollowing();motion=null;
  e.preventDefault();view.focus({preventScroll:true});
  const rect=view.getBoundingClientRect();
  if(audioReady&&(e.target===head||e.clientY-rect.top<top*rect.height/view.clientHeight)){
   drag={id:e.pointerId,scrubbing:true,resume:!audio.paused&&!pauseTimer};
   view.setPointerCapture(e.pointerId);
   view.style.cursor='ew-resize';
   head.classList.add('held');
   if(!audio.paused)audio.pause();
   scrubTo(e);return
  }
  const node=e.target.closest('.timeClip'),c=node&&items[+node.dataset.key];
  if(c)select(c);
  const edge=e.target.dataset.edge;
  drag={before:c&&capture(c),id:e.pointerId,c,edge,px:e.clientX,py:e.clientY,left,start:c?.part.t,end:c?.end,manual:c?.part.manualEnd,lane:c?.lane};
  view.setPointerCapture(e.pointerId);
  view.style.cursor=c?(edge?'ew-resize':'grabbing'):'grabbing'
 };
 view.onpointermove=e=>{
  const d=drag;
  if(!d||d.id!==e.pointerId)return;
  if(d.scrubbing){scrubTo(e);return}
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
   const y=laneY(d.lane)+dy;
   c.lane=d.lane;
   for(let k=0;k<tracks;k++)if(Math.abs(y-laneY(k))<Math.abs(y-laneY(c.lane)))c.lane=k;
   const t=clamp(d.start+delta,0,Math.max(0,limit-(d.end-d.start)));
   const end=t+d.end-d.start;
   if(t===d.start&&!d.changed){updateCount();paint();return}
   d.changed=true;
   model.revise(c,t,d.manual==null?null:end);
   if(c.end!==end)model.revise(c,t,end)
  }
  fields();paint()
 };
 function release(e){
  if(!drag||e.pointerId!==drag.id)return;
  if(drag.scrubbing){
   if(e.type==='pointerup')scrubTo(e);
   const resume=drag.resume;
   drag=null;view.style.cursor='';head.classList.remove('held');
   if(resume&&audioReady)playAudio();
   return
  }
  if(drag.c&&drag.moved){settle(drag.c);record(drag.before);updateCount();paint()}
  if(!drag.c&&!drag.moved&&audioReady&&e.type==='pointerup')seek(toTime(e.clientX-view.getBoundingClientRect().left),false);
  drag=null;view.style.cursor=''
 }
 view.onpointerup=view.onpointercancel=view.onlostpointercapture=release;
 function player(){
  const at=position(),px=x(at);
  head.hidden=(!audioReady&&!following)||px<0||px>width;
  head.style.left=(following&&!approach?width*.2:px)+'px';
  const readout=$('timePosition');
  if(readout.textContent!==time(at))readout.textContent=time(at);
  const play=$('timePlay'),state=audio.paused?'Play':'Pause';
  if(play.getAttribute('aria-label')!==state){
   play.setAttribute('aria-label',state);
   if(tipOwner===play)showKeyTip(play);
   play.innerHTML=icon(state==='Play'?'play_arrow':'pause')
  }
  play.disabled=!audioReady
 }
 function tick(){
  if(!dlg.open||!studio.isConnected)return dispose();
  const at=position();
  const resizing=!!growth;
  if(growth){
   const t=Math.min(1,(performance.now()-growth.start)/190);
   trackSpace=growth.to+(growth.from-growth.to)*(1-t)**3;
   sizeViewport();
   if(t===1)growth=null
  }
  lyrics.render(at);
  if(following){
   lyrics.follow(at,false);
   if(resizing||approach||left!==followLeft(at,width,scale))paint();else player()
  }else if(motion){
   const next=timelineFrame(motion,performance.now());
   left=next.left;scale=next.scale;
   if(next.done)motion=null;
   paint()
  }else if(resizing)paint();else player();
  clicks.update();frame=requestAnimationFrame(tick)
 }
 click('timePlay',()=>{
  if(audio.paused&&(x(position())<0||x(position())>width))seek(active.part.t,false);
  togglePlay()
 });
 studio.confirmDiscard=()=>confirmTimingDiscard(model,p.mode);
 function save(){
  finishDialog();change(()=>model.commit(active))
 }
 click('apply',()=>{if(typed(true))save()});
 const observer=new ResizeObserver(paint);
 function dispose(){
  delete studio.confirmDiscard;
  if(drag?.scrubbing)release({pointerId:drag.id});
  past.length=future.length=0;typing=null;
  if(dlg.contains(keyTip)){hideKeyTip();document.body.append(keyTip)}
  disposed=true;lyrics.dispose();clicks.dispose();cancelAnimationFrame(frame);observer.disconnect();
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
  $('cueClicks').disabled=!audioReady;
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
