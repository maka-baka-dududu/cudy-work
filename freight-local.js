// Loaded only by the team freight tool. All worker resources are same-origin.
import './vendor/freight-ocr-v1/tesseract.min.js';
const base=new URL('./vendor/freight-ocr-v1/',import.meta.url).href;
let pending,active,idle;
function release(){
  clearTimeout(idle);
  const old=active;
  active=pending=null;
  old?.terminate();
}
function keepWarm(){
  clearTimeout(idle);
  idle=setTimeout(release,300000);
}
export function warm(){
  if(!pending){
    const start=self.Tesseract.createWorker('eng',1,{
      workerPath:base+'worker.min.js',workerBlobURL:false,
      corePath:base+'tesseract-core-simd-lstm.wasm.js',langPath:base.slice(0,-1),
      cachePath:'odm-freight-v1',errorHandler:()=>{}
    }).then(async worker=>{
      if(pending!==start){worker.terminate();return null;}
      active=worker;
      await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'});
      keepWarm();
      return worker;
    }).catch(()=>{if(pending===start)release();return null;});
    pending=start;
    idle=setTimeout(release,25000);
  }
  return pending;
}
// Preserve the native pixel grid for ruled packing lists. Use the column
// boundaries, not whitespace: model descriptions often span several lines.
function packingGrid(canvas){
  const {width:w,height:h}=canvas,ctx=canvas.getContext('2d');
  const image=ctx.getImageData(0,0,w,h),pixels=image.data;
  const cols=new Uint32Array(w),rows=new Uint32Array(h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;
    const value=pixels[i+1]<120?0:255;
    pixels[i]=pixels[i+1]=pixels[i+2]=value;
    if(value===0){cols[x]++;rows[y]++;}
  }
  const boundaries=(counts,min)=>{
    const lines=[];
    let last=-5;
    counts.forEach((count,i)=>{
      if(count<=min)return;
      if(i-last>2)lines.push(i);
      last=i;
    });
    return lines;
  };
  const xs=boundaries(cols,h*.50),ys=boundaries(rows,w*.60);
  if(xs.length<10||ys.length<2)return null;
  if(xs[0]>w*.025)xs.unshift(0);
  if(xs.at(-1)<w*.975)xs.push(w);
  if(ys[0]>h*.08)ys.unshift(0);
  if(ys.at(-1)<h*.98)ys.push(h);
  const dense=boundaries(rows,w*.38);
  const partial=dense.some(y=>rows[y]<w*.60&&rows[y+1]<w*.60);
  if(xs.length===15&&dense.length>=4&&((w<1900&&h/dense.length<85)||partial)){
    if(h-dense.at(-1)>h*.02)dense.push(h);
    ctx.fillStyle='white';
    cols.forEach((n,x)=>{if(n>h*.50)ctx.fillRect(x,0,1,h);});
    rows.forEach((n,y)=>{if(n>w*.38)ctx.fillRect(0,y,w,1);});
    return {xs,ys:dense,ink:pixels};
  }
  ctx.putImageData(image,0,0);
  ctx.fillStyle='white';
  cols.forEach((n,x)=>{if(n>h*.50)ctx.fillRect(x,0,1,h);});
  rows.forEach((n,y)=>{if(n>w*.38)ctx.fillRect(0,y,w,1);});
  return {xs,ys};
}
// Small type and vertically merged cells need OCR at the cell level.
// Align each description's first line with its numeric cells for one OCR pass.
async function densePacking(worker,canvas,grid){
  const {xs,ys,ink}=grid,w=canvas.width;
  if(xs.length!==15||ys.length<4||ys.length>45)return null;
  const hasInk=(x,y)=>ink[4*(y*w+x)]===0;
  const scale=Math.min(2.5,4200/w),pitch=Math.max(44,Math.ceil(w/40)),offset=xs[1]-18;
  const sheet=document.createElement('canvas');
  sheet.width=Math.ceil((w-offset+60)*scale);
  sheet.height=pitch*scale*(ys.length-1);
  if(sheet.width*sheet.height>14000000)return null;
  const ctx=sheet.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,sheet.width,sheet.height);
  const merged=[],dots=new Set();
  for(let j=0;j<ys.length-1;j++){
    const y=ys[j]+2;
    const mid=Math.floor((xs[6]+xs[7])/2);
    // A watermark or a single missing pixel must not change the carton grouping.
    const samples=[-2,-1,0,1,2].map(k=>mid+Math.round(k*(xs[7]-xs[6])/7));
    merged[j]=samples.filter(x=>hasInk(x,ys[j])||hasInk(x,ys[j]+1)).length<3;
    for(let i=1;i<14;i++){
      const x=xs[i]+2,bw=xs[i+1]-x;
      let top=-1,bottom;
      for(let yy=y;yy<ys[j+1];yy++){
        let dark=false;
        for(let xx=x;xx<xs[i+1];xx++)if(hasInk(xx,yy)){dark=true;break;}
        if(dark){if(top<0)top=yy;bottom=yy;}
        else if(i===2&&top>=0&&yy-bottom>=3)break;
      }
      if(top<0)continue;
      const height=bottom-top+1;
      if(i>=10&&i<=12){
        // Look for a separated, baseline-height dot between the digits.
        const heights=Array.from({length:bw},(_,dx)=>{
          for(let yy=top;yy<=bottom;yy++)if(hasInk(x+dx,yy))return bottom-yy+1;
          return 0;
        });
        if(heights.some((n,k)=>n>0&&n<=height*.3&&!heights[k-1]&&
          !heights[k+1]&&heights.slice(0,k).some(Boolean)&&heights.slice(k+1).some(Boolean)))dots.add(j+':'+i);
      }
      ctx.drawImage(canvas,x,top,bw,height,(x-offset)*scale,(pitch*j+(pitch-height)/2)*scale,bw*scale,height*scale);
    }
  }
  const pix=ctx.getImageData(0,0,sheet.width,sheet.height),d=pix.data;
  for(let i=0;i<d.length;i+=4)d[i]=d[i+1]=d[i+2]=Math.min(255,d[i+1]*1.5);
  ctx.putImageData(pix,0,0);
  const {data}=await worker.recognize(sheet,{}, {text:true,blocks:true});
  const table=ys.slice(1).map(()=>Array(14).fill(''));
  for(const block of data.blocks||[])for(const p of block.paragraphs)for(const line of p.lines)for(const word of line.words){
    const b=word.bbox,x=(b.x0+b.x1)/(2*scale)+offset;
    const slot=(b.y0+b.y1)/(2*scale*pitch);
    if(Math.abs(slot-Math.floor(slot)-.5)>.4)return {checkFailed:true};
    const row=table[Math.floor(slot)],col=xs.findIndex(n=>n>x)-1;
    if(row&&col>=1)row[col]+=(row[col]?' ':'')+word.text;
  }
  return readDenseTable(table,merged,dots);
}
function readDenseTable(table,merged,dots){
  const start=table.findIndex(row=>/ctn/i.test(row[3])&&/ctn/i.test(row[5])&&/ty/i.test(row[7]));
  if(start<0)return null;
  const fail={checkFailed:true},head=table[start+1];
  if(!head||!/^L/i.test(head[10])||!/^W/i.test(head[11])||!/^H/i.test(head[12]))return fail;
  return readPackingGroups(table,start+2,merged,dots);
}
function readPackingGroups(table,first,merged,dots){
  const number=s=>/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s)?Number(s.replaceAll(',','')):NaN;
  const valid=n=>Number.isSafeInteger(n)&&n>0&&n<=1e9;
  const fail={checkFailed:true},items=[];
  for(let j=first;j<table.length;){
    const group=[table[j++]];
    while(j<table.length&&merged[j])group.push(table[j++]);
    const shared=i=>{const a=group.map(r=>r[i]).filter(Boolean);return a.length===1?a[0]:'';};
    const boxes=number(shared(6)),kg=number(shared(5)),mass=number(shared(9)),volume=number(shared(13));
    if(!group[0][2]&&!group[0][3]&&j===table.length){
      if(boxes!==items.reduce((s,it)=>s+it.cartons,0)||number(shared(7))!==items.reduce((s,it)=>s+it.qty,0))return fail;
      break;
    }
    if(!valid(boxes)||!(kg>0&&kg<1e5&&mass>0&&volume>0)||Math.abs(kg*boxes-mass)>.01+.005*boxes)return fail;
    const parts=[];
    for(const row of group){
      const model=row[2].replace(/-\s+/g,'-'),pcs=number(row[3]),qty=number(row[7]);
      if(!model||!valid(qty)||!valid(pcs)||pcs*boxes!==qty)return fail;
      const net=number(row[4]),totalNet=number(row[8]);
      if(net>0&&totalNet>0&&Math.abs(net*boxes-totalNet)>.01+.005*boxes)return fail;
      parts.push({model,qty});
    }
    const dims=[10,11,12].map(i=>number(shared(i)));
    const matches=mm=>mm.every(v=>v>0&&v<=20000&&Number.isInteger(v*2))&&
      Math.abs(mm[0]*mm[1]*mm[2]*boxes/1e9-volume)<.00501;
    let choices=[1,10].map(k=>dims.map(n=>Math.round(n*k*1e5)/1e5)).filter(matches);
    // A missing decimal in a cm column is repairable only with a unique
    // CBM match and an actual decimal point in the source cell.
    if(!choices.length){
      choices=dims.map((n,i)=>dots.has((j-1)+':'+(10+i))&&n>=100&&Number.isInteger(n)&&dims.every((x,k)=>k===i||x<100)
        ?dims.map((x,k)=>k===i?x:x*10):[]).filter(a=>a.length===3&&matches(a));
    }
    if(choices.length!==1)return fail;
    const [wMm,hMm,zMm]=choices[0],qty=parts.reduce((s,it)=>s+it.qty,0);
    const net=number(shared(8))/boxes;
    items.push({model:parts[0].model,qty,pcs:qty/boxes,cartons:boxes,kg,wMm,hMm,zMm,packingList:true,
      netKg:net>0&&net<=kg?Number(net.toFixed(3)):null,
      parts:parts.length>1?parts:null,ship:shared(1)});
  }
  return items.length&&items.length<=12?items:fail;
}
// Preserve empty cells and quoted Excel line breaks. Never trim a row before splitting.
function tabularRows(text){
  const rows=[],row=[];
  let cell='',quoted=false;
  text=text.replace(/\r\n?/g,'\n');
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(ch==='"'&&(quoted||!cell)){
      if(quoted&&text[i+1]==='"'){cell+='"';i++;}
      else quoted=!quoted;
    }else if(!quoted&&(ch==='\t'||ch==='\n')){
      row.push(cell);cell='';
      if(ch==='\n')rows.push(row.splice(0));
    }else cell+=ch;
  }
  rows.push([...row,cell]);
  return rows;
}
function documentRows(html){
  const t=document.createElement('template');
  t.innerHTML=html;
  const table=t.content.querySelector('table');
  if(!table||table.rows.length>200)return [];
  const rows=[],until=[];
  for(const tr of table.rows){
    const row=Array(14).fill('');
    let i=0;
    for(const cell of tr.cells){
      while(until[i]>rows.length)i++;
      if(i+cell.colSpan>14)return [];
      for(const br of cell.querySelectorAll('br'))br.replaceWith('\n');
      row[i]=cell.textContent;
      for(let k=0;k<cell.colSpan;k++)until[i++]=rows.length+cell.rowSpan;
    }
    rows.push(row);
  }
  return rows;
}
export function clipboardPacking(text,html){
  let failed=null;
  for(const source of [()=>html&&documentRows(html),()=>text&&tabularRows(text)]){
    const rows=source();
    if(!rows?.length)continue;
    const table=rows.map(row=>row.map(s=>s.replace(/\u00a0/g,' ').trim())).filter(row=>row.some(Boolean));
    const header=table.findIndex(r=>/ctn/i.test(r[3])&&/ctn/i.test(r[5]));
    let first=header+1;
    if(header>=0&&(/pcs/i.test(table[first]?.[3])||/^L\s*\(/i.test(table[first]?.[10])))first++;
    if(header<0&&(!table[0]?.[2]||!/^\d/.test(table[0][6])))continue;
    failed={checkFailed:true};
    if(first>=table.length||table.slice(first).some(r=>r.length!==14))continue;
    const merged=[];
    for(let i=first;i<table.length;i++){
      const r=table[i];
      r[2]=r[2].split(/\n/)[0].trim()||r[0].replace(/\s*\n\s*/g,' ');
      if(!r[3]&&/total|合计|总计/i.test(r[2]))r[2]='';
      merged[i]=i>first&&!!r[3]&&[1,5,6,9,10,11,12,13].every(k=>!r[k]);
    }
    const result=readPackingGroups(table,first,merged,new Set());
    if(Array.isArray(result))return result;
  }
  return failed;
}
function packingRows(lines,{xs,ys}){
  const cells=ys.slice(1).map(()=>xs.slice(1).map(()=>[]));
  for(const [index,line] of lines.entries())for(const {text,bbox:b} of line.words){
    const col=xs.findIndex(x=>x>(b.x0+b.x1)/2)-1;
    const row=ys.findIndex(y=>y>(b.y0+b.y1)/2)-1;
    cells[row]?.[col]?.push({text,index});
  }
  const join=cell=>cell.map(w=>w.text).join(' ').trim();
  const key=cell=>join(cell).toLowerCase().replace(/[^a-z0-9]/g,'');
  const start=cells.findIndex(row=>row.some(c=>key(c).startsWith('qtyctn')));
  if(start<0)return null;
  const header=cells[start].some(c=>/^l[icme]*m$/.test(key(c)))?start:start+1;
  if(!cells[header])return null;
  const keys=cells[start].map((_,i)=>cells.slice(start,header+1).map(row=>key(row[i])).join('').replace('measurements',''));
  const column=re=>keys.findIndex(k=>re.test(k));
  const marks=column(/^marks?$/),desc=column(/^description/);
  const pcs=column(/^qtyctn/),qty=column(/^qty(pcs)?$/),ctns=column(/^cti?ns?$/);
  const gross=column(/^gwi?ctn/),totalKg=column(/^gw(kgs?)?$/),cbm=column(/^cbm$/);
  const length=column(/^l[icme]*m$/);
  if(Math.min(Math.max(marks,desc),pcs,qty,ctns,gross,totalKg,cbm,length)<0||
     !/^w[icme]*m$/.test(keys[length+1])||!/^h[icme]*m$/.test(keys[length+2]))return null;
  const items=[];
  const number=str=>/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(str)?Number(str.replaceAll(',','')):NaN;
  for(const row of cells.slice(header+1)){
    const num=k=>number(join(row[k]));
    const boxes=num(ctns),count=num(qty),per=num(pcs);
    const mark=marks<0?'':join(row[marks]);
    const name=desc<0?'':join(row[desc].filter(w=>w.index===row[desc][0]?.index));
    if(!row.some(c=>c.length))continue;
    if(!row[pcs].length&&(!mark||/total|合计/i.test(mark))&&(!name||/total|合计/i.test(name))){
      if(!items.length||boxes!==items.reduce((s,i)=>s+i.cartons,0)||count!==items.reduce((s,i)=>s+i.qty,0))return null;
      continue;
    }
    if(![boxes,count,per].every(n=>Number.isSafeInteger(n)&&n>0&&n<=1e9)||boxes*per!==count)return null;
    const model=mark&&/\d/.test(mark)&&(!name||name.toLowerCase()===mark.toLowerCase())?mark:name;
    if(!model||!/[a-z]/i.test(model))return null;
    const kg=num(gross),mass=num(totalKg),volume=num(cbm);
    if(!(kg>0&&kg<100000&&mass>0&&volume>0)||Math.abs(kg*boxes-mass)>.01+.005*boxes)return null;
    const dims=[num(length),num(length+1),num(length+2)];
    // CBM is an independent check on decimal points and the cm/mm conversion.
    const scales=[1,10].filter(scale=>{
      const mm=dims.map(n=>n*scale);
      return mm.every(n=>n>0&&n<=20000&&Math.abs(n-Math.round(n))<1e-6)&&
        Math.abs(mm[0]*mm[1]*mm[2]*boxes/1e9-volume)<.00501;
    });
    if(scales.length!==1)return null;
    const [wMm,hMm,zMm]=dims.map(n=>Math.round(n*scales[0]));
    items.push({model,qty:count,pcs:per,cartons:boxes,kg,wMm,hMm,zMm,packingList:true});
  }
  return items.length&&items.length<=12?items:null;
}
// Accept only unambiguous model + quantity rows. Never guess between numeric columns.
export async function recognize(file,options,canonicalOption){
  const worker=await warm();
  if(!worker)return null;
  keepWarm();
  const bitmap=await createImageBitmap(file);
  const c=document.createElement('canvas');
  try{
    const scale=Math.min(2,Math.max(1,800/bitmap.width),3000/bitmap.width,1800/bitmap.height);
    c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);
    const ctx=c.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
    ctx.drawImage(bitmap,0,0,c.width,c.height);
  }finally{bitmap.close();}
  const grid=packingGrid(c);
  if(grid?.ink)return densePacking(worker,c,grid);
  const result=await worker.recognize(c,{}, {text:true,blocks:true});
  const lines=result.data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines))||[];
  const items=[];
  if(grid){
    const items=packingRows(lines,grid);
    if(!items&&/ctn/i.test(result.data.text)&&/cbm/i.test(result.data.text))return {checkFailed:true};
    return items;
  }
  for(const [index,line] of lines.entries()){
    const words=line.words.filter(w=>!/^\|+$/.test(w.text));
    if(!words.length)continue;
    const value=words.at(-1);
    const code=words.slice(0,-1).map(w=>w.text).join(' ').trim();
    if(!items.length&&/^(model|sku|item|product)$/i.test(code)&&/^(qty\.?|quantity|pcs)$/i.test(value.text))continue;
    // CJK headers can appear as short low-confidence Latin fragments.
    // Skip only a single digit-free heading above multiple verified data rows.
    if(index===0&&lines.length>=3&&words.length===2&&line.confidence<80&&
       words.every(w=>/^[A-Za-z]{1,4}$/.test(w.text))&&!/^(ctns?|box|case|pack|usd|kg|price|nw|gw)$/i.test(value.text)&&
       !options.some(o=>o[0].toLowerCase()===code.toLowerCase()))continue;
    if(!code||value.confidence<85||!/^([1-9]\d{0,8}|[1-9]\d{0,2}(,\d{3}){1,2})$/.test(value.text))return null;
    const norm=s=>s.trim().toUpperCase().replace(/\s+/g,' ');
    const matches=canonicalOption?[canonicalOption(code,options)].filter(Boolean):options.filter(o=>norm(o[0])===norm(code));
    if(!matches.length&&words.slice(0,-1).every(w=>w.confidence>=75)&&
       /^[a-z][a-z0-9._-]*(?: [a-z0-9._-]+){0,2}$/i.test(code)&&/\d/.test(code)&&
       !/^(?:total|subtotal|page|order|invoice|date|qty)\b/i.test(code)){
      items.push({model:code,qty:Number(value.text.replaceAll(',','')),unlisted:true});
      continue;
    }
    if(matches.length!==1||words.slice(0,-1).some(w=>w.confidence<50))return null;
    items.push({model:matches[0][0],qty:Number(value.text.replaceAll(',',''))});
  }
  return items.length&&items.length<=12?items:null;
}
