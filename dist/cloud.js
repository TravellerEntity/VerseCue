'use strict';
symbols.cloud='M260-160Q160-160 90-230T20-400Q20-488 76-554T220-636Q252-734 332-787T510-840Q634-840 719-757T810-552Q880-530 915-478T950-360Q950-277 892-219T750-160H260ZM260-240H750A120 120 0 0 0 750-480H730V-540A220 220 0 0 0 296-591L288-556H260A158 158 0 0 0 260-240Z';
symbols.cloudSettings='M400-80L384-206L321-242L204-193L124-331L225-410V-550L124-629L204-767L321-718L384-754L400-880H560L576-754L639-718L756-767L836-629L735-550V-410L836-331L756-193L639-242L576-206L560-80ZM480-336A144 144 0 1 0 480-624A144 144 0 1 0 480-336Z';
const cloud=(()=>{
 let pending,last='';
 const stamp=value=>new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
 const branded=(id,label,img,title)=>'<button id="'+id+'" class="wide outlined googleButton" title="'+title+'"><img width="20" height="20" alt="" src="google-'+img+'.png">'+label+'</button>';
 const driveButton=()=>branded('cloudProjects','Cloud projects','drive','Transfer projects with Google Drive');
 const feedback='<div id="cloudProgress" hidden><span class="morph"></span><span role="status"></span></div><div class="error" id="err" role="alert"></div>';
 function hideOverlay(afterClose){
  cancel();
  const panel=$('cloudOverlay');
  const finish=()=>{
   panel.replaceChildren();
   if(typeof afterClose==='function')afterClose()
  };
  if(panel.open)dismissPanel(panel,finish);
  else finish()
 }
 function overLibrary(title,html){
  if(!$('cloudRows'))return modal(title,html);
  const panel=$('cloudOverlay');
  // Keep the original list mounted, including its scroll position and filters.
  const progress=$('cloudProgress');
  progress.hidden=true;$('cloudBody').inert=false;$('retryCloud').disabled=false;
  panel.innerHTML='<div class="panelrow"><h2 id="cloudHeading">'+esc(title)+'</h2><button id="cloudClose" aria-label="Close">'+icon('close')+'</button></div>'+
   html.replace('id="cloudProgress"','id="overlayProgress"').replace('id="cloudBody"','id="overlayBody"').replace('id="err"','id="overlayError"');
  click('cloudClose',hideOverlay);
  panel.oncancel=e=>{e.preventDefault();hideOverlay()};
  showPanel(panel)
 }
 function back(fn){
  const x=$('cloudClose')||$('x');
  x.innerHTML=icon('arrow_back');x.setAttribute('aria-label','Back');x.onclick=()=>{cancel();fn()}
 }
 function cancel(){pending?.abort();pending=null}
 function byteLabel(n){
  const unit=Math.min(4,Math.floor(Math.log10(Math.max(1,n))/3));
  return (n/1000**unit).toFixed(unit?2:0)+' '+['B','KB','MB','GB','TB'][unit]
 }
 function transferMeter(panel,label,signal){
  const meter=document.createElement('div');
  meter.className='transferMeter';
  meter.innerHTML='<canvas role="progressbar"></canvas><div><span></span><span></span></div>';
  const canvas=meter.firstChild,ctx=canvas.getContext('2d');
  canvas.setAttribute('aria-label',label);
  const [left,right]=meter.lastChild.children;
  let frame=0,last=0,target=0,shown=0;
  function paint(now){
   frame=0;
   if(signal.aborted||!meter.isConnected)return;
   const reduced=reducedMotion.matches;
   shown=reduced?target:shown+(target-shown)*(1-Math.exp(-(last?now-last:16)/75));
   last=now;
   if(Math.abs(target-shown)<.0001)shown=target;
   const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1;
   if(canvas.width!==Math.round(w*dpr))canvas.width=Math.round(w*dpr);
   if(canvas.height!==Math.round(h*dpr))canvas.height=Math.round(h*dpr);
   ctx.setTransform(dpr,0,0,dpr,0,0);
   ctx.clearRect(0,0,w,h);
   renderProgress(ctx,w,h,w*shown,getComputedStyle(canvas),true);
   if(!reduced&&shown>0)frame=requestAnimationFrame(paint)
  }
  const observer=new ResizeObserver(schedule);
  function schedule(){if(!frame)frame=requestAnimationFrame(paint)}
  function stop(){
   signal.removeEventListener('abort',stop);
   observer.disconnect();cancelAnimationFrame(frame);meter.remove();
   panel.firstElementChild.hidden=false
  }
  signal.addEventListener('abort',stop,{once:true});
  return {stop,update(loaded,total){
   if(signal.aborted)return;
   if(!meter.parentNode){
    panel.firstElementChild.hidden=true;
    panel.append(meter);observer.observe(canvas)
   }
   left.textContent=byteLabel(loaded);
   right.textContent=total?byteLabel(total):'—';
   target=total?Math.min(1,loaded/total):0;
   if(total)canvas.setAttribute('aria-valuenow',Math.floor(target*100));
   canvas.setAttribute('aria-valuetext',left.textContent+' of '+right.textContent);
   schedule()
  }}
 }
 async function run(label,work){
  cancel();
  const control=pending=new AbortController(),signal=control.signal;
  const progress=$('overlayProgress')||$('cloudProgress'),body=$('overlayBody')||$('cloudBody'),error=$('overlayError')||$('err'),retry=!$('overlayBody')&&$('retryCloud');
  if(retry)retry.disabled=true;
  error.textContent='';progress.hidden=false;progress.children[1].textContent=label;
  body.inert=true;
  let meter;
  try{await work(signal,(loaded,total)=>{
   if(!signal.aborted)(meter??=transferMeter(progress,label,signal)).update(loaded,total)
  })}
  catch(e){
   if(signal.aborted)return;
   if(!drive.account()&&$('cloudRows')&&!$('googleSignIn'))return settings(true,e.message);
   error.textContent=e.message||'Transfer failed. Try again.'
  }finally{
   if(!signal.aborted)meter?.stop();
   if(control===pending){
    pending=null;progress.hidden=true;body.inert=false;
    if(retry)retry.disabled=false
   }
  }
 }
 async function open(){
  await drive.restore();
  if(drive.account())return library();
  modal('Sign in to use cloud projects','<p>Sign in with Google to upload or download projects. Open Cloud sync to sign in?</p>'+actions(primary('signIn','Sign in')));
  click('cancel',savedSongs);click('x',savedSongs);click('signIn',()=>settings(true))
 }
 async function settings(fromLoad=false,notice=''){
  await drive.restore();
  cancel();
  const account=drive.account();
  const info=account?esc(last||'Ready for manual transfers'):'Sign in to transfer projects';
  overLibrary('Cloud sync','<p>Manually back up projects, including audio and artwork, or download them on another device. Only Verspin can open its private Google Drive folder. Changes don’t sync automatically.</p>'+
   '<div class="cloudStatus" role="status">'+icon(account?'check_circle':'cloud')+'<div><strong>'+esc(account||'Signed out')+'</strong><p>'+info+'</p></div></div>'+
   feedback+'<div id="cloudBody">'+(account?driveButton()+button('signOut','Sign out','','wide'):branded('googleSignIn','Sign in with Google','g','Sign in with Google'))+'</div>');
  if(fromLoad)back($('cloudRows')?hideOverlay:account?()=>library():savedSongs);
  ($('overlayError')||$('err')).textContent=notice;
  if(account){
   click('signOut',()=>{drive.signOut();last='';hideOverlay(()=>{if($('cloudRows'))savedSongs();settings(fromLoad)})});
   click('cloudProjects',$('cloudRows')?hideOverlay:()=>library());
   return
  }
  const sign=$('googleSignIn');
  function prepare(){
   sign.onclick=prepare;
   run('Loading Google sign-in…',async signal=>{
    await drive.prepare();signal.throwIfAborted();
    sign.onclick=()=>run('Signing in…',async signal=>{
     await drive.signIn(signal);signal.throwIfAborted();
     if(fromLoad)library();else settings()
    })
   })
  }
  prepare()
 }
 function localSongs(){
  return Object.values(loadSongs()).sort((a,b)=>b.changed-a.changed)
 }
 function uniqueTitle(song,rows){
  const base=song.title;
  let n=2;
  while(rows.some(row=>normalize(row.title)===normalize(song.title)&&normalize(row.artist)===normalize(song.artist)))
   song.title=base+' ('+(n++)+')'
 }
 function conflict(local,remote,upload,choose,returnToList){
  function detail(where,s,other){
   const version=s.changed===other.changed?'':s.changed>other.changed?
    '<span class="newer">Newer version</span>':'<span class="older">Older version</span>';
   const header=where+(version?'<span class="copyBullet" aria-hidden="true"> • </span>'+version:'');
   return '<div class="copyInfo"><small>'+header+'</small><strong>'+esc(s.title)+'</strong><p>Updated '+stamp(s.changed)+'</p></div>'
  }
  const arrow='<div class="copyArrow" role="img" aria-label="'+(upload?'Upload to Google Drive':'Download to this device')+'">'+
   icon(upload?'arrow_downward':'arrow_upward')+'</div>';
  overLibrary('Project already exists','<p>These projects have the same ID. Replacing the '+(upload?'Drive':'local')+' copy will overwrite it, including its audio.</p>'+
   detail('This device',local,remote)+arrow+detail('Google Drive',remote,local)+feedback+
   '<div id="cloudBody">'+button('separate',upload?'Upload as separate project':'Import as separate project','','outlined wide')+
   '<div class="buttons">'+button('cancel','Cancel')+primary('replace',upload?'Replace in Drive':'Replace local','',true)+'</div></div>');
  click('cancel',returnToList);
  click('separate',()=>choose(true));click('replace',()=>choose(false))
 }
 function library(upload=false,query=''){
  if($('cloudOverlay').open)return hideOverlay(()=>library(upload,query));
  cancel();
  if(!drive.account())return settings(true);
  modal('Cloud projects','<div id="cloudBody"><div class="segment" role="group" aria-label="Project location">'+
   button('driveTab','Google Drive')+button('localTab','This device')+'</div>'+
   '<p id="direction"></p><input id="cloudQuery" type="search" placeholder="Search title or artist" aria-label="Search projects">'+
   '<div id="cloudRows"></div></div>'+feedback+'<button id="retryCloud" class="wide outlined" hidden>Refresh list</button>',
   '<button id="cloudSettings" aria-label="Cloud sync settings" title="Cloud sync settings">'+icon('cloudSettings')+'</button>');
  back(savedSongs);click('cloudSettings',()=>settings(true));
  const input=$('cloudQuery'),rows=$('cloudRows'),retry=$('retryCloud');
  let remote=[],local=localSongs();
  const reload=()=>library(upload,input.value);
  retry.onclick=reload;
  input.value=query;
  function show(){
   $('driveTab').setAttribute('aria-pressed',String(!upload));
   $('localTab').setAttribute('aria-pressed',String(upload));
   $('direction').textContent=upload?'Choose a local project to upload to Google Drive.':'Download a project to open it here or delete its Drive copy.';
   const source=upload?local:remote,target=upload?remote:local;
   const q=normalize(input.value),matches=source.filter(s=>normalize(s.title+' '+s.artist).includes(q));
   rows.innerHTML=matches.map((s,i)=>{
    const other=target.find(t=>t.id===s.id);
    let comparison='';
    if(other){
     if(s.changed===other.changed)comparison='<small class="also current">Up to date</small>';
     else if(s.changed>other.changed)comparison='<small class="also newest">Newest version</small>';
     else comparison='<small class="also older">'+(upload?'Newer in Drive':'Newer on device')+'</small>'
    }
    const track='<span class="track"><strong class="cut">'+esc(s.title)+'</strong>'+
     (s.artist?'<small class="cut">'+esc(s.artist)+'</small>':'')+'<small>Updated '+stamp(s.changed)+'</small>'+
     comparison+'</span>';
    if(upload)return button('transfer'+i,track+'<span class="transferAction">'+icon('arrow_upward')+'Upload</span>','','choice');
    return '<div class="choice driveRow">'+track+'<div class="driveActions">'+
     '<button id="transfer'+i+'" class="primary" aria-label="Download '+esc(s.title)+'" title="Download">'+icon('download')+'</button>'+
     '<button id="cloudDelete'+i+'" class="primary destructive" aria-label="Delete '+esc(s.title)+' from Google Drive" title="Delete from Google Drive">'+icon('delete')+'</button></div></div>'
   }).join('')||'<p>'+(q?'No matching projects.':upload?'No projects saved on this device.':'No backups yet. Choose This device to upload your first project.')+'</p>';
   matches.forEach((s,i)=>{
    click('transfer'+i,()=>transfer(s));
    if(!upload)click('cloudDelete'+i,()=>confirmDelete(s))
   })
  }
  function confirmDelete(song){
   if(!drive.account())return settings(true);
   overLibrary('Delete cloud project?','<p>Permanently delete “'+esc(song.title)+'”, its lyrics, timings and saved audio from Google Drive? This cannot be undone.</p>'+
    '<p>Local copies will stay on your devices.</p>'+feedback+
    '<div id="cloudBody" class="buttons">'+button('cancel','Cancel')+primary('confirmCloudDelete','Delete','',true)+'</div>');
   click('cancel',hideOverlay);
   click('confirmCloudDelete',()=>run('Deleting Drive copy…',async signal=>{
    await drive.remove(song.file,signal);
    signal.throwIfAborted();
    last='Deleted “'+song.title+'” from Drive · '+stamp(Date.now());
    toast('Deleted “'+song.title+'” from Google Drive');
    reload()
   }))
  }
  input.oninput=show;
  click('driveTab',()=>{upload=false;show()});click('localTab',()=>{upload=true;show()});
  function transfer(selected){
   if(!drive.account())return settings(true);
   run('Checking copies…',async signal=>{
    remote=await drive.list(signal);signal.throwIfAborted();
    local=localSongs();
    const here=local.find(s=>s.id===selected.id);
    const there=upload?remote.find(s=>s.id===selected.id):remote.find(s=>s.file.id===selected.file.id);
   if(upload?!here||here.revision!==selected.revision:!there||there.id!==selected.id||there.file.version!==selected.file.version)
     throw Error('This project changed. Refresh the list before transferring.');
    const choose=separate=>{
     run(upload?'Uploading project…':'Downloading project…',async (signal,report)=>{
      if(upload){
       if(read('song:'+here.id)?.revision!==here.revision)
        throw Error('The local project changed. Refresh the list and try again.');
       if(!separate&&remote.filter(s=>s.id===here.id).length>1)
        throw Error('Multiple Drive copies have this ID. Upload as a separate project instead.');
       const song={...here};
       if(separate){song.id=crypto.randomUUID();uniqueTitle(song,remote)}
       const media=here.audio?(here.id===p.id&&p.audio===here.audio&&currentMedia||await storage('get',here.audio)):null;
       if(here.audio&&!media?.file)throw Error('Reattach the missing audio before uploading.');
       await drive.upload(song,media,separate?null:there?.file,signal,report);
       signal.throwIfAborted();
       last='Uploaded “'+song.title+'” · '+stamp(Date.now());
       toast('Uploaded “'+song.title+'” to Google Drive');
       library(false)
      }else{
       const {song,media}=await drive.download(there.file,signal,report);
       signal.throwIfAborted();
       song.id=separate?crypto.randomUUID():there.id;
       song.changed=there.changed;
       if(separate||!here)uniqueTitle(song,localSongs());
       await install(song,media,separate?null:here,signal);
       last='Downloaded “'+song.title+'” · '+stamp(Date.now());
       toast('Downloaded “'+song.title+'” to this device')
      }
     })
    };
    if(here&&there)conflict(here,there,upload,choose,hideOverlay);
    else choose(false)
   })
  }
  show();rows.innerHTML='';
  run('Loading projects…',async signal=>{
   remote=await drive.list(signal);signal.throwIfAborted();show()
  });
  retry.hidden=false;
 }
 async function install(song,media,previous,signal){
  if(media){
   const bytes=await media.file.arrayBuffer();
   song.audio=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
   signal.throwIfAborted();
   try{
    const cached=await storage('get',song.audio);
    signal.throwIfAborted();
    if(!cached?.file)await storage('put',song.audio,media)
   }catch{throw Error('Could not store the audio. Check device storage.')}
  }
  signal.throwIfAborted();
  // Commit only after validation and audio storage, without switching the editor on failure.
  const stored=read('song:'+song.id);
  if((previous?(!stored||stored.revision!==previous.revision||stored.changed!==previous.changed):stored||projects[song.id])||
   (p.id===song.id&&p.revision!==stored?.revision))
   throw Error('The local copy changed. Reload Verspin and try again.');
  song.revision=crypto.randomUUID();
  const {viewOnly,...data}=song;
  if(!write('song:'+song.id,localRecord(data)))throw Error('Could not save this project. Check browser storage.');
  if(!write('viewOnly:'+song.id,viewOnly))toast('Could not save the viewing preference.');
  projects[song.id]=song;
  activate(song,media);
  if(previous?.audio!==song.audio)releaseAudio(previous?.audio)
 }
 return {driveButton,open,settings,cancel:hideOverlay}
})();
