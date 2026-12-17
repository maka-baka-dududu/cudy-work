const assert=require('node:assert/strict');
const {batch,reconcile}=require('../toolbox.js');
const pl=`【工作表 PL】
[1] MARKS|CTNS|Q'TY|N.W./CTN|G.W./CTN|N.W. (KGS)|G.W.|CBM
[2] X|10|20|2|3|20|30|1
[3] Accessory|1|1|1|2|1|2|1
[4] Total|11|21|||21|32|2`.replaceAll('|','\t');
const dec='【工作表 D】\n[1] 出口货物报关单\n[2] 包装种类\t毛重\t净重\n[3] 箱\t32\t20';
const group=(...texts)=>reconcile(batch(texts))[0];
const exact=group(pl,dec);
assert(exact.same.some(r=>r.k==='申报净重与整机净重'));
assert(exact.review.some(r=>r.note?.includes('配件 1 kg')));
assert(!exact.info.some(r=>r.k==='申报净重'));
assert(group(pl,dec.replace('32\t20','32\t21')).same.some(r=>r.k==='申报净重与装箱总净重'));
assert(group(pl,dec.replace('32\t20','32\t19')).diff.some(r=>r.k.includes('申报净重')));
assert(group(pl.replace('20\t30','19\t30'),dec).diff.some(r=>r.k.includes('申报净重')));
for(const combined of [pl+'\n'+dec,dec+'\n'+pl]){
 assert(!group(combined).same.length);
 assert(group(combined,pl).same.some(r=>r.k==='申报净重与整机净重'));
}
