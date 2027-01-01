'use strict';
// Browser tabs use session storage. Installed windows can outlive a tab session.
const drive=(()=>{
 const scope='https://www.googleapis.com/auth/drive.appdata';
 const base='https://www.googleapis.com',files='/drive/v3/files';
 const fields='id,name,description,appProperties,modifiedTime,version,size';
 const sessionKey='vc:drive:session';
 const installed=window.navigator?.standalone===true||window.matchMedia?.('(display-mode: standalone)').matches;
 const appKey='vc:drive:installed';
 let session,library,restoring;
 function valid(saved){
  return saved&&saved.clientId===window.googleClientId&&saved.clientId&&
   typeof saved.account==='string'&&saved.account&&typeof saved.token==='string'&&saved.token&&
   Number.isFinite(saved.until)&&saved.until>Date.now()
 }
 function clearInstalled(){
  try{window.localStorage.removeItem(appKey)}catch{}
  storage('delete',appKey).catch(()=>{})
 }
 function signOut(){
  session=null;
  try{window.sessionStorage.removeItem(sessionKey)}catch{}
  if(installed)clearInstalled()
 }
 async function remember(auth){
  const data=JSON.stringify(auth);
  if(installed)try{
   // Keep the non-exportable key in IndexedDB and only ciphertext in localStorage.
   const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(data));
   if(session!==auth)return;
   await storage('put',appKey,key);
   if(session!==auth)return;
   window.localStorage.setItem(appKey,JSON.stringify({iv:[...iv],bytes:[...new Uint8Array(bytes)]}));
   window.sessionStorage.removeItem(sessionKey);
   return
  }catch{} // Restricted storage can still allow a tab-only session.
  try{window.sessionStorage.setItem(sessionKey,data)}catch{}
 }
 async function restoreInstalled(){
  try{
   const saved=JSON.parse(window.localStorage.getItem(appKey));
   if(!saved)return;
   if(!window.googleClientId)try{await loadClientId()}catch{return}
   const key=await storage('get',appKey);
   const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(saved.iv)},key,new Uint8Array(saved.bytes));
   const auth=JSON.parse(new TextDecoder().decode(data));
   if(valid(auth))session=auth;
   else clearInstalled()
  }catch{clearInstalled()}
 }
 function restore(){
  if(!installed)return;
  return restoring??=session?remember(session):restoreInstalled()
 }
 if(window.googleClientId)try{
  const saved=JSON.parse(window.sessionStorage.getItem(sessionKey));
  if(valid(saved))session=saved;
  else if(saved)window.sessionStorage.removeItem(sessionKey)
 }catch{}
 function account(){
  if(session&&Date.now()>=session.until)signOut();
  return session?.account
 }
 if(installed)window.addEventListener('DOMContentLoaded',restore,{once:true});
 async function loadClientId(){
  // An installed window may still have the original empty configuration.
  if(!window.googleClientId){
   await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='./google-client.js?refresh='+Date.now();
    script.onload=()=>{script.remove();resolve()};
    script.onerror=()=>{script.remove();reject(Error('Could not load sign-in settings. Check your connection and try again.'))};
    document.head.append(script)
   });
   if(!window.googleClientId)throw Error('Google sign-in isn’t configured for this site yet.')
  }
 }
 async function prepare(){
  await loadClientId();
  if(window.google?.accounts?.oauth2)return;
  if(!library)library=new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src='https://accounts.google.com/gsi/client';
   script.onload=resolve;
   script.onerror=()=>{library=null;script.remove();reject(Error('Could not load Google sign-in. Check your connection and try again.'))};
   document.head.append(script)
  });
  return library
 }
 async function signIn(signal){
  const response=await new Promise((resolve,reject)=>{
   const client=google.accounts.oauth2.initTokenClient({
    client_id:window.googleClientId,scope,include_granted_scopes:false,
    callback:resolve,error_callback:()=>reject(Error('Sign-in stopped. Allow pop-ups and try again.'))
   });
   client.requestAccessToken({prompt:'select_account'})
  });
  signal.throwIfAborted();
  if(!response.access_token||!google.accounts.oauth2.hasGrantedAllScopes(response,scope))
   throw Error('Allow access to Verspin’s private Drive folder to continue.');
  const auth={clientId:window.googleClientId,token:response.access_token,until:Date.now()+response.expires_in*1000-30000};
  session=auth;
  try{
   const {user}=await json('/drive/v3/about',{fields:'user(displayName,emailAddress)'},signal);
   signal.throwIfAborted();
   auth.account=user.emailAddress||user.displayName||'Google Drive';
   if(session===auth)await remember(auth)
  }catch(e){if(session===auth)signOut();throw e}
 }
 // XHR exposes upload progress as well as download progress. Keep metadata on fetch.
 function transferBytes(url,signal,headers,body,progress,size){
  return new Promise((resolve,reject)=>{
   signal.throwIfAborted();
   const xhr=new XMLHttpRequest();
   const abort=()=>xhr.abort();
   const total=body?.size||Number(size)||0;
   const events=body?xhr.upload:xhr;
   events.onprogress=e=>progress(e.loaded,e.lengthComputable?e.total:total);
   xhr.open(body?'PUT':'GET',url);
   xhr.responseType='blob';
   for(const [name,value] of Object.entries(headers))xhr.setRequestHeader(name,value);
   xhr.onload=()=>{
    const ok=xhr.status>=200&&xhr.status<300;
    if(ok){
     const bytes=body?.size??xhr.response.size;
     progress(bytes,bytes)
    }
    resolve({ok,status:xhr.status,blob:async()=>xhr.response,json:async()=>JSON.parse(await xhr.response.text())})
   };
   xhr.onerror=xhr.onabort=xhr.ontimeout=()=>reject(Error('Transfer interrupted'));
   xhr.onloadend=()=>signal.removeEventListener('abort',abort);
   signal.addEventListener('abort',abort,{once:true});
   progress(0,total);
   xhr.send(body??null)
  })
 }
 async function request(url,signal,options={},progress,size){
  const auth=session;
  if(!auth||Date.now()>=auth.until){signOut();throw Error('Your session expired. Sign in again.')}
  let res;
  try{
   const headers={Authorization:'Bearer '+auth.token,...options.headers};
   res=progress?await transferBytes(url,signal,headers,options.body,progress,size)
    :await fetch(url,{...options,signal,headers})
  }catch(e){
   signal.throwIfAborted();
   throw Error('Could not reach Drive. Check your connection and refresh the list before retrying.')
  }
  if(res.ok)return res;
  if(res.status===401){
   if(auth===session)signOut();
   throw Error('Your session expired. Sign in again.')
  }
  const reason=(await res.json().catch(()=>null))?.error?.errors?.[0]?.reason;
  if(reason==='storageQuotaExceeded')throw Error('Google Drive is full. Free up space and try again.');
  if(res.status===403)throw Error('Drive denied access. Check permissions and try again.');
  if([404,412].includes(res.status))throw changed();
  throw Error('Google Drive returned an error ('+res.status+'). Refresh the list and try again.')
 }
 const json=async(path,params,signal)=>(await request(base+path+'?'+new URLSearchParams(params),signal)).json();
 const changed=()=>Error('The Drive copy changed. Refresh the list and try again.');
 const path=file=>files+'/'+encodeURIComponent(file.id);
 async function list(signal){
  const rows=[];
  let pageToken;
  do{
   const page=await json(files,{spaces:'appDataFolder',q:'trashed = false',
    fields:'nextPageToken,files('+fields+')',pageSize:100,...(pageToken?{pageToken}:{})},signal);
   for(const file of page.files||[]){
    const id=file.appProperties?.projectId;
    if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)||!file.name.endsWith('.versecue'))continue;
    // Older backups recorded only the Drive file's modification time.
    const edited=Number(file.appProperties.editedAt);
    const changed=Number.isSafeInteger(edited)&&edited>0&&edited<=8640000000000000?edited:Date.parse(file.modifiedTime);
    rows.push({id,title:file.name.slice(0,-9),artist:file.description||'',changed,file})
   }
   pageToken=page.nextPageToken
  }while(pageToken);
  return rows.sort((a,b)=>b.changed-a.changed)
 }
 async function check(file,signal){
  const latest=await json(path(file),{fields:'version'},signal);
  if(latest.version!==file.version)throw changed()
 }
 async function download(file,signal,progress){
  const blob=await (await request(base+path(file)+'?alt=media',signal,{},progress,file.size)).blob();
  await check(file,signal);
  return unpackProject(blob)
 }
 async function upload(song,media,file,signal,progress){
  const blob=packProject(song,media);
  const metadata={name:song.title+'.versecue',description:song.artist,
   appProperties:{projectId:song.id,editedAt:String(song.changed)}};
  if(file)await check(file,signal);
  else metadata.parents=['appDataFolder'];
  // Resumable sessions support projects with large binary audio and artwork.
  const init=await request(base+'/upload'+(file?path(file):files)+'?uploadType=resumable',signal,{
   method:file?'PATCH':'POST',body:JSON.stringify(metadata),
   headers:{'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':blob.type,'X-Upload-Content-Length':String(blob.size)}
  });
  const location=init.headers.get('Location');
  if(!location||new URL(location).origin!==base)throw Error('Drive did not return a valid upload URL.');
  await request(location,signal,{method:'PUT',body:blob},progress)
 }
 async function remove(file,signal){
  await check(file,signal);
  await request(base+path(file),signal,{method:'DELETE'})
 }
 return {prepare,restore,signIn,signOut,account,list,download,upload,remove}
})();
