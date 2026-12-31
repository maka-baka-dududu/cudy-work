(()=>{
'use strict';
const directEndpoint='https://api.louiehub.win';
const endpoint=location.hostname==='odm.louiehub.win'?'/api':directEndpoint;
const retryActions=new Set(['login','read','check','logout','theme']);
const encode=new TextEncoder(),cache='odm.member.v1';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let visitor=null;
let active,doc={projects:[],note:''},revision=0,userTheme='blue',prefetchedData=null;
async function call(user,action,body={},sid=''){
 const timeoutMs=action==='translate'||action==='po-parse'||action==='freight-ocr'?52000:18000;
 const targets=retryActions.has(action)?(endpoint==='/api'?['/api','/api',directEndpoint]:[endpoint,endpoint]):[endpoint];
 const payload=JSON.stringify(body),headers={'Content-Type':'application/json',...(sid?{Authorization:'Bearer '+sid}:{})};
 let lastErr=null;
 for(let i=0;i<targets.length;i++){
  if(i)await new Promise(ok=>setTimeout(ok,350));
  let r;
  try{
   r=await fetch(targets[i]+'/'+encodeURIComponent(user)+'/'+action,{method:'POST',headers,cache:'no-store',body:payload,signal:AbortSignal.timeout(timeoutMs)});
  }catch(err){
   lastErr=err;
   if(i<targets.length-1)continue;
   const msg=err?.name==='TimeoutError'?'账号服务响应超时（当前网络或代理节点较慢），请重试。':'账号服务连接失败（网络波动或代理连接中断），请重试。';
   throw Object.assign(Error(msg),{network:true,cause:err});
  }
  if(r.status>=502&&r.status<=504&&i<targets.length-1)continue;
  const result=await r.json().catch(()=>({}));
  if(!r.ok){if(r.status===401&&sid&&(active?.sid===sid||visitor?.sid===sid)){forget();location.reload()}throw Object.assign(Error(result.error||'服务暂不可用'),{status:r.status})}
  return result;
 }
 throw lastErr||Error('账号服务连接失败，请重试。');
}
function forget(){visitor=null;active=null;prefetchedData=null;doc={projects:[],note:''};userTheme='blue';try{sessionStorage.removeItem(cache)}catch{}}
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
 const reqSha=method==='GET'&&typeof opts.sha==='string'&&/^[a-f0-9]{40}$/.test(opts.sha)?opts.sha:'';
 if(method==='GET'&&path==='contents/data.json'&&prefetchedData&&prefetchedData.user===user&&prefetchedData.sid===sid&&prefetchedData.sha===reqSha){
  const p=prefetchedData.promise;prefetchedData=null;
  const res=await p;
  if(res.status===401&&active?.sid===sid){forget();location.reload()}
  return res;
 }
 const query=new URLSearchParams({path,method,...(reqSha?{sha:reqSha}:{})});
 const signal=opts.signal||AbortSignal.timeout(method==='PUT'?45000:25000);
 const res=await fetch(endpoint+'/'+user+'/team?'+query,{method:'POST',cache:'no-store',signal,headers:{Authorization:'Bearer '+sid,'Content-Type':'application/json'},body:opts.body||'{}'});
 if(res.status===401&&active?.sid===sid){forget();location.reload()}
 return res;
}
function production(body){
 if(visitor&&!active)return visitorRequest('/guest-archive',body).then(r=>r.json());
 if(!active)throw Error('请先登录团队账号');
 return call(active.user,'production',body,active.sid);
}
async function start(session,enter){
 const {user,sid}=session;
 const result=(session.data&&typeof session.data==='object')
  ?{user,revision:session.revision||0,theme:session.theme||'blue',data:session.data}
  :await call(user,'read',{},sid);
 const stored={user:result.user||user,sid};
 active=stored;doc=result.data;revision=result.revision;userTheme=result.theme||'blue';
 try{sessionStorage.setItem(cache,JSON.stringify(stored))}catch{}
 enter(stored.user,sid,userTheme);
}
async function restore(enter,guest){
 let session;try{session=JSON.parse(sessionStorage.getItem(cache))}catch{}
 if(session?.guest===true&&session.sid&&guest){
  try{
   const result=await call('guest','check',{},session.sid);
   if(result.guest!==true)throw Error('请重新登录');
   visitor=session;guest(result.name);return true;
  }catch{forget();return false}
 }
 if(!session?.sid||!session?.user)return false;
 let snapSha='';
 try{
  const snap=JSON.parse(sessionStorage.getItem('cudy_data_snap_v1_'+String(session.user).toLowerCase())||'null');
  if(snap&&typeof snap.sha==='string'&&/^[a-f0-9]{40}$/.test(snap.sha)&&Array.isArray(snap.odmCustomers)&&Array.isArray(snap.teamRules))snapSha=snap.sha;
 }catch{}
 const q=new URLSearchParams({path:'contents/data.json',method:'GET',...(snapSha?{sha:snapSha}:{})});
 const p=fetch(endpoint+'/'+encodeURIComponent(session.user)+'/team?'+q,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+session.sid,'Content-Type':'application/json'},body:'{}'});
 p.catch(()=>{});
 prefetchedData={user:session.user,sid:session.sid,sha:snapSha,promise:p};
 try{await start(session,enter);return true}catch{forget();return false}
}
function login(host,enter,guest,mode='normal',name='',prefillTemp=''){
 const first=mode==='first',reset=mode==='reset',autoFirst=first&&!!prefillTemp;
 host.innerHTML=`<main class="login-shell"><form id="loginForm" class="login-card">
 <span class="login-badge">Cudy · ODM</span><h1>${reset?'重置成员密码':autoFirst?'首次登录 · 设置个人密码':first?'设置个人密码':'Cudy ODM部门工作台'}</h1>
 <p>${reset?'仅限管理员。重置后旧密码和所有会话失效，个人项目保留。':autoFirst?`密码已验证通过（${esc(name)}），请设置自己的个人密码后直接进入工作台。`:first?'请输入初始密码。管理员重置后，请输入收到的临时密码。':'团队成员请用英文名和个人密码登录，首次使用初始密码。访客请输入访客密码，称呼可以留空。'}</p>
 ${autoFirst?`<input type="hidden" name="name" value="${esc(name)}"><input type="hidden" name="password" value="${esc(prefillTemp)}">`:`<label>${mode==='normal'?'姓名 / 访客称呼':'英文名'}<input name="name" autocomplete="username" maxlength="30" value="${esc(name)}" placeholder="${mode==='normal'?'团队成员填英文名；访客可填昵称或留空':'例如 Louie'}" ${mode==='normal'?'':'required'}></label>
 <label>${reset?'管理员密码':first?'初始 / 临时密码':'密码'}<input name="password" type="password" autocomplete="${reset?'off':'current-password'}" required></label>`}
 ${first?'<label>新密码<input type="password" autocomplete="new-password" name="next" required></label><label>确认新密码<input type="password" name="repeat" required autocomplete="new-password"></label>':''}
 <div class="login-err" role="status"></div>
 <button class="primary" type="submit">${reset?'生成临时密码':first?'确认改密并进入工作台':'进入工作台'}</button>
 <div class="mb-links">${mode==='normal'?'<button type="button" data-mode="first">首次登录 / 重置后</button><button type="button" data-mode="reset">管理员重置</button>':'<button type="button" data-mode="normal">← 返回登录</button>'}</div></form></main>`;
 const f=host.querySelector('form'),msg=f.querySelector('[role=status]');
 const change=m=>login(host,enter,guest,m,f.elements.namedItem('name').value.trim());
 f.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>change(b.dataset.mode));
 if(autoFirst)f.elements.namedItem('next')?.focus();
 f.onsubmit=async e=>{
  e.preventDefault();
  const d=Object.fromEntries(new FormData(f)),user=d.name.trim();
  const memberFormat=/^[a-zA-Z]{1,30}$/.test(user)&&user.toLowerCase()!=='guest';
  if(!d.password){msg.textContent='请输入密码';return}
  if(mode!=='normal'&&!memberFormat){msg.textContent='请填写成员英文名';return}

  const btn=f.querySelector('[type=submit]');if(btn.disabled)return;
  f.querySelectorAll('button').forEach(b=>b.disabled=true);
  msg.textContent='正在验证…';
  try{
   if(mode==='normal'){
    // The server owns the roster and rejects member names on the guest endpoint.
    let memberError=null;
    if(memberFormat){
     let member;
     const trimmedPass=d.password.trim();
     const tempCandidate=/^[0-9a-f]{20}$/.test(trimmedPass)?trimmedPass:'';
     const payload=await derive(user,d.password);
     if(tempCandidate)payload.initial=tempCandidate;
     try{member=await call(user,'login',payload)}
     catch(error){if(error.status!==403)throw error;memberError=error}
     if(member){
      if(member.needsActivation===true){
       login(host,enter,guest,'first',member.user||user,trimmedPass);
       return;
      }
      if(!member.sid||!member.user)throw Error('请用个人密码登录或点「首次登录」。');
      await start(member,enter);return;
     }
    }
    const {proof}=await derive('guest',d.password);
    let result;
    try{result=await call('guest','login',{name:user,proof})}
    catch(error){throw (error.status===403&&memberError&&(memberError.message.includes('首次')||memberError.message.includes('临时密码')))?memberError:error}
    if(result.guest!==true||!result.sid)throw Error('访客登录失败');
    forget();visitor={guest:true,sid:result.sid};
    try{sessionStorage.setItem(cache,JSON.stringify(visitor))}catch{}
    guest(result.name);return;
   }
   if(reset){
    if(!confirm('确认重置 '+user+' 的密码并退出其所有登录设备？')){msg.textContent='';return}
    const {temp}=await call(user,'reset',{admin:d.password});
    f.querySelector('[name=password]').value='';
    msg.textContent='请私下转交 '+user+'，24 小时内仅可使用一次。临时密码为 '+temp;btn.hidden=true;f.querySelector('[name=name]').readOnly=true;return;
   }
   const initialPass=d.password.trim();
   if(d.next!==d.repeat||!d.next.trim()||d.next===initialPass)throw Error('新密码不能为空，两次输入需一致，且不能沿用初始或临时密码');
   const [next,initial]=await Promise.all([derive(user,d.next),derive(user,initialPass)]);
   const result=await call(user,'activate',{proof:next.proof,initial:initialPass,initialProof:initial.proof});
   msg.textContent='已改密，正在登录。如连接中断，请使用新密码登录。';
   await start(result,enter);
  }catch(error){msg.textContent=error?.network?error.message:error?.name==='TimeoutError'?'账号服务响应超时，请重试。':(error?.message||'账号服务连接失败，请重试。')}
  finally{f.querySelectorAll('button').forEach(b=>b.disabled=false)}
 };
}
async function logout(){const prev=active||visitor;forget();if(prev)await call(prev.user||'guest','logout',{},prev.sid).catch(()=>{})}
async function save(next){
 if(!active){doc=next;return}
 const prev=active;
 const res=await call(active.user,'save',{data:next,revision},active.sid);
 if(prev!==active)throw Error('账号已切换');
 revision=res.revision;doc=next;
}

