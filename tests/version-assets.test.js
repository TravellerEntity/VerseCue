const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const versionAssets=require('../scripts/version-assets.cjs');

test('a changed file invalidates only its own URL',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'verspin-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const css=path.join(root,'main.css');
 fs.writeFileSync(css,'body{}');
 fs.writeFileSync(path.join(root,'app.js'),'let n=1');
 const html='<link href="./main.css?v=1"><script src="app.js"></script><script src="https://example.com/a.js"></script>';
 const first=versionAssets(html,root);
 assert.match(first,/main\.css\?v=[a-f0-9]{16}"/);
 assert.equal(versionAssets(first,root),first);
 fs.writeFileSync(css,'body{color:red}');
 const second=versionAssets(html,root);
 assert.notEqual(first,second);
 assert.equal(first.slice(first.indexOf('<script')),second.slice(second.indexOf('<script')));
 assert.ok(second.includes('src="https://example.com/a.js"'));
 fs.unlinkSync(css);
 assert.throws(()=>versionAssets(html,root),{code:'ENOENT'})
});

test('every local script, stylesheet and manifest in the app is versioned',()=>{
 const root=path.join(__dirname,'../dist');
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const result=versionAssets(html,root);
 for(const file of fs.readdirSync(root).filter(name=>/\.(css|js|webmanifest)$/.test(name))){
  assert.ok(result.includes(file+'?v='),file)
 }
});
