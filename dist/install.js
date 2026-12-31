(()=>{
 const standalone=matchMedia('(display-mode: standalone)');
 const installed=()=>standalone.matches||navigator.standalone===true;
 const ios=/iPhone|iPod|iPad/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const mobile=ios||navigator.userAgentData?.mobile||/Android|Mobile/i.test(navigator.userAgent)||matchMedia('(pointer: coarse) and (max-width: 1024px)').matches;
 const seen='vc:installOfferSeen';
 if(!mobile||installed())return;
 try{if(localStorage.getItem(seen))return}catch{}
 let deferred,offer,finished=false;
 function dismiss(){
  finished=true;
  deferred=null;
  if(offer)offer.hidden=true;
  if(document.getElementById('installInstructions'))closeDialog()
 }
 window.addEventListener('beforeinstallprompt',event=>{
  if(finished||installed())return;
  event.preventDefault();
  deferred=event;
  const ready=document.getElementById('installReady');
  if(ready)ready.hidden=false
 });
 window.addEventListener('appinstalled',dismiss);
 standalone.addEventListener?.('change',()=>{if(installed())dismiss()});
 function instructions(){
  const content=ios?'Open this page in Safari, tap Share, then choose Add to Home Screen. Turn on Open as Web App if shown.':
   'Open the browser menu and choose Add to Home screen or Install app if available. If neither appears, try opening VerseCue in Chrome.';
  modal('Install VerseCue','<p id="installInstructions">'+content+'</p><div class="buttons">'+button('cancel','Close')+primary('installReady','Install')+'</div>');
  $('installReady').hidden=!deferred;
  $('installReady').onclick=requestInstall
 }
 async function requestInstall(){
  if(!deferred)return instructions();
  const event=deferred;
  deferred=null;
  if(document.getElementById('installInstructions'))closeDialog();
  try{
   await event.prompt();
   dismiss()
  }catch{instructions()}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  if(finished||installed())return;
  offer=document.getElementById('installOffer');
  document.getElementById('installApp').onclick=requestInstall;
  document.getElementById('dismissInstall').onclick=dismiss;
  offer.hidden=false;
  try{localStorage.setItem(seen,'1')}catch{}
 })
})();
