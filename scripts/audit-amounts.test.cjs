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
