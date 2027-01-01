const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=n=>fs.readFileSync(path.join(__dirname,'../dist/'+n+'.js'),'utf8');
const {makeTimeline,peakLevels,line,word}=new Function(src('formats')+'\n'+src('timeline')+'\nreturn {makeTimeline,peakLevels,line,word}')();
test('initial interval partition uses the minimum lanes within the two to six limits',()=>{
 for(const count of [1,2,3,4,5,6,7,13]){
  const lines=Array.from({length:count},(_,i)=>line(String(i),100+i,900));
  lines.push(line('next',900,1800));
  const draft=makeTimeline({mode:'line',lines},0,0,0,2000);
  assert.equal(draft.tracks,Math.max(2,Math.min(6,count)));
  assert.equal(draft.items.at(-1).lane,0);
  assert(draft.items.every(c=>c.lane<6))
 }
});
test('line edits are isolated, untimed gaps survive reordering and track identities never persist',()=>{
 const project={mode:'line',lines:[line('one',100),line('gap'),line('two',500)]};
 const draft=makeTimeline(project,0,0,0,3000);
 draft.home.lane=3;
 draft.revise(draft.home,1000,1400);
 assert.equal(project.lines[0].t,100);
 draft.commit(draft.home);
 assert.deepEqual(project.lines.map(l=>l.text),['two','gap','one']);
 assert.equal(project.lines[2].manualEnd,1400);
 assert.equal(project.lines[2].words[0].t,1000);
 assert.deepEqual(project.cur,[2,0]);
 assert(!JSON.stringify(project).includes('lane'))
});
test('word changes preserve joins, recalculate shared edges and reset imported and manual ends',()=>{
 const project={mode:'word',lines:[line('echo',0,null,[word('ec',0,200),word('ho',200,400,true)]),line('next',800)]};
 const d=makeTimeline(project,0,1,0,3000);
 d.revise(d.home,300,650);
 assert.equal(d.items[0].end,300);
 assert.equal(d.home.end,650);
 d.revise(d.home,300,null);
 assert.equal(d.home.end,400);
 d.revise(d.home,300,null,true);
 assert.equal(d.home.end,800);
 d.commit(d.home);
 assert.equal(project.lines[0].words[1].joined,true);
 assert.equal(project.lines[0].text,'echo')
});
test('editing another word does not commit the proposed start of an untimed word',()=>{
 const project={mode:'word',lines:[line('a b',50)]};
 const d=makeTimeline(project,0,1,300,2000);
 d.revise(d.items[0],60,250);d.commit(d.items[0]);
 assert.equal(project.lines[0].words[1].t,null);
 assert.equal(project.lines[0].words[0].manualEnd,250)
});
test('sample extrema survive across stereo channels and every zoom level',()=>{
 const channels=[new Float32Array(17003),new Float32Array(17003)];
 channels[0][42]=.5;channels[1][17002]=-.75;
 const peaks=peakLevels({length:17003,sampleRate:12000,numberOfChannels:2,getChannelData:c=>channels[c]});
 for(const level of peaks.levels){
  assert.equal(level.high[Math.floor(42/level.step)],.5);
  assert.equal(level.low[Math.floor(17002/level.step)],-.75)
 }
});
