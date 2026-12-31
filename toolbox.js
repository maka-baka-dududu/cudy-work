(() => {
'use strict';
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels = ['智能装柜','单据核对','产品选型','待开发','汇率换算','AI 翻译'];
function layout(W,H,w,h) {
  let best=[];
  for(const swap of [false,true]){
    const [X,Y]=swap?[H,W]:[W,H];
    for(let i=0;i<=Math.floor(Y/h);i++){
      const j=Math.floor((Y-i*h)/w);
      const count=i*Math.floor(X/w)+j*Math.floor(X/h);
      if(count<=best.length) continue;
      if(count>1000) throw Error('单层箱数过多，请检查尺寸单位。');
      best=[];
      for(let r=0;r<i+j;r++){
        const [a,b,y]=r<i?[w,h,r*h]:[h,w,i*h+(r-i)*w];
        for(let x=0;x+a<=X;x+=a) best.push(swap?[y,x,b,a]:[x,y,a,b]);
      }
    }
  }
  return best;
}
function loadPlan(v){
  const {qty,pcs,w,h,z,W,H,base,cap,limit,kg,tare}=v;
  if(![qty,pcs,w,h,z,W,H,base,cap,limit].every(n=>Number.isSafeInteger(n)&&n>0) ||
    Math.max(W,H,w,h,z,base,limit)>20000 || qty>1e9 || cap>20000 || pcs>1e6 ||
    ![kg,tare].every(n=>Number.isFinite(n)&&n>=0&&n<100000)) throw Error('请检查数量、重量和尺寸，长度用正整数毫米。');
  const boxes=layout(W,H,w,h), n=boxes.length, layers=Math.min(cap,Math.floor((limit-base)/z));
  if(!n || layers<1) throw Error('当前板面或限高放不下一箱，请检查尺寸。');
  const total=Math.ceil(qty/pcs), per=n*layers, full=Math.floor(total/per), rest=total%per;
  const tail=Math.ceil(rest/n), count=full+Number(!!rest), height=base+layers*z, last=base+tail*z;
  const cbm=W*H*(full*height+(rest?last:0))/1e9;
  const weight=kg&&tare?kg*total+tare*count:0;
  const summary=`${qty.toLocaleString('en-US')} 台 = ${total} 箱（${pcs} 台/箱）${qty%pcs?'，末箱 '+qty%pcs+' 台':''}
栈板尺寸 ${W} × ${H} mm，空板高 ${base} mm
每层 ${n} 箱${full?`，满板 ${layers} 层，每板 ${per} 箱，含板高 ${height} mm，共 ${full} 板`:''}${rest?`\n尾板 ${rest} 箱，堆 ${tail} 层，含板高 ${last} mm，共 1 板`:''}
合计 ${count} 板，带板约 ${cbm.toFixed(2)} CBM${weight?'，估算毛重 '+weight.toFixed(1)+' kg':''}`;
  return {boxes,summary,cbm,n,full,rest,layers,tail};
}
// Example fleet dimensions (mm) and payloads (kg). Individual equipment varies.
const fleet=[
  ['20GP',5900,2352,2395,2292,28130,'20-standard'],
  ['40GP',12032,2352,2395,2292,28750,'40-standard'],
  ['40HQ',12032,2350,2700,2597,28600,'40-standard-high-cube']
];
const customPresets=[
  ['45HQ',13556,2352,2698,2585,27600],
  ['4.2米厢货',4200,2100,2100,2050,4000],
  ['9.6米厢货',9600,2350,2400,2350,15000],
  ['LCL 拼箱',2000,1200,2200,2200,3000]
];
const orientOptions=[
  ['flat','正放','正放（仅水平旋转）'],
  ['any','自动最优','允许侧放 / 立放（自动最优）'],
  ['h_up','侧放','侧放（箱宽朝上）'],
  ['w_up','立放','立放（箱长朝上）']
];
function looseCandidates(w,h,z,mode){
  const all=[
    {bw:w,bh:h,bz:z,label:'正放'},
    {bw:w,bh:z,bz:h,label:'侧放(宽朝上)'},
    {bw:h,bh:z,bz:w,label:'立放(长朝上)'}
  ];
  const pick=mode==='h_up'?[all[1]]:mode==='w_up'?[all[2]]:mode==='any'?all:[all[0]];
  const seen=new Set();
  return pick.filter(o=>{
    const key=[Math.min(o.bw,o.bh),Math.max(o.bw,o.bh),o.bz].join('x');
    if(seen.has(key))return false;
    seen.add(key);return true;
  });
}
function orientSummary(mode){
  return (orientOptions.find(o=>o[0]===mode)||orientOptions[0])[2];
}
function orientPickerHtml(selected='any'){
  const val=orientOptions.some(o=>o[0]===selected)?selected:'flat';
  return `<div class="ot-orient-field"><span class="ot-field-title">摆放方向</span>
    <input type="hidden" name="looseOrient" value="${val}">
    <div class="ot-pills" role="group" aria-label="散装摆放方向">${orientOptions.map(([k,short,full])=>`<button type="button" data-orient="${k}" aria-pressed="${k===val}" title="${full}">${short}</button>`).join('')}</div>
  </div>`;
}
function wireOrientPicker(host,onChange){
  const hidden=host.querySelector('input[name="looseOrient"]');
  const btns=host.querySelectorAll('[data-orient]');
  btns.forEach(btn=>{
    btn.onclick=()=>{
      hidden.value=btn.dataset.orient;
      btns.forEach(b=>b.setAttribute('aria-pressed',b===btn));
      onChange();
    };
  });
}
function parseCustomSpec(raw){
  if(!raw||!raw.enabled)return {enabled:false,spec:null,error:''};
  const name=(raw.name||'').trim().slice(0,20)||'自定义柜';
  const L=+raw.L,B=+raw.B,Z=+raw.Z,doorRaw=+raw.door,payload=+raw.payload;
  for(const [field,label,n] of [['L','内长',L],['B','内宽',B],['Z','内高',Z]])if(!Number.isSafeInteger(n)||n<1||n>50000)
    return {enabled:true,spec:null,field,error:label+'须为 1 到 50000 的整数（mm）。'};
  if(!Number.isSafeInteger(doorRaw)||doorRaw<0||doorRaw>Z)
    return {enabled:true,spec:null,field:'door',error:'门高需为正整数且不能大于内高。'};
  if(!Number.isFinite(payload)||payload<0||payload>1000000)
    return {enabled:true,spec:null,field:'payload',error:'载重请填 0–1,000,000 kg（留空表示不限）。'};
  return {enabled:true,spec:[name,L,B,Z,doorRaw||Z,payload,''],error:''};
}
function customSpaceHtml(seed={}){
  return `<div class="ot-custom-pane">
    <div class="ot-presets"><span>一键套用</span>${customPresets.map((p,i)=>`<button type="button" data-preset="${i}">${esc(p[0])}</button>`).join('')}</div>
    <div class="ot-custom-box">
      <div class="ot-custom-grid">
        <label>空间名称<input type="text" data-c="name" maxlength="20" value="${esc(seed.name||'自定义柜')}" placeholder="如 45HQ / 厢货"></label>
        <label>内长 mm<input type="number" data-c="L" min="1" step="1" value="${esc(seed.L??13556)}" placeholder="必填"></label>
        <label>内宽 mm<input type="number" data-c="B" min="1" step="1" value="${esc(seed.B??2352)}" placeholder="必填"></label>
        <label>内高 mm<input type="number" data-c="Z" min="1" step="1" value="${esc(seed.Z??2698)}" placeholder="必填"></label>
        <label>门高 mm<input type="number" data-c="door" min="0" step="1" value="${esc(seed.door??2585)}" placeholder="留空同内高"></label>
        <label>载重 kg<input type="number" data-c="payload" min="0" step="any" value="${esc(seed.payload??27600)}" placeholder="留空不限"></label>
      </div>
      <small data-custom-msg class="ot-warn"></small>
    </div>
  </div>`;
}
function loadChoicesHtml(){
  return `<div class="ot-load-choices">
    <div class="ot-choice-set" role="group" aria-label="装柜方式">
      <h3><span>1</span>装柜方式</h3>
      <div class="ot-choice-buttons">
        <button type="button" data-loading="loose" aria-pressed="true">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 13h9v8H2zm11 0h9v8h-9zM7.5 3h9v8h-9zM12 3v3M6.5 13v3m11-3v3"/></svg>散货直装</button>
        <button type="button" data-loading="pallet" aria-pressed="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v11H4zM10 4v5h4V4M2 18h20M4 18v3m8-3v3m8-3v3"/></svg>带栈板</button>
      </div>
    </div>
    <div class="ot-choice-set" role="group" aria-label="柜型">
      <h3><span>2</span>柜型</h3>
      <div class="ot-choice-buttons">
        <button type="button" data-fleet="auto" aria-pressed="true">自动推荐</button>
        ${fleet.map(([code])=>`<button type="button" data-fleet="${code}" aria-pressed="false">${code}</button>`).join('')}
        <button type="button" data-fleet="custom" aria-pressed="false">自定义</button>
      </div>
    </div>
    <div data-choice-hint></div>
    <div data-custom-space hidden>${customSpaceHtml()}</div>
  </div>`;
}
function wireLoadChoices(root){
  const custom=root.querySelector('[data-custom-space]');
  const field=k=>custom.querySelector('[data-c="'+k+'"]');
  const modes=root.querySelectorAll('[data-loading]'),types=root.querySelectorAll('[data-fleet]');
  const state={loose:true,code:'auto',specs:fleet,error:'',input:null};
  function sync(notify=true){
    const {loose,code}=state;
    const mode=loose?'loose':'pallet';
    modes.forEach(b=>b.setAttribute('aria-pressed',b.dataset.loading===mode));
    types.forEach(b=>b.setAttribute('aria-pressed',b.dataset.fleet===code));
    custom.hidden=code!=='custom';
    state.specs=code==='auto'?fleet:fleet.filter(spec=>spec[0]===code);
    state.input=null;
    state.error='';
    if(!custom.hidden){
      const raw={enabled:true};
      for(const x of custom.querySelectorAll('[data-c]'))raw[x.dataset.c]=x.validity.badInput?NaN:x.value;
      const parsed=parseCustomSpec(raw);
      if(parsed.spec)state.specs=[parsed.spec];
      else{
        state.input=field(parsed.field);
        state.error=parsed.error;
      }
    }
    custom.querySelector('[data-custom-msg]').textContent=state.error;
    const spec=state.specs[0];
    const hint=root.querySelector('[data-choice-hint]');
    hint.hidden=!custom.hidden;
    hint.textContent=code==='auto'?'比较 20GP、40GP 和 40HQ，优先选柜数少的，同柜数优先首柜装箱多的方案，再选较小柜型。':
      spec?code+'　内尺寸 '+spec.slice(1,4).join(' × ')+' mm　·　门高 '+spec[4]+' mm　·　载重 '+mixNum(spec[5])+' kg':'';
    if(notify)root.dispatchEvent(new Event('loadchoice'));
  }
  modes.forEach(b=>b.onclick=()=>{
    if(b.getAttribute('aria-pressed')==='true')return;
    state.loose=b.dataset.loading==='loose';sync();
  });
  types.forEach(b=>b.onclick=()=>{
    if(state.code===b.dataset.fleet)return;
    state.code=b.dataset.fleet;sync();
  });
  custom.querySelectorAll('[data-preset]').forEach(btn=>btn.onclick=()=>{
    const values=customPresets[+btn.dataset.preset];
    ['name','L','B','Z','door','payload'].forEach((k,i)=>field(k).value=values[i]);
    sync();
  });
  custom.addEventListener('input',()=>sync());
  sync(false);
  return state;
}
function showLoadFields(host,loose){
  const mode=loose?'loose':'pallet';
  host.querySelectorAll('[data-ppane]').forEach(x=>x.hidden=x.dataset.ppane!==mode);
  for(const line of host.querySelectorAll('.ot-mix-row')){
    line.querySelector('[name=cap]').closest('label').hidden=loose;
    line.querySelector('[name=looseCap]').closest('label').hidden=!loose;
  }
}
// Total unoccupied share of the internal volume, including geometric gaps.
const defaultReserve=12.54;
function volumeLimit(L,B,Z,rate){
  return rate>0?Math.round(L*B*Z*(1-rate/100)):Infinity;
}
function reserveField(value=defaultReserve){
  return `<div class="ot-reserve"><label>装柜预留 %<input name="reserve" type="number" min="0" max="99.99" step="0.01" value="${esc(value)}" placeholder="0"></label>
    <small>按柜内总体积预留，已含摆放空隙。默认 ${defaultReserve}% 由一次 40HQ 实装估算，其他柜型可调整。填 0 仅按理论试排。</small></div>`;
}
function checkReserve(el,v){
  const x=el.querySelector('[name=reserve]');
  if(!Number.isFinite(v.reserve)||v.reserve<0||v.reserve>99.99||x.validity.stepMismatch)badField(x,'装柜预留请输入 0 到 99.99 之间的百分比，最多两位小数。');
}
function containerPlan(v,p,spec,loose){
  const [name,L,B,Z,door,payload,link]=spec;
  const total=Math.ceil(v.qty/v.pcs);
  const unit=loose?'箱':'板';
  const base={name,L,B,Z,door,payload,link,unit,loose,z:v.z};
  const fail=error=>({...base,error});
  const doorW=link?2340:B;
  if(!loose){
    if(!p)return fail('请检查板面和含板限高');
    const [w,h]=[v.W,v.H];
    const maxHeight=v.base+v.z*(p.full?p.layers:p.tail);
    if(maxHeight>door)return fail('含板高度超过门高，请降低限高');
    if(Math.min(w,h)>doorW)return fail('超过柜门宽度');
    let slots;
    try{slots=layout(L,B,w,h).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);}
    catch{return fail('单层位置过多，请检查尺寸');}
    if(!slots.length)return fail('底面尺寸超限');
    const weight=v.kg&&v.tare?v.kg*(p.full?p.n*p.layers:p.rest)+v.tare:0;
    const capacity=Math.min(slots.length,weight&&payload>0?Math.floor(payload/weight):Infinity);
    if(!capacity)return fail('单件超出载重');
    const units=p.full+Number(!!p.rest);
    const count=Math.ceil(units/capacity),last=units-(count-1)*capacity;
    return {...base,slots,layers:1,weight,capacity,units,count,last,tail:!!p.rest};
  }
  const candidates=looseCandidates(v.w,v.h,v.z,v.looseOrient);
  let best=null,firstError='';
  for(const o of candidates){
    if(o.bz>door){firstError ||= '单箱超过门高';continue;}
    if(Math.min(o.bw,o.bh)>doorW){firstError ||= '超过柜门宽度';continue;}
    const effLimit=v.looseLimit>0?Math.min(v.looseLimit,Z):Z;
    const maxByH=Math.floor(effLimit/o.bz);
    const layers=v.looseCap>0?Math.min(maxByH,v.looseCap):maxByH;
    if(layers<1){firstError ||= '散装限高不足一层';continue;}
    let slots;
    try{slots=layout(L,B,o.bw,o.bh).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);}
    catch{firstError ||= '单层位置过多，请检查尺寸';continue;}
    if(!slots.length){firstError ||= '底面尺寸超限';continue;}
    const byVol=slots.length*layers;
    const byWeight=v.kg&&payload>0?Math.floor(payload/v.kg):Infinity;
    const byReserve=Math.floor(volumeLimit(L,B,Z,v.reserve)/(v.w*v.h*v.z));
    if(!byReserve){firstError ||= '预留后不足一箱，请降低预留比例';continue;}
    const capacity=Math.min(byVol,byWeight,byReserve);
    if(!capacity){firstError ||= '单件超出载重';continue;}
    const limitTag=v.looseCap>0&&v.looseCap<maxByH?`限层 ${v.looseCap} 层`:v.looseLimit>0&&v.looseLimit<Z?`限高 ${v.looseLimit} mm`:'按柜内高';
    const cand={slots,layers,byVol,capacity,z:o.bz,bw:o.bw,bh:o.bh,orientLabel:o.label,limitTag};
    if(!best||cand.capacity>best.capacity||(cand.capacity===best.capacity&&(cand.byVol>best.byVol||(cand.byVol===best.byVol&&cand.orientLabel==='正放'&&best.orientLabel!=='正放')))){
      best=cand;
    }
  }
  if(!best)return fail(firstError||'底面尺寸超限');
  const count=Math.ceil(total/best.capacity),last=total-(count-1)*best.capacity;
  return {...base,theory:Math.min(best.byVol,v.kg&&payload>0?Math.floor(payload/v.kg):Infinity),z:best.z,bw:best.bw,bh:best.bh,orientLabel:best.orientLabel,limitTag:best.limitTag,slots:best.slots,layers:best.layers,weight:v.kg,capacity:best.capacity,units:total,count,last,tail:false};
}
function floorView(c,last){
  const {L,B,slots,capacity,units,count,loose,unit}=c;
  const amount=last?c.last:Math.min(capacity,units);
  const peak=Math.ceil(amount/slots.length);
  const span=Math.max(L,B);
  const stacks=[];
  const drawn=slots.map(([x,y,w,h],i)=>{
    const n=Math.max(0,Math.ceil((amount-i)/slots.length));
    if(n) stacks.push([x,w,n]);
    const end=c.tail&&(last||count===1)&&i===amount-1;
    const fill=!n?'#eff3f8':end?'#ffcb78':loose?(n===peak?'#a0e4dc':'#d2f3ed'):(w>h?'#bfd7ff':'#91baff');
    const label=loose?n:end?'尾':i+1;
    const size=Math.min(span*.024,Math.min(w,h)*.52,1.25*w/String(label).length);
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="white" stroke-width="${span*.0016}"/>${n?`<text x="${x+w/2}" y="${y+h/2}" text-anchor="middle" dominant-baseline="central" font-size="${size}" fill="#153958">${label}</text>`:''}`;
  }).join('');
  const profile=loose?`<svg class="ot-profile" style="--map-width:${55*L/c.Z}mm" viewBox="0 0 ${L} ${c.Z}" role="img" aria-label="散装侧视图"><rect width="${L}" height="${c.Z}" fill="#f5f8fb"/>
    ${stacks.sort((a,b)=>a[2]-b[2]).map(([x,w,n])=>`<rect x="${x}" y="${c.Z-n*c.z}" width="${w}" height="${n*c.z}" fill="#79cfc2" stroke="white" stroke-width="${span*.001}"/>`).join('')}
    ${Array.from({length:Math.min(peak-1,60)},(_,i)=>`<path d="M0 ${c.Z-(i+1)*c.z}H${L}" stroke="white" stroke-width="${span*.0015}"/>`).join('')}</svg>
    <small>侧视 · 柜顶余量 ${c.Z-peak*c.z} mm</small>`:'';
  const orientNote=loose&&c.orientLabel&&c.orientLabel!=='正放'?' · '+c.orientLabel:'';
  return `<div class="ot-floor"><div><b>${count===1?'本柜':last?'末柜':'首柜'} · ${amount} ${unit}</b><span>${loose?'实际 '+peak+' 层 · 高 '+peak*c.z+' mm'+orientNote:'整板单层摆放'}</span></div>
    ${mapAxis()}<div class="ot-zoom"><svg style="--map-width:${55*L/B}mm" viewBox="0 0 ${L} ${B}" role="img" aria-label="${esc(c.name)} ${amount}${unit}装柜俯视图，右侧柜门"><rect width="100%" height="100%" fill="#dce3ec"/>${drawn}</svg></div>
    <small>${loose?'数字为该位置的叠箱数':'数字为板号，橙色为尾板'}，灰色为空位</small>${profile}</div>`;
}
function cartonDescription(v){
  return '外箱 '+[v.w,v.h,v.z].join(' × ')+' mm'+(v.allowance?' · '+allowanceNote(v.allowance):'');
}
function factoryActions(label){
  return `<div class="ot-print-actions"><button type="button" data-pdf>导出 PDF · ${esc(label)}</button><small>在打印窗口选择“另存为 PDF”</small></div>`;
}
function mapAxis(){
  return '<div class="ot-axis"><b>左 · 柜头</b><span>俯视图　从柜头往柜门装 →</span><b>右 · 柜门</b></div>';
}
function factoryFile(plan,mode,summary,pages){
  const date=new Date().toLocaleDateString('zh-CN');
  const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>工厂装柜图 · ${esc(plan.name)}</title>
  <style>
  *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
  body{margin:0 auto;max-width:1000px;background:#eef2f7;font:15px/1.5 system-ui,sans-serif;color:#173152}
  section{padding:4%;background:white;margin:16px 0;overflow-wrap:anywhere}
  h1{font-size:1.6em;margin:0 0 6px;border-bottom:3px solid #205bb6;padding-bottom:8px}
  button{background:#1756b5;color:white;border:none;border-radius:8px;padding:12px 20px;margin:12px;cursor:pointer}
  header,footer,small{display:block;color:#405773;margin:6px 0}
  footer{border-top:1px solid #aac0d9;padding-top:6px}
  svg{display:block;width:100%;max-height:27vh;background:#e4eaf2;border:1px solid #8394ac;border-right:5px double #455772;margin:5px 0}
  .ot-floor span,.ot-code{margin:0 6px}.ot-code{padding:2px 5px}
  table{border-collapse:collapse;width:100%;font-size:.94em;margin:10px 0}td,th{padding:4px;border:1px solid #c6d2e1;text-align:center}thead,tfoot{background:#eaf1fb}
  tr,.ot-sheet,svg,footer{break-inside:avoid}
  @page{size:A4 portrait;margin:12mm}
  @media print{button{display:none}body{font-size:10pt;background:white}section{padding:0;margin:0}section+section{break-before:page}svg{max-height:65mm}}
  .ot-axis,.ot-key{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-weight:bold}
  .ot-axis b{background:#173152;color:white;padding:3px 10px}.ot-axis b:last-child{background:#924000}
  .ot-key{justify-content:flex-start;margin:6px 0}.ot-key span{padding:3px 8px;border-radius:4px}
  svg text{font-weight:700}svg{border-right:5px double #924000}
  p{margin:6px 0}.ot-floor{margin-top:10px}.ot-zoom{break-inside:avoid}
  @media print{body{font-size:10.5pt}svg{max-height:none;width:min(100%,var(--map-width));margin:5px auto}section{break-inside:auto}}
  </style><body>
  ${pages.map(({title,body})=>`<section><header>工厂装柜图　/　${mode}　/　${date}</header>
  <h1>${esc(plan.name)}　${title}</h1><b>${esc(summary)}</b>
  <p>柜内长 × 宽 × 高　${plan.L} × ${plan.B} × ${plan.Z} mm　门高 ${plan.door} mm</p>
  ${body}<footer>试排参考 · 装柜前请核对实测外箱、柜门间隙、承重、重心、堆码抗压和加固方案。</footer></section>`).join('')}<button onclick="window.print()">打印 / 另存为 PDF</button></body></html>`;
  const preview=window.open('','_blank');
  if(preview){
    preview.opener=null;
    preview.document.open();
    preview.document.write(html);
    preview.document.close();
    preview.focus();
    preview.print();
    return;
  }
  window.alert('浏览器阻止了打印窗口。将下载离线图，请打开后点击底部的打印按钮。');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  a.download='工厂装柜图-'+mode+'-'+plan.name.replace(/[^a-z0-9一-龥_-]/gi,'_')+'.html';
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function cabinet(el,v,p,activeFleet,loose){
  const total=Math.ceil(v.qty/v.pcs),boards=p?p.full+Number(!!p.rest):0;
  const cbm=loose?total*v.w*v.h*v.z/1e9:p.cbm;
  const mode=loose?'散货直装':'带栈板',auto=activeFleet.length>1;
  const plans=activeFleet.map(spec=>containerPlan(v,p,spec,loose));
  const best=plans.filter(c=>!c.error).sort((a,b)=>a.count-b.count||a.L*a.B*a.Z-b.L*b.B*b.Z)[0];
  const singleHost=el.closest('[data-single]');
  const diagrams=singleHost.querySelector('[data-diagrams]');
  const looseInfo=singleHost.querySelector('[data-loose-info]');
  const expanded=!diagrams.firstChild||!!diagrams.querySelector('details[open]');
  const notes=[cartonDescription(v),mode+' · '+mixNum(total)+' 箱 · '+cbm.toFixed(2)+' CBM'];
  if(loose)notes.push([v.looseLimit>0?`限高 ${v.looseLimit} mm`:'按柜内高',v.looseCap>0?`限层 ${v.looseCap} 层`:'不限层',orientSummary(v.looseOrient)].join(' · '));
  else notes.push(p.summary);
  const rows=plans.map(c=>{
    const name=esc(c.name)+(auto&&c===best?'<i class="ot-mini-tag">推荐</i>':'');
    if(c.error){
      notes.push(c.name+' · '+c.error);
      return `<tr><th scope="row">${name}</th><td colspan="3" class="ot-warn">${esc(c.error)}</td></tr>`;
    }
    const layers=loose?`每层 ${c.slots.length} 箱 × ${c.layers} 层（${c.orientLabel}） · `:'';
    notes.push(`${c.name} · ${layers}每柜 ${c.capacity} ${c.unit}，共 ${c.count} 柜，末柜 ${c.last} ${c.unit}`);
    return `<tr><th scope="row">${name}</th><td>${mixNum(c.capacity)} ${c.unit}</td><td>${mixNum(c.last)} ${c.unit}</td><td><b>${mixNum(c.count)} 柜</b></td></tr>`;
  }).join('');
  const weight=activeFleet[0][5]===0?'未设载重上限，请核对实际载重。':v.kg&&(loose||v.tare)?'已按填写的重量估算，出货前请核对实际载重。':v.kg?'未填空板重，暂未核算载重。':'未填箱重，暂未核算载重。';
  let remainder='';
  if(best&&loose){
    const model=singleHost.querySelector('input[type=search]').value.trim()||'A';
    const left=Math.max(0,total-best.capacity);
    const headline='首柜预计 '+mixNum(total-left)+' 箱 · '+(left?'剩余 '+mixNum(left)+' 箱':'全部装下');
    const detail=left?[model+'　'+mixNum(left)+' 箱 · '+mixNum(v.qty-best.capacity*v.pcs)+' 台']:[];
    const note='理论首柜 '+mixNum(Math.min(total,best.theory))+' 箱 · 预留 '+v.reserve+'% · 按当前排法估算';
    remainder=reserveSummary(headline,detail,note);
    notes.push(best.name+' · '+headline,...detail,note);
  }
  const amount=mixNum(total)+' 箱'+(loose?'':' · '+mixNum(boards)+' 板');
  el.innerHTML=`<div class="ot-actions"><h3>${mode} · 实时结果</h3><button data-copy-all>复制方案</button></div>
    ${best?`<div class="ot-outcome"><div><span>${auto?'推荐柜型':'指定柜型'}</span><strong>${esc(best.name)} × ${mixNum(best.count)} 柜</strong></div><div><span>${amount}</span><strong>${cbm.toFixed(2)} CBM</strong></div></div>`:''}
    ${remainder}<div data-counts>${reportTable('柜型装载量',['柜型','每柜最多','末柜','需用'],rows)}</div>
    <small>${weight}</small>`;
  if(loose&&best){
    const looseRows=plans.filter(c=>!c.error).map(c=>`<tr><th scope="row">${esc(c.name)}</th><td>${mixNum(c.slots.length)}</td><td>${c.layers}</td><td>${mixNum(c.layers*c.z)}</td><td>${esc(c.orientLabel)}</td></tr>`).join('');
    looseInfo.innerHTML=reportTable('散货堆放明细',['柜型','箱/层','层数','满高 mm','摆放'],looseRows)
      +`<small>${v.qty%v.pcs?'末箱 '+v.qty%v.pcs+' 台。':''}层数按可用高度估算，实际装箱数还受载重限制。</small>`;
  }
  diagrams.innerHTML=`<details class="ot-fold"><summary>${auto?'各柜型装柜图与 PDF 导出':'装柜图与 PDF 导出'}</summary>
    <small>多柜显示首柜和末柜，中间各柜按首柜摆放。</small>
    ${plans.map((c,i)=>`<div class="ot-cabinet"><div class="ot-actions"><b>${esc(c.name)}</b>${c.link?`<a href="https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/${c.link}.html" target="_blank" rel="noopener noreferrer">柜型参考 ↗</a>`:''}</div>
      <small>内尺寸 ${c.L} × ${c.B} × ${c.Z} mm · 门高 ${c.door} mm · ${c.payload?'载重 '+c.payload+' kg':'未设载重上限'}</small>
      ${c.error?`<div class="ot-warn">${esc(c.error)}</div>`:`<div class="ot-load"><b>${mode} · ${c.capacity} ${c.unit}/柜 · 需 ${c.count} 柜</b><div data-floor="${i}"></div><div data-plan="${i}">${factoryActions(c.name+' · '+c.count+' 柜')}</div></div>`}</div>`).join('')}</details>`;
  const fold=diagrams.querySelector('details');
  function draw(){
    if(!fold.open)return;
    fold.querySelectorAll('[data-floor]:empty').forEach(host=>{
      const c=plans[+host.dataset.floor];
      host.innerHTML=floorView(c,false)+(c.count>1?floorView(c,true):'');
    });
  }
  fold.ontoggle=draw;
  if(expanded){fold.open=true;draw();}
  diagrams.querySelectorAll('[data-plan]').forEach(group=>{
    const selected=plans[+group.dataset.plan];
    group.querySelector('[data-pdf]').onclick=()=>exportPlan(selected);
  });
  function exportPlan(selected){
    const model=singleHost.querySelector('input[type=search]').value.trim()||'A';
    const info=loose?'预留 '+v.reserve+'% · '+v.pcs+' 台/箱 · '+selected.orientLabel+(v.qty%v.pcs?' · 末箱 '+v.qty%v.pcs+' 台':''):p.summary;
    const pages=(selected.count>1?[false,true]:[false]).map(last=>({
      title:selected.count===1?'第 1 柜':last?'第 '+selected.count+' 柜（末柜）':selected.count===2?'第 1 柜':'第 1 至 '+(selected.count-1)+' 柜（每柜相同）',
      body:`<p>${esc(cartonDescription(v))} · ${esc(info)}</p>${floorView(selected,last)}<small>${weight}</small>`
    }));
    factoryFile(selected,mode,model+' · 整单 '+mixNum(v.qty)+' 台 · '+amount+' · '+selected.count+' 柜 · '+cbm.toFixed(2)+' CBM',pages);
  }
  el.querySelector('[data-copy-all]').onclick=e=>copy(e.currentTarget,[...notes,weight].join('\n'));
}
function sketch(v,p,side,frameHeight){
  let {W,H,z,base}=v;
  const count=p.full?p.layers:p.tail;
  const shapes=[];
  if(!side || p.n*count>3000){
    p.boxes.slice(0,p.full?p.n:p.rest).forEach(([x,y,w,h],i)=>shapes.push(`<rect x="${x+2}" y="${y+2}" width="${Math.max(1,w-4)}" height="${Math.max(1,h-4)}" rx="9" fill="${w===v.w?'#c8dcff':'#a0e4dc'}" stroke="#fff"/><text x="${x+w/2}" y="${y+h/2}" font-size="${Math.min(w,h)/4}" text-anchor="middle" dominant-baseline="middle" fill="#153968">${i+1}</text>`));
    return `<svg viewBox="0 0 ${W} ${H}" aria-label="单层俯视图"><rect width="100%" height="100%" fill="#e3e8ef"/>${shapes.join('')}</svg>`;
  }
  const frame=frameHeight??z*count;
  const point=(x,y,h)=>[x-y,(x+y)*.44-h].join(',');
  function box(x,y,w,d,b,t,colors){
    const face=(pts,j)=>shapes.push(`<polygon points="${pts.join(' ')}" fill="${colors[j]}" stroke="white" stroke-width="2"/>`);
    const xy=[[x,y],[x+w,y],[x+w,y+d],[x,y+d]], top=xy.map(([a,c])=>point(a,c,b+t)), bot=xy.map(([a,c])=>point(a,c,b));
    face(top,0);
    for(let i=1;i<=2;i++) face([top[i],top[i+1],bot[i+1],bot[i]],i);
  }
  box(0,0,W,H,-base,base,['#eddcbf','#ba9766','#d8b483']);
  const ordered=p.boxes.map((b,i)=>[...b,i]).sort((a,b)=>a[0]+a[1]-b[0]-b[1]);
  for(let k=0;k<count;k++) for(const [x,y,w,d,i] of ordered){
    if(!p.full && k*p.n+i>=p.rest) continue;
    box(x,y,w,d,k*z,z,w===v.w?['#d2e4ff','#6996e3','#9abffa']:['#c5f4ee','#44a59e','#84d3c7']);
  }
  return `<svg viewBox="${-H-10} ${-frame-10} ${W+H+20} ${(W+H)*.44+base+frame+20}" aria-label="堆码示意图">${shapes.join('')}</svg>`;
}
function pack(p){
  const rows=(p.specs||[]).flatMap(s=>s.rows);
  const get=k=>rows.filter(r=>r[0]===k).map(r=>r[1]).join(' ');
  const dims=[...get('Carton Dimension').matchAll(/([\d.]+)\s*[×x]\s*([\d.]+)\s*[×x]\s*([\d.]+)\s*(mm|cm)/gi)];
  const units=get('Units per Carton').trim();
  if(dims.length!==1||!/^\d+$/.test(units))return null;
  const d=dims[0];
  return [units,...d.slice(1,4).map(n=>Math.ceil(+n*(d[4].toLowerCase()==='cm'?10:1)-1e-7))];
}
function measured(v,plan,side,tail,referenceHeight=plan.layers*v.z){
  const p=tail?{...plan,full:0}:plan;
  const count=p.full?p.layers:p.tail;
  const boxes=p.boxes.slice(0,p.full?p.n:p.rest);
  const L=Math.max(...boxes.map(([x,,a])=>x+a)),B=Math.max(...boxes.map(([,y,,b])=>y+b));
  const {W,H,base,z}=v, h=count*z, total=base+h;
  const frameHeight=Math.max(h,referenceHeight);
  const iso=side && Math.ceil(frameHeight/z)*p.n<=3000;
  const ink='#2456ae',green='#08766f';
  function dim(x,y,len,label,color,angle=0,offset=-7){
    return `<g transform="translate(${x} ${y}) rotate(${angle})" fill="${color}"><path d="M0 -5v10M0 0H${len}M${len} -5v10" fill="none" stroke="currentColor" color="${color}" stroke-width="1.3"/><text x="${len/2}" y="${offset}" text-anchor="middle" font-size="14" font-weight="600">${label}</text></g>`;
  }
  const a=iso?W+H+20:W,b=iso?(W+H)*.44+base+frameHeight+20:H;
  const scale=Math.min(280/a,205/b);
  const x=(440-a*scale)/2,y=(288-b*scale)/2;
  const drawing=sketch(v,p,iso,frameHeight).replace('<svg ',`<svg x="${x}" y="${y}" width="${a*scale}" height="${b*scale}" `);
  let marks;
  if(!iso){
    marks=dim(x,y-12,L*scale,'货长 '+L,green)+dim(x+W*scale+13,y+B*scale,B*scale,'货宽 '+B,green,-90,18)
      +dim(x,y+H*scale+12,W*scale,'板长 '+W,ink,0,18)+dim(x-12,y+H*scale,H*scale,'板宽 '+H,ink,-90);
  }else{
    const bottom=y+(10+frameHeight+base)*scale,top=bottom-total*scale,origin=x+(H+10)*scale;
    const left=x-14,right=x+a*scale+14;
    marks=`<path d="M${left} ${top}H${right}M${left} ${bottom}H${origin}M${origin} ${top+h*scale}H${right}" fill="none" stroke="#8295ad" stroke-dasharray="4 4"/>`
      +dim(left,bottom,total*scale,'含板高 '+total,ink,-90)
      +dim(right,top+h*scale,h*scale,'货高 '+h,green,-90,18);
    const ang=Math.atan(.44)*180/Math.PI, factor=Math.hypot(1,.44)*scale;
    marks+=dim(origin-H*scale,bottom+.44*H*scale+12,W*factor,'板长 '+W,ink,ang,17)
      +dim(origin+(W-H)*scale,bottom+.44*(W+H)*scale+12,H*factor,'板宽 '+H,ink,-ang,17);
  }
  const rows=[['含栈板',W,H,total],['不含栈板',L,B,h],['空栈板',W,H,base],['单个外箱',v.w,v.h,v.z]];
  const details=rows.map(([name,...d])=>name+' '+d.join(' × ')+' mm').join('\n');
  const title=p.full?'满板':'尾板';
  return {details:title+'（长 × 宽 × 高）\n'+details,html:`<div class="ot-picture"><svg viewBox="0 0 440 288" role="img" aria-label="${title}尺寸，单位毫米"><title>${details}</title>${drawing}${marks}</svg></div><small>${title} · ${count} 层 · ${iso?'同一比例，底部对齐':'底层俯视，灰色为余量'} · mm</small><div class="ot-dim"><b>尺寸 / mm</b><b>长</b><b>宽</b><b>高</b>${rows.flat().map(t=>`<span>${t}</span>`).join('')}</div>`};
}
function modelPicker(el,options,apply,custom=false){
  const input=el.querySelector('[role=combobox]'),list=el.querySelector('[role=listbox]');
  const clean=s=>s.toLowerCase().replace(/[_ -](eu|us|uk|au)[_ -]v?(?=\d)/g,'').replace(/[^a-z0-9\u3400-\u9fff]/g,'');
  let current=input.value,active=-1,documentPack=false;
  input.addEventListener('setfreightmodel',e=>{
    current=input.value=e.detail.name;
    documentPack=!!e.detail.packingList;
    hide();
  });
  function hide(){
    active=-1;list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
  }
  function show(){
    const q=clean(!documentPack&&input.value===current?'':input.value);
    const unit=boxUnit(el);
    const hits=options.map(([name,d,,record],i)=>({name,d,i,record,key:clean(name)}))
      .filter(o=>o.key.includes(q)||(o.record&&clean(o.record.brand+o.name).includes(q)))
      .sort((a,b)=>Number(b.key===q)-Number(a.key===q)||(a.key.includes(q)?a.key.indexOf(q):1000)-(b.key.includes(q)?b.key.indexOf(q):1000));
    list.innerHTML=hits.map(({name,d,i,record})=>`<div role="option" id="${list.id}-${i}" data-index="${i}">${esc(name)}<small>${esc(cartonHint(d,record,unit))}</small></div>`).join('')||'<small>没有可自动带入的箱规，请手填。</small>';
    active=-1;list.hidden=false;list.scrollTop=0;input.setAttribute('aria-expanded','true');input.removeAttribute('aria-activedescendant');
  }
  function choose(o){
    if(!o)return;
    const [name,d,retail]=options[o.dataset.index];
    const keep=documentPack&&current===name;
    current=input.value=name;hide();
    if(!keep){documentPack=false;apply(d,retail);}
    focusFreight(el.querySelector('[name=qty]'));
  }
  input.addEventListener('refreshmodels',show);
  input.onfocus=()=>{input.select();show();};
  input.onclick=()=>{if(list.hidden)show();};
  input.oninput=()=>{
    documentPack=false;
    if(custom && current && input.value!==current){current='';apply(null);}
    show();
  };
  input.onblur=()=>{
    if(!custom)input.value=current;
    else if(!current){
      const hit=canonicalOption(input.value,options);
      if(hit){current=input.value=hit[0];apply(hit[1],hit[2]);}
    }
    hide();
  };
  list.onmousedown=e=>{if(e.target.closest('[role=option]'))e.preventDefault();};
  list.onclick=e=>choose(e.target.closest('[role=option]'));
  input.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    if(e.key==='Escape'&&!list.hidden){e.preventDefault();e.stopPropagation();input.value=current;hide();return;}
    if(!['ArrowUp','ArrowDown','Enter'].includes(e.key))return;
    if(e.key==='Enter'&&e.repeat){e.preventDefault();return;}
    if(e.key==='Enter'&&active<0&&(!input.value.trim()||input.value===current))return;
    if(list.hidden)show();
    const opts=list.querySelectorAll('[role=option]');if(!opts.length)return;
    e.preventDefault();
    if(e.key==='Enter')return choose(opts[Math.max(0,active)]);
    opts[active]?.setAttribute('aria-selected','false');
    active=(active+(e.key==='ArrowUp'?(active<0?0:-1):1)+opts.length)%opts.length;
    opts[active].setAttribute('aria-selected','true');opts[active].scrollIntoView({block:'nearest'});
    input.setAttribute('aria-activedescendant',opts[active].id);
  };
  return ()=>{if(options.some(([name,d])=>name===current&&!d))return;current=input.value='';hide();};
}
// Same-model stacks stay together. Each split leaves two disjoint rectangles.
function mixBins(items,L,B,payload,style,limit=Infinity,rows){
  const bins=[],maxKg=payload>0?payload:Infinity;
  const pending=items.slice().reverse();
  while(pending.length){
    let item=pending.pop();
    const volume=item.w*item.h*(item.height/item.boxes);
    let pick;
    for(const bin of bins){
      if(bin.kg+item.kg>maxKg+1e-7||bin.volume+volume>limit)continue;
      for(let j=0;j<bin.free.length;j++){
        const f=bin.free[j];
        for(const [w,h] of [[item.w,item.h],[item.h,item.w]]){
          const dx=f.w-w,dy=f.h-h;
          if(dx<0||dy<0)continue;
          const score=style===0?Math.min(dx,dy)*1e6+Math.max(dx,dy):
            style===1?f.w*f.h-w*h:style===2?(f.x+w)*1e5+f.y+h:(f.y+h)*1e5+f.x+w;
          if(!pick||score<pick.score)pick={bin,j,w,h,score};
        }
      }
      if(pick)break;
    }
    if(!pick){
      const bin={kg:0,volume:0,free:[{x:0,y:0,w:L,h:B}],items:[]};
      bins.push(bin);
      let {w,h}=item;
      if(h>B||((style%2)&&w<=B))[w,h]=[h,w];
      pick={bin,j:0,w,h};
    }
    const {bin,j,w,h}=pick;
    const fit=Math.floor((limit-bin.volume)/volume);
    if(fit<1)throw new MixedFitError('预留后不足一箱，请降低预留比例');
    if(fit<item.boxes){
      // Split only between cartons. The last, possibly mixed carton stays on top.
      const r=rows[item.i],kg=fit*r.kg,qty=fit*r.pcs,height=fit*(item.height/item.boxes);
      pending.push({...item,boxes:item.boxes-fit,qty:item.qty-qty,kg:item.kg-kg,height:item.height-height});
      item={...item,boxes:fit,qty,kg,height,mix:null};
    }
    bin.volume+=volume*item.boxes;
    const f=bin.free.splice(j,1)[0],dx=f.w-w,dy=f.h-h;
    const split=style===2?true:style===3?false:style===0?dx>=dy:dx*h>=dy*w;
    if(dx)bin.free.push({x:f.x+w,y:f.y,w:dx,h:split?f.h:h});
    if(dy)bin.free.push({x:f.x,y:f.y+h,w:split?w:f.w,h:dy});
    bin.items.push({...item,w,h,x:f.x,y:f.y});bin.kg+=item.kg;
  }
  return bins;
}
function retailSize(p){
  const raw=(p.specs||[]).flatMap(s=>s.rows).filter(r=>r[0]==='Retail Package Dimension').map(r=>r[1]).join(' ');
  const hits=[...raw.matchAll(/([\d.]+)\s*[×x]\s*([\d.]+)\s*[×x]\s*([\d.]+)\s*(mm|cm)/gi)];
  if(hits.length!==1||/\d\s*[- ]?pack/i.test(raw))return null;
  return hits[0].slice(1,4).map(n=>+n*(hits[0][4].toLowerCase()==='cm'?10:1));
}
const packingIndex=[["AP1200 1.0",["20",580,375,495],[283,238,68]],["AP1200 Outdoor 1.0",["20",460,337,450],[324,107,86]],["AP1300 1.0",["20",580,375,495],[283,238,68]],["AP1300 2.0",null,null],["AP1300 Outdoor 1.0",["20",460,337,450],[324,107,86]],["AP1300 Wall 1.0",["30",328,220,296],[152,39.5,90]],["AP1300D 1.0",["10",528,317,347],[330,256,60]],["AP1300E Wall 1.0",["50",473,312,204],[91,57,89]],["AP3000 1.0",["20",580,375,495],[283,238,68]],["AP3000 2.0",null,[172,172,49]],["AP3000 Outdoor 1.0",["20",460,337,450],[324,107,86]],["AP3000 Wall 1.0",["30",328,220,296],[152,39.5,90]],["AP3000D 1.0",["10",528,317,347],[330,256,60]],["AP3000E Wall 1.0",["50",473,312,204],[91,57,89]],["AP3000S 1.0",null,[172,172,49]],["AP3600 1.0",["10",495,387,332],[310,238,73]],["AP3600 Outdoor 1.0",["20",460,337,450],[324,107,86]],["AP3600 Wall 1.0",["30",328,220,296],[152,39.5,90]],["AP3600E Wall 1.0",["50",473,312,204],[91,57,89]],["AP6500 1.0",["10",495,387,332],[310,238,73]],["AP11000 1.0",["10",495,387,332],[310,238,73]],["BU530 1.0",null,null],["BU530C 1.0",["300",537,200,385],[58,20,91]],["BU530H 1.0",["150",423,376,433],[80,22,200]],["C200P 1.0",["10",438,428,151],[209,132,81.5]],["C500P 1.0",["5",380,440,265],[367,245,84]],["CH20 1.0",["100",4650,3650,2600],[88.5,34,118]],["CH25 1.0",["100",465,365,260],[88.5,34,118]],["CH30 1.0",["100",465,365,260],[88.5,34,118]],["CH40 1.0",["100",465,365,260],[88.5,34,118]],["CH67 1.0",["100",465,365,260],[88.5,34,118]],["CH70 1.0",["100",465,365,260],[88.5,34,118]],["CS700 1.0",["10",495,238,215],[226,95.5,98.5]],["FS105 3.0",null,[92,88,57]],["FS105D 2.0",null,null],["FS105D 3.0",null,null],["FS105D 4.0",null,null],["FS105D 5.0",["150",432,353,338],[105,80,32]],["FS106P 1.0",null,[151,95,72]],["FS108 3.0",null,[151,90.5,63]],["FS108D 3.0",null,null],["FS108D 4.0",null,null],["FS108D 5.0",["60",353,287,308],[143,89,32]],["FS1006P 2.0",null,[245,190,60]],["FS1006P 3.0",["16",514,429,272],[249,207,60]],["FS1006P 4.0, FS1006P 4.1",["16",514,429,272],[249,207,60]],["FS1010P 2.0",null,null],["FS1010P 3.0",["16",514,429,272],[249,207,60]],["FS1010P 4.0, FS1010P 4.1",["16",514,429,272],[249,207,60]],["FS1010PG 1.0",null,null],["FS1010PG 2.0",["16",514,429,272],[249,207,60]],["FS1010PG 4.0, FS1010PG 4.1",["16",514,429,272],[249,207,60]],["FS1010PG 5.0, FS1010PG 5.1",["16",514,429,272],[249,207,60]],["FS1016 1.0",["10",482,410,221],[230,202,78]],["FS1018PS1 3.0",null,[370,290,85]],["FS1018PS1 4.0",["5",380,440,265],[367,245,84]],["FS1018PS1 5.0",["5",380,440,265],[367,245,84]],["FS1024 1.0",["5",380,440,265],[367,245,84]],["FS1026PS1 2.0",["5",500,440,285],[487,267,84]],["FS1026PS1 4.0",["5",500,440,285],[487,267,84]],["FS1026PS1 5.0",["5",500,440,285],[487,267,84]],["GP10 1.0",["20",459,230,205],[106,89.5,85]],["GP10X 1.0",null,null],["GP1200 1.0",null,[304,268,54]],["GP1200 1.1",null,[304,268,54]],["GP1200 1.2",null,[214,189,40]],["GP1200 2.0",["30",578,426,256],[240,184,39]],["GP1200V 1.0",null,[304,268,54]],["GP1200V 1.1",null,[304,268,54]],["GP1200V 2.0",["30",578,426,256],[240,184,39]],["GP3000 1.0",null,[304,268,54]],["GP3000 2.0",["20",505,496,268],[246.5,235,47.5]],["GP3000 3.0",["20",505,496,268],[246.5,235,47.5]],["GP3000S 1.0",null,null],["GP3000V 1.0",null,[304,268,54]],["GP3000V 2.0",["20",505,496,268],[246.5,235,47.5]],["GP3000V 3.0",["20",505,496,268],[246.5,235,47.5]],["GP3600 1.0",["20",505,496,268],[246.5,235,47.5]],["GP3600S 1.0",null,null],["GP3600T 1.0",null,null],["GP3600V 1.0",["20",505,496,268],[246.5,235,47.5]],["GP7200X 1.0",null,null],["GP7210X 1.0",null,null],["GP19000 1.0",null,null],["GS105 3.0",null,null],["GS105 4.0",null,[92,88,57]],["GS105 5.0",null,[92,88,57]],["GS105D 4.0",null,[92,88,57]],["GS105D 5.0",null,null],["GS105D 7.0",["150",432,353,338],[105,80,32]],["GS105ES1 1.0",["20",376,264,338],[165,123,60]],["GS105P 1.0",["20",376,264,338],[165,123,60]],["GS105U 1.0",["100",483,267,380],[92,89,48]],["GS105U 3.0",["150",432,353,338],[105,80,32]],["GS108 3.0",null,null],["GS108 4.0",null,null],["GS108 5.0",null,null],["GS108D 4.0",null,null],["GS108D 5.0",null,null],["GS108D 7.0",["60",353,287,308],[143,89,32]],["GS108E 1.0",null,[151,90.5,63]],["GS108E 2.0",null,[151,90.5,63]],["GS108ES2 1.0",["10",438,428,151],[209,132,81.5]],["GS108U 2.0",["60",353,287,308],[143,89,32]],["GS1005P 1.0",["20",428,395,261],[186,123,81.5]],["GS1005P 2.0",["20",376,264,338],[165,123,60]],["GS1005PTS1 1.0",null,[245,190,60]],["GS1005PTS1 2.0",["16",514,429,272],[249,207,60]],["GS1005PTS1 4.0, GS1005PTS1 4.1",["16",514,429,272],[249,207,60]],["GS1005PTS1 5.0, GS1005PTS1 5.1",["16",514,429,272],[249,207,60]],["GS1006P 2.0",null,[245,190,60]],["GS1008EPS2 1.0",["16",514,429,272],[249,207,60]],["GS1008P 1.0",["10",430,217,2650],[197,119,81.5]],["GS1008PS2 1.0",null,[315,215,85]],["GS1010P 1.0",["16",514,429,272],[245,190,60]],["GS1010P 2.0",null,null],["GS1010P 3.0",["16",514,429,272],[249,207,60]],["GS1010P 4.0, GS1010P 4.1",["16",514,429,272],[249,207,60]],["GS1010PE 1.0",["10",502,444,330],[303,190,60]],["GS1010PE 2.0",["10",502,444,330],[304,245,84]],["GS1010PS2 1.0",null,[315,215,85]],["GS1010PS2 2.0",["10",502,444,330],[304,245,84]],["GS1010PS2 4.0, GS1010PS2 4.1",["10",502,444,330],[304,245,84]],["GS1016 2.0",["10",482,410,221],[230,202,78]],["GS1016 3.0",["10",482,410,221],[230,202,78]],["GS1016 4.0",["10",482,410,221],[230,202,78]],["GS1016 5.0",["10",482,410,221],[230,202,78]],["GS1016E 1.0",["10",482,410,221],[230,202,78]],["GS1016E 2.0",["10",482,410,221],[230,202,78]],["GS1016EPS2 1.0",["5",510,443,325],[487,307,84]],["GS1016ES2 1.0",["5",500,440,285],[487,267,84]],["GS1016L 1.0",["5",500,440,285],[487,267,84]],["GS1018PS2 1.0",null,[370,290,85]],["GS1018PS2 3.0",["5",500,440,285],[487,267,84]],["GS1018PS2 4.0",null,null],["GS1020PS2 2.0",null,null],["GS1020PS2 3.0",["5",510,443,325],[487,307,84]],["GS1024 2.0",["5",380,440,265],[367,245,84]],["GS1024 3.0",["5",380,440,265],[367,245,84]],["GS1024 4.0",["5",380,440,265],[367,245,84]],["GS1024 5.0",["5",380,440,265],[367,245,84]],["GS1024E 1.0",["5",500,440,285],[487,267,84]],["GS1024E 2.0",["5",500,440,285],[487,267,84]],["GS1024L 1.0",["5",500,440,285],[487,267,84]],["GS1026PS2 1.0",null,[370,290,85]],["GS1026PS2 3.0",["5",500,440,285],[487,267,84]],["GS1026PS2 4.0",null,null],["GS1028EPS2 1.0",["5",510,443,325],[487,307,84]],["GS1028ES2 1.0",["5",500,440,285],[487,267,84]],["GS1028PS2 1.0",null,null],["GS1028PS2 4.0",["5",510,443,325],[487,307,84]],["GS2008PS2 1.0",["10",540,435,332],[312,260,84]],["GS2008S2 1.0",null,[312,262,84]],["GS2018PS2 1.0",["5",520,445,310],[500,290,85]],["GS2024S2 1.0",null,[500,290,85]],["GS2028PS4 1.0",["5",520,445,310],[500,290,85]],["GS2028PS4 2.0",["5",520,445,310],[500,290,85]],["GS2048PS4 1.0",["3",505,275,390],[505,361,86]],["GS5024PS4 1.0",["5",520,445,310],[500,290,85]],["GS5024S4 1.0",["5",520,445,310],[500,290,85]],["GS5048S4 1.0",null,[500,365,85]],["HS105 1.0",["20",376,264,338],[165,123,60]],["HS105 3.0",["20",376,264,338],[165,123,60]],["HS105ES1 1.0",["20",376,264,338],[165,123,60]],["HS105U 1.0",["60",413,357,262],[119,109,37]],["HS108ES1 1.0",["10",438,428,151],[209,132,81.5]],["HS1008EPS1 1.0",["5",444,320,265],[304,245,84]],["IF1005 2.0",["20",388,348,298],[182,137,65]],["IF1005P 2.0",["20",388,348,298],[182,137,65]],["IF1008 2.0",["20",439,405,331],[207,154,75]],["IF1008P 2.0",["20",439,405,331],[207,154,75]],["IG1005 2.0",["20",388,348,298],[182,137,65]],["IG1005EPTS1 1.0",["20",439,405,331],[207,154,75]],["IG1005ES1 1.0",["20",439,405,331],[207,154,75]],["IG1005P 2.0",["20",388,348,298],[182,137,65]],["IG1008 2.0",["20",439,405,331],[207,154,75]],["IG1008EPS2 1.0",["20",439,405,331],[207,154,75]],["IG1008ES2 1.0",["20",439,405,331],[207,154,75]],["IG1008P 2.0",["20",439,405,331],[207,154,75]],["IR02 1.0",["20",425,314,346],[200,162,57]],["IR04 1.0",["10",485,319,224],[220,200,60]],["IR5G 1.0",null,null],["KG041 1.0",null,[456,160,45]],["KG043 1.0",null,[470,190,50]],["KG811M 1.0",null,null],["KG871 1.0",null,[376,160,45]],["LT12 1.0",["10",408,330,525],[393,250,60]],["LT15E 1.0",["20",558,317,363],[270,58,168]],["LT15V 1.0",["20",558,317,363],[270,58,168]],["LT18 1.0",["10",408,330,525],[393,250,60]],["LT300 2.0",["40",600,300,375],[176,140.5,56]],["LT300 3.0, LT300 3.1",["40",415,297,283],[136,128,38]],["LT400 1.0",null,null],["LT400 2.0",null,null],["LT400 2.1",null,null],["LT400 3.0",null,null],["LT400 Outdoor 1.0",["20",460,337,450],[324,107,86]],["LT400 Outdoor 2.0",["20",460,337,450],[324,107,86]],["LT400E 1.0",["20",558,317,363],[270,58,168]],["LT400V 1.0",["20",558,317,363],[270,58,168]],["LT410 1.0",null,null],["LT500 1.0",null,null],["LT500 2.0",null,[340,275,60]],["LT500 3.0",null,[340,275,60]],["LT500 Outdoor 1.0",["20",460,337,450],[324,107,86]],["LT500 Outdoor 2.0",["20",460,337,450],[324,107,86]],["LT500D 2.0",null,[340,275,60]],["LT500D 3.0",null,[340,275,60]],["LT500E 1.0",["20",558,317,363],[270,58,168]],["LT500V 1.0",["20",558,317,363],[270,58,168]],["LT700 1.0",["10",408,330,525],[393,250,60]],["LT700 2.0",["10",408,330,525],[393,250,60]],["LT700 Outdoor 1.0",["20",460,337,450],[324,107,86]],["LT700E 1.0",["20",558,317,363],[270,58,168]],["LT700V 1.0",["20",558,317,363],[270,58,168]],["M1200 1.0",null,null],["M1200 2.0",null,null],["M1300 1.0",null,null],["M1300 2.0",null,null],["M1300 3.0, M1300 3.1",null,null],["M1300S 1.0",null,null],["M1500 1.0",null,null],["M1800 1.0",null,null],["M1800 2.0",null,null],["M3000 1.0",null,null],["M3000 2.0",null,null],["M3000S 1.0",null,null],["M3000S 2.0",null,null],["M3600 1.0",null,null],["M3600 2.0",null,null],["M5000 1.0",null,null],["M6500 1.0",null,null],["M11000 1.0",null,null],["M21000 1.0",null,null],["MAT101 1.0",null,null],["MAT201 1.0",null,null],["MAT202 1.0",null,null],["MC10G 1.0",null,null],["MC10G 2.0",["40",537,303,391],[185,129,56]],["MC100GMA-05 1.0",null,null],["MC100GMA-05 2.0",["40",537,303,391],[185,129,56]],["MC100GSA-20 1.0",null,null],["MC100GSA-20 2.0",["40",537,303,391],[185,129,56]],["MC100GSA-40 1.0",null,null],["MC100GSA-40 2.0",["40",537,303,391],[185,129,56]],["MC100GSA-60 1.0",null,null],["MC100GSA-60 2.0",["40",537,303,391],[185,129,56]],["MC100GSA-80 1.0",null,null],["MC100GSA-80 2.0",["40",537,303,391],[185,129,56]],["MC100GSA-100 1.0",null,null],["MC100GSB-20AB 1.0",null,null],["MC100GSB-20AB 2.0",["40",537,303,391],[185,129,56]],["MC100GSB-40AB 1.0",null,null],["MC100GSB-40AB 2.0",["40",537,303,391],[185,129,56]],["MC100GSB-60AB 1.0",null,null],["MC100GSB-60AB 2.0",["40",537,303,391],[185,129,56]],["MC100MA-2 1.0",null,null],["MC100SA-20 1.0",null,null],["MC100SB-20AB 1.0",null,null],["MC220 1.0",null,null],["MC220 2.0",["40",537,303,391],[185,129,56]],["MC220P 1.0",null,null],["MC220P 2.0",["40",537,303,391],[185,129,56]],["MC1402 1.0",null,null],["MF4 2.0",null,null],["MF5 1.0",["40",355,286,248],[113.1,105.6,32.5]],["MK100 1.0",null,[513,39,150]],["MK200 1.0",null,[520,40,137]],["MS9588 1.0",["60",570,430,355],[110,68,166]],["MS9890 1.0",["60",502,320,309],[96,45,145]],["MS9891 1.0",["60",570,405,355],[110,63,166]],["MS9891 2.0, MS9891 2.1",["60",505,316,311],[96,48,145]],["MS9891 3.0",["60",505,316,311],[96,48,145]],["MS9892 1.2",["60",505,316,311],[96,48,145]],["MS9892 2.0",["60",505,316,311],[96,48,145]],["MS9911 1.0",["100",465,415,276],[78,43,128]],["MS9922 1.0",["100",465,415,250],[78,43,115]],["MS9923 1.0",["100",415,410,260],[78,36,115]],["MS9931 1.0, MS9931 1.1",["100",415,410,260],[78,36,115]],["MS9931 2.0",["100",415,410,260],[78,36,115]],["MS9932 1.0, MS9932 1.1",["100",415,410,260],[78,36,115]],["MS9932 2.0",["100",415,410,260],[78,36,115]],["MS9933 1.0, MS9933 1.1",["100",465,415,250],[78,43,115]],["MS9933 2.0",["100",465,415,250],[78,43,115]],["MS9934 1.0, MS9934 1.1",null,null],["MS9934 2.0",null,null],["MS9945 1.0",["100",465,415,250],[78,43,115]],["OT100 1.0",null,null],["P2 1.0",null,null],["P2 2.0",null,null],["P2 ODU 1.0",null,null],["P4 1.0",null,null],["P5 1.0",["10",408,330,525],[393,250,60]],["P5 2.0",["10",408,330,525],[393,250,60]],["P6 1.0",null,null],["P6 ODU 1.0",null,null],["P7 1.0",null,null],["PE10 2.0",["80",512,320,297],[140,123,29]],["PE10G 1.0",["20",386,305,239],[220,144,35]],["PE25 2.0",["80",512,320,297],[157,128,42]],["POE-DC 1.0",null,null],["POE-USBC 1.0",null,null],["POE-ZH",null,null],["POE10 1.0",["100",470,282,295],[133.6,53.8,45.6]],["POE10 2.0",["100",452,220,294],[106.5,53,40]],["POE15 1.0",null,[152,76,54]],["POE15 2.0",["40",352,324,293],[136,81,61]],["POE20 1.0",["40",281,255,247],[128,56,45]],["POE24-12W 1.0",["40",378,310,280],[175,63,57]],["POE25 1.0",null,[215,92,44]],["POE25 2.0",["20",443,284,279],[210,127,52]],["POE40 1.0",null,null],["POE40 2.0",["40",441,320,217],[151,96,40]],["POE48-18W 1.0",["40",378,310,280],[175,63,57]],["POE52-30W 1.0",["40",378,310,280],[175,63,57]],["POE200 1.0",null,[171,72,72]],["POE200 2.0",["40",352,331,326],[193,135,55]],["POE200H 1.0",["40",352,331,326],[193,135,55]],["POE300 1.0",null,[183,121,55]],["POE300 2.0",["20",410,299,297],[183,121,55]],["POE300 3.0",["20",410,299,297],[183,121,55]],["POE350 1.0",null,null],["POE350 2.0",["20",408,315,295],[193,145,55]],["POE350 3.0",["20",408,315,295],[193,145,55]],["POE400 1.0",["20",410,300,300],[195,138,57]],["POE400 2.0",["20",410,299,297],[183,121,55]],["POE400 3.0",["20",410,299,297],[183,121,55]],["POE400X 1.0",null,null],["POE400X 2.0",["20",410,299,297],[183,121,55]],["R700 1.0",["20",352,310,273],[178,123,63]],["RE300 1.0",["60",401,360,346],[74,84,107]],["RE1200 1.0",["30",504,377,341],[161,120,96]],["RE1200 2.0",["60",401,360,346],[74,84,107]],["RE1200 Outdoor 1.0",["20",460,337,450],[324,107,86]],["RE1500 1.0",["30",504,377,341],[161,120,96]],["RE1500 2.0",["60",401,360,346],[74,84,107]],["RE1800 2.0",["30",504,377,341],[161,120,96]],["RE3000 1.0",["30",504,377,341],[161,120,96]],["RE3000 2.0",["30",504,377,341],[161,120,96]],["RE3600 1.0",["30",504,377,341],[161,120,96]],["RE3600 2.0",["30",504,377,341],[161,120,96]],["SM10GL 1.0",null,null],["SM10GMA-03 1.0",null,null],["SM10GMA-03H 1.0",null,null],["SM10GSA-10 1.0",null,null],["SM10GSA-10H 1.0",null,null],["SM10GSA-100 1.0",null,null],["SM25G 1.0",null,null],["SM25GMA-01 1.0",null,null],["SM25GSA-10 1.0",null,null],["SM25GSA-10S 1.0",null,null],["SM25GSB-10AB 1.0",null,null],["SM100GMA-05 1.0",null,null],["SM100GSA-20 1.0",null,null],["SM100GSA-40 1.0",null,null],["SM100GSB-3AB 1.0",null,null],["SM100GSB-20AB 1.0",null,null],["SM220 1.0",null,null],["SP15W 1.0",null,null],["SP30W 1.0",null,null],["SP30WC 1.0",null,null],["TR30 1.0",null,null],["TR1200 1.0",["40",600,300,375],[176,140.5,56]],["TR3000 1.0",["40",600,300,375],[176,140.5,56]],["TR3000-256MB 1.0",null,null],["TR3600 1.0",["40",600,300,375],[176,140.5,56]],["UC10 1.0",["200",390,300,495],[91,26,91]],["UC18 1.0",["200",390,300,495],[91,26,91]],["UE10A 1.0",["200",440,370,300],[130,70,20]],["UE10C 1.0",["200",440,370,300],[130,70,20]],["UE25A 1.0",["200",440,370,300],[130,70,20]],["UE25C 1.0",["200",440,370,300],[130,70,20]],["UH40A 1.0",["100",520,465,210],[90,225,18]],["UH200 1.0",["100",210,310,145],[58,91,14.5]],["UH401 1.0",["200",440,370,300],[88.5,163.5,20]],["UH405 1.0",["100",520,465,210],[90,225,18]],["UH407 1.0",["100",520,465,210],[90,225,18]],["UH500 1.0",["90",345,285,362],[163.5,88.5,20]],["UH605 1.0",["100",520,465,210],[90,225,18]],["UH606 1.0",["200",440,370,300],[88.5,163.5,20]],["VC300 1.0",["100",575,280,175],[70,130,20]],["WB05 Kit 1.0",["20",506,270,414],[245,195,48]],["WB5K Kit 1.0",["5",550,290,298],[280,105,272]],["WB10K Kit 1.0",["5",550,290,298],[280,105,272]],["WBR1200AC 1.0",null,null],["WBR3000UAX 1.0",null,null],["WE650 1.0",["50",557,390,252],[230,105,35]],["WE1300 1.0",["50",557,390,252],[230,105,35]],["WE3000 1.0",["50",552,380,255],[230,105,35]],["WE3000S 2.0",["60",435,430,480],[232,136,40]],["WE4000 2.0",["30",595,384,255],[237,185,35.5]],["WE9300 1.0",["60",435,430,480],[232,136,40]],["WE9300S 1.0",null,null],["WR300 1.0, WR300 1.1",["40",600,300,375],[176,140.5,56]],["WR300 2.0",["40",415,297,283],[136,128,38]],["WR300S 1.0",["16",538,516,313],[290,250,64]],["WR1200 1.0",null,null],["WR1200 2.0",["16",538,516,313],[290,250,64]],["WR1200 2.1",["16",538,516,313],[290,250,64]],["WR1200 3.0",["20",505,460,360],[342,243,43]],["WR1200E 1.0",["40",600,300,375],[176,140.5,56]],["WR1200E 2.0, WR1200E 2.1",["40",415,297,283],[136,128,38]],["WR1300 1.0",null,null],["WR1300 2.0",null,null],["WR1300 3.0",["20",590,580,303],[280,278,56]],["WR1300 4.0",["20",590,580,303],[280,278,56]],["WR1300 5.0",["20",590,580,303],[280,278,56]],["WR1300E 1.0",["20",495,325,480],[240,230,60]],["WR1300E 2.0",["20",495,325,480],[240,230,60]],["WR1300S 1.0",["10",528,317,347],[330,256,60]],["WR1500 1.0",["20",495,325,480],[240,230,60]],["WR3000 1.0",["20",495,325,480],[240,230,60]],["WR3000 2.0",["20",495,325,480],[240,230,60]],["WR3000 3.0",["20",495,325,480],[240,230,60]],["WR3000E 1.0",["10",528,317,347],[330,256,60]],["WR3000E 2.0",["10",528,317,347],[330,256,60]],["WR3000E 3.0",["10",528,317,347],[330,256,60]],["WR3000E 3.0",["10",528,317,347],[330,256,60]],["WR3000H 1.0",null,[304,268,54]],["WR3000P 1.0",null,[304,268,54]],["WR3000S 1.0",null,[304,268,54]],["WR3000U-256MB 1.0",null,null],["WR3600 1.0",["10",528,317,347],[330,256,60]],["WR3600 2.0",["10",528,317,347],[330,256,60]],["WR3600E 1.0",["20",477,391,470],[221,231.5,73]],["WR3600E 2.0",["20",477,391,470],[221,231.5,73]],["WR3600H 1.0",["10",528,317,347],[330,256,60]],["WR3600H 2.0",["10",528,317,347],[330,256,60]],["WR3600S 1.0",["10",528,317,347],[330,256,60]],["WR5000 1.0",["10",528,317,347],[330,256,60]],["WR6500 1.0",["8",492,445,344],[431,324,58]],["WR6500H 1.0",["8",492,445,344],[431,324,58]],["WR11000 1.0",["8",492,445,344],[431,324,58]],["WR19000 1.0",null,null],["WR21000 1.0",null,null],["WU300 1.0, WU300 1.1",null,null],["WU650 1.0",null,[103,20,103]],["WU650 2.0",null,null],["WU700 1.0",null,null],["WU900 1.0, WU900 1.1",null,null],["WU900C 1.0",["300",537,200,385],[58,20,91]],["WU900H 1.0",["150",423,376,433],[80,22,200]],["WU1300S 1.0",null,[103,20,103]],["WU1300S 2.0",null,null],["WU1400 1.0",null,[90,12,190]],["WU1400 2.0",["150",423,376,433],[80,22,200]],["WU5400 1.0",["200",536,474,322],[90,25,150]],["WU6500 1.0",["200",536,474,322],[90,25,150]],["X6 1.0",null,[340,275,60]],["X6 2.0",null,[340,275,60]],["XS105 1.0",null,null],["XS108 1.0",["10",502,444,330],[304,245,84]]];
function cartonOptions(products){
  return products.length?products.map(p=>[p.model,pack(p),retailSize(p)]).sort((a,b)=>a[0].localeCompare(b[0],'en',{numeric:true})):packingIndex;
}
const ref=i=>String.fromCharCode(65+i);
const rowName=(i,name,sep=' ')=>ref(i)+(name&&name!==ref(i)?sep+name:'');
function tailFit(host,parts){
  const dims=[host.innerX,host.innerY,host.innerZ];
  if(!dims.every(n=>n>0))return null;
  // Separate each model into non-overlapping rectangular zones on one axis.
  for(const axis of [2,0,1]){
    const zones=[];
    for(const r of parts){
      const qty=r.qty%r.pcs;
      let best;
      for(const size of [[r.rx,r.ry,r.rz],[r.ry,r.rx,r.rz]]){
        const grid=size.map((n,i)=>Math.floor(dims[i]/n));
        if(!grid.every(n=>n>0))continue;
        const slices=Math.ceil(qty/(grid[(axis+1)%3]*grid[(axis+2)%3]));
        const used=size[axis]*slices;
        if(!best||used<best.used){grid[axis]=slices;best={grid,size,used,qty,i:r.index};}
      }
      if(!best)return null;
      zones.push(best);
    }
    if(zones.reduce((s,g)=>s+g.used,0)<=dims[axis])return {axis,zones,dims};
  }
  return null;
}
function planCartons(input,merge){
  const rows=input.map((r,index)=>({...r,index,original:r.qty,name:r.name?.trim()||ref(index)}));
  const before=rows.reduce((s,r)=>s+Math.ceil(r.qty/r.pcs),0);
  const tails=rows.filter(r=>r.qty%r.pcs);
  const notes=[],groups=[];
  if(merge){
    const candidates=tails.filter(r=>[r.rx,r.ry,r.rz].every(n=>n>0));
    for(const r of tails)if(!candidates.includes(r))notes.push(ref(r.index)+' 缺彩盒尺寸，保留独立尾箱。');
    if(candidates.length>1&&!candidates.some(r=>r.innerX&&r.innerY&&r.innerZ))
      notes.push('缺少外箱可用内尺寸，请至少填写一种候选外箱的内长、内宽和内高。');
    const free=new Set(candidates);
    while(free.size>1){
      let best;
      for(const host of free){
        const parts=[host];
        let fit;
        for(const r of [...free].sort((a,b)=>(a.qty%a.pcs)*a.rx*a.ry*a.rz-(b.qty%b.pcs)*b.rx*b.ry*b.rz)){
          if(r===host||r.name.toLowerCase()===host.name.toLowerCase())continue;
          const attempt=tailFit(host,[...parts,r]);
          if(attempt){parts.push(r);fit=attempt;}
        }
        const vol=host.w*host.h*host.z;
        if(fit&&(!best||parts.length>best.parts.length||parts.length===best.parts.length&&vol<best.vol))
          best={host,parts,fit,vol};
      }
      if(!best)break;
      const {host,parts,fit}=best;
      const contents=parts.map(r=>({i:r.index,qty:r.qty%r.pcs}));
      const desc=contents.map(c=>rowName(c.i,rows[c.i].name)+' × '+c.qty+' 台').join(' + ');
      const mix={id:'M'+(groups.length+1),host:host.index,contents,desc,fit,extra:0,extraKg:0};
      for(const r of parts){
        free.delete(r);
        if(r!==host){
          const tail=r.qty%r.pcs;
          r.qty-=tail;r.sent=mix.id;mix.extra+=tail;mix.extraKg+=r.kg;
          if(r.cap)host.cap=Math.min(host.cap||Infinity,r.cap);
        }
      }
      host.mix=mix;groups.push(mix);
    }
    if(tails.length<2)notes.push('不足两个型号有余数，无需合箱。');
    else if(free.size)notes.push([...free].map(r=>ref(r.index)).join('、')+' 未找到可合并的余量或合适内尺寸，保留分箱。');
  }
  const after=rows.reduce((s,r)=>s+Math.ceil(r.qty/r.pcs),0);
  const lines=rows.map(r=>{
    const full=Math.floor(r.original/r.pcs),rem=r.original%r.pcs;
    return `${rowName(r.index,r.name,' · ')}　${r.original} 台 = ${full} 整箱 × ${r.pcs} 台${rem?` + ${rem} 台（${r.sent||r.mix?.id||'独立尾箱'}）`:''}，${r.sent?'另装 '+Math.ceil(r.qty/r.pcs)+' 个独立外箱':Math.ceil(r.qty/r.pcs)+' 箱'+(r.mix?'（含混箱）':'')}`;
  });
  const detail=groups.map(m=>{
    const {axis,zones,dims}=m.fit;
    const display=zones.map(g=>`${ref(g.i)} 按 ${g.size.join('×')} mm，长宽高方向最多排 ${g.grid.join('×')}，实放 ${g.qty} 台`).join('；');
    return `${m.id} 使用 ${ref(m.host)} 型号外箱 · ${m.desc}\n内尺寸 ${dims.join(' × ')} mm，沿${['长','宽','高'][axis]}分区。${display}。`;
  });
  const text=[`${merge?'允许尾箱合并':'各型号分箱'} · 原 ${before} 箱，计划 ${after} 箱，节省 ${before-after} 箱`,...lines,...detail,...notes].join('\n');
  return {rows,text,groups,before,after,detail,notes};
}
function actualUnits(bin,rows){
  const byModel=rows.map(()=>0);
  for(const item of bin.items){
    byModel[item.i]+=item.qty-(item.mix?.extra||0);
    for(const part of item.mix?.contents||[])if(part.i!==item.i)byModel[part.i]+=part.qty;
  }
  return byModel;
}
function binManifest(p,bin,rows){
  const byModel=actualUnits(bin,rows);
  const lines=['本柜实装　'+byModel.map((qty,i)=>qty?rowName(i,rows[i].name)+' '+qty+' 台':'').filter(Boolean).join(' / ')];
  for(const r of mixBreakdown(bin,rows)){
    const items=bin.items.filter(t=>t.i===r.i),plan=p.plans[r.i];
    const grouped=new Map();
    for(const t of items){
      const top=(t.boxes-1)%plan.n+1,levels=Math.ceil(t.boxes/plan.n);
      const orientNote=p.loose&&plan.orientLabel&&plan.orientLabel!=='正放'?' · '+plan.orientLabel:'';
      const stack=p.loose?`每列 ${t.boxes} 箱`:`每板 ${t.boxes} 箱（${levels} 层，${top===plan.n?'每层 '+plan.n+' 箱':(levels>1?'下层每层 '+plan.n+' 箱，':'')+'顶层 '+top+' 箱'}）`;
      const key=`${stack} · ${t.qty} 台 · 高 ${t.height} mm${orientNote}${t.mix?' · 含 '+t.mix.id:''}`;
      grouped.set(key,(grouped.get(key)||0)+1);
    }
    lines.push(`${rowName(r.i,r.name,' · ')}外箱　${r.boxes} 箱 / 共 ${r.qty} 台${items.some(t=>t.mix)?'（含混箱内其他型号）':''}`);
    for(const [key,n] of grouped)lines.push('  '+n+(p.loose?' 列':' 板')+' × '+key);
    for(const t of items)if(t.mix)lines.push('  '+t.mix.id+' 明细　'+t.mix.desc);
  }
  return lines.join('\n');
}
class MixedFitError extends Error {}
// Compare complete layouts. Prefer fewer containers, then load more cartons
// into earlier containers. Keep the simpler orientation on an exact tie.
function mixPlan(rows,v,spec,loose){
  if(!loose||v.looseOrient!=='any')return packMixed(rows,v,spec,loose);
  const modes=['flat','h_up','w_up'];
  let best,counts,firstError;
  function tryPlan(mode,overrides){
    let plan;
    try{plan=packMixed(rows,{...v,looseOrient:mode},spec,true,overrides);}
    catch(e){
      if(!(e instanceof MixedFitError))throw e;
      firstError ||= e;
      return;
    }
    const load=plan.bins.map(bin=>bin.items.reduce((sum,t)=>sum+t.boxes,0));
    if(best){
      if(load.length>counts.length)return;
      if(load.length===counts.length){
        const i=load.findIndex((n,j)=>n!==counts[j]);
        if(i<0||load[i]<counts[i])return;
      }
    }
    best=plan;
    counts=load;
  }
  for(const mode of [...modes,'any'])tryPlan(mode);
  // For small orders also test changing one model at a time from the
  // density-based layout. Bound the extra work for large interactive jobs.
  if(best&&counts.length>1&&rows.length<=6&&rows.reduce((n,r)=>n+Math.ceil(r.qty/r.pcs),0)<=1000){
    for(let i=0;i<rows.length&&counts.length>1;i++){
      for(const mode of modes)tryPlan('any',{[i]:mode});
    }
  }
  if(!best)throw firstError;
  return best;
}
function packMixed(rows,v,spec,loose,overrides){
  const [name,L,B,Z,door,payload,link]=spec,items=[],plans=[];
  const doorW=link?2340:B,maxKg=payload>0?payload:Infinity;
  const volumeCap=loose?volumeLimit(L,B,Z,v.reserve):Infinity;
  if(!loose){
    const problem=palletProblem(v);
    if(problem)throw Error(problem);
  }
  const weighed=payload>0&&rows.every(r=>r.kg>0)&&(loose||v.tare>0);
  for(const [i,r] of rows.entries()){
    const fail=msg=>{throw new MixedFitError('第 '+(i+1)+' 行（'+rowName(i,r.name)+'）· '+msg);};
    const cartons=Math.ceil(r.qty/r.pcs);
    if(!cartons){plans.push(null);continue;}
    if(!loose){
      const [w,h]=[v.W,v.H];
      if(Math.min(w,h)>doorW||Math.max(w,h)>L)fail('底面超出柜门或柜内尺寸');
      let n;
      try{n=layout(v.W,v.H,r.w,r.h).length;}catch{fail('箱长或箱宽过小，每层超过 1000 箱，请核对单位');}
      if(!n)fail('板面放不下一箱');
      const base=v.base;
      if(r.z+base>door)fail('单层超过门高');
      const limit=Math.min(v.limit,door);
      const layers=Math.min(Math.floor((limit-base)/r.z),r.cap||Infinity);
      if(layers<1)fail('限高不足一层');
      const tare=v.tare;
      const available=maxKg-tare-(r.mix?.extraKg||0);
      const per=available<0?0:Math.min(n*layers,r.kg&&payload>0?Math.floor(available/r.kg):Infinity);
      if(per<1)fail('单件超重');
      const positions=Math.ceil(cartons/per);
      if(items.length+positions>5000)fail('超过 5,000 个堆位，请核对数量或拆分订单');
      plans.push({n,layers,per,cartons,positions,orientLabel:'正放'});
      for(let k=0;k<positions;k++){
        const boxes=Math.min(per,cartons-k*per),height=base+Math.ceil(boxes/n)*r.z;
        const mix=k===positions-1?r.mix:null;
        items.push({i,w,h,boxes,mix,qty:Math.min(boxes*r.pcs,r.qty-k*per*r.pcs)+(mix?.extra||0),height,kg:boxes*r.kg+tare+(mix?.extraKg||0)});
      }
      continue;
    }
    const maxBoxes=Math.floor(volumeCap/(r.w*r.h*r.z));
    if(!maxBoxes)fail('预留后不足一箱，请降低预留比例');
    const rowLooseCap=r.looseCap>0?r.looseCap:(v.looseCap>0?v.looseCap:Infinity);
    const limit=v.looseLimit>0?Math.min(v.looseLimit,Z):Z;
    let best=null,firstErr='';
    for(const o of looseCandidates(r.w,r.h,r.z,overrides?.[i]??v.looseOrient)){
      if(Math.min(o.bw,o.bh)>doorW||Math.max(o.bw,o.bh)>L){firstErr ||= '底面超出柜门或柜内尺寸';continue;}
      if(o.bz>door){firstErr ||= '单层超过门高';continue;}
      const layers=Math.min(Math.floor(limit/o.bz),rowLooseCap);
      if(layers<1){firstErr ||= '散装限高不足一层';continue;}
      const available=maxKg-(r.mix?.extraKg||0);
      const per=available<0?0:Math.min(layers,maxBoxes,r.kg&&payload>0?Math.floor(available/r.kg):Infinity);
      if(per<1){firstErr ||= '单件超重';continue;}
      const density=per/(o.bw*o.bh);
      if(!best||density>best.density+1e-12||(Math.abs(density-best.density)<=1e-12&&o.label==='正放'&&best.orientLabel!=='正放')){
        best={w:o.bw,h:o.bh,z:o.bz,layers,per,density,orientLabel:o.label};
      }
    }
    if(!best)fail(firstErr||'散装尺寸超限');
    const positions=Math.ceil(cartons/best.per);
    if(items.length+positions>5000)fail('超过 5,000 个堆位，请核对数量或拆分订单');
    plans.push({n:1,layers:best.layers,per:best.per,cartons,positions,orientLabel:best.orientLabel});
    for(let k=0;k<positions;k++){
      const boxes=Math.min(best.per,cartons-k*best.per),height=boxes*best.z;
      const mix=k===positions-1?r.mix:null;
      items.push({i,w:best.w,h:best.h,boxes,mix,qty:Math.min(boxes*r.pcs,r.qty-k*best.per*r.pcs)+(mix?.extra||0),height,kg:boxes*r.kg+(mix?.extraKg||0)});
    }
  }
  let bins;
  if(!loose){
    const grid=layout(L,B,v.W,v.H).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    bins=[];
    for(const item of items.slice().sort((a,b)=>b.kg-a.kg)){
      let bin=bins.find(b=>b.items.length<grid.length&&b.kg+item.kg<=maxKg+1e-7);
      if(!bin){bin={items:[],kg:0};bins.push(bin);}
      const [x,y,w,h]=grid[bin.items.length];
      bin.items.push({...item,x,y,w,h});bin.kg+=item.kg;
    }
  }else{
    let best=Infinity,bestFirst=-1;
    for(const key of [r=>r.w*r.h,r=>Math.max(r.w,r.h),r=>Math.min(r.w,r.h),r=>r.kg]){
      const sorted=items.slice().sort((a,b)=>key(b)-key(a));
      for(let style=0;style<4;style++){
        const trial=mixBins(sorted,L,B,payload,style,volumeCap,rows);
        const score=trial.length*1e7+trial.reduce((s,b)=>s+Math.max(...b.items.map(t=>t.x+t.w)),0);
        const first=trial[0].items.reduce((n,t)=>n+t.boxes,0);
        if(!bins||trial.length<bins.length||(trial.length===bins.length&&(first>bestFirst||(first===bestFirst&&score<best)))){
          best=score;bestFirst=first;bins=trial;
        }
      }
    }
  }
  const cbm=items.reduce((s,t)=>s+t.w*t.h*t.height,0)/1e9;
  const fill=items.reduce((s,t)=>s+t.w*t.h,0)/(L*B*bins.length);
  return {name,L,B,Z,door,payload,bins,plans,loose,weighed,cbm,fill};
}
const mixColors=['#9ac5ff','#75dac5','#ffcc86','#cdb6ff','#ffa8bc','#92deed','#c4e388','#e6b894','#abb9e3','#e7b0ed','#9bdfad','#f3dc70'];
function mixBreakdown(bin,rows){
  return rows.map((r,i)=>{
    const group=bin.items.filter(t=>t.i===i);
    const sum=k=>group.reduce((s,t)=>s+t[k],0);
    return {i,name:r.name,boxes:sum('boxes'),qty:sum('qty'),positions:group.length,height:Math.max(0,...group.map(t=>t.height))};
  }).filter(r=>r.boxes);
}
function highlightPallets(panel){
  const indices=(panel.querySelector('[data-pallets]').dataset.selected||'').split(',').map(Number);
  panel.querySelectorAll('[data-slot]').forEach(g=>g.classList.toggle('ot-marked',indices.includes(+g.dataset.slot)));
}
function palletViews(panel,p,bin,rows,v){
  const host=panel.querySelector('[data-pallets]');
  if(p.loose){
    host.innerHTML='<small>当前为散装。选择上方「带板」方案可查看每个型号的栈板堆码图。</small>';
    return;
  }
  const groups=stackGroups(bin);
  const mark=t=>String.fromCharCode(65+t.i)+t.boxes+(t.mix?'·'+t.mix.id:'');
  const type=t=>t.boxes===p.plans[t.i].per?'满板':'尾板';
  host.innerHTML=`<div class="ot-board-tabs">${groups.map(({item:t,indices})=>`<button type="button"><b style="background:${mixColors[t.i]}">${mark(t)}</b>${esc(rows[t.i].name)} · ${type(t)} × ${indices.length}</button>`).join('')}</div><div data-stack></div>`;
  const tabs=host.querySelectorAll('.ot-board-tabs button');
  const referenceHeight=Math.max(...groups.map(({item})=>item.height-v.base));
  function show(j){
    const {item:t,indices}=groups[j],r=rows[t.i],{n}=p.plans[t.i];
    const layers=Math.ceil(t.boxes/n),last=t.boxes-(layers-1)*n;
    const boxes=layout(v.W,v.H,r.w,r.h),dims={...v,...r};
    const plan={boxes,n,layers,full:Number(t.boxes===p.plans[t.i].per),rest:t.boxes,tail:layers};
    const view=measured(dims,plan,true,false,referenceHeight);
    const partial=last<n&&layers>1;
    tabs.forEach((btn,i)=>btn.setAttribute('aria-pressed',i===j));
    const stack=host.querySelector('[data-stack]');
    stack.innerHTML=`<p><strong>每板 ${t.boxes} 箱 · ${t.qty} 台 · 含板高 ${t.height} mm</strong><br>${partial?`下方 ${layers-1} 层每层 ${n} 箱，顶层 ${last} 箱`:`共 ${layers} 层，每层 ${last} 箱`} · 空板高 ${v.base} mm${t.mix?'<br>'+esc(t.mix.id+' · '+t.mix.desc):''}</p>
      <div class="ot-grid"><div><div class="ot-board-layers"><button type="button">${partial?`下层 · ${n} 箱`:`每层 · ${last} 箱`}</button>${partial?`<button type="button">顶层 · ${last} 箱</button>`:''}</div>
      <div data-layer class="ot-picture"></div><small>灰色为余量，蓝色和绿色表示纸箱方向。以板长为横向。</small></div>
      <div data-iso>${view.html}</div></div>`;
    const levels=stack.querySelectorAll('.ot-board-layers button');
    levels.forEach((btn,i)=>btn.onclick=()=>{
      levels.forEach((b,k)=>b.setAttribute('aria-pressed',k===i));
      stack.querySelector('[data-layer]').innerHTML=sketch(dims,{...plan,full:0,rest:i?last:Math.min(n,t.boxes),tail:1},false);
    });
    levels[0].click();
    host.dataset.selected=indices.join(',');
    highlightPallets(panel);
  }
  tabs.forEach((b,j)=>b.onclick=()=>show(j));
  const drawing=panel.querySelector('[data-drawing]');
  function select(event){
    const target=event.target.closest('[data-slot]');
    if(!target)return;
    const j=groups.findIndex(g=>g.indices.includes(+target.dataset.slot));
    if(j>=0){host.parentElement.open=true;show(j);host.scrollIntoView({block:'nearest'});}
  }
  drawing.onclick=select;
  drawing.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(e);}};
  show(0);
}
function mixDrawing(plan,bin,rows,printing=false){
  const {L,B,Z,loose}=plan;
  const shapes=bin.items.map((t,index)=>{
    const text=String.fromCharCode(65+t.i)+t.boxes+(t.mix?'·'+t.mix.id:'');
    const size=Math.min(L*.024,t.h*.59,1.49*t.w/text.length);
    return `<g ${loose||printing?'':`data-slot="${index}" tabindex="0" role="button" aria-label="查看 ${text} 堆码图"`}><title>${esc(rows[t.i].name)} · ${t.boxes} 箱 · ${t.qty} 台 · 高 ${t.height} mm</title><rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" stroke="white" stroke-width="${L*.0014}" fill="${mixColors[t.i]}"/><text x="${t.x+t.w/2}" y="${t.y+t.h/2}" dominant-baseline="central" text-anchor="middle" font-size="${size}" fill="#16294b">${text}</text></g>`;
  }).join('');
  const side=bin.items.slice().sort((a,b)=>a.height-b.height).map(t=>{
    const layers=Math.ceil(t.boxes/plan.plans[t.i].n);
    const step=loose?t.height/layers:rows[t.i].z;
    const lines=layers>40?'':Array.from({length:loose?layers-1:layers},(_,i)=>`M${t.x} ${Z-t.height+(i+1)*step}h${t.w}`).join('');
    return `<rect x="${t.x}" y="${Z-t.height}" width="${t.w}" height="${t.height}" stroke="#fff" stroke-width="${L*.0014}" fill="${mixColors[t.i]}"/><path d="${lines}" stroke="#fff" stroke-width="${L*.0012}"/>`;
  }).join('');
  const legend=rows.map(r=>{
    const boxes=bin.items.reduce((n,t)=>n+(t.i===r.index?t.boxes:0),0);
    return boxes?`<span style="background:${mixColors[r.index]}">${esc(rowName(r.index,r.name))} · ${mixNum(boxes)} 箱</span>`:'';
  }).join('');
  const peak=Math.max(...bin.items.map(t=>t.height)),first=bin.items[0];
  return `<div class="ot-mix-map">
    <b>本柜 ${mixNum(bin.items.reduce((n,t)=>n+t.boxes,0))} 箱 · ${bin.items.length} ${loose?'列':'板'} · 最高 ${peak} mm</b>
    <div class="ot-key">${legend}</div>
    ${mapAxis()}<div class="ot-zoom"><svg style="--map-width:${55*L/B}mm" viewBox="0 0 ${L} ${B}" role="img" aria-label="混装俯视图">${shapes}</svg></div>
    <small>每格代表一${loose?'列':'板'}，如 ${ref(first.i)}${first.boxes} 表示型号 ${ref(first.i)} 共 ${first.boxes} 箱。灰色为空位。${loose||printing?'':'点击栈板查看堆码。'}</small>
    <b>侧视图 · 按最高堆叠显示 · 柜顶最小余量 ${Z-peak} mm</b><div class="ot-zoom"><svg style="--map-width:${55*L/Z}mm" viewBox="0 0 ${L} ${Z}" role="img" aria-label="混装侧视图">${side}</svg></div></div>`;
}
function stackGroups(bin){
  const groups=[];
  bin.items.forEach((item,index)=>{
    let group=groups.find(g=>g.item.i===item.i&&g.item.boxes===item.boxes&&g.item.qty===item.qty&&(g.item.mix||null)===(item.mix||null));
    if(!group){group={item,indices:[]};groups.push(group);}
    group.indices.push(index);
  });
  groups.sort((a,b)=>a.item.i-b.item.i||b.item.boxes-a.item.boxes||b.item.qty-a.item.qty);
  return groups;
}
const mixNum=n=>n.toLocaleString('en-US');
function modelCell(r){
  return `<span class="ot-code" style="background:${mixColors[r.index]}">${ref(r.index)}</span>${r.name===ref(r.index)?'':esc(r.name)}`;
}
function reportTable(title,headers,body,foot=''){
  return `<div class="ot-sheet"><table aria-label="${title}"><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody>${foot?`<tfoot><tr>${foot}</tr></tfoot>`:''}</table></div>`;
}
function loadSheet(p,bin,rows){
  const unit=p.loose?'列':'板', counts=actualUnits(bin,rows);
  const body=stackGroups(bin).map(({item:t,indices})=>{
    const r=rows[t.i],plan=p.plans[t.i],n=plan.n,layers=Math.ceil(t.boxes/n),top=(t.boxes-1)%n+1;
    const stack=layers===1?'1 层 × '+top+' 箱':top===n?layers+' 层 × '+n+' 箱':(layers-1)+' 层 × '+n+' 箱 + '+top+' 箱';
    const orient=p.loose&&plan.orientLabel&&plan.orientLabel!=='正放'?' · '+esc(plan.orientLabel):'';
    return `<tr><th scope="row">${modelCell(r)}${t.mix?' · '+esc(t.mix.id):''}${orient}</th><td>${indices.length}</td><td>${t.boxes}</td>${p.loose?'':`<td>${stack}</td>`}<td>${mixNum(t.boxes*indices.length)}</td><td>${mixNum(t.qty*indices.length)}</td><td>${mixNum(t.height)}</td></tr>`;
  }).join('');
  const sum=key=>mixNum(bin.items.reduce((a,t)=>a+t[key],0));
  const mixed=bin.items.filter(t=>t.mix);
  return reportTable('本柜装载明细',['外箱型号',unit+'数','箱 / '+unit,...(p.loose?[]:['每板堆法']),'箱数','台数',p.loose?'高度 mm':'含板高 mm'],body,
    `<th>本柜合计</th><td>${bin.items.length}</td><td colspan="${p.loose?1:2}"></td><td>${sum('boxes')}</td><td>${sum('qty')}</td><td></td>`)
    +(mixed.length?`<small>混箱按外箱归组。各型号实装量为 ${counts.map((q,i)=>q?ref(i)+' '+mixNum(q)+' 台':'').filter(Boolean).join(' · ')}<br>${mixed.map(t=>esc(t.mix.id+'　'+t.mix.desc)).join('<br>')}</small>`:'');
}
function firstBoxes(p){
  return p.bins[0].items.reduce((sum,t)=>sum+t.boxes,0);
}
function remainingCargo(p,rows){
  const boxes=rows.map(()=>0),units=rows.map(()=>0);
  let mixed=false;
  for(const bin of p.bins.slice(1)){
    for(const item of bin.items){
      boxes[item.i]+=item.boxes;
      if(item.mix)mixed=true;
    }
    actualUnits(bin,rows).forEach((n,i)=>units[i]+=n);
  }
  const detail=rows.map((r,i)=>boxes[i]||units[i]?
    rowName(i,r.name)+'　'+(boxes[i]?mixNum(boxes[i])+' 箱':'随其他型号合箱')+' · '+mixNum(units[i])+' 台':'').filter(Boolean);
  if(mixed)detail.push('混箱只计入所用外箱型号，台数按实际型号拆分。');
  return {boxes:boxes.reduce((n,b)=>n+b,0),units:units.reduce((n,b)=>n+b,0),detail};
}
function reserveSummary(title,detail,note){
  return `<div class="ot-remainder" data-remainder="${detail.length?'yes':'no'}"><strong>${esc(title)}</strong>${detail.map(line=>'<div>'+esc(line)+'</div>').join('')}<small>${esc(note)}</small></div>`;
}
function mixResults(out,input,v,merge,activeFleet,loose){
  const {rows,text,groups,before,after,detail,notes}=planCartons(input,merge);
  const results=[];
  for(const spec of activeFleet){
    try{
      const plan=mixPlan(rows,v,spec,loose);
      if(loose&&v.reserve){
        const theory=mixPlan(rows,{...v,reserve:0},spec,true);
        plan.theory=firstBoxes(theory);
        plan.theoryCount=theory.bins.length;
      }
      results.push(plan);
    }
    catch(e){results.push({name:spec[0],loose,error:e.message});}
  }
  const auto=activeFleet.length>1;
  const mode=loose?'散货直装':'带栈板';
  const ranked=results.filter(p=>!p.error).sort((a,b)=>a.bins.length-b.bins.length||firstBoxes(b)-firstBoxes(a)||a.L*a.B*a.Z-b.L*b.B*b.Z||Number(a.loose)-Number(b.loose));
  const best=ranked[0];
  const total=input.reduce((s,r)=>s+r.qty,0);
  const unit=boxUnit(out);
  const extra=v.allowance?[allowanceNote(v.allowance),...rows.map(r=>rowName(r.index,r.name)+' 外箱 '+[r.w,r.h,r.z].join(' × ')+' mm')]:[];
  const order=rows.map(r=>{
    const rem=r.original%r.pcs;
    return `<tr><th scope="row">${modelCell(r)}</th><td>${mixNum(r.original)}</td><td>${r.pcs}</td><td>${mixNum(Math.floor(r.original/r.pcs))}</td><td>${rem?rem+' 台 · '+(r.sent||r.mix?.id||'独立'):'—'}</td><td>${mixNum(Math.ceil(r.qty/r.pcs))}</td><td data-carton-mm="${[r.w,r.h,r.z].join(',')}">${[r.w,r.h,r.z].map(n=>displaySize(n,unit)).join(' × ')}</td></tr>`;
  }).join('');
  const compare=results.map((p,i)=>`<button type="button" data-idx="${i}" ${p.error?'disabled':''}>
      <b>${esc(p.name)}</b>${p.error?`<span class="ot-warn">${esc(p.error)}</span>`:`<span>${p.bins.length} 柜 · ${p.cbm.toFixed(2)} CBM</span>${p===best?'<i class="ot-mini-tag">推荐</i>':''}`}</button>`).join('');
  out.innerHTML=`<div class="ot-report"><div data-highlight aria-live="polite"></div>
    <div class="ot-actions"><h3>装箱清单</h3><div class="ot-totals">${rows.length} 款　<b>${mixNum(total)}</b> 台　<b>${mixNum(after)}</b> 箱</div></div>
    ${v.allowance?'<div class="ot-caption">'+allowanceNote(v.allowance)+'</div>':''}
    ${reportTable('装箱清单',['型号','订单台数','台 / 箱','整箱数','尾箱分配','实际箱数','外箱尺寸 <span data-box-label>'+unit+'</span>'],order)}
    <div class="ot-caption">${merge?'允许合箱':'各型号分箱'} · 原 ${before} 箱，节省 ${before-after} 箱　${esc(notes.join(' '))}</div>
    ${groups.length?`<details class="ot-fold"><summary>混箱分区 · ${groups.length} 箱</summary>${detail.map(d=>`<p>${esc(d)}</p>`).join('')}</details><small class="ot-warn">混箱计入所用外箱型号，放在标记板或列的顶层。重量按各整箱之和估算，出货前需试装并复核承重、防护和客户要求。</small>`:''}
    ${auto?`<div class="ot-actions"><h3>柜型对比</h3><span class="ot-caption">选择柜型查看明细</span></div>
      <div class="ot-fleet-results">${compare}</div><div class="ot-caption">优先选择柜数少的方案，同柜数优先首柜装箱多的方案，再选较小柜型。未比较运费。</div>`:''}
    <div data-bin></div></div>`;
  const panel=out.querySelector('[data-bin]');
  if(!best){
    const failure=out.querySelector('[data-highlight]');
    failure.className='ot-fail';
    failure.textContent=auto?'当前条件下没有可用柜型，请查看下方原因。':mode+' · '+results[0].name+' · '+results[0].error;
    return;
  }
  function draw(p,k){
    const bin=p.bins[k];
    const boards=p.plans.reduce((a,r)=>a+(r?.positions||0),0);
    const directions=[...new Set(p.plans.filter(Boolean).map(t=>t.orientLabel))];
    const choiceNote=loose&&v.looseOrient==='any'?'自动选用'+(directions.length===1?directions[0]:'分型号摆放')+' · ':'';
    const left=remainingCargo(p,rows);
    const headline='首柜预计 '+mixNum(firstBoxes(p))+' 箱 · '+(left.boxes?'剩余 '+mixNum(left.boxes)+' 箱 / '+mixNum(left.units)+' 台':'全部装下');
    const reserveNote=p.theory!=null?`理论首柜 ${mixNum(p.theory)} 箱（整单 ${p.theoryCount} 柜） · 预留 ${v.reserve}% · 每柜体积上限 ${(volumeLimit(p.L,p.B,p.Z,v.reserve)/1e9).toFixed(2)} CBM · 按当前排法估算`:'按当前排法估算，未另设体积预留。';
    out.querySelector('[data-highlight]').innerHTML=`<div class="ot-hero"><div><span>${auto?(p===best?'推荐方案':'当前方案'):'指定柜型'} · ${mode} · ${p.theory!=null?'预留后估算':'理论试排'}</span><strong>${esc(p.name)} × ${mixNum(p.bins.length)} 柜</strong></div><div><span>总体积</span><strong>${p.cbm.toFixed(2)} CBM</strong></div><div><span>整单合计</span><strong>${mixNum(after)} 箱${p.loose?'':' · '+mixNum(boards)+' 板'}</strong></div></div>
      ${reserveSummary(headline,left.detail,reserveNote)}
      <div class="ot-actions"><button data-show-map>查看装柜图 ↓</button><button type="button" data-edit-lines>修改装柜参数</button></div>
      <small>${choiceNote}${p.weighed?'已按填写重量试排':'重量未填全，请复核载重'}${groups.length?' · 含混箱，见下方尾箱分配，请先试装':''}</small>`;
    out.querySelector('[data-show-map]').onclick=()=>{
      const map=panel.querySelector('details');
      map.open=true;
      map.scrollIntoView({block:'start'});
    };
    function exportMix(){
      const pages=p.bins.map((b,j)=>{
        const sizes=rows.filter(r=>b.items.some(t=>t.i===r.index)).map(r=>modelCell(r)+'　'+[r.w,r.h,r.z].join(' × ')+' mm · '+r.pcs+' 台/箱').join('<br>');
        const mass=p.weighed?'约 '+b.kg.toFixed(1)+' kg':'重量未填全，请复核载重';
        return {title:`第 ${j+1} 柜 / 共 ${p.bins.length} 柜`,
          body:`<small>${loose&&v.reserve?'按柜内容积预留 '+v.reserve+'% · 每柜上限 '+(volumeLimit(p.L,p.B,p.Z,v.reserve)/1e9).toFixed(2)+' CBM · ':''}${esc(headline)}</small>${mixDrawing(p,b,rows,true)}${loadSheet(p,b,rows)}
          <p>${sizes}</p><small>${mass} · ${p.payload?'载重上限 '+p.payload+' kg':'未设载重上限'}
          ${loose?'':' · 栈板 '+v.W+' × '+v.H+' × '+v.base+' mm'}${v.allowance?' · '+allowanceNote(v.allowance):''}</small>`};
      });
      if(groups.length)pages.push({title:'尾箱合并 · 请先试装',body:detail.map(d=>'<p>'+esc(d)+'</p>').join('')});
      factoryFile(p,mode,'整单 '+mixNum(total)+' 台 · '+mixNum(after)+' 箱'+(loose?'':' · '+boards+' 板')+' · '+p.cbm.toFixed(2)+' CBM',pages);
    };
    out.querySelectorAll('[data-idx]').forEach(b=>b.setAttribute('aria-pressed',results[b.dataset.idx]===p));
    const label=`${p.name} · ${p.loose?'散装':'带板'} · ${p.bins.length} 柜 · ${p.cbm.toFixed(2)} CBM`;
    const weight=p.payload<=0?(bin.kg>0?`本柜约 ${bin.kg.toFixed(1)} kg · 未设载重上限`:'未设载重上限'):p.weighed?`本柜约 ${bin.kg.toFixed(1)} / ${p.payload} kg`:'重量未填全，仅按已知重量试排';
    const expanded=!panel.firstChild||!!panel.querySelector('details:first-of-type[open]');
    const boardsOpen=!!panel.querySelector('[data-board-fold][open]');
    panel.innerHTML=`<div class="ot-actions"><h3>本柜明细 <span>${esc(p.name)} · ${p.loose?'散装':'带板'}</span></h3><select aria-label="选择查看的柜号" ${p.bins.length===1?'hidden style="display:none"':''}>${p.bins.map((_,j)=>`<option value="${j}" ${k===j?'selected':''}>第 ${j+1} 柜 / 共 ${p.bins.length} 柜</option>`).join('')}</select></div>
      <div data-manifest>${loadSheet(p,bin,rows)}</div>
      <small>柜内 ${p.L} × ${p.B} × ${p.Z} mm · 门高 ${p.door} mm · ${weight}</small>
      <details class="ot-fold"><summary>第 ${k+1} 柜装柜图与 PDF 导出</summary><div data-drawing></div>${factoryActions(p.name+' · 全部 '+p.bins.length+' 柜')}</details><details class="ot-fold" data-board-fold ${p.loose?'hidden':''}><summary>栈板堆码图</summary><div data-pallets></div></details><button class="primary">复制所有柜的装箱清单</button>`;
    if(boardsOpen&&!p.loose)panel.querySelector('[data-board-fold]').open=true;
    palletViews(panel,p,bin,rows,v);
    const fold=panel.querySelector('details'),host=fold.querySelector('[data-drawing]');
    fold.ontoggle=()=>{if(fold.open&&!host.firstChild){host.innerHTML=mixDrawing(p,bin,rows);highlightPallets(panel);}};
    if(expanded){fold.open=true;fold.ontoggle();}
    panel.querySelector('[data-pdf]').onclick=exportMix;
    panel.querySelector('select').onchange=e=>draw(p,+e.target.value);
    panel.querySelector('button.primary').onclick=e=>copy(e.currentTarget,[label,headline,...left.detail,reserveNote,...extra,text,...p.bins.map((b,j)=>`第 ${j+1} 柜${p.weighed?' · '+b.kg.toFixed(1)+' kg':' · 重量待复核'}\n`+binManifest(p,b,rows)),groups.length?'合箱为尺寸试算，装运前请试装并核实重量。':''].join('\n'));
  }
  out.querySelectorAll('[data-idx]').forEach(b=>b.onclick=()=>draw(results[b.dataset.idx],0));
  if(best)draw(best,0);
}
// Only carton and retail dimensions change display units. Plans and shared records use mm.
const boxKeys=new Set(['cartonAdd','w','h','z','rx','ry','rz','innerX','innerY','innerZ','lengthMm','widthMm','heightMm']);
function boxUnit(el){return el.closest('[data-box-unit]').dataset.boxUnit;}
function shiftDecimal(value,places){
  if(value==null||value==='')return '';
  const [digits,exponent=0]=String(Number(value)).split('e');
  return Number(digits+'e'+(+exponent+places));
}
function displaySize(mm,unit){return unit==='cm'?shiftDecimal(mm,-1):mm;}
function boxLabel(k,label){
  return boxKeys.has(k)?label.replace(/ mm$/,'')+' <span data-box-label></span>':label;
}
function sizeInput(x){return boxKeys.has(x.name||x.dataset.field);}
function readNumber(x){
  if(x.validity.badInput)return NaN;
  if(x.name==='looseOrient')return x.value;
  return x.value&&sizeInput(x)&&boxUnit(x)==='cm'?shiftDecimal(x.value,1):+x.value;
}
function refreshBoxLabels(el){
  const unit=boxUnit(el);
  el.querySelectorAll('[data-box-label]').forEach(x=>x.textContent=unit);
  el.querySelectorAll('[data-field$="Mm"]').forEach(x=>{
    x.setAttribute('aria-label',x.getAttribute('aria-label').replace(/ (mm|cm)$/,' '+unit));
    x.max=displaySize(20000,unit);
  });
}
function wireBoxUnits(el){
  const status=el.querySelector('[data-unit-alert]');
  const buttons=el.querySelectorAll('[data-unit-choice]');
  for(const button of buttons)button.onclick=()=>{
    const unit=button.dataset.unitChoice;
    if(unit===boxUnit(el))return;
    const fields=Array.from(el.querySelectorAll('input')).filter(sizeInput);
    const bad=fields.find(x=>x.validity.badInput);
    if(bad){
      status.textContent='请先补全或清空未输入完整的尺寸，再切换单位。';
      bad.setAttribute('aria-invalid','true');
      if(!bad.closest('[hidden]'))focusFreight(bad);
      return;
    }
    status.textContent='';
    const delta=unit==='cm'?-1:1;
    for(const x of fields){
      if(x.value==='')continue;
      const next=shiftDecimal(x.value,delta);
      if(x.dataset.field)x.defaultValue=shiftDecimal(x.defaultValue,delta);
      x.value=next;
    }
    el.dataset.boxUnit=unit;
    el.querySelector('[name=cartonAdd]').step=unit==='cm'?'0.1':'1';
    buttons.forEach(b=>b.setAttribute('aria-pressed',b===button));
    refreshBoxLabels(el);
    el.querySelectorAll('[data-carton-mm]').forEach(cell=>{
      cell.textContent=cell.dataset.cartonMm.split(',').map(n=>displaySize(+n,unit)).join(' × ');
    });
    el.dispatchEvent(new Event('boxunit'));
  };
  el.addEventListener('input',()=>{status.textContent='';});
}
// The allowance is the total increase per dimension, applied once to fresh plan inputs.
function wireAllowance(root){
  const toggle=root.querySelector('[data-allowance-on]');
  const input=root.querySelector('[name=cartonAdd]');
  const warning=root.querySelector('[data-allowance-error]');
  function change(){
    input.disabled=!toggle.checked;
    if(input.disabled&&(!input.value||input.getAttribute('aria-invalid')==='true'))input.value=displaySize(5,boxUnit(root));
    const mm=input.disabled?0:readNumber(input);
    const invalid=!input.disabled&&(!input.value||!Number.isSafeInteger(mm)||mm<0||mm>20000);
    input.setAttribute('aria-invalid',String(invalid));
    warning.textContent=invalid?'补偿值请填非负数，精确到 1 mm（0.1 cm），且不能超过 20000 mm。':'';
    root.dispatchEvent(new Event('allowancechange'));
  }
  toggle.onchange=change;
  input.oninput=change;
  input.onkeydown=e=>{
    if(e.key!=='Enter'||e.isComposing||e.keyCode===229||input.getAttribute('aria-invalid')==='true')return;
    e.preventDefault();
    focusFreight(root.querySelector('[data-single]:not([hidden]) [name=qty], [data-mixed]:not([hidden]) [name=qty]'));
  };
}
function allowanceMm(host){
  const x=host.closest('[data-box-unit]').querySelector('[name=cartonAdd]');
  return x.disabled?0:x.getAttribute('aria-invalid')==='true'?NaN:readNumber(x);
}
function previewAllowance(node){
  const preview=node.querySelector('[data-effective-size]');
  const mm=allowanceMm(node);
  const dims=['w','h','z'].map(k=>readNumber(node.querySelector('[name='+k+']')));
  preview.hidden=!(mm>0&&dims.every(n=>Number.isSafeInteger(n*2)&&n>0&&n+mm<=20000));
  if(preview.hidden){preview.textContent='';return;}
  const unit=boxUnit(node);
  preview.textContent='试算外尺寸　'+dims.map(n=>displaySize(n+mm,unit)).join(' × ')+' '+unit;
}
function applyAllowance(node,values,mm,prefix){
  if(!Number.isFinite(mm))throw Error('请先修正上方的外箱尺寸补偿值。');
  if(!mm)return;
  for(const [key,label] of [['w','箱长'],['h','箱宽'],['z','箱高']]){
    values[key]+=mm;
    if(values[key]>20000)badField(node.querySelector('[name='+key+']'),prefix+label+'补偿后不能超过 20000 mm');
  }
}
function allowanceNote(mm){
  return mm?'外箱长、宽、高各加 '+mm+' mm，已计入试算外尺寸。':'';
}
function fillCarton(el,d){
  for(const [i,key] of ['pcs','w','h','z','kg'].entries()){
    const x=el.querySelector('[name='+key+']');
    x.value=sizeInput(x)?displaySize(d?.[i]??'',boxUnit(x)):d?.[i]??'';
  }
}
function badField(x,message){
  const error=Error(message);
  error.input=x;
  throw error;
}
function checkFields(node,values,keys,prefix=''){
  const rules={
    qty:['数量',1e9],pcs:['每箱台数',1e6],w:['箱长'],h:['箱宽'],z:['箱高'],
    kg:['箱重',100000,true],cap:['栈板限层',20000,true],looseCap:['散货限层',20000,true],
    looseLimit:['散装限高',50000,true],rx:['彩盒长',20000,true],ry:['彩盒宽',20000,true],rz:['彩盒高',20000,true],
    innerX:['外箱内长',20000,true,'w'],innerY:['外箱内宽',20000,true,'h'],innerZ:['外箱内高',20000,true,'z']
  };
  for(const k of keys){
    const [label,max=20000,optional,outer]=rules[k],n=values[k],x=node.querySelector('[name='+k+']');
    const fail=why=>badField(x,prefix+label+'：'+why);
    if(!Number.isFinite(n))fail('请输入有效数字');
    if(!x.value){if(optional)continue;fail('不能为空');}
    if(boxKeys.has(k)){
      const unit=boxUnit(x);
      if(n<=0||n>max)fail('请填写大于 0 且不超过 '+displaySize(max,unit)+' '+unit+' 的数值');
      if(['w','h','z'].includes(k)&&!Number.isInteger(n*2))fail('箱规请按 0.5 毫米精度填写');
      if(outer&&n>values[outer])fail('不能超过'+rules[outer][0]+' '+displaySize(values[outer],unit)+' '+unit);
    }else if(k==='kg'){
      if(n<0||n>=max)fail('请填 0 到 100000 之间的重量（不含上限），或留空');
    }else if(!Number.isSafeInteger(n)||n<(optional?0:1)||n>max){
      fail('请填写 '+(optional?0:1)+' 到 '+max+' 的整数'+(optional?'，或留空':''));
    }
  }
}
function palletProblem(v){
  for(const [key,label] of [['W','板长'],['H','板宽'],['base','空板高'],['limit','含板限高']]){
    if(!Number.isSafeInteger(v[key])||v[key]<1||v[key]>20000)return label+'须为 1 到 20000 的整数（mm）';
  }
  if(!Number.isFinite(v.tare??0)||v.tare<0||v.tare>=100000)return '板重须小于 100000 kg 且不能为负数，可留空';
  if(v.limit<=v.base)return '含板限高须大于空板高';
  return '';
}
function mixedFreight(el,options,single,choice){
  const initial=k=>single.querySelector('[name='+k+']')?.value??'';
  const numeric=(k,label,value,ph)=>`<label>${boxLabel(k,label)}<input type="number" name="${k}" value="${esc(value)}" min="0" step="any" placeholder="${ph||(['kg','tare','cap','looseCap','looseLimit','rx','ry','rz'].includes(k)||k.startsWith('inner')?'选填':'必填')}"></label>`;
  const orientInit=initial('looseOrient')||'any';
  el.innerHTML=`<div data-result aria-live="polite"></div>
    <div data-mix-editor>
    <div class="ot-mix-bar">
      <span class="ot-caption">型号选填，留空按 A、B、C 排列 · 回车下一项，Shift + 回车上一项</span>
      <label class="ot-toggle-label"><input type="checkbox" data-merge><span class="ot-toggle-track" aria-hidden="true"></span><span>允许尾箱合并</span></label>
    </div>
    <small data-help hidden>只合并整箱之外的余数。需核对单台彩盒尺寸，并至少为一个外箱填写扣除隔板缓冲后的内尺寸。</small>
    <div data-lines></div>
    <button type="button" class="ot-add-btn" data-plus>＋ 添加型号</button>
    <div class="ot-panel ot-param-panel" data-mix-params>
      <div class="ot-pane" data-ppane="pallet" data-mix-pallet>
        <div class="ot-panel-head"><b>栈板参数</b></div>
        <div class="ot-mix-settings">${[['W','板长 mm'],['H','板宽 mm'],['base','空板高 mm'],['limit','含板限高 mm'],['tare','板重 kg']].map(([k,l])=>numeric(k,l,initial(k))).join('')}</div>
        <small>含板限高包括空板高度。每款的栈板限层可在上方单独填写。</small>
      </div>
      <div class="ot-pane" data-ppane="loose" data-mix-loose hidden>
        <div class="ot-panel-head ot-optional"><b>散货设置 <em>选填</em></b><span>没有特殊要求？这里可以全部留空。默认自动最优，允许侧放和立放。仅限正放的货物请选择「正放」。</span></div>
        <div class="ot-loose-row">
          ${numeric('looseLimit','散装限高 mm',initial('looseLimit'),'选填 · 按柜内高')}
          ${numeric('looseCap','全局散装限层',initial('looseCap'),'选填 · 不限 / 按各行')}
        </div>
        ${orientPickerHtml(orientInit)}
        ${reserveField(initial('reserve'))}
        <small>单独填写的限层优先于全局限层。</small>
      </div>
    </div>
    <div class="ot-solve-bar"><button class="primary" data-solve>点击计算方案</button><small>未考虑加固、重心、叉车间隙和纸箱抗压，出货前请复核柜型与承重。</small></div></div>`;
  const lines=el.querySelector('[data-lines]'),out=el.querySelector('[data-result]'),plus=el.querySelector('[data-plus]');
  const merge=el.querySelector('[data-merge]');
  function read(node){
    return Object.fromEntries(Array.from(node.querySelectorAll('input[name]'),x=>[x.name,readNumber(x)]));
  }
  function updateChoice(){
    showLoadFields(el,choice.loose);
  }
  wireOrientPicker(el.querySelector('[data-mix-loose]'),reset);
  merge.onchange=()=>{
    el.querySelector('[data-help]').hidden=!merge.checked;
    lines.querySelectorAll('.ot-inner').forEach(d=>d.hidden=!merge.checked);
    reset();
  };
  let seq=0;
  const editor=el.querySelector('[data-mix-editor]');
  const root=el.closest('[data-box-unit]');
  function showReport(visible){
    editor.hidden=visible;
    if(!el.hidden)freightControls(root,false,visible);
  }
  out.addEventListener('click',e=>{
    if(!e.target.closest('[data-edit-lines]'))return;
    reset();
    const start=root.querySelector('.ot-load-choices');
    start.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    start.scrollIntoView({block:'start'});
  });
  function reset(){
    showReport(false);
    out.replaceChildren();
    el.querySelectorAll('[aria-invalid=true]').forEach(x=>x.removeAttribute('aria-invalid'));
    el.querySelectorAll('[data-field-error]').forEach(x=>x.remove());
  }
  function previewRows(){for(const line of lines.children)previewAllowance(line);}
  el.closest('[data-box-unit]').addEventListener('allowancechange',()=>{reset();previewRows();});
  el.closest('[data-box-unit]').addEventListener('boxunit',()=>{
    previewRows();
    if(out.querySelector('[role=alert]'))reset();
  });
  function relabel(){
    Array.from(lines.children).forEach((line,i)=>{
      const tag=line.querySelector('b');
      line.querySelector('[role=combobox]').placeholder='搜索或手填型号（选填，默认 '+ref(i)+'）';
      tag.textContent=ref(i);tag.style.background=mixColors[i];
      line.querySelector('button').disabled=lines.children.length<=2;
    });
    plus.disabled=lines.children.length>=mixColors.length;reset();
  }
  function add(seed=false){
    const line=el.ownerDocument.createElement('div'),id='ot-mix-'+(++seq);
    line.className='ot-mix-row';
    line.innerHTML=`<div class="ot-actions"><b></b><div class="ot-picker"><input role="combobox" aria-label="型号" aria-controls="${id}" aria-expanded="false" autocomplete="off" placeholder="搜索型号或手填名称"><div id="${id}" role="listbox" hidden></div></div><button type="button" class="ot-ghost-btn">移除</button></div>
      <div class="ot-mix-inputs">${[['qty','数量 / 台'],['pcs','台 / 箱'],['w','箱长 mm'],['h','箱宽 mm'],['z','箱高 mm'],['kg','箱重 kg'],['cap','栈板限层'],['looseCap','散货限层']].map(([k,l])=>numeric(k,l,seed?initial(k):'')).join('')}</div>
      <small data-effective-size hidden></small>
      <div class="ot-inner" ${merge.checked?'':'hidden'}>${[['rx','彩盒长'],['ry','彩盒宽'],['rz','彩盒高'],['innerX','外箱内长'],['innerY','外箱内宽'],['innerZ','外箱内高']].map(([k,l])=>numeric(k,l,'')).join('')}</div>`;
    lines.append(line);refreshBoxLabels(line);
    const search=line.querySelector('[role=combobox]');
    if(seed)search.value=single.querySelector('[role=combobox]').value;
    function setRetail(size){
      ['rx','ry','rz','innerX','innerY','innerZ'].forEach((k,i)=>line.querySelector('[name='+k+']').value=displaySize(size?.[i]??'',boxUnit(line)));
    }
    if(seed)setRetail(options.find(o=>o[0]===search.value)?.[2]);
    const setPack=(d,size)=>{
      setRetail(size);
      fillCarton(line,d);previewAllowance(line);
      reset();
    };
    modelPicker(line,options,setPack,true);
    line.querySelector('button').onclick=()=>{line.remove();relabel();};
    relabel();previewAllowance(line);showLoadFields(el,choice.loose);
    return search;
  }
  add(!!single.querySelector('[role=combobox]').value||single.hasAttribute('data-edited'));add();
  plus.onclick=()=>add().focus();
  el.addEventListener('input',e=>{
    if(e.target.tagName!=='INPUT')return;
    const line=e.target.closest('.ot-mix-row');
    if(line&&sizeInput(e.target))previewAllowance(line);
    reset();
  });
  updateChoice();
  el.closest('[data-box-unit]').addEventListener('loadchoice',()=>{
    const solved=!!out.querySelector('.ot-report');
    reset();updateChoice();
    if(solved&&!el.hidden&&!choice.error)solve(false);
  });
  el.querySelector('[data-solve]').onclick=()=>solve(true);
  function solve(scroll){
    reset();
    try{
      if(choice.error)badField(choice.input,'自定义柜型 · '+choice.error);
      const loose=choice.loose;
      const params=el.querySelector(loose?'[data-mix-loose]':'[data-mix-pallet]');
      const v=read(params);
      if(loose){checkReserve(params,v);checkFields(params,v,['looseLimit','looseCap'],'散货设置 · 全局');}
      else{
        const problem=palletProblem(v);
        if(problem)throw Error('栈板参数 · '+problem);
      }
      v.allowance=allowanceMm(el);
      if(!Number.isFinite(v.allowance)){
        focusFreight(el.closest('[data-box-unit]').querySelector('[name=cartonAdd]'));
        return;
      }
      const rows=Array.from(lines.children,(line,i)=>{
        const r=read(line),prefix='第 '+(i+1)+' 行（'+ref(i)+'）· ';
        r.name=line.querySelector('[role=combobox]').value.trim()||ref(i);
        r[loose?'cap':'looseCap']=0;
        checkFields(line,r,['qty','pcs','w','h','z','kg',loose?'looseCap':'cap'],prefix);
        applyAllowance(line,r,v.allowance,prefix);
        if(merge.checked)checkFields(line,r,['rx','ry','rz','innerX','innerY','innerZ'],prefix);
        return r;
      });
      mixResults(out,rows,v,merge.checked,choice.specs,loose);
      if(out.querySelector('[data-edit-lines]')){
        showReport(true);
        if(scroll)out.querySelector('[data-edit-lines]').focus({preventScroll:true});
      }
      if(scroll)out.scrollIntoView({block:'start'});
    }catch(e){
      const msg=el.ownerDocument.createElement('small');
      msg.className='ot-fail';msg.setAttribute('role','alert');msg.textContent=e.message;
      out.replaceChildren(msg);
      if(!e.input&&scroll)msg.scrollIntoView({block:'center'});
      if(e.input&&scroll){
        if(e.input===choice.input){focusFreight(e.input);return;}
        e.input.setAttribute('aria-invalid','true');
        const hint=msg.cloneNode(true);
        hint.removeAttribute('role');hint.dataset.fieldError='';
        e.input.closest('.ot-mix-row,.ot-pane').append(hint);
        focusFreight(e.input);
        e.input.scrollIntoView({block:'center',inline:'nearest'});
      }
    }
  };
  return {
    snapshot(){
      return Array.from(lines.children,line=>({
        name:line.querySelector('[role=combobox]').value,
        vals:Object.fromEntries(Array.from(line.querySelectorAll('input[name]'),x=>[x.name,x.value]))
      }));
    },
    restore(snap){
      if(!Array.isArray(snap)||!snap.length)return;
      lines.replaceChildren();
      snap.forEach(row=>{
        const search=add(false);
        const line=search.closest('.ot-mix-row');
        setFreightModel(search,row.name||'');
        for(const [k,val] of Object.entries(row.vals||{})){
          const x=line.querySelector('[name='+k+']');
          if(x)x.value=val;
        }
        previewAllowance(line);
      });
      if(lines.children.length<2)add(false);
      relabel();
    },
    fillItems(items){
      lines.replaceChildren();
      const list=items.slice(0,mixColors.length);
      let matchedCount=0;
      for(const it of list){
        const search=add(false);
        const line=search.closest('.ot-mix-row');
        const hit=it.packingList||it.unlisted?null:matchFreightOption(it.model,options);
        setFreightModel(search,hit?hit[0]:(it.model||''),it.packingList);
        if(hit){
          matchedCount++;
          const size=hit[2];
          ['rx','ry','rz','innerX','innerY','innerZ'].forEach((k,i)=>line.querySelector('[name='+k+']').value=displaySize(size?.[i]??'',boxUnit(line)));
          fillCarton(line,hit[1]);
        }
        applyOcrNumbers(line,it,!!hit);
        previewAllowance(line);
      }
      while(lines.children.length<2)add(false);
      relabel();
      reset();
      return matchedCount;
    }
  };
}
const freightColumns=[
  ['model','型号'],['brand','品牌'],['pcs','台/箱',1e6],['netKg','净重 kg',99999.999],['grossKg','毛重 kg',99999.999],
  ['lengthMm','长 mm',20000],['widthMm','宽 mm',20000],['heightMm','高 mm',20000]
];
function teamCarton(r){
  const dims=[r.pcs,r.lengthMm,r.widthMm,r.heightMm,r.grossKg];
  return [r.model,dims.some(x=>x!=null)?dims:null,null,r];
}
function cartonHint(d,record,unit){
  const dimensions=()=>d.slice(1,4).map(n=>displaySize(n,unit)).join(' × ')+' '+unit+' · '+d[0]+' 台/箱';
  if(!record)return d?dimensions():'箱规不完整或有多个版本，请手填';
  const spec=d?.slice(0,4).every(Boolean)?dimensions():'箱规待补';
  return [record.brand||'团队',spec,record.grossKg?'毛重 '+record.grossKg+' kg':'毛重待补'].join(' · ');
}
function focusFreight(input){
  if(!input)return;
  input.focus();
  input.select();
  input.scrollIntoView({block:'nearest',inline:'nearest'});
}
function nextFreightField(e){
  if(e.defaultPrevented||e.key!=='Enter'||e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey)return;
  const pane=e.target.closest('[data-single],[data-mixed],[data-model-grid],[data-custom-space]');
  if(!pane||!e.target.matches('input'))return;
  const fields=Array.from(pane.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not(:disabled):not([readonly])'))
    .filter(x=>!x.closest('[hidden]')&&x.getClientRects().length);
  const i=fields.indexOf(e.target);
  if(i<0)return;
  e.preventDefault();
  if(e.repeat)return;
  const step=e.shiftKey?-1:1;
  let j=i+step;
  if(pane.hasAttribute('data-model-grid')&&pane.closest('[data-library]').querySelector('[data-missing]').checked){
    while(fields[j]?.value&&(!e.shiftKey||fields[j].defaultValue))j+=step;
  }
  if(fields[j])focusFreight(fields[j]);
  else if(!e.shiftKey)pane.closest('[data-library]')?.querySelector('[data-save-models]')?.focus();
}
function freightLibrary(host,store,options){
  const original=options.slice();
  const dialog=host.closest('dialog');
  let dirty=false,busy=false,sha;
  const update=rows=>options.splice(0,options.length,...rows.map(teamCarton),...original);
  const guard=e=>{
    if(busy||(dirty&&!confirm('型号信息尚未保存，放弃修改并关闭？'))){
      e.preventDefault();e.stopImmediatePropagation();
    }
  };
  const close=dialog.querySelector('.odm-tools > .ot-actions button');
  close.addEventListener('click',guard,true);
  dialog.addEventListener('cancel',guard);
  dialog.addEventListener('close',()=>dialog.removeEventListener('cancel',guard),{once:true});
  const status=host.parentNode.querySelector('[data-library-state]');
  async function load(){
    status.textContent='正在加载团队箱规…';
    host.textContent='正在读取型号信息…';
    try{
      const data=await store.read();
      if(!host.isConnected)return;
      if(!data.sha||!Array.isArray(data.rows)||!data.rows.every(r=>typeof r.model==='string'&&r.model.trim()&&
        typeof r.brand==='string'&&freightColumns.slice(2).every(([key,,max])=>r[key]===null||
          (Number.isFinite(r[key])&&r[key]>0&&r[key]<=max&&(key.endsWith('Kg')||Number.isInteger(r[key]))))))throw Error();
      sha=data.sha;
      update(data.rows);
      render(data.rows);
      status.textContent='';
      const active=dialog.ownerDocument.activeElement;
      if(active?.matches('[role=combobox][aria-expanded=true]')&&dialog.contains(active))active.dispatchEvent(new Event('refreshmodels'));
    }catch{
      status.textContent='团队箱规读取失败，可在「型号信息」重试';
      host.innerHTML='<p>未能读取团队型号，仍可使用标准型号或手填箱规。</p><button type="button">重新加载</button>';
      host.querySelector('button').onclick=load;
    }
  }
  function render(rows){
    host.innerHTML=`<div class="ot-actions ot-library-bar">
      <input type="search" aria-label="查找团队型号或品牌" placeholder="搜索型号或品牌">
      <label><input type="checkbox" data-missing>只看待补</label>
      <button type="button" data-add-model>＋ 新增型号</button>
      <button type="button" data-save-models class="primary" disabled>保存修改</button>
      </div>
      <small>回车到下一格，Shift + 回车返回上一格。勾选「只看待补」后，回车直接跳到下一处空白。</small>
      <div class="ot-table ot-model-grid" data-model-grid><table><thead><tr>${freightColumns.map(([k,label])=>'<th>'+boxLabel(k,label)+'</th>').join('')}</tr></thead><tbody></tbody></table></div>
      <div class="ot-actions"><small data-count></small><small role="status"></small></div>`;
    const q=s=>host.querySelector(s),body=q('tbody'),search=q('[type=search]'),missing=q('[data-missing]'),save=q('[data-save-models]'),msg=q('[role=status]');
    const rowHtml=r=>'<tr>'+freightColumns.map(([k,label,max])=>
      `<td><input aria-label="${label}" data-field="${k}" type="${max?'number':'text'}" ${max?'min="0" step="'+(k==='pcs'?'1':'any')+'" max="'+max+'"':'maxlength="80"'} value="${esc(boxKeys.has(k)?displaySize(r[k],boxUnit(host)):r[k])}" placeholder="—"></td>`
    ).join('')+'</tr>';
    body.innerHTML=rows.map(rowHtml).join('');refreshBoxLabels(host);
    function filter(){
      const key=search.value.trim().toLowerCase();
      let shown=0,pending=0;
      for(const row of body.rows){
        const inputs=Array.from(row.querySelectorAll('input'));
        const incomplete=inputs.some(x=>!x.value.trim());
        if(incomplete)pending++;
        row.hidden=(missing.checked&&!incomplete)||!inputs.slice(0,2).some(x=>x.value.toLowerCase().includes(key));
        if(!row.hidden)shown++;
      }
      q('[data-count]').textContent=`显示 ${shown} / ${body.rows.length} 个型号 · ${pending} 个待补`;
    }
    filter();
    let timer;
    search.oninput=e=>{clearTimeout(timer);if(!e.isComposing)timer=setTimeout(filter,150);};
    search.oncompositionend=()=>{clearTimeout(timer);timer=setTimeout(filter,150);};
    missing.onchange=filter;
    search.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){
        e.preventDefault();
        clearTimeout(timer);filter();
        const cells=Array.from(body.querySelectorAll('tr:not([hidden]) input'));
        focusFreight(missing.checked?cells.find(x=>!x.value):cells[0]);
      }
    };
    function changed(){
      dirty=true;save.disabled=false;msg.textContent='有未保存的修改';
    }
    body.oninput=e=>{e.target.removeAttribute('aria-invalid');changed();};
    q('[data-add-model]').onclick=()=>{
      search.value='';missing.checked=false;
      body.insertAdjacentHTML('beforeend',rowHtml({}));refreshBoxLabels(body.lastElementChild);
      filter();changed();focusFreight(body.lastElementChild.querySelector('input'));
    };
    host.stageModels=records=>{
      if(busy)return;
      const existing=Array.from(body.rows,row=>[row.cells[0].firstChild.value,null,null,{brand:row.cells[1].firstChild.value}]);
      let first,count=0;
      for(const record of records){
        if(canonicalOption(record.model,existing)||canonicalOption(record.brand+' '+record.model,existing))continue;
        body.insertAdjacentHTML('beforeend',rowHtml(record));
        existing.push(teamCarton(record));
        first ||= body.lastElementChild;count++;
      }
      if(!count){msg.textContent='这些型号已在列表中。';return;}
      search.value='';missing.checked=false;refreshBoxLabels(host);filter();changed();
      msg.textContent='已预填 '+count+' 个新型号，请核对后点击「保存修改」同步到团队。';
      focusFreight(first.querySelector('input'));
    };
    function invalid(input,reason){
      search.value='';missing.checked=false;filter();focusFreight(input);
      input.setAttribute('aria-invalid','true');
      msg.textContent='第 '+input.closest('tr').rowIndex+' 行 · '+input.getAttribute('aria-label')+'：'+reason;
    }
    save.onclick=async()=>{
      if(busy||!dirty)return;
      const next=[],seen=new Set(),empty=[];
      for(const row of body.rows){
        const inputs=Array.from(row.querySelectorAll('input'));
        if(next.length>=rows.length&&inputs.every(x=>!x.value.trim()&&!x.validity.badInput)){empty.push(row);continue;}
        const record={};
        for(const [i,[k,,max]] of freightColumns.entries()){
          const x=inputs[i],value=x.value.trim();
          if(k==='model'&&(!value||seen.has(value.toLowerCase())))return invalid(x,'请填写不重复的型号');
          const n=max?readNumber(x):null;
          if(max&&(!Number.isFinite(n)||(value&&(n<=0||n>max))))return invalid(x,'请输入大于 0 且不超过 '+x.max+' 的数值，或留空');
          if(value&&boxKeys.has(k)&&!Number.isInteger(n))return invalid(x,'请按 1 毫米精度填写（厘米最多一位小数）');
          if(k==='pcs'&&!Number.isInteger(n))return invalid(x,'请填写整箱台数或留空');
          record[k]=max?(value?n:null):value;
        }
        if(record.netKg&&record.grossKg&&record.netKg>record.grossKg)return invalid(inputs[4],'毛重不能小于净重');
        seen.add(record.model.toLowerCase());next.push(record);
      }
      busy=true;host.inert=true;msg.textContent='正在保存…';
      try{
        sha=await store.write(next,sha);
        update(next);dirty=false;
        rows=next;
        empty.forEach(row=>row.remove());
        body.querySelectorAll('input').forEach(x=>x.defaultValue=x.value=x.value.trim());
        filter();save.disabled=true;
        msg.textContent='已保存到团队。重新选择型号即可带入新箱规。';
      }catch(err){
        msg.textContent=err.message||'保存失败，请重试';
      }finally{busy=false;host.inert=false;}
    };
  }
  return load();
}
// Normalize only the model identity. A packing list is authoritative for
// carton quantities, dimensions and gross weights, including partial cartons.
function canonicalOption(value,options){
  const key=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s._\-]+/g,'');
  const target=key(value);
  if(!target)return null;
  const hits=options.filter(([name,,,record])=>key(name)===target||
    (record?.brand&&key(record.brand)+key(name)===target));
  const team=hits.filter(o=>o[3]);
  return team.length===1?team[0]:!team.length&&hits.length===1?hits[0]:null;
}
function setFreightModel(input,name,packingList=false){
  input.dispatchEvent(new CustomEvent('setfreightmodel',{detail:{name,packingList}}));
}
function matchFreightOption(rawModel,options){
  const raw=String(rawModel||'').trim();
  if(!raw)return null;
  const canonical=canonicalOption(raw,options);
  if(canonical)return canonical;
  const cleaned=raw.replace(/^cudy[\s\-_]+/i,'').trim();
  const lc=cleaned.toLowerCase();
  const exact=options.find(o=>o[0].toLowerCase()===lc);
  if(exact)return exact;
  const baseOf=s=>String(s||'').trim().replace(/\s+(?:v?\d+(?:\.\d+)?|eu|us|uk|au|jp|cn)$/i,'').trim().toLowerCase();
  const baseTarget=baseOf(cleaned);
  const byBase=options.filter(o=>baseOf(o[0])===baseTarget);
  if(byBase.length)return byBase.find(o=>o[1]?.length>=4)||byBase[0];
  const norm=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const nTarget=norm(cleaned);
  if(nTarget.length>=2){
    const byNorm=options.filter(o=>norm(baseOf(o[0]))===nTarget||norm(o[0])===nTarget);
    if(byNorm.length)return byNorm.find(o=>o[1]?.length>=4)||byNorm[0];
  }
  const token=(cleaned.match(/[A-Za-z]{1,4}\d{2,5}[A-Za-z0-9-]*/)||[])[0];
  if(token){
    const tNorm=norm(token);
    const byTok=options.filter(o=>norm(baseOf(o[0]))===tNorm||norm(o[0].split(/\s+/)[0])===tNorm);
    if(byTok.length)return byTok.find(o=>o[1]?.length>=4)||byTok[0];
  }
  return null;
}
function applyOcrNumbers(node,it,hasCatalogPack=false){
  const unit=boxUnit(node);
  const setVal=(k,v,onlyIfEmpty=false)=>{
    const x=node.querySelector('[name='+k+']');
    if(!x||v==null||v==='')return;
    if(onlyIfEmpty&&x.value)return;
    x.value=v;
  };
  if(it.qty>0)setVal('qty',it.qty,false);
  if(it.pcs>0)setVal('pcs',it.pcs,hasCatalogPack);
  if(it.wMm>0&&it.hMm>0&&it.zMm>0){
    setVal('w',displaySize(it.wMm,unit),hasCatalogPack);
    setVal('h',displaySize(it.hMm,unit),hasCatalogPack);
    setVal('z',displaySize(it.zMm,unit),hasCatalogPack);
  }
  if(it.kg!=null&&it.kg>0)setVal('kg',it.kg,hasCatalogPack);
}
function compressPastedImage(blob){
  return new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(blob);
    const img=new Image();
    img.onload=()=>{
      try{
        const wide=img.naturalWidth>=1200;
        const maxSide=wide?2000:800;
        let w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
        if(!w||!h)throw Error('无法读取截图尺寸');
        if(Math.max(w,h)>maxSide){
          const r=maxSide/Math.max(w,h);
          w=Math.round(w*r);h=Math.round(h*r);
        }
        const canvas=document.createElement('canvas');
        canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d');
        ctx.fillStyle='#ffffff';
        ctx.fillRect(0,0,w,h);
        ctx.drawImage(img,0,0,w,h);
        let dataUrl=canvas.toDataURL('image/jpeg',wide?0.88:0.72);
        if(dataUrl.length>1850000)dataUrl=canvas.toDataURL('image/jpeg',0.55);
        resolve({dataUrl,wide});
      }catch(err){reject(err);}
      finally{URL.revokeObjectURL(url);}
    };
    img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('无法解析剪贴板图片'));};
    img.src=url;
  });
}
function parsePastedFreightText(text){
  const lines=String(text||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(!lines.length)return [];
  const items=[];
  for(const line of lines){
    if(/^(?:型号|model|sku|item|product|品名|序号|no\.?|合计|总计|total)\b/i.test(line)&&!/\d{2,}/.test(line))continue;
    const cols=line.split(/\t+/).map(s=>s.trim()).filter(Boolean);
    let model='',qty=null;
    if(cols.length>=2){
      for(const c of cols){
        if(!model&&/[A-Za-z]/.test(c)&&!/^(?:pcs|台|箱|ctn|set|unit|ea|usd|rmb|cny)$/i.test(c))model=c;
        else if(qty===null){
          const m=c.match(/^(\d[\d,]*)\s*(?:pcs|台|套|个|ea|units?)?$/i);
          if(m){const n=Number(m[1].replace(/,/g,''));if(Number.isSafeInteger(n)&&n>0&&n<=1e9)qty=n;}
        }
      }
    }else{
      const m=line.match(/([A-Za-z][A-Za-z0-9\-_.\/]{1,30}(?:\s+(?:v?\d+(?:\.\d+)?|pro|plus|outdoor|odu|eu|us))?)\s*(?:[*×xX:：,\s]+)\s*(\d[\d,]*)\s*(?:pcs|台|套|个|units?)?/i);
      if(m){
        model=m[1].trim();
        const n=Number(m[2].replace(/,/g,''));
        if(Number.isSafeInteger(n)&&n>0&&n<=1e9)qty=n;
      }
    }
    if(model&&qty>0)items.push({model,qty});
  }
  return items.slice(0,20);
}
// Excel can put both a bitmap and a table on the clipboard.
function hasSimpleFreightTable(text){
  const rows=text.trim().split(/\r?\n/);
  if(!rows.length||rows.length>13)return false;
  if(/^(model|型号|sku|产品型号)\s*\t\s*(数量|qty|quantity|数量（台）|pcs)$/i.test(rows[0]))rows.shift();
  return rows.length>0&&rows.length<=12&&rows.every(line=>
    /^[A-Za-z][^\t]*\d[^\t]*\t\s*[1-9][\d,]*\s*(?:pcs|台)?\s*$/i.test(line)
  )&&parsePastedFreightText(text).length===rows.length;
}
function freightDeadline(promise,ms){
  let timer;
  return Promise.race([promise,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),ms);})])
    .finally(()=>clearTimeout(timer));
}
function freightControls(el,library,report){
  for(const selector of ['.ot-allowance','.ot-load-choices','.ot-input-kind h3','.ot-paste-bar'])
    el.querySelector(selector).hidden=library||report;
  el.querySelector('.ot-box-units').hidden=report;
  el.querySelector('[data-library-state]').hidden=report;
}
function freight(el,products,store){
  const options=cartonOptions(products).slice();
  el.dataset.boxUnit='cm';
  el.innerHTML=`${loadChoicesHtml()}<div class="ot-freight-head"><div class="ot-input-kind"><h3><span>3</span>货物</h3><div class="ot-mode"><button aria-pressed="true">单型号</button><button aria-pressed="false">多型号混装</button>${store?'<button aria-pressed="false">型号信息</button>':''}</div></div>
    <div class="ot-box-units" role="group" aria-label="箱规单位"><span>箱规单位</span>
      <button type="button" data-unit-choice="cm" aria-pressed="true">厘米 cm</button>
      <button type="button" data-unit-choice="mm" aria-pressed="false">毫米 mm</button>
    </div></div>
    <div class="ot-paste-bar" data-paste-bar data-state="idle" aria-live="polite">
      <span data-paste-text><b>⌘V / Ctrl+V</b> 粘贴 Excel / WPS 装箱单或截图 · 建议连表头复制，优先读取单元格</span>
      <button type="button" class="ot-ghost-btn" data-paste-undo hidden>撤销填入</button>
    </div>
    <div class="ot-allowance">
      <label class="ot-toggle-label"><input type="checkbox" checked data-allowance-on><span class="ot-toggle-track" aria-hidden="true"></span>外箱尺寸补偿</label>
      <label class="ot-allowance-value">长、宽、高各加<input type="number" name="cartonAdd" min="0" step="0.1" value="0.5" aria-describedby="ot-allowance-note"><span data-box-label>cm</span></label>
      <span id="ot-allowance-note">默认按折线尺寸补偿。已填实测外尺寸时请关闭。</span>
      <small class="ot-fail" data-allowance-error role="alert"></small>
    </div>
    <small class="ot-fail" data-unit-alert role="alert"></small><small data-library-state role="status"></small><div data-single></div><div data-mixed hidden></div><div data-library hidden></div>`;
  const single=el.querySelector('[data-single]'),mixed=el.querySelector('[data-mixed]'),library=el.querySelector('[data-library]'),buttons=el.querySelectorAll('.ot-mode button');
  const pasteBar=el.querySelector('[data-paste-bar]'),pasteText=el.querySelector('[data-paste-text]'),pasteUndo=el.querySelector('[data-paste-undo]');
  wireBoxUnits(el);
  wireAllowance(el);
  const choice=wireLoadChoices(el);
  const singleApi=singleFreight(single,options,choice);
  let mixedApi=null;
  let lastSnap=null;
  let ocrBusy=false,lastImage=null;
  const loadReader=()=>import('./freight-local.js?v=5-a65f0307');
  const local=store&&typeof createImageBitmap==='function'&&typeof WebAssembly==='object'&&!navigator.connection?.saveData
    ?loadReader().catch(()=>null):null;
  local?.then(engine=>engine?.warm()).catch(()=>{});
  let editVersion=0;
  function edited(){
    editVersion++;lastImage=null;retry.hidden=true;
  }
  el.addEventListener('input',edited);
  el.addEventListener('click',e=>{
    if(e.target.closest('.ot-mode button,[data-plus],[data-solve],.ot-mix-row button,[data-orient],[data-loading],[data-fleet]'))edited();
  });
  const draft=document.createElement('button');
  draft.type='button';draft.className='ot-ghost-btn';draft.hidden=true;
  pasteBar.append(draft);
  const retry=document.createElement('button');
  retry.type='button';retry.className='ot-ghost-btn';retry.textContent='改用云端识别';retry.hidden=true;
  pasteBar.append(retry);
  retry.onclick=()=>{if(lastImage)void handleImageFile(lastImage,true);};
  const switchTab=i=>{
    single.hidden=i!==0;mixed.hidden=i!==1;library.hidden=i!==2;
    freightControls(el,i===2,i===1&&!!mixed.querySelector('[data-mix-editor][hidden]'));
    buttons.forEach((btn,j)=>btn.setAttribute('aria-pressed',i===j));
    if(i===1&&!mixedApi)mixedApi=mixedFreight(mixed,options,single,choice);
  };
  el.addEventListener('keydown',nextFreightField);
  const libraryReady=store?freightLibrary(library,store,options):null;
  buttons.forEach((b,i)=>b.onclick=()=>switchTab(i));
  function setPasteStatus(state,html,showUndo=false){
    draft.hidden=true;draft.onclick=null;
    pasteBar.dataset.state=state;
    retry.hidden=true;lastImage=null;
    pasteText.innerHTML=html;
    pasteUndo.hidden=!showUndo;
  }
  pasteUndo.onclick=()=>{
    if(!lastSnap)return;
    const snap=lastSnap;lastSnap=null;
    switchTab(snap.tab);
    if(snap.tab===1&&mixedApi)mixedApi.restore(snap.data);
    else if(snap.tab===0)singleApi.restore(snap.data);
    setPasteStatus('idle','已撤销填入 · 可用 <b>⌘V / Ctrl+V</b> 重新粘贴表格或截图',false);
  };
  async function handleImageFile(file,forceCloud=false,clipboard=null){
    if(ocrBusy)return;
    if(!clipboard&&!window.ODMMember?.parseFreightImage){
      setPasteStatus('err','请先登录团队账号后再使用截图自动填表。',false);
      return;
    }
    ocrBusy=true;
    const started=performance.now(),version=editVersion;
    const stale=()=>{
      if(!el.isConnected)return true;
      if(version===editVersion&&library.hidden)return false;
      setPasteStatus('idle','表单已更改，已保留现有内容。需要识别时请重新粘贴。');
      return true;
    };
    try{
      setPasteStatus('busy',clipboard?'正在读取表格…':'正在读取截图…');
      if(clipboard){
        const reader=await loadReader();
        const rows=reader.clipboardPacking(clipboard.text,clipboard.html);
        if(stale())return;
        if(rows?.checkFailed||(!rows&&!file)){
          setPasteStatus('err','装箱单列或数值不匹配，已保留原数据。请复制从 MARKS 到 CBM 的完整明细，包含合箱各行。');
          return;
        }
        if(rows)return await fillRecognized(rows,rows,'');
        if(!window.ODMMember?.parseFreightImage)throw Error('请先登录团队账号后再使用截图识别。');
      }
      const {dataUrl,wide}=await compressPastedImage(file);
      const quick=local&&!forceCloud&&file.size<12000000
        ?await freightDeadline(local.then(async engine=>{
          if(!engine||!await freightDeadline(engine.warm(),wide?15000:220))return null;
          if(stale())return null;
          return engine.recognize(file,options,canonicalOption);
        }).catch(()=>null),wide?19000:1600):null;
      if(stale())return;
      if(quick?.checkFailed){
        setPasteStatus('err','装箱单未通过数量、毛重或体积校验，未覆盖原数据。请保留表头及全部明细后再试。');
        lastImage=file;retry.hidden=false;
        return;
      }
      if(!quick)setPasteStatus('busy',`<img class="ot-paste-thumb" src="${dataUrl}" alt="">正在云端识别型号与数量…`);
      const res=quick?{items:quick}:await window.ODMMember.parseFreightImage({image:dataUrl});
      if(stale())return;
      const items=Array.isArray(res?.items)?res.items.filter(x=>x&&(x.model||x.qty>0)):[];
      if(!items.length){
        setPasteStatus('err','未在截图中识别到明确的型号或数量，请裁剪包含型号和数量的区域后重试。',false);
        return;
      }
      await fillRecognized(items,quick,dataUrl);
    }catch(err){
      if(!stale())setPasteStatus('err',esc(err?.message||'识别失败，请重试。'),false);
    }finally{
      ocrBusy=false;
    }
    async function fillRecognized(items,quick,dataUrl){
      const drafts=new Map();
      if(items.some(it=>it.packingList||it.unlisted)){
        if(libraryReady)await freightDeadline(libraryReady,3000);
        if(stale())return;
        for(const item of items){
          if(item.parts){
            item.model='合箱 '+(item.ship||'')+' · '+item.parts.map(part=>
              (canonicalOption(part.model,options)?.[0]||part.model)+'×'+part.qty).join(' / ');
            continue;
          }
          const match=canonicalOption(item.model,options);
          if(match){item.model=match[0];item.unlisted=false;}
          if(!match?.[3]&&item.model){
            const brand=options.find(o=>o[3]?.brand&&item.model.toLowerCase().startsWith(o[3].brand.toLowerCase()+' '))?.[3].brand||'';
            const model=brand?item.model.slice(brand.length).trim():item.model;
            const key=model.toLowerCase();
            if(!drafts.has(key)||item.cartons>drafts.get(key).cartons)
              drafts.set(key,{model,brand,cartons:item.cartons,pcs:item.pcs,grossKg:item.kg,netKg:item.netKg,
                lengthMm:item.wMm,widthMm:item.hMm,heightMm:item.zMm});
          }
        }
      }
      const curTab=!mixed.hidden?1:0;
      lastSnap={tab:curTab,data:curTab===1&&mixedApi?mixedApi.snapshot():singleApi.snapshot()};
      let matchedCount=0;
      if(items.length>=2||curTab===1){
        switchTab(1);
        matchedCount=mixedApi.fillItems(items);
      }else{
        switchTab(0);
        matchedCount=singleApi.fillItem(items[0])?1:0;
      }
      const preview=items.slice(0,4).map(it=>esc(it.model||'未命名')+(it.qty?' × '+mixNum(it.qty):'')).join('、')+(items.length>4?' 等':'');
      const packing=quick?.[0]?.packingList;
      const matchHint=packing?` · 合计 ${mixNum(items.reduce((n,it)=>n+it.cartons,0))} 箱 / ${mixNum(items.reduce((n,it)=>n+it.qty,0))} 件 · 已按原单逐行填入箱规和单箱毛重${allowanceMm(el)?'，若为实测外尺寸请关闭补偿':''}`:matchedCount?` · 其中 ${matchedCount} 款已自动匹配外箱尺寸`:' · 未匹配到库内箱规，请补填外箱尺寸';
      const sec=` · ${!dataUrl?'表格直读':quick?'本机':'云端'} ${((performance.now()-started)/1000).toFixed(2)} 秒 · 请核对型号和数量`;
      const thumb=dataUrl?`<img class="ot-paste-thumb" src="${dataUrl}" alt="">`:'';
      const tail=packing?items.filter(it=>it.parts||it.cartons===1).map(it=>
        `<small style="flex-basis:100%">${it.parts?esc(it.model):esc([it.ship,it.model].filter(Boolean).join(' · '))} · ${it.qty} 件 / ${it.cartons} 箱 · ${it.kg} kg/箱</small>`).join(''):'';
      setPasteStatus('ok',`${thumb}已自动填入 <b>${items.length}</b> ${packing?'行':'款'}（${preview}）${matchHint}${sec}${tail}`,true);
      if(drafts.size&&library.stageModels){
        draft.textContent='预填 '+drafts.size+' 个库外型号到型号信息';
        draft.hidden=false;
        draft.onclick=()=>{switchTab(2);library.stageModels([...drafts.values()]);draft.hidden=true;};
      }
      if(quick&&!packing){lastImage=file;retry.hidden=false;}
    }
  }
  const onPaste=e=>{
    if(!el.isConnected){document.removeEventListener('paste',onPaste);return;}
    if(!el.offsetParent||!library.hidden)return;
    const list=Array.from(e.clipboardData?.items||[]);
    const imgItem=list.find(it=>it.kind==='file'&&it.type.startsWith('image/'));
    const text=e.clipboardData?.getData('text/plain')||'';
    const html=e.clipboardData?.getData('text/html')||'';
    if((text.includes('\t')&&(text.split('\n').some(line=>line.split('\t').length>=14)||(/ctn/i.test(text)&&/cbm/i.test(text))||text.includes('\n')&&text.includes('"')&&text.split('\t',14).length===14))||(/<table\b/i.test(html)&&/ctn/i.test(html)&&/cbm/i.test(html))){
      e.preventDefault();
      if(text.length>500000||html.length>3000000){setPasteStatus('err','请只复制装箱单表头和明细。');return;}
      void handleImageFile(imgItem?.getAsFile(),false,{text,html});
      return;
    }
    if(imgItem&&!hasSimpleFreightTable(text)){
      const file=imgItem.getAsFile();
      if(!file)return;
      e.preventDefault();
      void handleImageFile(file);
      return;
    }
    const inField=e.target&&/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if(!text||(inField&&!text.includes('\n')&&!text.includes('\t')))return;
    const items=parsePastedFreightText(text);
    if(!items.length)return;
    editVersion++;
    e.preventDefault();
    const curTab=!mixed.hidden?1:0;
    lastSnap={tab:curTab,data:curTab===1&&mixedApi?mixedApi.snapshot():singleApi.snapshot()};
    let matchedCount=0;
    if(items.length>=2||curTab===1){
      switchTab(1);
      matchedCount=mixedApi.fillItems(items);
    }else{
      switchTab(0);
      matchedCount=singleApi.fillItem(items[0])?1:0;
    }
    const preview=items.slice(0,4).map(it=>esc(it.model)+' × '+mixNum(it.qty)).join('、')+(items.length>4?' 等 '+items.length+' 款':'');
    const matchHint=matchedCount?` · 其中 ${matchedCount} 款已自动匹配外箱尺寸`:' · 未匹配到库内箱规，请补填外箱尺寸';
    setPasteStatus('ok',`已秒填 <b>${items.length}</b> 款（${preview}）${matchHint}`,true);
  };
  document.addEventListener('paste',onPaste);
  el.addEventListener('dragover',e=>{
    if(!library.hidden)return;
    if(Array.from(e.dataTransfer?.items||[]).some(it=>it.kind==='file'&&it.type.startsWith('image/'))){
      e.preventDefault();
      pasteBar.classList.add('ot-paste-drop');
    }
  });
  el.addEventListener('dragleave',e=>{if(!el.contains(e.relatedTarget))pasteBar.classList.remove('ot-paste-drop');});
  el.addEventListener('drop',e=>{
    pasteBar.classList.remove('ot-paste-drop');
    if(!library.hidden)return;
    const file=Array.from(e.dataTransfer?.files||[]).find(f=>f.type.startsWith('image/'));
    if(!file)return;
    e.preventDefault();
    void handleImageFile(file);
  });
}
function singleFreight(el,options,choice){
  const cargoFields=[['qty','订单数量 · 台',3000,'必填'],['pcs','每箱台数',40,'必填'],['kg','每箱毛重 kg','','选填'],['w','箱长 mm',415,'必填'],['h','箱宽 mm',297,'必填'],['z','箱高 mm',283,'必填']];
  const palletFields=[['W','板长 mm',1200,'必填'],['H','板宽 mm',1000,'必填'],['base','空板高 mm',150,'必填'],['limit','含板限高 mm',2000,'必填'],['cap','栈板限层','','自动'],['tare','空板重 kg','','选填']];
  const renderFields=list=>list.map(([k,l,v,ph])=>`<label>${boxLabel(k,l)}<input type="number" name="${k}" min="0" step="any" value="${boxKeys.has(k)?displaySize(v,boxUnit(el)):v}" placeholder="${ph}"></label>`).join('');
  el.innerHTML=`<div class="ot-grid ot-single-grid">
    <div class="ot-left-col">
      <div class="ot-panel">
        <div class="ot-panel-head"><b>货物与外箱</b><span data-entry-tip>示例数据 · 可选型号或直接修改</span></div>
        <div class="ot-picker"><input type="search" aria-label="从规格库搜索型号" autocomplete="off" role="combobox" aria-controls="ot-models" aria-expanded="false" aria-autocomplete="list" placeholder="搜索型号或品牌，自动带入箱规"><div id="ot-models" role="listbox" hidden></div></div>
        <div class="ot-fields">${renderFields(cargoFields)}</div>
        <small data-effective-size hidden></small>
      </div>
      <div class="ot-panel ot-param-panel" data-single-params>
        <div class="ot-pane" data-ppane="pallet">
          <div class="ot-panel-head"><b>栈板参数</b><span>含板限高包括空板高度</span></div>
          <div class="ot-fields">${renderFields(palletFields)}</div>
          <div data-height aria-live="polite"></div>
        </div>
        <div class="ot-pane" data-ppane="loose" data-single-loose hidden>
          <div class="ot-panel-head ot-optional"><b>散货设置 <em>选填</em></b><span>没有特殊要求？这里可以全部留空。默认自动最优，允许侧放和立放。仅限正放的货物请选择「正放」。</span></div>
          <div class="ot-loose-row">
            <label>散装限高 mm<input type="number" name="looseLimit" min="0" step="1" value="" placeholder="选填 · 按柜内高"></label>
            <label>散装限层<input type="number" name="looseCap" min="0" step="1" value="" placeholder="选填 · 不限"></label>
          </div>
          ${orientPickerHtml()}
          ${reserveField()}

        </div>
      </div>
    </div>
    <div class="ot-answer">
      <div data-cabinets aria-live="polite"></div>
      <div class="ot-detail-card">
        <h3 data-detail-title></h3>
        <div data-stack-info></div>
        <div data-loose-info hidden></div>
      </div>
    </div>
  </div>
  <div class="ot-drawings-stack">
    <div data-diagrams></div>
    <details class="ot-fold ot-preview"><summary>栈板堆码图与尺寸</summary><div class="ot-box"><div class="ot-actions"><b>栈板视图</b><button data-view>看堆码</button></div><div data-plan></div></div></details>
  </div>`;
  refreshBoxLabels(el);
  const out=el.querySelector('[data-plan]'), toggle=el.querySelector('[data-view]');
  const heights=el.querySelector('[data-height]'),cabinets=el.querySelector('[data-cabinets]');
  const info=el.querySelector('[data-stack-info]'),looseInfo=el.querySelector('[data-loose-info]');
  const detailCard=el.querySelector('.ot-detail-card');
  let side=false,tail=false;
  const stackDrawing=el.querySelector('.ot-preview');
  el.closest('[data-box-unit]').addEventListener('loadchoice',run);
  wireOrientPicker(el.querySelector('[data-single-loose]'),()=>run());
  function run(){
    el.querySelectorAll('[aria-invalid=true]').forEach(x=>x.removeAttribute('aria-invalid'));
    previewAllowance(el);
    info.replaceChildren();
    looseInfo.replaceChildren();
    const loose=choice.loose;
    showLoadFields(el,loose);
    info.hidden=loose;looseInfo.hidden=!loose;
    stackDrawing.hidden=loose;
    detailCard.hidden=false;
    el.querySelector('[data-detail-title]').textContent=loose?'散货堆放明细':'堆板明细';
    try{
      const v=Object.fromEntries(Array.from(el.querySelectorAll('input[name]'),x=>[x.name,readNumber(x)]));
      if(choice.error)throw Error('自定义柜型 · '+choice.error);
      checkFields(el,v,['qty','pcs','kg','w','h','z',...(loose?['looseLimit','looseCap']:['cap'])],'单型号 · ');
      v.allowance=allowanceMm(el);
      applyAllowance(el,v,v.allowance,'单型号 · ');
      if(loose){
        checkReserve(el,v);
        cabinet(cabinets,v,null,choice.specs,true);
        detailCard.hidden=!looseInfo.hasChildNodes();
        return;
      }
      const max=v.limit>v.base?Math.floor((v.limit-v.base)/v.z):0;
      el.querySelector('[name=cap]').placeholder=max>0?'自动 · '+max+' 层':'自动';
      v.cap=v.cap||max;
      const problem=palletProblem(v);
      if(problem)throw Error(problem);
      if(max<1)throw Error('含板限高不足一层，至少需要 '+(v.base+v.z)+' mm。');
      const p=loadPlan(v);
      const used=p.full?p.layers:p.tail,high=v.base+used*v.z;
      heights.innerHTML=`<strong>限高可堆 ${max} 层 · 满高 ${v.base+max*v.z} mm</strong>
          <div>本单最高 ${used} 层 · 含板 ${high} mm（${+(high/1000).toFixed(3)} m）</div>
          <div class="ot-meter"><i style="width:${100*v.base/v.limit}%"></i><i style="width:${100*used*v.z/v.limit}%"></i></div>
          <small>空板 ${v.base/10} cm ＋ ${used} 层 × ${v.z} mm，剩余 ${v.limit-high} mm${p.full&&p.rest?` · 尾板 ${p.tail} 层（${v.base+p.tail*v.z} mm）`:''}</small>`;
      cabinet(cabinets,v,p,choice.specs,false);
      const both=p.full&&p.rest;
      const view=measured(v,p,side,tail&&both);
      out.innerHTML=`${both?`<div class="ot-switch"><button aria-pressed="${!tail}">满板 · ${p.layers} 层</button><button aria-pressed="${tail}">尾板 · ${p.tail} 层</button></div>`:''}${view.html}`;
      const stackRow=(name,count,boxes,layers)=>`<tr><th scope="row">${name}</th><td>${mixNum(count)}</td><td>${boxes}</td><td>${layers}</td><td>${mixNum(v.base+layers*v.z)}</td></tr>`;
      info.innerHTML=`${reportTable('堆板明细',['类型','板数','箱/板','层数','含板高 mm'],(p.full?stackRow('满板',p.full,p.n*p.layers,p.layers):'')+(p.rest?stackRow('尾板',1,p.rest,p.tail):''))}
        <div class="ot-detail-foot"><small>每层最多 ${p.n} 箱${v.qty%v.pcs?' · 末箱 '+v.qty%v.pcs+' 台':''}${v.kg&&v.tare?' · 含板毛重 '+(Math.ceil(v.qty/v.pcs)*v.kg+(p.full+Number(!!p.rest))*v.tare).toFixed(1)+' kg':''}</small><button type="button" data-copy-pallet>复制栈板</button></div>`;
      out.querySelectorAll('.ot-switch button').forEach((btn,i)=>btn.onclick=()=>{tail=!!i;run();});
      info.querySelector('[data-copy-pallet]').onclick=e=>copy(e.currentTarget,[cartonDescription(v),p.summary,measured(v,p,false,false).details,...(both?[measured(v,p,false,true).details]:[])].join('\n'));
    }catch(e){e.input?.setAttribute('aria-invalid','true');detailCard.hidden=true;heights.replaceChildren();el.querySelector('[data-diagrams]').replaceChildren();cabinets.textContent=out.textContent=e.message;}
  }
  el.closest('[data-box-unit]').addEventListener('boxunit',run);
  el.closest('[data-box-unit]').addEventListener('allowancechange',run);
  function markEntered(){
    el.dataset.edited='';
    el.querySelector('[data-entry-tip]').textContent='回车下一项 · Shift + 回车上一项';
  }
  const clearModel=modelPicker(el,options,d=>{
    markEntered();
    fillCarton(el,d);
    run();
  });
  toggle.onclick=()=>{side=!side;toggle.textContent=side?'看俯视':'看堆码';run();};
  el.oninput=e=>{
    const key=e.target.name;
    if(!key)return;
    if(['qty','pcs','kg','w','h','z'].includes(key))markEntered();
    if(key==='limit')el.querySelector('[name=cap]').value='';
    if(['pcs','w','h','z'].includes(key))clearModel();
    run();
  };
  run();
  return {
    snapshot(){
      return {
        name:el.querySelector('[role=combobox]').value,
        vals:Object.fromEntries(Array.from(el.querySelectorAll('input[name]'),x=>[x.name,x.value]))
      };
    },
    restore(snap){
      if(!snap)return;
      setFreightModel(el.querySelector('[role=combobox]'),snap.name||'');
      for(const [k,val] of Object.entries(snap.vals||{})){
        const x=el.querySelector('[name='+k+']');
        if(x)x.value=val;
      }
      run();
    },
    fillItem(it){
      markEntered();
      const hit=it.packingList||it.unlisted?null:matchFreightOption(it.model,options);
      setFreightModel(el.querySelector('[role=combobox]'),hit?hit[0]:(it.model||''),it.packingList);
      fillCarton(el,hit?.[1]);
      applyOcrNumbers(el,it,!!hit);
      run();
      return !!hit;
    }
  };
}

