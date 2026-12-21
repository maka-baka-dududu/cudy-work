import {materialDate,previewDate} from './material-date.js?v=3-065bb9d9';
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
  host.innerHTML=`<div class="mb-wrap"><header class="mb-head"><div><h2>${title}</h2><small>${esc(startUser.user)} · 个人订单 · 管理员可见提醒摘要</small></div><a href="./">← 返回工作台</a></header><p class="mb-msg" role="status"></p>${content}</div>`;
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
  const title=r=>[r.order,r.model].filter(Boolean).join(' · ')||'备料提醒 '+r.due+' '+(r.time||'09:00');
  const titles={normal:'备料',early:'原有跟进',ask:'原有询期'};
  shell('我的备料提醒',`
    <section class="rules">
    <h3>提醒规则</h3>
    <p><b>默认提醒</b>　出货前 60 天提醒，若这段时间遇国庆则提前 75 天，遇春节（腊月二十二至正月初十）则提前 90 天。北京时间 09:00 发送。</p>
    <p><b>自定义提醒</b>　只需选择提醒日期和北京时间。未填出货日时，离线提醒最多补发至到期后第 3 天。两种方式都在提醒日前 3 个自然日同一时间预告一次，提醒日再发一次。</p>
    <p>保存即生效。Louie 代发到 ${esc(startUser.user)} 本人绑定的公司邮箱，管理员同步收到站内提醒。请自行跟进评审与备料，系统不直接通知采购或 PMC。</p>
    <strong>${result.mailbox?'收件邮箱　'+esc(result.mailbox):'本人公司邮箱待绑定，当前可保存，暂不发信。'}</strong>
    </section>
    <div class="mat-grid">
    <form autocomplete="off">
    <h3>新建提醒</h3>
    <label>从我的出货排期导入<select name="source"><option value="">手动填写</option>${projects.map((s,i)=>`<option value="${i}">${esc(s.project.name)} · ${esc(s.ship)}</option>`).join('')}</select></label>
<label>提醒方式<select name="mode"><option value="default">默认提醒 · 按出货日倒推</option><option value="custom">自定义提醒 · 指定日期和时间</option></select></label>
<div class="pair"><label>订单号（选填）<input name="order"></label><label>型号（选填）<input name="model"></label></div>
<div class="pair"><label>数量及单位（选填）<input name="qty" placeholder="例如 3000 台"></label><label>计划出货日<span id="shipHint"></span><input type="date" min="2025-01-01" max="2040-12-31" name="ship" required></label></div>
<div class="pair" id="customFields" hidden><label>提醒日<input name="due" type="date"></label><label>北京时间<input name="time" type="time" value="09:00"></label></div>
<div id="due" role="status">填写出货日后自动倒推</div>
    <button class="primary" type="submit">保存提醒</button> <button type="reset">清空</button></form>
    <section><h3>我的订单（${rows.length}）</h3>
    ${rows.map((r,i)=>`<article><strong>${esc(title(r))}</strong>
     <p>${esc([r.qty,r.ship&&'出货 '+r.ship,r.label,r.lead&&'提前 '+r.lead+' 天'].filter(Boolean).join(' · '))}</p>
     ${r.tasks.map(t=>`<p>${esc(t.day)} ${esc(t.time||'09:00')}　${titles[t.kind]} · ${t.pre?"预告":"到期"}　<b>${esc(t.status)}</b></p>`).join('')}
     <button data-edit="${i}">编辑</button> <button data-toggle="${i}">${r.enabled?'暂停提醒':'恢复提醒'}</button> <button data-remove="${i}">删除</button></article>`).join('')||'<p>暂无订单，可直接填写或导入出货排期。</p>'}
    </section></div>`);
  const f=host.querySelector('.mat-grid form'),el=f.elements;
  let current={};
  const update=()=>{
   const out=f.querySelector('#due');
   const custom=el.mode.value==='custom';
   el.ship.required=!custom;
   f.querySelector('#shipHint').textContent=custom?'（选填）':'（必填）';
   f.querySelector('#customFields').hidden=!custom;
   for(const input of [el.due,el.time]){input.disabled=!custom;input.required=custom}
   el.due.min=today();
   el.due.max=el.ship.value?new Date(Date.parse(el.ship.value)-86400000).toISOString().slice(0,10):'';
   if(custom){
    const d=el.due.value,t=el.time.value;
    out.textContent=!d||!t?'请选择提醒日和时间':d<today()?'提醒日不能早于今天':el.ship.value&&d>=el.ship.value?'提醒日须早于出货日':'预告 '+previewDate(d)+' '+t+'　提醒 '+d+' '+t;
    return;
   }
   if(!el.ship.value){out.textContent='填写出货日后自动倒推';return}
   try{
    const {lead,due,label}=materialDate(el.ship.value);
    out.textContent=label+' · 提前 '+lead+' 天　预告 '+previewDate(due)+' 09:00　提醒 '+due+' 09:00';
   }catch(e){out.textContent=e.message}
  };

  update();
  el.source.onchange=()=>{
   if(el.source.value==='')return;
   const s=projects[el.source.value];
   el.order.value=s.project.name;el.ship.value=s.ship;update();
  };
  f.oninput=()=>{dirty=true;update()};
  f.onreset=()=>{current={};dirty=false;f.querySelector('h3').textContent='新建提醒';el.source.disabled=false;setTimeout(update)};
  const keys=['order','model','qty','ship','mode','due','time'];
  host.querySelectorAll('[data-edit]').forEach(btn=>btn.onclick=()=>{
   if(!okLeave())return;
   const r=rows[btn.dataset.edit];f.reset();current={id:r.id,rev:r.rev,enabled:r.enabled};
   f.querySelector('h3').textContent=r.enabled?'编辑提醒':'编辑提醒（保存后仍暂停）';el.source.disabled=true;
   for(const k of keys)el[k].value=r[k]||'';
   el.mode.value=r.mode||'default';
   el.time.value=r.time||'09:00';
   if(r.mode!=='custom')el.due.value='';

   update();f.scrollIntoView();
  });
  host.querySelectorAll('[data-toggle]').forEach(btn=>btn.onclick=()=>{
   if(!okLeave())return;
   const r=rows[btn.dataset.toggle];
   const d={op:'save',id:r.id,rev:r.rev,enabled:!r.enabled};
   for(const k of keys)d[k]=r[k];
   materialView(d);
  });
  host.querySelectorAll('[data-remove]').forEach(btn=>btn.onclick=()=>{
   const r=rows[btn.dataset.remove];
   if(okLeave()&&confirm('删除 '+title(r)+' 并取消后续提醒？'))materialView({op:'delete',id:r.id,rev:r.rev});
  });
  f.onsubmit=e=>{
   e.preventDefault();
   const d={enabled:true,...current,op:'save'};
   for(const k of keys)d[k]=el[k].value;

   materialView(d);
  };
  if(body.op!=='list')showToast(body.op==='delete'?'已删除':'提醒已保存');
 }


 materialView();
}
const guest=()=>{host.innerHTML='<p>备料提醒仅对成员开放。<a href="./">返回工作台</a></p>'};
if(!await member.restore(mount,guest))member.login(host,mount,guest);
