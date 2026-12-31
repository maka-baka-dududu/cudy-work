const assert=require('node:assert/strict');
const {mixPlan,fleet}=require('../toolbox.js');
const rows=[
  {w:640,h:520,z:330,qty:134,kg:10,pcs:1},
  {w:530,h:410,z:280,qty:200,kg:10,pcs:1}
];
const load=bin=>bin.items.reduce((n,t)=>n+t.boxes,0);
function verify(plan,order,limits={}){
  const totals=order.map(()=>0);
  for(const bin of plan.bins){
    assert.ok(!plan.payload||bin.kg<=plan.payload+1e-7);
    bin.items.forEach((t,i)=>{
      totals[t.i]+=t.boxes;
      assert.ok(t.x>=0&&t.y>=0&&t.x+t.w<=plan.L&&t.y+t.h<=plan.B);
      assert.ok(t.height<=Math.min(plan.Z,limits.looseLimit||Infinity));
      assert.ok(t.boxes<=(order[t.i].looseCap||limits.looseCap||Infinity));
      for(const u of bin.items.slice(0,i)){
        assert.ok(t.x+t.w<=u.x||u.x+u.w<=t.x||t.y+t.h<=u.y||u.y+u.h<=t.y);
      }
    });
  }
  assert.deepEqual(totals,order.map(r=>Math.ceil(r.qty/r.pcs)));
}
function compare(order,spec,limits={}){
  const run=looseOrient=>mixPlan(order,{...limits,looseOrient},spec,true);
  const auto=run('any');
  verify(auto,order,limits);
  for(const mode of ['flat','w_up','h_up']){
    const fixed=run(mode);
    assert.ok(auto.bins.length<=fixed.bins.length);
    if(auto.bins.length===fixed.bins.length)assert.ok(load(auto.bins[0])>=load(fixed.bins[0]));
  }
  return auto;
}
// Density alone requires two containers for this synthetic order.
assert.equal(compare(rows,fleet[0]).bins.length,1);
for(const spec of fleet){
  compare(rows.map(r=>({...r,qty:r.qty*3})),spec,{looseLimit:2100,looseCap:5});
  compare(rows,[...spec.slice(0,5),1450]);
}
const tall=[{...rows[0],z:2500,qty:1}];
assert.throws(()=>mixPlan(tall,{looseOrient:'flat'},fleet[0],true),/门高/);
verify(mixPlan(tall,{looseOrient:'any'},fleet[0],true),tall);
module.exports=verify;

// The volume ceiling includes empty geometry. Never count a partial tail as full.
const cube=['test',1000,1000,1000,1000,1000,''];
const part=[{w:500,h:500,z:500,qty:73,pcs:10,kg:4}];
const capped=mixPlan(part,{looseOrient:'any',reserve:12.5},cube,true);
verify(capped,part);
assert.deepEqual(capped.bins.map(load),[7,1]);
assert.deepEqual(capped.bins.map(b=>b.items.reduce((n,t)=>n+t.qty,0)),[70,3]);
assert.deepEqual(capped.bins.map(b=>b.kg),[28,4]);
assert.equal(mixPlan(part,{looseOrient:'any',reserve:0},cube,true).bins.length,1);
assert.throws(()=>mixPlan(part,{looseOrient:'any',reserve:90},cube,true),/预留后/);
for(const spec of fleet){
  const plan=compare(rows,spec,{reserve:25});
  for(const bin of plan.bins)assert.ok(bin.volume<=spec[1]*spec[2]*spec[3]*.75);
}