async function copy(button,value){
  try{await navigator.clipboard.writeText(value);button.textContent='已复制';}
  catch{button.textContent='请手动选择并复制';}
}
let excel;
async function readFile(file){
  if(file.size>12*1024*1024)throw Error('请使用 12 MB 以内的文件。');
  if(/\.(txt|csv|tsv)$/i.test(file.name))return file.text();
  const buf=await file.arrayBuffer(), lines=[];
  if(/\.xlsx$/i.test(file.name)){
    const dv=new DataView(buf);
    let end=dv.byteLength-22;
    while(end>=0&&dv.getUint32(end,true)!==0x06054b50)end--;
    if(end<0)throw Error('无法读取 Excel 文件。');
    let pos=dv.getUint32(end+16,true),sum=0;
    for(let i=0;i<dv.getUint16(end+10,true);i++){
      if(i>500||dv.getUint32(pos,true)!==0x02014b50||(sum+=dv.getUint32(pos+24,true))>32*1024*1024)throw Error('工作簿过大，请精简后再试。');
      pos+=46+dv.getUint16(pos+28,true)+dv.getUint16(pos+30,true)+dv.getUint16(pos+32,true);
    }
  }
  if(/\.xlsx?$/i.test(file.name)){
    if(!window.XLSX)await (excel ||= new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.onload=resolve;script.onerror=()=>{excel=null;reject(Error('Excel 组件加载失败，请重试。'));};
      script.src='./vendor/sheetjs/xlsx.full.min.js';document.head.append(script);
    }));
    const X=window.XLSX,wb=X.read(buf,{type:'array',cellStyles:true,cellFormula:false,cellHTML:false,cellDates:true});
    let total=0;
    wb.SheetNames.forEach((name,i)=>{
      if(wb.Workbook?.Sheets?.[i]?.Hidden)return;
      const sh=wb.Sheets[name];if(!sh['!ref'])return;
      // Visit populated cells only. A formatted blank region may span the entire sheet.
      const populated=new Map();
      for(const address of Object.keys(sh)){
        if(address.startsWith('!')||sh[address]?.v==null||sh[address].t==='z')continue;
        const {r,c}=X.utils.decode_cell(address);
        if(sh['!rows']?.[r]?.hidden)continue;
        if(!populated.has(r))populated.set(r,[]);
        populated.get(r).push([c,sh[address]]);
      }
      if(!populated.size)return;
      lines.push('【工作表 '+name+'】');
      for(const r of [...populated.keys()].sort((a,b)=>a-b)){
        const cells=[];
        for(const [c,cell] of populated.get(r)){
          const v=cell.t==='d'&&cell.v instanceof Date?[cell.v.getFullYear(),String(cell.v.getMonth()+1).padStart(2,'0'),String(cell.v.getDate()).padStart(2,'0')].join('-'):cell.t==='e'?'[公式错误]':cell.t==='n'&&/^0{2,}$/.test(cell.z||'')?cell.w:cell.v;
          cells[c]=String(v).replace(/[\t\r\n]+/g,' ').trim();
        }
        if(!cells.some(Boolean))continue;
        total+=cells.join('\t').length;
        if(total>8000000||lines.length>=120000)throw Error('有效内容超过 800 万字符或 12 万行，请按工作表拆分。');
        lines.push('['+(r+1)+'] '+cells.join('\t'));
      }
    });
  }else if(/\.pdf$/i.test(file.name)){
    const lib=await import('./vendor/pdfjs/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/pdf.worker.min.mjs',document.baseURI).href;
    const task=lib.getDocument({data:new Uint8Array(buf),isEvalSupported:false,useSystemFonts:true,cMapUrl:new URL('./vendor/pdfjs/cmaps/',document.baseURI).href,cMapPacked:true});
    try{
      const pdf=await task.promise;
      if(pdf.numPages>50)throw Error('请仅导入 50 页以内的 PDF。');
      for(let i=1;i<=pdf.numPages;i++){
        const page=await pdf.getPage(i),data=await page.getTextContent();
        const rows=[];
        for(const t of data.items.filter(t=>t.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])){
          if(!rows.length||Math.abs(rows.at(-1)[0].transform[5]-t.transform[5])>3)rows.push([]);
          rows.at(-1).push(t);
        }
        if(!rows.length)throw Error('第 '+i+' 页未读到文字，扫描件请先转文字。');
        lines.push('【第 '+i+' 页】',...rows.map(r=>r.sort((a,b)=>a.transform[4]-b.transform[4]).map(t=>t.str).join('\t')));
      }
    }finally{await task.destroy();}
  }else throw Error('请选择 XLS/XLSX、文字 PDF、CSV 或 TXT。');
  return lines.join('\n');
}
function source(el,title,hint,clear){
  el.innerHTML=`<label>${title}<input type="file" accept=".txt,.csv,.tsv,.pdf,.xls,.xlsx"></label><small>文字 PDF、XLS/XLSX、CSV、TXT · 12 MB 以内</small><textarea maxlength="300000" aria-label="${title}" placeholder="${esc(hint)}"></textarea><small role="status"></small>`;
  const input=el.querySelector('input'),area=el.querySelector('textarea'),msg=el.querySelector('[role]');
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    area.value='';clear();input.disabled=area.disabled=true;msg.textContent='正在本机读取…';
    try{
      const content=await readFile(file);
      if(!content.trim()||content.length>300000)throw Error('内容为空或超过 30 万字符，请分段粘贴。');
      area.value=content;msg.textContent='已读取，可在上方修正文字。';
    }catch(e){msg.textContent='读取失败，请检查文件或粘贴文字。'+e.message;}
    finally{input.disabled=area.disabled=false;}
  };
  area.oninput=()=>{clear();msg.textContent='';};
  return area;
}
function csvCells(s){
  const fields=[''];
  let quoted=false;
  for(let i=0;i<s.length;i++){
    if(s[i]==='"'){
      if(quoted && s[i+1]==='"'){fields[fields.length-1]+='"';i++;}
      else quoted=!quoted;
    }else if(s[i]===','&&!quoted)fields.push('');
    else fields[fields.length-1]+=s[i];
  }
  return fields;
}
const aliases={
 型号:'model|model no|model number|sku|item no|part number|part no|p/n|product code|item code|产品型号|规格型号|货号|料号|产品编码|货品编号|物料编号',
 数量:"q'ty|quantity|qty|q ty|件数数量|总数量|数量及单位|pcs|units|total qty|total quantity|订购量|订货量|订购件数",
 单价:'unit price|price|unit cost|u/price|unit value|申报单价',
 金额:'amount|total amount|grand total|total|总金额|合计金额|总价|货值|total value|value|invoice value|invoice total|申报总价',
 币种:'currency|币制|curr',付款条件:'payment term|payment terms|terms of payment|付款方式',
 贸易条款:'incoterm|incoterms|trade terms|成交方式|价格条款',
 收款账号:'bank account|bank account number|bank account no|account no|account number|a/c no|银行账号|账号',
 收款人:'beneficiary|beneficiary name|收款户名',
 箱数:'carton|cartons|ctn|ctns|no of cartons|total cartons|总箱数|包装件数|件数|packages|pkgs',
 订单号:'po|po number|po no|采购单号|order no',
 合同号:'合同协议号|contract no|customer order no',形式发票号:'pi no|pi number|proforma invoice no',托数:'pallets|pallet|栈板数',
 发票号:'ci no|invoice no|invoice number|inv no|commercial invoice no|发票号码',
 毛重:'gw|gross weight|gross wt|总毛重|total gross weight|total gw',
 净重:'nw|net weight|net wt|总净重|total net weight|total nw',
 体积:'cbm|measurement|volume|总体积|meas|total cbm|立方数',
 HS编码:'hs|hs code|hscode|海关编码|商品编号|海关商品编号|税则号',
 原产国:'country of origin|origin|原产国(地区)|原产地',目的国:'destination country|country of destination|运抵国(地区)|最终目的国(地区)',
 收货人:'consignee|ship to|境外收货人',发货人:'shipper|exporter|境内发货人',
 装运港:'pol|port of loading|起运港',卸货港:'pod|port of discharge|指运港',
 出货日期:'ship date|shipment date|shipping date|出货日',交货日期:'delivery date|交期|交货日',
 每箱数量:'pcs/ctn|qty/ctn|units/carton|装箱数|每箱台数',品名:'description|product description|goods description|description of goods|商品名称|产品名称|商品名称及规格型号'
};
const tidy=x=>x.normalize('NFKC').trim().toUpperCase();
const keyOf=x=>tidy(x).replace(/[\s._#：:()/-]/g,'');
const names=new Map();
for(const [k,list] of Object.entries(aliases))for(const n of [k,...list.split('|')])names.set(keyOf(n),k);
const units=/\s*[\[(]?\s*(?:KGS?|千克|公斤|PCS|UNITS|台|个|箱|CTNS?|CBM|M3|立方米|USD|EUR|CNY|RMB|US\$|\$)\s*[\])]?\s*$/i;
function field(raw,dictionary){
 const x=tidy(raw),base=x.replace(units,'');
 // Match per-carton weights before stripping CTN as a unit.
 const weight=keyOf(x).match(/^(NET|GROSS|NW|GW)(?:WEIGHT|WT)?(?:PER)?(?:CTNS?|CARTON|BOX|箱)(?:KGS?)?$/);
 if(weight)return weight[1].startsWith('N')?'单箱净重':'单箱毛重';
 const k=dictionary.get(keyOf(x))||dictionary.get(keyOf(base));
 if(!k){
  const clean=keyOf(base).replace(/['’]/g,'');
  if(/^(?:QTY|QUANTITY|PCS|数量)(?:PER)?(?:CTN|CARTON|BOX|箱)$/.test(clean))return '每箱数量';
  if(/^(?:TOTAL|SHIPPED|ORDERED|ORDER|实际|出货|订购|订单)(?:QTY|QUANTITY|数量)$/.test(clean))return '数量';
  if(/^(?:UP|UNITPRICE|单价)$/.test(clean))return '单价';
  if(/^(?:NET|GROSS|NW|GW)(?:WEIGHT|WT)?(?:PER)?(?:CTN|CARTON|BOX)$/.test(clean))return clean.startsWith('N')?'单箱净重':'单箱毛重';
  if(/^(?:PRODUCT|CUSTOMER|VENDOR|货品|客户|产品)(?:SKU|MODEL|MODELNO|PARTNO|型号|料号)$/.test(clean))return '型号';
 }
 if(k)return k;
 const parts=base.split(/[\s/]*([\u4e00-\u9fff]+)[\s/]*/).filter(Boolean);
 const found=parts.map(v=>dictionary.get(keyOf(v)));
 if(found.length&&found[0]&&found.every(v=>v===found[0]))return found[0];
}
function numericValue(key,value,dictionary=names){
 const tagged=value.normalize('NFKC').match(/^([^:=]{1,55})\s*[:=]\s*(.+)$/);
 return tagged&&field(tagged[1],dictionary)===key?tagged[2]:value;
}
function num(v){
 const s=tidy(v).replace(/^(?:USD|EUR|CNY|RMB|US\$|\$|€|¥)\s*/,'').replace(units,'').trim();
 if(!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s))return null;
 const n=Number(s.replaceAll(',',''));return Number.isFinite(n)&&Math.abs(n)<1e12?n:null;
}
const numericFields=new Set(['申报净重','整机净重','配件净重','数量','单价','金额','箱数','毛重','净重','体积','每箱数量','货款','货款合计','费用合计','赠品台数','配件数量','整机箱数','表列总件数','委托报关金额']);
function cleanNumber(n){
 const rounded=Number(n.toFixed(8));
 return Math.abs(n-rounded)<=Number.EPSILON*Math.max(1,Math.abs(n))*4?rounded:n;
}
// A joined invoice number is one shipment, including all suffixes.
function invoiceKey(value){
 const s=tidy(value);
 return s.includes('&')?s.split(/\s*&\s*/).sort().join(' & '):s;
}
function norm(k,v){
 if(k==='发票号'||k==='形式发票号')return invoiceKey(v);
 const s=tidy(v).replace(/\s+/g,' ');
 if(['净重','毛重','体积','申报净重','整机净重','配件净重'].includes(k)&&num(s)!==null)return String(+num(s).toFixed(9));
 if(k==='收款账号')return s.replace(/[\s-]/g,'');
 if(k==='HS编码')return s.replace(/[ .]/g,'');
 if(k.endsWith('日期'))return s.replace(/^(\d{4})[年./-](\d\d?)[月./-](\d\d?)日?$/,(_,y,m,d)=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'));
 if(numericFields.has(k)){
  const n=num(numericValue(k,s));
  return n===null?s:String(cleanNumber(n));
 }
 return s;
}
function parseDoc(text,dictionary=names,resolve){
 const data=new Map(),warnings=[],ignored=[],rows=[],money=new Set(),checks=[];
 let section='',pageRow=0,header=null;
 const add=(key,val,loc)=>{
  if(!val)return;
  if(!data.has(key))data.set(key,[]);
  data.get(key).push({val,loc});
 };
 const currency=(s)=>{for(const c of tidy(s).match(/\b(?:USD|EUR|CNY|RMB|GBP|JPY|HKD|CAD|AUD)\b|US\$|€|\$|¥/g)||[])money.add(({RMB:'CNY','US$':'USD','€':'EUR'})[c]||c)};
 const check=(r,loc)=>{
  const n=k=>num(r[k]||''),q=n('数量'),u=n('单价'),v=n('金额'),g=n('毛重'),w=n('净重');
  if(q!==null&&u!==null&&v!==null){
   const ok=Math.abs(q*u-v)<=.005001;
   checks.push({label:'数量 × 单价',loc,ok});
   if(!ok)warnings.push(loc+' 数量 × 单价为 '+(q*u).toFixed(2)+'，列示金额为 '+cleanNumber(v));
  }
  if(g!==null&&w!==null&&g<w)warnings.push(loc+' 毛重小于净重');
  if(n('每箱数量')>0&&q>0&&n('箱数')!==null&&Math.ceil(q/n('每箱数量'))!==n('箱数'))warnings.push(loc+' 按每箱数量推算为 '+Math.ceil(q/n('每箱数量'))+' 箱，请核实尾箱或混装');
 };
 const lines=text.split(/\r?\n/);
 lines.forEach((line,i)=>{
  if(/^【.*】$/.test(line)){section=line;pageRow=0;header=null;return}
  const s=line.replace(/^\[\d+\] /,'').normalize('NFKC').trimEnd();if(!s.trim())return;
  pageRow++;
  const loc=section+(line.match(/^\[\d+\]/)?.[0]||'行 '+(/^【第 \d+ 页】$/.test(section)?pageRow:i+1));
  const singlePair=!s.includes('\t')&&s.trim().match(/^(.{1,55}?)\s*[:=]\s*(.+)$/);
  if(singlePair&&field(singlePair[1],dictionary)){
   const key=field(singlePair[1],dictionary);
   add(key,singlePair[2],loc);
   if(['金额','单价','币种'].includes(key))currency(singlePair[2]);
   return;
  }
  const cells=(s.includes('\t')?s.split('\t'):s.includes(';')?s.split(';'):s.includes(',')?csvCells(s):s.split(/\s{2,}/)).map(x=>x.trim());
  const cols=cells.map(x=>field(x,dictionary));
  const isHeader=cols.filter(Boolean).length>=2 &&
    (cols.includes('数量')||cols.includes('型号')||cols.includes('毛重')&&cols.includes('净重')) &&
    !cells.some((v,j)=>!cols[j]&&num(v)!==null);
  if(isHeader){
   header=cols;
   const unknown=cells.filter((c,j)=>c&&!cols[j]);
   if(unknown.length)ignored.push(loc+' 未识别列 '+unknown.join(' / '));
   for(const key of new Set(cols.filter(Boolean))){
    const indexes=cols.flatMap((v,j)=>v===key?[j]:[]);
    if(indexes.length<2)continue;
    const totals=indexes.filter(j=>/TOTAL|总计|合计|总数|总重/i.test(cells[j]));
    const keep=totals.length===1?totals[0]:-1;
    for(const j of indexes)if(j!==keep)header[j]=undefined;
    if(keep<0)warnings.push(loc+' 发现多列可解释为「'+key+'」（'+indexes.map(j=>cells[j]).join('、')+'），无法确定该选哪一列。其他字段继续核对。请打开本地文件确认各列含义。');
   }
   cells.forEach((c,j)=>{if(['单价','金额'].includes(cols[j]))currency(c)});
   return;
  }
  const total=/^(?:grand\s*total|total|合计|总计|共计)\s*[:：]?\s*$/i.test(cells.find(Boolean)||'');
  if(header&&(total||header.some((k,j)=>numericFields.has(k)&&num(numericValue(k,cells[j]||'',dictionary))!==null)&&!cols[0])){
   if(cells.length>header.length)ignored.push(loc+' 未参与核对的附加列 '+cells.slice(header.length).join(' / ').slice(0,80));
   const r={};header.forEach((k,j)=>{
    if(!k||!cells[j]||/^(?:total|合计|总计|共计|grand total):?$/i.test(cells[j]))return;
    r[k]=numericFields.has(k)?numericValue(k,cells[j],dictionary):cells[j];
    if(k==='单价'||k==='金额')currency(cells[j]);
   });
   let id=total?'':tidy(r.型号||'');
   if(!total&&!id&&r.品名){
    const codes=tidy(r.品名).split(/[\s,，;()]+/).filter(x=>/^(?=[A-Z0-9._-]*\d)[A-Z][A-Z0-9._-]{2,}$/.test(x)&&!/^(?:WIFI|USB|CAT|DDR|RJ|IEEE|IP)\d/.test(x));
    if(codes.length===1)id=codes[0];
    const model=tidy(r.品名).match(/(?:型号|MODEL(?: NO[.]?)?)[: ]+([A-Z0-9_.-]+)/);
    if(model)id=model[1];
   }
   if(!total&&!id&&header.includes('型号')&&rows.length&&r.数量&&!r.金额&&r.单价&&
     num(r.数量)===rows.reduce((n,x)=>n+num(x.数量||''),0)&&
     rows.every(x=>num(x.金额||'')!==null)&&Math.abs(num(r.单价)-rows.reduce((n,x)=>n+num(x.金额),0))<.005){
    add('数量',r.数量,loc);add('金额',r.单价,loc);header=null;return;
   }
   if(!total&&!id&&!header.some(k=>['型号','品名','HS编码'].includes(k))){
    for(const [k,v] of Object.entries(r))add(k,v,loc);
    header=null;return;
   }
   if(!total&&!id){
    const values=['数量','箱数','单价','金额','毛重','净重','体积'].flatMap(k=>num(r[k]||'')===null?[]:[k+' '+r[k]]);
    const detail=values.length?'读到'+values.join('、')+'，但':'';
    warnings.push(loc+' '+detail+'无法确认这行属于哪个型号。可读取的数值用于整张单据的合计验算，按型号和其他文件对照时会跳过这行。请打开本地文件，确认这行是上一项的续行、合并单元格，还是型号漏填。');
    ignored.push(loc+' '+s.slice(0,120));rows.push(r);check(r,loc);return;
   }
   if(!total&&header.includes('数量')&&num(r.数量||'')===null)warnings.push(loc+' '+(id?'型号 '+id+' 的':'这一行的')+(r.数量?'数量「'+r.数量+'」无法读成数值':'数量栏为空')+'，请打开本地文件确认数量和单位。');
   if(!total&&!r.数量&&header.includes('数量'))ignored.push(loc+' '+s.slice(0,120));
   if(!total){
    rows.push(r);
    if(!Object.keys(r).some(k=>k!=='型号'))warnings.push(loc+' 未读取到该型号的明细');
   }
   const sku=id&&resolve?.(id,r);
   for(const [k,v] of Object.entries(r)){
    if(k==='型号')continue;
    if(['币种','金额','单价'].includes(k))currency(v);
    add((id?(sku&&k!=='品名'?sku:id)+' · ':'')+k,v,loc);
   }
   check(r,loc);return;
  }
  let matched=false;
  for(let j=0;j<cells.length;j++){
   let k=cols[j],val='';
   const pair=cells[j].match(/^(.{1,55}?)\s*[:=]\s*(.+)$/);
   if(pair){k=field(pair[1],dictionary);val=pair[2]}
   if(k&&!val){
    let next=j+1;while(next<cells.length&&!cells[next])next++;
    if(cells[next]&&!cols[next]){val=cells[next];j=next}
   }
   if(cells.length===1){
    const m=s.trim().match(/^(.{1,55}?)\s*[:=]\s*(.+)$/);
    if(m){k=field(m[1],dictionary);val=m[2]}
    else if(!k){const words=s.trim().split(/\s+/);for(let n=Math.min(5,words.length-1);n>0;n--){k=field(words.slice(0,n).join(' '),dictionary);if(k){val=words.slice(n).join(' ');break}}}
   }
   if(k==='发票号'||k==='形式发票号'){
    while(val&&j+1<cells.length&&(/&$/.test(val)||/^&/.test(cells[j+1]))&&cells[j+1])val+=cells[++j];
   }
   if(k&&val){add(k,val.trim(),loc);matched=true;if(['金额','单价','币种'].includes(k))currency(val)}
  }
  if(!matched)ignored.push(loc+' '+s.slice(0,120));
 });
 if(money.size>1)warnings.push('出现多个币种或货币符号，请核实 '+[...money].join(' / '));
 if(money.size&&!data.has('币种'))add('币种',[...money].join(' / '),'单价或金额标注');
 const summary={};
 for(const k of ['数量','箱数','金额','毛重','净重','体积']){
  const nums=rows.map(r=>num(r[k]||''));
  if(!nums.length||nums.every(n=>n===null))continue;
  if(nums.includes(null)){warnings.push(k+' 明细不完整，未自动合计');continue}
  const sum=nums.reduce((a,b)=>a+b,0);
  const display=cleanNumber(sum);
  if(!data.has(k))add(k,String(display),'明细合计 · '+rows.length+' 行');
  else if(data.get(k).length===1){
   const entry=data.get(k)[0], listed=num(entry.val);
   if(listed===null)continue;
   const ok=Math.abs(sum-listed)<=Number.EPSILON*Math.max(1,Math.abs(sum),Math.abs(listed))*Math.max(4,nums.length);
   checks.push({label:k+'合计',loc:entry.loc,ok});
   if(!ok)warnings.push(entry.loc+' '+k+' 明细合计 '+display+'，与列示合计 '+cleanNumber(listed)+' 不同');
  }
 }
 for(const [k,v] of data)if(v.length===1&&!k.includes(' · '))summary[k]=v[0].val;
 if(!rows.length)check(summary,'整单');
 else if(num(summary.毛重||'')!==null&&num(summary.净重||'')!==null&&num(summary.毛重)<num(summary.净重))warnings.push('整单毛重小于净重');
 if(data.get('收款账号')?.length>1)warnings.push('有多个收款账号，请逐一核实');
 if(!data.size)warnings.push('没有识别出可核对字段，请调整表头或粘贴文字');
 return {data,warnings,ignored,checks};
}
function audit(inputs,dictionary=names){
 const docs=inputs.map(t=>parseDoc(t,dictionary)),fields=new Set(docs.flatMap(d=>[...d.data.keys()]));
 const results=[...fields].map(k=>{
  const values=docs.map(d=>d.data.get(k)||[]),seen=values.filter(v=>v.length);
  const different=new Set(seen.filter(v=>v.length===1).map(v=>norm(k.split(' · ').at(-1),v[0].val))).size>1;
  const status=different?'差异':seen.some(v=>v.length>1)?'多值复核':seen.length<docs.length?'缺项':'一致';
  return {k,values,status,x:values[0],y:values[1]};
 }).sort((a,b)=>['差异','多值复核','缺项','一致'].indexOf(a.status)-['差异','多值复核','缺项','一致'].indexOf(b.status));
 return {docs,results};
}
function compare(a,b){return audit([a,b]).results}

// Read visible sheets separately. Do not add the same shipment across invoice, contract and packing tabs.
function extractBatch(text,dictionary=names,lookup){
 const lines=[];
 const resolve=(id,r)=>{
  if(r.数量&&r.单价&&r.金额)lines.push({id,q:num(r.数量),price:num(r.单价),amount:num(r.金额)});
  return lookup?.(id,r.数量);
 };
 const data=new Map(),warnings=[],ignored=[],checks=[];
 let kind='';
 function put(k,value,loc){
  if(value==null||!String(value).trim())return;
  if(k==='发票号'||k==='形式发票号')value=String(value).normalize('NFKC').replace(/\s*&\s*/g,' & ');
  const key=k.split(' · ').at(-1);
  const raw=numericFields.has(key)?numericValue(key,String(value).trim(),dictionary):String(value).trim();
  const n=numericFields.has(key)?num(raw):null;
  const val=n!==null&&/^[-\d.]+$/.test(raw)?String(cleanNumber(n)):raw,list=data.get(k)||[];
  if(!list.some(x=>norm(k.split(' · ').at(-1),x.val)===norm(k.split(' · ').at(-1),val)))list.push({val,loc});
  data.set(k,list);
 }
 const pages=text.split(/(?=^【工作表 )/m).filter(s=>s.trim());
 for(const page of pages){
  const sheet=page.match(/^【工作表 (.+)】/)?.[1]||'';
  const prefix=sheet?'【'+sheet+'】':'';
  const records=page.split(/\r?\n/).filter(s=>s&&!s.startsWith('【')).map((line,i)=>{
   const raw=line.replace(/^\[\d+\] /,'').normalize('NFKC');
   return {raw,c:raw.split('\t').map(s=>s.trim()),loc:prefix+(line.match(/^\[\d+\]/)?.[0]||'行 '+(i+1))};
  });
  if(pages.length>1&&/委托书|申报要素|基础数据|^合同$/.test(sheet)){ignored.push(prefix+' 辅助页未参与主单合计，请人工核对');continue}
  const transport=page.includes('报关委托')&&/拖车柜量|集装箱拖车委托/.test(page);
  if(transport){
   if(!kind&&pages.length===1)kind='运输委托书';
   let containers=false;
   for(const {c,loc,raw} of records){
    const cells=c.filter(Boolean);
    const [label,...values]=cells;
    if(!label)continue;
    if(/^\d+[、.]/.test(label))containers=false;
    if(label.includes('拖车柜量'))containers=true;
    if(containers){
     const size=raw.match(/\b(\d{2})(?:\s*[’'″′×])?\s*(GP|HQ|HC|OT|FR)\b/i);
     const count=num(cells[0]);
     if(size&&count!==null&&count>0)put('委托柜量',count+' × '+size[1]+size[2].toUpperCase(),loc);
    }
    if(label.includes('货物名称'))put('委托货物名称',values[0],loc);
    if(label.includes('委托报关金额')){
     const currency=values.indexOf('币种'), amount=values.indexOf('金额');
     if(currency>=0)put('委托报关币种',values[currency+1],loc);
     if(amount>=0&&num(values[amount+1]||'')!==null)put('委托报关金额',values[amount+1],loc);
    }
   }
   ignored.push(prefix+' 运输委托书按柜量、货物名称、委托报关金额单独提取。');
   continue;
  }
  // A serialization register is a device count, not a list of invoice items.
  const register=records.slice(0,40).find(r=>{
   const h=r.c.map(keyOf);
   return h.some(v=>/^(MAC|MACADDRESS|MAC地址)$/.test(v))&&h.some(v=>/^(SN|SERIALNO|SERIALNUMBER|序列号|产品序列号)$/.test(v));
  });
  if(register){
   const h=register.c.map(keyOf),mac=h.findIndex(v=>/^(MAC|MACADDRESS|MAC地址)$/.test(v)),sn=h.findIndex(v=>/^(SN|SERIALNO|SERIALNUMBER|序列号|产品序列号)$/.test(v)),box=h.findIndex(v=>/^(CTN|CARTON|BOX)(NO|NUMBER)?$|^箱号$/.test(v));
   const serials=new Set(),macs=new Set(),counts=new Map(),errors=new Map();
   let n=0;
   for(const {c,loc} of records.slice(records.indexOf(register)+1)){
    if(!c[mac]&&!c[sn]&&!(box>=0&&c[box]))continue;
    if(keyOf(c[mac]||'')===h[mac]&&keyOf(c[sn]||'')===h[sn])continue;
    if(/^(TOTAL|合计|总计):?$/i.test(c.find(Boolean)||''))break;
    n++;
    function flag(msg){const e=errors.get(msg)||{n:0,rows:[]};e.n++;if(e.rows.length<5)e.rows.push(loc);errors.set(msg,e)}
    for(const [key,value,set] of [['MAC',tidy(c[mac]||'').replace(/[.:\s-]/g,''),macs],['SN',tidy(c[sn]||''),serials]]){
     if(!value){flag(key+' 缺失');continue}
     if(key==='MAC'&&!/^[0-9A-F]{12}$/.test(value))flag('MAC 格式异常');
     if(set.has(value))flag(key+' 重复');
     set.add(value);
    }
    if(box>=0){
     const id=tidy(c[box]||'');
     if(!id)flag('缺少箱号');else counts.set(id,(counts.get(id)||0)+1);
    }
   }
   for(const [msg,e] of errors)warnings.push(msg+' '+e.n+' 行 · '+e.rows.join('、')+(e.n>5?' 等':''));
   const loc=register.loc+' 下方明细';
   put('数量',n,loc);put('不同 MAC 数',macs.size,loc);put('不同 SN 数',serials.size,loc);
   if(counts.size){
    put('整机箱数',counts.size,loc);
    const sizes=new Set(counts.values());
    if(sizes.size===1)put('每箱数量',sizes.values().next().value,loc);
    else warnings.push(prefix+' 每箱台数不一，请复核尾箱及混装情况');
   }
   continue;
  }

  const packing=records.find(r=>/pallet/i.test(r.raw)&&/carton/i.test(r.raw)&&/description/i.test(r.raw)&&/q['’]?ty/i.test(r.raw));
  const declaration=records.some(r=>r.raw.includes('出口货物报关单')||r.raw.includes('进口货物报关单'));
  const palletSheet=records.find(r=>/PALLETS/i.test(r.raw)&&/UNIT\/CTN/i.test(r.raw)&&/TOTAL QUANTITY/i.test(r.raw));
  const invoicePage=records.some(r=>r.c.some(v=>/^commercial invoice$/i.test(v)))||/^CI$/i.test(sheet);
  if(invoicePage)kind='商业发票';
  const packingStart=records.indexOf(packing);
  for(const [rowIndex,{c,loc,raw}] of records.entries()){
   const invoice=raw.match(/(?:^|\t)\s*(?:CI|INV(?:OICE)?)[. ]*(?:NO\.?|NUMBER|#)\s*[:：]?\s*([A-Za-z0-9][\w./-]*)/i);
   if(invoicePage){
    const date=raw.match(/(?:^|\t)(?:invoice\s+)?date\s*:?\s*(\d{4}-\d{2}-\d{2})/i);
    if(date)put('发票日期',date[1],loc);
   }
   if(packing||/^CI$/i.test(sheet)){
    const po=raw.match(/(?:^|\t)(?:(customer|[a-z0-9.-]+)\s+)?PO\s*No\.?\s*:?\s*([\w.-]+)/i);
    if(po&&(!packing||rowIndex<packingStart))put(/^customer$/i.test(po[1])?'客户订单号':'订单号',po[2],loc);
   }
   if(invoice){
    const joined=raw.slice(invoice.index+invoice[0].length-invoice[1].length).match(/^[\w./-]+(?:\s*&\s*[\w./-]+)+/);
    put('发票号',joined?.[0]||invoice[1],loc);
   }
   if(raw.includes('[公式错误]'))warnings.push(loc+' 公式错误，请检查原件');
  }
  const orderForm=page.includes('订单要求表')&&page.includes('客户型号');
  if(orderForm){
   warnings.push(prefix+' 订单要求单独列示，请确认客户型号和对应出货批次');
   for(const {c,loc} of records)c.forEach((v,i)=>{
    if(['基础型号','订单号','客户型号','订单数量'].includes(v))put(v,c[i+1],loc);
   });
   ignored.push(prefix+' 订单要求仅作参考，订单量不与本次出货量直接比较');continue;
  }
  // Split free units, accessories and fees before matching shipment totals.
  const marks=records.find(r=>r.c.some(x=>/^marks$/i.test(x))&&/ctns/i.test(r.raw)&&/cbm/i.test(r.raw));
  const ci=records.find(r=>r.c.some(x=>/^(item|商品|货品)$/i.test(x))&&r.c.some(x=>field(x,dictionary)==='金额')&&r.c.some(x=>field(x,dictionary)==='数量'));
  const loose=palletSheet&&!records.some(r=>num(r.c[palletSheet.c.findIndex(v=>/^pallets$/i.test(v))]||'')>0);
  const head=marks||ci||(loose?palletSheet:null);
  if(head){
   const col=re=>head.c.findIndex(x=>re.test(x));
   const q=head.c.findIndex(x=>field(x,dictionary)==='数量'&&!/CTN|每箱/i.test(x)),m=marks?col(/^marks$/i):ci?col(/^(item|商品|货品)$/i):col(/^unit\/ctn$/i)-2;
   const amt=head.c.findIndex(x=>field(x,dictionary)==='金额'),unit=head.c.findIndex(x=>field(x,dictionary)==='单价'),boxes=col(/^ctns$/i),cb=col(/^cbm$/i),dim=col(/^measurements?$/i);
   if(q>=0&&m>=0&&(ci?amt>=0:boxes>=0)){
    const models=new Map(),start=records.indexOf(head)+1;
    const weightRows=[];
    const net=head.c.findIndex(x=>field(x,dictionary)==='净重');
    let last='',extras=0,fees=0,paid=0,free=0,total,cartons=0,productBoxes=0,productUnits=0;
    for(const row of records.slice(start)){
     const {c,loc}=row;
     if(c.some(x=>/^total(?:\s+USD)?\s*:?$/i.test(x))){total=row;break}
     const qty=num(numericValue('数量',c[q]||'',dictionary)),amount=num(numericValue('金额',c[amt]||'',dictionary)),count=num(c[boxes]||'');
     const label=tidy(c[m]||''),gift=/^F\.?O\.?C\.?$/i.test(c[amt]||'');
     if(!ci&&!label&&models.size&&qty!==null&&count!==null&&c.slice(0,boxes).every(x=>!x)
        &&(count===cartons||qty===productUnits+extras)&&!records.slice(records.indexOf(row)+1).some(r=>num(r.c[q]||'')!==null)){
      total=row;break;
     }
     if(count>0)cartons+=count;
     if(/(?:CHARGE|FEE)\b/.test(label)&&ci){fees+=amount||0;put('费用 · '+c[1],c[amt],loc);last='';continue}
     if(label)last=/^(ACCESSOR(?:Y|IES)|配件)$/i.test(label)?'配件':label.split(/\s+/).at(-1);
     if(!ci&&(qty!==null||count>0||(last==='配件'&&label)))weightRows.push({c,loc,part:last==='配件',valid:qty!==null&&!!last&&!!(label||gift)});
     if(qty===null){if(label&&last==='配件')warnings.push(loc+' 配件数量未填，合计可能不含配件');continue}
     if(!last||(!label&&!gift)){warnings.push(loc+' 无法确认型号归属');continue}
     if(ci&&!gift&&amount!==null){
      paid+=amount;
      const price=num(numericValue('单价',c[unit]||'',dictionary));
      if(price!==null){
       const ok=Math.abs(price*qty-amount)<=.005001;
       checks.push({label:'数量 × 单价',loc,ok});
       if(!ok)warnings.push(loc+' 数量 × 单价与列示金额不符');
      }
     }
     if(last==='配件'){extras+=qty;continue}
     if(ci&&!gift&&unit>=0&&num(numericValue('单价',c[unit]||'',dictionary))!==null)put(last+' · 单价',c[unit],loc);
     productUnits+=qty;
     if(count>0)productBoxes+=count;
     const item=models.get(last)||{n:0,loc:[],paid:0};
     item.n+=qty;item.loc.push(loc);
     if(gift)free+=qty;
     if(amount!==null)item.paid+=amount;
     else if(ci&&!gift){item.incomplete=true;warnings.push(loc+' 未读到该型号的金额，请核对发票明细')}
     models.set(last,item);
     if(marks&&count>0&&dim>=0&&/L\s*\(cm\)/i.test(page)){
      const dims=c.slice(dim,dim+3).map(num),vol=num(c[cb]||'');
      if(dims.length===3&&dims.every(x=>x>0)&&vol!==null){
       const actual=dims.reduce((a,b)=>a*b,count)/1e6;
       const decimals=(String(vol).split('.')[1]||'').length;
       if(Math.abs(actual-vol)>(decimals>=3 ? .5*10**-decimals : .000001))warnings.push(loc+' 按尺寸为 '+actual.toFixed(8)+' CBM，表中为 '+vol);
      }
     }
    }
    if(models.size){
     if(ci){
      for(const {c,loc} of records.slice(0,start)){
       if(/^incoterms/i.test(c[0]))put('贸易条款',c[1],loc);
       if(/^payment term/i.test(c[0]))put('付款条件',c[1],loc);
      }
      if(/USD/i.test(head.raw))put('币种','USD',head.loc);
     }
     const loc=head.loc+' 明细',units=[...models.values()].reduce((s,x)=>s+x.n,0);
     for(const [id,item] of models){
      put(id+' · 数量',item.n,item.loc.join('、'));
      if(ci&&!item.incomplete)put(id+' · 货款',item.paid,item.loc.join('、'));
     }
     put('明细型号清单',[...models.keys()].sort().join(' / '),loc);
     put('数量',units,loc);
     if(ci&&models.size===1){
      const prices=data.get(models.keys().next().value+' · 单价')||[];
      for(const {val,loc} of prices)put('单价',val,loc);
     }
     if(extras)put('配件数量',extras,loc);
     if(ci){
      put('赠品台数',free,loc);put('费用合计',fees,loc);put('货款合计',paid,loc);
      const sum=num(numericValue('金额',total?.c[amt]||'',dictionary));
      put('金额',sum,total?.loc);
      const ok=sum!==null&&Math.abs(sum-paid-fees)<=.005001;
      if(sum!==null)checks.push({label:'金额合计',loc:total?.loc||loc,ok});
      if(!ok)warnings.push(loc+' 请核对货款、费用与发票总额');
      if(fees||free)warnings.push(loc+' 含赠品或单列费用，报关单价与商业单价需按各自口径复核');
     }else if(total){
      const {c,loc}=total,kg=c.findIndex(v=>/^kgs?$/i.test(v));
      if(productBoxes)put('整机箱数',productBoxes,loc);
      if(productBoxes&&models.size===1&&units%productBoxes===0&&records.slice(start,records.indexOf(total)).filter(r=>num(r.c[q]||'')>0&&!/accessor|配件/i.test(r.c[m])).length===1)put('每箱数量',units/productBoxes,loc);
      put('箱数',c[boxes],loc);put('表列总件数',c[q],loc);
      const nw=net>=0?net:marks?-1:kg-2;
      put('净重',c[nw],loc);
      if(extras&&nw>=0){
       const weights=weightRows.map(r=>num(r.c[nw]||''));
       const sum=weights.reduce((a,b)=>a+b,0),listed=num(c[nw]||'');
       if(listed===null||weightRows.some((r,i)=>!r.valid||weights[i]===null||weights[i]<0)){
        warnings.push(loc+' 净重明细缺失或与合计不符，请核对整机及配件 N.W.');
       }else{
        if(Math.abs(sum-listed)>.00001)warnings.push(loc+' 整机与配件净重相加为 '+cleanNumber(sum)+' kg，与装箱合计 '+listed+' kg 不符');
        for(const part of [false,true]){
         const rows=weightRows.filter(r=>r.part===part);
         put(part?'配件净重':'整机净重',rows.reduce((a,r)=>a+num(r.c[nw]),0),rows.map(r=>r.loc).join('、'));
        }
       }
      }
      put('毛重',c[marks?head.c.findIndex(x=>field(x,dictionary)==='毛重'):kg-1],loc);
      put('体积',c[marks?cb:c.findIndex(v=>/^cbm$/i.test(v))-1],loc);
      if(cartons!==num(c[boxes]||'')||units+extras!==num(c[q]||''))warnings.push(loc+' 汇总与明细的箱数或件数不符');
     }else warnings.push(loc+' 未找到合计行');
     ignored.push(prefix+' 按型号合并续行，配件分开统计。请复核品牌、描述和价格分摊。');continue;
    }
   }
  }

  if(packing){
   const h=packing.c.map(keyOf),col=pattern=>h.findIndex(v=>pattern.test(v));
   const q=col(/^Q['’]?TY/),n=packing.c.findIndex(x=>field(x,dictionary)==='净重'),g=packing.c.findIndex(x=>field(x,dictionary)==='毛重'),desc=col(/^DESCRIPTION/),box=col(/^CARTON/);
   const words='ZERO ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN ELEVEN TWELVE THIRTEEN FOURTEEN FIFTEEN SIXTEEN SEVENTEEN EIGHTEEN NINETEEN TWENTY'.split(' ');
   const ids=records.filter(({c})=>c[desc]&&num(c[q]||'')!==null&&!/^\d+\s*PALLETS?\b/i.test(c[0])).map(({c})=>tidy(c[desc]));
   const multi=ids.length>1&&new Set(ids).size===ids.length;
   let dimensions,boxTotal=0,palletTotal=0;
   let pallets,wordCount,wordLoc,per,ctns,span,volume=0,items=0,qty=0;
   for(const {c,loc,raw} of records){
    const count=c[0].match(/^(\d+)\s*PALLETS?\b/i);
    const written=raw.match(/PACKED IN\s+([A-Z]+)\s+PALLETS?\b/i);
    if(written){wordCount=words.indexOf(written[1].toUpperCase());wordLoc=loc}
    if(count){
     pallets=Number(count[1]);put('托数',pallets,loc);
     for(const [k,i] of [['数量',q],['毛重',g],['净重',n]])put(k,c[i],loc);
     put('体积',raw.match(/([\d.]+)\s*CBM/i)?.[1],loc);continue;
    }
    if(c[q]?.startsWith('@')){
     per=num(c[q].slice(1));
     const range=c[box]?.match(/(\d+)\s*[~–-]\s*(\d+)/);
     ctns=range?Number(range[2])-Number(range[1])+1:null;
     if(!multi&&per>0)put('每箱数量',per,loc);
     const dims=raw.match(/(\d+(?:\.\d+)?)\s*[*×x]\s*(\d+(?:\.\d+)?)\s*[*×x]\s*(\d+(?:\.\d+)?)/i);
     const pr=c[0].match(/^(\d+)\s*[-~]\s*(\d+)$/);
     span=pr?Number(pr[2])-Number(pr[1])+1:1;
     if(dims&&pr&&/[(（]cm[)）]/i.test(page)){
      dimensions=dims.slice(1).map(Number).join(' × ');
      if(!multi)put('含板尺寸 cm',dims.slice(1).map(Number).join(' × '),loc);
      volume+=dims[1]*dims[2]*dims[3]*(+pr[2]-pr[1]+1)/1e6;
     }
    }else if(c[desc]&&num(c[q]||'')!==null){
     const id=tidy(c[desc]);items++;qty+=num(c[q]);
     if(!multi)put('料号 / 型号',id,loc);
     put(id+' · 数量',c[q],loc);
     if(multi){
      if(per>0)put(id+' · 每箱数量',per,loc);
      if(dimensions)put(id+' · 含板尺寸 cm',dimensions,loc);
      if(span>0){put(id+' · 托数',span,loc);palletTotal+=span}
      dimensions=undefined;
     }
     const full=c[box]?.match(/^(\d+)\s*[~–-]\s*(\d+)$/);
     const listed=full?Number(full[2])-Number(full[1])+1:null;
     if(listed>0){
      if(ctns&&listed!==ctns&&listed!==ctns*span)warnings.push(loc+' 总箱号范围与托盘分箱不符');
      ctns=listed;
     }else if(per&&ctns&&span>1&&ctns*span*per===num(c[q]))ctns*=span;
     if(ctns>0){put(multi?id+' · 箱数':'箱数',ctns,loc);boxTotal+=ctns}
     if(per&&ctns&&per*ctns!==num(c[q]))warnings.push(loc+' 每箱数量 × 箱数与明细不符，请检查尾箱');
     if(num(c[g]||'')!=null&&num(c[n]||'')>num(c[g]))warnings.push(loc+' 毛重小于净重');
     per=ctns=span=null;
    }
    if(/^Customer Order No/i.test(raw))put('客户订单号',c[1],loc);
   }
   if(multi){
    put('明细型号清单',ids.sort().join(' / '),packing.loc);
    if(ids.every(id=>data.has(id+' · 箱数')))put('箱数',boxTotal,packing.loc+' 明细合计');
    if(palletTotal!==pallets||ids.some(id=>!data.has(id+' · 箱数')||!data.has(id+' · 每箱数量')))warnings.push(prefix+' 请复核分箱与托数合计');
   }
   if(!items||!pallets||items>1&&!multi)warnings.push(prefix+' 多行或不完整的托盘明细，请复核分箱和合计');
   if(pallets&&wordCount>=0&&wordCount!==pallets)warnings.push(wordLoc+' 英文大写为 '+wordCount+' 托，数字为 '+pallets+' 托，请核实');
   if(wordCount===-1)ignored.push(wordLoc+' 英文托数未识别');
   if(items&&data.has('数量')&&num(data.get('数量')[0].val)!==qty)warnings.push(prefix+' 数量合计与明细不符');
   if(volume&&data.has('体积')&&Math.abs(volume-num(data.get('体积')[0].val))>.005)warnings.push(prefix+' 按托盘尺寸计算为 '+volume.toFixed(3)+' CBM，请核实体积');
   ignored.push(prefix+' 已检查托盘明细、总量和重量，未逐字段核对地址、条码等其他内容');continue;
  }
  if(declaration){
   records.forEach(({c,loc,raw},i)=>{
    const next=records[i+1]?.c||[];
    if(raw.includes('毛重')&&raw.includes('净重')&&raw.includes('包装种类'))c.forEach((v,j)=>{
     if(v.includes('毛重'))put('毛重',next[j],loc+' 下一行');
     if(v.includes('净重'))put('申报净重',next[j],records[i+1]?.loc);
     if(v==='件数'&&/托/.test(next[j]))put('托数',next[j].replace(/托/g,''),loc+' 下一行');
    });
    if(c[0]==='合同协议号')put('合同号',c.slice(1).find(Boolean),loc);
    if(raw.includes('商品编号')&&raw.includes('数量及单位')){
     const at=s=>c.findIndex(x=>x.includes(s));
     for(const [j,row] of records.entries()){
      if(j<=i||!/^\d{6,12}$/.test(row.c[at('商品编号')]||''))continue;
      const model=records[j+1]?.c[at('商品名称')];
      const mapped=model&&lookup?.(model,row.c[at('数量及单位')]);
      if(lookup&&!mapped)warnings.push(row.loc+' 报关型号或数量无法对应发票料号，请核对');
      const key=mapped?mapped+' · ':data.has('明细型号清单')&&model?tidy(model)+' · ':'';
      put((mapped?'':key)+'HS编码',row.c[at('商品编号')],row.loc);put(key+'数量',row.c[at('数量及单位')],row.loc);
      const price=at('单价/总价/币制');
      if(price>=0){
       put(key+'单价',row.c[price],row.loc);put(key+'金额',records[j+1]?.c[price],records[j+1]?.loc);
       put('币种',records[j+2]?.c[price]?.replace(/^美元$/,'USD'),records[j+2]?.loc);
      }
      put('最终目的国',row.c[at('最终目的国')],row.loc);
     }
    }
    if(raw.includes('运抵国'))put('运抵国',next[c.findIndex(x=>x.includes('运抵国'))],loc+' 下一行');
   });
   if(data.has('运抵国')&&data.has('最终目的国')&&data.get('运抵国')[0].val!==data.get('最终目的国')[0].val)warnings.push(prefix+' 运抵国与最终目的国不同，请按实际运输路线核实');
   ignored.push(prefix+' 仅提取主要申报字段，监管方式、申报要素等需人工复核');continue;
  }
  if(palletSheet){
   const rows=records.filter(({c})=>num(c[palletSheet.c.findIndex(x=>tidy(x)==='PALLETS')]||'')>0);
   const modelIndex=palletSheet.c.findIndex(x=>tidy(x)==='PALLETS')-1;
   const tags=rows.map(({c})=>lookup?.(c[modelIndex],c[palletSheet.c.findIndex(x=>tidy(x)==='TOTAL QUANTITY')]));
   const split=rows.length>1&&tags.every(Boolean)&&new Set(tags).size===rows.length;
   let boxes=0,pallets=0;
   for(const {c,loc} of records){
    const at=k=>palletSheet.c.findIndex(x=>tidy(x)===k);
    if(num(c[at('PALLETS')]||'')>0){
     const tag=split?lookup(c[modelIndex],c[at('TOTAL QUANTITY')])+' · ':'';
     put(tag+'托数',c[at('PALLETS')],loc);put(tag+'箱数',c[at('CTNS')],loc);put(tag+'数量',c[at('TOTAL QUANTITY')],loc);
     if(split){
      put(tag+'每箱数量',c[at('UNIT/CTN')],loc);
      boxes+=num(c[at('CTNS')]);pallets+=num(c[at('PALLETS')]);
     }
     const dim=palletSheet.c.findIndex(x=>/measurement with pallet.*cm/i.test(x));
     if(dim>=0&&c[dim])put(tag+'含板尺寸 cm',c.slice(dim,dim+3).join(' × '),loc);
    }
    if(c.some(x=>/^total:?$/i.test(x))){
     if(split){
      const listed=c.findIndex(x=>/^ctns$/i.test(x));
      if(listed>0)put('箱数',c[listed-1],loc);
     }
     const ix=c.findIndex(x=>/^kgs?$/i.test(x)),cbm=c.findIndex(x=>/cbm with pallet/i.test(x));
     if(ix>1){put('毛重',c[ix-1],loc);put('净重',c[ix-2],loc)}
     if(cbm>0)put('体积',c[cbm-1],loc);
    }
   }
   if(split){put('箱数',boxes,palletSheet.loc+' 明细合计');put('托数',pallets,palletSheet.loc+' 明细合计')}
   ignored.push(prefix+' 使用含板汇总，单箱重量及散装体积未参与比较');continue;
  }
  const parsed=parseDoc(page,dictionary,resolve);
  checks.push(...parsed.checks);
  for(const [k,list] of parsed.data){
   if(list.length>1&&!(lookup&&k.endsWith(' · 品名')&&new Set(list.map(x=>tidy(x.val))).size===1))warnings.push(prefix+k+' 出现多次，请核对明细');
   for(const {val,loc} of list)put(k,val,loc);
  }
  const models=[...new Set([...parsed.data.keys()].filter(k=>k.endsWith(' · 数量')).map(k=>k.slice(0,-5)))];
  if(models.length>1)put('明细型号清单',models.slice().sort().join(' / '),prefix+' 明细');
  if(models.length===1){
   if(!/ITEM NO\./i.test(page)||pages.length===1)put('料号 / 型号',models[0],prefix+' 明细');
   for(const k of ['单价','金额'])for(const entry of parsed.data.get(models[0]+' · '+k)||[])put(k,entry.val,entry.loc);
  }
  warnings.push(...parsed.warnings);ignored.push(...parsed.ignored);
 }
 for(const [k,v] of data)if(v.length>1)warnings.push(k+' 存在多个值，请检查原件');
 if(!data.size&&!warnings.length)warnings.push('未识别到可核对字段');
 const inv=data.get('发票号')||data.get('形式发票号')||[];
 const remap=!lookup&&data.has('申报净重')&&lines.length>1?fn=>extractBatch(text,dictionary,fn):null;
 return {lines,remap,data,warnings:[...new Set(warnings)],ignored,checks,kind,id:inv.length===1?invoiceKey(inv[0].val):''};
}
function batch(inputs,dictionary=names){return inputs.map(text=>extractBatch(text,dictionary))}

function auditDocumentType(file, location=''){
 const name = file.name||'';
 if(file.kind==='运输委托书')return file.kind;
 if(/报关|CUSTOMS|DECLARATION/i.test(name))return '报关资料';
 if(/装箱单|箱单|PACKING\s*LIST|【PL】|\bP\.?\s*L\.?(?=[\s(.]|$)/i.test(name+' '+location))return '装箱单（PL）';
 if(/形式发票|PRO\s*FORMA\s*INVOICE|【PI】|\bP\.?\s*I\.?(?=[\s(.]|$)/i.test(name+' '+location))return '形式发票（PI）';
 if(/采购订单|PURCHASE\s*ORDER|【PO】|\bP\.?\s*O\.?(?=[\s(.]|$)/i.test(name+' '+location))return '采购订单（PO）';
 if(file.kind==='商业发票'||/COMMERCIAL\s*INVOICE|商业发票|【CI】|\bC\.?\s*I\.?(?=[\s(.]|$)/i.test(name+' '+location))return '商业发票（CI）';
 if(/订单要求/.test(name))return '订单要求表';
 return '单据';
}

function auditSourceLocation(loc){
 return String(loc||'').replace(/【(?!第 \d+ 页】)(?:工作表 )?([^】]+)】\s*\[(\d+)\]/g,'工作表 $1 · 第 $2 行')
  .replace(/【(第 \d+ 页)】\s*行 (\d+)/g,'$1 · 第 $2 行');
}

const auditFieldLabels={
 订单号:'采购订单号（PO）', 发票号:'发票号', 金额:'列示总金额', 货款:'该型号货款合计',
 货款合计:'整单货款合计', 赠品台数:'赠品台数', 费用合计:'发票另列费用合计',
 表列总件数:'单据列示总件数'
};
function auditFieldLabel(key){
 const parts=key.split(' · '),field=parts.pop();
 const label=parts.length&&field==='金额'?'该型号金额':auditFieldLabels[field]||field;
 return parts.length?label+'（'+parts.join(' · ')+'）':label;
}

function auditDisplayValue(file,key,value){
 const currency=file.data.get('币种');
 if(currency?.length!==1||!['金额','货款','单价','货款合计','费用合计'].includes(key.split(' · ').at(-1))||!/^[-\d,.]+$/.test(value))return value;
 return currency[0].val+' '+value;
}
// A shipment-local match only. Never infer a reusable SKU mapping from prices.
function matchPackVariants(files){
 const one=(f,k)=>f.data.get(k)?.length===1?f.data.get(k)[0].val:'';
 return files.map(f=>{
  if(!f.remap||!f.id||f.lines.length<2||new Set(f.lines.map(r=>r.id)).size!==1)return f;
  const invoices=files.filter(x=>x.id===f.id&&x.kind==='商业发票'&&!x.data.has('申报净重'));
  const ci=invoices[0],model=f.lines[0].id;
  if(invoices.length!==1||!one(ci,'币种')||one(ci,'币种')!==one(f,'币种'))return f;
  const ids=one(ci,'明细型号清单').split(' / '),byQty=new Map();
  if(ids.length!==f.lines.length)return f;
  for(const id of ids){
   const value=k=>one(ci,id+' · '+k),q=num(value('数量'));
   const row=f.lines.find(r=>r.q===q);
   if(!row||!(q>0)||byQty.has(q)||!tidy(value('品名')).split(/[^A-Z0-9._-]+/).includes(model))return f;
   if(!['单价','金额'].every((k,i)=>{
    const v=num(value(k)),other=i?row.amount:row.price;
    return v>0&&other>0&&Math.abs(v-other)<1e-8;
   }))return f;
   byQty.set(q,id);
  }
  const mapped=f.remap((name,q)=>tidy(name||'')===model?byQty.get(num(q||'')):undefined);
  return {...f,...mapped,variantNote:model+' 按本票数量、单价和金额对应至 '+ids.join('、')};
 });
}
function shipmentAlias(files){
 if(!files[0]?.id||files.some(f=>f.id!==files[0].id))return '';
 const roles=[new Set(),new Set()],all=new Set();
 let signature='';
 for(const {data,kind} of files){
  const one=k=>data.get(k)?.length===1?data.get(k)[0].val:'';
  const models=new Set([...data.keys()].filter(k=>/ · (数量|单价|金额|货款)$/.test(k)).map(k=>k.split(' · ')[0]));
  if(models.size>1||['明细型号清单','料号 / 型号'].some(k=>data.has(k)&&(!one(k)||one(k).includes(' / '))))return '';
  const model=[...models][0];
  for(const id of [model,one('明细型号清单'),one('料号 / 型号')].filter(Boolean))all.add(id);
  const customs=data.has('HS编码')||data.has('申报净重');
  if(!customs&&kind!=='商业发票')continue;
  if(!model||!one('币种'))return '';
  const values=['数量','单价','金额'].map(k=>num(one(model+' · '+k)));
  if(values.some((v,i)=>!(v>0)||v!==num(one(['数量','单价','金额'][i]))))return '';
  const key=JSON.stringify([tidy(one('币种')),...values]);
  if(signature&&key!==signature)return '';
  signature=key;
  roles[Number(customs)].add(model);
 }
 if(all.size!==2||roles.some(r=>r.size!==1))return '';
 const [a,b]=roles.map(r=>[...r][0]);
 return a===b?'':[a,b];
}
function reconcile(items,force=false){
 const groups=new Map(),ids=[...new Set(items.map(x=>x.id).filter(Boolean))];
 const groupsForId=id=>id&&id.includes('&')?invoiceKey(id):id;
 for(const item of items){
  const group=item.kind==='运输委托书'?'运输委托书':force?'全部文件':groupsForId(item.group||item.id)||item.id||(item.data.has('客户型号')?'待配对':ids.length===1?ids[0]:ids.length?'待配对':'本次文件');
  if(!groups.has(group))groups.set(group,[]);
  groups.get(group).push(item);
 }
 return [...groups].map(([name,files])=>{
  files=matchPackVariants(files);
  const fields=new Map(),diff=[],review=[],same=[],info=[];
  for(const f of files)for(const [k,v] of f.data){
   if(!fields.has(k))fields.set(k,[]);
   fields.get(k).push({f,v});
  }
  // Compare model subtotals with model amounts only, never with invoice totals.
  for(const [key,lines] of fields){
   if(!key.endsWith(' · 货款'))continue;
   const amount=key.slice(0,-2)+'金额',other=fields.get(amount);
   if(!other||other.some(x=>lines.some(y=>x.f===y.f)))continue;
   fields.set(amount,[...lines,...other]);
   fields.delete(key);
  }
  const alias=name!=='待配对'&&shipmentAlias(files);
  if(alias)for(const field of ['数量','单价','金额']){
   const keys=alias.map(id=>id+' · '+field);
   fields.set(alias.join(' ↔ ')+' · '+field,keys.flatMap(k=>fields.get(k)));
   keys.forEach(k=>fields.delete(k));
  }
  // Resolve scope after grouping so sheet order and file boundaries do not affect the comparison.
  const declared=fields.get('申报净重'),packed=fields.get('净重');
  if(declared&&packed&&name!=='待配对'){
   const unique=key=>{
    const values=new Set(fields.get(key)?.flatMap(e=>e.v.map(x=>num(x.val))));
    return values.size===1?[...values][0]:null;
   };
   const d=unique('申报净重'),total=unique('净重'),main=unique('整机净重'),parts=unique('配件净重');
   const split=d!==null&&total!==null&&main!==null&&parts>0&&Math.abs(d-main)<1e-9&&Math.abs(main+parts-total)<.00001;
   const key=split?'整机净重':'净重';
   const entries=[...declared,...fields.get(key)];
   fields.delete('申报净重');
   if(split){
    review.push({k:'申报净重',entries:declared,note:'申报净重与整机 N.W. 一致。整机 '+main+' kg + 配件 '+parts+' kg = 装箱合计 '+total+' kg，请确认配件是否需计入申报。'});
   }
   fields.delete(key);
   const k='申报净重与'+(split?'整机净重':'装箱总净重');
   if(new Set(entries.map(e=>e.f)).size===1&&d!==null&&d===(split?main:total)){
    if(!split)review.push({k,entries,note:'同一文件内申报净重与装箱合计一致，尚无其他单据可供核对。'});
   }else fields.set(k,entries);
  }
  const optional=new Set(['订单号','合同号','品名','运抵国','最终目的国','HS编码','货款合计','赠品台数','费用合计']);
  for(const [k,entries] of fields){
   const different=new Set(entries.flatMap(e=>e.v.map(x=>norm(k.startsWith('申报净重与')?'净重':k.split(' · ').at(-1),x.val)))).size>1;
   if(name!=='待配对'&&k==='明细型号清单'&&different&&entries.every(e=>e.v.length===1)){
    const lists=entries.map(e=>e.v[0].val.split(' / '));
    const unique=lists.map(list=>list.filter(id=>!lists.every(a=>a.includes(id))));
    diff.push({k:'型号差异',entries:entries.map(({f,v},i)=>({f,v:unique[i].length?unique[i].map(id=>{
     const qty=f.data.get(id+' · 数量')?.[0];
     return {val:id+(qty?' × '+qty.val:''),loc:qty?.loc||v[0].loc};
    }):[{val:'无额外型号',loc:v[0].loc}]}))});continue;
   }
   const field=k.split(' · ').at(-1);
   const ambiguous=entries.some(e=>e.v.length!==1)||name==='待配对'||name==='运输委托书';
   let target=review;
   if(!ambiguous&&entries.length===1){
    const f=entries[0].f,value=num(entries[0].v[0].val);
    if(['赠品台数','费用合计'].includes(field)&&value===0)continue;
    if(k==='货款合计'&&value!==null&&f.checks?.some(c=>c.label==='金额合计'&&c.ok)
       &&f.data.get('金额')?.length===1&&num(f.data.get('金额')[0].val)===value)continue;
    if(optional.has(field))target=info;
   }else if(!ambiguous){
    const currencies=entries.map(({f})=>f.data.get('币种')).map(v=>v?.length===1?tidy(v[0].val):'');
    const uncertain=['金额','货款','单价','货款合计','费用合计'].includes(field)
     &&(new Set(currencies).size>1||entries.some(e=>e.f.data.get('币种')?.length>1));
    if(!uncertain)target=different?diff:same;
   }
   target.push({k,entries});
  }
  return {name,files,diff,same,review,info,alias};
 });
}
function docs(el,editor='guest'){
 el.classList.add('audit');
 el.innerHTML=`<div style="margin:0 0 12px;padding:10px 14px;border-left:3px solid #168579;background:#1685790b;border-radius:6px">
 <div class="ot-actions"><strong>使用说明</strong><button type="button" data-guide-edit>编辑</button></div>
 <div data-guide-text style="white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.7;font-size:14px"></div>
 <div data-guide-panel hidden>
 <textarea aria-label="使用说明" data-guide-input rows="4" style="width:100%;box-sizing:border-box"></textarea>
 <div class="ot-actions"><button type="button" data-guide-save>保存</button><button type="button" data-guide-cancel>取消</button><button type="button" data-guide-reset>恢复默认</button><small data-guide-tip role="status"></small></div>
 </div></div>
 <div class="au-import">
 <label class="au-drop"><strong>拖入单据或出货文件夹</strong><small>XLS、XLSX、文字 PDF、CSV、TSV、TXT · 每份最多 12 MB</small></label>
 <input aria-label="选择单据" multiple type="file" accept=".xls,.xlsx,.pdf,.csv,.tsv,.txt" hidden>
 <input type="file" data-dir-input webkitdirectory multiple hidden>
 <div class="ot-actions au-import-actions"><button class="au-choose" type="button" data-choose>选择单据</button><button type="button" data-choose-dir>选择文件夹</button><button type="button" data-paste>粘贴文字</button><button type="button" data-sample>试用示例</button></div>
 </div>
 <div role="status" data-status></div>
 <div data-workspace hidden>
 <div class="au-workspace">
 <details data-file-panel><summary data-file-heading>本次单据</summary><div data-files></div><button type="button" data-clear>清空本次单据</button></details>
 <details class="au-help"><summary>核对设置</summary>
 <label>比较方式 <select aria-label="比较方式"><option>按发票号自动分组</option><option>全部文件放在一起比较</option></select></label>
 <details class="au-custom-columns"><summary>手动匹配列名 · 用法</summary>
 <small id="au-column-help">某一列没被识别时才需要填。等号左边照抄文件的列名，右边填系统字段，例如型号、数量、单价、金额、箱数或毛重。每行填一列。</small>
 <label>文件列名 = 系统字段 <textarea aria-describedby="au-column-help au-column-example" placeholder="客户方货品代号=型号&#10;本批件量=数量"></textarea></label>
 <small id="au-column-example">例如，文件里的「客户方货品代号」实际是型号，就输入 <code>客户方货品代号=型号</code>。填完会自动重新核对，仅对本次导入有效。</small>
 <div data-mapping-status role="status" class="ot-fail"></div>
 <details class="au-custom-columns"><summary>查看可填写的系统字段</summary><small>${Object.keys(aliases).join('、')}</small></details>
 </details>
 </details></div>
 <div data-result></div>
 <small>金额、收款资料及申报信息请对照原件确认。关闭后清空本次文件。</small>
 </div>`;
 const $=q=>el.querySelector(q),out=$('[data-result]'),list=$('[data-files]'),status=$('[data-status]'),input=$('input[accept]'),dirInput=$('[data-dir-input]'),drop=$('.au-drop'),mapping=$('.au-help textarea');
 const guide=$('[data-guide-text]'),edit=$('[data-guide-edit]'),panel=$('[data-guide-panel]'),draft=$('[data-guide-input]'),tip=$('[data-guide-tip]');
 const guideKey='cudy_audit_guide_v1_'+editor;
 const defaults='1. 将商业发票（CI）、装箱单（PL）和报关资料一起拖入下方，或选择出货文件夹。\n2. 系统按发票号自动分组。多票合并出单时，各份单据用 & 连接完整票号。\n3. 先看「差异」，再看「人工复核」，按工作表和行号核对原件。';
 guide.textContent=defaults;
 try{guide.textContent=localStorage.getItem(guideKey)||defaults}catch{}
 function editing(active){
  edit.hidden=guide.hidden=active;
  panel.hidden=!active;
  if(active){draft.value=guide.textContent;tip.textContent='修改仅保存在当前浏览器';draft.focus()}
  else edit.focus();
 }
 edit.onclick=()=>editing(true);
 $('[data-guide-cancel]').onclick=()=>editing(false);
 $('[data-guide-reset]').onclick=()=>{draft.value=defaults;draft.focus()};
 $('[data-guide-save]').onclick=()=>{
  const value=draft.value.trim();
  if(!value){tip.textContent='请填写说明或恢复默认';return}
  try{
   if(value===defaults)localStorage.removeItem(guideKey);
   else localStorage.setItem(guideKey,value);
  }catch{tip.textContent='保存失败，请检查浏览器存储权限';return}
  guide.textContent=value;editing(false);
 };
 const choose=$('[data-choose]'),chooseDir=$('[data-choose-dir]'),queue=[];
 const workspace=$('[data-workspace]'),filePanel=$('[data-file-panel]'),grouping=$('[aria-label="比较方式"]');
 const docExt=/\.(?:xlsx?|pdf|csv|tsv|txt)$/i;
 choose.onclick=()=>input.click();
 drop.onclick=()=>input.click();
 chooseDir.onclick=()=>dirInput.click();
 let files=[],busy=false,timer,seq=0;
 function draw(){
  workspace.hidden=!files.length;
  if(!files.length)filePanel.open=false;
  $('[data-file-heading]').textContent=`本次单据（${files.length} 份）`;
  $('[data-sample]').hidden=!!files.length;
  choose.textContent=files.length?'继续添加单据':'选择单据';
  list.innerHTML=files.map((f,i)=>`<div class="au-file">${f.manual?`<details><summary>${esc(f.name)}</summary><textarea aria-label="单据文字 ${i+1}" maxlength="10000000" placeholder="粘贴单据，保留表头和分列"></textarea></details>`:`<span class="au-filename">${esc(f.name)}</span>`}<small data-meta></small><button aria-label="移除第 ${i+1} 份文件" data-remove>移除</button></div>`).join('');
  Array.from(list.children).forEach((row,i)=>{
   const file=files[i],details=row.querySelector('details'),area=row.querySelector('textarea');
   if(file.manual){
    details.ontoggle=()=>{if(details.open&&area.value!==file.text)area.value=file.text};
    area.oninput=()=>{file.text=area.value;file.error='';schedule()};
   }
   row.querySelector('button').onclick=()=>{files.splice(i,1);draw();run()};
  });
 }
 function schedule(){clearTimeout(timer);out.replaceChildren();timer=setTimeout(run,350)}
 function run(){
  clearTimeout(timer);out.replaceChildren();if(busy)return;
  status.textContent='';
  const mappingStatus=$('[data-mapping-status]');
  mappingStatus.textContent='';
  if(!files.length)return;
  const dict=new Map(names);
  for(const line of mapping.value.split(/\r?\n/).filter(x=>x.trim())){
   const [a,b,...rest]=line.split(/[=＝]/).map(x=>x.trim());
   if(!a||!Object.hasOwn(aliases,b)||rest.length){
    mappingStatus.textContent='请检查「'+line+'」。按「文件列名=系统字段」填写，右边从下方字段列表选。';
    return;
   }
   dict.set(keyOf(a),b);
  }
  const parsed=[];
  files.forEach((f,i)=>{
   const meta=list.children[i].querySelector('[data-meta]');
   if(!f.text.trim()){meta.textContent=f.error||'待粘贴';return}
   try{
    const d=extractBatch(f.text,dict);
    const summary=['数量','整机箱数','配件数量','箱数','金额','不同 MAC 数','不同 SN 数','委托柜量','委托报关金额'].flatMap(k=>d.data.get(k)?.length===1?[k+' '+d.data.get(k)[0].val]:[]);
    meta.textContent=summary.join(' · ')||d.data.size+' 项';
    parsed.push({...d,index:i,name:(i+1)+' · '+f.name});
   }catch{meta.textContent='识别失败，请检查原件'}
  });
  const force=grouping.selectedIndex===1;
  const ids=[...new Set(parsed.map(x=>x.id).filter(Boolean))];
  for(const d of parsed){
   const file=files[d.index],meta=list.children[d.index].querySelector('[data-meta]');
   if(!force&&ids.length&&!d.id&&d.kind!=='运输委托书'&&(ids.length>1||d.data.has('客户型号'))){
    const choose=document.createElement('select');
    choose.setAttribute('aria-label','选择对应发票 '+d.name);
    choose.innerHTML='<option value="">待配对</option>'+ids.map(id=>`<option value="${esc(id)}">${esc(id)}</option>`).join('');
    if(ids.includes(file.group))choose.value=d.group=file.group;
    choose.onchange=()=>{file.group=choose.value;run()};
    meta.append(choose);
   }
  }
  const groups=reconcile(parsed,force);
  const invoiceEntries=parsed.flatMap(f=>{
   const v=f.data.get('发票号');
   return v?.length===1?[{f,v}]:[];
  });
  const distinctInvoices=new Set(invoiceEntries.map(({v})=>invoiceKey(v[0].val)));
  const invoiceMismatch=distinctInvoices.size>1;
  const issues=groups.flatMap(g=>g.files).flatMap(d=>{
   const byReason=new Map();
   for(const w of d.warnings){
    const key=w.replace(/\[\d+\]/g,'');
    if(!byReason.has(key))byReason.set(key,[]);
    byReason.get(key).push(w);
   }
   return [...byReason.values()].map(group=>({file:d,location:group[0],text:d.name+' · '+group[0]+(group.length>1?'（共 '+group.length+' 处）':'')}));
  });
  // Related packing lists are compared separately, never summed across invoice suffixes.
  const related=[];
  const lists=parsed.filter(f=>!f.data.has('合同号')&&!f.data.has('金额')&&f.id&&!f.id.includes(' & ')&&f.data.has('表列总件数'));
  if(!force)for(const base of lists){
   const matches=lists.filter(f=>f.id!==base.id&&f.id.replace(/-\d+$/,'')===base.id);
   if(matches.length!==1)continue;
   const other=matches[0],models=base.data.get('明细型号清单')?.[0]?.val;
   if(!models||models!==other.data.get('明细型号清单')?.[0]?.val)continue;
   const rows=reconcile([base,other],true)[0].diff;
   if(base.data.has('配件数量')!==other.data.has('配件数量')){
    rows.push({k:'配件数量',entries:[base,other].map(f=>({f,v:f.data.get('配件数量')||[{val:'未列出',loc:'箱单主表'}]}))});
   }
   related.push(...rows.filter(row=>row.k!=='发票号'));
  }
  const pending=groups.find(g=>g.name==='待配对')?.files.length||0;
  const count=groups.reduce((n,g)=>n+g.diff.length,0);
  const unread=files.length-parsed.length;
  status.textContent=unread?`已读取 ${parsed.length} / ${files.length} 份。请展开「本次单据」查看尚未读取的文件。`:'';
  if(unread||pending)filePanel.open=true;
  if(!parsed.length)return;
  function table(rows){
   return `<div class="ot-table"><table><thead><tr><th>字段</th><th>识别值</th><th>单据及位置</th></tr></thead><tbody>${rows.slice(0,500).map(({k,entries})=>`<tr><th>${esc(auditFieldLabel(k))}</th><td colspan="2">${entries.flatMap(({f,v})=>v.map(x=>`<div class="au-pair au-source-origin"><b>${esc(auditDisplayValue(f,k,x.val))}</b><div><b class="au-doc-type">${esc(auditDocumentType(f,x.loc))}</b><small>${esc(f.name)} · ${esc(auditSourceLocation(x.loc))}</small></div></div>`)).join('')}</td></tr>`).join('')}</tbody></table>${rows.length>500?'只展示前 500 项，请按票拆分核对。':''}</div>`;
  }
  function reviewTable(group){
   const computed={
    货款:'把该型号的发票明细金额相加。',
    货款合计:'把全部型号的发票货款相加。',
    赠品台数:'按发票标为赠品（FOC）的明细统计。',
    费用合计:'按发票单独列出的费用汇总。'
   };
   function reason(k,entries,v){
    const field=k.split(' · ').at(-1);
    const note=computed[field]||'';
    if(v.length>1)return {label:'同一单据有多个值',text:'请根据原件确认适用的明细或合计。'};
    if(group.name==='待配对')return {label:'待确认出货批次',text:'请在「本次单据」选择对应的发票号，再核对这一字段。'};
    if(group.name==='运输委托书')return {label:'委托书列示值',text:'用于确认拖车或委托报关信息。'};
    const missing=group.files.filter(doc=>!entries.some(entry=>entry.f===doc));
    if(entries.length>1&&['金额','单价','货款','货款合计','费用合计'].includes(field)&&entries.every(e=>e.v.length===1))return {label:'币种不一致或不明确',text:'请先确认各份单据的币种，再比较金额。'};
    if(note){
     const zero=num(v[0].val)===0;
     const zeroNote=zero&&field==='赠品台数'?'本次未读到标为赠品的明细。':
      zero&&field==='费用合计'?'本次未读到单列费用。':'';
     return {label:'按单据明细计算',text:note+zeroNote};
    }
    if(group.files.length===1)return {label:'本票仅上传一份单据',text:'这是从本文件读到的值。如需对照，请添加同票单据。'};
    if(missing.length)return {label:'其他单据未读到同一字段',text:'未读到此字段的文件 '+missing.map(doc=>auditDocumentType(doc)+' '+doc.name).join('；')+'。'};
    return {label:'同组存在多个值',text:'请先核对列有多个值的单据原件，确认对应关系。'};
   }
   const items=group.review.flatMap(({k,entries,note})=>entries.map(({f,v})=>{
    const info=note?{label:'确认申报范围',text:note}:reason(k,entries,v), currency=f.data.get('币种')?.[0]?.val||'';
    const field=k.split(' · ').at(-1);
    const money=currency&&['货款','货款合计','费用合计','金额','单价'].includes(field);
    return `<tr><td><b>${esc(auditDocumentType(f,v[0].loc))}</b><small>${esc(f.name)}</small></td><th scope="row">${esc(auditFieldLabel(k))}</th>
     <td>${v.map(x=>`<div class="au-source-origin"><b>${esc(money&&num(x.val)!==null&&!/[A-Z¥$€]/i.test(x.val)?currency+' '+x.val:x.val)}${field==='赠品台数'?' 台':''}</b><small>${esc(auditSourceLocation(x.loc))}</small></div>`).join('')}</td>
     <td><b>${esc(info.label)}</b><small>${esc(info.text)}</small></td></tr>`;
   }));
   return `<div class="ot-table au-review-table"><table><thead><tr><th>来源单据</th><th>具体字段</th><th>读到的值和位置</th><th>核对说明</th></tr></thead><tbody>${items.slice(0,500).join('')}</tbody></table>${items.length>500?'只展示前 500 条，请按票拆分核对。':''}</div>`;
  }
  const matched=groups.reduce((n,g)=>n+g.same.length,0);
  const review=groups.reduce((n,g)=>n+g.review.length,issues.length);
  const invoices=parsed.filter(d=>d.kind==='商业发票');
  const invoicesWithIssues=invoices.filter(d=>d.checks.some(check=>!check.ok));
  const fieldValue=(d,field)=>d.data.get(field)?.length===1?d.data.get(field)[0]:null;
  const invoiceSummary=groupInvoices=>groupInvoices.length?`<details class="au-invoices">
    <summary>商业发票自检（${groupInvoices.length} 份）</summary><small>逐张验算数量 × 单价及明细合计。</small>
    <div class="ot-table"><table><thead><tr><th>发票号</th><th>料号 / 型号</th><th>数量</th><th>发票金额</th><th>自检结果</th></tr></thead><tbody>
    ${groupInvoices.map(d=>{
     const total=fieldValue(d,'金额'), currency=fieldValue(d,'币种')?.val||'', errors=d.checks.filter(check=>!check.ok);
     const result=errors.length?`${errors.length} 项异常`:d.checks.length?`${d.checks.length} 项通过`:'未读到可验算的明细';
     return `<tr><th scope="row">${esc(d.id||d.name)}</th>
      <td>${esc(fieldValue(d,'明细型号清单')?.val||fieldValue(d,'料号 / 型号')?.val||'—')}</td>
      <td>${esc(fieldValue(d,'数量')?.val||'—')}</td>
      <td>${total?esc([currency,total.val].filter(Boolean).join(' ')):'—'}</td>
      <td><div class="au-source-origin"><b class="${errors.length?'ot-fail':''}">${esc(result)}</b>${errors[0]?.loc||total?.loc?`<small>${esc(auditSourceLocation(errors[0]?.loc||total.loc))}</small>`:''}</div></td></tr>`;
    }).join('')}</tbody></table></div></details>`:'';
  function renderAuditGroup(group){
   const {name,files:documents,diff,review:fields,same}=group;
   const warnings=issues.filter(issue=>documents.includes(issue.file));
   const reviewLabel=[fields.length?'未对照字段 '+fields.length+' 项':'',warnings.length?'提示 '+warnings.length+' 条':''].filter(Boolean).join(' · ')||'0 项';
   const accountMismatch=diff.some(row=>row.k==='收款账号');
   return `<section class="au-group au-ticket">
    <h3>${esc(name)} · ${documents.length} 份</h3><small>${documents.map(d=>esc(d.name)).join('　')}</small>
    ${[...new Set(documents.map(d=>d.variantNote).filter(Boolean))].map(note=>'<p>'+esc(note)+'</p>').join('')}
    ${group.alias?`<p>本票型号关联　${esc(group.alias.join(' ↔ '))}（数量、币种、单价和总金额一致，仅本票适用）</p>`:''}
    <details class="au-ticket-diff" open>
      <summary>差异（${diff.length} 项）</summary>
      ${accountMismatch?'<p class="ot-fail">收款账号不同，请暂停付款并通过已知渠道确认。</p>':''}
      ${diff.length?table(diff):`<p>${name==='待配对'?'请先在「本次单据」选择对应票号。':documents.length<2?'本组只有一份单据，暂未做跨文件对照。':same.length?'已完成对照的字段中，未发现差异。':'本组暂未找到可直接对照的共同字段。'}</p>`}
    </details>
    <details class="au-ticket-review"${warnings.length||name==='待配对'?' open':''}>
      <summary>人工复核（${reviewLabel}）</summary>
      ${warnings.length?`<ul class="au-ticket-notes">${warnings.slice(0,100).map(w=>`<li class="au-source-origin">${esc(w.text)}</li>`).join('')}</ul>${warnings.length>100?'<small>仅显示前 100 条提示，请分批核对。</small>':''}`:''}
      ${fields.length?reviewTable(group):warnings.length?'':'<p>本组暂无待人工复核的字段。</p>'}
    </details>
    <details class="au-ticket-same">
      <summary>一致（${same.length} 项）</summary>
      ${same.length?table(same):'<p>本组暂无已确认一致的字段。</p>'}
    </details>
    ${group.info.length?`<details><summary>仅供参考（${group.info.length} 项）</summary><small>只有一份文件提供了这些信息，未做跨单据核对。</small>${table(group.info)}</details>`:''}
    ${invoiceSummary(documents.filter(d=>d.kind==='商业发票'))}
   </section>`;
  }
  const totals=[
    [force?'跨文件差异':'组内差异',count,count?'au-flag':''],
    [invoices.length?'发票自检异常':'一致字段',invoices.length?invoicesWithIssues.length:matched,invoicesWithIssues.length?'au-flag':''],
    ['待人工复核',review,''],
    ['已读取单据',parsed.length,'']
  ];
  out.innerHTML=`<div class="au-results-head"><h3>核对结果</h3><small>${force?'全部文件一起比较':'按发票号分组'}${pending?` · ${pending} 份待配对`:''}</small></div>
  ${invoiceMismatch?`<section class="au-invoice-alert" aria-labelledby="au-invoice-alert-title">
    <h3 id="au-invoice-alert-title">发票号不一致 · ${distinctInvoices.size} 个不同号码</h3>
    <p>如果这些文件属于同一票出货，请检查是否套用了旧版单据、忘记更新发票号，或传错了文件。后缀（如 -1）也请逐字核对。</p>
    <small>${force?'当前为全部文件对照。确认归属后，可切回按发票号分组。':'正常的分票请按各自的完整发票号核对。'}</small>
    <details><summary>查看各文件的发票号 · ${esc([...distinctInvoices].slice(0,4).join('、'))}${distinctInvoices.size>4?' 等':''}</summary>${table([{k:'发票号',entries:invoiceEntries}])}</details>
  </section>`:''}
  <div class="au-summary" role="status">${totals.map(([label,value,style])=>`<div class="${style}"><span>${label}</span><strong>${value}</strong></div>`).join('')}</div>
  ${groups.map(renderAuditGroup).join('')}
  ${related.length?`<details class="au-group"><summary>跨票箱单对照（${related.length} 项）</summary><p>以下对照来自型号相同、发票号后缀不同的箱单。</p>${table(related)}</details>`:''}`;
 }
 async function add(selection){
  if(!selection.length)return;
  for(const file of selection)queue.push(file);
  if(busy)return;
  busy=true;clearTimeout(timer);out.replaceChildren();list.inert=true;
  const actions=el.querySelectorAll('button:not([data-choose]):not([data-choose-dir])');actions.forEach(b=>b.disabled=true);
  try{
   while(queue.length){
    const file=queue.shift();
    status.textContent='正在本机读取 '+(files.length+1)+' / '+(files.length+queue.length+1)+' · '+file.name;
    const f={name:file.name,text:''};
    try{
     const text=await readFile(file);
     if(!text.trim()||text.length>10000000)throw Error('内容为空或过长，请分段粘贴');
     f.text=text;
    }catch(e){f.error='读取失败 · '+e.message}
    files.push(f);
   }
  }finally{busy=false;list.inert=false;actions.forEach(b=>b.disabled=false);draw();run()}
 }
 async function collectDroppedFiles(dt){
  const items=Array.from(dt?.items||[]);
  const entries=items.map(it=>it.webkitGetAsEntry?.()).filter(Boolean);
  if(!entries.length)return Array.from(dt?.files||[]);
  const outFiles=[];
  const walk=async entry=>{
   if(entry.isFile){
    const file=await new Promise(res=>entry.file(res,()=>res(null)));
    if(file&&!file.name.startsWith('~$')&&!file.name.startsWith('.')&&docExt.test(file.name))outFiles.push(file);
   }else if(entry.isDirectory){
    const reader=entry.createReader();
    for(;;){
     const batch=await new Promise(res=>reader.readEntries(res,()=>res([])));
     if(!batch.length)break;
     for(const child of batch)await walk(child);
    }
   }
  };
  for(const e of entries)await walk(e);
  return outFiles.length?outFiles:Array.from(dt?.files||[]);
 }
 input.onchange=()=>{const selected=Array.from(input.files);input.value='';return add(selected)};
 dirInput.onchange=()=>{
  const raw=Array.from(dirInput.files||[]);dirInput.value='';
  const valid=raw.filter(f=>!f.name.startsWith('~$')&&!f.name.startsWith('.')&&docExt.test(f.name));
  if(!valid.length){status.textContent='所选文件夹里未找到 XLS/XLSX/PDF/CSV/TXT 单据。';return}
  return add(valid);
 };
 const onOver=e=>{e.preventDefault();drop.classList.add('over')};
 const onLeave=e=>{if(!el.contains(e.relatedTarget))drop.classList.remove('over')};
 const onDrop=async e=>{e.preventDefault();drop.classList.remove('over');const picked=await collectDroppedFiles(e.dataTransfer);if(!picked.length){status.textContent='未检测到支持的单据文件（支持 XLS/XLSX/PDF/CSV/TXT）。';return}return add(picked)};
 el.ondragover=onOver;el.ondragleave=onLeave;el.ondrop=onDrop;
 $('[data-paste]').onclick=()=>{files.push({name:'粘贴单据 '+(++seq),text:'',manual:true});draw();run();list.lastElementChild.querySelector('details').open=true;list.lastElementChild.querySelector('textarea').focus()};
 $('[data-clear]').onclick=()=>{files=[];mapping.value='';mapping.closest('details').open=false;grouping.selectedIndex=0;draw();run();choose.focus()};
 $('[data-sample]').onclick=()=>{
  if(files.length){status.textContent='请先清空文件再试用示例';return}
  const sample=(name,sheet,rows)=>({
   name:'示例 · '+name+'.xlsx',
   text:'【工作表 '+sheet+'】\n'+rows.map((row,i)=>'['+(i+1)+'] '+row.join('\t')).join('\n')
  });
  const ticket=['Invoice No: DEMO-101'];
  files=[
   sample('商业发票','CI',[['COMMERCIAL INVOICE'],ticket,['Model','Qty','Unit Price','Amount'],['AX3000',3000,20,59800],['Total',3000,'',59800]]),
   sample('装箱单','PL',[ticket,['型号','数量','箱数'],['AX3000',2980,149]]),
   sample('报关资料','申报明细',[ticket,['型号','数量','箱数'],['AX3000',3000,150]])
  ];
  draw();run();
  status.textContent="示例 DEMO-101 · 装箱单少 20 台、少 1 箱。商业发票应为 3,000 × 20 = 60,000，列示金额少 200。";
 };
 mapping.oninput=schedule;grouping.onchange=run;
}

function selectProducts(text,products,chips){
  const q=text.normalize('NFKC').toUpperCase(),rules=[],pending=[];
  const rule=(label,read,test,strict=true)=>rules.push({label,read,test,strict});
  const m=q.match(/\b(AXE?|BE|AC)\s?(\d{3,5})\b/);
  if(m)rule(m[1]+m[2],p=>p.title.match(/\b(?:AXE?|BE|AC)\d{3,5}\b/i)?.[0],x=>x.toUpperCase()===m[1]+m[2]);
  const gen=q.match(/WI[\s-]?FI\s*([4567]E?)/);
  if(gen)rule('Wi-Fi '+gen[1],p=>p.wifiGen,x=>x.toUpperCase().replace(/[- ]/g,'')==='WIFI'+gen[1]);
  if(/路由器|\bROUTERS?\b/.test(q))rule('路由器',p=>p.cat,x=>['路由器','Mesh 套装','4G/5G 蜂窝'].includes(x));
  if(/交换机|\bSWITCH(ES)?\b/.test(q))rule('交换机',p=>p.cat,x=>x==='交换机');
  for(const [name,re] of [['Mesh',/MESH|组网/],['VPN',/\bVPN\b/],['PoE',/\bPOE\b/],['TR-069',/TR[\s-]?069/],['OpenWrt',/OPENWRT/]]){
    if(re.test(q))rule(name,p=>p.features?.includes(name)?name:null,()=>true);
  }
  for(const [name,re] of [['瑞昱',/REALTEK|瑞昱|瑞雨|RTL\d+/],['联发科',/MEDIATEK|\bMTK\b|联发科|MT\d{4}/],['高通',/QUALCOMM|高通/]]){
    if(!re.test(q))continue;
    const role=/(网口芯片|以太网芯片|PHY\b)/.test(q)?'网口':/WI[\s-]?FI\s*(芯片|CHIP)/.test(q)?'Wi-Fi':'主控';
    const part=q.match(/\b(?:RTL|MT)\d{4}\w*/)?.[0];
    rule(role+' '+(part||name),p=>chips[p.id]?.find(c=>c[0].includes(role))?.[1],x=>x.toUpperCase().includes(part||name));
  }
  for(const [k,field] of [['RAM','ramMb'],['FLASH','flashMb']]){
    const r=q.match(new RegExp(k+'\\s*[:≥=]?\\s*(\\d+)\\s*MB'))||q.match(new RegExp('(\\d+)\\s*MB\\s*(?:DDR\\d?\\s*)?'+k));
    if(r)rule(k+' ≥ '+r[1]+' MB',p=>p[field],x=>+x>=+r[1]);
  }
  for(const band of [...new Set(q.match(/\b[BN]\d{1,3}\b/g)||[])]){
    rule(band+'（需核地区版）',p=>p.cellBands,x=>[...x.toUpperCase().matchAll(/\b([BN])(\d+(?:\/\d+)*)/g)].some(a=>a[1]===band[0]&&a[2].split('/').includes(band.slice(1))),false);
  }
  const model=q.match(/\b(?:WR|TR|LT|P|M|AP|RE|GS|FS|X)\d{1,5}[A-Z]*\b/)?.[0];
  if(model)rule(model,p=>p.model,x=>new RegExp('\\b'+model+'\\b','i').test(x));
  for(const s of ['CKD','SKD','OEM','ODM','FOTA','SNMP','FCC','TR-369','BOM','MOQ'])if(q.includes(s))pending.push(s);
  if(/WITHOUT|不含|不带|不要|无需|禁止|EXCLUD/.test(q))pending.push('排除条件和供货范围');
  const results=[];
  if(rules.length)for(const p of products){
    const yes=[],unknown=[],no=[];
    for(const r of rules){
      const x=r.read(p);
      if(!x)unknown.push(r.label);
      else if(r.test(x))yes.push(r.label+(r.label===x||x===p.model||x===p.cellBands?'':' · '+x));
      else if(r.strict)no.push(r.label+'（实际 '+x+'）');
      else unknown.push(r.label);
    }
    if(yes.length)results.push({p,yes,unknown,no});
  }
  results.sort((a,b)=>Number(!!a.no.length)-Number(!!b.no.length)||b.yes.length-a.yes.length||a.no.length-b.no.length);
  return {rules,pending,results};
}
function selector(el,products,chips){
  el.innerHTML=`<p>粘贴中英文需求，或导入询盘。支持型号、AX / BE 等级、Wi-Fi 代际、Mesh、芯片和内存等条件。未注明芯片用途时按主控查找。</p><div data-source></div><button class="primary">匹配 ${products.length} 款产品</button><div data-result></div>`;
  const out=el.querySelector('[data-result]');
  const area=source(el.querySelector('[data-source]'),'客户需求','例如：Wi-Fi 6 AX3000 Mesh 路由器，MTK 主控，256 MB RAM',()=>out.replaceChildren());
  el.querySelector('button').onclick=()=>{
    const {rules,pending,results}=selectProducts(area.value,products,chips);
    const exact=results.filter(r=>!r.no.length&&!r.unknown.length);
    out.innerHTML=`<p><b>已识别</b>　${esc(rules.map(r=>r.label).join(' / ')||'未识别到规格，请补充型号或参数。')}</p>
    ${pending.length?'<p class="ot-warn">另需确认　'+esc(pending.join(' / '))+'</p>':''}
    <small>仅按列出的条件做本地规则匹配。内存和闪存按最低容量筛选。未识别的要求、定制、地区版本和认证请另行核实。</small>
    ${rules.length?`<h3>${exact.length} 款符合已识别条件</h3>${!results.length?'无匹配，请调整条件或核对规格库。':''}`:''}
    <div data-list></div><button data-more hidden>继续查看</button>`;
    const list=out.querySelector('[data-list]'),more=out.querySelector('[data-more]');
    let start=0;
    more.onclick=()=>{
      for(const {p,yes,no,unknown} of results.slice(start,start+8)){
        const href=/^https:\/\/(?:www\.)?cudy\.com\//.test(p.url)?`<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">官网规格 ↗</a>`:'';
        list.insertAdjacentHTML('beforeend',`<article class="ot-box"><div class="ot-actions"><b>${esc(p.model)}</b>${href}</div><small>${esc(p.title)}</small><div class="ot-good">符合　${esc(yes.join(' / '))}</div>${unknown.length?'<div class="ot-warn">待确认　'+esc(unknown.join(' / '))+'</div>':''}${no.length?'<div class="ot-fail">不符　'+esc(no.join(' / '))+'</div>':''}</article>`);
      }
      start+=8;more.hidden=start>=results.length;
    };
    more.onclick();
  };
}
function roadmap(el,api,resume){
  const plan=api.plan?.();
  if(!plan){el.textContent='暂未读取到团队开发清单，请刷新工作台重试。';return;}
  const live=['智能装柜计算器','商务单据核对','AI 产品选型','产品选型'];
  const rows=plan.table?.rows||[];
  const rank=r=>{const n=api.priorities?.indexOf(r[0])??-1;return n<0?99:n;};
  const pending=rows.filter(r=>!live.includes(r[1])).sort((a,b)=>rank(a)-rank(b)),ready=rows.filter(r=>live.includes(r[1]));
  const table=items=>`<div class="ot-road-list">${items.map(([priority,name,...info])=>`<article><b>${esc(name==='AI 产品选型'?'产品选型（规则匹配）':name)}</b><span>${esc(info.join(' · '))}</span><em data-level="${live.includes(name)?'':esc(priority)}">${live.includes(name)?'已有初版':esc(priority||'待讨论')}</em></article>`).join('')}</div>`;
  el.innerHTML=`<div class="ot-actions"><h3>待开发 · ${pending.length} 项</h3><div>${plan.table?'<button data-add>＋ 加一行</button> ':''}<button data-copy>复制</button> <button data-edit>编辑</button></div></div>
    <p>按优先级排列，同级保留原顺序。点击「编辑」可调整优先级，保存后团队可见。</p>
    ${plan.table?table(pending):`<pre>${esc(plan.content)}</pre>`}
    ${ready.length?`<details><summary>已有初版 · ${ready.length} 项</summary><small>以下保留原始需求供对照，部分功能仍待完善。</small>${table(ready)}</details>`:''}`;
  el.querySelector('[data-copy]').onclick=e=>copy(e.currentTarget,plan.content);
  el.querySelectorAll('[data-edit],[data-add]').forEach(btn=>btn.onclick=()=>api.edit(btn.hasAttribute('data-add'),resume));
}
function feedbackPanel(root,api){
  if(!api)return ()=>{};
  const panels=labels.map((label,index)=>{
    const box=root.ownerDocument.createElement(index===1?'details':'div');
    box.className='ot-feedback';
    box.hidden=true;
    box.innerHTML=`${index===1?'<summary>使用反馈 <span data-feedback-count></span></summary>':''}
      <div class="ot-actions"><h3${index===1?' hidden':''}>${label} · 使用反馈 ${index===1?'':'<span data-feedback-count></span>'}</h3><button type="button" data-refresh>刷新评论</button></div>
      <form><textarea aria-label="${label}评论" maxlength="2000" placeholder="遇到了什么问题？希望怎么改？" required></textarea>
      <div class="ot-actions"><small>${esc(api.author)} · 评论同步到团队讨论区，请勿填写敏感信息。</small><button class="primary" type="submit" disabled>发表评论</button></div></form>
      <div role="status" aria-live="polite"></div><div class="ot-thread"></div>`;
    root.append(box);
    const area=box.querySelector('textarea'),send=box.querySelector('[type=submit]'),refresh=box.querySelector('[data-refresh]');
    const status=box.querySelector('[role=status]'),thread=box.querySelector('.ot-thread');
    let id;
    function draw(){
      const comments=api.read(index);
      box.querySelector('[data-feedback-count]').textContent=comments.length;
      thread.innerHTML=comments.length?comments.slice().reverse().map(c=>`<article><b>${esc(c.author||'团队成员')}</b><time>${esc(c.createdAt)}</time><p>${esc(c.text)}</p></article>`).join(''):'<small>还没有评论，欢迎提出第一条建议。</small>';
    }
    area.oninput=()=>{id=null;status.textContent='';send.disabled=!area.value.trim();};
    refresh.onclick=async()=>{
      refresh.disabled=true;status.textContent='正在刷新…';
      try{if(!await api.refresh())throw Error();draw();status.textContent='评论已刷新';}
      catch{status.textContent='暂时无法刷新，请稍后再试。';}
      finally{refresh.disabled=false;}
    };
    box.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      if(send.disabled||!area.value.trim())return;
      id ||= api.uid();
      area.disabled=send.disabled=refresh.disabled=true;
      status.textContent='正在发表…';
      try{
        if(!await api.post(index,label,area.value,id))throw Error();
        area.value='';id=null;draw();thread.scrollTop=0;status.textContent='已发表，团队成员可见。';
      }catch{status.textContent='未确认保存，已保留输入。请刷新评论后重试。';}
      finally{area.disabled=refresh.disabled=false;send.disabled=!area.value.trim();}
    };
    return {box,draw};
  });
  return i=>panels.forEach(({box,draw},j)=>{box.hidden=i!==j;if(i===j)draw();});
}
const fxCurrencies = {
  USD:'美元', CNY:'人民币', EUR:'欧元', GBP:'英镑', HKD:'港元', JPY:'日元', RUB:'俄罗斯卢布',
  KRW:'韩元', TWD:'新台币', INR:'印度卢比', AED:'阿联酋迪拉姆', AUD:'澳元', CAD:'加元',
  SGD:'新加坡元', THB:'泰铢', MYR:'马来西亚林吉特', IDR:'印尼盾', PHP:'菲律宾比索',
  VND:'越南盾', SAR:'沙特里亚尔', KES:'肯尼亚先令', ZAR:'南非兰特', BRL:'巴西雷亚尔',
  MXN:'墨西哥比索', CHF:'瑞士法郎', TRY:'土耳其里拉', PLN:'波兰兹罗提'
};
// Frankfurter USD quotes bundled with this release so the first calculation works offline.
const fxSnapshot = {
  AED: [3.6725,"2026-12-14"], AUD: [1.531,"2026-12-14"], BRL: [5.7388,"2026-12-13"],
  CAD: [1.4354,"2026-12-14"], CHF: [0.85976,"2026-12-14"], CNY: [6.6717,"2026-12-14"],
  EUR: [0.92488,"2026-12-14"], GBP: [0.77134,"2026-12-14"], HKD: [7.8371,"2026-12-14"],
  IDR: [18382,"2026-12-14"], INR: [92.45,"2026-12-13"], JPY: [161.35,"2026-12-14"],
  KES: [130.08,"2026-12-13"], KRW: [1324.87,"2026-12-14"], MXN: [19.8865,"2026-12-13"],
  MYR: [4.1652,"2026-12-14"], PHP: [64.074,"2026-12-14"], PLN: [4.1298,"2026-12-13"],
  RUB: [82.63,"2026-12-13"], SAR: [3.75,"2026-12-14"], SGD: [1.2956,"2026-12-14"],
  THB: [33.946,"2026-12-14"], TRY: [51.171,"2026-12-13"], TWD: [33.072,"2026-12-13"],
  VND: [26042,"2026-12-14"], ZAR: [17.477,"2026-12-13"]
};
const fxStorageKey = 'cudy-reference-rates-v1';
const fxRefreshInterval = 10*60*1000;
let fxRates=fxSnapshot, fxFetchedAt=0, fxRequest;
function validFxQuote(quote){
  return Array.isArray(quote)&&Number.isFinite(quote[0])&&quote[0]>0&&/^\d{4}-\d{2}-\d{2}$/.test(quote[1]);
}
try{
  const cached=JSON.parse(localStorage.getItem(fxStorageKey));
  if(cached&&Number.isFinite(cached.fetchedAt)&&cached.fetchedAt<=Date.now()&&
    Object.keys(fxSnapshot).every(code=>validFxQuote(cached.rates?.[code])&&cached.rates[code][1]>=fxSnapshot[code][1])){
    fxRates=cached.rates;
    fxFetchedAt=cached.fetchedAt;
  }
}catch{}
function refreshFxRates(){
  if(fxRequest)return fxRequest;
  fxRequest=(async()=>{
    const quotes=Object.keys(fxSnapshot).sort().join(',');
    const response=await fetch('https://api.frankfurter.dev/v2/rates?base=USD&quotes='+quotes,{signal:AbortSignal.timeout(3500),cache:'no-cache'});
    if(!response.ok)throw Error('汇率读取失败');
    const rows=await response.json();
    const rates=Object.fromEntries(rows.filter(row=>row.base==='USD'&&Object.hasOwn(fxSnapshot,row.quote)&&validFxQuote([row.rate,row.date])).map(row=>[row.quote,[row.rate,row.date]]));
    if(!Object.keys(fxSnapshot).every(code=>validFxQuote(rates[code])))throw Error('汇率不完整');
    for(const code of Object.keys(fxSnapshot)){
      if(rates[code][1]<fxRates[code][1])rates[code]=fxRates[code];
    }
    fxRates=rates;
    fxFetchedAt=Date.now();
    try{localStorage.setItem(fxStorageKey,JSON.stringify({rates,fetchedAt:fxFetchedAt}));}catch{}
  })().finally(()=>{fxRequest=null;});
  return fxRequest;
}
function fxRateFor(base,quote){
  const first=base==='USD'?[1,null]:fxRates[base];
  const second=quote==='USD'?[1,null]:fxRates[quote];
  const dates=[...new Set([first[1],second[1]].filter(Boolean))].sort();
  return {rate:second[0]/first[0],date:dates.join(' / ')};
}
function exchange(el){
  const options=Object.entries(fxCurrencies).map(([code,name])=>`<option value="${code}">${code} · ${name}</option>`).join('');
  el.className='ot-fx';
  el.innerHTML=`<div class="ot-fx-shortcuts" role="group" aria-label="常用换算"><span>常用换算</span>
    <button type="button" data-pair="USD CNY">美元 → 人民币</button>
    <button type="button" data-pair="EUR CNY">欧元 → 人民币</button>
    <button type="button" data-pair="CNY USD">人民币 → 美元</button>
    <button type="button" data-pair="RUB CNY">卢布 → 人民币</button>
    <button type="button" data-pair="JPY CNY">日元 → 人民币</button>
  </div>
  <div class="ot-fx-entry">
    <label>金额<input data-amount type="text" inputmode="decimal" autocomplete="off" placeholder="例如 1,250.50 或 USD 1,250.50"></label>
    <label>原币种<select data-from>${options}</select></label>
    <button type="button" data-swap aria-label="互换币种" title="互换币种">⇄</button>
    <label>目标币种<select data-to>${options}</select></label>
  </div>
  <div class="ot-fx-result">
    <small>换算结果</small>
    <output data-total aria-live="polite">—</output>
    <div data-rate></div>
    <button type="button" data-copy disabled>复制换算结果</button>
  </div>
  <div class="ot-fx-controls">
    <label>汇率来源<select data-mode><option value="latest">自动参考汇率</option><option value="manual">手动输入汇率</option></select></label>
    <label data-manual-label hidden><span></span><input data-manual inputmode="decimal" autocomplete="off" placeholder="输入汇率"></label>
    <button type="button" data-refresh>刷新汇率</button>
  </div>
  <div data-status role="status"></div>
  <small>参考汇率按美元交叉换算。<a href="https://frankfurter.dev/" target="_blank" rel="noopener noreferrer">数据来源</a></small>`;
  const get=selector=>el.querySelector(selector);
  const amount=get('[data-amount]'), from=get('[data-from]'), to=get('[data-to]');
  const mode=get('[data-mode]'), manual=get('[data-manual]'), manualLabel=get('[data-manual-label]');
  const result=get('[data-total]'), rateLine=get('[data-rate]'), status=get('[data-status]');
  const refresh=get('[data-refresh]'), copyButton=get('[data-copy]');
  let refreshing=false, refreshFailed=false, copyText='';
  from.value='USD';
  to.value='CNY';

  function formatRate(rate){
    return new Intl.NumberFormat('en-US',{maximumSignificantDigits:10,useGrouping:false}).format(rate);
  }
  function render(){
    const base=from.value,quote=to.value,same=base===quote,custom=mode.value==='manual';
    manualLabel.hidden=!custom||same;
    manualLabel.querySelector('span').textContent=`1 ${base} 等于多少 ${quote}`;
    refresh.hidden=custom||same;
    refresh.disabled=refreshing;
    for(const button of el.querySelectorAll('[data-pair]')){
      button.setAttribute('aria-pressed',String(button.dataset.pair===`${base} ${quote}`));
    }
    const raw=amount.value.normalize('NFKC').trim();
    const value=num(raw);
    const manualRate=num(manual.value);
    const reference=custom||same?null:fxRateFor(base,quote);
    const rate=same?1:custom?manualRate:reference.rate;
    let source='';
    if(same)source='同币种';
    else if(custom)source='手动汇率';
    else source=`Frankfurter · ${reference.date}${fxFetchedAt?'':' · 内置参考汇率'}`;
    rateLine.textContent=rate>0?`1 ${base} = ${formatRate(rate)} ${quote} · ${source}`:'';
    status.textContent=raw&&value===null?'请输入有效金额，例如 1,250.50。':
      same?'':custom?rate>0?'':'输入自定义汇率即可换算。':
      refreshing?'正在后台更新汇率…':
      refreshFailed?'暂时无法更新，当前使用已保存的汇率。':'';
    const converted=value===null||!(rate>0)?NaN:value*rate;
    const formatted=Number.isFinite(converted)?new Intl.NumberFormat('en-US',{style:'currency',currency:quote,currencyDisplay:'code'}).format(converted):'';
    result.textContent=formatted||'—';
    copyText=formatted?`${value.toLocaleString('en-US',{maximumFractionDigits:12})} ${base} = ${formatted}\n${rateLine.textContent}`:'';
    copyButton.disabled=!copyText;
    copyButton.textContent='复制换算结果';
  }
  async function updateRate(force=false){
    render();
    if(refreshing||mode.value==='manual'||from.value===to.value||(!force&&Date.now()-fxFetchedAt<fxRefreshInterval))return;
    if(refreshFailed&&!force)return;
    refreshing=true;
    refreshFailed=false;
    render();
    try{await refreshFxRates();}
    catch{refreshFailed=true;}
    finally{
      refreshing=false;
      if(el.isConnected)render();
    }
  }
  function changePair(){
    manual.value='';
    render();
  }
  amount.oninput=render;
  amount.onpaste=event=>{
    const pasted=event.clipboardData?.getData('text').normalize('NFKC').trim()||'';
    const match=pasted.match(/^([A-Z]{3})\s*([-+\d,.]+)$|^([-+\d,.]+)\s*([A-Z]{3})$/i);
    if(!match)return;
    const currency=(match[1]||match[4]).toUpperCase(), value=match[2]||match[3];
    if(!Object.hasOwn(fxCurrencies,currency)||num(value)===null)return;
    event.preventDefault();
    amount.value=value;
    if(from.value===currency)render();
    else{from.value=currency;changePair();}
  };
  from.onchange=to.onchange=changePair;
  mode.onchange=()=>void updateRate();
  manual.oninput=render;
  refresh.onclick=()=>void updateRate(true);
  copyButton.onclick=()=>copy(copyButton,copyText);
  get('[data-swap]').onclick=()=>{
    [from.value,to.value]=[to.value,from.value];
    const rate=num(manual.value);
    manual.value=mode.value==='manual'&&rate>0?formatRate(1/rate):'';
    void updateRate();
  };
  el.querySelectorAll('[data-pair]').forEach(button=>button.onclick=()=>{
    const [base,quote]=button.dataset.pair.split(' ');
    if(from.value===base&&to.value===quote)return;
    from.value=base;
    to.value=quote;
    changePair();
  });
  void updateRate();
}


const translationLanguages={
  'zh':'简体中文','zh-Hant':'繁體中文','en':'英语','ja':'日语','ko':'韩语','ru':'俄语','fr':'法语',
  'de':'德语','es':'西班牙语','pt':'葡萄牙语','ar':'阿拉伯语','it':'意大利语','hi':'印地语',
  'id':'印度尼西亚语','th':'泰语','vi':'越南语','tr':'土耳其语','pl':'波兰语','nl':'荷兰语'
};
function translation(el,api){
  const browserTranslator=typeof globalThis.Translator?.create==='function';
  const suggestions=Object.values(translationLanguages).map(name=>`<option value="${name}"></option>`).join('');
  const sourceOptions=Object.entries(translationLanguages).map(([code,name])=>`<option value="${code}">${name}</option>`).join('');
  el.innerHTML=`<form data-team-translation>
    <div class="ot-grid">
      <label>翻译方向 <select name="direction">
        <option value="auto">智能互译</option>
        <option value="manual">指定目标语言</option>
      </select></label>
      <label>处理方式 <select name="method">
        ${api.translate?'<option value="deepseek">团队 DeepSeek</option>':''}
        ${browserTranslator?'<option value="browser">浏览器本机翻译</option>':''}
        <option value="copy">复制翻译任务</option>
      </select></label>
    </div>
    <small data-direction-hint>中文 → 英语，其他语言 → 简体中文</small>
    <label data-target-language hidden>目标语言 <input name="target" list="teamTranslationLanguages" value="英语" maxlength="48"></label>
    <datalist id="teamTranslationLanguages">${suggestions}</datalist>
    <label data-source-language hidden>原文语言 <select name="source">${sourceOptions}</select></label>
    <label data-tone>语气 <select name="tone"><option value="business">商务自然</option><option value="plain">忠实原文</option><option value="formal">正式技术</option><option value="casual">自然口语</option></select></label>
    ${api.translationKey?`<details data-key><summary>API Key 设置 <span data-key-badge></span></summary>
      <label>DeepSeek API Key <input name="apiKey" type="password" maxlength="180" autocomplete="off" placeholder="粘贴 Key 后保存"></label>
      <div class="ot-actions"><small>保存到当前 ODM 账号，下次登录自动使用。</small><div><button type="button" data-save-key>验证并保存</button> <button type="button" data-remove-key hidden>移除已保存的 Key</button></div></div>
      <div data-key-status role="status" aria-live="polite"></div></details>`:''}
    <label>原文 <textarea name="sourceText" rows="6" maxlength="10000" required placeholder="输入或粘贴原文"></textarea></label>
    <div class="ot-actions"><small data-helper></small><button class="primary" type="submit">翻译</button></div>
    <div data-translation-status role="status" aria-live="polite"></div>
    <div data-result hidden>
      <label><span data-result-label>译文</span> <textarea name="translation" rows="6" readonly></textarea></label>
      <button type="button" data-copy>复制译文</button>
    </div>
  </form>`;
  const form=el.querySelector('form'),fields=form.elements;
  const status=form.querySelector('[data-translation-status]'),result=form.querySelector('[data-result]');
  const button=form.querySelector('[type=submit]');
  const hints={
    deepseek:'原文会提交到 DeepSeek，由 ODM 团队服务处理。',
    browser:'原文在浏览器内处理，首次可能需要下载语言模型。',
    copy:'复制后，可粘贴到你选用的 AI。'
  };
  let busy=false,keyBusy=false,keyState=null;
  const keyPanel=form.querySelector('[data-key]');
  const saveKey=form.querySelector('[data-save-key]'),removeKey=form.querySelector('[data-remove-key]');
  const keyStatus=form.querySelector('[data-key-status]');
  function displayKeyState(state){
    keyState=state;
    form.querySelector('[data-key-badge]').textContent=state.saved?' · 已保存':state.shared?' · 团队 Key 可用':' · 未配置';
    removeKey.hidden=!state.saved;
    fields.apiKey.placeholder=state.saved?'输入新 Key 可替换':'粘贴 Key 后保存';
  }
  async function changeKey(operation){
    const apiKey=fields.apiKey.value.trim();
    if(keyBusy||busy)return;
    if(operation==='save'&&!apiKey){keyStatus.textContent='请先粘贴 DeepSeek API Key。';return;}
    keyBusy=true;
    saveKey.disabled=removeKey.disabled=fields.apiKey.disabled=button.disabled=true;
    keyStatus.textContent=operation==='save'?'正在验证 Key…':operation==='remove'?'正在移除…':'正在读取设置…';
    try{
      const state=await api.translationKey(operation,operation==='save'?apiKey:undefined);
      displayKeyState(state);
      if(operation!=='status')fields.apiKey.value='';
      keyStatus.textContent=operation==='save'?'Key 已验证并保存。':operation==='remove'?'已移除账号保存的 Key。':'';
      if(operation==='status'&&!state.saved&&!state.shared&&fields.method.value==='deepseek')keyPanel.open=true;
    }catch(error){keyStatus.textContent=error.message||'暂时无法更新 Key 设置。';}
    finally{
      keyBusy=false;
      saveKey.disabled=removeKey.disabled=fields.apiKey.disabled=button.disabled=false;
    }
  }
  if(keyPanel){
    saveKey.onclick=()=>void changeKey('save');
    removeKey.onclick=()=>void changeKey('remove');
    fields.apiKey.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();void changeKey('save');}};
    void changeKey('status');
  }
  function draw(){
    const mode=fields.method.value;
    const automatic=mode!=='browser'&&fields.direction.value==='auto';
    fields.direction.closest('label').hidden=mode==='browser';
    form.querySelector('[data-direction-hint]').hidden=!automatic;
    form.querySelector('[data-target-language]').hidden=automatic;
    fields.target.required=!automatic;
    form.querySelector('[data-source-language]').hidden=mode!=='browser';
    form.querySelector('[data-tone]').hidden=mode==='browser';
    if(keyPanel)keyPanel.hidden=mode!=='deepseek';
    form.querySelector('[data-helper]').textContent=hints[mode];
    button.textContent=mode==='copy'?'复制翻译任务':'翻译';
  }
  fields.method.onchange=()=>{status.textContent='';result.hidden=true;draw();};
  fields.direction.onchange=fields.method.onchange;
  form.oninput=()=>{result.hidden=true;};
  form.querySelector('[data-copy]').onclick=e=>copy(e.currentTarget,fields.translation.value);
  form.onsubmit=async event=>{
    event.preventDefault();
    if(busy||keyBusy)return;
    const text=fields.sourceText.value.trim(),mode=fields.method.value;
    const automatic=mode!=='browser'&&fields.direction.value==='auto';
    const target=automatic?'auto':fields.target.value.trim();
    const tone=fields.tone.value;
    if(mode==='deepseek'&&keyPanel&&(fields.apiKey.value.trim()||(keyState&&!keyState.saved&&!keyState.shared))){
      keyPanel.open=true;
      keyStatus.textContent='请先验证并保存 Key。';
      fields.apiKey.focus();
      return;
    }
    if(!text||!target){status.textContent='请填写目标语言和原文。';return;}
    busy=true;
    const controls=[fields.sourceText,fields.target,fields.direction,fields.method,fields.source,fields.tone,fields.apiKey,saveKey,removeKey,button].filter(Boolean);
    for(const control of controls)control.disabled=true;
    result.hidden=true;
    let model;
    try{
      if(mode==='copy'){
        const instruction=automatic
          ?'请判断原文语言。以中文为主时译为英语，其他语言译为简体中文。混合内容按主要正文语言判断，忽略型号和零散术语。'
          :`请翻译成 ${target}。`;
        const task=`${instruction}语气采用${fields.tone.selectedOptions[0].textContent}。只输出译文。保留原文格式、型号、金额、数字和日期。\n\n${text}`;
        try{await navigator.clipboard.writeText(task);status.textContent='翻译任务已复制。';}
        catch{fields.translation.value=task;form.querySelector('[data-result-label]').textContent='翻译任务';form.querySelector('[data-copy]').textContent='复制任务';result.hidden=false;status.textContent='自动复制失败，可手动复制下方任务。';}
        return;
      }
      status.textContent='正在翻译…';
      if(mode==='deepseek'){
        fields.translation.value=await api.translate({text,target,tone});
      }else{
        const targetLanguage=Object.keys(translationLanguages).find(code=>code.toLowerCase()===target.toLowerCase()||translationLanguages[code]===target);
        if(!targetLanguage)throw Error('浏览器翻译请选择列表中的语言。');
        const sourceLanguage=fields.source.value;
        if(sourceLanguage===targetLanguage)fields.translation.value=text;
        else{
          const config={sourceLanguage,targetLanguage};
          model=await globalThis.Translator.create({...config,monitor(monitor){
            monitor.addEventListener('downloadprogress',e=>{status.textContent=`语言模型下载中 ${Math.round(e.loaded*100)}%…`;});
          }}).catch(()=>{throw Error('浏览器暂不支持这组语言或模型未能下载。');});
          fields.translation.value=await model.translate(text);
        }
      }
      result.hidden=false;
      form.querySelector('[data-result-label]').textContent='译文';
      form.querySelector('[data-copy]').textContent='复制译文';
      status.textContent='';
    }catch(error){status.textContent=error.message||'翻译失败，请重试。';}
    finally{
      model?.destroy();
      busy=false;
      for(const control of controls)control.disabled=false;
    }
  };
  draw();
}


function open(dialog,mode,products,chips,api={}){
  dialog.innerHTML=`<div class="odm-tools"><div class="ot-actions"><h2>${labels[mode]}</h2><button aria-label="关闭${labels[mode]}">关闭</button></div><small data-method></small>${labels.map(()=>'<section hidden></section>').join('')}</div>`;
  const root=dialog.firstElementChild;
  root.querySelector('button').onclick=()=>dialog.close();
  const panels=root.querySelectorAll('section');
  const notes=['按箱规和限高试排，结果为估算','按型号匹配明细，验算金额、箱数与重量','按关键词和规格库匹配，未列出的条件需人工确认','团队共享清单 · 编辑后保存到工作台'];
  const method=root.querySelector('[data-method]');
  const showFeedback=feedbackPanel(root,api.feedback);
  function bindClose(){dialog.addEventListener('close',()=>root.remove(),{once:true});}
  function resume(){
    dialog.replaceChildren(root);
    panels[3].replaceChildren();
    show(3);
    bindClose();dialog.showModal();
  }
  async function show(i){
    showFeedback(i);
    panels[i].hidden=false;
    method.hidden=i===0||i===4||i===5;
    method.textContent=i===1?'文件在本机读取，导入后自动核对。':(i===3?'':'本机程序 · 不调用大模型 · ')+notes[i];
    if(panels[i].hasChildNodes())return;
    if(i===4)return exchange(panels[i]);
    if(i===5)return translation(panels[i],api);
    if(i===3)return roadmap(panels[i],api,resume);
    if(i===2&&!products.length&&api.catalog){
      method.textContent='正在读取产品规格库…';
      products=await api.catalog();
      if(panels[i].hidden||!root.isConnected||panels[i].hasChildNodes())return;
      method.textContent=products.length?'本机程序 · 不调用大模型 · '+notes[i]:'规格库暂未加载，请刷新重试';
    }
    if(i===1)return docs(panels[i],api.guideOwner);
    if(i===0)return freight(panels[i],products,api.freight);
    selector(panels[i],products,chips);
  }
  bindClose();
  show(mode);dialog.showModal();
}
if(typeof module!=='undefined')module.exports={retailSize,planCartons,binManifest,layout,loadPlan,mixPlan,mixBreakdown,containerPlan,fleet,reconcile,batch,audit,compare,selectProducts,pack,readFile,open};
else window.ODMTools={open};
})();
