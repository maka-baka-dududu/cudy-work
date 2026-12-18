(() => {
  const semver = /^\d+\.\d+\.\d+$/;
  let feed = {version:'2.1.0', announcements:[]};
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
  function show(version) {
    const dialog = document.createElement('dialog');
    dialog.className = 'ud-release';
    dialog.setAttribute('aria-label','版本公告');
    function append(tag,text) {
      const el=document.createElement(tag);
      el.textContent=text;
      dialog.append(el);
      return el;
    }
    const close=append('button','关闭');
    close.onclick=()=>dialog.close();
    append('h2',version?'版本公告':'更新记录 · v'+feed.version);
    const entries=feed.announcements.filter(a=>!version || a.version===version);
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
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }
  window.ODMReleases={refresh,show,get feed(){return feed}};
})();
