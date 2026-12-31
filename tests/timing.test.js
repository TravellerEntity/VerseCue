const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const source=readFileSync(join(__dirname,'../dist/formats.js'),'utf8');
const {line,word,untimed,editText,parseFile,exportFile,checkProject,timingPlan}=
 new Function(source+'\nreturn {line,word,untimed,editText,parseFile,exportFile,checkProject,timingPlan}')();
const project=(...lines)=>({title:'Example',mode:'word',lines});

test('typed joins are editable, survive clearing and stay out of lyric text',()=>{
 const l=line('Sing to|get|her now');
 assert.equal(l.text,'Sing together now');
 assert.equal(editText(untimed(l)),'Sing to|get|her now');
 assert.equal(exportFile(project(l),'txt'),'Sing together now\n');
 assert.equal(editText(line('|a||b| |c|')),'a|b c');
});
test('overlaps, simultaneous starts and gaps survive enhanced LRC',()=>{
 const data=project(
  line('hello (hey)',0,2800,[word('hel',0,750),word('lo ',750,2800),word('(hey)',750,1200)]),
  line('next line',500,1900,[word('next ',500,900),word('line',1100,1900)])
 );
 assert.equal(checkProject(data,'ttml').size,0);
 assert.deepEqual(timingPlan(data),[{end:2800,ends:[750,2800,1200]},{end:1900,ends:[900,1900]}]);
 const result=parseFile(exportFile(data,'enhanced'),'test.lrc');
 assert.equal(editText(result.lines[0]),'hel|lo (hey)');
 assert.deepEqual(timingPlan(result),timingPlan(data));
 assert.match(exportFile(data,'srt'),/00:00:00,000 --> 00:00:02,800/);
 assert.match(exportFile(data,'ttml'),/end="00:00:02.800">lo /);
});
test('missing ends use the next distinct start within a line',()=>{
 const data=project(
  line('a b c',0,null,[word('a ',0),word('b ',0),word('c',2000)]),
  line('d',0,300),line('e',1500,1900),line('f',4000)
 );
 assert.deepEqual(timingPlan(data,5000)[0],{end:4000,ends:[2000,2000,4000]});
 assert.equal(timingPlan(data,5000)[3].end,5000);
});
test('only require timing used by the selected export',()=>{
 const data=project(line('a|b',0));
 assert.equal(checkProject(data,'ttml').size,1);
 assert.equal(checkProject(data,'srt').size,0);
 assert.equal(checkProject(project(line('text')),'txt').size,0);
 assert.equal(checkProject(project(line('text',-1)),'lrc').size,1);
});
test('manual ends override imported and inferred timing without changing the source',()=>{
 const l=line('one two',100,900,[word('one ',100,400),word('two',400,900)]);
 const data=project(l);
 l.words[0].manualEnd=700;
 l.words[1].manualEnd=1100;
 assert.deepEqual(timingPlan(data),[{end:1100,ends:[700,1100]}]);
 assert.match(exportFile(data,'ttml'),/end="00:00:00.700">one /);
 delete l.words[0].manualEnd;
 assert.equal(timingPlan(data)[0].ends[0],400);
 assert.equal(untimed(l).words[1].manualEnd,undefined);
 data.mode='line';
 l.manualEnd=800;
 assert.match(exportFile(data,'srt'),/00:00:00,800/);
 delete l.manualEnd;
 assert.equal(timingPlan(data)[0].end,900);
});

const app=readFileSync(join(__dirname,'../dist/app.js'),'utf8');
function convert(p,mode){
 const switchMode=new Function('p','change','confirmAction',
  app.slice(app.indexOf('function switchMode('),app.indexOf('// Playback follows'))+'return switchMode');
 p.cur=[0,0];
 switchMode(p,fn=>fn(),(...args)=>args.at(-1)())(mode)
}
test('final line follows the converted first word and the audio limit',()=>{
 const p=project(line('first last',2000,null,[word('first ',2000),word('last',5000)]));
 convert(p,'line');
 assert.equal(timingPlan(p,30000)[0].end,12000);
 assert.equal(timingPlan(p,8000)[0].end,8000);
 assert.equal(timingPlan(p,0)[0].end,12000);
 assert.match(exportFile(p,'srt',30000),/00:00:12,000/);
 assert.equal(p.lines[0].end,null)
});
test('untimed final line waits for its own start after conversion',()=>{
 const l=line('one two',null,null,[word('one '),word('two',18000)]);
 const p=project(line('earlier',0),l);
 convert(p,'line');
 assert.deepEqual(timingPlan(p,40000).map(c=>c.end),[40000,null]);
 l.t=15000;
 assert.deepEqual(timingPlan(p,40000).map(c=>c.end),[15000,25000])
});
test('a single converted word has its own end immediately even at zero',()=>{
 const p={...project(line('last',0)),mode:'line'};
 convert(p,'word');
 assert.deepEqual(timingPlan(p,20000)[0],{end:3000,ends:[3000]});
 assert.deepEqual(timingPlan(p,1400)[0],{end:1400,ends:[1400]})
});
test('multiword conversion waits for the actual last word, then follows edits',()=>{
 const l=line('one two three',1000),p={...project(l),mode:'line'};
 convert(p,'word');
 assert.deepEqual(timingPlan(p,30000)[0].ends,[30000,null,null]);
 l.words[1].t=2000;
 assert.deepEqual(timingPlan(p,30000)[0].ends,[2000,30000,null]);
 l.words[2].t=6000;
 assert.deepEqual(timingPlan(p,30000)[0],{end:9000,ends:[2000,6000,9000]});
 assert.match(exportFile(p,'ttml',30000),/end="00:00:09.000">three/);
 l.words[2].t=29000;
 assert.equal(timingPlan(p,30000)[0].ends[2],30000);
 assert.equal(timingPlan(p)[0].ends[2],32000);
 l.words[2].t=null;
 assert.equal(timingPlan(p,30000)[0].ends[2],null)
});
test('end hints follow the proposed start without saving an override',()=>{
 const p=project(line('one two three',0,null,[word('one ',0),word('two ',1000),word('three',2500)]),line('last',5000));
 const hint=new Function('p',source+'\nconst duration=()=>20000,wordMode=()=>p.mode==="word";\n'+
  app.slice(app.indexOf('function endHint'),app.indexOf('function editTime'))+'return endHint')(p);
 p.lines[0].words[1].manualEnd=1800;
 const before=JSON.stringify(p);
 assert.equal(hint(0,1,1000),'00:02.500');
 assert.equal(hint(0,2,2500),'00:05.000');
 assert.equal(hint(1,0,6000),'00:09.000');
 assert.equal(hint(1,0,null),'MM:SS.mmm');
 assert.equal(JSON.stringify(p),before);
 p.mode='line';
 assert.equal(hint(0,0,0),'00:05.000');
 assert.equal(hint(1,0,5000),'00:15.000');
 assert.equal(hint(1,0,18000),'00:20.000')
});
