'use strict';
const pad=(x,n=2)=>String(x).padStart(n,'0');
function time(ms,long=false){
 if(ms==null)return '--:--.---';
 ms=Math.max(0,Math.round(ms));
 return (long?pad(Math.floor(ms/3600000))+':':'')+pad(Math.floor(ms/60000)%(long?60:Infinity))+':'+pad(Math.floor(ms/1000)%60)+'.'+pad(ms%1000,3)
}
function parseTime(value,rate=30,ticks=1){
 if(value==null||value==='')return null;
 let s=String(value).trim().replace(',','.');
 let unit=s.match(/^(\d+(?:\.\d+)?)(ms|s|m|h|f|t)?$/);
 if(unit)return Math.round(+unit[1]*({ms:1,s:1000,m:60000,h:3600000,f:1000/rate,t:1000/ticks}[unit[2]]||1000));
 let a=s.match(/^(?:(\d+):)?(\d+):([0-5]?\d)(?:(\.\d+)|:(\d+))?$/);
 if(!a||a[1]&&+a[2]>59)return null;
 return Math.round(1000*((+a[1]||0)*3600+(+a[2])*60+(+a[3])+(+a[4]||0)+(+a[5]||0)/rate))
}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const word=(text,t=null,end=null,joined,bg=false,manualEnd)=>({text,t,end,joined,manualEnd,...(bg?{bg:true}:{})});
function segment(text){
 let parts=text.match(/\S+\s*/gu)||[];
 if(typeof Intl.Segmenter==='function'&&/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(text)){
 let seg=new Intl.Segmenter(undefined,{granularity:'word'}),prefix='';parts=[];
 for(let s of seg.segment(text)){
 if(s.isWordLike){parts.push(prefix+s.segment);prefix=''}
 else if(parts.length)parts[parts.length-1]+=s.segment;
 else prefix+=s.segment
 }
 if(prefix)parts.push(prefix)
 }
 return parts.map(x=>word(x))
}
// Keep the lyrics clean. A join belongs to the segment on its right.
function tokenize(text){
 const words=[];
 // Ignore stray markers at a line edge or next to a real space.
 const clean=text.replace(/\|+/g,(m,i,s)=>i&&i+m.length<s.length&&!/\s/.test(s[i-1]+s[i+m.length])?'|':'');
 for(const [i,part] of clean.split('|').entries()){
  for(const [j,chunk] of segment(part).entries()){
   chunk.joined=i>0&&j===0;
   words.push(chunk)
  }
 }
 return words
}
function editText(l){
 return l.words.map(w=>(w.joined?'|':'')+w.text).join('')
}
function line(text,t=null,end=null,words=null){
 text=text.trim();
 if(!words?.length){
  words=tokenize(text);
  text=words.map(w=>w.text).join('')
 }else{
  words.forEach((w,j)=>{
   // Keep spaces outside the highlighted letters, including leading spaces in spans.
   if(j>0&&/^\s/.test(w.text)&&w.text.trim()){
    const trimmed=w.text.trimStart();
    words[j-1].text+=w.text.slice(0,w.text.length-trimmed.length);
    w.text=trimmed
   }
   // Older projects and timed formats encode boundaries in the surrounding whitespace.
   w.joined??=j>0&&!/\s$/.test(words[j-1].text)&&!/^\s/.test(w.text)
  })
 }
 if(words.length&&words[0].t==null&&t!=null)words[0].t=t;
 t??=words[0]?.t??null;
 return {text,t,end,words}
}
function untimed(l){
 return line(l.text,null,null,l.words.map(w=>({...w,t:null,end:null,manualEnd:undefined})))
}
const plain=s=>s.split(/\r\n?|\n/).map(l=>l.trim()).filter(Boolean).map(s=>line(s)).filter(l=>l.text);
function joinWords(words,fallback=''){
 const original=words.map(w=>w.text).join('').trim();
 if(fallback&&original!==fallback.trim()){
 let last=0;
 const indices=words.map(w=>{const i=fallback.indexOf(w.text.trim(),last);last=i+w.text.trim().length;return i});
 if(indices.every(i=>i>=0)&&original.replace(/\s/g,'')===fallback.replace(/\s/g,'')){
 words.forEach((w,i)=>w.text=fallback.slice(indices[i],indices[i+1]));
 }
 }
 return words.map(w=>w.text).join('').trim()
}
function fromLyricsfile(src){
 const data=jsyaml.load(src,{schema:jsyaml.JSON_SCHEMA});
 if(!data||typeof data!=='object')throw Error('Expected a Lyricsfile YAML document.');
 const ms=n=>n==null?null:Number.isSafeInteger(n)&&n>=0?n:(()=>{throw Error('Lyricsfile times must be nonnegative integers in milliseconds.')})();
 let mode='line',lines=[];
 if(Array.isArray(data.lines))for(const l of data.lines){
 if(typeof l?.text!=='string')throw Error('A Lyricsfile line is missing its text.');
 const words=l.words?.map(w=>{if(typeof w?.text!=='string'||!w.text)throw Error('Invalid word text.');return word(w.text,ms(w.start_ms),ms(w.end_ms))});
 if(words?.length){
 mode='word';
 if(joinWords(words,l.text)!==l.text.trim())throw Error('The words do not match the line “'+l.text.slice(0,60)+'”.')
 }
 if(l.text.trim())lines.push(line(l.text,ms(l.start_ms),ms(l.end_ms),words))
 }
 if(!lines.length&&typeof data.plain==='string')lines=plain(data.plain);
 return {lines,mode,title:data.metadata?.title,artist:data.metadata?.artist}
}
function inlineWords(s,start){
 const marks=[...s.matchAll(/<((?:\d+:)?\d+:\d+(?:\.\d+)?)>/g)];
 if(!marks.length)return null;
 const stem=[];
 if(s.slice(0,marks[0].index).trim())stem.push(word(s.slice(0,marks[0].index),start));
 for(let [i,m] of marks.entries()){
 const text=s.slice(m.index+m[0].length,marks[i+1]?.index),t=parseTime(m[1]);
 if(t==null)throw Error('Invalid word time '+m[0]);
 // Consecutive time tags encode an explicit end followed by a new start.
 if(stem.length&&stem.at(-1).end==null&&t>stem.at(-1).t)stem.at(-1).end=t;
 if(text.trim())stem.push(word(text,t));
 else if(stem.length)stem.at(-1).text+=text
 }
 return stem
}
function fromLRC(src){
 let lines=[],mode='line',title='',artist='',offset=0,missed=0;
 for(let s of src.split(/\r?\n/)){
 s=s.trim();if(!s)continue;
 let meta=s.match(/^\[([a-z]+):([^\]]*)\]$/i);
 if(meta){let k=meta[1].toLowerCase();if(k==='ti')title=meta[2];if(k==='ar')artist=meta[2];if(k==='offset')offset=Number(meta[2])||0;continue}
 let times=[],tag;
 while(tag=s.match(/^\[(\d+:\d+(?:[.:]\d+)?)\]\s*/)){
 const t=parseTime(tag[1].replace(/^(\d+:\d+):/,'$1.'));
 if(t==null)throw Error('Invalid LRC time '+tag[0]);
 times.push(t);s=s.slice(tag[0].length)
 }
 if(!s)continue;
 if(!times.length){if(/^\[\d/.test(s))throw Error('Invalid LRC timestamp near '+s.slice(0,25));times=[null];missed++}
 const stem=inlineWords(s,times[0]);
 if(stem)mode='word';
 for(const t of times){
 if(!stem){lines.push(line(s,t));continue}
 const shift=(t||0)-(times[0]||0);
 const ws=stem.map(w=>word(w.text,w.t==null?null:w.t+shift,w.end==null?null:w.end+shift));
 if(ws.length)lines.push(line(joinWords(ws),t,ws.at(-1).end,ws))
 }
 }
 if(!missed)lines.sort((a,b)=>a.t-b.t);
 if(offset)for(const l of lines)for(const part of [l,...l.words])for(const k of ['t','end'])if(part[k]!=null)part[k]=Math.max(0,part[k]-offset);
 return {lines,mode,title,artist}
}
function fromSRT(src){
 const lines=[];
 let mode='line';
 for(let block of src.trim().split(/\n[ \t]*\n+/)){
 let rows=block.split('\n');
 if(/^(WEBVTT|NOTE|STYLE|REGION)/.test(rows[0]))continue;
 if(rows[1]?.includes('-->'))rows.shift();
 const m=rows.shift()?.match(/^\s*(\S+)\s*-->\s*(\S+)/);
 const t=m&&parseTime(m[1]),end=m&&parseTime(m[2]);
 if(t==null||end==null||end<=t)throw Error('Invalid subtitle time in cue '+(lines.length+1)+'.');
 let text=rows.join(' ').replace(/<\/?(?:i|b|u|font|c(?:\.[^\s>]+)?|v|ruby|rt)(?:\s[^>]*)?>/ig,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').trim();
 if(!text)throw Error('Subtitle '+(lines.length+1)+' is empty.');
 const words=inlineWords(text,t);
 if(words?.length){
  mode='word';
  words.at(-1).end??=end;
  lines.push(line(joinWords(words),t,end,words))
 }else lines.push(line(text,t,end))
 }
 return {lines,mode}
}
function fromTTML(src){
 if(/<!DOCTYPE/i.test(src))throw Error('TTML with a document type is unsupported.');
 const doc=new DOMParser().parseFromString(src,'application/xml'),root=doc.documentElement;
 if(root.localName!=='tt'||doc.querySelector('parsererror'))throw Error('Invalid TTML XML. Check the tags and namespaces.');
 let mode='line',lines=[];
 const rate=+root.getAttribute('ttp:frameRate')||30,ticks=+root.getAttribute('ttp:tickRate')||1;
 function read(el,name){
 const raw=el.getAttribute(name);if(raw==null)return null;
 const t=parseTime(raw,rate,ticks);
 if(t==null)throw Error('Invalid TTML time “'+raw+'”.');return t
 }
 for(let p of doc.getElementsByTagNameNS('*','p')){
 let t=read(p,'begin'),end=read(p,'end'),dur=read(p,'dur'),words=[],prefix='',text='';
 function walk(node,bg=false){
 for(let n of node.childNodes){
 if(n.nodeType===1&&['rt','metadata'].includes(n.localName))continue;
 const backing=bg||n.nodeType===1&&n.getAttributeNS('http://www.w3.org/ns/ttml#metadata','role')==='x-bg';
 if(n.nodeType===1&&n.localName!=='br'&&(!n.hasAttribute('begin')&&!n.hasAttribute('end')||n.querySelector('[begin],[end]'))){walk(n,backing);continue}
 let s=n.localName==='br'?' ':n.textContent.replace(/\s+/g,' ');
 text+=s;
 if(n.nodeType===1&&(n.hasAttribute('begin')||n.hasAttribute('end'))&&s.trim()){
 const st=read(n,'begin'),d=read(n,'dur');
 words.push(word(prefix+s,st,read(n,'end')??(st==null||d==null?null:st+d),undefined,backing));prefix=''
 }else if(words.length)words.at(-1).text+=s;else prefix+=s
 }}
 walk(p);
 if(!text.trim())continue;
 if(words.length){mode='word';t??=words[0].t;words[0].text=words[0].text.trimStart();words.at(-1).text=words.at(-1).text.trimEnd()}
 lines.push(line(text,t,end??(t!=null&&dur!=null?t+dur:null),words))
 }
 return {lines,mode}
}
function parseFile(src,filename,includeTiming=true){
 src=src.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n');
 let ext=filename.split('.').pop().toLowerCase();
 const fn=({lrc:fromLRC,srt:fromSRT,vtt:fromSRT,xml:fromTTML,ttml:fromTTML,lyricsfile:fromLyricsfile,yaml:fromLyricsfile,yml:fromLyricsfile,txt:s=>({lines:plain(s),mode:'line'})})[ext];
 if(!fn)throw Error('Choose an LRC, SRT, TTML, Lyricsfile, WebVTT or TXT file.');
 const result=fn(src);
 if(!result.lines.length)throw Error('No lyric lines found in this file.');
 if(result.lines.length>5000)throw Error('Please use fewer than 5,001 lines.');
 // Parse before dropping timing so span boundaries, joins and voices survive.
 if(!includeTiming)result.lines=result.lines.map(untimed);
 return result
}
const exportsWords=(p,fmt)=>p.mode==='word'&&['ttml','lyricsfile','enhanced'].includes(fmt);
function checkProject(p,fmt){
 const errors=new Map();
 p.lines.forEach((l,i)=>{
 const items=fmt==='txt'?[]:exportsWords(p,fmt)?[l,...l.words]:[l];
 let msg='';
 if(!l.text.trim()||!l.words.length||/[\x00-\x08\x0B-\x1F\uFFFD]/.test(l.text))msg='Replace empty text or invalid characters.';
 for(const part of items){
 const t=part.t;
 if(t==null){msg||=part!==l?'Sync “'+part.text.trim()+'”.':'Set a start time.';continue}
 if(!Number.isSafeInteger(t)||t<0)msg||='Use a valid start time.'
 }
 if(msg)errors.set(i,msg)
 });
 return errors
}
// A blank override restores the original imported or inferred end.
const cueEnd=part=>part.manualEnd??part.end;
// Only infer missing ends. A new voice starting never cuts off an explicit interval.
function timingPlan(p,duration){
 const byWord=p.mode==='word';
 const start=l=>byWord?l.words[0]?.t??l.t:l.t;
 const starts=p.lines.map(start).filter(t=>t!=null).sort((a,b)=>a-b);
 function later(times,t){
  let lo=0,hi=times.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(times[mid]<=t)lo=mid+1;else hi=mid}
  return times[lo]
 }
 return p.lines.map((l,i)=>{
  const words=byWord?l.words:[];
  const times=words.map(w=>w.t).filter(t=>t!=null).sort((a,b)=>a-b);
  const last=Math.max(l.t??-1,times.at(-1)??-1);
  const next=p.lines[i+1],tail=byWord?words.at(-1):l;
  const limit=duration||Infinity;
  // A missing end follows the next start. An earlier overlapping voice
  // may extend the line container, but never sets another word's end.
  const following=next&&start(next)>last?start(next):later(starts,last);
  const boundary=cueEnd(l)>last?cueEnd(l):following??(duration>last?duration:last+4000);
  function resolve(part){
   if(part.t==null)return null;
   if(cueEnd(part)>part.t)return cueEnd(part);
   if(!next&&part===tail)return Math.min(part.t+(byWord?3000:10000),limit);
   return later(times,part.t)??boundary
  }
  if(!byWord)return {end:resolve(l),ends:[]};
  const ends=words.map(resolve);
  let end=cueEnd(l)>last?cueEnd(l):null;
  for(const t of ends)if(t!=null&&(end==null||t>end))end=t;
  return {end,ends}
 })
}
function exportFile(p,fmt,duration){
 const words=p.mode==='word',lines=p.lines;
 const plainText=lines.map(l=>l.text).join('\n')+'\n';
 if(fmt==='txt')return plainText;
 const plan=timingPlan(p,duration);
 if(fmt==='lyricsfile'){
 const metadata={title:p.title,artist:p.artist||'Unknown artist'};
 if(duration&&plan.every(c=>c.end<=duration))metadata.duration_ms=duration;
 return jsyaml.dump({version:'1.0',metadata,lines:lines.map((l,i)=>{
 const o={text:l.text,start_ms:l.t};if(cueEnd(l)!=null)o.end_ms=plan[i].end;
 if(words)o.words=l.words.map((w,j)=>({text:w.text,start_ms:w.t,...(cueEnd(w)!=null?{end_ms:plan[i].ends[j]}:{})}));
 return o
 }),plain:plainText},{lineWidth:-1,noRefs:true,forceQuotes:true,quotingType:"'"})
 }
 if(fmt==='lrc'||fmt==='enhanced'){
 const tags='[ti:'+p.title.replace(/[\r\n\]]/g,'')+']\n'+(p.artist?'[ar:'+p.artist.replace(/[\r\n\]]/g,'')+']\n':'');
 return tags+lines.map((l,i)=>'['+time(l.t)+']'+(fmt==='enhanced'&&words?l.words.map((w,j)=>{
 const end=plan[i].ends[j];
 return '<'+time(w.t)+'>'+w.text+(end===l.words[j+1]?.t?'':'<'+time(end)+'>')
 }).join(''):l.text)).join('\n')+'\n'
 }
 if(fmt==='ttml'){
 return '<?xml version="1.0" encoding="UTF-8"?>\n<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xml:lang="und" xml:space="preserve">\n  <body><div>\n'+lines.map((l,i)=>
 '    <p begin="'+time(l.t,true)+'" end="'+time(plan[i].end,true)+'">'+(words?l.words.map((w,j)=>
 (w.bg&&!l.words[j-1]?.bg?'<span ttm:role="x-bg">':'')+
 '<span begin="'+time(w.t,true)+'" end="'+time(plan[i].ends[j],true)+'">'+esc(w.text)+'</span>'+
 (w.bg&&!l.words[j+1]?.bg?'</span>':'')).join(''):esc(l.text))+'</p>').join('\n')+'\n  </div></body>\n</tt>\n'
 }
 const vtt=fmt==='vtt',clock=t=>time(t,true).replace('.',vtt?'.':',');
 return (vtt?'WEBVTT\n\n':'')+lines.map((l,i)=>({l,end:plan[i].end})).sort((a,b)=>a.l.t-b.l.t).map(({l,end},i)=>(i+1)+'\n'+clock(l.t)+' --> '+clock(end)+'\n'+esc(l.text).replaceAll('&#39;',"'").replaceAll('&quot;','"')).join('\n\n')+'\n'
}
