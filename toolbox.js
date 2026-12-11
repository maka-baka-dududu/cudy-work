(() => {
'use strict';
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels = ['智能装柜','单据核对','产品选型','待开发'];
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
    Math.max(W,H,w,h,z,base,limit)>20000 || qty>1e9 || cap>100 || pcs>1e6 ||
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
  const rows=[['20GP',5900,2280,28000],['40GP',12032,2280,26000],['40HQ',12032,2597,26000]].map(([name,len,door,payload])=>{
    let slots=layout(len,2352,W,H).length;
    const maxKg=kg&&tare?kg*(full?per:rest)+tare:0;
    if(maxKg) slots=Math.min(slots,Math.floor(payload/maxKg));
    const reason=(full?height:last)>door?'超门高':!slots?'尺寸或重量超限':`${slots} 板/柜 · ${Math.ceil(count/slots)} 柜`;
    return `<div><strong>${name}</strong>${reason}<small>门高 ${door} mm · 按 ${payload/1000} t</small></div>`;
  }).join('');
  return {boxes,summary,cbm,rows,n,full,rest,layers,tail};
}
function sketch(v,p,side){
  let {W,H,z,base}=v;
  const count=p.full?p.layers:p.tail;
  const shapes=[];
  if(!side || p.n*count>3000){
    p.boxes.slice(0,p.full?p.n:p.rest).forEach(([x,y,w,h],i)=>shapes.push(`<rect x="${x+2}" y="${y+2}" width="${Math.max(1,w-4)}" height="${Math.max(1,h-4)}" rx="9" fill="${w===v.w?'#c8dcff':'#a0e4dc'}" stroke="#fff"/><text x="${x+w/2}" y="${y+h/2}" font-size="${Math.min(w,h)/4}" text-anchor="middle" dominant-baseline="middle" fill="#153968">${i+1}</text>`));
    return `<svg viewBox="0 0 ${W} ${H}" aria-label="单层俯视图"><rect width="100%" height="100%" fill="#e3e8ef"/>${shapes.join('')}</svg>`;
  }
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
  return `<svg viewBox="${-H-10} ${-z*count-10} ${W+H+20} ${(W+H)*.44+base+z*count+20}" aria-label="堆码示意图">${shapes.join('')}</svg>`;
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
function measured(v,plan,side,tail){
  const p=tail?{...plan,full:0}:plan;
  const count=p.full?p.layers:p.tail;
  const boxes=p.boxes.slice(0,p.full?p.n:p.rest);
  const L=Math.max(...boxes.map(([x,,a])=>x+a)),B=Math.max(...boxes.map(([,y,,b])=>y+b));
  const {W,H,base,z}=v, h=count*z, total=base+h;
  const iso=side && count*p.n<=3000;
  const ink='#2456ae',green='#08766f';
  function dim(x,y,len,label,color,angle=0,offset=-7){
    return `<g transform="translate(${x} ${y}) rotate(${angle})" fill="${color}"><path d="M0 -5v10M0 0H${len}M${len} -5v10" fill="none" stroke="currentColor" color="${color}" stroke-width="1.3"/><text x="${len/2}" y="${offset}" text-anchor="middle" font-size="14" font-weight="600">${label}</text></g>`;
  }
  const a=iso?W+H+20:W,b=iso?(W+H)*.44+total+20:H;
  const scale=Math.min(280/a,205/b);
  const x=(440-a*scale)/2,y=(288-b*scale)/2;
  const drawing=sketch(v,p,iso).replace('<svg ',`<svg x="${x}" y="${y}" width="${a*scale}" height="${b*scale}" `);
  let marks;
  if(!iso){
    marks=dim(x,y-12,L*scale,'货长 '+L,green)+dim(x+W*scale+13,y+B*scale,B*scale,'货宽 '+B,green,-90,18)
      +dim(x,y+H*scale+12,W*scale,'板长 '+W,ink,0,18)+dim(x-12,y+H*scale,H*scale,'板宽 '+H,ink,-90);
  }else{
    const top=y+10*scale,bottom=top+total*scale,origin=x+(H+10)*scale;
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
  return {details:title+'（长 × 宽 × 高）\n'+details,html:`<div class="ot-picture"><svg viewBox="0 0 440 288" role="img" aria-label="${title}尺寸，单位毫米"><title>${details}</title>${drawing}${marks}</svg></div><small>${title} · ${count} 层 · ${iso?'堆码图':'底层俯视，灰色为余量'} · mm</small><div class="ot-dim"><b>尺寸 / mm</b><b>长</b><b>宽</b><b>高</b>${rows.flat().map(t=>`<span>${t}</span>`).join('')}</div>`};
}
function modelPicker(el,options,apply){
  const input=el.querySelector('[role=combobox]'),list=el.querySelector('[role=listbox]');
  const clean=s=>s.toLowerCase().replace(/[_ -](eu|us|uk|au)[_ -]v?(?=\d)/g,'').replace(/[^a-z0-9]/g,'');
  let current='',active=-1;
  function hide(){
    list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
  }
  function show(){
    const q=clean(input.value===current?'':input.value);
    const hits=options.map(([name,d],i)=>({name,d,i,key:clean(name)})).filter(o=>o.key.includes(q))
      .sort((a,b)=>a.key.indexOf(q)-b.key.indexOf(q));
    list.innerHTML=hits.map(({name,d,i})=>`<div role="option" id="ot-model-${i}" data-index="${i}">${esc(name)}<small>${d?d.slice(1).join(' × ')+' mm · '+d[0]+' 台/箱':'箱规不完整或有多个版本，请手填'}</small></div>`).join('')||'<small>没有可自动带入的箱规，请手填。</small>';
    active=-1;list.hidden=false;list.scrollTop=0;input.setAttribute('aria-expanded','true');input.removeAttribute('aria-activedescendant');
  }
  function choose(o){
    if(!o)return;
    const [name,d]=options[o.dataset.index];current=input.value=name;hide();apply(d);input.blur();
  }
  input.onfocus=()=>{input.select();show();};
  input.onclick=()=>{if(list.hidden)show();};
  input.oninput=show;
  input.onblur=()=>{input.value=current;hide();};
  list.onmousedown=e=>{if(e.target.closest('[role=option]'))e.preventDefault();};
  list.onclick=e=>choose(e.target.closest('[role=option]'));
  input.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'&&!list.hidden){e.preventDefault();e.stopPropagation();input.value=current;hide();return;}
    if(!['ArrowUp','ArrowDown','Enter'].includes(e.key))return;
    e.preventDefault();if(list.hidden)show();
    const opts=list.querySelectorAll('[role=option]');if(!opts.length)return;
    if(e.key==='Enter')return choose(opts[Math.max(0,active)]);
    opts[active]?.setAttribute('aria-selected','false');
    active=(active+(e.key==='ArrowUp'?(active<0?0:-1):1)+opts.length)%opts.length;
    opts[active].setAttribute('aria-selected','true');opts[active].scrollIntoView({block:'nearest'});
    input.setAttribute('aria-activedescendant',opts[active].id);
  };
  return ()=>{if(options.some(([name,d])=>name===current&&!d))return;current=input.value='';hide();};
}
function freight(el,products){
  const options=products.map(p=>[p.model,pack(p)]).sort((a,b)=>a[0].localeCompare(b[0], 'en', {numeric:true}));
  const fields=[['qty','订单数量 · 台',3000],['pcs','每箱台数',40],['cap','最多堆几层',6],['w','箱长 mm',415],['h','箱宽 mm',297],['z','箱高 mm',283],['W','板长 mm',1200],['H','板宽 mm',1000],['base','空板高 mm',150],['limit','含板限高 mm',2000],['kg','每箱毛重 kg',''],['tare','空板重 kg','']];
  el.innerHTML=`<div class="ot-grid"><div><div class="ot-picker"><label>从规格库带入外箱数据<input type="search" autocomplete="off" role="combobox" aria-controls="ot-models" aria-expanded="false" aria-autocomplete="list" placeholder="搜索型号，如 LT300、WR3000"></label><div id="ot-models" role="listbox" hidden></div></div><small>选中后自动带入唯一箱规，缺失或多包装时请手填。</small><div class="ot-fields">${fields.map(([k,l,v])=>`<label>${l}<input type="number" name="${k}" min="0" step="any" value="${v}" placeholder="选填"></label>`).join('')}</div></div>
  <div class="ot-box"><div class="ot-actions"><b>装柜估算</b><button data-view>看堆码</button></div><div data-plan></div></div></div><small>纸箱直立，允许水平转向，按混合行列试排，整板单层装柜。未计装卸预留和纸箱抗压，重量填写完整后按最重板保守估算。柜型参数为示例，出货前请向货代确认。</small>`;
  const out=el.querySelector('[data-plan]'), toggle=el.querySelector('[data-view]');
  let side=false,tail=false;
  function run(){
    try{
      const v=Object.fromEntries(Array.from(el.querySelectorAll('input[name]'),x=>[x.name,+x.value]));
      if(['pcs','w','h','z'].some(k=>!v[k])) throw Error('请补全每箱台数及外箱长、宽、高（mm），再计算装柜结果。');
      const p=loadPlan(v);
      const both=p.full&&p.rest;
      const view=measured(v,p,side,tail&&both);
      out.innerHTML=`${both?`<div class="ot-switch"><button aria-pressed="${!tail}">满板 · ${p.layers} 层</button><button aria-pressed="${tail}">尾板 · ${p.tail} 层</button></div>`:''}${view.html}<pre>${p.summary}</pre><div class="ot-stats">${p.rows}</div><small>${v.kg&&v.tare?'按整箱毛重估算':'未校验重量，请填写箱重和板重'}</small><button class="primary">复制装柜结果</button>`;
      out.querySelectorAll('.ot-switch button').forEach((btn,i)=>btn.onclick=()=>{tail=!!i;run();});
      out.querySelector('.primary').onclick=e=>copy(e.currentTarget,[p.summary,measured(v,p,false,false).details,...(both?[measured(v,p,false,true).details]:[])].join('\\n'));
    }catch(e){out.textContent=e.message;}
  }
  const clearModel=modelPicker(el,options,d=>{
    (d||['','','','']).forEach((n,i)=>el.querySelector('[name='+['pcs','w','h','z'][i]+']').value=n);
    el.querySelector('[name=kg]').value='';
    run();
  });
  toggle.onclick=()=>{side=!side;toggle.textContent=side?'看俯视':'看堆码';run();};
  el.oninput=e=>{if(e.target.type==='number'){if(['pcs','w','h','z'].includes(e.target.name))clearModel();run();}};
  run();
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
    if(!window.ExcelJS)await (excel ||= new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.onload=resolve;script.onerror=()=>{excel=null;reject(Error('Excel 组件加载失败，请重试。'));};
      script.src='./vendor/exceljs/exceljs.min.js';document.head.append(script);
    }));
    const wb=new window.ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    wb.eachSheet(sheet=>{
      if(sheet.state!=='visible')return;
      lines.push('【工作表 '+sheet.name+'】');
      sheet.eachRow((row,n)=>{
        if(row.hidden)return;
        if(row.cellCount>250||lines.length>5000)throw Error('表格过大，请仅保留需要核对的区域。');
        const cells=[];
        row.eachCell((cell,j)=>{cells[j-1]=cell.text.replace(/[\t\n\r]/g,' ');});
        lines.push('['+n+'] '+cells.join('\t'));
      });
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
  }else throw Error('请选择 XLSX、文字 PDF、CSV 或 TXT。');
  return lines.join('\n');
}
function source(el,title,hint,clear){
  el.innerHTML=`<label>${title}<input type="file" accept=".txt,.csv,.tsv,.pdf,.xlsx"></label><small>文字 PDF、XLSX、CSV、TXT · 12 MB 以内</small><textarea maxlength="300000" aria-label="${title}" placeholder="${esc(hint)}"></textarea><small role="status"></small>`;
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
const keys=[
  ['型号','model(?: no\\.?)?|sku|型号|产品型号'],
  ['数量','quantity|qty\\.?|数量|件数'],
  ['单价','unit price|price|单价'],
  ['金额','amount|total amount|grand total|total|总金额|合计金额|金额|总价'],
  ['币种','currency|币种'],
  ['付款条件','payment terms?|terms of payment|付款条件|付款方式'],
  ['贸易条款','incoterms?|trade terms?|贸易条款'],
  ['收款账号','bank account(?: number| no\\.?)?|account (?:no\\.?|number)|a/c no\\.?|银行账号|收款账号|账号'],
  ['收款人','beneficiary(?: name)?|收款人|收款户名'],
  ['箱数','cartons?|ctns|箱数'],
  ['订单号','p\\.?o\\.?(?: number| no\\.?)?|订单号|采购单号']
];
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
function parseDoc(text){
  const data=new Map(), add=(key,val,loc)=>{
    if(!val)return;
    if(!data.has(key))data.set(key,[]);
    data.get(key).push({val,loc});
  };
  let section='',header;
  text.split(/\r?\n/).forEach((line,i)=>{
    if(/^【.*】$/.test(line)){section=line;header=null;return;}
    const loc=section+(line.match(/^\[\d+\]/)?.[0]||'行 '+(i+1));
    const s=line.replace(/^\[\d+\] /,'').normalize('NFKC').trimEnd();
    if(!s.trim())return;
    const cells=(s.includes('\t')?s.split('\t'):s.includes(',')?csvCells(s):s.split(/\s{2,}/)).map(x=>x.trim().replace(/^"|"$/g,''));
    const cols=cells.map(c=>keys.findIndex(([,r])=>new RegExp('^(?:'+r+')$','i').test(c)));
    if(cols.includes(0)&&cols.includes(1)){header=cols;return;}
    if(header && cells[header.indexOf(0)] && /\d/.test(cells[header.indexOf(1)]||'') && !/^(total|合计|总计)/i.test(s.trim())){
      const name=cells[header.indexOf(0)].toUpperCase();
      if(cells.length>header.length){add(name+' · 列数异常，请检查',s,loc);return;}
      header.forEach((k,j)=>{if(k>0)add(name+' · '+keys[k][0],cells[j],loc);});return;
    }
    for(const [label,pattern] of keys){
      const m=s.trim().match(new RegExp('^(?:'+pattern+')(?:\\s*[:,=]\\s*|\\s+)(.+)$','i'));
      if(m){
        const val=m[1].trim();
        if(label==='金额'&&/^amount\s/i.test(val))continue;
        add(label,val,loc);header=null;break;
      }
    }
  });
  return data;
}
function norm(k,v){
  let s=v.trim().toUpperCase().replace(/\s+/g,' ');
  if(/收款账号$/.test(k))return s.replace(/[\s-]/g,'');
  if(/数量|金额|单价|箱数/.test(k))return s.replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1').replace(/(\.\d*?)0+(?=\D|$)/,'$1').replace(/\.(?=\D|$)/,'').replace(/\s*(PCS?|UNITS?)$/,'').trim();
  return s;
}
function compare(a,b){
  const A=parseDoc(a),B=parseDoc(b);
  return [...new Set([...A.keys(),...B.keys()])].map(k=>{
    const x=A.get(k)||[],y=B.get(k)||[];
    const status=k.includes('列数异常')?'复核':!x.length||!y.length?'缺项':x.length>1||y.length>1?'多值复核':norm(k,x[0].val)===norm(k,y[0].val)?'一致':'差异';
    return {k,x,y,status};
  }).sort((a,b)=>Number(a.status==='一致')-Number(b.status==='一致'));
}
function docs(el){
  el.innerHTML=`<p>核对 PO、PI、发票或装箱单。左右各导入一份，或粘贴“字段名 + 值”，商品明细请保留型号和数量表头。</p><div class="ot-grid"><div></div><div></div></div><button class="primary">开始核对</button><div data-result></div><small>仅核对识别出的字段。请对照原件复核，尤其是合并单元格、公式缓存值和长账号。收款信息有变化时，请通过已知联系方式向对方确认。</small>`;
  const out=el.querySelector('[data-result]');
  const [a,b]=Array.from(el.querySelectorAll('.ot-grid>div'),(d,i)=>source(d,i?'B · 待核单据':'A · 参考单据','Model: …\nQty: …\nUnit Price: …\nAmount: …',()=>out.replaceChildren()));
  el.querySelector('button').onclick=()=>{
    if(!a.value.trim()||!b.value.trim()){out.textContent='请先提供两份单据。';return;}
    const diff=compare(a.value,b.value);
    if(!diff.length){out.textContent='未提取到字段，请按示例分行补充，或粘贴含表头的表格。';return;}
    const cell=arr=>arr.map(d=>esc(d.val)+'<small>'+esc(d.loc)+'</small>').join('')||'未识别';
    out.innerHTML=`<p>共提取 ${diff.length} 项，${diff.filter(r=>r.status!=='一致').length} 项需复核。未列出的内容未核对。</p><div class="ot-table"><table><thead><tr><th>字段</th><th>参考 A</th><th>待核 B</th><th>结果</th></tr></thead><tbody>${diff.map(r=>`<tr><th>${esc(r.k)}</th><td>${cell(r.x)}</td><td>${cell(r.y)}</td><td class="${r.status==='一致'?'ot-good':'ot-warn'}">${r.status}</td></tr>`).join('')}</tbody></table></div>`;
  };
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
  const pending=rows.filter(r=>!live.includes(r[1])),ready=rows.filter(r=>live.includes(r[1]));
  const table=items=>`<div class="ot-road-list">${items.map(([priority,name,...info])=>`<article><b>${esc(name==='AI 产品选型'?'产品选型（规则匹配）':name)}</b><span>${esc(info.join(' · '))}</span><em>${live.includes(name)?'已有初版':esc(priority||'待讨论')}</em></article>`).join('')}</div>`;
  el.innerHTML=`<div class="ot-actions"><h3>待开发 · ${pending.length} 项</h3><div>${plan.table?'<button data-add>＋ 加一行</button> ':''}<button data-copy>复制</button> <button data-edit>编辑</button></div></div>
    <p>建议尚未排期。添加时请说明遇到的问题、目前的处理方式和期望结果。</p>
    ${plan.table?table(pending):`<pre>${esc(plan.content)}</pre>`}
    ${ready.length?`<details><summary>已有初版 · ${ready.length} 项</summary><small>以下保留原始需求供对照，部分功能仍待完善。</small>${table(ready)}</details>`:''}`;
  el.querySelector('[data-copy]').onclick=e=>copy(e.currentTarget,plan.content);
  el.querySelectorAll('[data-edit],[data-add]').forEach(btn=>btn.onclick=()=>api.edit(btn.hasAttribute('data-add'),resume));
}
function feedbackPanel(root,api){
  if(!api)return ()=>{};
  const panels=labels.map((label,index)=>{
    const box=root.ownerDocument.createElement('div');
    box.className='ot-feedback';
    box.hidden=true;
    box.innerHTML=`<div class="ot-actions"><h3>${label} · 使用反馈 <span></span></h3><button type="button" data-refresh>刷新评论</button></div>
      <form><textarea aria-label="${label}评论" maxlength="2000" placeholder="遇到了什么问题？希望怎么改？" required></textarea>
      <div class="ot-actions"><small>${esc(api.author)} · 评论同步到团队讨论区，请勿填写敏感信息。</small><button class="primary" type="submit" disabled>发表评论</button></div></form>
      <div role="status" aria-live="polite"></div><div class="ot-thread"></div>`;
    root.append(box);
    const area=box.querySelector('textarea'),send=box.querySelector('[type=submit]'),refresh=box.querySelector('[data-refresh]');
    const status=box.querySelector('[role=status]'),thread=box.querySelector('.ot-thread');
    let id;
    function draw(){
      const comments=api.read(index);
      box.querySelector('h3 span').textContent=comments.length;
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
function open(dialog,mode,products,chips,api={}){
  dialog.innerHTML=`<div class="odm-tools"><div class="ot-actions"><h2>ODM工具箱</h2><button aria-label="关闭工具箱">关闭</button></div><nav>${labels.map(l=>`<button>${l}</button>`).join('')}</nav><small data-method></small>${labels.map(()=>'<section hidden></section>').join('')}</div>`;
  const root=dialog.firstElementChild;
  root.querySelector('button').onclick=()=>dialog.close();
  const buttons=root.querySelectorAll('nav button'),panels=root.querySelectorAll('section');
  const notes=['按箱规和限高试排，结果为估算','按字段和表格规则核对，未识别内容需人工复核','按关键词和规格库匹配，未列出的条件需人工确认','团队共享清单 · 编辑后保存到工作台'];
  const method=root.querySelector('[data-method]');
  const showFeedback=feedbackPanel(root,api.feedback);
  function bindClose(){dialog.addEventListener('close',()=>root.remove(),{once:true});}
  function resume(){
    dialog.replaceChildren(root);
    panels[3].replaceChildren();
    buttons[3].click();
    bindClose();dialog.showModal();
  }
  buttons.forEach((btn,i)=>btn.onclick=async()=>{
    showFeedback(i);
    panels.forEach((p,j)=>{p.hidden=i!==j;buttons[j].setAttribute('aria-pressed',i===j);});
    method.textContent=(i===3?'':'本机程序 · 不调用大模型 · ')+notes[i];
    if(panels[i].hasChildNodes())return;
    if(i===3)return roadmap(panels[i],api,resume);
    if(i!==1&&!products.length&&api.catalog){
      method.textContent='正在读取产品规格库…';
      products=await api.catalog();
      if(panels[i].hidden||!root.isConnected||panels[i].hasChildNodes())return;
      method.textContent=products.length?'本机程序 · 不调用大模型 · '+notes[i]:'规格库暂未加载，请刷新重试';
    }
    [freight,docs,selector][i](panels[i],products,chips);
  });
  bindClose();
  buttons[mode].click();dialog.showModal();buttons[mode].focus();
}
if(typeof module!=='undefined')module.exports={layout,loadPlan,compare,selectProducts,pack,readFile,open};
else window.ODMTools={open};
})();
