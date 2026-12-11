// Regenerate after refreshing cudy-catalog.json. Shipping needs no full catalog request.
const fs=require('node:fs'),path=require('node:path');
const file=path.join(__dirname,'../toolbox.js');
const {pack,retailSize}=require(file);
const data=require('../cudy-catalog.json').products.map(p=>[p.model,pack(p),retailSize(p)])
  .sort((a,b)=>a[0].localeCompare(b[0],'en',{numeric:true}));
const src=fs.readFileSync(file,'utf8');
if(!/^const packingIndex=.*;$/m.test(src))throw Error('Missing packing index marker');
fs.writeFileSync(file,src.replace(/^const packingIndex=.*;$/m,()=> 'const packingIndex='+JSON.stringify(data)+';'));
console.log(data.length,data.filter(r=>r[1]).length,data.filter(r=>r[2]).length);
