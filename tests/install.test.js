const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../dist',file));
function simulate({mobile=true,installed=false,seen=false}={}){
 const listeners={},elements={installOffer:{hidden:true},installApp:{},dismissInstall:{}};
 const events={addEventListener:(k,f)=>listeners[k]=f};
 const storage=new Map(seen?[['vc:installOfferSeen','1']]:[]);
 const $=id=>elements[id];
 vm.runInNewContext(read('install.js').toString(),{
  navigator:{userAgent:mobile?'Android':'Desktop'},matchMedia:q=>({matches:installed&&q.includes('standalone')}),
  document:{...events,getElementById:$},window:events,
  localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
  $,primary:()=>'',button:()=>'',modal(){elements.installInstructions={};elements.installReady={}},
  closeDialog(){delete elements.installInstructions;delete elements.installReady}
 });
 listeners.DOMContentLoaded?.();
 return {elements,listeners,storage}
}
test('mobile offer is skipped on desktop, after first visit and in installed app',()=>{
 for(const config of [{mobile:false},{installed:true},{seen:true}])assert.ok(simulate(config).elements.installOffer.hidden)
});
test('install prompt is deferred until tap, consumed once and dismissed',async()=>{
 const {elements,listeners,storage}=simulate();
 assert.equal(elements.installOffer.hidden,false);
 assert.equal(storage.get('vc:installOfferSeen'),'1');
 let count=0;
 listeners.beforeinstallprompt({preventDefault(){},prompt:async()=>count++});
 assert.equal(count,0);
 await elements.installApp.onclick();
 assert.equal(count,1);
 assert.ok(elements.installOffer.hidden)
});
test('early tap shows instructions, then native install becomes available',async()=>{
 const {elements,listeners}=simulate();
 await elements.installApp.onclick();
 assert.ok(elements.installReady.hidden);
 listeners.beforeinstallprompt({preventDefault(){},prompt:async()=>{}});
 assert.equal(elements.installReady.hidden,false);
 await elements.installReady.onclick();
 assert.ok(!elements.installInstructions&&elements.installOffer.hidden)
});
test('manifest declares standalone launch and correctly sized opaque pngs',()=>{
 const m=JSON.parse(read('manifest.webmanifest'));
 assert.equal(m.name,'Verspin');assert.equal(m.short_name,'Verspin');
 const root='https://verspin.app/';
 for(const path of [m.id,m.scope,m.start_url])assert.equal(new URL(path,root).href.split('?')[0],root);
 assert.equal(m.display,'standalone');
 for(const purpose of ['any','maskable'])for(const size of [192,512]){
  const entry=m.icons.find(i=>i.purpose===purpose&&i.sizes===size+'x'+size);
  const png=read(entry.src);
  assert.equal(png.readUInt32BE(16),size);
  assert.equal(png.readUInt32BE(20),size);
  assert.equal(png[25],2)
 }
});
test('theme-color matches the current theme including system changes',()=>{
 const html=read('index.html').toString(),css=read('style.css').toString();
 const root={dataset:{}},meta={},navigator={userAgent:'Desktop'};
 const queries=new Map();
 function matchMedia(query){
  if(!queries.has(query))queries.set(query,{matches:true});
  return queries.get(query)
 }
 const ctx={document:{documentElement:root,querySelector:()=>meta},navigator,matchMedia,
 getComputedStyle:()=>({getPropertyValue:key=>css.split('\n')[{dark:1,light:2,midnight:3}[root.dataset.theme]].split(key+':')[1].split(';')[0]})};
 vm.runInNewContext(html.match(/<script>([^]*?)<\/script>/)[1],ctx);
 function check(choice,expected,phone=true){
  ctx.applyTheme(choice);
  assert.equal(root.dataset.theme,expected);
  const colors={light:'#f8fafb',dark:'#101214',midnight:'#000'};
  assert.equal(meta.content,colors[expected]);
  assert.equal(root.dataset.phone,String(phone))
 }
 check('system','dark',false);
 check('light','light',false);
 navigator.userAgent='Android Mobile';
 check('system','midnight');
 check('dark','dark');
 check('light','light');
 const video=matchMedia('(video-dynamic-range: high)');
 const page=matchMedia('(dynamic-range: high)');
 page.matches=false;
 check('system','midnight');
 page.matches=true;
 video.matches=false;
 assert.equal(queries.has('(color-gamut: p3)'),false);
 for(const key of ['compact','hdrScreen','systemTheme']){
  const media=vm.runInNewContext(key,ctx);
  media.matches=false;
  check('system',key==='systemTheme'?'light':'dark',key!=='compact');
  check('midnight','midnight',key!=='compact');
  media.matches=true;
  check('system','midnight')
 }
});
