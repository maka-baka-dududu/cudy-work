export function recipients(row,mailbox){
 const seen=new Set();
 function parse(raw){
  if(typeof raw!=='string'||raw.length>2000||/[\r\n\x00]/.test(raw))throw Error('请检查邮箱格式或长度');
  const result=[];
  for(const value of raw.split(/[,，;；\s]+/).filter(Boolean)){
   const address=value.toLowerCase();
   if(address.length>254||address.split('@')[0].length>64||/^\..*|\.@|\.\./.test(address)||
      !/^[a-z0-9_+%.-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(address))
    throw Error('邮箱格式有误，请检查 '+value);
   if(!seen.has(address)){seen.add(address);result.push(address)}
  }
  return result;
 }
 const manual=parse(row.to||'');
 if(row.to?.trim()&&!manual.length)throw Error('请填写有效的收件邮箱');
 const to=manual.length?manual:parse(mailbox||'');
 const cc=parse(row.cc||'');
 return {manual,to,cc,external:[...to,...cc].filter(x=>!x.endsWith('@cudy.com'))};
}
