(() => {
  const semver = /^\d+\.\d+\.\d+$/;
  let feed = {version:'2.3.0', announcements:[]};
  let loading = false;
  function valid(entry) {
    return entry && semver.test(entry.version) && /^\d{4}-\d{2}-\d{2}$/.test(entry.date)
      && [entry.updates,entry.fixes].every(lines=>Array.isArray(lines) && lines.every(line=>typeof line==='string' && line.trim()))
      && entry.updates.length + entry.fixes.length > 0;
  }
  async function refresh(onChange) {
    if (loading) return;
    loading = true;
    try {
      const response = await fetch('./releases.json?minute='+Math.floor(Date.now()/60000),{cache:'no-store',signal:AbortSignal.timeout(15000)});
      if (!response.ok) return;
      const next = await response.json().catch(()=>null);
      if (!next || !semver.test(next.version) || !Array.isArray(next.announcements) || !next.announcements.every(valid)) return;
      if (new Set(next.announcements.map(a=>a.version)).size !== next.announcements.length) return;
      if (JSON.stringify(next) !== JSON.stringify(feed)) {
        feed = next;
        onChange();
      }
    } catch { /* Offline clients keep the last working list. */ }
    finally { loading = false; }
  }
  let checking=false, seenSession, seenVersion;
  async function prompt(session,active,mark) {
    const version=feed.announcements[0]?.version;
    if (!version || checking || (session===seenSession && version===seenVersion)) return;
    checking=true;
    try {
      const {read}=await window.ODMMember.releaseRead(version);
      if (!active() || feed.announcements[0]?.version!==version) return;
      const finish=()=>{
        seenSession=session;
        seenVersion=version;
        mark(version);
      };
      if (read) finish();
      else await new Promise(resolve=>show(version,async()=>{
        if (!active()) return;
        const saved=await window.ODMMember.releaseRead(version,true);
        if (!saved.read) throw Error();
        if (active()) finish();
      },resolve));
    } catch { /* Retry on the next visible refresh. */ }
    finally { checking=false; }
  }
  function show(version,ack,done) {
    const dialog = document.createElement('dialog');
    dialog.className = 'ud-release';
    dialog.setAttribute('aria-label','版本公告');
    function append(tag,text) {
      const el=document.createElement(tag);
      el.textContent=text;
      dialog.append(el);
      return el;
    }
    if (ack) {
      dialog.classList.add('ud-release-full');
      dialog.oncancel=e=>e.preventDefault();
    } else append('button','关闭').onclick=()=>dialog.close();
    append('h2',version?'版本公告':'更新记录 · v'+feed.version);
    // History-only entries appear on demand without creating unread notices.
    const entries=version ? feed.announcements.filter(a=>a.version===version) :
      [...(Array.isArray(feed.history)?feed.history.filter(valid):[]), ...feed.announcements]
        .filter((a,i,all)=>all.findIndex(x=>x.version===a.version)===i)
        .sort((a,b)=>b.version.localeCompare(a.version,'en',{numeric:true}));
    if (!entries.length) append('p','暂无已发布的版本公告');
    for (const a of entries) {
      append('h3','v'+a.version+' · '+a.date);
      for (const [label,lines] of [['更新',a.updates],['修复',a.fixes]]) {
        if (!lines.length) continue;
        append('strong',label);
        const ul=append('ul','');
        for (const text of lines) {
          const li=document.createElement('li');
          li.textContent=text;
          ul.append(li);
        }
      }
    }
    if (ack) {
      const button=append('button','已读');
      button.className='primary';
      button.onclick=async()=>{
        button.disabled=true;
        try { await ack(); dialog.close(); }
        catch { button.disabled=false; button.textContent='保存失败，点击重试'; }
      };
    }
    dialog.onclose=()=>{dialog.remove();done?.()};
    document.body.append(dialog);
    dialog.showModal();
  }
  window.ODMReleases={refresh,show,prompt,get feed(){return feed}};
})();
