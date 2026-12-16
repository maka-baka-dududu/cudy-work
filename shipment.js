(()=>{
'use strict';

const VIEW_KEY='odm_ship_view_v1';
const SORT_KEY='odm_ship_sort_v1';
const NOTIF_KEY='odm_ship_notif_v1';
const NOTIF_SENT_KEY='odm_ship_notif_sent_v1';

function readPref(key,fallback){try{return localStorage.getItem(key)||fallback}catch{return fallback}}
function writePref(key,val){try{localStorage.setItem(key,val)}catch{}}

function formatShortDate(n){
 return new Date(n*86400000).toISOString().slice(5,10).replace('-','/');
}
function relDayText(daysLeft){
 if(daysLeft<0)return `已逾期 ${-daysLeft} 天`;
 if(daysLeft===0)return '今天截止';
 if(daysLeft===1)return '明天截止';
 return `还剩 ${daysLeft} 天`;
}
function shipDayText(shipDays){
 if(shipDays<0)return `已过计划日 ${-shipDays} 天`;
 if(shipDays===0)return '今天出货';
 if(shipDays===1)return '明天出货';
 return `还有 ${shipDays} 天`;
}

function mount(host,guest=false){
 const api=window.ODMMember?.getPlannerAPI?.();
 if(!api)return;
 const {esc,today,dayNum,shift,defaults,schedule,projectSummary,tasks,download,refresh,save,onSync,getDoc,setGuestDoc,getActive,getVisitor}=api;
 const isPage=host.id==='planner';
 if(host.open||(guest?!getVisitor():!getActive()))return;

 const startUser=getActive();
 let viewMode=readPref(VIEW_KEY,'master');
 if(!['master','board','detail'].includes(viewMode))viewMode='master';
 let sortMode=readPref(SORT_KEY,'urgency');
 if(!['urgency','ship','progress'].includes(sortMode))sortMode='urgency';
 let categoryFilter='',urgencyFilter='all',searchQuery='';
 let selectedId='';
 let showAllAlerts=false,alertsCollapsed=false;
 const expandedIds=new Set();
 let dirty=false,pending=false,inEdit=false,searchTimer=0,composing=false;
 let toastTimer=0;

 // Deep-link support from main workspace notification bell: ./shipment.html#project=<id>
 const hashMatch=/^#project=([\w-]+)/.exec(location.hash||'');
 if(hashMatch){
  selectedId=hashMatch[1];
  viewMode='detail';
 }

 const categoryOf=p=>p.category||'未分类';
 const categories=()=>{
  const d=getDoc();
  return [...new Set([...(d.projects||[]),...(d.templates||[])].map(categoryOf))];
 };
 const optionsHtml=names=>names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');
 const asTemplate=(p,name)=>({
  id:crypto.randomUUID(),name,category:p.category||'',week:p.week,auto:p.auto,
  lead:Number.isInteger(p.lead)?p.lead:45,
  steps:p.steps.map(({name,from,to,notice,owner})=>({name,from,to,notice,owner}))
 });

 if(isPage)window.addEventListener('beforeunload',e=>{if(dirty||pending){e.preventDefault();e.returnValue=''}});
 const okLeave=()=>!pending&&(!dirty||confirm('还有修改未保存，确认放弃吗？'));
 const titleText=guest?'出货倒排试算':'出货排期';

 function showToast(msg){
  let el=document.getElementById('plToast');
  if(!el){
   el=document.createElement('div');
   el.id='plToast';el.className='pl-toast';el.setAttribute('role','status');el.setAttribute('aria-live','polite');
   document.body.appendChild(el);
  }
  el.textContent=msg;el.classList.add('is-show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove('is-show'),2600);
 }
 function setErr(msg){
  const el=host.querySelector('.mb-msg');
  if(el){el.textContent=msg;if(msg)el.scrollIntoView?.({block:'nearest'})}
 }

 async function commit(next,after){
  if(pending||getActive()!==startUser)return;
  pending=true;
  const controls=host.querySelectorAll('input:not(:disabled),button:not(:disabled),textarea:not(:disabled),select:not(:disabled)');
  controls.forEach(c=>c.disabled=true);
  try{
   if(guest)setGuestDoc(next);
   else await save(next);
   dirty=false;refresh();
   if(isPage||host.open)after?.();
  }catch(e){setErr(e?.message||'保存失败，请重试。')}
  finally{pending=false;controls.forEach(c=>c.disabled=false)}
 }

 async function toggleStepDone(projectId,stepId,done){
  const d=getDoc();
  const projects=(d.projects||[]).map(p=>{
   if(p.id!==projectId)return p;
   return {...p,steps:p.steps.map(s=>s.id===stepId?{...s,done:!!done}:s)};
  });
  await commit({...d,projects},()=>{
   showToast(done?'✓ 已标记节点完成':'已恢复节点为未完成');
   renderMain();
  });
 }

 function getSummaries(){
  const now=today(),d=getDoc();
  return (d.projects||[]).map(p=>{
   try{return projectSummary(p,now)}
   catch{return null}
  }).filter(Boolean);
 }

 function sortSummaries(list){
  return list.slice().sort((a,b)=>{
   if(sortMode==='ship'){
    if(a.allDone!==b.allDone)return a.allDone?1:-1;
    return a.shipDays-b.shipDays||a.urgencyTier-b.urgencyTier||a.project.name.localeCompare(b.project.name);
   }
   if(sortMode==='progress'){
    if(a.allDone!==b.allDone)return a.allDone?1:-1;
    return a.pct-b.pct||a.urgencyTier-b.urgencyTier||a.shipDays-b.shipDays;
   }
   // Default: urgency priority (overdue -> due today -> soon -> normal -> done)
   if(a.urgencyTier!==b.urgencyTier)return a.urgencyTier-b.urgencyTier;
   if(a.urgencyTier===0&&a.worstDaysLeft!==b.worstDaysLeft)return a.worstDaysLeft-b.worstDaysLeft;
   return a.shipDays-b.shipDays||a.project.name.localeCompare(b.project.name);
  });
 }

 function filterSummaries(all){
  const q=searchQuery.trim().toLowerCase();
  return all.filter(sum=>{
   const p=sum.project;
   if(categoryFilter&&categoryOf(p)!==categoryFilter)return false;
   if(urgencyFilter==='overdue'&&sum.overdueSteps.length===0)return false;
   if(urgencyFilter==='imminent'&&sum.todaySteps.length===0&&sum.soonSteps.length===0)return false;
   if(urgencyFilter==='ship7'&&(sum.allDone||sum.shipDays>7))return false;
   if(q){
    const hay=(p.name+' '+categoryOf(p)+' '+(p.memo||'')+' '+sum.steps.map(s=>s.name+' '+(s.owner||'')).join(' ')).toLowerCase();
    if(!hay.includes(q))return false;
   }
   return true;
  });
 }

 function maybeNotifyBrowser(allTasks){
  if(guest||typeof Notification==='undefined'||Notification.permission!=='granted')return;
  if(readPref(NOTIF_KEY,'0')!=='1')return;
  const critical=allTasks.filter(t=>t.tier<=1);
  if(!critical.length)return;
  const sig=today()+':'+critical.map(t=>t.project.id+':'+t.id+':'+t.status).join('|');
  if(readPref(NOTIF_SENT_KEY,'')===sig)return;
  writePref(NOTIF_SENT_KEY,sig);
  const over=critical.filter(t=>t.tier===0).length,due=critical.filter(t=>t.tier===1).length;
  const head=[over?`已逾期 ${over} 项`:'',due?`今天截止 ${due} 项`:''].filter(Boolean).join(' · ');
  const top3=critical.slice(0,3).map(t=>`${t.project.name}·${t.name}`).join(' / ');
  try{
   const n=new Notification('Cudy 出货排期提醒',{body:`${head}\n${top3}${critical.length>3?' 等':''}`,tag:'cudy-odm-ship-alert'});
   n.onclick=()=>{window.focus();n.close()};
  }catch{}
 }

 async function toggleBrowserNotif(){
  if(typeof Notification==='undefined'){showToast('当前浏览器不支持桌面通知');return}
  const on=readPref(NOTIF_KEY,'0')==='1';
  if(on){
   writePref(NOTIF_KEY,'0');showToast('已关闭桌面提醒');renderMain();return;
  }
  let perm=Notification.permission;
  if(perm==='default')perm=await Notification.requestPermission();
  if(perm==='granted'){
   writePref(NOTIF_KEY,'1');
   writePref(NOTIF_SENT_KEY,'');
   showToast('已开启桌面提醒，有逾期或当日截止节点时会自动通知');
   renderMain();
  }else{
   showToast('浏览器已拦截通知权限，请在地址栏左侧允许通知');
  }
 }

 async function copyDailyBriefing(allSums,allTasks){
  const now=today();
  const over=allTasks.filter(t=>t.tier===0),due=allTasks.filter(t=>t.tier===1),soon=allTasks.filter(t=>t.tier===2);
  const lines=[`【Cudy ODM 出货排期播报 · ${now}】`];
  lines.push(`总项目：${allSums.length} 个（进行中 ${allSums.filter(s=>!s.allDone).length}）｜逾期 ${over.length} · 今日截止 ${due.length} · 近期提醒 ${soon.length}`);
  const fmt=list=>list.map(t=>`  - ${t.project.name}｜${t.name}${t.owner?`（${t.owner}）`:''} · ${t.end}（${relDayText(t.daysLeft)}）`);
  if(over.length){lines.push('\n🔴 已逾期需立即处理：',...fmt(over))}
  if(due.length){lines.push('\n🟠 今天截止：',...fmt(due))}
  if(soon.length){lines.push('\n🟡 近期提醒（3天内 / 提醒期）：',...fmt(soon.slice(0,10)))}
  const upcoming=allSums.filter(s=>!s.allDone).sort((a,b)=>a.shipDays-b.shipDays).slice(0,8);
  if(upcoming.length){
   lines.push('\n📦 近期出货计划：',...upcoming.map(s=>`  - ${s.project.name}（${categoryOf(s.project)}）：${s.ship}（${shipDayText(s.shipDays)}，进度 ${s.doneCount}/${s.totalCount}）`));
  }
  try{
   await navigator.clipboard.writeText(lines.join('\n'));
   showToast('已复制今日紧急播报，可直接粘贴到工作群');
  }catch{
   showToast('复制失败，请检查浏览器剪贴板权限');
  }
 }

 function singleTimelineHtml(p,interactive=true){
  const now=today(),steps=schedule(p,now),ship=p.auto?shift(p.start,p.lead,p.week):p.ship;
  const first=Math.min(dayNum(ship),...steps.map(s=>dayNum(s.start)));
  const last=Math.max(dayNum(ship),...steps.map(s=>dayNum(s.end)));
  const a=Math.min(first,dayNum(now))-2,b=Math.max(last,dayNum(now))+2;
  const span=Math.max(1,b-a+1),pos=n=>(n-a+.5)*100/span;
  const tick=Math.max(1,Math.ceil(span/7));
  const done=steps.filter(s=>s.done).length,days=dayNum(ship)-dayNum(now);
  const sum=projectSummary(p,now);
  const current=dayNum(now)>=a&&dayNum(now)<=b;
  const ticks=Array.from({length:Math.ceil(span/tick)},(_,i)=>a+i*tick).filter(n=>n<b-1&&n>a+1);
  return `<section class="plan" aria-label="项目时间轴">
   <div class="pl-top pl-top-${sum.urgencyTone}">
    <div>
     <small>计划出货日</small>
     <div class="pl-top-main"><strong>${ship}</strong><b>${shipDayText(days)}</b><span class="pl-pill pl-pill-${sum.urgencyTone}">${esc(sum.urgencyLabel)}</span></div>
    </div>
    <div class="pl-count">已完成 <strong>${done} / ${steps.length}</strong><small>${sum.pct}%</small><progress value="${done}" max="${steps.length}"></progress></div>
   </div>
   <div class="pl-title"><b>节点时间轴${interactive?' <span class="pl-tip">（勾选节点可直接完成）</span>':''}</b><span>今天 ${now} · ${p.week?'按工作日计算':'按自然日计算'}</span></div>
   <div class="pl-scroll" tabindex="0"><div class="pl-grid">
    <div class="pl-row pl-axis"><div>项目节点</div><div>计划日期</div><div>状态</div><div class="pl-track">${ticks.map(n=>`<span style="left:${pos(n)}%">${formatShortDate(n)}</span>`).join('')}</div></div>
    ${steps.map(s=>`<div class="pl-row" data-phase="${s.status}">
     <div class="pl-node-cell">${interactive?`<label class="pl-check-wrap"><input type="checkbox" data-quick-done data-pid="${esc(p.id)}" data-sid="${esc(s.id)}" ${s.done?'checked':''} aria-label="完成 ${esc(s.name)}"><span><b>${esc(s.name)||'未命名节点'}</b>${s.owner?`<small>${esc(s.owner)}</small>`:''}</span></label>`:`<b>${esc(s.name)||'未命名节点'}</b>${s.owner?`<small>${esc(s.owner)}</small>`:''}`}</div>
     <div title="${s.start} 至 ${s.end}">${formatShortDate(dayNum(s.start))}${s.start===s.end?'':' – '+formatShortDate(dayNum(s.end))}${!s.done&&s.tier<=2?`<small class="pl-due-sub">${relDayText(s.daysLeft)}</small>`:''}</div>
     <div><em>${s.status}</em></div>
     <div class="pl-track"><i title="${esc(s.name)} · ${s.start} 至 ${s.end} · 提醒 ${s.alert}" style="left:${(dayNum(s.start)-a)*100/span}%;width:${Math.max(1.2,(dayNum(s.end)-dayNum(s.start)+1)*100/span)}%"></i></div>
    </div>`).join('')}
    <div class="pl-lines">${ticks.map(n=>`<i style="left:${pos(n)}%"></i>`).join('')}<i class="pl-ship" style="left:${pos(dayNum(ship))}%"></i>${current?`<i class="pl-now" style="left:${pos(dayNum(now))}%"></i>`:''}</div>
   </div></div>
   <div class="pl-key"><span>出货日</span>${current?'<span>今天</span>':'今天在图示范围外'}</div>
  </section>`;
 }

 function masterTimelineHtml(visible){
  if(!visible.length)return `<div class="pl-empty-card"><p>当前筛选条件下没有项目。</p><button class="primary" data-new>＋ 新建第一个出货排期</button></div>`;
  const now=today(),nowN=dayNum(now);
  let minD=nowN,maxD=nowN;
  for(const s of visible){
   minD=Math.min(minD,dayNum(s.ship),...s.steps.map(x=>dayNum(x.start)));
   maxD=Math.max(maxD,dayNum(s.ship),...s.steps.map(x=>dayNum(x.end)));
  }
  const a=minD-3,b=maxD+4,span=Math.max(7,b-a+1);
  const pos=n=>(n-a+.5)*100/span;
  const tickStep=Math.max(1,Math.ceil(span/8));
  const ticks=Array.from({length:Math.ceil(span/tickStep)},(_,i)=>a+i*tickStep).filter(n=>n<b-1&&n>a+1);
  const showNow=nowN>=a&&nowN<=b;

  const rowsHtml=visible.map(sum=>{
   const p=sum.project,expanded=expandedIds.has(p.id);
   const pFirst=Math.min(dayNum(sum.ship),...sum.steps.map(x=>dayNum(x.start)));
   const pLast=Math.max(dayNum(sum.ship),...sum.steps.map(x=>dayNum(x.end)));
   const railLeft=(pFirst-a)*100/span,railWidth=Math.max(1.2,(pLast-pFirst+1)*100/span);
   const shipPos=pos(dayNum(sum.ship));
   const segments=sum.steps.map(s=>{
    const l=(dayNum(s.start)-a)*100/span,w=Math.max(.8,(dayNum(s.end)-dayNum(s.start)+1)*100/span);
    return `<i class="pl-seg" data-phase="${s.status}" style="left:${l}%;width:${w}%" title="${esc(p.name)} · ${esc(s.name)}（${s.status} · ${s.start} 至 ${s.end}${s.owner?' · '+s.owner:''}）"></i>`;
   }).join('');

   const subRows=expanded?`<div class="pl-sub-wrap">${sum.steps.map(s=>`<div class="pl-m-row pl-m-sub" data-phase="${s.status}">
     <div class="pl-m-info pl-m-sub-info">
      <label class="pl-check-wrap"><input type="checkbox" data-quick-done data-pid="${esc(p.id)}" data-sid="${esc(s.id)}" ${s.done?'checked':''} aria-label="完成 ${esc(s.name)}"><span><b>${esc(s.name)}</b><small>${formatShortDate(dayNum(s.start))}${s.start===s.end?'':' – '+formatShortDate(dayNum(s.end))}${s.owner?' · '+esc(s.owner):''}</small></span></label>
      <em>${s.status}</em>
     </div>
     <div class="pl-track"><i class="pl-sub-bar" title="${esc(s.name)} · ${s.start} 至 ${s.end}" style="left:${(dayNum(s.start)-a)*100/span}%;width:${Math.max(1,(dayNum(s.end)-dayNum(s.start)+1)*100/span)}%"></i></div>
    </div>`).join('')}
    <div class="pl-sub-foot">
     <button type="button" data-open-detail="${esc(p.id)}">单项目大图</button>
     <button type="button" data-edit-id="${esc(p.id)}">编辑排期</button>
     <button type="button" data-dup-id="${esc(p.id)}">复用为新项目</button>
     <button type="button" data-ics-id="${esc(p.id)}">导出日历</button>
    </div></div>`:'';

   return `<div class="pl-m-group${expanded?' is-open':''}">
    <div class="pl-m-row pl-m-proj" data-tone="${sum.urgencyTone}">
     <div class="pl-m-info">
      <button type="button" class="pl-exp-btn" data-toggle-expand="${esc(p.id)}" aria-expanded="${expanded}" title="${expanded?'收起节点':'展开查看全部节点'}">${expanded?'▾':'▸'}</button>
      <div class="pl-m-meta">
       <div class="pl-m-name-line">
        <button type="button" class="pl-m-name" data-open-detail="${esc(p.id)}" title="${esc(p.name)}">${esc(p.name)}</button>
        <span class="pl-pill pl-pill-${sum.urgencyTone}">${esc(sum.urgencyLabel)}</span>
       </div>
       <div class="pl-m-subline">
        <span>${esc(categoryOf(p))}</span>
        <span>出货 <b>${sum.ship.slice(5)}</b>（${shipDayText(sum.shipDays)}）</span>
        <span>${sum.doneCount}/${sum.totalCount}</span>
       </div>
       <div class="pl-mini-prog"><i style="width:${sum.pct}%"></i></div>
      </div>
      <button type="button" class="pl-m-edit-icon" data-edit-id="${esc(p.id)}" title="编辑排期">编辑</button>
     </div>
     <div class="pl-track pl-m-track" data-toggle-expand="${esc(p.id)}" title="点击展开/收起「${esc(p.name)}」的全部节点">
      <span class="pl-rail" style="left:${railLeft}%;width:${railWidth}%"></span>
      ${segments}
      <span class="pl-ship-mark" style="left:${shipPos}%" title="计划出货日：${sum.ship}（${shipDayText(sum.shipDays)}）">◆</span>
     </div>
    </div>
    ${subRows}
   </div>`;
  }).join('');

  return `<section class="pl-master-card" aria-label="多项目总览时间轴">
   <div class="pl-title">
    <b>多项目总览时间轴 <small class="pl-tip">（共 ${visible.length} 个项目对齐同一日历 · 点击左侧 ▸ 或条形可原地展开全部节点并直接勾选完成）</small></b>
    <div class="pl-master-ops">
     <button type="button" data-expand-all>${visible.every(s=>expandedIds.has(s.project.id))?'全部收起':'全部展开节点'}</button>
    </div>
   </div>
   <div class="pl-scroll" tabindex="0">
    <div class="pl-m-grid">
     <div class="pl-m-row pl-axis">
      <div class="pl-m-info">项目 / 出货日 / 紧迫度</div>
      <div class="pl-track">${ticks.map(n=>`<span style="left:${pos(n)}%">${formatShortDate(n)}</span>`).join('')}</div>
     </div>
     <div class="pl-m-body">
      ${rowsHtml}
      <div class="pl-m-lines">${ticks.map(n=>`<i style="left:${pos(n)}%"></i>`).join('')}${showNow?`<i class="pl-now" style="left:${pos(nowN)}%" title="今天 ${now}"></i>`:''}</div>
     </div>
    </div>
   </div>
   <div class="pl-key pl-key-master">
    <span class="pl-k-dot is-overdue">逾期</span>
    <span class="pl-k-dot is-today">今日/近期</span>
    <span class="pl-k-dot is-active">进行中</span>
    <span class="pl-k-dot is-done">已完成</span>
    <span class="pl-k-ship">◆ 计划出货日</span>
    <span class="pl-k-now">今天 ${now}</span>
   </div>
  </section>`;
 }

 function boardViewHtml(visible){
  if(!visible.length)return `<div class="pl-empty-card"><p>当前筛选条件下没有项目。</p><button class="primary" data-new>＋ 新建第一个出货排期</button></div>`;
  return `<section class="pl-board" aria-label="项目卡片看板">
   ${visible.map(sum=>{
    const p=sum.project,next=sum.nextStep;
    const dots=sum.steps.map(s=>`<i data-phase="${s.status}" title="${esc(s.name)} · ${s.status}（${s.end}）"></i>`).join('');
    return `<article class="pl-card" data-tone="${sum.urgencyTone}">
     <div class="pl-card-top">
      <span class="pl-pill pl-pill-${sum.urgencyTone}">${esc(sum.urgencyLabel)}</span>
      <span class="pl-cat-tag">${esc(categoryOf(p))}</span>
     </div>
     <h3 class="pl-card-title" data-open-detail="${esc(p.id)}">${esc(p.name)}</h3>
     <div class="pl-card-ship">
      <div><small>计划出货日</small><strong>${sum.ship}</strong></div>
      <span class="pl-card-days${sum.shipDays<=7&&!sum.allDone?' is-hot':''}">${shipDayText(sum.shipDays)}</span>
     </div>
     <div class="pl-card-prog">
      <div class="pl-card-prog-head"><span>完成进度</span><b>${sum.doneCount} / ${sum.totalCount}（${sum.pct}%）</b></div>
      <div class="pl-step-dots" aria-hidden="true">${dots}</div>
     </div>
     ${next?`<div class="pl-card-next" data-phase="${next.status}">
      <div class="pl-card-next-copy">
       <small>${next.status} · ${next.end}（${relDayText(next.daysLeft)}）</small>
       <b>${esc(next.name)}${next.owner?` · ${esc(next.owner)}`:''}</b>
      </div>
      <button type="button" class="pl-quick-btn" data-quick-done-btn data-pid="${esc(p.id)}" data-sid="${esc(next.id)}" title="一键标记此节点已完成">✓ 完成</button>
     </div>`:`<div class="pl-card-next is-all-done"><b>🎉 全部 ${sum.totalCount} 个节点已完成</b></div>`}
     <div class="pl-card-foot">
      <button type="button" data-open-detail="${esc(p.id)}">看时间轴</button>
      <button type="button" data-edit-id="${esc(p.id)}">编辑排期</button>
      <button type="button" data-dup-id="${esc(p.id)}">复用</button>
     </div>
    </article>`;
   }).join('')}
  </section>`;
 }

 function detailViewHtml(visible){
  if(!visible.length)return `<div class="pl-empty-card"><p>当前筛选条件下没有项目。</p><button class="primary" data-new>＋ 新建第一个出货排期</button></div>`;
  let cur=visible.find(s=>s.project.id===selectedId)||visible[0];
  selectedId=cur.project.id;
  const p=cur.project;
  return `<div class="pl-tabs" role="tablist" aria-label="切换项目">${visible.map(s=>`<button type="button" data-pick-id="${esc(s.project.id)}" aria-pressed="${s.project.id===selectedId}"><i class="pl-tab-dot is-${s.urgencyTone}" aria-hidden="true"></i><span>${esc(s.project.name)}</span><small>${s.ship.slice(5)}</small></button>`).join('')}</div>
  <div data-chart>
   <div class="mb-head">
    <h2>${esc(p.name)} <small class="mb-sub">${esc(categoryOf(p))}</small></h2>
    <div class="pl-actions">
     <button type="button" data-ics-id="${esc(p.id)}">导出日历</button>
     <button type="button" data-dup-id="${esc(p.id)}">套用此时间轴</button>
     <button type="button" class="primary" data-edit-id="${esc(p.id)}">编辑排期 →</button>
    </div>
   </div>
   ${singleTimelineHtml(p,true)}
   ${p.memo?`<div class="pl-memo-box"><small>项目备注</small><p>${esc(p.memo)}</p></div>`:''}
  </div>`;
 }

 function urgencyInboxHtml(allTasks,filteredProjects){
  const visibleIds=new Set(filteredProjects.map(s=>s.project.id));
  const list=allTasks.filter(t=>visibleIds.has(t.project.id));
  const over=list.filter(t=>t.tier===0),due=list.filter(t=>t.tier===1),soon=list.filter(t=>t.tier===2);
  const notifEnabled=readPref(NOTIF_KEY,'0')==='1'&&typeof Notification!=='undefined'&&Notification.permission==='granted';

  if(!list.length){
   return `<section class="pl-inbox is-clear">
    <div class="pl-inbox-head">
     <div class="pl-inbox-title"><strong>✨ 紧迫度提醒中心</strong><span>当前筛选范围内无逾期或近期紧急节点</span></div>
     <div class="pl-actions">
      ${guest?'':`<button type="button" data-toggle-notif class="${notifEnabled?'is-on':''}">${notifEnabled?'🔔 桌面提醒已开启':'🔕 开启桌面提醒'}</button>`}
      <button type="button" data-copy-brief>📋 复制今日播报</button>
     </div>
    </div>
   </section>`;
  }

  const maxShown=showAllAlerts?list.length:6;
  const shown=list.slice(0,maxShown);
  const renderRows=rows=>rows.map(s=>`<div class="pl-alert-row" data-tier="${s.tier}">
   <button type="button" class="pl-alert-main" data-open-detail="${esc(s.project.id)}">
    <span class="pl-tier-tag is-t${s.tier}">${s.tier===0?'🔴 逾期':s.tier===1?'🟠 今日截止':'🟡 近期提醒'}</span>
    <span class="pl-alert-name"><b>${esc(s.project.name)}</b> · ${esc(s.name)}${s.owner?` <small>（${esc(s.owner)}）</small>`:''}</span>
    <span class="pl-alert-when">${s.end} · <b>${relDayText(s.daysLeft)}</b></span>
   </button>
   <button type="button" class="pl-quick-btn" data-quick-done-btn data-pid="${esc(s.project.id)}" data-sid="${esc(s.id)}" title="一键完成此节点">✓ 完成</button>
  </div>`).join('');

  return `<section class="pl-inbox${over.length?' has-overdue':due.length?' has-today':' has-soon'}" aria-label="按紧迫度提醒中心">
   <div class="pl-inbox-head">
    <div class="pl-inbox-title">
     <strong>⚡ 紧迫度提醒中心</strong>
     <div class="pl-inbox-badges">
      ${over.length?`<span class="pl-tier-tag is-t0">🔴 逾期 ${over.length}</span>`:''}
      ${due.length?`<span class="pl-tier-tag is-t1">🟠 今日截止 ${due.length}</span>`:''}
      ${soon.length?`<span class="pl-tier-tag is-t2">🟡 近期提醒 ${soon.length}</span>`:''}
     </div>
    </div>
    <div class="pl-actions">
     ${guest?'':`<button type="button" data-toggle-notif class="${notifEnabled?'is-on':''}">${notifEnabled?'🔔 桌面提醒已开':'🔕 开启桌面提醒'}</button>`}
     <button type="button" data-copy-brief>📋 复制今日播报</button>
     <button type="button" data-collapse-alerts>${alertsCollapsed?'展开':'收起'}</button>
    </div>
   </div>
   ${alertsCollapsed?'':`<div class="pl-alert-list">${renderRows(shown)}</div>${list.length>6?`<div class="pl-alert-more"><button type="button" data-more-alerts>${showAllAlerts?'收起至前 6 条':`展开全部 ${list.length} 条紧迫提醒 ▾`}</button></div>`:''}`}
  </section>`;
 }

 function shell(label,body){
  dirty=false;
  const user=getActive()?.user||'';
  host.innerHTML=`<div class="mb-wrap">
   <div class="mb-head pl-page-head">
    <div><h2>${label}</h2><p class="mb-sub">${guest?'访客试算仅在本次窗口保留，关闭后清空。':esc(user)+' · 仅自己可见 · 上海时间（'+today()+'）'}</p></div>
    <div class="pl-actions">
     ${!inEdit?`<button type="button" class="primary" data-new>＋ 新建项目</button>`:''}
     <button type="button" data-close>${isPage?'← 返回工作台':'关闭'}</button>
    </div>
   </div>
   ${body}
   <p role="status" class="mb-msg"></p>
  </div>`;
  host.querySelector('[data-close]').onclick=()=>{if(okLeave()){dirty=false;if(isPage)location.href='./';else host.close()}};
 }

 function renderMain(){
  inEdit=false;
  const d=getDoc(),templates=d.templates||[];
  const allSums=sortSummaries(getSummaries());
  if(categoryFilter&&!allSums.some(s=>categoryOf(s.project)===categoryFilter))categoryFilter='';
  const allTasks=tasks();
  maybeNotifyBrowser(allTasks);

  const overCnt=allTasks.filter(t=>t.tier===0).length;
  const immCnt=allTasks.filter(t=>t.tier===1||t.tier===2).length;
  const ship7Cnt=allSums.filter(s=>!s.allDone&&s.shipDays<=7).length;
  const activeCnt=allSums.filter(s=>!s.allDone).length;
  const avgPct=allSums.length?Math.round(allSums.reduce((n,s)=>n+s.pct,0)/allSums.length):0;

  const visible=filterSummaries(allSums);
  const contentHtml=viewMode==='master'?masterTimelineHtml(visible):viewMode==='board'?boardViewHtml(visible):detailViewHtml(visible);

  shell(titleText,`
   <section class="pl-kpis" aria-label="紧迫度概览">
    <button type="button" class="pl-kpi is-overdue${urgencyFilter==='overdue'?' is-active':''}" data-uf="overdue">
     <small>🔴 已逾期节点</small><strong>${overCnt}</strong><span>${overCnt?'需立即跟进':'无逾期'}</span>
    </button>
    <button type="button" class="pl-kpi is-imminent${urgencyFilter==='imminent'?' is-active':''}" data-uf="imminent">
     <small>🟠 今日 / 近期紧急</small><strong>${immCnt}</strong><span>含今日截止与提醒期</span>
    </button>
    <button type="button" class="pl-kpi is-ship${urgencyFilter==='ship7'?' is-active':''}" data-uf="ship7">
     <small>🚢 7天内待出货</small><strong>${ship7Cnt}</strong><span>即将装柜 / 截单</span>
    </button>
    <button type="button" class="pl-kpi is-total${urgencyFilter==='all'?' is-active':''}" data-uf="all">
     <small>📦 进行中 / 总项目</small><strong>${activeCnt}<em> / ${allSums.length}</em></strong><span>平均进度 ${avgPct}%</span>
    </button>
   </section>

   ${urgencyInboxHtml(allTasks,visible)}

   <section class="pl-toolbar" aria-label="视图与筛选">
    <div class="pl-view-switch" role="tablist" aria-label="切换展示方式">
     <button type="button" data-view="master" aria-pressed="${viewMode==='master'}">总览时间轴</button>
     <button type="button" data-view="board" aria-pressed="${viewMode==='board'}">卡片看板</button>
     <button type="button" data-view="detail" aria-pressed="${viewMode==='detail'}">单项目详情</button>
    </div>
    <div class="pl-filter-group">
     <input type="search" data-search placeholder="搜项目、客户、节点或负责人…" value="${esc(searchQuery)}" aria-label="搜索排期项目">
     <select data-filter aria-label="筛选项目分类"><option value="">全部分类</option>${optionsHtml([...new Set(allSums.map(s=>categoryOf(s.project)))])}</select>
     <select data-sort aria-label="项目排序">
      <option value="urgency" ${sortMode==='urgency'?'selected':''}>按紧迫度优先</option>
      <option value="ship" ${sortMode==='ship'?'selected':''}>按出货日最近</option>
      <option value="progress" ${sortMode==='progress'?'selected':''}>按完成度从低到高</option>
     </select>
     ${allSums.length?`<button type="button" data-ics-all title="导出全部未完成项目到系统日历">导出全部日历</button>`:''}
    </div>
   </section>

   <div id="plMainView">${contentHtml}</div>

   ${guest?'':`<details class="pl-templates-fold" ${templates.length?'':'open'}><summary><b>我的模板（${templates.length}）</b><span>可一键套用固定客户/航线节点</span></summary>
    <div class="pl-actions pl-templates-body">${templates.length?`<select data-template aria-label="选择时间轴模板">${templates.map((t,i)=>`<option value="${i}">${esc(categoryOf(t))} · ${esc(t.name)}（${t.steps.length} 个节点）</option>`).join('')}</select><button type="button" data-use>套用模板新建</button><button type="button" data-drop>删除模板</button>`:'<span>编辑排期时勾选「同时保存为模板」，下次可直接套用。</span>'}</div>
   </details>`}

   ${guest?'':`<form id="mbNote"><label>私人便签<textarea rows="3" maxlength="20000" placeholder="自己的备忘，不进入团队资料或搜索">${esc(d.note||'')}</textarea></label><div class="pl-actions"><button type="submit">保存便签</button><span role="status" class="mb-sub"></span></div></form>`}
  `);

  // Bind controls
  const filterSel=host.querySelector('[data-filter]');
  if(filterSel){filterSel.value=categoryFilter;filterSel.onchange=()=>{categoryFilter=filterSel.value;renderMain()}}
  const sortSel=host.querySelector('[data-sort]');
  if(sortSel)sortSel.onchange=()=>{sortMode=sortSel.value;writePref(SORT_KEY,sortMode);renderMain()};

  const searchInp=host.querySelector('[data-search]');
  if(searchInp){
   searchInp.addEventListener('compositionstart',()=>{composing=true});
   searchInp.addEventListener('compositionend',()=>{composing=false;searchQuery=searchInp.value;clearTimeout(searchTimer);searchTimer=setTimeout(refreshViewOnly,140)});
   searchInp.addEventListener('input',()=>{if(composing)return;searchQuery=searchInp.value;clearTimeout(searchTimer);searchTimer=setTimeout(refreshViewOnly,140)});
  }

  host.querySelectorAll('[data-uf]').forEach(b=>b.onclick=()=>{
   const next=b.dataset.uf;
   urgencyFilter=(urgencyFilter===next&&next!=='all')?'all':next;
   renderMain();
  });
  host.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
   viewMode=b.dataset.view;writePref(VIEW_KEY,viewMode);renderMain();
  });
  host.querySelectorAll('[data-new]').forEach(b=>b.onclick=()=>{if(okLeave())renderEdit()});
  const icsAll=host.querySelector('[data-ics-all]');
  if(icsAll)icsAll.onclick=()=>{
   const activeProjs=(getDoc().projects||[]).filter(p=>p.steps.some(s=>!s.done));
   if(!activeProjs.length)return showToast('所有项目节点都已完成');
   download(activeProjs);showToast(`已导出 ${activeProjs.length} 个项目的日历提醒 (.ics)`);
  };
  const notifBtn=host.querySelector('[data-toggle-notif]');
  if(notifBtn)notifBtn.onclick=()=>toggleBrowserNotif();
  const briefBtn=host.querySelector('[data-copy-brief]');
  if(briefBtn)briefBtn.onclick=()=>copyDailyBriefing(allSums,allTasks);
  const colBtn=host.querySelector('[data-collapse-alerts]');
  if(colBtn)colBtn.onclick=()=>{alertsCollapsed=!alertsCollapsed;renderMain()};
  const moreBtn=host.querySelector('[data-more-alerts]');
  if(moreBtn)moreBtn.onclick=()=>{showAllAlerts=!showAllAlerts;renderMain()};

  const tplSel=host.querySelector('[data-template]');
  if(tplSel){
   host.querySelector('[data-use]').onclick=()=>{if(okLeave())renderEdit(templates[+tplSel.value],true)};
   host.querySelector('[data-drop]').onclick=()=>{
    const t=templates[+tplSel.value];
    if(okLeave()&&confirm('删除模板「'+t.name+'」？已有项目不受影响。')){
     const cur=getDoc();
     commit({...cur,templates:templates.filter(x=>x.id!==t.id)},renderMain);
    }
   };
  }
  const note=host.querySelector('#mbNote');
  if(note){
   note.oninput=()=>{dirty=true;note.querySelector('span').textContent='未保存'};
   note.onsubmit=e=>{e.preventDefault();commit({...getDoc(),note:note.querySelector('textarea').value},()=>{note.querySelector('span').textContent='已保存';showToast('便签已保存')})};
  }

  bindDynamicArea();
 }

 function refreshViewOnly(){
  const slot=host.querySelector('#plMainView');
  if(!slot)return renderMain();
  const visible=filterSummaries(sortSummaries(getSummaries()));
  slot.innerHTML=viewMode==='master'?masterTimelineHtml(visible):viewMode==='board'?boardViewHtml(visible):detailViewHtml(visible);
  bindDynamicArea();
 }

 function bindDynamicArea(){
  const findProj=id=>(getDoc().projects||[]).find(p=>p.id===id);
  host.querySelectorAll('[data-open-detail]').forEach(b=>b.onclick=()=>{
   if(!okLeave())return;
   selectedId=b.dataset.openDetail;viewMode='detail';writePref(VIEW_KEY,'detail');renderMain();
  });
  host.querySelectorAll('[data-pick-id]').forEach(b=>b.onclick=()=>{
   selectedId=b.dataset.pickId;refreshViewOnly();
  });
  host.querySelectorAll('[data-edit-id]').forEach(b=>b.onclick=()=>{
   const p=findProj(b.dataset.editId);if(p&&okLeave())renderEdit(p,false);
  });
  host.querySelectorAll('[data-dup-id]').forEach(b=>b.onclick=()=>{
   const p=findProj(b.dataset.dupId);if(p&&okLeave())renderEdit(p,true);
  });
  host.querySelectorAll('[data-ics-id]').forEach(b=>b.onclick=()=>{
   const p=findProj(b.dataset.icsId);
   if(!p)return;
   if(p.steps.every(s=>s.done))return showToast('该项目节点已全部完成');
   download(p);showToast('已导出日历文件：'+p.name+'.ics');
  });
  host.querySelectorAll('[data-toggle-expand]').forEach(el=>el.onclick=e=>{
   if(e.target.closest('button:not([data-toggle-expand]),input,label'))return;
   const pid=el.dataset.toggleExpand;
   if(expandedIds.has(pid))expandedIds.delete(pid);else expandedIds.add(pid);
   refreshViewOnly();
  });
  const expAll=host.querySelector('[data-expand-all]');
  if(expAll)expAll.onclick=()=>{
   const visible=filterSummaries(sortSummaries(getSummaries()));
   const allOpen=visible.every(s=>expandedIds.has(s.project.id));
   if(allOpen)visible.forEach(s=>expandedIds.delete(s.project.id));
   else visible.forEach(s=>expandedIds.add(s.project.id));
   refreshViewOnly();
  };
  host.querySelectorAll('[data-quick-done]').forEach(cb=>cb.onchange=e=>{
   e.stopPropagation();
   void toggleStepDone(cb.dataset.pid,cb.dataset.sid,cb.checked);
  });
  host.querySelectorAll('[data-quick-done-btn]').forEach(btn=>btn.onclick=e=>{
   e.stopPropagation();
   void toggleStepDone(btn.dataset.pid,btn.dataset.sid,true);
  });
  host.querySelectorAll('#plMainView [data-new]').forEach(b=>b.onclick=()=>{if(okLeave())renderEdit()});
 }

 function renderEdit(source,duplicate=false){
  inEdit=true;
  let p=source?structuredClone(source):{id:crypto.randomUUID(),name:'',ship:shift(today(),45),start:today(),lead:45,week:false,auto:false,steps:defaults(),memo:''};
  if(!source)p.category=categoryFilter;
  if(duplicate){
   p=asTemplate(source,'');p.memo='';p.start=today();p.ship=shift(p.start,p.lead,p.week);
   p.steps.forEach(s=>{s.id=crypto.randomUUID();s.done=false});
   dirty=true;
  }
  const exists=source&&!duplicate;
  const row=s=>`<tr><td><input type="checkbox" aria-label="完成" data-field="done" ${s.done?'checked':''}></td><td><input aria-label="节点" required maxlength="80" data-field="name" value="${esc(s.name)}"></td><td><input aria-label="负责人" maxlength="40" data-field="owner" value="${esc(s.owner)}"></td>${['from','to','notice'].map((k,j)=>`<td><input type="number" aria-label="${['开始提前','截止提前','提醒提前'][j]}" required min="${j===2?0:-3650}" max="3650" data-field="${k}" value="${s[k]}"></td>`).join('')}<td data-period></td><td data-status></td><td><button type="button" data-remove aria-label="移除节点">×</button></td></tr>`;
  shell(exists?'编辑项目排期':'新建出货排期',`<form id="mbProject">
   <div class="mb-head mb-bar"><button type="button" data-back>← 返回排期总览</button><button class="primary" type="submit">${guest?'保留本次试算':'保存项目'}</button></div>
   <div class="mb-fields">
    <label>项目 / 客户 / 订单<input name="project" required maxlength="100" value="${esc(p.name)}" placeholder="例如：IODATA · WR3000 5K"></label>
    <label>项目分类<input name="category" maxlength="40" list="pl-categories" value="${esc(p.category||'')}" placeholder="输入或选择，如日本海运、欧洲空运"><datalist id="pl-categories">${optionsHtml(categories())}</datalist></label>
    <label>计算方式<select name="mode"><option>按出货日倒排</option><option ${p.auto?'selected':''}>下单日 + 交期</option></select></label>
    <label>天数口径<select name="unit"><option>自然日</option><option ${p.week?'selected':''}>工作日（周一至五）</option></select></label>
    <label data-auto>下单日<input type="date" name="start" value="${p.start}"></label>
    <label data-auto>交期（天）<input type="number" name="lead" min="0" max="3650" value="${p.lead}"></label>
    <label>出货日<input type="date" name="ship" required value="${p.ship}"></label>
   </div>
   <p class="mb-sub">下单当天为第 0 天，工作日不扣法定假期。提前 14 至 10 天表示出货前第 14 天开始、第 10 天截止，负数表示出货后。提醒从节点开始日往前算。</p>
   ${guest?'':`<div class="pl-actions pl-templates"><label><input type="checkbox" name="keepTemplate"> 同时保存为模板</label><input name="templateName" hidden maxlength="60" aria-label="模板名称" placeholder="模板名称，如日本海运"><span>保留节点、负责人、提前天数和提醒规则，下次套用自动重算日期。</span></div>`}
   <div data-preview></div>
   <h3>调整节点</h3>
   <div class="mb-table"><table><thead><tr>${['完成','项目节点','负责人','开始提前','截止提前','提醒提前','计划日期 / 提醒日','状态',''].map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${p.steps.map(row).join('')}</tbody></table></div>
   <div class="mb-buttons"><button type="button" data-add>＋ 加节点</button><button type="button" data-cal>导出日历提醒</button>${exists?'<button type="button" data-dup>复用为新项目</button><button type="button" data-del>删除项目</button>':''}</div>
   <p class="mb-sub">工作台打开时按紧迫度自动提醒。需手机离线提醒可导入日历（北京时间 09:00 触发），日程变更后请重新导入。</p>
   <label>项目备注<textarea name="memo" rows="2" maxlength="4000">${esc(p.memo||'')}</textarea></label>
  </form>`);
  const f=host.querySelector('#mbProject'),body=f.querySelector('tbody'),fields=f.elements;
  if(fields.keepTemplate)fields.keepTemplate.onchange=()=>{
   fields.templateName.hidden=!fields.keepTemplate.checked;
   fields.templateName.required=fields.keepTemplate.checked;
   if(fields.keepTemplate.checked)fields.templateName.focus();
  };
  function readForm(){
   const rows=[...body.rows];
   p.category=fields.category.value.trim();p.name=fields.project.value.trim();p.memo=fields.memo.value;
   p.auto=!!fields.mode.selectedIndex;p.week=!!fields.unit.selectedIndex;
   f.querySelectorAll('[data-auto]').forEach(l=>{l.hidden=!p.auto;l.firstElementChild.disabled=!p.auto;l.firstElementChild.required=p.auto});
   fields.ship.readOnly=p.auto;
   p.start=fields.start.value;p.lead=fields.lead.valueAsNumber;
   p.steps=rows.map(tr=>{
    const s={id:tr.dataset.key};
    tr.querySelectorAll('[data-field]').forEach(c=>s[c.dataset.field]=c.type==='number'?c.valueAsNumber:c.type==='checkbox'?c.checked:c.value.trim());
    return s;
   });
   if(p.auto)fields.ship.value=shift(p.start,p.lead,p.week);
   p.ship=fields.ship.value;
   if(!/^\d{4}-\d{2}-\d{2}$/.test(p.ship)||!rows.length)throw Error('请填写出货日并至少保留一个节点');
   for(const s of schedule(p)){
    const tr=rows[s.i];
    tr.querySelector('[data-period]').innerHTML=`${s.start}${s.start===s.end?'':' 至 '+s.end}<small>提醒 ${s.alert}</small>`;
    tr.querySelector('[data-status]').textContent=s.status;
    tr.dataset.state=s.status;
   }
  }
  function calc(){
   setErr('');
   try{readForm();f.querySelector('[data-preview]').innerHTML=singleTimelineHtml(p,false);return true}
   catch(e){f.querySelector('[data-preview]').textContent=e.message;body.querySelectorAll('[data-status],[data-period]').forEach(td=>td.textContent='—');setErr(e.message);return false}
  }
  [...body.rows].forEach((tr,i)=>tr.dataset.key=p.steps[i].id);
  f.oninput=()=>{dirty=true;calc()};
  f.onchange=()=>{dirty=true;calc()};
  body.onclick=e=>{if(e.target.matches('[data-remove]')){e.target.closest('tr').remove();dirty=true;calc()}};
  f.querySelector('[data-add]').onclick=()=>{
   body.insertAdjacentHTML('beforeend',row({name:'',owner:'',from:0,to:0,notice:1,done:false}));
   body.lastElementChild.dataset.key=crypto.randomUUID();
   body.lastElementChild.querySelector('[data-field=name]').focus();
   dirty=true;calc();
  };
  f.querySelector('[data-back]').onclick=()=>{if(okLeave())renderMain()};
  const valid=()=>{
   if(!f.reportValidity())return false;
   if(!calc()){setErr(host.querySelector('.mb-msg').textContent);return false}
   if(!p.name||p.steps.some(s=>!s.name)){setErr('请输入项目名和节点名');return false}
   return true;
  };
  f.querySelector('[data-cal]').onclick=()=>{if(valid()){if(p.steps.every(s=>s.done))return setErr('当前项目已全部完成');download(p)}};
  if(exists){
   f.querySelector('[data-dup]').onclick=()=>{if(okLeave())renderEdit(source,true)};
   f.querySelector('[data-del]').onclick=()=>{
    if(confirm('确定删除这个项目和所有节点？')){
     const cur=getDoc();
     commit({...cur,projects:(cur.projects||[]).filter(x=>x.id!==p.id)},()=>{showToast('项目已删除');renderMain()});
    }
   };
  }
  f.onsubmit=e=>{
   e.preventDefault();if(!valid())return;
   const cur=getDoc();
   const next={...cur,projects:exists?(cur.projects||[]).map(x=>x.id===p.id?p:x):[p,...(cur.projects||[])]};
   if(fields.keepTemplate?.checked){
    const name=fields.templateName.value.trim();
    if(!name)return setErr('请填写模板名称');
    const t=asTemplate(p,name),templates=cur.templates||[];
    const existing=templates.find(x=>x.name===name&&categoryOf(x)===categoryOf(t));
    if(existing&&!confirm('更新同分类下的同名模板？已有项目不受影响。'))return;
    next.templates=[t,...templates.filter(x=>x!==existing)];
   }
   commit(next,()=>{
    selectedId=p.id;
    if(categoryFilter)categoryFilter=categoryOf(p);
    showToast(exists?'排期已保存':'已新建项目：'+p.name);
    renderMain();
   });
  };
  calc();
 }

 onSync(()=>{if(!inEdit&&!dirty)renderMain()});
 renderMain();
 if(!isPage)host.showModal();
}

window.ODMShipment={mount};

const host=document.getElementById('planner');
if(host){
 window.opener=null;
 const show=guest=>mount(host,guest);
 window.ODMMember.restore(()=>show(false),()=>show(true)).then(ok=>{
  if(!ok)window.ODMMember.login(host,()=>show(false),()=>show(true));
 });
}
})();
