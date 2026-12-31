// Collapse word cues into vocal lines, then join overlapping intervals.
// A short interjection (<=250 ms) cannot bridge two longer groups.
function playbackGroups(cues){
 const lines=new Map();
 for(const {row,i,t,end} of cues){
  if(!row||end<=t)continue;
  const line=lines.get(i);
  if(line)line.end=Math.max(line.end,end);
  else lines.set(i,{t,end,first:i,last:i,top:row,bottom:row})
 }
 const groups=[];
 let long=null,through=-Infinity;
 for(const line of lines.values()){
  if(long&&Math.min(long.end,line.end)-line.t>250){
   long.end=Math.max(long.end,line.end);
   if(line.first<long.first){long.first=line.first;long.top=line.top}
   if(line.last>long.last){long.last=line.last;long.bottom=line.bottom}
  }else{
   groups.push(line);
   if(line.end-line.t>250)long=line
  }
 }
 for(const group of groups)group.through=through=Math.max(through,group.end);
 return groups
}
function playingGroup(groups,ms){
 let lo=0,hi=groups.length;
 while(lo<hi){
  const mid=(lo+hi)>>>1;
  if(groups[mid].t<=ms)lo=mid+1;else hi=mid
 }
 for(let i=lo-1;i>=0&&groups[i].through>ms;i--)if(groups[i].end>ms)return groups[i];
 return null
}

function createFollower(list,button){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let source,groups=[],current,slide,free=false,visibleSince=null,playing=false;
 let expected=list.scrollTop,frame=null;
 function show(value){
  if(button.classList.contains('shown')===value)return;
  button.classList.toggle('shown',value);
  button.inert=!value
 }
 function updateReturn(area,top,bottom){
  const direction=bottom<=area.top?'up':top>=area.bottom?'down':'';
  if(direction&&button.dataset.direction!==direction)button.dataset.direction=direction;
  show(!!direction);
  return !!direction
 }
 function resume(){
  free=false;visibleSince=null;current=null;slide=null;show(false)
 }
 function release(){
  if(!playing){current=null;slide=null;return}
  free=true;slide=null;visibleSince=null
 }
 button.onclick=resume;
 list.addEventListener('wheel',e=>{if(e.deltaY&&!e.ctrlKey)release()},{passive:true});
 list.addEventListener('touchmove',release,{passive:true});
 list.addEventListener('scroll',()=>{
  // Ignore our own rounded scroll positions, but count touch momentum.
  if(Math.abs(list.scrollTop-expected)>.5)release()
  expected=list.scrollTop;
  if(free&&current)updateReturn(list.getBoundingClientRect(),
   current.top.getBoundingClientRect().top,current.bottom.getBoundingClientRect().bottom)
 });
 list.addEventListener('keydown',e=>{
  if(['PageUp','PageDown','Home','End','ArrowUp','ArrowDown'].includes(e.key))
   queueMicrotask(()=>{if(!e.defaultPrevented)release()})
 });
 new ResizeObserver(()=>{current=null;slide=null}).observe(list);
 function advance(now){
  if(slide){
   const t=reduced.matches?1:Math.min(1,(now-slide.start)/220);
   list.scrollTop=slide.to+(slide.from-slide.to)*(1-t)**3;
   expected=list.scrollTop;
   if(t===1)slide=null
  }
 }
 function step(){
  frame=null;
  if(playing||!slide)return;
  advance(performance.now());
  if(slide)frame=requestAnimationFrame(step)
 }
 return function follow(cues,ms,running,blocked,scrubbing=false){
  playing=running;
  if(scrubbing&&free)resume();
  if(!running&&!scrubbing){
   // Let a quick release settle on the last previewed group.
   if(frame!==null&&slide&&!blocked&&source===cues&&playingGroup(groups,ms)===current)return;
   resume();return
  }
  if(source!==cues){
   source=cues;groups=playbackGroups(cues);current=null;slide=null;
   expected=list.scrollTop
  }
  // A timing gap should not cut a scrub slide short. Only target real cues.
  const group=playingGroup(groups,ms)??(scrubbing&&slide?current:null),now=performance.now();
  if(!group){current=null;slide=null;visibleSince=null;show(false);return}
  if(blocked){current=null;slide=null;visibleSince=null;return}
  if(scrubbing&&current!==group)advance(now);
  if(free||current!==group){
   const area=list.getBoundingClientRect();
   const top=group.top.getBoundingClientRect().top;
   const bottom=group.bottom.getBoundingClientRect().bottom;
   if(free){
    current=group;
    if(updateReturn(area,top,bottom)){visibleSince=null;return}
    visibleSince??=now;
    if(now-visibleSince<3000)return;
    resume()
   }
   current=group;
   const center=(area.top+area.bottom)/2;
   const from=list.scrollTop;
   const to=Math.max(0,Math.min(list.scrollHeight-list.clientHeight,from+(top+bottom)/2-center));
   slide={from,to,start:now}
  }
  advance(now);
  // Paused audio has no playback loop to finish the ease between pointer events.
  if(slide&&!running&&frame===null)frame=requestAnimationFrame(step)
 }
}
