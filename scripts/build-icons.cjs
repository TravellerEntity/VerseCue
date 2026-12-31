// Render the existing waveform on an opaque dark-theme tile.
// The original mark fits a radius of 16.4 in a 36-unit square.
const sharp=require('sharp'),fs=require('node:fs');
const mark=fs.readFileSync('dist/mark.svg','utf8').match(/<path[^>]+>/)[0].replace('#52e3c1','#59e4c1');
async function render(name,size,scale){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" viewBox="0 0 36 36"><rect width="36" height="36" fill="#101214"/><g transform="translate(18 18) scale('+scale+') translate(-18 -18)">'+mark+'</g></svg>';
 await sharp(Buffer.from(svg)).removeAlpha().png().toFile('dist/'+name+'.png')
}
Promise.all([render('icon-192',192,.8),render('icon-512',512,.8),render('apple-touch-icon',180,.74),render('maskable-192',192,.72),render('maskable-512',512,.72)]);
