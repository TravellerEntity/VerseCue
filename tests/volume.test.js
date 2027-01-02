const test=require('node:test'),assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../dist/app.js'),'utf8');
test('volume slider preserves displayed percentages while applying squared gain',()=>{
 const audio={},controls={};
 const lookup=id=>controls[id]??={style:{setProperty(){}},setAttribute(){}};
 const setVolume=new Function('audio','$','icon','write',
  source.slice(source.indexOf('const volumeButton='),source.indexOf('function showVolume'))+'return setVolume'
 )(audio,lookup,()=>'',()=>{});
 for(let n=0;n<=100;n++){
  setVolume(n);
  assert.equal(audio.volume,(n/100)**2);
  assert.equal(audio.muted,n===0);
  assert.equal(controls.volumeLevel.value,n+'%')
 }
});
