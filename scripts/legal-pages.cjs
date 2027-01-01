// Keep public verification pages and the in-app documents from a single source.
const fs=require('node:fs');
const html=fs.readFileSync('dist/index.html','utf8');
const documents=html.match(/<details class="license legal"[\s\S]*?<\/details>/g);
if(documents?.length!==2)throw Error('Expected two legal documents');
for(const [index,name] of ['privacy','terms'].entries()){
 const document=documents[index].replace('<details ','<details open ');
 const title=document.match(/<summary>(.*?)<\/summary>/)[1];
 const page=html.replace(/<title>.*?<\/title>/,'<title>'+title+'</title>')
  .replace('href="https://verspin.app/"','href="https://verspin.app/'+name+'.html"')
  .replace(/<meta name="description".*?>/,'<meta name="description" content="'+title+'">')
  .replace('<body>', '<body><noscript><dialog open aria-label="Legal" style="position:fixed;inset:0;z-index:999">'+document+'</dialog></noscript>');
 if(!page.includes('<details open '))throw Error('Missing legal fallback');
 fs.writeFileSync('dist/'+name+'.html',page)
}
