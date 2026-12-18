(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const norm = s => String(s ?? '').normalize('NFKC').toLowerCase();
  const toInt = v => {
    const raw = String(v ?? '').replace(/[,，\s]/g, '');
    return /^-?\d+(?:\.\d+)?$/.test(raw) ? Math.round(Number(raw)) : null;
  };
  const fmtNum = v => {
    const n = typeof v === 'number' ? v : toInt(v);
    if (n === null) return v ? String(v) : '—';
    return n.toLocaleString('en-US');
  };
  const splitAllocChips = str => String(str || '').split(/[/／]+/).map(s => s.trim()).filter(Boolean);

  function mailCheckLabel(ts) {
    if (!Number.isFinite(ts) || ts <= 0) return '等待首次邮箱检查';
    const minutes = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    const ago = minutes < 1 ? '刚刚' : minutes < 60 ? minutes + ' 分钟前' :
      minutes < 1440 ? Math.floor(minutes / 60) + ' 小时前' : Math.floor(minutes / 1440) + ' 天前';
    const stamp = new Date(ts + 8 * 3600000).toISOString().slice(5, 16).replace('T', ' ');
    return ago + '检查了邮箱 · ' + stamp;
  }

  function renderAllocChips(allocations, terms) {
    const chips = splitAllocChips(allocations);
    if (!chips.length) return '<span class="stock-muted">—</span>';
    return `<div class="stock-chips">${chips.map(chip => {
      const hit = terms.length && terms.some(t => norm(chip).includes(t));
      return `<span class="stock-chip${hit ? ' is-hit' : ''}">${esc(chip)}</span>`;
    }).join('')}</div>`;
  }

  function csvCell(v) {
    const s = String(v ?? '').replace(/\r?\n/g, ' ');
    return /[",]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function downloadCsv(filename, headers, rows) {
    const lines = [headers.map(csvCell).join(','), ...rows.map(r => r.map(csvCell).join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function mount(page, opts = {}) {
    if (!page) return;
    const state = opts.filters || {};
    const onStateChange = typeof opts.onStateChange === 'function' ? opts.onStateChange : () => {};
    let subTab = state.subTab || 'prep';
    let selectedKey = opts.selectedKey || '';
    let lastData = null;
    let searchVersion = 0;
    let detailVersion = 0;

    const form = page.querySelector('form.stock-filter');
    const snapshotSelect = form.elements.snapshot;
    const availSelect = form.elements.avail;
    const queryInput = form.elements.query;
    const clearBtn = page.querySelector('[data-stock-clear]');
    const exportBtn = page.querySelector('[data-stock-export]');
    const kpiBox = page.querySelector('[data-stock-kpis]');
    const noteBox = page.querySelector('[data-stock-notes]');
    const tabsBox = page.querySelector('[data-stock-subtabs]');
    const statusEl = page.querySelector('[data-stock-status]');
    const resultsBox = page.querySelector('[data-stock-results]');
    const sourceBox = page.querySelector('[data-stock-source]');

    if (queryInput) queryInput.value = state.query || '';
    if (availSelect) availSelect.value = state.avail || 'all';

    async function openSource(key, snippet = '') {
      if (!key) return;
      const version = ++detailVersion;
      sourceBox.hidden = false;
      sourceBox.textContent = '正在读取邮件正文原文…';
      try {
        const { record } = await window.ODMMember.production({ action: 'detail', key });
        if (!page.isConnected || version !== detailVersion) return;
        sourceBox.innerHTML = `<div class="production-source-head">
            <h2>${esc(record.subject || '在库明细邮件正文')}</h2>
            <button type="button" class="ghost-btn" data-close-source>收起</button>
          </div>
          <p class="muted">${esc(record.date)} · ${esc(record.folder)} · 仅提取邮件正文（不含附件）</p>
          ${snippet ? `<pre class="production-snippet">${esc(snippet)}</pre>` : ''}
          ${record.summary ? `<p>${esc(record.summary)}</p>` : ''}
          ${record.warnings?.length ? `<p class="muted">${esc(record.warnings.join('；'))}</p>` : ''}
          <details${snippet ? '' : ' open'}><summary>查看提取的完整邮件正文</summary><pre>${esc(record.evidence)}</pre></details>`;
        sourceBox.querySelector('[data-close-source]').onclick = () => {
          selectedKey = '';
          sourceBox.hidden = true;
          onStateChange({ ...state, selectedKey: '' });
        };
        sourceBox.scrollIntoView?.({ block: 'nearest' });
      } catch (error) {
        if (page.isConnected && version === detailVersion) {
          sourceBox.textContent = error.message || '原文读取失败。';
        }
      }
    }

    function filterPrepRows(rows) {
      const mode = availSelect?.value || 'all';
      if (mode === 'available') return rows.filter(r => (toInt(r.available) || 0) > 0);
      if (mode === 'reserved') return rows.filter(r => (toInt(r.reserved) || 0) > 0 || !!r.allocations);
      if (mode === 'zero') return rows.filter(r => toInt(r.available) === 0);
      if (mode === 'diff') return rows.filter(r => {
        const d = toInt(r.diff);
        return (d !== null && d !== 0) || !!r.note;
      });
      return rows;
    }

    function drawView() {
      if (!lastData || !page.isConnected) return;
      const data = lastData;
      const query = (queryInput?.value || '').trim();
      const terms = norm(query).split(/[\s,，、]+/).filter(Boolean);
      const prepRows = filterPrepRows(data.prepRows || []);
      const oldRows = data.oldStockRows || [];
      const transferRows = data.transferRows || [];
      const otherRows = data.otherRows || [];
      const isMulti = data.allHistory === true;
      const activeSnap = (data.snapshots || []).find(s => s.key === data.activeSnapshot) || data.snapshots?.[0];

      // Auto-switch sub-tab if current tab has 0 rows while another tab has hits
      const counts = { prep: prepRows.length, old: oldRows.length, transfer: transferRows.length, other: otherRows.length };
      if (counts[subTab] === 0 && (query || subTab === 'other')) {
        if (counts.prep > 0) subTab = 'prep';
        else if (counts.old > 0) subTab = 'old';
        else if (counts.transfer > 0) subTab = 'transfer';
        else if (counts.other > 0) subTab = 'other';
      }

      // KPI strip
      const sumPrep = fn => prepRows.reduce((acc, r) => acc + (toInt(fn(r)) || 0), 0);
      const totalStock = sumPrep(r => r.stock);
      const totalAvail = sumPrep(r => r.available);
      const totalRes = sumPrep(r => r.reserved);
      const zeroCount = prepRows.filter(r => toInt(r.available) === 0).length;
      const snapLabel = isMulti
        ? `对比近 ${Math.min((data.snapshots || []).length, 16)} 期`
        : (activeSnap ? activeSnap.date : '暂无数据');
      const snapSub = isMulti
        ? `共 ${(data.snapshots || []).length} 期在库邮件`
        : (activeSnap?.subject || '等待邮件同步');

      kpiBox.innerHTML = `<div class="stock-kpi">
          <span class="stock-kpi-label">数据快照</span>
          <strong class="stock-kpi-val is-date">${esc(snapLabel)}</strong>
          <small class="stock-kpi-sub" title="${esc(snapSub)}">${esc(snapSub)}</small>
          <small data-mail-check class="stock-kpi-sub" style="white-space:normal" title="最近成功读取在库明细邮箱的时间（北京时间）">${mailCheckLabel(data.checkedAt)}</small>
        </div>
        <div class="stock-kpi">
          <span class="stock-kpi-label">备货明细 SKU</span>
          <strong class="stock-kpi-val">${fmtNum(prepRows.length)} <small>款</small></strong>
          <small class="stock-kpi-sub">库存量合计 ${fmtNum(totalStock)}</small>
        </div>
        <div class="stock-kpi is-avail">
          <span class="stock-kpi-label">存卡结余（可分配）</span>
          <strong class="stock-kpi-val">${fmtNum(totalAvail)}</strong>
          <small class="stock-kpi-sub">已备货 ${fmtNum(totalRes)} · ${zeroCount} 款已备完</small>
        </div>
        <div class="stock-kpi is-old">
          <span class="stock-kpi-label">旧版本实物在库</span>
          <strong class="stock-kpi-val">${fmtNum(data.totals?.oldTotal || 0)}</strong>
          <small class="stock-kpi-sub">${oldRows.length} 款${transferRows.length ? ` · 调拨 ${transferRows.length} 条` : ''}</small>
        </div>`;

      // Email body notes (when viewing a single snapshot)
      if (!isMulti && data.notes?.length) {
        noteBox.hidden = false;
        noteBox.innerHTML = `<span class="stock-note-tag">邮件正文提示</span><span>${esc(data.notes.join(' ｜ '))}</span>`;
      } else {
        noteBox.hidden = true;
        noteBox.innerHTML = '';
      }

      // Sub-tabs
      const tabDefs = [
        ['prep', '实际备货与结余明细', counts.prep],
        ['old', '旧版本实物在库', counts.old],
        ['transfer', '账务调拨明细', counts.transfer],
        ...(counts.other ? [['other', '其他正文表', counts.other]] : []),
      ];
      tabsBox.innerHTML = tabDefs.map(([id, label, count]) =>
        `<button type="button" class="stock-subtab${subTab === id ? ' is-active' : ''}" data-stock-tab="${id}">${label} <span class="stock-subtab-cnt">${count}</span></button>`
      ).join('');

      if (!data.snapshots?.length) {
        statusEl.textContent = '暂无已归档的在库明细邮件正文，请确认本机同步服务已运行。';
        resultsBox.replaceChildren();
        return;
      }

      const modeHint = availSelect?.value && availSelect.value !== 'all'
        ? `（已按「${availSelect.options[availSelect.selectedIndex]?.text || ''}」过滤）`
        : '';
      statusEl.textContent = isMulti
        ? `历史对比模式 · 当前子表命中 ${counts[subTab]} 条${modeHint}`
        : `当前展示 ${activeSnap?.date || ''} 邮件正文解析结果 · 当前子表 ${counts[subTab]} 条${modeHint}`;

      if (subTab === 'prep') {
        if (!prepRows.length) {
          resultsBox.innerHTML = '<div class="stock-empty">当前筛选条件下没有匹配的备货与结余记录。可尝试清空关键词、切换库存状态或切换到「旧版本实物在库」。</div>';
          return;
        }
        resultsBox.innerHTML = `<div class="production-table stock-table" tabindex="0" aria-label="实际备货与结余明细">
          <table><thead><tr>
            <th scope="col">物料编码</th>
            <th scope="col" class="is-num">库存量</th>
            <th scope="col" class="is-num">备货总数</th>
            <th scope="col" class="is-num">存卡结余</th>
            <th scope="col">客户备货分布</th>
            <th scope="col">状态 / 差异</th>
            <th scope="col">来源</th>
          </tr></thead><tbody>${prepRows.map((row, index) => {
            const availNum = toInt(row.available);
            const diffNum = toInt(row.diff);
            const hasDiff = diffNum !== null && diffNum !== 0;
            const availCls = availNum === 0 ? 'stock-avail-zero' : 'stock-avail-ok';
            return `<tr>
              <th scope="row" class="stock-sku">${esc(row.sku)}</th>
              <td class="is-num stock-num">${fmtNum(row.stock)}</td>
              <td class="is-num stock-num">${fmtNum(row.reserved || '0')}</td>
              <td class="is-num stock-num ${availCls}">${fmtNum(row.available)}</td>
              <td class="stock-alloc-cell">${renderAllocChips(row.allocations, terms)}</td>
              <td>
                <span class="stock-badge" data-status="${esc(row.status)}">${esc(row.status)}</span>
                ${hasDiff ? `<small class="stock-diff-warn">差异 ${esc(row.diff)}</small>` : ''}
                ${row.note ? `<small>${esc(row.note)}</small>` : ''}
              </td>
              <td><small>${esc(row.date)}</small><button type="button" data-stock-src="prep" data-stock-idx="${index}">看原文</button></td>
            </tr>`;
          }).join('')}</tbody></table></div>`;
      } else if (subTab === 'old') {
        if (!oldRows.length) {
          resultsBox.innerHTML = '<div class="stock-empty">当前筛选条件下没有匹配的旧版本实物在库记录。</div>';
          return;
        }
        resultsBox.innerHTML = `<div class="production-table stock-table" tabindex="0" aria-label="旧版本实物在库数量">
          <table><thead><tr>
            <th scope="col">物料编码</th>
            <th scope="col" class="is-num">旧版实物在库数量</th>
            <th scope="col">备货表对照</th>
            <th scope="col">来源</th>
          </tr></thead><tbody>${oldRows.map((row, index) => `<tr>
            <th scope="row" class="stock-sku">${esc(row.sku)}</th>
            <td class="is-num stock-num stock-avail-ok">${fmtNum(row.quantity)}</td>
            <td>${row.inPrep
              ? `<span class="stock-badge" data-status="部分备货">已在备货表${row.prepReserved ? ` · 已备货 ${fmtNum(row.prepReserved)}` : ''}</span>${row.prepAllocations ? `<div style="margin-top:4px">${renderAllocChips(row.prepAllocations, terms)}</div>` : ''}`
              : '<span class="stock-badge" data-status="在库记录">旧版尾库（未列备货表）</span>'}</td>
            <td><small>${esc(row.date)}</small><button type="button" data-stock-src="old" data-stock-idx="${index}">看原文</button></td>
          </tr>`).join('')}</tbody>
          <tfoot><tr class="stock-total-row">
            <th scope="row">合计（${oldRows.length} 条）</th>
            <td class="is-num stock-num">${fmtNum(data.totals?.oldTotal || 0)}</td>
            <td colspan="2"><small class="muted">按邮件正文「旧版本实物在库数量」表统计</small></td>
          </tr></tfoot></table></div>`;
      } else if (subTab === 'transfer') {
        if (!transferRows.length) {
          const histWithTransfers = (data.snapshots || []).filter(s => s.transferCount > 0);
          resultsBox.innerHTML = `<div class="stock-empty">
            <p>${isMulti ? '所选历史期内暂无匹配的账务调拨记录。' : '本期邮件正文中没有「账务调拨明细」表。'}</p>
            ${!isMulti && histWithTransfers.length ? `<button type="button" class="ghost-btn" data-stock-jump="${esc(histWithTransfers[0].key)}">查看最近一期含调拨记录（${esc(histWithTransfers[0].date)} · ${histWithTransfers[0].transferCount} 条）</button>` : ''}
          </div>`;
          return;
        }
        resultsBox.innerHTML = `<div class="production-table stock-table" tabindex="0" aria-label="账务调拨明细">
          <table><thead><tr>
            <th scope="col">旧版本</th>
            <th scope="col">新版本</th>
            <th scope="col" class="is-num">调拨数量</th>
            <th scope="col">来源</th>
          </tr></thead><tbody>${transferRows.map((row, index) => `<tr>
            <th scope="row" class="stock-sku">${esc(row.oldSku)}</th>
            <td class="stock-sku">${esc(row.newSku)}</td>
            <td class="is-num stock-num">${fmtNum(row.quantity)}</td>
            <td><small>${esc(row.date)}</small><button type="button" data-stock-src="transfer" data-stock-idx="${index}">看原文</button></td>
          </tr>`).join('')}</tbody></table></div>`;
      } else {
        resultsBox.innerHTML = `<div class="production-table stock-table" tabindex="0" aria-label="其他正文表">
          <table><thead><tr><th scope="col">表名</th><th scope="col">内容</th><th scope="col">来源</th></tr></thead>
          <tbody>${otherRows.map((row, index) => `<tr>
            <th scope="row">${esc(row.title)}</th>
            <td>${esc((row.cells || []).join(' ｜ '))}</td>
            <td><small>${esc(row.date)}</small><button type="button" data-stock-src="other" data-stock-idx="${index}">看原文</button></td>
          </tr>`).join('')}</tbody></table></div>`;
      }
    }

    function populateSnapshots(snapshots, activeValue) {
      const prev = activeValue;
      const optsHtml = [
        `<option value="">最新一期${snapshots[0] ? `（${esc(snapshots[0].date)}）` : ''}</option>`,
        `<option value="__all__">全部历史周报对比（共 ${snapshots.length} 期）</option>`,
        ...snapshots.map(s => `<option value="${esc(s.key)}">${esc(s.date)} · ${esc((s.subject || '').replace(/^Re:\s*/i, '').slice(0, 26))}${s.transferCount ? ' [含调拨]' : ''}</option>`),
      ].join('');
      snapshotSelect.innerHTML = optsHtml;
      snapshotSelect.value = prev;
    }

    let lastQueryAt=0,autoTimer;
    page.refreshArchive=()=>{
      const check = kpiBox.querySelector('[data-mail-check]');
      if (check) check.textContent = mailCheckLabel(lastData?.checkedAt);
      if(!sourceBox.hidden||state.snapshot||Date.now()-lastQueryAt<55000||queryInput.value.trim()!==state.query)return;
      void search(true);
    };
    async function search(background=false) {
      clearTimeout(autoTimer);
      const version = ++searchVersion;
      const query = (queryInput?.value || '').trim();
      const snapVal = version === 1 ? (state.snapshot || '') : snapshotSelect.value;
      const allHistory = snapVal === '__all__';
      const snapshot = allHistory ? '' : snapVal;
      state.query = query;
      state.snapshot = snapVal;
      state.avail = availSelect?.value || 'all';
      state.subTab = subTab;
      onStateChange({ ...state, selectedKey });

      lastQueryAt=Date.now();
      if(!background)statusEl.textContent = '正在读取在库明细…';
      try {
        const data = await window.ODMMember.production({ action: 'stock', query, snapshot, allHistory });
        if (!page.isConnected || version !== searchVersion) return;
        lastData = data;
        populateSnapshots(data.snapshots || [], snapVal);
        drawView();
      } catch (error) {
        if (page.isConnected && version === searchVersion) {
          statusEl.textContent = error.message || '在库明细加载失败，请重试。';
        }
      }
    }

    tabsBox.onclick = event => {
      const btn = event.target.closest('[data-stock-tab]');
      if (!btn) return;
      subTab = btn.dataset.stockTab;
      state.subTab = subTab;
      onStateChange({ ...state, selectedKey });
      drawView();
    };

    resultsBox.onclick = event => {
      const jump = event.target.closest('[data-stock-jump]');
      if (jump) {
        snapshotSelect.value = jump.dataset.stockJump;
        state.snapshot = jump.dataset.stockJump;
        void search();
        return;
      }
      const btn = event.target.closest('[data-stock-src]');
      if (!btn || !lastData) return;
      const src = btn.dataset.stockSrc;
      const idx = Number(btn.dataset.stockIdx);
      const list = src === 'prep' ? filterPrepRows(lastData.prepRows || [])
        : src === 'old' ? (lastData.oldStockRows || [])
        : src === 'transfer' ? (lastData.transferRows || [])
        : (lastData.otherRows || []);
      const row = list[idx];
      if (!row) return;
      selectedKey = row.key;
      onStateChange({ ...state, selectedKey });
      void openSource(row.key, row.raw || '');
    };

    function runQuery() {
      if (!page.isConnected) return;
      selectedKey = '';
      detailVersion++;
      sourceBox.hidden = true;
      void search();
    }
    queryInput.oninput = event => {
      clearTimeout(autoTimer);
      searchVersion++;
      if (!event.isComposing) autoTimer = setTimeout(runQuery, 280);
    };
    form.onsubmit = event => { event.preventDefault(); runQuery(); };
    snapshotSelect.onchange = runQuery;

    availSelect.onchange = () => {
      state.avail = availSelect.value;
      onStateChange({ ...state, selectedKey });
      drawView();
    };

    clearBtn.onclick = () => {
      queryInput.value = '';
      snapshotSelect.value = '';
      availSelect.value = 'all';
      subTab = 'prep';
      selectedKey = '';
      sourceBox.hidden = true;
      void search();
    };

    exportBtn.onclick = () => {
      if (!lastData) return;
      const activeSnap = (lastData.snapshots || []).find(s => s.key === lastData.activeSnapshot) || lastData.snapshots?.[0];
      const tag = lastData.allHistory ? 'all-history' : (activeSnap?.date || 'latest');
      if (subTab === 'prep') {
        const rows = filterPrepRows(lastData.prepRows || []);
        downloadCsv(`Cudy-实际备货与结余明细-${tag}.csv`,
          ['快照日期', '物料编码', '库存量', '备货总数', '存卡结余', '客户备货分布', '库存总数', '差异', '状态', '备注'],
          rows.map(r => [r.date, r.sku, r.stock, r.reserved, r.available, r.allocations, r.total, r.diff, r.status, r.note]));
      } else if (subTab === 'old') {
        const rows = lastData.oldStockRows || [];
        downloadCsv(`Cudy-旧版本实物在库-${tag}.csv`,
          ['快照日期', '物料编码', '旧版实物在库数量', '是否在备货表', '备货总数', '客户备货分布'],
          rows.map(r => [r.date, r.sku, r.quantity, r.inPrep ? '是' : '否', r.prepReserved, r.prepAllocations]));
      } else if (subTab === 'transfer') {
        const rows = lastData.transferRows || [];
        downloadCsv(`Cudy-账务调拨明细-${tag}.csv`,
          ['快照日期', '旧版本', '新版本', '调拨数量'],
          rows.map(r => [r.date, r.oldSku, r.newSku, r.quantity]));
      }
    };

    void search();
    if (selectedKey) void openSource(selectedKey);
  }

  window.ODMStock = { mount };
})();
