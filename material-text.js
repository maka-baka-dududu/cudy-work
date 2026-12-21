export const tokens=['订单号','型号','数量','出货日','提醒日','提醒时间','负责人'];
export function fill(text,row,owner){
 const values=[row.order,row.model,row.qty,row.ship,row.due,row.time,owner];
 return text.replace(/\{([^{}\n]+)\}/g,(match,name)=>{
  const index=tokens.indexOf(name);
  return index===-1?match:values[index]||'未填写';
 });
}
export function rendered(edits,row,owner){
 const result={};
 for(const [kind,fields] of Object.entries(edits||{})){
  result[kind]={};
  for(const [key,text] of Object.entries(fields)){
   const value=fill(text,row,owner);
   if(value.length>(key==='subject'?240:4000))throw Error('替换订单信息后邮件内容过长，请缩短主题或正文');
   result[kind][key]=value;
  }
 }
 return result;
}
