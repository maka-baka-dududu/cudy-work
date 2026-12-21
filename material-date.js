// Lunar 12/22 through 1/10 inclusive, Hong Kong Observatory calendar tables, 2025–2040.
// Planning windows, not a claim about the factory's actual shutdown dates.
const spring=[
 ['2025-01-21','2025-02-07'],
 ['2026-02-09','2026-02-26'],
 ['2027-01-29','2027-02-15'],
 ['2028-01-18','2028-02-04'],
 ['2029-02-05','2029-02-22'],
 ['2030-01-25','2030-02-12'],
 ['2031-01-15','2031-02-01'],
 ['2032-02-03','2032-02-20'],
 ['2033-01-22','2033-02-09'],
 ['2034-02-10','2034-02-28'],
 ['2035-01-30','2035-02-17'],
 ['2036-01-19','2036-02-06'],
 ['2037-02-06','2037-02-24'],
 ['2038-01-26','2038-02-13'],
 ['2039-01-16','2039-02-02'],
 ['2040-02-04','2040-02-21']
];
const move=(iso,n)=>new Date(Date.parse(iso)+n*86400000).toISOString().slice(0,10);
export function materialDate(ship){
 const year=Number(ship.slice(0,4));
 if(!spring[year-2025]||!Number.isFinite(Date.parse(ship))||move(ship,0)!==ship)throw Error('请填写 2025 至 2040 年的有效出货日');
 const start=move(ship,-60);
 const plan=(lead,label)=>({lead,due:move(ship,-lead),label});
 const [from,end]=spring[year-2025];
 if(ship>=from&&start<=end)return plan(90,'春节 '+from+' 至 '+end);
 const oct=year+'-10-01',last=year+(year===2025?'-10-08':'-10-07');
 if(ship>=oct&&start<=last)return plan(75,'国庆 '+oct+' 至 '+last);
 return plan(60,'常规备料');
}
export const previewDate=(day,days=3)=>move(day,-days);
export const noticeSlot=days=>days===3?'normal-pre':'normal-pre-'+days;
export const noticeLimit=10;
export function noticeDays(values=[3]){
 if(!Array.isArray(values)||values.some(n=>!Number.isInteger(n)||n<1||n>365))throw Error('提前天数请填 1 至 365 的整数');
 const days=[...new Set(values)].sort((a,b)=>b-a);
 if(days.length>noticeLimit)throw Error('最多添加 '+noticeLimit+' 次提前提醒');
 return days;
}
