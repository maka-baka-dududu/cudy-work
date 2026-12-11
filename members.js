(()=>{
'use strict';
const endpoint='https://cudy-odm-members.louie-zhuo-lv.workers.dev';
const encode=new TextEncoder(),cache='odm.member.v1';
const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a))), un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let active,doc={projects:[],note:''},revision=0;
async function call(user,action,body={},sid=''){
 const r=await fetch(endpoint+'/'+encodeURIComponent(user)+'/'+action,{method:'POST',headers:{'Content-Type':'application/json',...(sid?{Authorization:'Bearer '+sid}:{})},cache:'no-store',body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const result=await r.json();
 if(!r.ok){if(r.status===401&&sid&&active?.sid===sid){forget();location.reload()}throw Error(result.error||'服务暂不可用')}
 return result;
}
function forget(){active=null;doc={projects:[],note:''};try{sessionStorage.removeItem(cache)}catch{}}
async function derive(user,pass){
 const key=await crypto.subtle.importKey('raw',encode.encode(pass),'PBKDF2',false,['deriveBits']);
 const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encode.encode('Cudy-ODM-v1/'+user.toLowerCase()),iterations:600000},key,512));
 return {proof:[...bits.slice(0,32)].map(x=>x.toString(16).padStart(2,'0')).join(''),secret:b64(bits.slice(32))};
}
async function seal(secret,token,box){
 const key=await crypto.subtle.importKey('raw',un64(secret),'AES-GCM',false,['encrypt','decrypt']);
 if(box){
  const bytes=un64(box);
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12)));
 }
 const iv=crypto.getRandomValues(new Uint8Array(12));
 return b64([...iv,...new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encode.encode(token)))]);
}
async function start(session,enter){
 const {user,sid,secret}=session;
 const result=await call(user,'read',{},sid);
 const token=await seal(secret,null,result.box);
 active=session;doc=result.data;revision=result.revision;
 try{sessionStorage.setItem(cache,JSON.stringify(session))}catch{}
 enter(result.user,token);
}
async function restore(enter){
 let session;try{session=JSON.parse(sessionStorage.getItem(cache))}catch{}
 if(!session?.sid)return false;
 try{await start(session,enter);return true}catch{forget();return false}
}
function login(host,unlock,enter,guest,mode='normal',name=''){
 const first=mode==='first',reset=mode==='reset';
 host.innerHTML=`<main class="login-shell"><form id="loginForm" class="login-card">
 <span class="login-badge">Cudy · ODM</span><h1>${reset?'重置成员密码':first?'设置个人密码':'团队业务工作台'}</h1>
 <p>${reset?'仅限管理员。重置后旧密码和所有会话失效，个人项目保留。':first?'首次登录或重置后，请验证原团队口令并设置个人密码。':'使用英文名登录。姓名留空可访客访问公开产品和工具。'}</p>
 <label>英文名<input name="name" autocomplete="username" maxlength="30" value="${esc(name)}" placeholder="例如 Louie" ${mode==='normal'?'':'required'}></label>
 <label>${reset?'管理员密码':first?'初始密码或临时密码':'个人密码'}<input name="password" type="password" autocomplete="${reset?'off':'current-password'}" maxlength="160" ${mode==='normal'?'':'required'}></label>
 ${first?'<label>原团队口令<input type="password" name="team" required autocomplete="off"></label><label>新密码 · 至少 10 位<input type="password" autocomplete="new-password" name="next" required minlength="10" maxlength="160"></label><label>确认新密码<input type="password" name="repeat" required autocomplete="new-password" maxlength="160"></label>':''}
 <div class="login-err" role="status"></div>
 <button class="primary" type="submit">${reset?'生成临时密码':first?'确认改密并登录':'进入工作台'}</button>
 <div class="mb-links">${mode==='normal'?'<button type="button" data-mode="first">首次登录 / 重置后</button><button type="button" data-guest>访客</button><button type="button" data-mode="reset">管理员重置</button>':'<button type="button" data-mode="normal">← 返回登录</button>'}</div></form></main>`;
 const f=host.querySelector('form'),msg=f.querySelector('[role=status]');
 const change=m=>login(host,unlock,enter,guest,m,f.elements.namedItem('name').value.trim());
 f.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>change(b.dataset.mode));
 if(f.querySelector('[data-guest]'))f.querySelector('[data-guest]').onclick=guest;
 f.onsubmit=async e=>{
  e.preventDefault();
  const d=Object.fromEntries(new FormData(f)),user=d.name.trim();
  if(!user&&mode==='normal')return guest();
  if(!/^[a-zA-Z]{1,30}$/.test(user)||!d.password){msg.textContent='请填写英文名和密码';return}

  const btn=f.querySelector('[type=submit]');if(btn.disabled)return;
  f.querySelectorAll('button').forEach(b=>b.disabled=true);
  msg.textContent='正在验证…';
  try{
   if(reset){
    if(!confirm('确认重置 '+user+' 的密码并退出其所有登录设备？')){msg.textContent='';return}
    const {temp}=await call(user,'reset',{admin:d.password});
    f.querySelector('[name=password]').value='';
    msg.textContent='请私下转交 '+user+'，24 小时内仅可使用一次。临时密码为 '+temp;btn.hidden=true;f.querySelector('[name=name]').readOnly=true;return;
   }
   if(first&&(d.next!==d.repeat||d.next.trim().length<10||[d.team.trim(),d.password].includes(d.next)))throw Error('请确认新密码一致、至少 10 位，且与团队口令和临时密码不同');
   const {proof,secret}=await derive(user,first?d.next:d.password);
   const body={proof};
   if(first){
    body.initial=d.password;
    body.team=await unlock(d.team.trim());
    body.box=await seal(secret,body.team);
   }
   const result=await call(user,first?'activate':'login',body);
   if(result.first){change('first');host.querySelector('[name=password]').value=d.password;return}
   if(first)msg.textContent='已改密，正在登录。如连接中断，请使用新密码登录。';
   await start({user:result.user,sid:result.sid,secret},enter);
  }catch(error){msg.textContent=error.name==='TypeError'||error.name==='TimeoutError'?'账号服务连接失败，请重试。':error.message}
  finally{f.querySelectorAll('button').forEach(b=>b.disabled=false)}
 };
}
async function logout(){const prev=active;forget();if(prev)await call(prev.user,'logout',{},prev.sid).catch(()=>{})}
async function save(next){
 if(!active){doc=next;return}
 const prev=active;
 const res=await call(active.user,'save',{data:next,revision},active.sid);
 if(prev!==active)throw Error('账号已切换');
 revision=res.revision;doc=next;
}

