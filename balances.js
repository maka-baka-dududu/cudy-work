(() => {
 function mount(page,esc){
  const q=sel=>page.querySelector(sel);
  const report=q('[name=report]'),query=q('input'),stage=q('[name=stage]'),seller=q('[name=seller]'),summary=q('[role=status]'),list=q('.balance-list');
  let rows=[],seq=0;
  const date=ms=>new Date(ms+28800000).toISOString().slice(0,16).replace('T',' ');
  const format=cents=>(cents/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const norm=v=>v.normalize('NFKC').toLowerCase();
  const state=d=>d<0?'已到期':d===0?'今日到期':d<=7?'7天内到期':'以后到期';
  function draw(){
   const today=Date.parse(date(Date.now()).slice(0,10));
   const words=norm(query.value).trim().split(/\s+/);
   const hits=rows.map(r=>({...r,days:(Date.parse(r.due)-today)/86400000})).filter(r=>{
    const text=norm([r.customer,r.code,r.number,r.seller,r.note,r.terms,r.currency,r.source,r.due,r.date].join(' '));
    return (!seller.value||seller.value===r.seller)&&(!stage.value||stage.value===state(r.days))&&words.every(w=>text.includes(w));
   }).sort((a,b)=>a.due.localeCompare(b.due));
   const sums=new Map();
   for(const r of hits){
    const s=sums.get(r.currency)||[0,0,0];
    s[0]+=r.cents;
    if(r.days<0)s[1]+=r.cents;
    else if(r.days<=7)s[2]+=r.cents;
    sums.set(r.currency,s);
   }
   summary.innerHTML=`<b>${new Set(hits.map(r=>r.code||r.customer)).size} 家客户 · ${hits.length} 条明细</b>`+
    [...sums].map(([c,s])=>`<p>${esc(c)}应收 <b>${format(s[0])}</b>　已过到期日 <b>${format(s[1])}</b>　今天至 7 天后 <b>${format(s[2])}</b></p>`).join('');
   list.innerHTML=hits.length?`<table><thead><tr><th>到期日</th><th>客户</th><th>应收金额</th><th>单据编号 / 业务日期</th><th>销售员 / 收款条件</th><th>备注 / 来源</th></tr></thead><tbody>${hits.map(r=>`<tr>
    <td>${esc(r.due)}<small>${r.days<0?'已过 '+(-r.days)+' 天':r.days?'还有 '+r.days+' 天':'今日到期'}</small></td>
    <td>${esc(r.customer)}<small>${esc(r.code)}</small></td><td><b>${esc(r.currency)} ${format(r.cents)}</b></td>
    <td>${esc(r.number)}<small>${esc(r.date)}</small></td><td>${esc(r.seller)}<small>${esc(r.terms)}</small></td>
    <td>${esc(r.note)}<small>${esc(r.source)}</small></td></tr>`).join('')}</tbody></table>`:'没有匹配的应收记录';
  }
  async function load(){
   const version=++seq,who=seller.value;
   rows=[];list.replaceChildren();summary.textContent='正在读取余额表…';
   try{
    const data=await window.ODMMember.production({action:'balances',key:report.value});
    if(version!==seq||!page.isConnected)return;
    report.innerHTML=data.reports.map(r=>`<option value="${esc(r.key)}">${date(r.received)} · ${r.count} 条</option>`).join('');
    if(!data.reports.length){summary.textContent='暂无余额表';return}
    report.value=data.key;
    rows=data.rows;
    seller.innerHTML='<option value="">全部销售员</option>'+[...new Set(rows.map(r=>r.seller))].map(v=>`<option>${esc(v)}</option>`).join('');
    if(rows.some(r=>r.seller===who))seller.value=who;
    draw();
   }catch(e){if(version===seq)summary.textContent=e.message||'读取失败，请重试'}
  }
  report.onchange=load;
  seller.onchange=stage.onchange=query.oninput=draw;
  q('button').onclick=()=>{report.value=query.value=stage.value=seller.value='';load()};
  load();
 }
 window.ODMBalances={mount};
})();
