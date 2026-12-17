const assert = require('node:assert/strict');
const {reconcile} = require('../toolbox.js');
const file = fields => ({id:'INV-1',checks:[],data:new Map(Object.entries(fields)
  .map(([k,val])=>[k,[{val:String(val),loc:'row'}]]))});
const invoice = file({'X · 货款':120,金额:120,货款合计:120,费用合计:0,赠品台数:0,币种:'USD',订单号:'PO1'});
invoice.checks.push({label:'金额合计',ok:true});
const compare = (amount,currency='USD',model='X') => reconcile([invoice,
  file({[model+' · 金额']:amount,金额:120,币种:currency})])[0];
const modelAmount = row => row.k==='X · 金额';
const exact = compare('120.00');
assert(exact.same.some(modelAmount));
assert.deepEqual(exact.review,[]);
assert.deepEqual(exact.info.map(r=>r.k),['订单号']);
assert(compare(121).diff.some(modelAmount));
assert(compare(120,'EUR').review.some(modelAmount));
assert(!compare(120,'USD','Y').same.some(modelAmount));
assert.equal(reconcile([invoice,{...invoice,id:'INV-1-1'}]).length,2);

const single=(id,extra={})=>({...file({数量:10,单价:12,金额:120,币种:'USD',
 [id+' · 数量']:10,[id+' · 单价']:12,[id+' · 金额']:120,...extra}),kind:'商业发票'});
const paired=extra=>reconcile([single('A'),single('B',{HS编码:'123456',...extra})])[0];
assert.equal(paired().same.filter(r=>r.k.includes('↔')).length,3);
assert.deepEqual(paired().review,[]);
for(const extra of [{币种:'EUR'},{数量:11,'B · 数量':11},{单价:13,'B · 单价':13},
 {金额:121,'B · 金额':121},{'C · 数量':1},{'B · 金额':119}]){
 assert(!paired(extra).alias);
 assert(paired(extra).review.some(r=>r.k==='A · 金额'));
}

// Same base model in reverse order. A conflicting line must prevent inference.
const {batch}=require('../toolbox.js');
const doc=(sheet,rows)=>'【工作表 '+sheet+'】\nInvoice No. INV-2\nItem No.\tProduct Description\tQuantity (PCS)\tUnit Price (USD)\tAmount (USD)\n'+rows.replaceAll('|','\t');
const ci=doc('CI','A.002|Router X100, 1 PACK|10|3|30\nA.003|Router X100, 2 PACK|7|6|42');
const customs=doc('in','X100|Router|7|6|42\nX100|Router|10|3|30')+'\n【工作表 D】\n出口货物报关单\n包装种类\t毛重\t净重\n箱\t30\t20';
const variants=(a,b)=>reconcile(batch([a,b]))[0];
assert(variants(ci,customs).same.some(r=>r.k==='A.002 · 金额'));
assert(variants(ci,customs).same.some(r=>r.k==='A.003 · 单价'));
assert(!variants(ci,customs.replace('42','43')).files.some(f=>f.variantNote));
assert(!variants(ci,customs.replace('INV-2','INV-2-1')).files.some(f=>f.variantNote));

const joined=batch(['Invoice No: A1&B2&C3','Invoice No: C3 ＆ A1 & B2','Invoice No:\tA1\t&\tB2\t&\tC3']);
assert(joined.every(f=>f.id==='A1 & B2 & C3'));
assert(reconcile(joined)[0].same.some(r=>r.k==='发票号'));
assert.equal(reconcile([...joined,...batch(['Invoice No: A1','Invoice No: A1&B2&C3-1'])]).length,3);
