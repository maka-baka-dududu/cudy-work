(()=>{
'use strict';
const endpoint='https://api.louiehub.win';
const encode=new TextEncoder(),cache='odm.member.v1';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let active,doc={projects:[],note:''},revision=0,userTheme='blue',prefetchedData=null;
async function call(user,action,body={},sid=''){
 const r=await fetch(endpoint+'/'+encodeURIComponent(user)+'/'+action,{method:'POST',headers:{'Content-Type':'application/json',...(sid?{Authorization:'Bearer '+sid}:{})},cache:'no-store',body:JSON.stringify(body),signal:AbortSignal.timeout(action==='translate'?52000:20000)});
 const result=await r.json().catch(()=>({}));
 if(!r.ok){if(r.status===401&&sid&&active?.sid===sid){forget();location.reload()}throw Error(result.error||'服务暂不可用')}
 return result;
}
function forget(){active=null;prefetchedData=null;doc={projects:[],note:''};userTheme='blue';try{sessionStorage.removeItem(cache)}catch{}}
async function derive(user,pass){
 const key=await crypto.subtle.importKey('raw',encode.encode(pass),'PBKDF2',false,['deriveBits']);
 const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encode.encode('Cudy-ODM-v1/'+user.toLowerCase()),iterations:600000},key,256));
 return {proof:[...bits.slice(0,32)].map(x=>x.toString(16).padStart(2,'0')).join('')};
}
async function teamFetch(url,opts={}){
 if(!active)throw Error('请重新登录');
 const {user,sid}=active;
 const path=decodeURIComponent(new URL(url).pathname.replace(/^\/repos\/maka-baka-dududu\/cudy-work-data\/|^\//,''));
 const method=opts.method||'GET';
 if(method==='GET'&&path==='contents/data.json'&&prefetchedData&&prefetchedData.user===user&&prefetchedData.sid===sid){
  const p=prefetchedData.promise;prefetchedData=null;
  const res=await p;
  if(res.status===401&&active?.sid===sid){forget();location.reload()}
  return res;
 }
 const query=new URLSearchParams({path,method});
 const signal=opts.signal||AbortSignal.timeout(method==='PUT'?45000:25000);
 const res=await fetch(endpoint+'/'+user+'/team?'+query,{method:'POST',cache:'no-store',signal,headers:{Authorization:'Bearer '+sid,'Content-Type':'application/json'},body:opts.body||'{}'});
 if(res.status===401&&active?.sid===sid){forget();location.reload()}
 return res;
}
async function start(session,enter){
 const {user,sid}=session;
 const result=await call(user,'read',{},sid);
 session={user,sid};
 active=session;doc=result.data;revision=result.revision;userTheme=result.theme||'blue';
 try{sessionStorage.setItem(cache,JSON.stringify(session))}catch{}
 enter(result.user,sid,userTheme);
}
async function restore(enter){
 let session;try{session=JSON.parse(sessionStorage.getItem(cache))}catch{}
 if(!session?.sid||!session?.user)return false;
 const p=fetch(endpoint+'/'+encodeURIComponent(session.user)+'/team?path=contents%2Fdata.json&method=GET',{method:'POST',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+session.sid,'Content-Type':'application/json'},body:'{}'});
 p.catch(()=>{});
 prefetchedData={user:session.user,sid:session.sid,promise:p};
 try{await start(session,enter);return true}catch{forget();return false}
}
function passkeysAvailable(){
 return location.hostname==='odm.louiehub.win' && !!window.PublicKeyCredential && !!navigator.credentials;
}
const decodePasskey=value=>Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),ch=>ch.charCodeAt(0));
const encodePasskey=value=>btoa(String.fromCharCode(...new Uint8Array(value))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
function passkeyOptions(options,create){
 const parser=create?PublicKeyCredential.parseCreationOptionsFromJSON:PublicKeyCredential.parseRequestOptionsFromJSON;
 if(parser)return parser.call(PublicKeyCredential,options);
 const ids=items=>items?.map(item=>({...item,id:decodePasskey(item.id)}));
 const output={...options,challenge:decodePasskey(options.challenge)};
 if(create){
  output.user={...options.user,id:decodePasskey(options.user.id)};
  if(options.excludeCredentials)output.excludeCredentials=ids(options.excludeCredentials);
 }else if(options.allowCredentials)output.allowCredentials=ids(options.allowCredentials);
 return output;
}
function passkeyResponse(credential,create){
 if(!credential)throw Error('未完成系统验证。');
 if(credential.toJSON)return credential.toJSON();
 const data=credential.response;
 return {id:credential.id,rawId:encodePasskey(credential.rawId),type:credential.type,
  clientExtensionResults:credential.getClientExtensionResults(),
  response:create?{clientDataJSON:encodePasskey(data.clientDataJSON),attestationObject:encodePasskey(data.attestationObject)}
   :{clientDataJSON:encodePasskey(data.clientDataJSON),authenticatorData:encodePasskey(data.authenticatorData),
     signature:encodePasskey(data.signature),...(data.userHandle?{userHandle:encodePasskey(data.userHandle)}:{})}};
}
function passkeyError(error){
 if(error.name==='NotAllowedError')return '系统验证未完成。请重试，或使用个人密码。';
 if(error.name==='InvalidStateError')return '这台设备可能已绑定。请查看已绑定的通行密钥。';
 return error.message||'通行密钥暂不可用，请使用个人密码。';
}
async function useOwnerPasskey(mode,input={},sid=''){
 const create=mode==='register';
 const start=await call('Louie','passkeys',{...input,operation:mode+'-options'},sid);
 const publicKey=passkeyOptions(start.options,create);
 const credential=create?await navigator.credentials.create({publicKey}):await navigator.credentials.get({publicKey});
 return call('Louie','passkeys',{operation:mode+'-verify',flowId:start.flowId,response:passkeyResponse(credential,create)},sid);
}
function login(host,enter,guest,mode='normal',name=''){
 const first=mode==='first',reset=mode==='reset';
 host.innerHTML=`<main class="login-shell"><form id="loginForm" class="login-card">
 <span class="login-badge">Cudy · ODM</span><h1>${reset?'重置成员密码':first?'设置个人密码':'Cudy ODM部门工作台'}</h1>
 <p>${reset?'仅限管理员。重置后旧密码和所有会话失效，个人项目保留。':first?'请设置新的个人密码，下次用英文名和新密码登录。':'团队成员请用英文名和密码登录；访客可填写称呼（选填，留空为匿名）后直接点「访客」进入，方便留言时区分是谁的反馈。'}</p>
 <label>${mode==='normal'?'姓名 / 访客称呼':'英文名'}<input name="name" autocomplete="username" maxlength="30" value="${esc(name)}" placeholder="${mode==='normal'?'团队成员填英文名；访客可填昵称或留空':'例如 Louie'}" ${mode==='normal'?'':'required'}></label>
 <label>${reset?'管理员密码':first?'初始密码或临时密码':'个人密码'}<input name="password" type="password" autocomplete="${reset?'off':'current-password'}" ${mode==='normal'?'':'required'}></label>
 ${first?'<label>新密码<input type="password" autocomplete="new-password" name="next" required></label><label>确认新密码<input type="password" name="repeat" required autocomplete="new-password"></label>':''}
 <div class="login-err" role="status"></div>
 <button class="primary" type="submit">${reset?'生成临时密码':first?'确认改密并登录':'进入工作台'}</button>
 ${mode==='normal'&&passkeysAvailable()?'<button type="button" data-passkey>用通行密钥登录 Louie</button>':''}
 <div class="mb-links">${mode==='normal'?'<button type="button" data-mode="first">首次登录 / 重置后</button><button type="button" data-guest>访客</button><button type="button" data-mode="reset">管理员重置</button>':'<button type="button" data-mode="normal">← 返回登录</button>'}</div></form></main>`;
 const f=host.querySelector('form'),msg=f.querySelector('[role=status]');
 const change=m=>login(host,enter,guest,m,f.elements.namedItem('name').value.trim());
 f.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>change(b.dataset.mode));
 if(f.querySelector('[data-guest]'))f.querySelector('[data-guest]').onclick=()=>guest(f.elements.namedItem('name').value.trim().slice(0,24));
 const passkey=f.querySelector('[data-passkey]');
 if(passkey)passkey.onclick=async()=>{
  const buttons=f.querySelectorAll('button');
  buttons.forEach(button=>button.disabled=true);
  msg.textContent='请完成系统验证…';
  try{
   const result=await useOwnerPasskey('login');
   if(f.isConnected)await start(result,enter);
  }catch(error){msg.textContent=passkeyError(error)}
  finally{buttons.forEach(button=>button.disabled=false)}
 };
 f.onsubmit=async e=>{
  e.preventDefault();
  const d=Object.fromEntries(new FormData(f)),user=d.name.trim();
  if(mode==='normal'&&(!user||!d.password))return guest(user.slice(0,24));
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
   if(first&&(d.next!==d.repeat||!d.next.trim()||d.next===d.password))throw Error('新密码不能为空，两次输入需一致，且不能沿用初始密码或临时密码');
   const {proof}=await derive(user,first?d.next:d.password);
   const body={proof};
   if(first){
    body.initial=d.password;
   }
   const result=await call(user,first?'activate':'login',body);
   if(result.first){change('first');host.querySelector('[name=password]').value=d.password;return}
   if(first)msg.textContent='已改密，正在登录。如连接中断，请使用新密码登录。';
   await start({user:result.user,sid:result.sid},enter);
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
function timeline(p){
 const now=today(),steps=schedule(p,now),ship=p.auto?shift(p.start,p.lead,p.week):p.ship;
 const day=d=>Date.parse(d+'T00:00:00Z')/86400000;
 const first=Math.min(day(ship),...steps.map(s=>day(s.start)));
 const last=Math.max(day(ship),...steps.map(s=>day(s.end)));
 const a=Math.min(first,day(now))-2;
 const b=Math.max(last,day(now))+2;
 const span=b-a+1, pos=n=>(n-a+.5)*100/span;
 const tick=Math.max(1,Math.ceil(span/7));
 const label=n=>new Date(n*86400000).toISOString().slice(5,10).replace('-','/');
 const done=steps.filter(s=>s.done).length,days=day(ship)-day(now);
 const current=day(now)>=a&&day(now)<=b;
 const ticks=Array.from({length:Math.ceil(span/tick)},(_,i)=>a+i*tick).filter(n=>n<b-1&&n>a+1);
 return `<section class="plan" aria-label="项目时间轴">
 <div class="pl-top"><div><small>计划出货日</small><strong>${ship}</strong> <b>${days===0?'今天出货':days>0?'还有 '+days+' 天':'已过计划日 '+(-days)+' 天'}</b></div>
 <div class="pl-count">已完成 <strong>${done} / ${steps.length}</strong><progress value="${done}" max="${steps.length}"></progress></div></div>
 <div class="pl-title"><b>节点时间轴</b><span>今天 ${now}　·　${p.week?'按工作日计算':'按自然日计算'}</span></div>
 <div class="pl-scroll" tabindex="0"><div class="pl-grid">
 <div class="pl-row pl-axis"><div>项目节点</div><div>计划日期</div><div>状态</div><div class="pl-track">
 ${ticks.map(n=>`<span style="left:${pos(n)}%">${label(n)}</span>`).join('')}</div></div>
 ${steps.map(s=>`<div class="pl-row" data-phase="${s.status}"><div><b>${esc(s.name)||'未命名节点'}</b>${s.owner?`<small>${esc(s.owner)}</small>`:''}</div>
 <div title="${s.start} 至 ${s.end}">${label(day(s.start))}${s.start===s.end?'':' – '+label(day(s.end))}</div>
 <div><em>${s.status}</em></div><div class="pl-track">
 <i title="${esc(s.name)} · ${s.start} 至 ${s.end} · 提醒 ${s.alert}" style="left:${(day(s.start)-a)*100/span}%;width:${(day(s.end)-day(s.start)+1)*100/span}%"></i>
 </div></div>`).join('')}
 <div class="pl-lines">${ticks.map(n=>`<i style="left:${pos(n)}%"></i>`).join('')}<i class="pl-ship" style="left:${pos(day(ship))}%"></i>${current?`<i class="pl-now" style="left:${pos(day(now))}%"></i>`:''}</div>
 </div></div><div class="pl-key"><span>出货日</span>${current?'<span>今天</span>':'今天在图示范围外'}</div></section>`;
}

function open(m,guest=false){
 const page=m.id==='planner';
 let selected=0,filter='';
 const category=p=>p.category||'未分类';
 const categories=()=>[...new Set([...doc.projects,...(doc.templates||[])].map(category))];
 const options=names=>names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');
 const asTemplate=(p,name)=>({
   id:crypto.randomUUID(),name,category:p.category||'',week:p.week,auto:p.auto,lead:Number.isInteger(p.lead)?p.lead:45,
   steps:p.steps.map(({name,from,to,notice,owner})=>({name,from,to,notice,owner}))
 });
 if(page)window.addEventListener('beforeunload',e=>{if(dirty||pending){e.preventDefault();e.returnValue=''}});
 if(m.open||(!active&&!guest)||(guest&&active))return;
 const startUser=active;
 let dirty=false,pending=false;
 const ok=()=>!pending&&(!dirty||confirm('还有修改未保存，确认放弃吗？'));
 const title=guest?'出货倒排试算':'出货排期';
 const shell=(label,body)=>{
  dirty=false;
  m.innerHTML=`<div class="mb-wrap"><div class="mb-head"><h2>${label}</h2><button data-close>${page?"← 返回工作台":"关闭"}</button></div><p class="mb-sub">${guest?'访客试算仅在本次窗口保留，关闭后清空。':esc(active.user)+' · 仅自己可见 · 上海时间'}</p>${body}<p role="status" class="mb-msg"></p></div>`;
  m.querySelector('[data-close]').onclick=()=>{if(ok()){dirty=false;if(page)location.href='./';else m.close()}};
  m.scrollTop=0;if(page)window.scrollTo(0,0);
 };
 m.oncancel=e=>{if(!ok())e.preventDefault()};
 m.addEventListener('close',()=>{m.oncancel=null;if(guest)doc={projects:[],note:''};m.querySelector('.mb-wrap')?.remove()},{once:true});
 const err=x=>{const msg=m.querySelector('.mb-msg');if(msg){msg.textContent=x;msg.scrollIntoView?.({block:'nearest'})}};
 async function commit(next,after){
  if(pending||active!==startUser)return;
  pending=true;
  const controls=m.querySelectorAll('input:not(:disabled),button:not(:disabled),textarea:not(:disabled),select:not(:disabled)');
  controls.forEach(c=>c.disabled=true);
  try{await save(next);dirty=false;refresh();if(page||m.open)after()}
  catch(e){err(e.message)}finally{pending=false;controls.forEach(c=>c.disabled=false)}
 }
 function list(){
  selected=Math.max(0,Math.min(selected,doc.projects.length-1));
  const templates=doc.templates||[];
  if(!doc.projects.some(p=>category(p)===filter))filter='';
  const todo=tasks();
  shell(title,`<div class="mb-head"><b>${doc.projects.length} 个项目　${todo.length} 个待办提醒</b><div class="pl-actions"><select aria-label="筛选项目分类" data-filter><option value="">全部分类</option>${options([...new Set(doc.projects.map(category))])}</select><button class="primary" data-new>＋ 新建项目</button></div></div>
  ${todo.length?`<div class="mb-todo">${todo.map(s=>`<button data-go="${doc.projects.indexOf(s.project)}"><b>${s.status}</b> ${esc(s.project.name)} · ${esc(s.name)} <span>${s.end} 截止</span></button>`).join('')}</div>`:''}
  ${guest?'':`<div class="pl-actions pl-templates"><b>我的模板</b>${templates.length?`<select data-template aria-label="选择时间轴模板">${templates.map((t,i)=>`<option value="${i}">${esc(category(t))} · ${esc(t.name)}（${t.steps.length} 个节点）</option>`).join('')}</select><button data-use>套用模板新建</button><button data-drop>删除模板</button>`:'<span>编辑排期时勾选「同时保存为模板」，下次可直接套用。</span>'}</div>`}
  <div class="pl-tabs">${doc.projects.map((p,i)=>`<button data-pick="${i}" aria-pressed="${i===selected}">${esc(p.name)} <small>${p.ship}</small></button>`).join('')}</div>
  <div data-chart></div>
  ${guest?'':`<form id="mbNote"><label>私人便签<textarea rows="4" maxlength="20000" placeholder="自己的备忘，不进入团队资料或搜索">${esc(doc.note)}</textarea></label><button>保存便签</button> <span role="status"></span></form>`}`);
  function pick(i){
   selected=i;
   const p=doc.projects[i],box=m.querySelector('[data-chart]');
   m.querySelectorAll('[data-pick]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.pick===i));
   box.innerHTML=p?`<div class="mb-head"><h2>${esc(p.name)} <small class="mb-sub">${esc(category(p))}</small></h2><div class="pl-actions"><button data-copy>套用此时间轴</button><button data-go="${i}">编辑排期 →</button></div></div>${timeline(p)}`:'<p>新建项目并填写出货日，即可查看订舱、验货、装柜等节点的时间轴。</p>';
   if(p)box.querySelector('[data-copy]').onclick=()=>{if(ok())edit(p,true)};
   if(p)box.querySelector('[data-go]').onclick=()=>{if(ok())edit(p)};
  }
  const selector=m.querySelector('[data-filter]');
  selector.value=filter;
  function applyFilter(){
    filter=selector.value;
    const matches=p=>!filter||category(p)===filter;
    m.querySelectorAll('[data-pick]').forEach(b=>b.hidden=!matches(doc.projects[+b.dataset.pick]));
    const reminders=[...m.querySelectorAll('.mb-todo [data-go]')];
    reminders.forEach(b=>b.hidden=!matches(doc.projects[+b.dataset.go]));
    const totals=m.querySelector('.mb-head + .mb-sub + .mb-head b');
    if(totals)totals.textContent=doc.projects.filter(matches).length+' 个项目　'+reminders.filter(b=>!b.hidden).length+' 个待办提醒';
    pick(doc.projects[selected]&&matches(doc.projects[selected])?selected:doc.projects.findIndex(matches));
  }
  selector.onchange=applyFilter;
  applyFilter();
  const template=m.querySelector('[data-template]');
  if(template){
   m.querySelector('[data-use]').onclick=()=>{if(ok())edit(templates[+template.value],true)};
   m.querySelector('[data-drop]').onclick=()=>{
    const t=templates[+template.value];
    if(ok()&&confirm('删除模板「'+t.name+'」？已有项目不受影响。'))commit({...doc,templates:templates.filter(x=>x.id!==t.id)},list);
   };
  }
  m.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>pick(+b.dataset.pick));
  m.querySelector('[data-new]').onclick=()=>{if(ok())edit()};
  m.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{if(ok()){selected=+b.dataset.go;edit(doc.projects[selected])}});
  const note=m.querySelector('#mbNote');
  if(note){note.oninput=()=>{dirty=true;note.querySelector('span').textContent='未保存'};note.onsubmit=e=>{e.preventDefault();commit({...doc,note:note.querySelector('textarea').value},()=>note.querySelector('span').textContent='已保存')}}
 }
 function edit(source,duplicate=false){
  let p=source?structuredClone(source):{id:crypto.randomUUID(),name:'',ship:shift(today(),45),start:today(),lead:45,week:false,auto:false,steps:defaults(),memo:''};
  if(!source)p.category=filter;
  if(duplicate){
   p=asTemplate(source,'');p.memo='';p.start=today();p.ship=shift(p.start,p.lead,p.week);
   p.steps.forEach(s=>{s.id=crypto.randomUUID();s.done=false});
   dirty=true;
  }
  const exists=source&&!duplicate;
  const row=s=>`<tr><td><input type="checkbox" aria-label="完成" data-field="done" ${s.done?'checked':''}></td><td><input aria-label="节点" required maxlength="80" data-field="name" value="${esc(s.name)}"></td><td><input aria-label="负责人" maxlength="40" data-field="owner" value="${esc(s.owner)}"></td>${['from','to','notice'].map((k,j)=>`<td><input type="number" aria-label="${['开始提前','截止提前','提醒提前'][j]}" required min="${j===2?0:-3650}" max="3650" data-field="${k}" value="${s[k]}"></td>`).join('')}<td data-period></td><td data-status></td><td><button type="button" data-remove aria-label="移除节点">×</button></td></tr>`;
  shell(exists?'项目排期':'新建项目',`<form id="mbProject">
   <div class="mb-head mb-bar"><button type="button" data-back>← 项目列表</button><button class="primary">${guest?'保留本次试算':'保存项目'}</button></div>
   <div class="mb-fields"><label>项目 / 客户 / 订单<input name="project" required maxlength="100" value="${esc(p.name)}" placeholder="输入项目名称"></label>
   <label>项目分类<input name="category" maxlength="40" list="pl-categories" value="${esc(p.category)}" placeholder="输入或选择，如海运、空运"><datalist id="pl-categories">${options(categories())}</datalist></label>
   <label>计算方式<select name="mode"><option>按出货日倒排</option><option ${p.auto?'selected':''}>下单日 + 交期</option></select></label>
   <label>天数口径<select name="unit"><option>自然日</option><option ${p.week?'selected':''}>工作日（周一至五）</option></select></label>
   <label data-auto>下单日<input type="date" name="start" value="${p.start}"></label><label data-auto>交期（天）<input type="number" name="lead" min="0" max="3650" value="${p.lead}"></label>
   <label>出货日<input type="date" name="ship" required value="${p.ship}"></label></div>
   <p class="mb-sub">下单当天为第 0 天，工作日不扣法定假期。以下为可调整的示例。提前 14 至 10 天表示出货前第 14 天开始、第 10 天截止，负数表示出货后。提醒从节点开始日往前算。</p>
   ${guest?'':`<div class="pl-actions pl-templates"><label><input type="checkbox" name="keepTemplate"> 同时保存为模板</label><input name="templateName" hidden maxlength="60" aria-label="模板名称" placeholder="模板名称，如日本海运"><span>保留节点、负责人、提前天数和提醒规则，重新计算日期。</span></div>`}
   <div data-preview></div><h3>调整节点</h3><div class="mb-table"><table><thead><tr>${['完成','项目节点','负责人','开始提前','截止提前','提醒提前','计划日期 / 提醒日','状态',''].map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${p.steps.map(row).join('')}</tbody></table></div>
   <div class="mb-buttons"><button type="button" data-add>＋ 加节点</button><button type="button" data-cal>导出日历提醒</button>${exists?'<button type="button" data-dup>复用为新项目</button><button type="button" data-del>删除项目</button>':''}</div>
   <p class="mb-sub">工作台打开时按日提醒。需离线提醒可导入日历，提醒时间为北京时间 09:00，日程变更后请重新导入。日历通知以设备设置为准。</p>
   <label>项目备注<textarea name="memo" rows="2" maxlength="4000">${esc(p.memo)}</textarea></label></form>`);
  const f=m.querySelector('#mbProject'),body=f.querySelector('tbody'),fields=f.elements;
  if(fields.keepTemplate)fields.keepTemplate.onchange=()=>{
    fields.templateName.hidden=!fields.keepTemplate.checked;
    fields.templateName.required=fields.keepTemplate.checked;
    if(fields.keepTemplate.checked)fields.templateName.focus();
  };
  function read(){
   const rows=[...body.rows];
   p.category=fields.category.value.trim();p.name=fields.project.value.trim();p.memo=fields.memo.value;p.auto=!!fields.mode.selectedIndex;p.week=!!fields.unit.selectedIndex;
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
   try{read();f.querySelector("[data-preview]").innerHTML=timeline(p);return true}catch(e){f.querySelector("[data-preview]").textContent=e.message;body.querySelectorAll('[data-status],[data-period]').forEach(td=>td.textContent='—');m.querySelector('.mb-msg').textContent=e.message;return false}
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
  f.onsubmit=e=>{
   e.preventDefault();if(!valid())return;
   const next={...doc,projects:exists?doc.projects.map(x=>x.id===p.id?p:x):[p,...doc.projects]};
   if(fields.keepTemplate?.checked){
    const name=fields.templateName.value.trim();
    if(!name)return err('请填写模板名称');
    const t=asTemplate(p,name),templates=doc.templates||[];
    const existing=templates.find(x=>x.name===name&&category(x)===category(t));
    if(existing&&!confirm('更新同分类下的同名模板？已有项目不受影响。'))return;
    next.templates=[t,...templates.filter(x=>x!==existing)];
   }
   commit(next,()=>{selected=next.projects.indexOf(p);if(filter)filter=category(p);list()});
  };
  calc();
 }
 list();if(!page)m.showModal();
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
async function translate(input){
 if(!active)throw Error('请登录团队账号后再使用 DeepSeek。');
 const {user,sid}=active;
 const result=await call(user,'translate',input,sid);
 if(typeof result.translation!=='string'||!result.translation.trim())throw Error('没有收到译文。');
 return result.translation;
}
async function guestMaterials() {
 const response=await fetch(endpoint+'/guest-materials',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('访客资料暂不可用，请重试。');
 const result=await response.json();
 if(!Array.isArray(result.records))throw Error('访客资料暂不可用，请重试。');
 return result.records;
}
function changeGuestMaterial(input) {
 if(active?.user!=='Louie')throw Error('仅 Louie 可管理访客资料。');
 return call(active.user,'guest-materials',input,active.sid);
}
function guestFileUrl(id) { return endpoint+'/guest-materials/'+encodeURIComponent(id); }
async function submitGuestFeedback(input) {
 const response=await fetch(endpoint+'/guest-feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input||{}),cache:'no-store',signal:AbortSignal.timeout(12000)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(result.error||'留言提交失败，请重试。');
 return result;
}
function guestFeedback(input={action:'list'}) {
 if(!active)throw Error('请重新登录');
 return call(active.user,'guest-feedback',input,active.sid);
}
async function changePassword(oldPass,newPass) {
 if(!active)throw Error('请重新登录');
 const {user,sid}=active;
 if(!oldPass||!newPass||!newPass.trim())throw Error('请填写当前密码和新密码');
 if(oldPass===newPass)throw Error('新密码不能与当前密码相同');
 const [{proof:oldProof},{proof:newProof}]=await Promise.all([derive(user,oldPass),derive(user,newPass)]);
 const res=await call(user,'change-password',{oldProof,newProof},sid);
 if(res?.sid&&active?.user===user){
  active={user,sid:res.sid};
  try{sessionStorage.setItem(cache,JSON.stringify(active))}catch{}
 }
 return res;
}
function managePasskeys(modal,show){
 if(active?.user!=='Louie'||!passkeysAvailable())return;
 const session=active;
 show(`<div class="modal-head"><h2>通行密钥</h2><button type="button" onclick="this.closest('dialog').close()" aria-label="关闭">×</button></div>
  <p class="muted">绑定后可在 odm.louiehub.win 使用系统指纹、面容识别或设备验证。修改或重置个人密码后需要重新绑定。</p>
  <form class="form-stack" id="odmPasskeyForm">
   <label>设备名称<input name="label" maxlength="40" placeholder="例如 MacBook 或 iPhone"></label>
   <label>当前个人密码<input type="password" name="password" autocomplete="current-password" required></label>
   <div><button type="submit" class="primary">绑定此设备</button></div>
   <p role="status"></p><div data-keys></div>
  </form>`);
 const form=modal.querySelector('#odmPasskeyForm'),status=form.querySelector('[role=status]'),list=form.querySelector('[data-keys]');
 const submit=form.querySelector('[type=submit]');
 let busy=false;
 async function update(){
  const data=await call('Louie','passkeys',{operation:'list'},session.sid);
  if(active!==session||!form.isConnected||!modal.open)return;
  list.innerHTML=data.keys.length?`<ul class="guest-admin-list">${data.keys.map((key,i)=>
   `<li><span>${esc(key.label)} · ${esc(key.createdAt.slice(0,10))}</span><button type="button" data-remove-key="${i}">移除</button></li>`).join('')}</ul>`:'<p>还没有绑定通行密钥。</p>';
  list.querySelectorAll('[data-remove-key]').forEach(button=>button.onclick=async()=>{
   if(busy||!confirm('确认移除此通行密钥？使用该密钥建立的登录会话也会退出。'))return;
   busy=submit.disabled=button.disabled=true;
   try{
    await call('Louie','passkeys',{operation:'remove',id:data.keys[Number(button.dataset.removeKey)].id},session.sid);
    status.textContent='已移除通行密钥。';
    await update();
   }catch(error){status.textContent=passkeyError(error)}
   finally{busy=submit.disabled=button.disabled=false}
  });
 }
 form.onsubmit=async event=>{
  event.preventDefault();
  if(busy||active!==session)return;
  busy=submit.disabled=true;
  status.textContent='请完成系统验证…';
  try{
   const {proof}=await derive('Louie',form.elements.password.value);
   form.elements.password.value='';
   if(!form.isConnected||!modal.open)return;
   await useOwnerPasskey('register',{proof,label:form.elements.label.value},session.sid);
   form.reset();
   status.textContent='已绑定。下次可以用通行密钥登录。';
   await update();
  }catch(error){status.textContent=passkeyError(error)}
  finally{busy=submit.disabled=false}
 };
 update().catch(error=>{status.textContent=passkeyError(error)});
}
function getTheme(){return userTheme||'blue'}
async function setTheme(theme){
 userTheme=theme||'blue';
 if(!active)return {ok:true,theme:userTheme};
 return call(active.user,'theme',{theme:userTheme},active.sid);
}
window.ODMMember={translate,teamFetch,login,restore,logout,open,refresh,guestMaterials,changeGuestMaterial,guestFileUrl,submitGuestFeedback,guestFeedback,changePassword,passkeysAvailable,managePasskeys,getTheme,setTheme};
})();
