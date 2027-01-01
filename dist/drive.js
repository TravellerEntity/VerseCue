'use strict';
// Keep short-lived authorization within this tab, including across reloads.
const drive=(()=>{
 const scope='https://www.googleapis.com/auth/drive.appdata';
 const base='https://www.googleapis.com',files='/drive/v3/files';
 const fields='id,name,description,appProperties,modifiedTime,version';
 const sessionKey='vc:drive:session';
 let session,library;
 function signOut(){
  session=null;
  try{window.sessionStorage.removeItem(sessionKey)}catch{}
 }
 try{
  const saved=JSON.parse(window.sessionStorage.getItem(sessionKey));
  if(saved&&saved.clientId===window.googleClientId&&saved.clientId&&
   typeof saved.account==='string'&&saved.account&&typeof saved.token==='string'&&saved.token&&
   Number.isFinite(saved.until)&&saved.until>Date.now())session=saved;
  else if(saved)signOut()
 }catch{signOut()}
 function account(){
  if(session&&Date.now()>=session.until)signOut();
  return session?.account
 }
 async function prepare(){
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
  if(window.google?.accounts?.oauth2)return Promise.resolve();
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
   throw Error('Allow access to VerseCue’s private Drive folder to continue.');
  const auth={clientId:window.googleClientId,token:response.access_token,until:Date.now()+response.expires_in*1000-30000};
  session=auth;
  try{
   const {user}=await json('/drive/v3/about',{fields:'user(displayName,emailAddress)'},signal);
   signal.throwIfAborted();
   auth.account=user.emailAddress||user.displayName||'Google Drive';
   if(session===auth)try{window.sessionStorage.setItem(sessionKey,JSON.stringify(auth))}catch{}
  }catch(e){if(session===auth)signOut();throw e}
 }
 async function request(url,signal,options={}){
  const auth=session;
  if(!auth||Date.now()>=auth.until){signOut();throw Error('Your session expired. Sign in again.')}
  let res;
  try{
   res=await fetch(url,{...options,signal,headers:{Authorization:'Bearer '+auth.token,...options.headers}})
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
 async function download(file,signal){
  const blob=await (await request(base+path(file)+'?alt=media',signal)).blob();
  await check(file,signal);
  return unpackProject(blob)
 }
 async function upload(song,media,file,signal){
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
  await request(location,signal,{method:'PUT',body:blob})
 }
 async function remove(file,signal){
  await check(file,signal);
  await request(base+path(file),signal,{method:'DELETE'})
 }
 return {prepare,signIn,signOut,account,list,download,upload,remove}
})();
