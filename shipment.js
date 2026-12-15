(()=>{
 window.opener=null;
 const host=document.getElementById('planner');
 const show=guest=>window.ODMMember.open(host,guest);
 window.ODMMember.restore(()=>show(false),()=>show(true)).then(ok=>{
   if(!ok)window.ODMMember.login(host,()=>show(false),()=>show(true));
 });
})();
