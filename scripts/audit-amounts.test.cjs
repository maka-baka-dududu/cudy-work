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
