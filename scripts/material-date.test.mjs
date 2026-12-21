import {materialDate} from '../material-date.js';
import assert from 'node:assert/strict';
for(const [ship,lead] of [['2027-01-28',60],['2027-01-29',90],['2027-04-16',90],['2027-04-17',60],['2027-09-30',60],['2027-10-01',75],['2027-12-06',75],['2027-12-07',60],['2028-03-01',90]]){
 const r=materialDate(ship);
 assert.equal(r.lead,lead,ship);
 assert.equal(Date.parse(ship)-Date.parse(r.due),lead*86400000);
}
assert.equal(materialDate('2027-02-01').label,'春节 2027-01-29 至 2027-02-15');
assert.equal(materialDate('2030-01-24').lead,60);
assert.equal(materialDate('2030-01-25').label,'春节 2030-01-25 至 2030-02-12');
assert.throws(()=>materialDate('2027-02-30'));
console.log('calendar PASS');