const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'});
const today=()=>clock.format(new Date());
const dayNum=d=>Date.parse(d+'T00:00:00Z')/86400000;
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
 const nowN=dayNum(date);
 return p.steps.map((s,i)=>{
   if(s.from<s.to||s.notice<0)throw Error('「'+s.name+'」开始提前天数应不小于截止提前天数');
   const start=shift(ship,-s.from,p.week),end=shift(ship,-s.to,p.week),alert=shift(start,-s.notice,p.week);
   const daysLeft=dayNum(end)-nowN;
   const status=s.done?'完成':daysLeft<0?'逾期':daysLeft===0?'今天截止':date>=start?'进行中':date>=alert?'即将开始':'待开始';
   const tier=s.done?9:daysLeft<0?0:daysLeft===0?1:(date>=alert||daysLeft<=3)?2:date>=start?3:4;
   return {...s,i,start,end,alert,daysLeft,status,tier,urgent:!s.done&&(daysLeft<=3||date>=alert)};
 }).sort((a,b)=>a.start.localeCompare(b.start)||a.i-b.i);
}
function projectSummary(p,date=today()){
 const steps=schedule(p,date),ship=p.auto?shift(p.start,p.lead,p.week):p.ship;
 const shipDays=dayNum(ship)-dayNum(date);
 const doneCount=steps.filter(s=>s.done).length,totalCount=steps.length;
 const allDone=totalCount>0&&doneCount===totalCount;
 const overdueSteps=steps.filter(s=>s.status==='逾期');
 const todaySteps=steps.filter(s=>s.status==='今天截止');
 const soonSteps=steps.filter(s=>!s.done&&s.tier===2);
 const urgentSteps=steps.filter(s=>s.urgent).sort((a,b)=>a.tier-b.tier||a.daysLeft-b.daysLeft||a.i-b.i);
 const nextStep=urgentSteps[0]||steps.find(s=>!s.done)||null;
 const worstDaysLeft=overdueSteps.length?Math.min(...overdueSteps.map(s=>s.daysLeft)):nextStep?nextStep.daysLeft:9999;
 let urgencyTier=3,urgencyLabel='推进正常',urgencyTone='normal';
 if(allDone){urgencyTier=9;urgencyLabel='已完成';urgencyTone='done'}
 else if(overdueSteps.length){urgencyTier=0;urgencyLabel=`逾期 ${overdueSteps.length} 项`;urgencyTone='overdue'}
 else if(todaySteps.length){urgencyTier=1;urgencyLabel=`今日截止 ${todaySteps.length} 项`;urgencyTone='today'}
 else if(soonSteps.length||(shipDays<=7&&shipDays>=0)){urgencyTier=2;urgencyLabel=shipDays===0?'今日出货':shipDays>0&&shipDays<=7?`${shipDays} 天后出货`:`近期提醒 ${soonSteps.length} 项`;urgencyTone='soon'}
 return {project:p,ship,shipDays,steps,doneCount,totalCount,pct:totalCount?Math.round(doneCount*100/totalCount):0,allDone,overdueSteps,todaySteps,soonSteps,urgentSteps,nextStep,worstDaysLeft,urgencyTier,urgencyLabel,urgencyTone};
}
const tasks=(date=today())=>(doc.projects||[]).flatMap(p=>{try{return schedule(p,date).filter(x=>x.urgent).map(x=>({...x,project:p}))}catch{return []}}).sort((a,b)=>a.tier-b.tier||a.daysLeft-b.daysLeft||a.end.localeCompare(b.end));
function getUrgentTasks(){
 if(!active)return [];
 return tasks().map(t=>({
  id:t.project.id+':'+t.id,
  projectId:t.project.id,
  projectName:t.project.name,
  category:t.project.category||'未分类',
  stepId:t.id,
  stepName:t.name,
  owner:t.owner||'',
  end:t.end,
  start:t.start,
  status:t.status,
  tier:t.tier,
  daysLeft:t.daysLeft
 }));
}
function refresh(){
 const box=document.querySelector('[data-my-alerts]');if(!box||!active)return;
 const todo=tasks(),over=todo.filter(x=>x.tier===0).length,due=todo.filter(x=>x.tier===1).length;
 box.textContent=over?`${over} 项逾期 · 共 ${todo.length} 条提醒`:due?`${due} 项今天截止 · 共 ${todo.length} 条`:todo.length?`${todo.length} 条排期提醒`:'查看排期';
 box.classList.toggle('mb-urgent',!!todo.length);
 box.classList.toggle('mb-overdue',over>0);
}
function download(projects){
 const list=Array.isArray(projects)?projects:[projects];
 const day=x=>x.replaceAll('-',''),clean=x=>String(x).replace(/[\\;,]/g,'\\$&').replace(/[\n\r]+/g,'\\n');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Cudy//ODM//CN','CALSCALE:GREGORIAN'];
 for(const p of list){
  for(const s of schedule(p).filter(t=>!t.done)){
   lines.push('BEGIN:VEVENT','UID:'+p.id+'-'+s.id+'@odm.cudy','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z','SUMMARY:'+clean(p.name+' · '+s.name),'DTSTART;VALUE=DATE:'+day(s.start),'DTEND;VALUE=DATE:'+day(shift(s.end,1)),'DESCRIPTION:'+clean('负责人 '+s.owner+' · 截止 '+s.end),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+clean(s.name),'TRIGGER;VALUE=DATE-TIME:'+day(s.alert)+'T010000Z','END:VALARM','END:VEVENT');
  }
 }
 lines.push('END:VCALENDAR');
 const fname=list.length===1?list[0].name+'.ics':'Cudy-ODM-全部出货排期-'+today()+'.ics';
 const url=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/calendar;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download=fname;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
const syncListeners=new Set();
function onSync(fn){syncListeners.add(fn);return ()=>syncListeners.delete(fn)}
function getPlannerAPI(){
 return {
  esc,today,dayNum,shift,defaults,schedule,projectSummary,tasks,download,refresh,save,onSync,
  materials:body=>call(active.user,'materials',body,active.sid),
  getDoc:()=>doc,
  setGuestDoc:next=>{if(!active)doc=next},
  getActive:()=>active,
  getVisitor:()=>visitor
 };
}
function open(m,guest=false){
 if(window.ODMShipment?.mount)return window.ODMShipment.mount(m,guest);
 m.innerHTML='<p class="mb-sub" style="padding:24px">出货排期模块未加载，请刷新页面重试。</p>';
}
function checkSession(){
 refresh();
 const prev=active;
 if(!prev||document.visibilityState!=='visible')return;
 call(prev.user,'check',{},prev.sid).then(async status=>{
  if(prev!==active||status.revision<=revision)return;
  const next=await call(prev.user,'read',{},prev.sid);
  if(prev===active&&next.revision>revision){
   doc=next.data;revision=next.revision;refresh();
   syncListeners.forEach(fn=>{try{fn(doc)}catch{}});
  }
 }).catch(()=>{});
}
setInterval(checkSession,60000);
document.addEventListener('visibilitychange',checkSession);
async function translationKey(operation,apiKey){
 if(!active)throw Error('请先登录团队账号。');
 const {user,sid}=active;
 return call(user,'translation-key',{operation,apiKey},sid);
}
async function translate(input){
 if(!active)throw Error('请登录团队账号后再使用 DeepSeek。');
 const {user,sid}=active;
 const result=await call(user,'translate',input,sid);
 if(typeof result.translation!=='string'||!result.translation.trim())throw Error('没有收到译文。');
 return result.translation;
}
async function parsePo(input){
 if(!active)throw Error('请登录团队账号后再使用 AI 解析 PO。');
 const {user,sid}=active;
 return call(user,'po-parse',input,sid);
}
async function parseFreightImage(input){
 if(!active)throw Error('请先登录团队账号后再使用截图自动填表。');
 const {user,sid}=active;
 return call(user,'freight-ocr',input,sid);
}
async function visitorRequest(path,input={}){
 const sid=visitor?.sid;
 if(!sid)throw Error('请先输入访客密码登录');
 const response=await fetch(endpoint+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+sid},body:JSON.stringify(input),cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(response.status===401&&visitor?.sid===sid){forget();location.reload()}
 if(!response.ok)throw Error((await response.json().catch(()=>({}))).error||'访客服务暂不可用，请重试。');
 return response;
}
async function guestMaterials() {
 const result=active?.user==='Louie'?await changeGuestMaterial({action:'list'}):await (await visitorRequest('/guest-materials')).json();
 if(!Array.isArray(result.records))throw Error('访客资料暂不可用，请重试。');
 return result.records;
}
function changeGuestMaterial(input) {
 if(active?.user!=='Louie')throw Error('仅 Louie 可管理访客资料。');
 return call(active.user,'guest-materials',input,active.sid);
}
async function downloadGuestFile(id,name) {
 const response=await visitorRequest('/guest-materials/'+encodeURIComponent(id));
 const url=URL.createObjectURL(await response.blob());
 const a=document.createElement('a');a.href=url;a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function submitGuestFeedback(input) {
 return (await visitorRequest('/guest-feedback',input)).json();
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
function getTheme(){return userTheme||'blue'}
async function setTheme(theme){
 userTheme=theme||'blue';
 if(!active)return {ok:true,theme:userTheme};
 return call(active.user,'theme',{theme:userTheme},active.sid);
}
function releaseRead(version,confirm=false){
 if(!active)throw Error('请先登录');
 return call(active.user,'release-read',{version,confirm},active.sid);
}
function materialAlerts(){
 if(active?.user!=='Louie')throw Error('仅管理员可查看');
 return call(active.user,'material-alerts',{},active.sid);
}
window.ODMMember={materialAlerts,releaseRead,translate,translationKey,parsePo,parseFreightImage,teamFetch,production,login,restore,logout,open,refresh,getUrgentTasks,getPlannerAPI,guestMaterials,changeGuestMaterial,downloadGuestFile,submitGuestFeedback,guestFeedback,changePassword,getTheme,setTheme};
})();
