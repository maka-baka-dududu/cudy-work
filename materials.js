import {tokens,fill} from './material-text.js?v=1';
import {recipients} from './material-mail.js?v=1';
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
 const icon=path=>`<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
 const calendar=icon('M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3ZM7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4');
 function shell(title,content){
  dirty=false;
  host.innerHTML=`<div class="mb-wrap"><header class="mb-head">
    <div class="brand">${calendar}</div><div><h2>${title}</h2><small>${esc(startUser.user)} · 个人订单 · 管理员可见提醒摘要</small></div>
    <a href="./">${icon('M15 6l-6 6 6 6')}工作台</a>
   </header><p class="mb-msg" role="status"></p>${content}</div>`;
 }
 shell('我的备料提醒','正在读取订单…');
 async function materialView(body={op:'list'}){
  if(pending||getActive()!==startUser)return;

  pending=true;
  let result;
  const controls=host.querySelectorAll('input:enabled,button:enabled,select:enabled,textarea:enabled');
  controls.forEach(c=>c.disabled=true);
  try{result=await api.materials(body)}
  catch(e){setErr(e.message);return}
  finally{pending=false;controls.forEach(c=>c.disabled=false)}
  if(getActive()!==startUser)return;
  const projects=getSummaries(),rows=result.rows.sort((a,b)=>a.due.localeCompare(b.due));
  const title=r=>[r.order,r.model].filter(Boolean).join(' · ')||'备料提醒 '+r.due+' '+(r.time||'09:00');
  const titles={normal:'备料',early:'原有跟进',ask:'原有询期'};
  shell('我的备料提醒',`
    <div class="guide">${icon('M12 8v4l3 2M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0')}<span>提前 3 天预告，到期当天再提醒一次</span>
     <button type="button" aria-controls="rules" aria-expanded="false">提醒规则 ${icon('M6 9l6 6 6-6')}</button></div>
    <section class="rules" id="rules" hidden>
    <p><b>默认提醒</b>　出货前 60 天提醒，若这段时间遇国庆则提前 75 天，遇春节（腊月二十二至正月初十）则提前 90 天。北京时间 09:00 发送。</p>
    <p><b>自定义提醒</b>　只需选择提醒日期和北京时间。未填出货日时，离线提醒最多补发至到期后第 3 天。两种方式都在提醒日前 3 个自然日同一时间预告一次，提醒日再发一次。</p>
    <p>由 Louie 代发，默认发给填写人，管理员同步收到站内提醒。可指定其他收件人和抄送人，预告和到期邮件使用同一份名单。</p>
    </section>
    <div class="mat-grid">
    <form autocomplete="off">
    <h3>新建提醒</h3>
    <div class="pair"><label>订单来源 · 可导入出货排期<select name="source"><option value="">手动填写</option>${projects.map((s,i)=>`<option value="${i}">${esc(s.project.name)} · ${esc(s.ship)}</option>`).join('')}</select></label>
    <label>提醒方式<select name="mode"><option value="default">按出货日倒推</option><option value="custom">自定义日期和时间</option></select></label></div>
    <label>计划出货日<span id="shipHint"></span><input type="date" min="2025-01-01" max="2040-12-31" name="ship" required></label>
    <div class="pair" id="customFields" hidden><label>提醒日<span class="required">（必填）</span><input name="due" type="date"></label><label>北京时间<span class="required">（必填）</span><input name="time" type="time" value="09:00"></label></div>
    <div class="estimate">${calendar}<div id="due" role="status">填写出货日后自动倒推</div></div>
    <div class="trio"><label>订单号<input name="order" placeholder="选填"></label><label>型号<input name="model" placeholder="选填"></label><label>数量及单位<input name="qty" placeholder="如 3000 台"></label></div>
    <h4>${icon('M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 7l9 6 9-6')}邮件通知</h4>
    <div class="tpl-row"><select aria-label="我的模板" name="myTemplate"><option value="">选择个人模板</option></select><button type="button" data-drop hidden>删除模板</button></div>
    <div role="status" class="tpl-msg"></div>
    <div class="mail-group" data-addresses="to">
     <div class="mail-head">收件人<button type="button" data-add>＋ 添加收件人</button></div>
     <div class="mail-list"></div>
    </div>
    <div class="mail-group" data-addresses="cc">
     <div class="mail-head">抄送 CC（选填）<button type="button" data-add>＋ 添加抄送人</button></div>
     <div class="mail-list"></div>
    </div>
    <small>每格填写一个邮箱。只发给他人时，请移除本人邮箱。收件人全部留空时默认发给本人。支持外部邮箱，收件人和抄送人互相可见。</small>
    <p id="routing" role="status"></p>
    <details id="mailEditor">
     <summary>编辑与预览邮件</summary>
     <div class="compose-bar">
     <select aria-label="编辑哪封邮件" name="sample"><option value="due">到期提醒</option><option value="pre">提前 3 天预告</option></select><button type="button" data-preview>预览</button></div>
     <div role="status" id="lockHint"></div>
     <div id="compose"><label>主题<input name="mailTitle" maxlength="240"></label>
     <label>正文<textarea name="mailBody" rows="7" maxlength="4000"></textarea></label>
     <details><summary>插入订单信息</summary><div class="tpl-vars"></div></details>
     <button type="button" data-restore>恢复默认内容</button></div>
     <pre id="mailPreview" hidden></pre>
    </details>
    <button type="button" data-store>存为个人模板</button>
    <small>保存收件人、抄送和两封邮件的内容，不会发信。</small>
    <div class="save-line"></div>
    <button class="primary" type="submit">保存提醒</button> <button type="reset">清空</button></form>
    <section class="orders"><h3>我的订单 <span>${rows.length}</span><small>北京时间</small></h3>
    ${rows.map((r,i)=>`<article>
     <div class="order-head"><div class="date-tile"><small>${esc(r.due.slice(5,7))} 月</small>${esc(r.due.slice(8))}</div>
     <div><strong>${esc([r.order,r.model].filter(Boolean).join(' · ')||'备料提醒')}</strong>
     <div>${esc(r.due)} ${esc(r.time||'09:00')} 提醒${r.enabled?'':' · 已暂停'}</div></div></div>
     <p>${esc([r.qty,r.ship&&'出货 '+r.ship,r.label,r.lead&&'提前 '+r.lead+' 天'].filter(Boolean).join(' · '))}</p>
     <div class="steps">${r.tasks.map(t=>{
      const state=t.status||'';
      const tone=state.startsWith('已交给邮件')?'ok':/失败|核查|异常/.test(state)?'warn':/^(待发|发送中|未到期)$/.test(state)?'active':'';
      return `<div class="step ${tone}"><span>${t.kind==='normal'?'':esc(titles[t.kind])+' '}${t.pre?'预告':'到期'}</span><time>${esc(t.day)} ${esc(t.time||'09:00')}</time><b>${esc(state)}</b></div>`
     }).join('')}</div>
     <footer><button data-edit="${i}">编辑</button><button data-toggle="${i}">${r.enabled?'暂停提醒':'恢复提醒'}</button><button data-remove="${i}">删除</button></footer></article>`).join('')||`<article class="empty">${calendar}<strong>暂无订单</strong>手动填写或导入出货排期，保存后即可查看提醒进度。</article>`}
    </section></div>`);
  const guide=host.querySelector('.guide button'),rules=host.querySelector('#rules');
  guide.onclick=()=>{rules.hidden=!rules.hidden;guide.setAttribute('aria-expanded',String(!rules.hidden))};
  const f=host.querySelector('.mat-grid form'),el=f.elements;
  let current={};
  function addressFields(key,label){
   const group=f.querySelector('[data-addresses="'+key+'"]');
   const list=group.querySelector('.mail-list');
   const inputs=()=>Array.from(list.querySelectorAll('input'));
   function refresh(){
    inputs().forEach((input,i)=>{
     input.setAttribute('aria-label',label+' '+(i+1));
     input.placeholder=!i&&key==='to'&&!result.mailbox?'本人邮箱待绑定，可手填邮箱':'填写一个邮箱';
     const remove=input.nextElementSibling;
     remove.hidden=list.childElementCount===1;
     remove.setAttribute('aria-label','移除'+label+' '+(i+1));
    });
   }
   function add(value=''){
    const row=document.createElement('div');
    row.className='mail-row';
    row.innerHTML='<input type="email" autocomplete="off" name="'+key+'"><button type="button">移除</button>';
    const input=row.firstChild;
    input.defaultValue=value;
    row.lastChild.onclick=()=>{
     const next=row.nextElementSibling||row.previousElementSibling;
     row.remove();refresh();dirty=true;preview();next?.firstChild.focus();
    };
    list.append(row);
    return input;
   }
   group.querySelector('[data-add]').onclick=()=>{
    const input=add();refresh();input.focus();
   };
   return {
    set(raw=''){
     list.replaceChildren();
     const values=raw.split(/[,，;；\s]+/).filter(Boolean);
     if(key==='to'&&!values.length&&result.mailbox)values.push(result.mailbox);
     while(values.length<(key==='to'?2:1))values.push('');
     values.forEach(value=>add(value));
     refresh();
    },
    get(){
     const values=inputs().map(input=>input.value.trim()).filter(Boolean);
     if(values.some(v=>/[,，;；\s]/.test(v)))throw Error('每格只填一个邮箱，请点击「＋ 添加'+label+'」');
     return values.join(', ');
    }
   };
  }
  const to=addressFields('to','收件人'),cc=addressFields('cc','抄送人');
  function resetAddresses(r={}){
   to.set(r.to);cc.set(r.cc);
  }
  const addresses=()=>({to:to.get(),cc:cc.get()});
  resetAddresses();
  let edits={},logs={},items=[],focused=el.mailBody;
  const editor=f.querySelector('#mailEditor'),note=f.querySelector('.tpl-msg');
  const switchView=editor.querySelector('[data-preview]');
  function viewPreview(show){
   editor.querySelector('#compose').hidden=show;
   editor.querySelector('#mailPreview').hidden=!show;
   switchView.textContent=show?'返回编辑':'预览';
  }
  switchView.onclick=()=>viewPreview(editor.querySelector('#mailPreview').hidden);
  const fields={subject:el.mailTitle,body:el.mailBody};
  const phase=()=>el.sample.value;
  const locked=()=>Boolean(logs[phase()==='pre'?'normal-pre':'normal']);
  const selected=()=>items.find(x=>x.id===el.myTemplate.value);
  function ready(){
   const busy=editor.hasAttribute('aria-busy');
   editor.querySelectorAll('#compose button').forEach(b=>b.disabled=busy||locked());
   f.querySelector('[data-drop]').hidden=!selected();
   f.querySelector('[data-drop]').disabled=busy;
   f.querySelector('[data-store]').disabled=busy;
   el.myTemplate.disabled=busy;
   editor.querySelector('#lockHint').textContent=locked()?'此邮件已进入发送流程，只能查看。':'';
   for(const control of Object.values(fields))control.readOnly=locked();
  }
  async function templateCall(payload){
   if(pending||getActive()!==startUser||editor.hasAttribute('aria-busy'))return;
   editor.setAttribute('aria-busy','true');ready();
   note.textContent=payload.op==='template-list'?'':'正在保存…';
   try{
    const res=await api.materials(payload);
    if(!editor.isConnected||getActive()!==startUser)return;
    if(!Array.isArray(res.items))throw Error('模板读取失败，请刷新后再试');
    items=res.items;
    el.myTemplate.replaceChildren(new Option(items.length?'选择个人模板':'暂无个人模板',''),...items.map(x=>new Option(x.name,x.id)));
    if(payload.name)el.myTemplate.value=items.find(x=>x.name===payload.name)?.id||'';
    note.textContent=payload.op==='template-list'?'':payload.op==='template-delete'?'模板已删除，已保存的提醒不受影响。':'个人模板已保存。';
    if(payload.op!=='template-list')note.scrollIntoView({block:'center'});
   }catch(e){note.textContent=e.message;note.scrollIntoView({block:'center'})}
   finally{editor.removeAttribute('aria-busy');ready()}
  }
  el.mailTitle.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();el.mailBody.focus()}};
  templateCall({op:'template-list'});
  f.querySelector('[data-store]').onclick=()=>{
   const content={subject:el.mailTitle.value,body:el.mailBody.value};
   if(!content.subject.trim()||!content.body.trim()){note.textContent='请先填写主题和正文';return}
   let bundle;
   try{
    const route=recipients(addresses(),result.mailbox);
    bundle={to:route.to.join(', '),cc:route.cc.join(', '),mailEdits:{...edits,[phase()]:content}};
   }catch(e){note.textContent=e.message;note.scrollIntoView({block:'center'});return}
   const name=prompt('个人模板名称（同名可更新）',selected()?.name||'')?.trim();
   if(!name)return;
   const old=items.find(x=>x.name===name);
   if(old&&!confirm('覆盖个人模板「'+name+'」？已保存的提醒不会改变。'))return;
   templateCall({op:'template-save',name,content,bundle,id:old?.id,rev:old?.rev});
  };
  f.querySelector('[data-drop]').onclick=()=>{
   const x=selected();
   if(x&&confirm('删除个人模板「'+x.name+'」？'))templateCall({op:'template-delete',id:x.id,rev:x.rev});
  };
  el.myTemplate.onchange=()=>{
   const x=selected();
   ready();
   if(!x)return;
   const cancel=()=>{el.myTemplate.value='';ready()};
   if(x.bundle){
    const b=x.bundle;
    if(logs.normal&&logs['normal-pre']){note.textContent='两封邮件都已进入发送流程。';cancel();return}
    if(!confirm('套用「'+x.name+'」将替换收件名单和未发送的邮件内容。\n收件人　'+(b.to||result.mailbox||'本人邮箱待绑定')+'\n抄送　'+(b.cc||'无'))){cancel();return}
    resetAddresses(b);
    for(const k of ['due','pre']){
     if(logs[k==='pre'?'normal-pre':'normal'])continue;
     if(b.mailEdits[k])edits[k]={...b.mailEdits[k]};
     else delete edits[k];
    }
    if(locked())el.sample.value=phase()==='pre'?'due':'pre';
   }else{
    if(locked()||!confirm('旧模板只替换当前邮件内容，保留收件人和抄送。是否继续？')){cancel();return}
    edits[phase()]={...x.content};
   }
   dirty=true;editor.open=true;viewPreview(false);preview();
   note.textContent='已套用，请核对后保存提醒。';
  };
  editor.querySelector('[data-restore]').onclick=()=>{
   if(locked())return;
   delete edits[phase()];dirty=true;preview();note.textContent='当前邮件已恢复默认。';
  };
  for(const [key,control] of Object.entries(fields)){
   control.onfocus=()=>{focused=control};
   control.oninput=()=>{(edits[phase()]??={})[key]=control.value};
  }
  for(const tag of tokens){
   const button=document.createElement('button');
   button.type='button';button.textContent=tag;
   button.onclick=()=>{
    if(locked())return;
    focused.focus();
    focused.setRangeText('{'+tag+'}',focused.selectionStart,focused.selectionEnd,'end');
    focused.dispatchEvent(new Event('input',{bubbles:true}));
   };
   editor.querySelector('.tpl-vars').append(button);
  }
  function mailText(due,time){
   const val=k=>el[k].value.trim();
   const row={order:val('order'),model:val('model'),qty:val('qty'),ship:val('ship'),due,time};
   const pre=phase()==='pre';
   const action=pre?'（预告）　请提前确认整机评审进度和物料交期。':'（今日提醒）　请确认整机评审已结束，再联系采购和 PMC 安排备料。';
   const lines=[['订单号','order'],['型号','model'],['数量','qty'],['计划出货','ship']].filter(([,k])=>val(k)).map(([label,k])=>label+'　{'+(k==='ship'?'出货日':label)+'}');
   const fallback={
    subject:'【'+(pre?'备料预告':'备料提醒')+'】'+([row.order&&'{订单号}',row.model&&'{型号}'].filter(Boolean).join(' · ')||'{提醒日} {提醒时间}'),
    body:'您好！\n\n负责人　{负责人}\n'+(lines.length?lines.join('\n')+'\n\n':'')+'{提醒日}'+action
   };
   const text={...fallback,...edits[phase()]};
   for(const [key,control] of Object.entries(fields))if(control.value!==text[key])control.value=text[key];
   ready();
   const heading=(pre?'提前 3 天预告':'到期提醒')+' · '+(locked()?'本次提醒已进入发送流程，无法修改。':!due||!time?'请设置提醒日期和时间。':'邮件预览');
   f.querySelector('#mailPreview').textContent=heading+'\n'+f.querySelector('#routing').textContent+'\n发件人　louie.lv@cudy.com\n主题　'+fill(text.subject,row,startUser.user)+'\n\n'+fill(text.body,row,startUser.user)+'\n\n本邮件为自动提醒，不代表已批准备料。\n\nODM 备料提醒（负责人 '+startUser.user+'，Louie 代发）';
  }
  function preview(){
   const info=f.querySelector('#routing');
   try{const route=recipients(addresses(),result.mailbox);
   const {to,cc,external}=route;
   info.textContent=['收件人　'+(to.join('、')||'本人邮箱待绑定，暂不发信'),cc.length?'抄送　'+cc.join('、'):'',external.length?'外部邮箱　'+external.join('、'):''].filter(Boolean).join('\n');
   info.classList.toggle('external',!!external.length);
   }catch(e){info.textContent=e.message}
   let due=el.due.value,time=el.time.value;
   if(el.mode.value==='default'){
    try{due=materialDate(el.ship.value).due;time='09:00'}catch{due=''}
   }
   mailText(due,time);
  }
  const update=()=>{
   preview();
   const out=f.querySelector('#due');
   const custom=el.mode.value==='custom';
   el.ship.required=!custom;
   f.querySelector('#shipHint').classList.toggle('required',!custom);
   f.querySelector('#shipHint').textContent=custom?'（选填）':'（必填）';
   f.querySelector('#customFields').hidden=!custom;
   for(const input of [el.due,el.time]){input.disabled=!custom;input.required=custom}
   el.due.min=today();
   el.due.max=el.ship.value?new Date(Date.parse(el.ship.value)-86400000).toISOString().slice(0,10):'';
   if(custom){
    const d=el.due.value,t=el.time.value;
    out.textContent=!d||!t?'请选择提醒日和时间':d<today()?'提醒日不能早于今天':el.ship.value&&d>=el.ship.value?'提醒日须早于出货日':'预告 '+previewDate(d)+' '+t+'\n提醒 '+d+' '+t;
    return;
   }
   if(!el.ship.value){out.textContent='填写出货日后自动倒推';return}
   try{
    const {lead,due,label}=materialDate(el.ship.value);
    out.textContent=label+' · 提前 '+lead+' 天\n预告 '+previewDate(due)+' 09:00\n提醒 '+due+' 09:00';
   }catch(e){out.textContent=e.message}
  };

  update();
  el.source.onchange=()=>{
   if(el.source.value==='')return;
   const s=projects[el.source.value];
   el.order.value=s.project.name;el.ship.value=s.ship;update();
  };
  f.oninput=e=>{if(e.target!==el.sample&&e.target!==el.myTemplate)dirty=true;update()};
  f.onreset=()=>{viewPreview(false);edits={};logs={};note.textContent='';resetAddresses();current={};dirty=false;f.querySelector('h3').textContent='新建提醒';el.source.disabled=false;setTimeout(update)};
  const keys=['order','model','qty','ship','mode','due','time'];
  host.querySelectorAll('[data-edit]').forEach(btn=>btn.onclick=()=>{
   if(!okLeave())return;
   const r=rows[btn.dataset.edit];f.reset();edits=structuredClone(r.mailEdits||{});logs=r.log||{};resetAddresses(r);current={id:r.id,rev:r.rev,enabled:r.enabled};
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
   for(const k of [...keys,'to','cc'])d[k]=r[k];
   materialView(d);
  });
  host.querySelectorAll('[data-remove]').forEach(btn=>btn.onclick=()=>{
   const r=rows[btn.dataset.remove];
   if(okLeave()&&confirm('删除 '+title(r)+' 并取消后续提醒？'))materialView({op:'delete',id:r.id,rev:r.rev});
  });
  f.onsubmit=e=>{
   e.preventDefault();
   for(const [kind,content] of Object.entries(edits)){
    if(Object.values(content).some(v=>!v.trim())){
     editor.open=true;viewPreview(false);el.sample.value=kind;preview();note.textContent='主题和正文不能为空';return;
    }
   }
   const d={enabled:true,...current,op:'save',mailEdits:edits};
   for(const k of keys)d[k]=el[k].value;
   try{
    Object.assign(d,addresses());
    const route=recipients(d,result.mailbox);
    if(route.external.length&&!confirm('以下外部邮箱会收到提醒及已填写的订单信息，请核对后保存。\n'+route.external.join('、')))return;
   }catch(err){setErr(err.message);return}

   materialView(d);
  };
  if(body.op!=='list')showToast(body.op==='delete'?'已删除':'提醒已保存');
 }


 materialView();
}
const guest=()=>{host.innerHTML='<p>备料提醒仅对成员开放。<a href="./">返回工作台</a></p>'};
if(!await member.restore(mount,guest))member.login(host,mount,guest);
