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
// Accept only unambiguous model + quantity rows. Never guess between numeric columns.
export async function recognize(file,options){
  const worker=await warm();
  if(!worker)return null;
  keepWarm();
  const bitmap=await createImageBitmap(file);
  const c=document.createElement('canvas');
  try{
    const scale=Math.min(2,Math.max(1,800/bitmap.width),1600/bitmap.width,1400/bitmap.height);
    c.width=Math.round(bitmap.width*scale);c.height=Math.round(bitmap.height*scale);
    const ctx=c.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
    ctx.drawImage(bitmap,0,0,c.width,c.height);
  }finally{bitmap.close();}
  const result=await worker.recognize(c,{}, {text:true,blocks:true});
  const lines=result.data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines))||[];
  const items=[];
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
    const matches=options.filter(o=>norm(o[0])===norm(code));
    if(matches.length!==1||words.slice(0,-1).some(w=>w.confidence<50))return null;
    items.push({model:matches[0][0],qty:Number(value.text.replaceAll(',',''))});
  }
  return items.length&&items.length<=12?items:null;
}
