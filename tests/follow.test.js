const test=require('node:test'),assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../dist/follow.js'),'utf8');
function setup(end=4000){
 const handlers={},list={scrollTop:0,scrollHeight:2000,clientHeight:500,
  getBoundingClientRect:()=>({top:100,bottom:600}),addEventListener:(k,f)=>handlers[k]=f};
 let shown=false,now=0;
 const button={dataset:{},classList:{contains:()=>shown,toggle:(k,v)=>shown=v}};
 let pending;
 const {playbackGroups,createFollower}=new Function('requestAnimationFrame','performance',`
 const innerHeight=800,matchMedia=()=>({matches:false}),ResizeObserver=class{observe(){}};
 `+source+';return {playbackGroups,createFollower}')(fn=>{pending=fn;return 1},{now:()=>now});
 const follow=createFollower(list,button);
 const cue=(i,t,end)=>({i,t,end,row:{getBoundingClientRect(){
  const top=100+i*100-list.scrollTop;return {top,bottom:top+100}
 }}});
 const cues=[cue(0,0,1000),cue(8,1000,2500),cue(9,2000,end),cue(19,4000,20000)];
 function tick(time,ms,playing=true,drag=false){now=time;follow(cues,ms,playing,false,drag)}
 function frame(time){now=time;const run=pending;pending=null;run()}
 return {follow,tick,frame,handlers,list,button,shown:()=>shown,playbackGroups,cue}
}
test('only overlaps longer than 250ms merge, including chained and split cues',()=>{
 const {playbackGroups,cue}=setup();
 const groups=playbackGroups([cue(0,0,1000),cue(1,750,1500),cue(1,1500,2000),cue(2,1749,3000),cue(3,2600,3400)]);
 assert.deepEqual(groups.map(g=>[g.first,g.last,g.t,g.end]),[[0,0,0,1000],[1,3,750,3400]])
});
test('centers the pair within the lyrics area and clamps to the top and bottom',()=>{
 const {tick,list}=setup();
 tick(0,1100);tick(110,1200);assert.equal(list.scrollTop,568.75);
 tick(220,1400);assert.equal(list.scrollTop,650);
 tick(500,3200);assert.equal(list.scrollTop,650);
 tick(510,4100);tick(730,4350);assert.equal(list.scrollTop,1500);
 tick(800,100);tick(1020,320);assert.equal(list.scrollTop,0)
});
test('manual interruption, return button, idle return and pause',()=>{
 const {tick,handlers,list,button,shown}=setup();
 tick(0,1200);tick(50,1250);handlers.wheel({deltaY:10});list.scrollTop=0;
 tick(300,1500);assert(shown());assert.equal(list.scrollTop,0);
 button.onclick();assert(!shown());tick(310,1510);tick(530,1730);assert.equal(list.scrollTop,650);
 tick(600,4100);tick(820,4320);
 list.scrollTop=1450;handlers.scroll();tick(900,4400);
 handlers.touchmove();tick(3000,6500);tick(5999,9499);assert.equal(list.scrollTop,1450);
 tick(6000,9500);tick(6220,9720);assert.equal(list.scrollTop,1500);
 list.scrollTop=0;handlers.scroll();tick(6300,9800);assert(shown());
 tick(6400,9800,false);assert(!shown())
});

test('scroll updates the arrow at either edge without advancing playback',()=>{
 const {tick,handlers,list,button,shown}=setup();
 tick(0,1200);tick(220,1420);
 function scroll(y){list.scrollTop=y;handlers.scroll()}
 scroll(301);assert(!shown());
 scroll(300);assert(shown());assert.equal(button.dataset.direction,'down');
 scroll(1000);assert(shown());assert.equal(button.dataset.direction,'up');
 scroll(999);assert(!shown())
});

test('paused scrub follows overlapping lines between inputs and finishes on release',()=>{
 const {tick,frame,list}=setup();
 tick(0,1200,false);assert.equal(list.scrollTop,0);
 tick(10,1200,false,true);frame(120);assert.equal(list.scrollTop,568.75);
 tick(130,2200,false,true);tick(140,2200,false);frame(230);
 assert.equal(list.scrollTop,650);
 tick(250,4300,false,true);frame(470);assert.equal(list.scrollTop,1500);
 tick(480,500,false,true);frame(700);assert.equal(list.scrollTop,0)
});
test('dragging takes focus back from manual scrolling during playback',()=>{
 const {tick,list,handlers,shown}=setup();
 tick(0,1200);handlers.wheel({deltaY:1});tick(10,1210);assert(shown());
 tick(20,4200,true,true);assert(!shown());
 tick(240,4500,true,true);assert.equal(list.scrollTop,1500)
});
test('manual scroll interrupts a paused release and a new drag can refocus the same group',()=>{
 const {tick,frame,list,handlers}=setup();
 tick(0,1200,false,true);tick(10,1200,false);
 list.scrollTop=100;handlers.scroll();frame(230);assert.equal(list.scrollTop,100);
 tick(300,1300,false,true);frame(520);assert.equal(list.scrollTop,650)
});

test('scrubbing across a gap finishes the slide without jumping to the next group',()=>{
 for(const playing of [true,false]){
  const {tick,list}=setup(3500);
  tick(0,3000,playing,true);
  tick(110,3600,playing,true);assert.equal(list.scrollTop,568.75);
  tick(220,3800,playing,true);assert.equal(list.scrollTop,650);
  tick(230,4500,playing,true);tick(450,4600,playing,true);
  assert.equal(list.scrollTop,1500)
 }
});

test('ordinary playback starts at the cue and eases out over 220 ms',()=>{
 const {tick,list}=setup();
 tick(0,880);tick(119,999);assert.equal(list.scrollTop,0);
 tick(120,1000);assert.equal(list.scrollTop,0);
 tick(230,1110);assert.equal(list.scrollTop,568.75);
 tick(340,1220);assert.equal(list.scrollTop,650)
});
