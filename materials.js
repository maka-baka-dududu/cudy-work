import {materialDate} from './material-date.js?v=2';
const host=document.getElementById('planner');
const member=window.ODMMember;
function mount(){
 const api=member.getPlannerAPI();
 const {getDoc,getActive,projectSummary,today,esc}=api;
 const startUser=getActive();
 if(!startUser)return;
 let dirty=false,pending=false;
 const okLeave=()=>!pending&&(!dirty||confirm('放弃未保存的修改？'));
 const getSummaries=()=>getDoc().projects.map(p=>{try{return projectSummary(p,today())}catch{return null}}).filter(Boolean);
 window.onbeforeunload=e=>{if(dirty||pending){e.preventDefault();e.returnValue=''}};
 function setErr(msg){host.querySelector('.mb-msg').textContent=msg;window.scrollTo(0,0)}
 function showToast(msg){host.querySelector('.mb-msg').textContent=msg}
 function shell(title,content){
  dirty=false;
  host.innerHTML=`<div class="mb-wrap"><header class="mb-head"><div><h2>${title}</h2><small>${esc(startUser.user)} · 仅自己可见</small></div><a href="./">← 返回工作台</a></header><p class="mb-msg" role="status"></p>${content}</div>`;
 }
 shell('我的备料提醒','正在读取订单…');
 async function materialView(body={op:'list'}){
  if(pending||getActive()!==startUser)return;

  pending=true;
  let result;
  const controls=host.querySelectorAll('input,button,select');
  controls.forEach(c=>c.disabled=true);
  try{result=await api.materials(body)}
  catch(e){setErr(e.message);return}
  finally{pending=false;controls.forEach(c=>c.disabled=false)}
  if(getActive()!==startUser)return;
  const projects=getSummaries(),rows=result.rows.sort((a,b)=>a.due.localeCompare(b.due));
  const titles={normal:'常规备料',early:'急单提前备料',ask:'采购询期'};
  shell('我的备料提醒',`
    <section class="rules">
    <h3>如何使用</h3>
    <p>填写订单、型号、数量和出货日，核对自动计算的日期，再勾选开启并保存。也可从个人排期复制项目名和出货日，后续变更需在这里更新。</p>
    <p><b>怎么算</b>　从出货日倒推 60 个自然日，含首尾。期间遇国庆（10 月 1–7 日，2025 年至 8 日）改为提前 75 天，遇春节（腊月二十二至正月初十，含首尾）改为提前 90 天。按计划窗口估算，周末不顺延。</p>
    <p><b>常规备料 → 采购、PMC</b>　整机评审结束后勾选确认。到期通知 PMC 建单、采购备料。</p>
    <p><b>长周期物料 → 仅采购</b>　另填物料和询问日，单独询问采购周期及是否需要提前备料，不授权下单。</p>
    <p><b>急单 → 采购、PMC</b>　填写指定物料和通知日，研发及对应产品经理均确认后才可提前备料。</p>
    <p>由 Louie 的公司邮箱代发，注明订单负责人。北京时间 09:00 起检查，条件满足后补发，每类一次，出货日起停发。</p>
    <strong>采购、PMC 邮箱待 Louie 配置。当前可保存，暂不发送邮件。</strong>
    </section>
    <div class="mat-grid">
    <form autocomplete="off">
    <h3>新建提醒</h3>
    <label>从我的出货排期导入<select name="source"><option value="">手动填写</option>${projects.map((s,i)=>`<option value="${i}">${esc(s.project.name)} · ${esc(s.ship)}</option>`).join('')}</select></label>
<div class="pair"><label>订单号<input name="order" required></label><label>型号<input name="model" required></label></div>
<div class="pair"><label>数量及单位<input name="qty" placeholder="例如 3000 台" required></label><label>计划出货日<input type="date" min="2025-01-01" max="2040-12-31" name="ship" required></label></div>
<div id="due">填写出货日后自动倒推</div>
<label><input type="checkbox" name="review"> 整机评审已结束，可通知采购和 PMC 建单备料</label>
<details id="long"><summary>长周期物料 · 单独询问采购</summary><p>只确认交期，不通知下单。可在评审前询问。</p><label>物料清单<input name="materials"></label><label>询问日期<input name="ask" type="date"></label></details>
<details id="rush"><summary>急单 · 提前准备指定物料</summary><label>获批物料与数量<input name="early" placeholder="例如 PCBA、电源"></label><label>提前通知日期<input name="earlyDate" type="date"></label><label><input type="checkbox" name="rd"> 研发已同意</label><label><input type="checkbox" name="pm"> 对应产品经理已同意</label></details>
<label><input type="checkbox" name="enabled"> 开启本单自动提醒</label>
    <button class="primary" type="submit">保存提醒</button> <button type="reset">清空 / 新建</button></form>
    <section><h3>我的订单（${rows.length}）</h3>
    ${rows.map((r,i)=>`<article><strong>${esc(r.order)} · ${esc(r.model)}</strong>
     <p>${esc(r.qty)}　出货 ${esc(r.ship)}　${esc(r.label||"")} · 提前 ${r.lead} 天</p>
     ${r.tasks.map(t=>`<p>${esc(t.day)}　${titles[t.kind]}　<b>${esc(t.status)}</b></p>`).join('')}
     <button data-edit="${i}">编辑</button> <button data-remove="${i}">删除</button></article>`).join('')||'<p>暂无订单，可直接填写或导入出货排期。</p>'}
    </section></div>`);
  const f=host.querySelector('.mat-grid form'),el=f.elements;
  let current={};
  const update=()=>{
   const out=f.querySelector('#due');
   if(!el.ship.value){out.textContent='填写出货日后自动倒推';return}
   try{
    const {lead,due,label}=materialDate(el.ship.value);
    out.textContent=label+' · 提前 '+lead+' 天　通知日 '+due;
   }catch(e){out.textContent=e.message}
  };

  el.source.onchange=()=>{
   if(el.source.value==='')return;
   const s=projects[el.source.value];
   el.order.value=s.project.name;el.ship.value=s.ship;update();
  };
  f.oninput=()=>{dirty=true;update()};
  f.onreset=()=>{current={};dirty=false;f.querySelector('h3').textContent='新建提醒';el.source.disabled=false;setTimeout(update)};
  const keys=['order','model','qty','ship','materials','ask','early','earlyDate','rd','pm','review','enabled'];
  host.querySelectorAll('[data-edit]').forEach(btn=>btn.onclick=()=>{
   if(!okLeave())return;
   const r=rows[btn.dataset.edit];f.reset();current={id:r.id,rev:r.rev};
   f.querySelector('h3').textContent='编辑提醒';el.source.disabled=true;
   for(const k of keys)if(el[k].type==='checkbox')el[k].checked=r[k];else el[k].value=r[k];
   f.querySelector('#long').open=!!r.materials;f.querySelector('#rush').open=!!r.early;
   update();f.scrollIntoView();
  });
  host.querySelectorAll('[data-remove]').forEach(btn=>btn.onclick=()=>{
   const r=rows[btn.dataset.remove];
   if(okLeave()&&confirm('删除 '+r.order+' 并取消后续提醒？'))materialView({op:'delete',id:r.id,rev:r.rev});
  });
  f.onsubmit=e=>{
   e.preventDefault();
   const d={...current,op:'save'};
   for(const k of keys)d[k]=el[k].type==='checkbox'?el[k].checked:el[k].value;

   if(d.enabled&&!confirm('开通发信后，满足条件的到期提醒将自动发送，确认开启本单？'))return;
   materialView(d);
  };
  if(body.op!=='list')showToast(body.op==='delete'?'已删除':'提醒已保存');
 }


 materialView();
}
const guest=()=>{host.innerHTML='<p>备料提醒仅对成员开放。<a href="./">返回工作台</a></p>'};
if(!await member.restore(mount,guest))member.login(host,mount,guest);
