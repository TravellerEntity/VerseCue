// Run with Playwright and Chrome installed. All HTTP requests are intercepted.
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
async function main(browser){
 const files=[],errors=[];
 const site='https://example.test/';
 async function device(width,context){
  context??=await browser.newContext({viewport:{width,height:780},reducedMotion:'reduce',...(width===360?{userAgent:'Android Mobile'}:{})});
  const page=await context.newPage();
  page.setDefaultTimeout(4000);
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)});
  let uploading,delayDownload=false,refreshed=false;
  if(width===360)await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   const json=data=>route.fulfill({json:data});
   if(u.origin==='https://example.test'){
    if(path.endsWith('/google-client.js')){
     refreshed=refreshed||u.searchParams.has('refresh');
     const stale=width===360&&!refreshed;
     return route.fulfill({contentType:'application/javascript',body:stale?"const googleClientId='';":"window.googleClientId='mock';"})
    }
    const file='dist/'+(path.slice(1)||'index.html');
    return fs.existsSync(file)?route.fulfill({path:file}):route.abort()
   }
   if(u.hostname==='accounts.google.com')return route.fulfill({contentType:'application/javascript',body:
    "window.google={accounts:{oauth2:{initTokenClient:opts=>({requestAccessToken:()=>opts.callback({access_token:'mock',expires_in:3600})}),hasGrantedAllScopes:()=>true}}}"});
   if(u.hostname!=='www.googleapis.com')return route.abort();
   assert.equal(req.headers().authorization,'Bearer mock');
   const id=path.split('/').pop(),file=files.find(f=>f.id===id);
   if(path.endsWith('/about'))return json({user:{emailAddress:'test@example.test'}});
   if(path==='/drive/v3/files'){
    assert.equal(u.searchParams.get('spaces'),'appDataFolder');
    return json({files:files.map(({blob,...metadata})=>metadata)})
   }
   if(path==='/session'){
    uploading.blob=req.postDataBuffer();
    uploading.version=String(Number(uploading.version||0)+1);
    uploading.modifiedTime=new Date().toISOString();
    if(!files.includes(uploading))files.push(uploading);
    return json({id:uploading.id})
   }
   if(path.startsWith('/upload/')){
    const data=req.postDataJSON();
    if(!file)assert.deepEqual(data.parents,['appDataFolder']);
    assert.equal(req.method(),file?'PATCH':'POST');
    uploading=Object.assign(file||{id:'f'+files.length},data);
    return route.fulfill({status:200,headers:{Location:'https://www.googleapis.com/session','Access-Control-Expose-Headers':'Location'}})
   }
   if(file&&req.method()==='DELETE'){
    files.splice(files.indexOf(file),1);
    return route.fulfill({status:204})
   }
   if(file&&u.searchParams.get('alt')==='media'){
    if(delayDownload)await new Promise(resolve=>setTimeout(resolve,300));
    return route.fulfill({body:file.blob})
   }
   if(file)return json({version:file.version});
   return route.abort()
  });
  const manifest=JSON.parse(fs.readFileSync('dist/manifest.webmanifest','utf8'));
  await page.goto(width===360?new URL(manifest.start_url,site).href:site);
  const click=id=>page.locator('#'+id).click(),heading=text=>page.getByRole('heading',{name:text,exact:true}).waitFor();
  await click('menu');await click('drawerLegal');await heading('Legal');
  const policies=page.locator('#dialog details.legal');
  for(const [i,count] of [7,8].entries()){
   const section=policies.nth(i);
   await section.locator('summary').click();
   assert.equal(await section.locator('h3').count(),count);
   assert.ok(await section.locator('a[href="mailto:entitycodes@gmail.com"]').isVisible());
   assert.ok(await page.locator('#dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
   await section.locator('summary').click()
  }
  await click('x');
  const load=async()=>{await click('menu');await click('drawerLoad');await click('cloudProjects')};
  const login=async()=>{
   await load();await click('cancel');await heading('Load project');
   await click('cloudProjects');await click('signIn');await click('googleSignIn');
   await heading('Cloud projects');await page.locator('#cloudBody').waitFor();
   assert.equal(refreshed,width===360);
   assert.equal(await page.evaluate(()=>window.googleClientId),'mock');
  };
  return {page,click,heading,load,login,delay(value){delayDownload=value}}
 }
 const a=await device(1180);
 await a.click('menu');await a.click('drawerNew');await a.page.fill('#titleInput','Test & demo');await a.click('apply');
 await a.page.evaluate(async()=>{
  const file=new Blob([new Uint8Array(5200000)],{type:'audio/mpeg'});
  const art=new Blob(['cover'],{type:'image/png'});
  p.artist='Test artist';p.audio='test';await storage('put',p.audio,{file,art});save()
 });
 const edited=await a.page.evaluate(()=>p.changed);
 await a.login();
 const cloudBox=await a.page.locator('#dialog').boundingBox();
 assert.equal(cloudBox.height,780*.9);
 await a.click('localTab');
 assert.equal(await a.page.locator('#transfer0').getAttribute('class'),'primary');
 await a.click('transfer0');
 await a.page.waitForSelector('#cloudRows .also');
 assert.equal(files.length,1);
 const id=files[0].appProperties.projectId;
 assert.equal(files[0].appProperties.editedAt,String(edited));
 for(const [delta,driveLabel,localLabel] of [[1,'Newest version','Newer in Drive'],[-1,'Newer on device','Newest version'],[0,'Up to date','Up to date']]){
  files[0].appProperties.editedAt=String(edited+delta);
  await a.click('retryCloud');
  for(const [tab,label] of [['driveTab',driveLabel],['localTab',localLabel]]){
   await a.click(tab);
   assert.equal(await a.page.locator('#cloudRows .also').innerText(),label);
   const action=a.page.locator('#transfer0');
   assert.equal(await action.getAttribute('class'),label==='Newest version'?'primary':'transferOutline');
   assert.equal(await action.innerText(),'');
   assert.equal(await action.getAttribute('title'),tab==='driveTab'?'Download':'Upload');
   const size=await action.boundingBox();
   assert.equal(size.height,44);
   if(tab==='localTab')assert.equal(size.width,size.height);
   assert.deepEqual(await a.page.locator('#dialog').boundingBox(),cloudBox)
  }
 }
 await a.click('driveTab');
 const details=page=>page.locator('#cloudRows .track > *').evaluateAll(lines=>lines.map(el=>{
  const {fontSize,fontWeight,lineHeight,color}=getComputedStyle(el);
  const {width,height,top}=el.getBoundingClientRect();
  return {fontSize,fontWeight,lineHeight,color,width,height,offset:top-el.parentElement.getBoundingClientRect().top}
 }));
 const driveDetails=await details(a.page);
 assert.equal(driveDetails.length,4);
 await a.click('localTab');assert.deepEqual(await details(a.page),driveDetails);
 await a.click('transfer0');await a.heading('Project already exists');
 await a.click('cancel');await a.click('transfer0');await a.heading('Project already exists');
 files[0].version='2';
 await a.click('replace');await a.page.getByText(/Drive copy changed/).waitFor();
 assert.equal(files[0].version,'2');
 await a.click('cancel');await a.click('transfer0');await a.click('replace');
 await a.page.waitForSelector('#cloudOverlay',{state:'hidden'});
 await a.page.waitForSelector('#cloudRows .also');assert.equal(files[0].version,'3');
 const b=await device(360);
 await b.login();
 assert.deepEqual(await b.page.locator('#dialog').boundingBox(),{x:0,y:0,width:360,height:780});
 await b.page.emulateMedia({reducedMotion:'no-preference'});
 await b.click('cloudSettings');await b.heading('Cloud sync');
 assert.equal(await b.page.locator('dialog[open]').count(),2);
 const overlay=b.page.locator('#cloudOverlay');
 assert.deepEqual(await overlay.evaluate(panel=>panel.getAnimations({subtree:true}).map(a=>a.animationName).filter(n=>n?.startsWith('panel')).sort()),
  ['panelFade','panelMove','panelShade']);
 await overlay.evaluate(async panel=>{
  const motion=panel.getAnimations({subtree:true}).filter(a=>a.animationName?.startsWith('panel'));
  await Promise.all(motion.map(a=>a.finished));
  panel.querySelector('#cloudClose').click();
  await Promise.all(motion.map(a=>a.ready));
  if(!panel.inert||!panel.open||!motion.every(a=>a.playbackRate<0))
   throw Error('Expected a reversed dialog animation')
 });
 await overlay.waitFor({state:'hidden'});
 await b.page.emulateMedia({reducedMotion:'reduce'});
 b.delay(true);await b.click('transfer0');
 await b.page.getByText('Downloading project…').waitFor();await b.click('x');
 await b.heading('Load project');await b.page.waitForTimeout(400);
 assert.equal(await b.page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('vc:song:')).length),0);
 b.delay(false);await b.click('cloudProjects');
 await b.page.fill('#cloudQuery','TEST');await b.click('transfer0');
 await b.page.waitForSelector('#dialog',{state:'hidden'});
 const records=page=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('vc:song:')).map(k=>JSON.parse(localStorage[k])));
 assert.equal((await records(b.page))[0].id,id);
 assert.equal((await records(b.page))[0].changed,edited);
 assert.deepEqual(await b.page.evaluate(async()=>{
  const media=await storage('get',p.audio);return [media.file.size,await media.art.text()]
 }),[5200000,'cover']);
 await b.load();await b.page.waitForSelector('#cloudRows .also');
 const mobileDetails=await details(b.page);
 await b.click('localTab');assert.deepEqual(await details(b.page),mobileDetails);
 await b.click('driveTab');await b.click('transfer0');await b.heading('Project already exists');
 assert.equal(await b.page.locator('.copyInfo').count(),2);
 await b.click('replace');await b.page.waitForSelector('#dialog',{state:'hidden'});
 assert.equal((await records(b.page)).length,1);
 await b.load();await b.click('transfer0');await b.click('separate');
 await b.page.waitForSelector('#dialog',{state:'hidden'});
 const local=await records(b.page);
 assert.equal(local.length,2);assert.notEqual(local[0].id,local[1].id);
 assert.ok(local.every(song=>song.changed===edited));
 await a.click('localTab');await a.click('transfer0');await a.click('separate');
 await a.page.waitForSelector('#transfer1');assert.equal(files.length,2);
 assert.notEqual(files[1].appProperties.projectId,id);
 assert.ok(files.every(file=>file.appProperties.editedAt===String(edited)));
 await b.page.reload();await b.load();await b.page.fill('#cloudQuery','(2)');
 const pair=b.page.locator('.driveActions button');
 assert.deepEqual(await pair.allTextContents(),['','']);
 const [left,right]=await pair.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
 assert.equal(right.x-left.right,3);assert.equal(left.y,right.y);assert.ok(right.right<=360);
 await b.click('cloudDelete0');await b.heading('Delete cloud project?');
 await b.page.keyboard.press('Escape');await b.page.waitForSelector('#cloudOverlay',{state:'hidden'});
 await b.click('cloudDelete0');await b.page.goBack();await b.page.waitForSelector('#cloudOverlay',{state:'hidden'});
 assert.equal(await b.page.inputValue('#cloudQuery'),'(2)');
 await b.click('cloudDelete0');
 await b.click('cancel');await b.page.waitForSelector('#cloudDelete0');
 assert.equal(files.length,2);
 await b.click('cloudDelete0');files[1].version='9';await b.click('confirmCloudDelete');
 await b.page.getByText(/Drive copy changed/).waitFor();assert.equal(files.length,2);
 await b.click('cancel');await b.click('retryCloud');await b.click('cloudDelete0');await b.click('confirmCloudDelete');
 await b.page.getByText('No matching projects.').waitFor();
 assert.equal(files.length,1);assert.equal(files[0].appProperties.projectId,id);
 assert.deepEqual(await records(b.page),local);
 const phone=b.page.context();
 assert.equal(await b.page.evaluate(()=>sessionStorage.getItem('vc:drive:session')),null);
 await b.page.close();
 const reopened=await device(360,phone);
 await reopened.load();await reopened.page.waitForSelector('#cloudDelete0');
 await reopened.click('cloudSettings');await reopened.click('signOut');
 await reopened.page.waitForSelector('#googleSignIn');await reopened.page.close();
 const signedOut=await device(360,phone);
 await signedOut.load();await signedOut.heading('Sign in to use cloud projects');
 await a.click('x');await a.heading('Load project');
 await a.click('x');await a.page.reload();await a.click('menu');await a.click('drawerCloud');await a.click('signOut');
 await a.page.reload();await a.click('menu');await a.click('drawerCloud');
 await a.page.waitForSelector('#googleSignIn');
 assert.deepEqual(errors,[]);
 console.log('Desktop and mobile Drive transfers passed')
}
chromium.launch({channel:'chrome',headless:true}).then(async browser=>{
 try{await main(browser)}finally{await browser.close()}
}).catch(e=>{console.error(e);process.exitCode=1});
