// Versioned JSON header followed by the original media bytes, without base64 expansion.
// Preserve the version 1 identifier for existing downloads and Drive backups.
function packProject(song,media){
 const {title,artist,mode,lines,cur,pos,draft,demo}=song;
 const file=media?.file,art=media?.art;
 const json=new TextEncoder().encode(JSON.stringify({format:'VerseCue',version:1,viewOnly:song.viewOnly===true,
  title,artist,mode,lines,cur,pos,draft,demo,audioSize:file?.size||0,audioType:file?.type,
  artSize:art?.size||0,artType:art?.type}));
 const header=new DataView(new ArrayBuffer(4));
 header.setUint32(0,json.length);
 return new Blob([header,json,file||'',art||''],{type:'application/octet-stream'})
}
async function unpackProject(blob){
 function check(ok){if(!ok)throw Error('Invalid Verspin project')}
 const integer=n=>Number.isSafeInteger(n)&&n>=0;
 const size=new DataView(await blob.slice(0,4).arrayBuffer()).getUint32(0);
 const offset=4+size;
 check(size<=32000000&&offset<=blob.size);
 const data=JSON.parse(await blob.slice(4,offset).text());
 const {format,version,title,artist,mode,cur,pos,lines,draft,audioSize,artSize,audioType,artType}=data;
 check(format==='VerseCue'&&version===1&&typeof title==='string'&&title.trim()&&typeof artist==='string');
 check(['line','word'].includes(mode)&&Array.isArray(cur)&&cur.length===2&&cur.every(integer)&&integer(pos));
 check(integer(audioSize)&&integer(artSize)&&offset+audioSize+artSize===blob.size);
 check(Array.isArray(lines));
 function cue({text,t,end,manualEnd}){
  check(typeof text==='string'&&[t,end,manualEnd].every(v=>v==null||integer(v)));
  return {text,t:t??null,end:end??null,manualEnd:manualEnd??undefined}
 }
 const song={title,artist,mode,cur,pos,viewOnly:data.viewOnly===true,lines:lines.map(l=>{
  check(Array.isArray(l.words)&&l.words.length);
  const words=l.words.map(w=>({...cue(w),joined:!!w.joined,bg:!!w.bg}));
  return {...cue(l),words}
 })};
 if(draft){
  check(integer(draft.i)&&draft.i<=lines.length&&typeof draft.text==='string');
  song.draft={i:draft.i,text:draft.text,editing:!!draft.editing}
 }
 if(data.demo===true&&!audioSize)song.demo=true;
 const type=/^audio\/[\w.+-]+$/i.test(audioType)?audioType:'';
 const file=audioSize?blob.slice(offset,offset+audioSize,type):null;
 const art=artSize&&/^image\/(jpeg|jpg|png|webp)$/i.test(artType)?blob.slice(offset+audioSize,blob.size,artType):null;
 return {song,media:file?{file,art}:null}
}