const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'});
const today=()=>clock.format(new Date());
function shift(day,offset,week=false){
 const d=new Date(day+'T00:00:00Z');
 if(!Number.isInteger(offset)||Math.abs(offset)>3650||!Number.isFinite(+d))throw Error('请检查日期及天数');
 if(!week)d.setUTCDate(d.getUTCDate()+offset);
 else for(let n=Math.abs(offset);n;){d.setUTCDate(d.getUTCDate()+Math.sign(offset));if(d.getUTCDay()%6)n--}
 return d.toISOString().slice(0,10);
}
const defaults=()=>[['订单与定金确认',45,45],['物料齐套',35,30],['固件、包装与 ECN 确认',28,25],['量产',24,10],['订舱',14,10],['验货',7,5],['尾款确认',5,3],['报关资料与截单',4,2],['装柜 / 提货',2,1],['出货',0,0],['提单与单据跟进',-1,-5]].map(([name,from,to])=>({id:crypto.randomUUID(),name,from,to,notice:2,owner:'',done:false}));
function schedule(p,date=today()){
 const ship=p.auto?shift(p.start,p.lead,p.week):p.ship;
 return p.steps.map((s,i)=>{
   if(s.from<s.to||s.notice<0)throw Error('「'+s.name+'」开始提前天数应不小于截止提前天数');
   const start=shift(ship,-s.from,p.week),end=shift(ship,-s.to,p.week),alert=shift(start,-s.notice,p.week);
   const status=s.done?'完成':date>end?'逾期':date===end?'今天截止':date>=start?'进行中':date>=alert?'即将开始':'待开始';
   return {...s,i,start,end,alert,status,urgent:!s.done&&date>=alert};
 }).sort((a,b)=>a.start.localeCompare(b.start)||a.i-b.i);
}
const tasks=()=>doc.projects.flatMap(p=>schedule(p).filter(x=>x.urgent).map(x=>({...x,project:p}))).sort((a,b)=>a.end.localeCompare(b.end));
function refresh(){
 const box=document.querySelector('[data-my-alerts]');if(!box||!active)return;
 const todo=tasks(),n=todo.filter(x=>x.status==='逾期').length;
 box.textContent=todo.length?`${todo.length} 个提醒 · ${n} 个逾期`:'我的项目';
 box.classList.toggle('mb-urgent',!!todo.length);
}
function download(p){
 const day=x=>x.replaceAll('-',''),clean=x=>String(x).replace(/[\\;,]/g,'\\$&').replace(/[\n\r]+/g,'\\n');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Cudy//ODM//CN','CALSCALE:GREGORIAN'];
 for(const s of schedule(p).filter(t=>!t.done)){
  lines.push('BEGIN:VEVENT','UID:'+p.id+'-'+s.id+'@odm.cudy','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','SUMMARY:'+clean(p.name+' · '+s.name),'DTSTART;VALUE=DATE:'+day(s.start),'DTEND;VALUE=DATE:'+day(shift(s.end,1)),'DESCRIPTION:'+clean('负责人 '+s.owner+' · 截止 '+s.end),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+clean(s.name),'TRIGGER;VALUE=DATE-TIME:'+day(s.alert)+'T010000Z','END:VALARM','END:VEVENT');
 }
 lines.push('END:VCALENDAR');
 const url=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download=p.name+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function open(m,guest=false){
 if(m.open||(!active&&!guest)||(guest&&active))return;
 const startUser=active;
 let dirty=false,pending=false;
 const ok=()=>!pending&&(!dirty||confirm('还有修改未保存，确认放弃吗？'));
 const title=guest?'出货倒排试算':'我的项目';
 const shell=(label,body)=>{
  dirty=false;
  m.innerHTML=`<div class="mb-wrap"><div class="mb-head"><h2>${label}</h2><button data-close>关闭</button></div><p class="mb-sub">${guest?'访客试算仅在本次窗口保留，关闭后清空。':esc(active.user)+' · 仅自己可见 · 上海时间'}</p>${body}<p role="status" class="mb-msg"></p></div>`;
  m.querySelector('[data-close]').onclick=()=>{if(ok())m.close()};
  m.scrollTop=0;
 };
 m.oncancel=e=>{if(!ok())e.preventDefault()};
 m.addEventListener('close',()=>{m.oncancel=null;if(guest)doc={projects:[],note:''};m.querySelector('.mb-wrap')?.remove()},{once:true});
 const err=x=>{const msg=m.querySelector('.mb-msg');if(msg){msg.textContent=x;msg.scrollIntoView?.({block:'nearest'})}};
 async function commit(next,after){
  if(pending||active!==startUser)return;
  pending=true;
  const controls=m.querySelectorAll('input:not(:disabled),button:not(:disabled),textarea:not(:disabled),select:not(:disabled)');
  controls.forEach(c=>c.disabled=true);
  try{await save(next);dirty=false;refresh();if(m.open)after()}
  catch(e){err(e.message)}finally{pending=false;controls.forEach(c=>c.disabled=false)}
 }
 function list(){
  const todo=tasks();
  shell(title,`<div class="mb-head"><b>${doc.projects.length} 个项目　${todo.length} 个待办提醒</b><button class="primary" data-new>＋ 新建项目</button></div>
  ${todo.length?`<div class="mb-todo">${todo.map(s=>`<button data-go="${doc.projects.indexOf(s.project)}"><b>${s.status}</b> ${esc(s.project.name)} · ${esc(s.name)} <span>${s.end} 截止</span></button>`).join('')}</div>`:''}
  <div class="mb-list">${doc.projects.map((p,i)=>{
    const done=p.steps.filter(s=>s.done).length;
    return `<button data-go="${i}"><b>${esc(p.name)}</b><span>${p.ship} 出货</span><progress value="${done}" max="${p.steps.length}"></progress><span>${done} / ${p.steps.length} 已完成</span></button>`;
  }).join('')||'<p>填写目标出货日，或用下单日期和交期推算。可按项目调整订舱、验货和装柜时间。</p>'}</div>
  ${guest?'':`<form id="mbNote"><label>私人便签<textarea rows="4" maxlength="20000" placeholder="自己的备忘，不进入团队资料或搜索">${esc(doc.note)}</textarea></label><button>保存便签</button> <span role="status"></span></form>`}`);
  m.querySelector('[data-new]').onclick=()=>{if(ok())edit()};
  m.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{if(ok())edit(doc.projects[+b.dataset.go])});
  const note=m.querySelector('#mbNote');
  if(note){note.oninput=()=>{dirty=true;note.querySelector('span').textContent='未保存'};note.onsubmit=e=>{e.preventDefault();commit({...doc,note:note.querySelector('textarea').value},()=>note.querySelector('span').textContent='已保存')}}
 }
 function edit(source,duplicate=false){
  let p=source?structuredClone(source):{id:crypto.randomUUID(),name:'',ship:shift(today(),45),start:today(),lead:45,week:false,auto:false,steps:defaults(),memo:''};
  if(duplicate){p.id=crypto.randomUUID();p.name='';p.memo='';p.steps.forEach(s=>s.done=false)}
  const exists=source&&!duplicate;
  const row=s=>`<tr><td><input type="checkbox" aria-label="完成" data-field="done" ${s.done?'checked':''}></td><td><input aria-label="节点" required maxlength="80" data-field="name" value="${esc(s.name)}"></td><td><input aria-label="负责人" maxlength="40" data-field="owner" value="${esc(s.owner)}"></td>${['from','to','notice'].map((k,j)=>`<td><input type="number" aria-label="${['开始提前','截止提前','提醒提前'][j]}" required min="${j===2?0:-3650}" max="3650" data-field="${k}" value="${s[k]}"></td>`).join('')}<td data-period></td><td data-status></td><td><button type="button" data-remove aria-label="移除节点">×</button></td></tr>`;
  shell(exists?'项目排期':'新建项目',`<form id="mbProject">
   <div class="mb-head mb-bar"><button type="button" data-back>← 项目列表</button><button class="primary">${guest?'保留本次试算':'保存项目'}</button></div>
   <div class="mb-fields"><label>项目 / 客户 / 订单<input name="project" required maxlength="100" value="${esc(p.name)}" placeholder="输入项目名称"></label>
   <label>计算方式<select name="mode"><option>按出货日倒排</option><option ${p.auto?'selected':''}>下单日 + 交期</option></select></label>
   <label>天数口径<select name="unit"><option>自然日</option><option ${p.week?'selected':''}>工作日（周一至五）</option></select></label>
   <label data-auto>下单日<input type="date" name="start" value="${p.start}"></label><label data-auto>交期（天）<input type="number" name="lead" min="0" max="3650" value="${p.lead}"></label>
   <label>出货日<input type="date" name="ship" required value="${p.ship}"></label></div>
   <p class="mb-sub">下单当天为第 0 天，工作日不扣法定假期。以下为可调整的示例。提前 14 至 10 天表示出货前第 14 天开始、第 10 天截止，负数表示出货后。提醒从节点开始日往前算。</p>
   <div class="mb-table"><table><thead><tr>${['完成','项目节点','负责人','开始提前','截止提前','提醒提前','计划日期 / 提醒日','状态',''].map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${p.steps.map(row).join('')}</tbody></table></div>
   <div class="mb-buttons"><button type="button" data-add>＋ 加节点</button><button type="button" data-cal>导出日历提醒</button>${exists?'<button type="button" data-dup>复用为新项目</button><button type="button" data-del>删除项目</button>':''}</div>
   <p class="mb-sub">工作台打开时按日提醒。需离线提醒可导入日历，提醒时间为北京时间 09:00，日程变更后请重新导入。日历通知以设备设置为准。</p>
   <label>项目备注<textarea name="memo" rows="2" maxlength="4000">${esc(p.memo)}</textarea></label></form>`);
  const f=m.querySelector('#mbProject'),body=f.querySelector('tbody'),fields=f.elements;
  function read(){
   const rows=[...body.rows];
   p.name=fields.project.value.trim();p.memo=fields.memo.value;p.auto=!!fields.mode.selectedIndex;p.week=!!fields.unit.selectedIndex;
   f.querySelectorAll('[data-auto]').forEach(l=>{l.hidden=!p.auto;l.firstElementChild.disabled=!p.auto;l.firstElementChild.required=p.auto});
   fields.ship.readOnly=p.auto;
   p.start=fields.start.value;p.lead=fields.lead.valueAsNumber;
   p.steps=rows.map(tr=>{
    const s={id:tr.dataset.key};
    tr.querySelectorAll('[data-field]').forEach(c=>s[c.dataset.field]=c.type==='number'?c.valueAsNumber:c.type==='checkbox'?c.checked:c.value.trim());return s;
   });
   if(p.auto)fields.ship.value=shift(p.start,p.lead,p.week);
   p.ship=fields.ship.value;
   if(!/^\d{4}-\d{2}-\d{2}$/.test(p.ship)||!rows.length)throw Error('请填写出货日并至少保留一个节点');
   for(const s of schedule(p)){
    const tr=rows[s.i];tr.querySelector('[data-period]').innerHTML=`${s.start}${s.start===s.end?'':' 至 '+s.end}<small>提醒 ${s.alert}</small>`;
    tr.querySelector('[data-status]').textContent=s.status;tr.dataset.state=s.status;
   }
  }
  function calc(){
   m.querySelector('.mb-msg').textContent='';
   try{read();return true}catch(e){body.querySelectorAll('[data-status],[data-period]').forEach(td=>td.textContent='—');m.querySelector('.mb-msg').textContent=e.message;return false}
  }
  [...body.rows].forEach((tr,i)=>tr.dataset.key=p.steps[i].id);
  f.oninput=()=>{dirty=true;calc()};
  f.onchange=()=>{dirty=true;calc()};
  body.onclick=e=>{if(e.target.matches('[data-remove]')){e.target.closest('tr').remove();dirty=true;calc()}};
  f.querySelector('[data-add]').onclick=()=>{body.insertAdjacentHTML('beforeend',row({name:'',owner:'',from:0,to:0,notice:1}));body.lastElementChild.dataset.key=crypto.randomUUID();body.lastElementChild.querySelector('[data-field=name]').focus();dirty=true;calc()};
  f.querySelector('[data-back]').onclick=()=>{if(ok())list()};
  const valid=()=>{if(!f.reportValidity())return false;if(!calc()){err(m.querySelector('.mb-msg').textContent);return false}if(!p.name||p.steps.some(s=>!s.name)){err('请输入项目名和节点名');return false}return true};
  f.querySelector('[data-cal]').onclick=()=>{if(valid()){if(p.steps.every(s=>s.done))return err('当前项目已全部完成');download(p)}};
  if(exists){
   f.querySelector('[data-dup]').onclick=()=>{if(ok())edit(source,true)};
   f.querySelector('[data-del]').onclick=()=>{if(confirm('确定删除这个项目和所有节点？'))commit({...doc,projects:doc.projects.filter(x=>x.id!==p.id)},list)};
  }
  f.onsubmit=e=>{e.preventDefault();if(valid())commit({...doc,projects:exists?doc.projects.map(x=>x.id===p.id?p:x):[p,...doc.projects]},list)};
  calc();
 }
 list();m.showModal();
}
function checkSession(){
 refresh();
 const prev=active;
 if(!prev||document.visibilityState!=='visible')return;
 call(prev.user,'check',{},prev.sid).then(async status=>{
  if(prev!==active||status.revision<=revision||document.querySelector('.mb-wrap'))return;
  const next=await call(prev.user,'read',{},prev.sid);
  if(prev===active&&next.revision>revision&&!document.querySelector('.mb-wrap')){
   doc=next.data;revision=next.revision;refresh();
  }
 }).catch(()=>{});
}
setInterval(checkSession,60000);
document.addEventListener('visibilitychange',checkSession);
window.ODMMember={login,restore,logout,open,refresh};
})();
