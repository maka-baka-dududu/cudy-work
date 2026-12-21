// First lunar day, Hong Kong Observatory calendar tables, 2025–2040.
// Planning windows, not a claim about the factory's actual shutdown dates.
const spring=['01-29','02-17','02-06','01-26','02-13','02-03','01-23','02-11','01-31','02-19','02-08','01-28','02-15','02-04','01-24','02-12'];
const move=(iso,n)=>new Date(Date.parse(iso)+n*86400000).toISOString().slice(0,10);
export function materialDate(ship){
 const year=Number(ship.slice(0,4));
 if(!spring[year-2025]||!Number.isFinite(Date.parse(ship))||move(ship,0)!==ship)throw Error('请填写 2025 至 2040 年的有效出货日');
 const start=move(ship,-60);
 const plan=(lead,label)=>({lead,due:move(ship,-lead),label});
 const first=year+'-'+spring[year-2025];
 const from=move(first,-2),end=move(first,6);
 if(ship>=from&&start<=end)return plan(90,'春节 '+from+' 至 '+end);
 const oct=year+'-10-01',last=year+(year===2025?'-10-08':'-10-07');
 if(ship>=oct&&start<=last)return plan(75,'国庆 '+oct+' 至 '+last);
 return plan(60,'常规备料');
}
