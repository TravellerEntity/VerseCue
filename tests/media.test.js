const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(__dirname+'/../dist/app.js','utf8');
test('OS metadata, cover, position, five-second skips and cleanup',()=>{
 const handlers={},events={},session={
  setActionHandler(k,f){handlers[k]=f},setPositionState(state){this.state=state}
 };
 const ctx={navigator:{mediaSession:session},MediaMetadata:class{constructor(v){Object.assign(this,v)}},
  audio:{duration:120,currentTime:40,paused:true,playbackRate:.75,addEventListener(k,f){events[k]=f}},
  p:{title:'Test'},currentMedia:{},audioReady:true,position:()=>40000,playAudio(){},seek:t=>ctx.jump=t};
 vm.runInNewContext(src.slice(src.indexOf('const session=navigator.mediaSession'),src.indexOf("window.addEventListener('pagehide'")),ctx);
 ctx.publishTrack();
 assert.equal(session.metadata.artist,'From VerseCue');
 assert.equal(session.metadata.artwork[0].src,'media-cover.png');
 ctx.p.artist='Artist';ctx.currentMedia={album:'Album',art:{type:'image/png'}};ctx.artURL='blob:test';
 ctx.publishTrack();
 assert.equal(session.metadata.artist,'Artist');assert.equal(session.metadata.album,'Album');
 assert.equal(session.metadata.artwork[0].src,'blob:test');
 ctx.audio.paused=false;events.play();
 assert.equal(session.playbackState,'playing');assert.equal(session.state.position,40);
 handlers.seekforward({seekOffset:10});assert.equal(ctx.jump,45000);
 handlers.seekbackward();assert.equal(ctx.jump,35000);
 handlers.nexttrack();assert.equal(ctx.jump,45000);
 handlers.previoustrack();assert.equal(ctx.jump,35000);
 handlers.seekto({seekTime:12.25});assert.equal(ctx.jump,12250);
 ctx.clearSession();assert.equal(session.metadata,null);assert.equal(session.state,undefined)
});
