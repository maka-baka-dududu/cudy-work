(()=>{
 window.opener=null;
 const host=document.getElementById('planner');
 const show=guest=>window.ODMMember.open(host,guest);
 if(location.search==='?guest')return show(true);
 window.ODMMember.restore(()=>show(false)).then(ok=>{
   if(!ok)window.ODMMember.login(host,()=>show(false),()=>show(true));
 });
})();
