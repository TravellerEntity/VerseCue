const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');

// Stamp the deployment copy before the legal pages inherit its asset URLs.
function versionAssets(html,root){
 const base=new URL('https://verspin.app/');
 const hashes=new Map();
 const result=html.replace(/<(?:script|link)\b[^>]*>/gi,tag=>
  tag.replace(/(\s(?:src|href)=)(["'])([^"']+)\2/i,(attr,prefix,quote,source)=>{
   const url=new URL(source,base);
   if(url.origin!==base.origin||!/[.](css|js|webmanifest)$/i.test(url.pathname))return attr;
   const file=path.join(root,decodeURIComponent(url.pathname));
   if(!hashes.has(file)){
    hashes.set(file,createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0,16))
   }
   url.searchParams.set('v',hashes.get(file));
   return prefix+quote+source.split(/[?#]/)[0]+url.search+url.hash+quote
  })
 );
 if(!hashes.size)throw Error('No local assets found in index.html');
 return result
}
if(require.main===module){
 const index='dist/index.html';
 fs.writeFileSync(index,versionAssets(fs.readFileSync(index,'utf8'),'dist'))
}
module.exports=versionAssets;
