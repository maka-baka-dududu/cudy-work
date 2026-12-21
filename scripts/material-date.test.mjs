import {materialDate} from '../material-date.js';
import assert from 'node:assert/strict';
for(const [ship,lead] of [['2027-02-03',60],['2027-02-04',90],['2027-04-13',90],['2027-04-14',60],['2027-09-30',60],['2027-10-01',75],['2027-12-06',75],['2027-12-07',60],['2028-03-01',90]]){
 const r=materialDate(ship);
 assert.equal(r.lead,lead,ship);
 assert.equal(Date.parse(ship)-Date.parse(r.due),lead*86400000);
}
assert.throws(()=>materialDate('2027-02-30'));
console.log('calendar PASS');
