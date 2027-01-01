const test=require('node:test'),assert=require('node:assert/strict');
const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../dist/drive.js'),'utf8');
const signal=new AbortController().signal;
const scope='https://www.googleapis.com/auth/drive.appdata';
const id='12345678-1234-4321-abcd-123456789abc';
const file={name:'Song.versecue',description:'Artist',appProperties:{projectId:id},id:'f',modifiedTime:'2026-01-01T00:00:00Z',version:'1'};
function client(handle,allowed=true,sessionStorage,xhr){
 const google={accounts:{oauth2:{
  initTokenClient(options){
   assert.equal(options.scope,scope);
   assert.equal(options.include_granted_scopes,false);
   return {requestAccessToken(){options.callback({access_token:'token',expires_in:3600})}}
  },
  hasGrantedAllScopes:()=>allowed
 }}};
 const fetch=async(url,options)=>{
  assert.equal(options.headers.Authorization,'Bearer token');
  if(url.includes('/about?'))return Response.json({user:{emailAddress:'user@example.com'}});
  return handle(new URL(url),options)
 };
 return new Function('google','window','fetch','packProject','XMLHttpRequest','unpackProject',source+';return drive')(google,{googleClientId:'test',sessionStorage},fetch,()=>new Blob(['demo']),xhr,blob=>blob.text())
}
test('reload restores only valid sessions and discards expired or rejected ones',async()=>{
 let data=null;
 const storage={getItem:()=>data,setItem:(key,value)=>{data=value},removeItem:()=>{data=null}};
 const reload=()=>client(()=>new Response(null,{status:401}),true,storage);
 await reload().signIn(signal);
 assert.equal(reload().account(),'user@example.com');
 await assert.rejects(reload().list(signal),/Sign in again/);
 assert.equal(data,null);
 await reload().signIn(signal);
 data=JSON.stringify({...JSON.parse(data),until:Date.now()-1});
 assert.equal(reload().account(),undefined);
 assert.equal(data,null)
});
test('consent is required and sign-out ends the session',async()=>{
 const denied=client(null,false);
 await assert.rejects(denied.signIn(signal),/Allow access/);
 const drive=client();
 await drive.signIn(signal);
 assert.equal(drive.account(),'user@example.com');
 drive.signOut();assert.equal(drive.account(),undefined);
 await assert.rejects(drive.list(signal),/expired/)
});
test('only recognized private projects appear, across all pages, newest first',async()=>{
 const drive=client(url=>{
  assert.equal(url.searchParams.get('spaces'),'appDataFolder');
  return Response.json(url.searchParams.get('pageToken')==='next'?
   {files:[{...file,id:'second',modifiedTime:'2026-04-01T00:00:00Z'}]}:
   {files:[file,{...file,appProperties:{projectId:'__proto__'}},{...file,name:'settings.json'}],nextPageToken:'next'})
 });
 await drive.signIn(signal);
 const rows=await drive.list(signal);
 assert.deepEqual(rows.map(r=>r.file.id),['second','f']);
 assert.equal(rows[0].title,'Song');assert.equal(rows[0].artist,'Artist')
});
test('a rejected token clears account status and requests reauthorization',async()=>{
 const drive=client(()=>new Response(null,{status:401}));
 await drive.signIn(signal);
 await assert.rejects(drive.list(signal),/Sign in again/);
 assert.equal(drive.account(),undefined)
});
test('an upload session cannot redirect the token to a different origin',async()=>{
 let count=0;
 const drive=client(()=>{count++;return new Response(null,{headers:{Location:'https://example.org/session'}})});
 await drive.signIn(signal);
 await assert.rejects(drive.upload({id,title:'Song'},null,null,signal),/valid upload URL/);
 assert.equal(count,1)
});
test('project transfers report payload bytes in both directions, including unknown response length',async()=>{
 class Transport{
  upload={};
  open(method){this.method=method}
  setRequestHeader(name,value){if(name==='Authorization')this.auth=value}
  send(body){
   this.status=200;
   this.response=new Blob(['demo']);
   (this.method==='PUT'?this.upload:this).onprogress({loaded:2,lengthComputable:!!body,total:body?.size});
   this.onload();this.onloadend()
  }
 }
 const drive=client(url=>url.pathname.startsWith('/upload/')?
  new Response(null,{headers:{Location:'https://www.googleapis.com/session'}}):
  Response.json({version:file.version}),true,null,Transport);
 await drive.signIn(signal);
 const events=[],report=(...args)=>events.push(args);
 await drive.upload({id,title:'Song'},null,null,signal,report);
 assert.deepEqual(events,[[0,4],[2,4],[4,4]]);
 events.length=0;
 assert.equal(await drive.download({...file,size:'4'},signal,report),'demo');
 assert.deepEqual(events,[[0,4],[2,4],[4,4]])
});
test('cancel stops the active Drive payload request',async()=>{
 let stopped=false;
 class Transport{
  open(){}
  setRequestHeader(){}
  send(){}
  abort(){stopped=true;this.onabort();this.onloadend()}
 }
 const drive=client(()=>assert.fail(),true,null,Transport);
 await drive.signIn(signal);
 const control=new AbortController();
 const pending=drive.download(file,control.signal,()=>{});
 control.abort();
 await assert.rejects(pending,{name:'AbortError'});
 assert.equal(stopped,true)
});
