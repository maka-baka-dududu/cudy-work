(() => {
  'use strict';

  const OWNER = 'maka-baka-dududu';
  const DATA_REPO = 'cudy-work-data';
  const DATA_PATH = 'data.json';
  const VPN_GUIDES_PATH = 'vpn-guides.json';
  const ATTACHMENT_ORIGIN = 'https://me.louiehub.win';
  const TOKEN_KEY = 'cudy_gh_work_token_v1';
  const EDITOR_KEY = 'cudy_gh_work_editor_v1';
  const STAGES = ['新询盘', '已回复', '跟进中', '样品阶段', '报价跟进', '已成交', '暂停'];
  const ODM_STATUSES = ['已合作', '跟进中', '待开发'];
  const ODM_OWNERS = ['Louie', 'Michael', 'Daniel'];
  const tabTitles = { odm: 'ODM 客户表', catalog: '产品规格库', rules: '部门资料与规范库', meetings: '会议记录', production: '生产进度表', stock: '在库明细', balances:'到期余额表', discussions: 'ODM 内部讨论区' };
  const guestSections = ['odm', 'rules', 'discussions', 'meetings'];
  const guestFileLimit = 2 * 1024 * 1024;
  const GUEST_FB_FEATURES = ['整体体验', '产品选型目录', '实用工具箱', '汇率换算', '装柜 / 托盘计算', '对账工具', 'AI 翻译', '会议纪要', '访客模式', '其他功能'];
  const WORK_THEMES = [
    { id: 'gold', name: '香槟黑金（管理员）', color: 'linear-gradient(135deg,#8b6523,#d5b166,#9d752e)', adminOnly: true },
    { id: 'blue', name: '经典蓝', color: '#2563eb' },
    { id: 'emerald', name: '森系绿', color: '#059669' },
    { id: 'violet', name: '星云紫', color: '#7c3aed' },
    { id: 'amber', name: '暖阳橙', color: '#d97706' },
    { id: 'rose', name: '玫瑰粉', color: '#e11d48' },
    { id: 'slate', name: '极简黑', color: '#1e293b' },
  ];
  const COLOR_MODE_KEY = 'cudy_color_mode_v1';
  const isAdminAccount = (name = state.editor) => !state.guest && name === 'Louie';
  const availableThemes = (name = state.editor) => isAdminAccount(name) ? WORK_THEMES : WORK_THEMES.filter(t => !t.adminOnly);
  const validTheme = (id, name = state.editor) => {
    const list = availableThemes(name);
    return list.some(t => t.id === id) ? id : (isAdminAccount(name) ? 'gold' : 'blue');
  };
  function getColorMode() {
    try { return localStorage.getItem(COLOR_MODE_KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
  }
  function modeToggleSvg(dark) {
    return dark
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.93 4.93l1.56 1.56M17.51 17.51l1.56 1.56M2.5 12h2.2M19.3 12h2.2M4.93 19.07l1.56-1.56M17.51 6.49l1.56-1.56"/></svg>'
      : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>';
  }
  function renderModeToggleBtn() {
    const dark = state.colorMode === 'dark';
    return `<button type="button" class="mode-toggle-btn" onclick="CudyApp.toggleDarkMode()" aria-pressed="${dark ? 'true' : 'false'}" aria-label="${dark ? '切换为浅色模式' : '切换为暗夜模式'}" title="${dark ? '切换为浅色模式' : '切换为暗夜模式'}">${modeToggleSvg(dark)}</button>`;
  }
  function applyColorMode(mode) {
    const next = mode === 'dark' ? 'dark' : 'light';
    state.colorMode = next;
    if (next === 'dark') document.documentElement.dataset.mode = 'dark';
    else delete document.documentElement.dataset.mode;
    try { localStorage.setItem(COLOR_MODE_KEY, next); } catch {}
    document.querySelectorAll('.mode-toggle-btn').forEach(btn => {
      const dark = next === 'dark';
      btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      btn.setAttribute('aria-label', dark ? '切换为浅色模式' : '切换为暗夜模式');
      btn.title = dark ? '切换为浅色模式' : '切换为暗夜模式';
      btn.innerHTML = modeToggleSvg(dark);
    });
    document.querySelectorAll('.ud-mode-btn[data-mode-val]').forEach(btn => {
      const on = btn.dataset.modeVal === next;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function themeCacheKey(name = state.editor) {
    return `cudy_theme_v1_${String(name || 'guest').toLowerCase()}`;
  }
  function applyTheme(id, { persistRemote = false } = {}) {
    const next = validTheme(id);
    state.theme = next;
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(themeCacheKey(), next); localStorage.setItem('cudy_last_theme_v1', next); } catch {}
    document.querySelectorAll('.ud-swatch[data-theme-id]').forEach(el => {
      const on = el.dataset.themeId === next;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (persistRemote && !state.guest && state.token) {
      window.ODMMember.setTheme(next).catch(() => {});
    }
  }
  const CAT_COUNTRIES = [
    { id: 'EU', name: '欧洲（欧盟 EU）', tz: 'Europe/Berlin', city: '中欧', bands4g: 'B1/B3/B7/B8/B20/B28/B38', bands5g: 'n1/n3/n28/n78', plug: '欧规 Type C/F · 230V', cert: 'CE + RoHS + REACH', matchCert: 'CE', matchBands: ['b20', 'b28', 'b3', 'b7'], tip: '4G/5G 机型优先选欧版（含 B20/B28）' },
    { id: 'UK', name: '英国（UK）', tz: 'Europe/London', city: '伦敦', bands4g: 'B1/B3/B7/B8/B20/B28/B32', bands5g: 'n1/n28/n78', plug: '英规 Type G · 230V', cert: 'UKCA / CE', matchCert: 'CE', matchBands: ['b20', 'b28', 'b3'], tip: '需配英规三脚插头，欧版模组通用' },
    { id: 'US', name: '美国（US）', tz: 'America/New_York', city: '美东', bands4g: 'B2/B4/B5/B12/B13/B14/B66/B71', bands5g: 'n2/n5/n41/n66/n71/n77', plug: '美规 Type A/B · 120V', cert: 'FCC', matchCert: 'FCC', matchBands: ['b2', 'b4', 'b12', 'b66', 'b71'], tip: '蜂窝机型须选美版（含 B2/B4/B12/B66），注意运营商准入' },
    { id: 'CA', name: '加拿大（CA）', tz: 'America/Toronto', city: '多伦多', bands4g: 'B2/B4/B5/B7/B12/B13/B66/B71', bands5g: 'n66/n71/n78', plug: '美规 Type A/B · 120V', cert: 'ISED (IC) + FCC', matchCert: 'FCC', matchBands: ['b2', 'b4', 'b7', 'b12', 'b66'], tip: '硬件基本同美版，需补 ISED 认证' },
    { id: 'JP', name: '日本（JP）', tz: 'Asia/Tokyo', city: '东京', bands4g: 'B1/B3/B8/B18/B19/B21/B28/B41', bands5g: 'n77/n78/n79', plug: '日规 Type A · 100V', cert: 'TELEC (技适) + VCCI + PSE', matchCert: '', matchBands: ['b18', 'b19', 'b1', 'b3', 'b28'], tip: '必须确认 100V PSE 电源及 TELEC/VCCI，Docomo 常用 B19' },
    { id: 'AU', name: '澳大利亚（AU）', tz: 'Australia/Sydney', city: '悉尼', bands4g: 'B1/B3/B5/B7/B8/B28/B40', bands5g: 'n7/n28/n78', plug: '澳规 Type I · 230V', cert: 'RCM', matchCert: 'CE', matchBands: ['b28', 'b3', 'b7'], tip: 'B28 (700MHz) 对农村覆盖非常关键' },
    { id: 'BR', name: '巴西（BR）', tz: 'America/Sao_Paulo', city: '圣保罗', bands4g: 'B1/B3/B7/B28', bands5g: 'n78', plug: '巴西规 Type N · 127/220V', cert: 'ANATEL', matchCert: '', matchBands: ['b28', 'b3', 'b7'], tip: '当地清关严查 ANATEL，周期较长需提前规划' },
    { id: 'MX', name: '墨西哥（MX）', tz: 'America/Mexico_City', city: '墨西哥城', bands4g: 'B2/B4/B5/B7/B28/B66', bands5g: 'n66/n78', plug: '美规 Type A/B · 127V', cert: 'IFETEL + NOM', matchCert: 'FCC', matchBands: ['b2', 'b4', 'b7', 'b28'], tip: '拉美/美版频段均可覆盖主力运营商' },
    { id: 'CL', name: '智利（CL）', tz: 'America/Santiago', city: '圣地亚哥', bands4g: 'B2/B4/B7/B28', bands5g: 'n78', plug: '欧/意规 Type C/L · 220V', cert: 'SUBTEL', matchCert: '', matchBands: ['b2', 'b4', 'b7', 'b28'], tip: '需注意多频兼容标签（Multibanda）要求' },
    { id: 'CO', name: '哥伦比亚（CO）', tz: 'America/Bogota', city: '波哥大', bands4g: 'B2/B4/B7/B28', bands5g: 'n78', plug: '美规 Type A/B · 110V', cert: 'CRC', matchCert: 'FCC', matchBands: ['b2', 'b4', 'b7', 'b28'], tip: '4G 需含 B4/B7/B28，电源配美规宽电压' },
    { id: 'VE', name: '委内瑞拉（VE）', tz: 'America/Caracas', city: '加拉加斯', bands4g: 'B2/B4/B7', bands5g: 'n78', plug: '美规 Type A/B · 120V', cert: 'CONATEL', matchCert: 'FCC', matchBands: ['b2', 'b4', 'b7'], tip: '主力频段 B2/B4/B7，美版/拉美版模组匹配' },
    { id: 'AR', name: '阿根廷（AR）', tz: 'America/Argentina/Buenos_Aires', city: '布宜诺斯艾利斯', bands4g: 'B2/B4/B7/B28', bands5g: 'n78', plug: '阿根廷规 Type I · 220V', cert: 'ENACOM + IRAM', matchCert: '', matchBands: ['b2', 'b4', 'b7', 'b28'], tip: '注意阿根廷 Type I 极性与澳规相反，电源需 IRAM' },
    { id: 'PK', name: '巴基斯坦（PK）', tz: 'Asia/Karachi', city: '卡拉奇', bands4g: 'B1/B3/B5/B8/B40/B41', bands5g: '规划中', plug: '欧/英规 Type C/D/G · 230V', cert: 'PTA (型式核准)', matchCert: 'CE', matchBands: ['b1', 'b3', 'b8', 'b40'], tip: '无线设备进口需客户配合办 PTA 核准，网桥/CPE 需求旺' },
    { id: 'IN', name: '印度（IN）', tz: 'Asia/Kolkata', city: '新德里', bands4g: 'B1/B3/B5/B8/B40/B41', bands5g: 'n28/n78', plug: '印规 Type D/M · 230V', cert: 'WPC + BIS', matchCert: '', matchBands: ['b3', 'b5', 'b8', 'b40'], tip: '无线模块需 WPC，整机及电源需 BIS 认证' },
    { id: 'AE', name: '阿联酋（AE）', tz: 'Asia/Dubai', city: '迪拜', bands4g: 'B1/B3/B7/B8/B20/B28', bands5g: 'n78', plug: '英规 Type G · 230V', cert: 'TDRA', matchCert: 'CE', matchBands: ['b3', 'b7', 'b20', 'b28'], tip: '基于 CE 报告转 TDRA 较快，电源用英规插头' },
    { id: 'SA', name: '沙特（SA）', tz: 'Asia/Riyadh', city: '利雅得', bands4g: 'B1/B3/B8/B28/B40/B41', bands5g: 'n41/n77/n78', plug: '英规 Type G · 230V', cert: 'CST (原 CITC) + SASO', matchCert: 'CE', matchBands: ['b3', 'b28', 'b40', 'b41'], tip: '需办理 SABER / SASO 清关证书与 CST 无线认证' },
    { id: 'TR', name: '土耳其（TR）', tz: 'Europe/Istanbul', city: '伊斯坦布尔', bands4g: 'B1/B3/B7/B8/B20', bands5g: 'n78', plug: '欧规 Type C/F · 230V', cert: 'CE (BTK 认可)', matchCert: 'CE', matchBands: ['b1', 'b3', 'b7', 'b20'], tip: '直接沿用欧盟 CE 体系与欧版模组' },
    { id: 'ZA', name: '南非（ZA）', tz: 'Africa/Johannesburg', city: '约翰内斯堡', bands4g: 'B1/B3/B7/B8/B20/B28/B38/B40', bands5g: 'n41/n78', plug: '南非规 Type M/N · 230V', cert: 'ICASA + NRCS', matchCert: 'CE', matchBands: ['b3', 'b8', 'b20', 'b40'], tip: '基于 CE 报告转 ICASA，电源需配南非插头' },
    { id: 'RU', name: '俄罗斯（RU）', tz: 'Europe/Moscow', city: '莫斯科', bands4g: 'B1/B3/B7/B20/B38', bands5g: 'n79', plug: '欧规 Type C/F · 220V', cert: 'EAC + FAC', matchCert: '', matchBands: ['b3', 'b7', 'b20', 'b38'], tip: '欧版频段兼容，清关需客户办理 EAC / FSS 通知' },
    { id: 'VN', name: '越南（VN）', tz: 'Asia/Ho_Chi_Minh', city: '胡志明市', bands4g: 'B1/B3/B8/B28', bands5g: 'n77/n78', plug: '美/欧规 Type A/C · 220V', cert: 'MIC (ICT)', matchCert: '', matchBands: ['b1', 'b3', 'b8'], tip: '220V 宽电压，亚太/欧版模组通用' },
    { id: 'TH', name: '泰国（TH）', tz: 'Asia/Bangkok', city: '曼谷', bands4g: 'B1/B3/B5/B8/B28/B40', bands5g: 'n28/n41/n78', plug: '美/欧规 Type A/C · 220V', cert: 'NBTC', matchCert: '', matchBands: ['b1', 'b3', 'b8', 'b28'], tip: '无线产品需客户走 NBTC 注册' },
    { id: 'ID', name: '印尼（ID）', tz: 'Asia/Jakarta', city: '雅加达', bands4g: 'B1/B3/B5/B8/B40', bands5g: 'n3/n40', plug: '欧规 Type C/F · 230V', cert: 'SDPPI (DJID)', matchCert: '', matchBands: ['b1', 'b3', 'b8', 'b40'], tip: '需注意当地 IMEI 注册与 SDPPI 认证' },
    { id: 'KR', name: '韩国（KR）', tz: 'Asia/Seoul', city: '首尔', bands4g: 'B1/B3/B5/B7/B8', bands5g: 'n78', plug: '欧规 Type C/F · 220V', cert: 'KC', matchCert: '', matchBands: ['b1', 'b3', 'b5', 'b7'], tip: 'KC 需当地送测，周期约 4–6 周' },
    { id: 'TW', name: '中国台湾（TW）', tz: 'Asia/Taipei', city: '台北', bands4g: 'B1/B3/B7/B8/B28', bands5g: 'n1/n28/n78', plug: '美规 Type A/B · 110V', cert: 'NCC + BSMI', matchCert: '', matchBands: ['b1', 'b3', 'b7', 'b8', 'b28'], tip: '无线需 NCC，电源/整机需 BSMI，支持 B28 很重要' },
  ];
  const CAT_COUNTRIES_BY_ID = new Map(CAT_COUNTRIES.map(c => [c.id, {
    ...c,
    bandRegexes: (c.matchBands || []).map(b => new RegExp(`\\b${b}\\b`, 'i')),
  }]));
  function safeHttpUrl(raw) {
    try {
      const u = new URL(String(raw || '').trim());
      return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password ? u.href : '';
    } catch { return ''; }
  }

  function formatZoneClock(tz, label = '', now = new Date()) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      }).formatToParts(now);
      const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
      const h = Number(map.hour || 0) % 24;
      const hh = String(h).padStart(2, '0');
      const isWeekend = map.weekday === 'Sat' || map.weekday === 'Sun';
      const isWork = !isWeekend && h >= 9 && h < 18;
      return { time: `${hh}:${map.minute}`, isWork, isWeekend, label };
    } catch { return null; }
  }

  const ODM_GLOBAL_REGIONS = Object.freeze(['东亚', '东南亚', '南亚', '中亚', '中东', '非洲', '欧洲', '俄罗斯及独联体', '北美', '拉美', '大洋洲']);
  const odmRegionName = region => region || '其他';

  function regionClockSpec(regionName) {
    const r = String(regionName || '');
    if (/英国|uk/i.test(r)) return { tz: 'Europe/London', label: '伦敦' };
    if (/俄|东欧/i.test(r)) return { tz: 'Europe/Moscow', label: '莫斯科' };
    if (/欧|eu/i.test(r)) return { tz: 'Europe/Berlin', label: '中欧' };
    if (/北美|美国|加拿大/i.test(r)) return { tz: 'America/New_York', label: '美东' };
    if (/拉美|南美|中美|巴西|墨/i.test(r)) return { tz: 'America/Sao_Paulo', label: '拉美' };
    if (/中东|迪拜|mea/i.test(r)) return { tz: 'Asia/Dubai', label: '迪拜' };
    if (/非洲|南非|非大区/i.test(r)) return { tz: 'Africa/Johannesburg', label: '约翰内斯堡' };
    if (/中亚|哈萨克斯坦/i.test(r)) return { tz: 'Asia/Almaty', label: '阿拉木图' };
    if (/日本|日韩|东亚/i.test(r)) return { tz: 'Asia/Tokyo', label: '东京' };
    if (/澳洲|澳新|大洋洲/i.test(r)) return { tz: 'Australia/Sydney', label: '悉尼' };
    if (/东南亚|亚太|apac/i.test(r)) return { tz: 'Asia/Singapore', label: '新加坡' };
    if (/南亚|印|巴基斯坦/i.test(r)) return { tz: 'Asia/Kolkata', label: '南亚' };
    if (/中国|国内|台湾|香港/i.test(r)) return { tz: 'Asia/Shanghai', label: '北京' };
    return null;
  }

  function renderRegionClockBadge(regionName) {
    const spec = regionClockSpec(regionName);
    if (!spec) return '';
    const info = formatZoneClock(spec.tz, spec.label);
    if (!info) return '';
    const tip = info.isWork ? `${spec.label}当地时间 ${info.time}（工作时间，适合联系）` : `${spec.label}当地时间 ${info.time}（${info.isWeekend ? '周末' : '非工作时间'}）`;
    return `<span class="region-clock ${info.isWork ? 'is-work' : ''}" data-tz="${esc(spec.tz)}" data-tz-label="${esc(spec.label)}" title="${esc(tip)}"><i></i>${esc(info.time)} ${esc(spec.label)}</span>`;
  }
  const RULE_CATS = ['常用链接', 'AI', '业务与流程', '商务规范', '账号与地址'];
  const normRuleCat = c => ({
    '常用链接与模板': '常用链接',
    '业务与物流': '业务与流程',
    '业务流程': '业务与流程',
    '常用账号与地址': '账号与地址',
    '国家与分工': '团队分工',
    '团队与区域分工': '团队分工',
    '其他要求': '其他资料',
  }[c] || c || '业务与流程');
  // Keep old storage keys so existing tables retain their identity after edits.
  const isDivisionTable = r => normRuleCat(r.category) === '团队分工' &&
    (/分工|分配/.test(r.title || '') || !!parseRuleTable(r.content));
  const ruleGroup = r => normRuleCat(r.category) === '团队分工'
    ? (isDivisionTable(r) ? '' : '业务与流程') : normRuleCat(r.category);
  const DISC_CATS = ['问题讨论', '流程建议', '客户协作', '产品反馈'];
  const DISC_STATUSES = ['未解决', '已解决'];
  const isDiscResolved = s => s === '已解决' || s === '已定论' || s === '已采纳';
  const parseOwners = v => String(v || '').split(/[,，/、]+/).map(s => s.trim()).filter(Boolean);
  function fmtSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function clearStoredToken() {
    for (const name of ['sessionStorage', 'localStorage']) {
      try { window[name].removeItem(TOKEN_KEY); window[name].removeItem(EDITOR_KEY); } catch { /* Storage unavailable. */ }
    }
  }

  const state = {
    token: "", guest:false, guestName: '', theme: 'blue', colorMode: getColorMode(),
    editor: "",
    tab: 'home',
    customerId: '',
    query: '',
    custCountry: 'all',
    custStage: 'all',
    custSort: 'first_desc',
    odmRegion: 'all',
    odmStatus: 'all',
    odmOwner: 'all',
    ruleCat: 'all',
    openRuleIds: new Set(),
    discCat: 'all',
    discStatus: 'all',
    catData: null,
    catLoading: false,
    catError: '',
    catCategory: 'all',
    catWifi: 'all',
    catCell: 'all',
    catPort: 'all',
    catRam: 'all',
    catFlash: 'all',
    catCert: 'all',
    catCountry: 'all',
    catCountryFilterOn: true,
    catChip: 'all',
    catOnlyNoted: false,
    catOnly3D: false,
    catFeats: new Set(),
    catSubFeats: new Set(),
    catCompare: [],
    catLimit: 60,
    customers: [],
    odmCustomers: [],
    catalogNotes: {},
    teamRules: [],
    vpnGuides: [],
    vpnGuidesSha: '',
    meetings: [], meetingReady: false, meetingError: false,
    teamDiscussions: [],
    guestFeedbacks: [],
    guestRecords: [], guestStatus: '',
    sha: '',
    updatedAt: '',
    busy: false,
    loaded: false, syncError: '',
  };

  const appEl = document.getElementById('app');
  const modalEl = document.getElementById('modal');
  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }
  function stageTone(st) {
    return { '新询盘': 'st-new', '已回复': 'st-replied', '跟进中': 'st-follow', '样品阶段': 'st-sample', '样品验证': 'st-sample', '报价跟进': 'st-quote', '商务洽谈': 'st-quote', '已成交': 'st-won', '已合作': 'st-won', '暂停': 'st-paused', '暂缓': 'st-paused' }[st] || 'st-new';
  }
  function appDeepLink(rawUrl) {
    const original = String(rawUrl || '').trim();
    let destination;
    try { destination = new URL(original); } catch { return null; }
    if (destination.protocol !== 'https:' || destination.username || destination.password || destination.port) return null;
    const host = destination.hostname;
    const isFeishu = host === 'feishu.cn' || host.endsWith('.feishu.cn');
    const isLark = host === 'larksuite.com' || host.endsWith('.larksuite.com') ||
      host === 'larkoffice.com' || host.endsWith('.larkoffice.com');
    if (!isFeishu && !isLark) return null;
    const appLinkHost = isFeishu ? 'applink.feishu.cn' : 'applink.larksuite.com';
    const href = host === appLinkHost ? destination.href :
      `https://${appLinkHost}/client/web_url/open?mode=window&url=${encodeURIComponent(original)}`;
    return { label: isFeishu ? '飞书打开 ↗' : 'Lark 打开 ↗', href };
  }
  function linkify(line) {
    return esc(line)
      .replace(/(https?:\/\/[^\s<>"'()]+)/g, (m) => {
        const raw = m.replace(/&amp;/g, '&');
        const dl = appDeepLink(raw);
        if (dl) return `<a href="${esc(dl.href)}" target="_blank" rel="noopener noreferrer" title="在客户端打开">${m}</a> <a class="tbl-link-sub" href="${m}" target="_blank" rel="noopener noreferrer">网页</a>`;
        return `<a href="${m}" target="_blank" rel="noopener noreferrer">${m}</a>`;
      })
      .replace(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '<a href="mailto:$1">$1</a>');
  }
  function renderParagraphs(text, allowSig = true) {
    const paras = String(text || '').trim().split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
    if (!paras.length) return '<p class="muted">（无正文内容）</p>';
    const sigRe = /^(--\s*$|Best regards|Kind regards|Warm regards|Regards|Thanks|Thank you|Sincerely|Cheers|BR,|此致|祝好|顺颂商祺|谢谢|感谢)/i;
    let sigStart = -1;
    if (allowSig && paras.length > 1) {
      for (let i = Math.max(1, paras.length - 3); i < paras.length; i++) {
        if (sigRe.test(paras[i])) { sigStart = i; break; }
      }
    }
    return paras.map((p, i) => {
      const html = p.split('\n').map(linkify).join('<br>');
      return `<p class="mail-p ${sigStart >= 0 && i >= sigStart ? 'mail-sig' : ''}">${html}</p>`;
    }).join('');
  }
  function parseRuleTable(text) {
    const raw = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!raw) return null;
    const lines = raw.split('\n');
    const isPipeRow = ln => /^\s*\|.+\|\s*$/.test(ln) || ((ln.match(/\|/g) || []).length >= 2 && !/^https?:\/\//i.test(ln.trim()));
    const isSepRow = ln => /^\s*\|?[\s:-]+(?:\|[\s:-]+)+\|?\s*$/.test(ln);
    const parsePipeCells = ln => ln.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim());
    let start = -1, end = -1, mode = '';
    for (let i = 0; i < lines.length - 1; i++) {
      if (isPipeRow(lines[i]) && isPipeRow(lines[i + 1])) { start = i; mode = 'pipe'; break; }
      if (lines[i].includes('\t') && lines[i + 1].includes('\t')) { start = i; mode = 'tsv'; break; }
    }
    if (start < 0) return null;
    end = start;
    if (mode === 'pipe') while (end < lines.length && isPipeRow(lines[end])) end++;
    else while (end < lines.length && lines[end].includes('\t')) end++;
    const slice = lines.slice(start, end);
    const header = mode === 'pipe' ? parsePipeCells(slice[0]) : slice[0].split('\t').map(s => s.trim());
    const rows = mode === 'pipe'
      ? slice.slice(1).filter(r => !isSepRow(r)).map(parsePipeCells)
      : slice.slice(1).map(r => r.split('\t').map(s => s.trim()));
    const cols = Math.max(2, header.length, ...rows.map(r => r.length));
    const norm = arr => Array.from({ length: cols }, (_, idx) => String(arr[idx] || '').trim());
    const note = [...lines.slice(0, start), ...lines.slice(end)].join('\n').trim();
    return { note, header: norm(header), rows: rows.map(norm) };
  }
  function serializeRuleTable(note, header, rows) {
    const cleanCell = v => String(v || '').trim().replace(/\|/g, '/').replace(/\r?\n/g, ' ');
    const cols = Math.max(1, header.length);
    const hdr = Array.from({ length: cols }, (_, idx) => cleanCell(header[idx]) || `列${idx + 1}`);
    const body = rows
      .map(r => Array.from({ length: cols }, (_, idx) => cleanCell(r[idx])))
      .filter(r => r.some(Boolean));
    const tblLines = [
      `| ${hdr.join(' | ')} |`,
      `| ${hdr.map(() => '---').join(' | ')} |`,
      ...body.map(r => `| ${r.join(' | ')} |`),
    ].join('\n');
    const cleanNote = String(note || '').trim();
    return cleanNote ? `${cleanNote}\n\n${tblLines}` : tblLines;
  }
  function renderTeamContent(text) {
    const raw = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!raw) return '<p class="muted">（无正文内容）</p>';
    const lines = raw.split('\n');
    const isPipeRow = ln => /^\s*\|.+\|\s*$/.test(ln) || ((ln.match(/\|/g) || []).length >= 2 && !/^https?:\/\//i.test(ln.trim()));
    const isSepRow = ln => /^\s*\|?[\s:-]+(?:\|[\s:-]+)+\|?\s*$/.test(ln);
    const parsePipeCells = ln => ln.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim());
    const blocks = [];
    let i = 0;
    while (i < lines.length) {
      if (isPipeRow(lines[i]) && i + 1 < lines.length && isPipeRow(lines[i + 1])) {
        const rows = [];
        while (i < lines.length && isPipeRow(lines[i])) { rows.push(lines[i]); i++; }
        const header = parsePipeCells(rows[0]);
        const bodyRows = rows.slice(1).filter(r => !isSepRow(r)).map(parsePipeCells);
        blocks.push({ type: 'table', header, rows: bodyRows });
      } else if (lines[i].includes('\t') && i + 1 < lines.length && lines[i + 1].includes('\t')) {
        const rows = [];
        while (i < lines.length && lines[i].includes('\t')) { rows.push(lines[i].split('\t').map(s => s.trim())); i++; }
        blocks.push({ type: 'table', header: rows[0], rows: rows.slice(1) });
      } else {
        const buf = [];
        while (i < lines.length && !(isPipeRow(lines[i]) && i + 1 < lines.length && isPipeRow(lines[i + 1])) && !(lines[i].includes('\t') && i + 1 < lines.length && lines[i + 1].includes('\t'))) {
          buf.push(lines[i]); i++;
        }
        const t = buf.join('\n').trim();
        if (t) blocks.push({ type: 'text', text: t });
      }
    }
    const linkButton = s => {
      let url;
      try { url = new URL(s); } catch { return esc(s); }
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return esc(s);
      const dl = appDeepLink(s);
      if (dl) {
        return `<span class="tbl-link-group"><a class="tbl-link-btn" href="${esc(dl.href)}" target="_blank" rel="noopener noreferrer" title="在客户端打开">${dl.label}</a><a class="tbl-link-sub" href="${esc(s)}" target="_blank" rel="noopener noreferrer" title="在浏览器网页打开">网页</a></span>`;
      }
      if (url.hostname === 'doc.weixin.qq.com') {
        return `<span class="tbl-link-group"><a class="tbl-link-btn" href="${esc(s)}" target="_blank" rel="noopener noreferrer" title="${esc(s)}">打开企微表格 ↗</a><button type="button" class="ghost-btn tbl-copy-mini" data-copy="${esc(s)}" onclick="event.stopPropagation();CudyApp.copyText(this)">复制链接</button></span>`;
      }
      return `<a class="tbl-link-btn" href="${esc(s)}" target="_blank" rel="noopener noreferrer" title="${esc(s)}">打开链接 ↗</a>`;
    };
    // Format plain text separately so email and bold markup never alter a URL.
    const inlineRich = line => {
      const plain = value => linkify(value).replace(/\*\*([^*\n]{1,60})\*\*/g, '<b>$1</b>');
      let html = '', pos = 0;
      for (const match of line.matchAll(/https?:\/\/[^\s<>"'，。；、！？（）【】「」]+/gi)) {
        let url = match[0].replace(/[.,;!]+$/, '');
        const extra = url.split(')').length - url.split('(').length;
        if (extra > 0) url = url.replace(/\)+$/, tail => tail.slice(extra));
        html += plain(line.slice(pos, match.index)) + linkButton(url);
        pos = match.index + url.length;
      }
      return html + plain(line.slice(pos));
    };
    const renderCell = (val, colHeader) => {
      const h = String(colHeader || '').trim();
      const s = String(val || '').trim();
      if (!s) return '<span class="muted">—</span>';

      if (/^\\\\[^\\]+\\/.test(s)) {
        return `<div class="tbl-path-cell"><code title="${esc(s)}">${esc(s)}</code><button type="button" class="ghost-btn tbl-copy-mini" data-copy="${esc(s)}" onclick="event.stopPropagation();CudyApp.copyText(this)">复制路径</button></div>`;
      }
      if (/^(业务|商务|负责人|跟进人|对接人)/.test(h) && !/https?:\/\//i.test(s)) {
        const parts = s.split(/[/,，、]+/).map(x => x.trim()).filter(Boolean);
        if (parts.length && parts.every(p => p.length <= 16)) {
          const tone = name => {
            const k = name.toLowerCase();
            if (k === 'louie') return 'tp-blue';
            if (k === 'michael') return 'tp-green';
            if (k === 'daniel') return 'tp-purple';
            if (k === 'icy') return 'tp-cyan';
            if (k === 'cassie') return 'tp-amber';
            if (k === 'helena') return 'tp-rose';
            if (k === 'cyma') return 'tp-indigo';
            if (k === 'vicky') return 'tp-teal';
            return 'tp-slate';
          };
          return `<div class="team-pills">${parts.map(p => `<span class="team-pill ${tone(p)}">${esc(p)}</span>`).join('')}</div>`;
        }
      }
      return inlineRich(s);
    };
    const renderRichTextBlock = txt => {
      const paras = String(txt || '').trim().split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
      return paras.map(p => {
        const ls = p.split('\n').map(l => l.trim()).filter(Boolean);
        if (ls.length >= 2 && ls.every(l => /^[-•*]\s+/.test(l))) {
          return `<ul class="team-ul">${ls.map(l => `<li>${inlineRich(l.replace(/^[-•*]\s+/, ''))}</li>`).join('')}</ul>`;
        }
        return `<p class="mail-p">${ls.map(inlineRich).join('<br>')}</p>`;
      }).join('');
    };
    return blocks.map(b => {
      if (b.type === 'text') return renderRichTextBlock(b.text);
      const cols = Math.max(b.header.length, ...b.rows.map(r => r.length));
      const pad = row => Array.from({ length: cols }, (_, idx) => row[idx] || '');
      const hdr = pad(b.header);
      return `<div class="team-table-wrap"><table class="team-table"><thead><tr>${hdr.map(c => `<th>${inlineRich(c)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${pad(r).map((c, idx) => `<td>${renderCell(c, hdr[idx])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }).join('');
  }
  function parseMailParts(raw) {
    const clean = String(raw || '').replace(/\r\n?/g, '\n').trim();
    if (!clean) return { zh: '', orig: '' };
    const zhIdx = clean.indexOf('【中文翻译】');
    const origIdx = clean.indexOf('【邮件原文】');
    if (zhIdx >= 0 && origIdx > zhIdx) {
      return { zh: clean.slice(zhIdx + 6, origIdx).trim(), orig: clean.slice(origIdx + 6).trim() };
    }
    if (origIdx >= 0 && zhIdx > origIdx) {
      return { orig: clean.slice(origIdx + 6, zhIdx).trim(), zh: clean.slice(zhIdx + 6).trim() };
    }
    return { zh: '', orig: clean };
  }
  function formatSingleMail(raw, isZh = false) {
    const clean = String(raw || '').replace(/\r\n?/g, '\n').trim();
    if (!clean) return '<p class="muted">暂无内容</p>';
    const lines = clean.split('\n');
    const headerRe = /^(From|To|Cc|Bcc|Date|Sent|Subject|Reply-To|发件人|发送时间|收件人|抄送|日期|时间|主题|文件夹)\s*[:：]\s*(.+)$/i;
    const headers = [];
    let idx = 0;
    while (idx < lines.length) {
      const ln = lines[idx].trim();
      if (!ln) { if (headers.length) { idx++; break; } idx++; continue; }
      const m = ln.match(headerRe);
      if (m && headers.length < 10) { headers.push([m[1], m[2].trim()]); idx++; }
      else break;
    }
    const bodyLines = lines.slice(idx);
    const quoteRe = isZh
      ? /^(---|【前情|【历史|在 .+ 写道[:：]|原始邮件)/i
      : /^(On .+ wrote:|-{3,}\s*Original Message|-{3,}\s*Forwarded message|_{5,})/i;
    let splitAt = -1;
    for (let i = 0; i < bodyLines.length; i++) {
      const t = bodyLines[i].trim();
      if (i > 1 && quoteRe.test(t)) { splitAt = i; break; }
      if (!isZh && i > 1 && /^>/.test(t) && bodyLines.slice(i, i + 3).filter(x => /^>/.test(x.trim())).length >= 2) { splitAt = i; break; }
    }
    const mainText = (splitAt >= 0 ? bodyLines.slice(0, splitAt) : bodyLines).join('\n').trim();
    const quoteText = splitAt >= 0 ? bodyLines.slice(splitAt).join('\n').replace(/^---+\s*/, '').trim() : '';
    const headerHtml = headers.length ? `<div class="mail-meta-strip">${headers.map(([k, v]) => `<span><b>${esc(k)}：</b>${linkify(v)}</span>`).join('')}</div>` : '';
    const quoteHtml = quoteText ? `<details class="mail-quote"><summary>${isZh ? '展开历史引用（中文）' : '展开历史引用（原文）'}</summary><div class="mail-quote-body">${renderParagraphs(quoteText, false)}</div></details>` : '';
    return `${headerHtml}<div class="mail-prose">${renderParagraphs(mainText || clean, true)}${quoteHtml}</div>`;
  }
  function formatRichMail(raw) {
    const { zh, orig } = parseMailParts(raw);
    if (!zh) {
      return `<div class="mail-box"><div class="mail-bar"><span class="eyebrow">邮件原文</span><button type="button" class="ghost-btn" data-copy="${esc(orig)}" onclick="CudyApp.copyText(this)">复制</button></div><div class="mail-pane-body">${formatSingleMail(orig, false)}</div></div>`;
    }
    return `<div class="mail-box" data-mail-mode="both">
      <div class="mail-bar">
        <span class="fact-label" style="margin:0">双语对照（左：中文翻译 · 右：邮件原文）</span>
        <button type="button" class="ghost-btn" data-copy="${esc(orig)}" onclick="CudyApp.copyText(this)">复制原文</button>
      </div>
      <div class="mail-panes">
        <div class="mail-pane-body is-zh">${formatSingleMail(zh, true)}</div>
        <div class="mail-pane-body is-orig">${formatSingleMail(orig, false)}</div>
      </div>
    </div>`;
  }
  function renderQuestionsBlock(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map(s => s.replace(/^\s*(?:\d+[.)、]\s*|[-*•]\s*)/, '').trim()).filter(Boolean);
    if (!lines.length) return '';
    return `<div class="comm-questions"><span class="fact-label">本轮问题 · ${lines.length} 项</span><ol>${lines.map(l => `<li>${linkify(l)}</li>`).join('')}</ol></div>`;
  }
  function renderMatchedModels(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map(s => s.replace(/^\s*(?:\d+[.)、]\s*|[-*•]\s*)/, '').trim()).filter(Boolean);
    if (!lines.length) return '<p class="muted" style="margin:0;font-size:13.5px">待匹配样机</p>';
    return `<ul class="model-list">${lines.map(line => {
      const m = line.match(/^([^—–：:]+?)\s*(?:—|–| - |：|:)\s*(.+)$/);
      if (m) return `<li><span class="model-chip">${esc(m[1].trim())}</span><span class="model-note">${esc(m[2].trim())}</span></li>`;
      return `<li><span class="model-chip">${esc(line)}</span></li>`;
    }).join('')}</ul>`;
  }
  function bgPreviewText(text) {
    const clean = String(text || '').replace(/【[^】]{2,16}】/g, '').replace(/\s+/g, ' ').trim();
    return clean ? clean.slice(0, 88) + (clean.length > 88 ? '…' : '') : '待补充';
  }
  function shortRevenue(text) {
    const s = String(text || '').trim();
    if (!s) return '—';
    if (/^(未公开|无法核查|待核查|未知)/.test(s)) return s.match(/^(未公开|无法核查|待核查|未知)/)[1];
    const cleaned = s.replace(/^20\d{2}\s*年?(?:合并)?营收\s*(?:约\s*)?/, '').replace(/^(?:估算|约)\s*/, '');
    const m = cleaned.match(/(?:NT\$|US\$|USD|AED|EUR|GBP|RMB|\$|€|£|¥)?\s*\d[\d.,]*(?:\s*[-–~]\s*\d[\d.,]*)?\+?\s*(?:亿美元|万美元|亿卢布|万卢布|亿日元|亿元人民币|亿元|亿|万|百万|千万|B|M|K|欧元|美元|人民币|RMB)?(?:\s*(?:卢布|美元|欧元|英镑|人民币|日元|USD|EUR|GBP|RMB|AED))?/i);
    if (m && m[0].trim().length >= 2) { const raw = m[0].trim().replace(/亿元人民币/, '亿元'); if (!/^20\d{2}$/.test(raw)) return raw; }
    return cleaned.replace(/[（(][^）)]*[）)]/g, '').split(/[；;。，,]/)[0].trim().slice(0, 14) || '—';
  }
  function shortScale(text) {
    const s = String(text || '').trim();
    if (!s) return '—';
    if (/^(无法核查|待核查|未公开)/.test(s)) return s.match(/^(无法核查|待核查|未公开)/)[1];
    if (/未查到确切.*人数|无公开确切人数/.test(s)) return '未公开';
    const hm = s.match(/(?:约\s*|估算\s*)?\d[\d,.\-–~+]*\s*(?:名正式全职雇员|名全职|名员工|名股东|人以内|人以上|余人|人)/);
    if (hm) return hm[0].replace(/名正式全职雇员|名全职|名员工/, '人').replace(/^估算\s*/, '约 ').replace(/\s+/g, ' ').trim();
    const head = s.replace(/[（(][^）)]*[）)]/g, '').split(/[；;。，,]/)[0].trim();
    return head.slice(0, 14) || '—';
  }
  function shortCustoms(text) {
    const s = String(text || '').trim();
    if (!s) return { label: '待核查', tone: 'is-muted' };
    const cnt = s.match(/(\d[\d,]*)\s*(票|笔)/);
    if (cnt) return { label: `有记录 · ${cnt[1]}${cnt[2]}`, tone: 'is-ok' };
    if (/(未查到|无公开|暂无公开|记录较少|未见直接)/.test(s)) return { label: '无公开', tone: 'is-muted' };
    if (/(出口记录|进口记录|提单|出货记录)/.test(s)) return { label: '有记录', tone: 'is-ok' };
    return { label: '待核查', tone: 'is-muted' };
  }
  function shortModelChips(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map(s => s.replace(/^\s*(?:\d+[.)、]\s*|[-*•]\s*)/, '').trim()).filter(Boolean);
    if (!lines.length) return '<span class="muted">—</span>';
    return `<div class="chip-row">${lines.slice(0, 2).map(l => {
      const code = l.split(/\s*(?:—|–| - |：|:)\s*/)[0].replace(/[（(][^）)]*[）)]/g, '').trim();
      const muted = /^(待确认|无需匹配)/.test(code);
      return `<span class="model-chip ${muted ? 'is-muted' : ''}" title="${esc(code)}">${esc(code)}</span>`;
    }).join('')}</div>`;
  }
  function formatBgBlocks(text) {
    const clean = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!clean) return '<p class="muted">待补充</p>';
    const parts = clean.split(/(?=【[^】]{2,16}】)/).map(s => s.trim()).filter(Boolean);
    if (parts.length === 1 && !/^【/.test(parts[0])) {
      return `<div class="bg-block"><p>${linkify(parts[0]).replace(/\n/g, '<br>')}</p></div>`;
    }
    return parts.map(part => {
      const m = part.match(/^【([^】]{2,16})】\s*([\s\S]*)$/);
      if (!m) return `<div class="bg-block"><p>${linkify(part).replace(/\n/g, '<br>')}</p></div>`;
      const isFact = /核实|事实/.test(m[1]);
      return `<div class="bg-block ${isFact ? 'is-fact' : 'is-claim'}"><span class="bg-label">${esc(m[1])}</span><p>${linkify(m[2].trim()).replace(/\n/g, '<br>')}</p></div>`;
    }).join('');
  }

  function b64ToBytes(b64) {
    const bin = atob(b64.replace(/\s+/g, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function utf8ToB64(str) {
    return bytesToB64(new TextEncoder().encode(str));
  }
  function bytesToB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }
  function b64ToUtf8(b64) {
    return new TextDecoder().decode(b64ToBytes(b64));
  }

  async function ghApi(url, opts = {}) {
    const session = state.token;
    if(!session||!url.startsWith(`https://api.github.com/repos/${OWNER}/${DATA_REPO}/`))throw Error("无访问权限");
    const res = await window.ODMMember.teamFetch(url,opts);
    let data;
    try { data = await res.json(); }
    catch (error) {
      if (res.ok) throw error;
      data = {};
    }
    if (!res.ok && data?.error && !data.message) data.message = data.error;
    if (session !== state.token) throw new Error('会话已切换');
    if (res.status === 401 || (res.status === 403 && (!opts.method || opts.method === 'GET'))) {
      window.CudyApp.logout();
      throw new Error('访问凭证失效或无权限，请重新登录');
    }
    if (res.status === 403) {
      throw new Error('团队资料暂时无法写入，请联系管理员检查权限');
    }
    return { status: res.status, ok: res.ok, data };
  }

  const toolPriorities = ['紧急','优先','常规','候选','暂缓'];
  const toolboxPlanId = 'rule-odm-business-toolbox-plan';
  const toolTopics = ['freight','documents','selector','roadmap','exchange','translation'];
  function toolFeedback(index) {
    const id = 'odm-tool-' + toolTopics[index];
    return state.teamDiscussions.find(topic => topic.id === id)?.comments || [];
  }
  async function postToolFeedback(index, label, text, commentId) {
    if (!state.token || !state.loaded || !state.sha || state.busy || !toolTopics[index] || !text.trim()) return false;
    const id = 'odm-tool-' + toolTopics[index];
    const now = new Date(), author = state.editor || '团队成员';
    const item = { id: commentId, author, text: text.trim().slice(0,2000),
      createdAt: now.toLocaleString('zh-CN', {year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Shanghai'}) };
    return persist(({teamDiscussions}) => {
      const old = teamDiscussions.find(d => d.id === id);
      const topic = old || {id, title: 'ODM工具箱 · ' + label, category:'产品反馈',
        content: label + '的使用反馈和改进建议', author, files:[], createdAt:workDate.format(now)};
      const comments = Array.isArray(topic.comments) ? topic.comments : [];
      if (comments.some(c => c.id === item.id)) return {teamDiscussions};
      const next = {...topic, comments:[...comments,item], updatedAt:now.toISOString(),
        status:'未解决', resolvedBy:'', resolvedAt:''};
      return {teamDiscussions:old ? teamDiscussions.map(d => d.id === id ? next : d) : [next,...teamDiscussions]};
    }, 'Add ODM tool feedback');
  }
  function toolboxPlan() {
    const row = visibleTeamRules().find(r => r.id === toolboxPlanId);
    return row && { ...row, table: parseRuleTable(row.content) };
  }
  function libraryRules() {
    return visibleTeamRules().filter(r => r.id !== toolboxPlanId);
  }
  function visibleTeamRules() {
    const merged = state.vpnGuides.some(r => r.id === 'rule-odm-mail-sop' &&
      r.files?.some(f => f.path === 'files/tf-ai-local-mail-sop.md'));
    const rules = state.teamRules.filter(r => !(merged && r.category === 'AI' &&
      r.title === 'AI 控制本地邮箱 SOP 与 Skill 模板' && r.files?.length === 1 &&
      r.files[0].path === 'files/tf-ai-local-mail-sop.md'));
    return [...state.vpnGuides, ...rules.map(rule =>
      rule.id === 'rule-cudy-ai-tools' && rule.category === '常用链接' ? { ...rule, category: 'AI' } : rule
    )];
  }

  const vpnGuidesURL = `https://api.github.com/repos/${OWNER}/${DATA_REPO}/contents/${VPN_GUIDES_PATH}`;

  async function readVpnGuides(silent = false) {
    const opts = { cache: 'no-store', signal: AbortSignal.timeout(15000) };
    if (silent && state.vpnGuidesSha) opts.sha = state.vpnGuidesSha;
    const result = await ghApi(vpnGuidesURL + '?ref=main', opts);
    if (result.status === 404) return { teamRules: [], sha: '' };
    if (!result.ok) throw new Error('暂时无法读取 VPN 资料');
    if (silent && result.data?.unchanged && result.data.sha === state.vpnGuidesSha) {
      return { unchanged: true, teamRules: state.vpnGuides, sha: state.vpnGuidesSha };
    }
    const document = JSON.parse(b64ToUtf8(result.data.content || ''));
    if (!Array.isArray(document.teamRules)) throw new Error('VPN 资料格式不正确');
    return { teamRules: document.teamRules, sha: result.data.sha };
  }

  async function saveVpnGuide(id, changes) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { teamRules, sha } = await readVpnGuides();
      if (!teamRules.some(row => row.id === id)) throw new Error('这条资料已被移除，请刷新');
      const next = changes ? teamRules.map(row => row.id === id ? { ...row, ...changes } : row)
        : teamRules.filter(row => row.id !== id);
      const result = await ghApi(vpnGuidesURL, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branch: 'main', sha, message: changes ? 'Update VPN resource' : 'Remove VPN resource',
          content: utf8ToB64(JSON.stringify({ teamRules: next }, null, 2) + '\n'),
        }),
      });
      if ([409, 422].includes(result.status)) continue;
      if (!result.ok) throw new Error(result.data.message || 'VPN 资料保存失败');
      guideVersion++;
      state.vpnGuides = next;
      state.vpnGuidesSha = result.data?.content?.sha || '';
      saveDataSnapshot();
      render();
      return true;
    }
    throw new Error('其他成员刚更新了 VPN 资料，请刷新后重试');
  }

  let guideRequest, guideVersion = 0, lastSync = 0;
  function refreshGuides(silent = false) {
    const token = state.token, version = ++guideVersion;
    guideRequest = readVpnGuides(silent).then(result => {
      if (version !== guideVersion || token !== state.token) return;
      if (result.unchanged) return;
      state.vpnGuides = result.teamRules;
      state.vpnGuidesSha = result.sha || '';
      saveDataSnapshot();
      if (!state.busy && (state.tab === 'home' || state.tab === 'rules')) render();
      else modalEl.dispatchEvent(new Event('team-data-updated'));
    }).catch(() => {});
  }
  async function loadData(silent = false, { skipRender = false } = {}) {
    if (!state.token) return;
    const session = state.token;
    if (state.tab === 'meetings' || document.getElementById('teamSearchInput')) void loadMeetings();
    state.busy = true;
    if (!silent && !skipRender) render();
    let unchanged = false;
    try {
      const url = `https://api.github.com/repos/${OWNER}/${DATA_REPO}/contents/${DATA_PATH}?ref=main`;
      let parsed, sha;
      let useShaHint = Boolean(silent && state.loaded && state.sha && !state.syncError);
      for (let attempt = 0; attempt < 3; attempt++) {
        if (session !== state.token) return;
        try {
          const reqOpts = {cache:'no-store', signal:AbortSignal.timeout(15000)};
          if (useShaHint && state.sha) reqOpts.sha = state.sha;
          const request = ghApi(url, reqOpts);
          if (!attempt) {
            refreshGuides(Boolean(silent && state.vpnGuidesSha));
            void loadGuestFeedbacks();
          }
          const read = async promise => {
            const {ok, status, data} = await promise;
            if (!ok) throw Object.assign(new Error(data.message || '读取团队资料失败'), {status});
            return data;
          };
          const data = await read(request);
          if (silent && state.loaded && data?.sha && data.sha === state.sha && !state.syncError) {
            sha = data.sha;
            unchanged = true;
            break;
          }
          if (data?.unchanged && !state.loaded) {
            useShaHint = false;
            continue;
          }
          let b64 = data?.content;
          if (!b64 && data?.git_url) b64 = (await read(ghApi(data.git_url, {signal:AbortSignal.timeout(15000)})))?.content;
          if (!b64 || !data?.sha) throw new SyntaxError();
          parsed = JSON.parse(b64ToUtf8(b64));
          if (!Array.isArray(parsed?.odmCustomers) || !Array.isArray(parsed.teamRules)) throw new SyntaxError();
          sha = data.sha;
          break;
        } catch (error) {
          if (session !== state.token) return;
          const incomplete = ['SyntaxError','InvalidCharacterError'].includes(error.name);
          const timeout = ['TimeoutError','AbortError'].includes(error.name);
          const network = error.name === 'TypeError';
          if (attempt < 2 && (incomplete || timeout || network || error.status >= 500)) {
            useShaHint = false;
            await new Promise(resolve => setTimeout(resolve, 600 * (attempt + 1)));
            continue;
          }
          throw new Error(incomplete ? '收到的团队资料不完整' : timeout ? '读取团队资料超时' :
            network ? '无法连接团队服务' : error.status ? '团队资料读取失败（' + error.status + '）' : '未能读取团队资料');
        }
      }
      if (session !== state.token) return;
      state.syncError = '';
      lastSync = Date.now();
      if (unchanged) return true;
      state.sha = sha;
      state.customers = Array.isArray(parsed.customers) ? parsed.customers : [];
      state.odmCustomers = Array.isArray(parsed.odmCustomers) ? parsed.odmCustomers : [];
      state.catalogNotes = (parsed.catalogNotes && typeof parsed.catalogNotes === 'object' && !Array.isArray(parsed.catalogNotes)) ? parsed.catalogNotes : {};
      state.teamRules = Array.isArray(parsed.teamRules) ? parsed.teamRules : [];
      state.teamDiscussions = Array.isArray(parsed.teamDiscussions) ? parsed.teamDiscussions : [];
      state.updatedAt = parsed.updatedAt || '';
      state.loaded = true;
      saveDataSnapshot();
      return true;
    } catch (e) {
      if (session !== state.token) return;
      state.syncError = e.message || '读取团队资料失败';
      if (!silent) toast(state.syncError);
    } finally {
      if (session === state.token) {
        state.busy = false;
        if (!unchanged && !skipRender) render();
      }
    }
  }

  async function persist(patchOrUpdater, note = 'Update Cudy workspace data', attempt = 0) {
    state.busy = true;
    render();
    try {
      const patch = typeof patchOrUpdater === 'function'
        ? patchOrUpdater({ customers: state.customers, odmCustomers: state.odmCustomers, catalogNotes: state.catalogNotes, teamRules: state.teamRules, teamDiscussions: state.teamDiscussions })
        : patchOrUpdater;
      const nextDoc = {
        odmCustomers: patch.odmCustomers ?? state.odmCustomers,
        catalogNotes: patch.catalogNotes ?? state.catalogNotes,
        teamRules: patch.teamRules ?? state.teamRules,
        teamDiscussions: patch.teamDiscussions ?? state.teamDiscussions,
        updatedAt: new Date().toISOString(),
      };
      const url = `https://api.github.com/repos/${OWNER}/${DATA_REPO}/contents/${DATA_PATH}`;
      const commitMsg = state.editor ? `[${state.editor}] ${note}` : note;
      const { status, ok, data } = await ghApi(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: commitMsg,
          content: utf8ToB64(JSON.stringify(nextDoc)),
          sha: state.sha || undefined,
          branch: 'main',
        }),
      });
      if ((status === 409 || status === 422) && attempt < 3) {
        await loadData(true);
        return await persist(patchOrUpdater, note, attempt + 1);
      }
      if (!ok) throw new Error(data.message || `保存失败 (HTTP ${status})`);
      state.sha = data.content?.sha || state.sha;
      state.odmCustomers = nextDoc.odmCustomers;
      state.catalogNotes = nextDoc.catalogNotes;
      state.teamRules = nextDoc.teamRules;
      state.teamDiscussions = nextDoc.teamDiscussions;
      state.updatedAt = nextDoc.updatedAt;
      saveDataSnapshot();
      toast('已保存至私有云端');
      return true;
    } catch (e) {
      toast(e.message || '保存失败');
      return false;
    } finally {
      state.busy = false;
      render();
    }
  }

  function arrayBufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }

  const TEAM_FILE_MAX = 128 * 1024 * 1024;
  const TEAM_FILE_PART = 8 * 1024 * 1024;
  const pendingTeamUploads = new WeakMap();
  const teamPartPath = (path, index) => `${path}.part-${index + 1}`;

  async function putTeamFilePart(path, bytes, name) {
    const url = `https://api.github.com/repos/${OWNER}/${DATA_REPO}/contents/${path}`;
    const msg = `${state.editor ? `[${state.editor}] ` : ''}Upload file: ${name}`;
    const content = arrayBufToB64(bytes);
    for (let attempt = 0; attempt < 3; attempt++) {
      let result;
      try {
        result = await ghApi(url, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: msg, content, branch: 'main' }),
        });
      } catch (error) {
        const retriable = error instanceof TypeError || error?.name === 'TimeoutError' || error?.name === 'AbortError';
        if (attempt === 2 || !retriable) throw error;
      }
      if (result?.ok) return;
      if (result && ![409, 422, 502, 503, 504].includes(result.status)) {
        throw new Error(result.data.message || `上传「${name}」失败`);
      }
      const stored = await ghApi(url + '?ref=main', { cache: 'no-store' }).catch(() => null);
      if (stored?.ok) {
        // A retry can see the successful first write after its response was lost.
        const header = new TextEncoder().encode(`blob ${bytes.byteLength}\0`);
        const shaBuffer = await new Blob([header, bytes]).arrayBuffer();
        const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-1', shaBuffer))]
          .map(byte => byte.toString(16).padStart(2, '0')).join('');
        if (stored.data.sha === hash) return;
        throw new Error(`「${name}」的附件内容发生冲突，请重新选择文件`);
      }
      if (attempt === 2) throw new Error(result?.data.message || `上传「${name}」失败，请重试`);
    }
  }

  async function uploadTeamFile(file, progress = () => {}) {
    if (!file) throw new Error('未选择文件');
    if (file.size > TEAM_FILE_MAX) throw new Error(`「${file.name}」超过 128 MB 上限`);
    let task = pendingTeamUploads.get(file);
    if (!task) {
      const id = uid('tf');
      const ext = (file.name.match(/\.([a-zA-Z0-9]{1,10})$/)?.[1] || '').toLowerCase();
      const safeStem = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36) || 'doc';
      const path = `files/${id}-${safeStem}${ext ? '.' + ext : ''}`;
      const parts = Math.max(1, Math.ceil(file.size / TEAM_FILE_PART));
      task = {parts, next:0, meta:{id, path, ...(parts > 1 ? {parts} : {}),
        name:file.name.slice(0, 160), size:file.size, mime:file.type || '',
        uploadedBy:state.editor || '团队成员', uploadedAt:workDate.format(new Date())}};
      pendingTeamUploads.set(file, task);
    }
    while (task.next < task.parts) {
      const index = task.next;
      progress(index + 1, task.parts);
      const path = task.parts > 1 ? teamPartPath(task.meta.path, index) : task.meta.path;
      const bytes = await file.slice(index * TEAM_FILE_PART, (index + 1) * TEAM_FILE_PART).arrayBuffer();
      await putTeamFilePart(path, bytes, file.name);
      task.next++;
    }
    return task.meta;
  }

  async function fetchTeamFileBytes(path) {
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const url = `https://api.github.com/repos/${OWNER}/${DATA_REPO}/contents/${encodedPath}?ref=main`;
    const { ok, data } = await ghApi(url, { cache: 'no-store' });
    if (!ok) throw new Error(data.message || '读取文件失败');
    let b64 = data.content || '';
    if (!b64 && data.git_url) {
      const blobRes = await ghApi(data.git_url, { cache: 'no-store' });
      if (!blobRes.ok) throw new Error(blobRes.data?.message || '读取大文件失败');
      b64 = blobRes.data?.content || '';
    }
    return b64ToBytes(b64);
  }

  async function fetchTeamFileBlob(path, mime = '', name = '', parts = 1, size, onProgress = null) {
    const chunks = [];
    if (!Number.isInteger(parts) || parts < 1 || parts > Math.ceil(TEAM_FILE_MAX / TEAM_FILE_PART)) {
      throw new Error('附件分片信息无效');
    }
    for (let i = 0; i < parts; i++) {
      if (onProgress && parts > 1) onProgress(i + 1, parts);
      chunks.push(await fetchTeamFileBytes(parts > 1 ? teamPartPath(path, i) : path));
    }
    if (parts > 1 && chunks.reduce((total, bytes) => total + bytes.byteLength, 0) !== size) {
      throw new Error('附件未下载完整，请重试');
    }
    const guessMime = mime || (
      /\.pdf$/i.test(name) ? 'application/pdf' :
      /\.png$/i.test(name) ? 'image/png' :
      /\.jpe?g$/i.test(name) ? 'image/jpeg' :
      /\.webp$/i.test(name) ? 'image/webp' :
      /\.(txt|md|csv|json)$/i.test(name) ? 'text/plain;charset=utf-8' :
      'application/octet-stream'
    );
    return new Blob(chunks, { type: guessMime });
  }

  let teamPreviewUrl = null;
  function clearTeamPreviewUrl() {
    if (teamPreviewUrl) { URL.revokeObjectURL(teamPreviewUrl); teamPreviewUrl = null; }
  }

  function renderTeamFileChips(files) {
    if (!Array.isArray(files) || !files.length) return '';
    return `<div class="team-files">${files.map(f => {
      const args = [f.path, f.name, f.mime || '', f.parts || 1, f.size ?? null].map(value => esc(JSON.stringify(value))).join(',');
      const binary = /\.(apk|zip|dmg|pkg|exe|msi|deb|rpm)$/i.test(f.name);
      const open = binary ? 'downloadTeamFile' : 'previewTeamFile';
      return `<span class="team-file-chip">
        <button type="button" class="team-file-open" onclick="CudyApp.${open}(${args})" title="${binary ? '下载' : '在线预览'} ${esc(f.name)}">📎 <b>${esc(f.name)}</b>${f.size ? `<small>${fmtSize(f.size)}</small>` : ''}</button>
        <button type="button" class="team-file-dl" onclick="CudyApp.downloadTeamFile(${args})" title="下载文件">↓</button>
      </span>`;
    }).join('')}</div>`;
  }

  const workDate = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Asia/Shanghai' });

  function recentDate(history) {
    return (history || []).reduce((a, b) => (b.date > a ? b.date : a), '');
  }

  const SNAP_KEY_PREFIX = 'cudy_data_snap_v1_';
  function saveDataSnapshot() {
    if (!state.token || state.guest || !state.editor || !state.loaded || !state.sha) return;
    try {
      sessionStorage.setItem(SNAP_KEY_PREFIX + state.editor.toLowerCase(), JSON.stringify({
        sha: state.sha,
        updatedAt: state.updatedAt || '',
        customers: state.customers,
        odmCustomers: state.odmCustomers,
        catalogNotes: state.catalogNotes,
        teamRules: state.teamRules,
        vpnGuides: state.vpnGuides,
        vpnGuidesSha: state.vpnGuidesSha || '',
        teamDiscussions: state.teamDiscussions,
        guestFeedbacks: state.guestFeedbacks,
      }));
    } catch {}
  }
  function loadDataSnapshot(name) {
    if (!name) return false;
    try {
      const raw = sessionStorage.getItem(SNAP_KEY_PREFIX + String(name).toLowerCase());
      if (!raw) return false;
      const snap = JSON.parse(raw);
      if (!snap?.sha || !Array.isArray(snap.odmCustomers) || !Array.isArray(snap.teamRules)) return false;
      state.sha = snap.sha;
      state.updatedAt = snap.updatedAt || '';
      state.customers = Array.isArray(snap.customers) ? snap.customers : [];
      state.odmCustomers = snap.odmCustomers;
      state.catalogNotes = (snap.catalogNotes && typeof snap.catalogNotes === 'object' && !Array.isArray(snap.catalogNotes)) ? snap.catalogNotes : {};
      state.teamRules = snap.teamRules;
      state.vpnGuides = Array.isArray(snap.vpnGuides) ? snap.vpnGuides : [];
      state.vpnGuidesSha = typeof snap.vpnGuidesSha === 'string' ? snap.vpnGuidesSha : '';
      state.teamDiscussions = Array.isArray(snap.teamDiscussions) ? snap.teamDiscussions : [];
      state.guestFeedbacks = Array.isArray(snap.guestFeedbacks) ? snap.guestFeedbacks : [];
      state.loaded = true;
      return true;
    } catch { return false; }
  }
  function clearDataSnapshots() {
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(SNAP_KEY_PREFIX)) sessionStorage.removeItem(k);
      }
    } catch {}
  }

  function enterAccount(name,token,remoteTheme='',{ deferRender = false } = {}){
    state.editor=name;state.guest=false;state.token=token;state.tab='home';
    notifLimit = 30;
    checkReleases();
    document.documentElement.dataset.role = name === 'Louie' ? 'admin' : 'member';
    let cached = '';
    try { cached = localStorage.getItem(themeCacheKey(name)) || ''; } catch {}
    if (name === 'Louie') {
      let goldMigrated = false;
      try { goldMigrated = localStorage.getItem('cudy_admin_gold_v1') === '1'; } catch {}
      if (!goldMigrated) {
        try { localStorage.setItem('cudy_admin_gold_v1', '1'); } catch {}
        applyTheme('gold', { persistRemote: true });
      } else {
        applyTheme(remoteTheme || cached || 'gold');
      }
    } else {
      applyTheme(remoteTheme || cached || 'blue');
    }
    const hydrated = loadDataSnapshot(name);
    return loadData(deferRender || hydrated, { skipRender: deferRender });
  }
  function enterGuest(guestName=''){
      delete document.documentElement.dataset.role;
      delete document.documentElement.dataset.theme;
      state.guest=true;state.guestName=String(guestName||'').trim().slice(0,24);state.tab='home';state.query='';state.catOnlyNoted=false;state.catOnly3D=false;
  }
  function renderLogin(){
    window.ODMMember.login(appEl,enterAccount,name=>{enterGuest(name);render()});
  }

  function renderMailAttachments(customerId, mail) {
    const files = Array.isArray(mail.attachments) ? mail.attachments.filter(file => file?.fileId && file?.name) : [];
    if (!files.length) return '';
    return `<div class="mail-attachments">
      <span class="muted">邮件附件 · ${files.length} 份</span>
      <div class="actions">${files.map(file => `<button type="button" class="ghost-btn"
        data-customer="${esc(customerId)}" data-mail="${esc(mail.id)}" data-file="${esc(file.fileId)}"
        onclick="CudyApp.downloadMailAttachment(this)">下载 ${esc(file.name)}</button>`).join('')}</div>
    </div>`;
  }

  function renderCustomerDetail(c) {
    const history = (c.history || []).slice().reverse().sort((a, b) => b.date.localeCompare(a.date));
    const facts = [['年营收', c.revenue || '待核查'], ['体量 · 人数', c.scale || '待核查'], ['海关数据', c.customs || '待核查']];
    const metaItems = [
      c.country ? esc(c.country) : '',
      c.contact ? esc(c.contact) : '',
      c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '',
      safeHttpUrl(c.website) ? `<a href="${esc(safeHttpUrl(c.website))}" target="_blank" rel="noopener noreferrer">${esc(c.website.replace(/^https?:\/\//, '').replace(/\/$/, ''))} ↗</a>` : ''
    ].filter(Boolean).join('<span class="dot-sep">·</span>');
    return `
      <div class="toolbar">
        <button type="button" onclick="CudyApp.openCustomer('')">← 返回列表</button>
        <div class="actions">
          <button type="button" onclick="CudyApp.editCustomer(${esc(JSON.stringify(c.id))})">编辑资料</button>
          <button type="button" class="primary" onclick="CudyApp.editContact(${esc(JSON.stringify(c.id))})">＋ 记录沟通</button>
        </div>
      </div>
      <section class="card profile-card">
        <div class="profile-head">
          <div>
            <h2>${esc(c.name)}</h2>
            ${metaItems ? `<div class="meta-line">${metaItems}</div>` : ''}
          </div>
          <span class="stage-badge ${stageTone(c.stage)}">${esc(c.stage)}</span>
        </div>
        <table class="kv-table"><tbody>
          ${facts.map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}
          <tr><th>匹配样机</th><td>${renderMatchedModels(c.matchedModels)}</td></tr>
          <tr><th>下一步跟进</th><td><p class="prose">${esc(c.nextStep || '待安排')}</p>${c.followUp ? `<div class="followup-line">计划跟进：${esc(c.followUp)}</div>` : ''}</td></tr>
          <tr><th>客户背景</th><td><div class="bg-stack">${formatBgBlocks(c.background)}</div></td></tr>
        </tbody></table>
      </section>
      <section class="comm-section">
        <div class="comm-head"><h2>沟通记录 <small>${history.length} 条</small></h2></div>
        ${history.map((h, i) => `
          <details class="card comm-card">
            <summary>
              <div class="comm-summary"><span class="kind-pill ${h.kind === '我方回复' ? 'is-out' : 'is-in'}">${esc(h.kind)}</span><b>${esc(h.subject)}</b></div>
              <time class="muted" style="font-size:12px">${esc(h.date)}</time>
            </summary>
            <div class="comm-body">
              ${h.questions ? renderQuestionsBlock(h.questions) : ''}
              ${h.summary ? `<div class="comm-lead">${linkify(h.summary).replace(/\n/g, '<br>')}</div>` : ''}
              ${h.body ? `<details class="mail-fold"><summary>查看邮件正文（双语对照）</summary>${formatRichMail(h.body)}</details>` : ''}
              ${renderMailAttachments(c.id, h)}
              <div class="actions"><button type="button" class="ghost-btn" onclick="CudyApp.editContact(${esc(JSON.stringify(c.id))},${esc(JSON.stringify(h.id))})">编辑记录</button></div>
            </div>
          </details>`).join('') || '<div class="card empty">暂无沟通记录。</div>'}
      </section>`;
  }

  function renderCustomersTab() {
    const selected = state.customerId ? state.customers.find(x => x.id === state.customerId) : null;
    if (selected) return renderCustomerDetail(selected);
    const all = state.customers;
    const firstDate = hist => (hist || []).reduce((e, h) => h.date && (!e || h.date < e) ? h.date : e, '');
    const withDate = all.map(c => ({ c, first: firstDate(c.history), recent: recentDate(c.history) }));
    const term = state.query.trim().toLowerCase();
    const countries = [...new Set(all.map(c => c.country).filter(Boolean))];
    const rows = withDate.filter(({ c }) =>
      (state.custCountry === 'all' || c.country === state.custCountry) &&
      (state.custStage === 'all' || c.stage === state.custStage) &&
      (!term || [c.name, c.country, c.contact, c.email, c.matchedModels, c.revenue, c.scale, c.customs, c.background, c.stage, c.nextStep].filter(Boolean).join('\n').toLowerCase().includes(term))
    ).sort((a, b) => {
      if (state.custSort === 'recent_desc') return b.recent.localeCompare(a.recent) || a.c.name.localeCompare(b.c.name);
      if (state.custSort === 'recent_asc') return (a.recent || '9999-99-99').localeCompare(b.recent || '9999-99-99') || a.c.name.localeCompare(b.c.name);
      if (state.custSort === 'country_asc') return (a.c.country || 'zzz').localeCompare(b.c.country || 'zzz', 'zh-Hans-CN') || b.first.localeCompare(a.first);
      if (state.custSort === 'name_asc') return a.c.name.localeCompare(b.c.name);
      if (state.custSort === 'followup_asc') return (a.c.followUp || '9999-99-99').localeCompare(b.c.followUp || '9999-99-99') || b.first.localeCompare(a.first);
      return b.first.localeCompare(a.first) || a.c.name.localeCompare(b.c.name);
    });
    const countryOpts = `<option value="all" ${state.custCountry === 'all' ? 'selected' : ''}>全部地区 (${all.length})</option>` +
      countries.map(ct => `<option value="${esc(ct)}" ${state.custCountry === ct ? 'selected' : ''}>${esc(ct)} (${all.filter(c => c.country === ct).length})</option>`).join('');
    const sortOpts = `<option value="first_desc" ${state.custSort === 'first_desc' ? 'selected' : ''}>默认（首封邮件时间）</option>` +
      `<option value="recent_desc" ${state.custSort === 'recent_desc' ? 'selected' : ''}>最新回复时间 · 降序</option>` +
      `<option value="recent_asc" ${state.custSort === 'recent_asc' ? 'selected' : ''}>最新回复时间 · 升序</option>` +
      `<option value="country_asc" ${state.custSort === 'country_asc' ? 'selected' : ''}>按地区排序</option>` +
      `<option value="name_asc" ${state.custSort === 'name_asc' ? 'selected' : ''}>按公司名 A–Z</option>` +
      `<option value="followup_asc" ${state.custSort === 'followup_asc' ? 'selected' : ''}>有计划跟进优先</option>`;
    const hasFilter = state.custCountry !== 'all' || state.custStage !== 'all' || state.custSort !== 'first_desc' || Boolean(term);
    const stageSeg = `<button type="button" class="seg-btn ${state.custStage === 'all' ? 'is-active' : ''}" onclick="CudyApp.custFilter('stage','all')">全部 ${all.length}</button>` +
      STAGES.map(st => { const n = all.filter(c => c.stage === st).length; return n || state.custStage === st ? `<button type="button" class="seg-btn ${state.custStage === st ? 'is-active' : ''}" onclick="CudyApp.custFilter('stage','${st}')"><span class="seg-dot ${stageTone(st)}"></span>${st} ${n}</button>` : ''; }).join('');
    const cell = (c, field, raw, disp, multiline = false, cls = '') =>
      `<td class="editable-cell ${cls}" title="${esc(raw ? raw + '\n（点击直接编辑）' : '点击直接编辑')}" onclick="event.stopPropagation();CudyApp.inlineEdit('customer',${esc(JSON.stringify(c.id))},${esc(JSON.stringify(field))},this,${multiline})">${disp}</td>`;
    const useRecentDate = state.custSort === 'recent_desc' || state.custSort === 'recent_asc';
    return `
      <div class="filter-bar">
        <div class="search-box"><input type="search" id="searchInput" placeholder="搜索客户公司、国家、联系人、邮箱、背景…" value="${esc(state.query)}"></div>
        <select class="filter-select" aria-label="按地区筛选" onchange="CudyApp.custFilter('country',this.value)">${countryOpts}</select>
        <select class="filter-select" aria-label="排序方式" onchange="CudyApp.custFilter('sort',this.value)">${sortOpts}</select>
        <div class="seg-group" role="group" aria-label="按阶段筛选">${stageSeg}</div>
        ${hasFilter ? `<button type="button" class="ghost-btn" onclick="CudyApp.custFilter('reset')">重置</button>` : ''}
        <div class="filter-spacer"></div>
        <div class="actions">
          <button type="button" onclick="CudyApp.openDueDiligence()">🔍 客户背调 SOP</button>
          <button type="button" onclick="CudyApp.refresh()">刷新</button>
          <button type="button" class="primary" onclick="CudyApp.editCustomer('')">＋ 新增客户</button>
        </div>
      </div>
      ${rows.length ? `<div class="card table-wrap"><table class="crm-table inquiry-table">
        <colgroup><col style="width:25%"><col style="width:8%"><col style="width:21%"><col style="width:12%"><col style="width:11%"><col style="width:9%"><col style="width:9%"><col style="width:5%"></colgroup>
        <thead><tr><th>客户公司</th><th>地区</th><th>匹配样机</th><th>年营收</th><th>人数 / 体量</th><th>海关</th><th>阶段 / 日期</th><th aria-label="操作"></th></tr></thead>
        <tbody>${rows.map(({ c, first, recent }) => { const cm = shortCustoms(c.customs); const shownDate = useRecentDate ? recent : first; return `<tr>
          <td style="cursor:pointer" title="点击查看完整档案、联系人与邮件" onclick="CudyApp.openCustomer(${esc(JSON.stringify(c.id))})"><b>${esc(c.name)}</b>${c.website ? `<small>${esc(c.website.replace(/^https?:\/\//, '').replace(/\/$/, '').slice(0, 38))}</small>` : ''}</td>
          ${cell(c, 'country', c.country, `<span class="col-nowrap">${esc(c.country || '—')}</span>`, false, 'col-nowrap')}
          ${cell(c, 'matchedModels', c.matchedModels, shortModelChips(c.matchedModels), true)}
          ${cell(c, 'revenue', c.revenue, `<span class="compact-val">${esc(shortRevenue(c.revenue))}</span>`, true)}
          ${cell(c, 'scale', c.scale, `<span class="compact-val">${esc(shortScale(c.scale))}</span>`, true)}
          ${cell(c, 'customs', c.customs, `<span class="customs-tag ${cm.tone}">${esc(cm.label)}</span>`, true, 'col-nowrap')}
          <td class="col-nowrap editable-cell" title="${esc('点击切换阶段' + (first && recent && first !== recent ? `\n首封 ${first} · 最新 ${recent}` : ''))}" onclick="event.stopPropagation();CudyApp.inlineSelect('customer',${esc(JSON.stringify(c.id))},'stage',this)"><span class="stage-badge ${stageTone(c.stage)}">${esc(c.stage)}</span>${shownDate ? `<small class="date-line">${shownDate}</small>` : ''}${c.followUp ? `<small class="date-line">跟进 ${c.followUp}</small>` : ''}</td>
          <td class="col-nowrap col-act"><button type="button" class="row-act-btn" title="弹窗编辑或删除" onclick="event.stopPropagation();CudyApp.editCustomer(${esc(JSON.stringify(c.id))})">⋯</button></td>
        </tr>`; }).join('')}</tbody>
      </table></div>` : `<div class="card empty">${state.loaded ? '当前筛选条件下没有匹配的客户记录。' : '正在加载客户数据…'}</div>`}`;
  }

  function renderOdmTab() {
    const all = state.odmCustomers;
    const term = state.query.trim().toLowerCase();
    const regions = [...new Set([...all.map(r => odmRegionName(r.region)), ...ODM_GLOBAL_REGIONS])];
    const filtered = all.filter(r =>
      (state.odmRegion === 'all' || odmRegionName(r.region) === state.odmRegion) &&
      (state.odmStatus === 'all' || r.status === state.odmStatus) &&
      (state.odmOwner === 'all' || (state.odmOwner === '_none' ? !parseOwners(r.owner).length : parseOwners(r.owner).includes(state.odmOwner))) &&
      (!term || Object.values(r).filter(Boolean).join('\n').toLowerCase().includes(term))
    );
    const segButtons = `<button type="button" class="seg-btn ${state.odmStatus === 'all' ? 'is-active' : ''}" onclick="CudyApp.odmFilter('status','all')">全部 ${all.length}</button>` +
      ODM_STATUSES.map(st => `<button type="button" class="seg-btn ${state.odmStatus === st ? 'is-active' : ''}" onclick="CudyApp.odmFilter('status','${st}')"><span class="seg-dot d-${st}"></span>${st} ${all.filter(r => r.status === st).length}</button>`).join('');
    const regionOpts = `<option value="all" ${state.odmRegion === 'all' ? 'selected' : ''}>全部大区 (${all.length})</option>` +
      regions.map(rg => `<option value="${esc(rg)}" ${state.odmRegion === rg ? 'selected' : ''}>${esc(rg)} (${all.filter(r => odmRegionName(r.region) === rg).length})</option>`).join('');
    const unassignedCnt = all.filter(r => !parseOwners(r.owner).length).length;
    const ownerOpts = `<option value="all" ${state.odmOwner === 'all' ? 'selected' : ''}>全部负责人 (${all.length})</option>` +
      ODM_OWNERS.map(o => `<option value="${esc(o)}" ${state.odmOwner === o ? 'selected' : ''}>${esc(o)} (${all.filter(r => parseOwners(r.owner).includes(o)).length})</option>`).join('') +
      `<option value="_none" ${state.odmOwner === '_none' ? 'selected' : ''}>未分配 (${unassignedCnt})</option>`;
    const byRegion = new Map();
    for (const r of filtered) {
      const rg = r.region || '其他';
      if (!byRegion.has(rg)) byRegion.set(rg, []);
      byRegion.get(rg).push(r);
    }
    const cols = '<colgroup><col style="width:5%"><col style="width:4%"><col style="width:8%"><col style="width:6.5%"><col style="width:5.5%"><col style="width:6%"><col style="width:8%"><col style="width:8%"><col style="width:7%"><col style="width:4.5%"><col style="width:5.5%"><col style="width:4%"><col style="width:4.5%"><col style="width:5%"><col style="width:13%"><col style="width:5.5%"></colgroup>';
    const cell = (r, field, val, multiline = false, cls = '', bold = false, full = false) =>
      `<td class="editable-cell ${cls}" title="点击直接编辑" onclick="event.stopPropagation();CudyApp.inlineEdit('odm',${esc(JSON.stringify(r.id))},${esc(JSON.stringify(field))},this,${multiline})">${full ? `<div class="note-full">${esc(val || '—')}</div>` : multiline ? `<div class="clamp-3">${esc(val || '—')}</div>` : (bold ? `<b>${esc(val || '—')}</b>` : esc(val || '—'))}</td>`;
    const ownerBadge = v => {
      const arr = parseOwners(v);
      return arr.length ? `<div class="owner-pills">${arr.map(o => `<span class="owner-pill own-${esc(o.toLowerCase())}">${esc(o)}</span>`).join('')}</div>` : '<span class="muted">—</span>';
    };
    const groups = [...byRegion.entries()].map(([rg, rows]) => `
      <section>
        <div class="odm-region-head"><h2 class="odm-region-title">${esc(rg)} <small>${rows.length} 家</small></h2><button type="button" class="ghost-btn" onclick="CudyApp.editOdm('',${esc(JSON.stringify(rg))})">＋ 新增到${esc(rg)}</button></div>
        <div class="card table-wrap"><table class="crm-table odm-table">${cols}
          <thead><tr><th>国家/地区</th><th>类型</th><th>客户</th><th>负责人</th><th>合作状态</th><th>项目进展</th><th>产品/方向</th><th>合作型号</th><th>后续机会</th><th>订单总量</th><th>26年出货</th><th>潜力</th><th>联系人</th><th>联系方式</th><th>备注</th><th></th></tr></thead>
          <tbody>${rows.map(r => `<tr id="team-odm-${esc(r.id)}">
            ${cell(r, 'country', r.country, false, '', true)}
            ${cell(r, 'type', r.type, false)}
            ${cell(r, 'name', r.name, false, '', true)}
            <td class="editable-cell" title="点击多选负责人" onclick="event.stopPropagation();CudyApp.inlineOwners(${esc(JSON.stringify(r.id))},this)">${ownerBadge(r.owner)}</td>
            <td class="editable-cell" title="点击切换状态" onclick="event.stopPropagation();CudyApp.inlineSelect('odm',${esc(JSON.stringify(r.id))},'status',this)"><span class="odm-badge st-${esc(r.status)}">${esc(r.status)}</span></td>
            ${cell(r, 'progress', r.progress, true)}
            ${cell(r, 'product', r.product, true)}
            ${cell(r, 'models', r.models, true)}
            ${cell(r, 'opportunity', r.opportunity, true)}
            ${cell(r, 'volume', r.volume, false)}
            ${cell(r, 'shipment26', r.shipment26, false)}
            ${cell(r, 'potential', r.potential, false)}
            ${cell(r, 'contact', r.contact, false)}
            ${cell(r, 'contactInfo', r.contactInfo, false, 'odm-contact')}
            ${cell(r, 'note', r.note, true, '', false, true)}
            <td class="col-act"><button type="button" class="row-act-btn" title="弹窗编辑或删除" onclick="event.stopPropagation();CudyApp.editOdm(${esc(JSON.stringify(r.id))})">⋯</button></td>
          </tr>`).join('')}</tbody>
        </table></div>
      </section>`).join('');
    return `
      <div class="filter-bar">
        <div class="search-box"><input type="search" id="searchInput" placeholder="搜索 ODM 客户、负责人、国家、型号、备注…" value="${esc(state.query)}"></div>
        <select class="filter-select" aria-label="按大区筛选" onchange="CudyApp.odmFilter('region',this.value)">${regionOpts}</select>
        <select class="filter-select" aria-label="按负责人筛选" onchange="CudyApp.odmFilter('owner',this.value)">${ownerOpts}</select>
        <div class="seg-group" role="group" aria-label="按合作状态筛选">${segButtons}</div>
        <div class="filter-spacer"></div>
        <div class="actions">
          <button type="button" onclick="CudyApp.openDueDiligence()">🔍 客户背调 SOP</button>
          <button type="button" onclick="CudyApp.refresh()">刷新</button>
          <button type="button" class="primary" onclick="CudyApp.editOdm('')">＋ 新增</button>
        </div>
      </div>
      <div class="edit-hint"><span>提示：像表格一样直接点任意格子即可行内编辑（回车或点空白处自动保存）；点最右侧「⋯」可全字段编辑或删除。</span><span>当前显示 ${filtered.length} / ${all.length} 家</span></div>
      ${groups || `<div class="card empty">${state.loaded ? '没有匹配的 ODM 客户。' : '正在加载 ODM 数据…'}</div>`}`;
  }

  let catalogRequest;
  function ensureCatalogLoaded() {
    if (state.catData) return Promise.resolve();
    if (!state.catLoading) catalogRequest = loadCatalog();
    return catalogRequest;
  }
  async function loadCatalog() {
    state.catLoading = true;
    state.catError = '';
    try {
      const r = await fetch('./cudy-catalog.json?v=32', { cache: 'force-cache', signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`产品规格库加载失败（HTTP ${r.status}）`);
      const d = await r.json();
      if (!Array.isArray(d?.products)) throw new Error('产品规格库格式无效');
      for (const p of d.products) {
        p._search = [
          p.model, p.id, p.title, p.type, p.cat, p.cpu, p.ram, p.flash,
          p.wifiGen, p.wifiSpeeds, p.cellular, p.cellBands, p.ports, p.antennas, p.poeBudget, p.range, p.ipRating, p.opTemp, p.install, p.certs,
          ...(p.catSpecs || []), ...(p.tags || []), ...(p.features || []),
          ...(p.specs || []).filter(s => !/compatib|recommend/i.test(s.s || '')).flatMap(s => s.rows.filter(([k]) => !/compatible\s*product|recommended\s*(?:router|model|product)/i.test(k || '')).map(([k, v]) => `${k} ${v}`)),
        ].join(' ').toLowerCase();
      }
      state.catData = d;
    } catch (e) {
      state.catError = e?.message || '产品规格库暂未加载';
    } finally {
      state.catLoading = false;
      if (state.tab === 'catalog' || state.tab === 'home') render();
    }
  }

  const openWrtFilogicDts='https://github.com/openwrt/openwrt/blob/main/target/linux/mediatek/dts/';
  const openWrtFilogicBoot='https://github.com/openwrt/openwrt/blob/main/package/boot/uboot-mediatek/Makefile';
  const openWrtMT7621='https://github.com/openwrt/openwrt/blob/main/target/linux/ramips/image/mt7621.mk';
  const mtkChip=(part,source)=>[['主控','联发科 MediaTek (MTK) '+part,source]];
  const verifiedCatalogChips={
   'wr1500-1-0':[['主控','瑞昱 Realtek RTL8197','https://download.axilogi.com/Cudy/Datasheet/WR1500.pdf#page=4']],
   'm3000-1-0':[
    ...mtkChip('MT7981BA / Filogic 820','https://media.ksp.co.il/itnv8gd3fp58fbecxd7wk.pdf#page=2'),
    ['Wi-Fi 芯片','联发科 MediaTek MT7976CN','https://openwrt.org/toh/views/toh_gluon_supported?s%5B%5D=release'],
    ['2.5G 网口 PHY','瑞昱 Realtek RTL8221B','https://www.imcopex.shop/files/products/cudy-mesh-solution-m3000-3-pack-m3000-3-pack-oem-m3000-3-pack-ean-6971690793258_de.pdf#page=1']
   ],
   'm3000-2-0':mtkChip('MT7981 / Filogic',openWrtFilogicBoot),
   'wr3000-1-0':mtkChip('MT7981 / Filogic 820','https://www.cudy.com/en-us/blogs/news/introducing-next-gen-ax3000-wi-fi-6-with-new-chipset-and-incredibly-low-latency'),
   'wr3000e-1-0':mtkChip('MT7981 / Filogic',openWrtFilogicBoot),
   'wr3000h-1-0':mtkChip('MT7981 / Filogic','https://openwrt.org/toh/views/toh_gluon_supported?s%5B%5D=release'),
   'wr3000p-1-0':mtkChip('MT7981 / Filogic','https://openwrt.org/toh/views/toh_vpn_performance?s%5B%5D=vpn'),
   'wr3000s-1-0':mtkChip('MT7981 / Filogic',openWrtFilogicDts+'mt7981b-cudy-wr3000s-v1.dts'),
   'tr3000-1-0':mtkChip('MT7981 / Filogic',openWrtFilogicDts+'mt7981b-cudy-tr3000-v1.dts'),
   'wbr3000uax-1-0':mtkChip('MT7981 / Filogic',openWrtFilogicBoot),
   'lt300-3-0':mtkChip('MT7628','https://www.cudy.com/cdn/shop/files/LT300_V3.0_Datasheet.pdf?v=5810371924942027800#page=3'),
   'wr1300-1-0':mtkChip('MT7621',openWrtMT7621),
   'wr1300-2-0':mtkChip('MT7621',openWrtMT7621),
   'wr1300-3-0':mtkChip('MT7621',openWrtMT7621),
   'wr1300-4-0':mtkChip('MT7621',openWrtMT7621)
  };
  function catalogChipText(id,platformOnly=false){
   const chips=verifiedCatalogChips[id]||[];
   return chips.filter(([usage])=>!platformOnly||usage==='主控'||usage==='Wi-Fi 芯片').map(([usage,part])=>usage+' '+part).join(' ');
  }

  function catFullImgUrl(src) {
    return src ? String(src).replace(/_360x(?=\.[a-z0-9]+(\?|$))/i, '') : '';
  }

  function catNote(id) {
    return state.guest ? '' : String((state.catalogNotes || {})[id] || '');
  }

  function matchCatChip(p, val, noteText) {
    if (val === 'all') return true;
    const full = `${p.cpu || ''} ${p.title || ''} ${noteText || ''} ${catalogChipText(p.id, true)}`.toLowerCase();
    if (val === 'mtk') return /\b(mtk|mediatek|filogic|mt\d{4}[a-z]?)\b|联发科/.test(full);
    if (val === 'qualcomm') return /\b(qualcomm|qca\d{4}|ipq\d{4}|sdx\d{2}|snapdragon)\b|高通/.test(full);
    if (val === 'broadcom') return /\b(broadcom|bcm\d{4}[a-z]?)\b|博通/.test(full);
    if (val === 'realtek') return /\b(realtek|rtl\d{4}[a-z]?)\b|瑞昱/.test(full);
    if (val === 'airoha') return /\b(airoha|econet|an75\d{2}|en75\d{2})\b|达发/.test(full);
    if (val === 'intel') return /\b(intel|ax200|ax210|be200)\b/.test(full);
    if (val === 'quad') return /quad[-\s]?core|四核/.test(full);
    if (val === 'dual') return /dual[-\s]?core|双核/.test(full);
    if (val === 'single') return /single[-\s]?core|单核/.test(full);
    if (val === 'a55') return /cortex-a55/.test(full);
    if (val === 'a53') return /cortex-a53/.test(full);
    if (val === 'a7a9') return /cortex-a(7|9)\b/.test(full);
    if (val === 'mips') return /\bmips/.test(full);
    return true;
  }

  function catDownloadCenterUrl(p) {
    return `https://www.cudy.com/pages/download-center/${encodeURIComponent(p.id)}`;
  }

  function catDatasheets(p) {
    return Array.isArray(p?.ds) ? p.ds.filter(x => x?.u) : [];
  }

  // Map exact catalog IDs to standalone viewers. Load the model only on click.
  const modelViews = new Map([
    ['wr5000-1-0', 'wr5000-v1.html?v=11'],
    ['tr3000-1-0', 'tr3000-v1.html?v=11'],
    ['tr3000-256mb-1-0', 'tr3000-v1.html?v=11&amp;variant=256'],
    ...[
      'wr3600e-2-0', 'wr3600e-1-0', 'wr3600s-1-0', 'wr3000e-3-0',
      'wr3000e-2-0', 'wr3600-2-0', 'wr3600h-2-0', 'wbr3000uax-1-0', 'wr3600-1-0',
      'wr3600h-1-0', 'wr3000-3-0', 'wr3000-2-0', 'wr1500-1-0', 'wr3000-1-0',
      'wr1200-3-0', 'wr1200-2-1', 'wr300s-1-0', 'wr1200-2-0', 'wr1200-1-0',
      'wr3000u-256mb-1-0', 'wr1300s-1-0', 'wr3000e-1-0', 'wr1300-5-0', 'wbr1200ac-1-0',
      'wr1300-4-0', 'wr1300-3-0', 'wr1300-2-0', 'wr1300-1-0', 'sp30wc-1-0',
      'sp15w-1-0', 'sp30w-1-0', 'wr1300e-2-0', 'wr1300e-1-0', 'wr300-2-0',
      'wr1200e-2-0', 'wr1200e-1-0', 'wr300-1-0', 'wr21000-1-0', 'tr30-1-0',
      'tr3600-1-0', 'tr1200-1-0', 'wr6500-1-0', 'wr6500h-1-0', 'wr11000-1-0',
      'wr3000p-1-0', 'wr3000h-1-0', 'wr3000s-1-0', 'r700-1-0', 'x6-2-0',
      'x6-1-1',
      'lt500-outdoor-2-0', 'mf5-1-0', 'p6-odu-1-0', 'lt400-outdoor-2-0', 'lt400-3-0',
      'p6-1-0', 'p5-2-0', 'p2-2-0', 'ir5g-1-0', 'lt700-2-0',
      'p2-odu-1-0', 'lt500-3-0', 'lt500d-3-0', 'ir02-1-0', 'lt400-2-1',
      'ir04-1-0', 'lt300-3-0', 'p2-1-0', 'p4-1-0', 'mf4-2-0',
      'lt400-outdoor-1-0', 'lt500-outdoor-1-0', 'lt700-outdoor-1-0', 'lt15v-1-0', 'lt700v-1-0',
      'lt500v-1-0', 'lt400v-1-0', 'p5-1-0', 'lt18-1-0', 'lt15e-1-0',
      'lt12-1-0', 'lt700e-1-0', 'lt700-1-0', 'lt500e-1-0', 'lt400e-1-0',
      'lt500d-2-0', 'lt500-1-0', 'lt500-2-0', 'lt400-1-1', 'lt400-2-0',
      'lt300-2-0',
    ].map(id => [id, 'routers.html?v=40&amp;id=' + encodeURIComponent(id)]),
  ]);
  const unboxingViews = new Map([
    ['tr3000-1-0', 'tr3000-package.html?v=1'],
    ['p4-1-0', 'p4-package.html?v=20261229q'],
    ['lt400-1-1', 'lt400-package.html?v=20261229q'],
  ]);
  function modelLink(p) {
    if (['wr19000-1-0','lt410-1-0','p7-1-0'].includes(p.id)) return '<small class="muted">3D 待补外观图</small>';
    const file = modelViews.get(p.id);
    const unboxing = unboxingViews.get(p.id);
    const unboxLink = unboxing ? ` <a class="cat-view-3d" href="./models/${unboxing}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" aria-label="查看 ${esc(p.model)} 的 3D 开箱演示（新窗口）">3D 开箱</a>` : '';
    if (!file) return '';
    return `<a class="cat-view-3d" href="./models/${file}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" aria-label="查看 ${esc(p.model)} 的 3D 系列外观参考（新窗口）" title="拖动旋转 · 系列外观参考">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 2 22 7.5v9L12 22 2 16.5v-9L12 2Zm0 20V13L2 7.5M12 13l10-5.5"/></svg>Blender 3D</a>${unboxLink}<small class="model-caution">外观示意，可能与实物不符</small>`;
  }
  function catThumbHtml(src, cls = 'cat-thumb', productId = '', fromSpec = false) {
    if (!src) return `<span class="${cls} cat-thumb-empty" aria-hidden="true"></span>`;
    if (productId) {
      return `<button type="button" class="${cls} cat-thumb-box is-zoomable" onclick="event.stopPropagation();CudyApp.catOpenImage(${esc(JSON.stringify(productId))},${fromSpec ? 'true' : 'false'})" title="点击放大查看 / 下载高清原图"><img src="${esc(src)}" loading="lazy" alt="" onerror="this.parentNode?.classList.add('cat-thumb-empty');this.parentNode?.classList.remove('is-zoomable');this.remove()"></button>`;
    }
    return `<span class="${cls} cat-thumb-box"><img src="${esc(src)}" loading="lazy" alt="" onerror="this.parentNode?.classList.add('cat-thumb-empty');this.remove()"></span>`;
  }

  function formatCatCopy(p, lang = 'en') {
    const lines = lang === 'en'
      ? [
        `Model: ${p.model} (${p.title})`,
        p.cpu ? `- CPU: ${p.cpu}` : '',
        (p.ram || p.flash) ? `- Memory / Storage: ${[p.ram ? p.ram + ' RAM' : '', p.flash ? p.flash + ' Flash' : ''].filter(Boolean).join(' / ')}` : '',
        (p.wifiGen || p.wifiSpeeds) ? `- Wireless: ${[p.wifiGen, p.wifiSpeeds].filter(Boolean).join(' · ')}` : '',
        p.cellular ? `- Cellular: ${p.cellular}${p.cellBands ? ' (' + p.cellBands.slice(0, 180) + ')' : ''}` : '',
        p.ports ? `- Interfaces: ${p.ports}` : '',
        p.antennas ? `- Antennas: ${p.antennas}` : '',
        p.poeBudget ? `- PoE Budget: ${p.poeBudget}` : '',
        p.range ? `- Range / Distance: ${p.range}` : '',
        p.ipRating ? `- Protection: ${p.ipRating}` : '',
        p.catSpecs?.length ? `- Key Specs: ${p.catSpecs.join(' | ')}` : '',
        p.certs ? `- Certifications: ${p.certs}` : '',
        p.features?.length ? `- Highlights: ${p.features.join(', ')}` : '',
        `Product Page: ${p.url}`,
      ]
      : [
        `型号：${p.model}（${p.title}）`,
        p.cpu ? `- 处理器：${p.cpu}` : '',
        (p.ram || p.flash) ? `- 内存 / 闪存：${[p.ram ? p.ram + ' RAM' : '', p.flash ? p.flash + ' Flash' : ''].filter(Boolean).join(' / ')}` : '',
        (p.wifiGen || p.wifiSpeeds) ? `- 无线规格：${[p.wifiGen, p.wifiSpeeds].filter(Boolean).join(' · ')}` : '',
        p.cellular ? `- 蜂窝制式：${p.cellular}${p.cellBands ? '（' + p.cellBands.slice(0, 180) + '）' : ''}` : '',
        p.ports ? `- 网口/接口：${p.ports}` : '',
        p.antennas ? `- 天线：${p.antennas}` : '',
        p.poeBudget ? `- PoE 功率：${p.poeBudget}` : '',
        p.range ? `- 传输/覆盖距离：${p.range}` : '',
        p.ipRating ? `- 防护等级：${p.ipRating}` : '',
        p.catSpecs?.length ? `- 品类特性：${p.catSpecs.join(' · ')}` : '',
        p.certs ? `- 认证：${p.certs}` : '',
        p.carton ? `- 装箱规格：${p.carton}` : '',
        p.features?.length ? `- 特性：${p.features.join(' / ')}` : '',
        `官网链接：${p.url}`,
      ];
    return lines.filter(Boolean).join('\n');
  }

  const CAT_SUB_FILTERS = {
    '无线网桥 / CPE': [
      ['≥ 10 km', p => (p.rangeM || 0) >= 10000],
      ['≥ 5 km', p => (p.rangeM || 0) >= 5000],
      ['500 m', p => (p.rangeM || 0) > 0 && p.rangeM <= 1000],
      ['IP65 防护', p => /ip6[5-8]/i.test(p.ipRating || '')],
      ['支持 PoE Out', p => /poe\s*out/i.test((p.catSpecs || []).join(' ') + ' ' + p._search)],
      ['5 GHz 高速', p => /5\s*ghz|5g:/i.test((p.wifiSpeeds || '') + ' ' + (p.title || ''))],
    ],
    '交换机': [
      ['网管 / 云管', p => /网管|managed|smart/i.test((p.catSpecs || []).join(' ') + ' ' + p.title) && !/unmanaged/i.test(p.title)],
      ['非网管', p => /unmanaged|非网管/i.test((p.catSpecs || []).join(' ') + ' ' + p.title)],
      ['PoE 交换机', p => (p.features || []).includes('PoE') || /poe/i.test(p.title || '')],
      ['250m Extend', p => /250\s*m|extend/i.test((p.catSpecs || []).join(' ') + ' ' + (p.range || ''))],
      ['机架式', p => /rackmount/i.test((p.install || '') + ' ' + (p.title || ''))],
      ['导轨工业级', p => /din-?rail/i.test((p.install || '') + ' ' + (p.title || '')) || (p.features || []).includes('工业级')],
      ['背板 ≥ 20G', p => { const m = ((p.catSpecs || []).join(' ')).match(/背板:\s*(\d+(?:\.\d+)?)\s*Gbps/i); return !!(m && parseFloat(m[1]) >= 20); }],
    ],
    '光模块 / 收发器': [
      ['单模 Single-Mode', p => /单模|single[-\s]?mode/i.test((p.range || '') + ' ' + (p.title || ''))],
      ['多模 Multi-Mode', p => /多模|multi[-\s]?mode/i.test((p.range || '') + ' ' + (p.title || ''))],
      ['BiDi 单纤双向', p => /bidi|单纤/i.test((p.catSpecs || []).join(' ') + ' ' + (p.title || ''))],
      ['≥ 10 km', p => (p.rangeM || 0) >= 10000],
      ['≥ 40 km', p => (p.rangeM || 0) >= 40000],
      ['SFP28 (25G)', p => /sfp28/i.test((p.catSpecs || []).join(' ') + ' ' + (p.title || ''))],
      ['SFP+ (10G)', p => /sfp\+/i.test((p.catSpecs || []).join(' ') + ' ' + (p.title || ''))],
      ['SFP (1G)', p => /\bsfp\b/i.test((p.catSpecs || []).join(' ') + ' ' + (p.title || '')) && !/sfp\+|sfp28/i.test((p.catSpecs || []).join(' ') + ' ' + (p.title || ''))],
    ],
    'PON / 光猫': [
      ['XGS-PON (10G)', p => /xgs-?pon/i.test((p.catSpecs || []).join(' ') + ' ' + (p.title || ''))],
      ['GPON', p => /\bgpon\b/i.test((p.catSpecs || []).join(' ') + ' ' + p._search)],
      ['EPON', p => /\bepon\b/i.test((p.catSpecs || []).join(' ') + ' ' + p._search)],
      ['20 km', p => (p.rangeM || 0) >= 20000],
      ['支持 VoIP 语音', p => /voip|fxs/i.test((p.catSpecs || []).join(' ') + ' ' + (p.title || ''))],
    ],
    'PoE 供电器': [
      ['802.3bt (60W/90W)', p => /802\.3bt|60w|90w/i.test((p.catSpecs || []).join(' ') + ' ' + (p.title || ''))],
      ['802.3at (30W)', p => /802\.3at|30w/i.test((p.catSpecs || []).join(' ') + ' ' + (p.title || ''))],
      ['802.3af (15W)', p => /802\.3af|15\.4w|15w/i.test((p.catSpecs || []).join(' ') + ' ' + (p.title || ''))],
      ['Passive PoE', p => /passive/i.test((p.catSpecs || []).join(' ') + ' ' + (p.title || ''))],
      ['导轨工业级', p => /din-?rail/i.test((p.install || '') + ' ' + (p.title || '')) || (p.features || []).includes('工业级')],
    ],
    '无线 AP': [
      ['吸顶 Ceiling', p => /ceiling/i.test((p.install || '') + ' ' + (p.title || ''))],
      ['面板 Wall-Plate', p => /wall-?plate|\bwall\b/i.test(p.title || '')],
      ['室外 IP65', p => /ip6[5-8]/i.test(p.ipRating || '') || /outdoor/i.test(p.title || '')],
      ['覆盖 ≥ 200 m', p => (p.rangeM || 0) >= 200],
    ],
    '4G/5G 蜂窝': [
      ['室外 ODU (IP65)', p => /ip6[5-8]/i.test(p.ipRating || '') || /outdoor|odu/i.test(p.title || '')],
      ['双 SIM 卡', p => /2×|dual\s*sim/i.test((p.catSpecs || []).join(' ') + ' ' + p._search)],
      ['宽温工业级', p => (p.features || []).includes('工业级') || /-\d+/.test(p.opTemp || '')],
      ['便携 MiFi', p => /mobile wi-?fi|mifi/i.test(p.title || '')],
    ],
    '路由器': [
      ['覆盖 ≥ 200 m', p => (p.rangeM || 0) >= 200],
      ['便携旅行款', p => /travel|pocket/i.test(p.title || '') || /^TR/i.test(p.model || '')],
      ['工业路由器', p => (p.features || []).includes('工业级') || /^IR/i.test(p.model || '')],
    ],
    'Mesh 套装': [
      ['覆盖 ≥ 200 m', p => (p.rangeM || 0) >= 200],
      ['2.5G 网口', p => (p.portSpeeds || []).includes('2.5G')],
      ['Wi-Fi 7', p => p.wifiGen === 'Wi-Fi 7'],
    ],
  };

  function renderCatalogTab() {
    if (!state.catData && !state.catLoading && !state.catError) void ensureCatalogLoaded();
    if (state.catLoading) return '<section class="card empty">正在加载 Cudy 官网全系产品规格库…</section>';
    if (state.catError) return `<section class="card empty"><p>${esc(state.catError)}</p><button type="button" class="primary" onclick="CudyApp.reloadCatalog()">重试加载</button></section>`;
    const all = state.catData?.products || [];
    const cats = [...Object.entries(state.catData?.categories || {})].sort((a, b) => b[1] - a[1]);
    const terms = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filtered = all.filter(p => {
      if (state.catCategory !== 'all' && p.cat !== state.catCategory) return false;
      if (state.catWifi !== 'all') {
        if (state.catWifi === 'none' && p.wifiGen) return false;
        if (state.catWifi !== 'none' && p.wifiGen !== state.catWifi) return false;
      }
      if (state.catCell !== 'all') {
        const cl = (p.cellular || '').toLowerCase();
        if (state.catCell === 'any' && !cl) return false;
        if (state.catCell === '5g' && !cl.includes('5g')) return false;
        if (state.catCell === 'cat12' && !/cat\.?\s*(12|16|18|19)/i.test(cl)) return false;
        if (state.catCell === 'cat6' && !/cat\.?\s*6\b/i.test(cl)) return false;
        if (state.catCell === 'cat4' && !/cat\.?\s*4\b/i.test(cl)) return false;
      }
      if (state.catPort !== 'all' && !(p.portSpeeds || []).includes(state.catPort)) return false;
      if (state.catRam !== 'all') {
        if (state.catRam === '512' && p.ramMb < 512) return false;
        if (state.catRam === '256' && p.ramMb < 256) return false;
        if (state.catRam === '128' && p.ramMb < 128) return false;
        if (state.catRam === '64' && (!p.ramMb || p.ramMb > 64)) return false;
      }
      if (state.catFlash !== 'all') {
        if (state.catFlash === '128' && p.flashMb < 128) return false;
        if (state.catFlash === '32' && p.flashMb < 32) return false;
        if (state.catFlash === '16' && p.flashMb < 16) return false;
        if (state.catFlash === 'NAND' && p.flashType !== 'NAND') return false;
        if (state.catFlash === 'NOR' && p.flashType !== 'NOR') return false;
      }
      if (state.catCert !== 'all') {
        const cs = (p.certs || '').toLowerCase();
        if (state.catCert === 'FCC+CE' && !(/\bfcc\b/.test(cs) && /\bce\b/.test(cs))) return false;
        else if (state.catCert !== 'FCC+CE' && !cs.includes(state.catCert.toLowerCase()) && !(p.features || []).includes(state.catCert)) return false;
      }
      const countryInfo = state.catCountry !== 'all' ? CAT_COUNTRIES_BY_ID.get(state.catCountry) : null;
      if (countryInfo && state.catCountryFilterOn) {
        const hasCellular = Boolean((p.cellular || '').trim());
        const hay = p._search || '';
        const cs = (p.certs || '').toLowerCase();
        if (hasCellular && countryInfo.bandRegexes?.length) {
          const bandHit = countryInfo.bandRegexes.some(re => re.test(hay));
          if (!bandHit) return false;
        } else if (countryInfo.matchCert) {
          if (!cs.includes(countryInfo.matchCert.toLowerCase()) && !(p.features || []).includes(countryInfo.matchCert)) return false;
        }
      }
      if (state.catChip !== 'all' && !matchCatChip(p, state.catChip, catNote(p.id))) return false;
      if (state.catOnly3D && !modelViews.has(p.id)) return false;
      if (state.catOnlyNoted && !catNote(p.id)) return false;
      for (const f of state.catFeats) if (!(p.features || []).includes(f)) return false;
      const subDefs = CAT_SUB_FILTERS[state.catCategory] || [];
      for (const sf of state.catSubFeats) { const def = subDefs.find(([lbl]) => lbl === sf); if (def && !def[1](p)) return false; }
      if (terms.length) {
        const hay = p._search + ' ' + [catNote(p.id), catalogChipText(p.id)].join(' ').toLowerCase();
        if (!terms.every(t => hay.includes(t))) return false;
      }
      return true;
    });
    if (terms.length) {
      const score = p => {
        let s = 0;
        const m = (p.model || '').toLowerCase(), id = (p.id || '').toLowerCase(), tl = (p.title || '').toLowerCase(), nt = catNote(p.id).toLowerCase();
        for (const t of terms) {
          if (m === t || id === t || m.startsWith(t + ' ') || id.startsWith(t + '-')) s += 120;
          else if (m.includes(t) || id.includes(t)) s += 80;
          else if (nt && nt.includes(t)) s += 60;
          else if (tl.includes(t)) s += 40;
          else s += 10;
        }
        return s;
      };
      filtered.sort((a, b) => score(b) - score(a));
    }
    const featOpts = ['TR-069', 'PoE', '室外防水', 'Mesh', 'VPN', 'OpenWrt', '工业级'];
    const notedCount = state.guest ? 0 : Object.values(state.catalogNotes || {}).filter(Boolean).length;
    const subDefs = CAT_SUB_FILTERS[state.catCategory] || [];
    const countryInfo = state.catCountry !== 'all' ? CAT_COUNTRIES_BY_ID.get(state.catCountry) : null;
    const countryClock = countryInfo ? formatZoneClock(countryInfo.tz, countryInfo.city) : null;
    const hasFilter = state.catCategory !== 'all' || state.catWifi !== 'all' || state.catCell !== 'all' || state.catPort !== 'all' || state.catRam !== 'all' || state.catFlash !== 'all' || state.catCert !== 'all' || state.catCountry !== 'all' || state.catChip !== 'all' || state.catOnly3D || state.catOnlyNoted || state.catFeats.size > 0 || state.catSubFeats.size > 0 || !!state.query.trim();
    const sel = (label, key, val, optsHtml) => `<label class="cat-field"><span>${label}</span><select class="cat-sel ${val !== 'all' ? 'is-selected' : ''}" aria-label="${label}" onchange="CudyApp.catFilter('${key}',this.value)">${optsHtml}</select></label>`;
    const shown = filtered.slice(0, state.catLimit);
    return `
      <div class="page-head">
        <div>
          <h1>Cudy 产品规格库</h1>
          <p class="muted">全系官网产品硬件规格实时检索与对比 · 同步于 ${esc((state.catData?.syncedAt || '').slice(0, 10))}</p>
        </div>
        <div class="actions">
          ${state.catCompare.length >= 2 ? `<button type="button" class="primary" onclick="CudyApp.catOpenCompare()">并排对比 (${state.catCompare.length})</button>` : ''}
          <a class="ghost-btn" href="https://www.cudy.com" target="_blank" rel="noopener noreferrer" style="text-decoration:none">Cudy 官网 ↗</a>
        </div>
      </div>
      <div class="filter-bar" style="margin-bottom:12px">
        <div class="search-box" style="flex:1 1 320px"><input type="search" id="searchInput" placeholder="搜型号、芯片、RAM/Flash、频段（如 B20 / n78）、TR-069、2.5G… 支持空格多词组合" value="${esc(state.query)}"></div>
      </div>
      <section class="card cat-filters">
        <div class="cat-grid">
          ${sel('产品分类', 'cat', state.catCategory, `<option value="all">全部 (${all.length})</option>${cats.map(([k, n]) => `<option value="${esc(k)}" ${state.catCategory === k ? 'selected' : ''}>${esc(k)} (${n})</option>`).join('')}`)}
          ${sel('Wi-Fi 代际', 'wifi', state.catWifi, `<option value="all" ${state.catWifi === 'all' ? 'selected' : ''}>不限</option><option value="Wi-Fi 7" ${state.catWifi === 'Wi-Fi 7' ? 'selected' : ''}>Wi-Fi 7</option><option value="Wi-Fi 6" ${state.catWifi === 'Wi-Fi 6' ? 'selected' : ''}>Wi-Fi 6</option><option value="Wi-Fi 5" ${state.catWifi === 'Wi-Fi 5' ? 'selected' : ''}>Wi-Fi 5</option><option value="Wi-Fi 4" ${state.catWifi === 'Wi-Fi 4' ? 'selected' : ''}>Wi-Fi 4</option><option value="none" ${state.catWifi === 'none' ? 'selected' : ''}>无 Wi-Fi</option>`)}
          ${sel('蜂窝制式', 'cell', state.catCell, `<option value="all" ${state.catCell === 'all' ? 'selected' : ''}>不限</option><option value="any" ${state.catCell === 'any' ? 'selected' : ''}>全部 4G / 5G</option><option value="5g" ${state.catCell === '5g' ? 'selected' : ''}>5G</option><option value="cat12" ${state.catCell === 'cat12' ? 'selected' : ''}>4G Cat.12+</option><option value="cat6" ${state.catCell === 'cat6' ? 'selected' : ''}>4G Cat.6</option><option value="cat4" ${state.catCell === 'cat4' ? 'selected' : ''}>4G Cat.4</option>`)}
          ${sel('网口速率', 'port', state.catPort, `<option value="all" ${state.catPort === 'all' ? 'selected' : ''}>不限</option><option value="10G" ${state.catPort === '10G' ? 'selected' : ''}>含 10G</option><option value="2.5G" ${state.catPort === '2.5G' ? 'selected' : ''}>含 2.5G</option><option value="1G" ${state.catPort === '1G' ? 'selected' : ''}>含千兆 1G</option><option value="100M" ${state.catPort === '100M' ? 'selected' : ''}>百兆 100M</option><option value="SFP" ${state.catPort === 'SFP' ? 'selected' : ''}>含 SFP 光口</option>`)}
          ${sel('内存 RAM', 'ram', state.catRam, `<option value="all" ${state.catRam === 'all' ? 'selected' : ''}>不限</option><option value="512" ${state.catRam === '512' ? 'selected' : ''}>≥ 512 MB</option><option value="256" ${state.catRam === '256' ? 'selected' : ''}>≥ 256 MB</option><option value="128" ${state.catRam === '128' ? 'selected' : ''}>≥ 128 MB</option><option value="64" ${state.catRam === '64' ? 'selected' : ''}>≤ 64 MB</option>`)}
          ${sel('闪存 Flash', 'flash', state.catFlash, `<option value="all" ${state.catFlash === 'all' ? 'selected' : ''}>不限</option><option value="128" ${state.catFlash === '128' ? 'selected' : ''}>≥ 128 MB</option><option value="32" ${state.catFlash === '32' ? 'selected' : ''}>≥ 32 MB</option><option value="16" ${state.catFlash === '16' ? 'selected' : ''}>≥ 16 MB</option><option value="NAND" ${state.catFlash === 'NAND' ? 'selected' : ''}>NAND Flash</option><option value="NOR" ${state.catFlash === 'NOR' ? 'selected' : ''}>NOR Flash</option>`)}
          ${sel('合规认证', 'cert', state.catCert, `<option value="all" ${state.catCert === 'all' ? 'selected' : ''}>不限</option><option value="FCC+CE" ${state.catCert === 'FCC+CE' ? 'selected' : ''}>FCC + CE 双认证</option><option value="CE" ${state.catCert === 'CE' ? 'selected' : ''}>CE 认证</option><option value="FCC" ${state.catCert === 'FCC' ? 'selected' : ''}>FCC 认证</option><option value="RoHS" ${state.catCert === 'RoHS' ? 'selected' : ''}>RoHS</option><option value="REACH" ${state.catCert === 'REACH' ? 'selected' : ''}>REACH</option><option value="CCC" ${state.catCert === 'CCC' ? 'selected' : ''}>CCC</option><option value="VCCI" ${state.catCert === 'VCCI' ? 'selected' : ''}>VCCI</option>`)}
          ${sel('目标国家 / 频段', 'country', state.catCountry, `<option value="all" ${state.catCountry === 'all' ? 'selected' : ''}>不限（选国家看频段/插头/认证）</option>${CAT_COUNTRIES.map(c => `<option value="${esc(c.id)}" ${state.catCountry === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}`)}
          ${sel('芯片 / CPU', 'chip', state.catChip, `<option value="all" ${state.catChip === 'all' ? 'selected' : ''}>不限</option><optgroup label="芯片厂商（官网 + 备注）"><option value="mtk" ${state.catChip === 'mtk' ? 'selected' : ''}>MTK / 联发科</option><option value="qualcomm" ${state.catChip === 'qualcomm' ? 'selected' : ''}>Qualcomm / 高通</option><option value="broadcom" ${state.catChip === 'broadcom' ? 'selected' : ''}>Broadcom / 博通</option><option value="realtek" ${state.catChip === 'realtek' ? 'selected' : ''}>Realtek / 瑞昱</option><option value="airoha" ${state.catChip === 'airoha' ? 'selected' : ''}>Airoha / 达发</option><option value="intel" ${state.catChip === 'intel' ? 'selected' : ''}>Intel</option></optgroup><optgroup label="官网 CPU 架构与核数"><option value="quad" ${state.catChip === 'quad' ? 'selected' : ''}>四核 (Quad-Core)</option><option value="dual" ${state.catChip === 'dual' ? 'selected' : ''}>双核 (Dual-Core)</option><option value="single" ${state.catChip === 'single' ? 'selected' : ''}>单核 (Single-Core)</option><option value="a55" ${state.catChip === 'a55' ? 'selected' : ''}>ARM Cortex-A55</option><option value="a53" ${state.catChip === 'a53' ? 'selected' : ''}>ARM Cortex-A53</option><option value="a7a9" ${state.catChip === 'a7a9' ? 'selected' : ''}>ARM Cortex-A7 / A9</option><option value="mips" ${state.catChip === 'mips' ? 'selected' : ''}>MIPS (1004Kc / 24KEC)</option></optgroup>`)}
        </div>
        ${countryInfo ? `<div class="cat-country-bar">
          <div class="cat-country-head">
            <div class="cat-country-title">
              <b>🌍 ${esc(countryInfo.name)} 准入速查</b>
              ${countryClock ? `<span class="region-clock ${countryClock.isWork ? 'is-work' : ''}" data-tz="${esc(countryInfo.tz)}" data-tz-label="${esc(countryInfo.city)}"><i></i>${esc(countryClock.time)} ${esc(countryInfo.city)}</span>` : ''}
            </div>
            <div class="cat-country-acts">
              <button type="button" class="cat-pill ${state.catCountryFilterOn ? 'is-active' : ''}" onclick="CudyApp.catFilter('countryToggle','')">${state.catCountryFilterOn ? '✓ 已按频段/认证联动筛选' : '仅看国家参数（未筛选机型）'}</button>
              <button type="button" class="cat-reset" onclick="CudyApp.catFilter('country','all')">✕ 清除国家</button>
            </div>
          </div>
          <div class="cat-country-grid">
            <div><small>主流 4G 频段</small><b>${esc(countryInfo.bands4g)}</b></div>
            <div><small>主流 5G 频段</small><b>${esc(countryInfo.bands5g)}</b></div>
            <div><small>电源插头 / 电压</small><b>${esc(countryInfo.plug)}</b></div>
            <div><small>强制认证</small><b>${esc(countryInfo.cert)}</b></div>
          </div>
          <p class="cat-country-tip">💡 ${esc(countryInfo.tip)}</p>
        </div>` : ''}
        <div class="cat-feats">
          <span class="cat-feats-label">特性筛选</span>
          ${featOpts.map(f => { const on = state.catFeats.has(f); return `<button type="button" class="cat-pill ${on ? 'is-active' : ''}" onclick="CudyApp.catFilter('feat','${f}')">${on ? '✓ ' : ''}${f}</button>`; }).join('')}
          <button type="button" aria-pressed="${state.catOnly3D}" class="cat-pill ${state.catOnly3D ? 'is-active' : ''}" onclick="CudyApp.catFilter('3d','')">有 3D (${all.filter(p=>modelViews.has(p.id)).length})</button>
          <button type="button" class="cat-pill ${state.catOnlyNoted ? 'is-active' : ''}" onclick="CudyApp.catFilter('noted','')">${state.catOnlyNoted ? '✓ ' : ''}📝 有备注${notedCount ? ` (${notedCount})` : ''}</button>
          ${hasFilter ? '<button type="button" class="cat-reset" onclick="CudyApp.catFilter(\'reset\',\'\')">✕ 重置全部</button>' : ''}
        </div>
        ${subDefs.length ? `<div class="cat-feats cat-subfeats"><span class="cat-feats-label">${esc(state.catCategory)} 专项</span>${subDefs.map(([lbl]) => { const on = state.catSubFeats.has(lbl); return `<button type="button" class="cat-pill is-sub ${on ? 'is-active' : ''}" onclick="CudyApp.catFilter('sub',${esc(JSON.stringify(lbl))})">${on ? '✓ ' : ''}${esc(lbl)}</button>`; }).join('')}</div>` : ''}
        <div class="cat-meta-bar">
          <span class="muted">匹配 <b>${filtered.length}</b> / ${all.length} 款 · 点击任意行查看官网完整参数表，勾选可并排对比</span>
          ${state.catCompare.length ? `<div class="actions"><button type="button" class="primary" onclick="CudyApp.catOpenCompare()">并排对比 (${state.catCompare.length})</button><button type="button" class="ghost-btn" onclick="CudyApp.catClearCompare()">清空</button></div>` : ''}
        </div>
      </section>
      ${!filtered.length ? '<section class="card empty">没有符合当前硬件规格条件的产品，可以放宽筛选条件或点「重置全部」。</section>' : `
        <div class="card table-wrap"><table class="crm-table cat-table">
          <colgroup><col style="width:4%"><col style="width:20%"><col style="width:13%"><col style="width:12%"><col style="width:18%"><col style="width:15%"><col style="width:18%"></colgroup>
          <thead><tr><th>对比</th><th>型号 / 分类</th><th>CPU</th><th>RAM / Flash</th><th>无线 / 品类核心指标</th><th>网口与特性</th><th>操作</th></tr></thead>
          <tbody>${shown.map(p => {
            const checked = state.catCompare.includes(p.id);
            const note = catNote(p.id);
            const mem = [p.ram ? `RAM: ${p.ram.replace(/\s*\([^)]*\)/, '')}` : '', p.flash ? `Flash: ${p.flash.replace(/\s*\([^)]*\)/, '')}` : ''].filter(Boolean).join('\n') || '—';
            const radio = [p.cellular, p.wifiGen, p.wifiSpeeds].filter(Boolean).join('\n');
            const specChips = (p.catSpecs || []).slice(0, 4).map(s => `<span class="cat-spec-chip">${esc(s)}</span>`).join('');
            return `<tr class="cat-row" onclick="CudyApp.catOpenProduct(${esc(JSON.stringify(p.id))})">
              <td onclick="event.stopPropagation()" style="text-align:center"><input type="checkbox" aria-label="对比 ${esc(p.model)}" ${checked ? 'checked' : ''} onchange="CudyApp.catToggleCompare(${esc(JSON.stringify(p.id))})"></td>
              <td><div class="cat-prod">${catThumbHtml(p.img, 'cat-thumb', p.id, false)}<div style="min-width:0"><b>${esc(p.model)}</b><small>${esc(p.cat)}</small>${modelLink(p)}<div class="cat-sub" title="${esc(p.title)}">${esc(p.title)}</div>${note ? `<button type="button" class="cat-note-chip" onclick="event.stopPropagation();CudyApp.catOpenNote(${esc(JSON.stringify(p.id))})" title="${esc(note)}">📝 ${esc(note)}</button>` : ''}</div></div></td>
              <td><div class="clamp-3">${esc(p.cpu || '—')}</div></td>
              <td><div class="cat-mem">${esc(mem)}</div></td>
              <td>${radio ? `<div class="cat-mem">${esc(radio)}</div>` : ''}${specChips ? `<div class="cat-spec-chips">${specChips}</div>` : (!radio ? '<div class="cat-mem">—</div>' : '')}</td>
              <td><div class="cat-mem">${esc(p.ports || '—')}</div>${p.features?.length ? `<div class="cat-tags">${p.features.slice(0, 5).map(f => `<span class="model-chip">${esc(f)}</span>`).join('')}</div>` : ''}</td>
              <td onclick="event.stopPropagation()"><div class="actions" style="flex-wrap:wrap;gap:5px"><button type="button" class="ghost-btn" onclick="CudyApp.catOpenProduct(${esc(JSON.stringify(p.id))})">规格</button><button type="button" class="ghost-btn ${note ? 'has-note' : ''}" onclick="CudyApp.catOpenNote(${esc(JSON.stringify(p.id))})" title="${note ? '查看或修改内部备注' : '给该型号添加内部备注'}">${note ? '✎ 备注' : '备注'}</button>${catDatasheets(p).length ? `<button type="button" class="ghost-btn" onclick="CudyApp.catDownloadDs(${esc(JSON.stringify(p.id))})" title="直接下载 ${esc(p.model)} 官方规格书 PDF">规格书↓</button>` : `<a class="ghost-btn" href="${esc(catDownloadCenterUrl(p))}" target="_blank" rel="noopener noreferrer" style="text-decoration:none" title="打开 ${esc(p.model)} 官网下载中心">下载页↗</a>`}<button type="button" class="ghost-btn" onclick="CudyApp.catCopy(${esc(JSON.stringify(p.id))},'en')">复制EN</button><a class="ghost-btn" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">官网↗</a></div></td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>
        ${filtered.length > state.catLimit ? `<div style="text-align:center;margin-top:14px"><button type="button" class="ghost-btn" onclick="CudyApp.catMore()">加载更多（已显示 ${shown.length} / ${filtered.length} 款）</button></div>` : ''}
      `}`;
  }

  let meetingRequest = 0;
  async function loadMeetings() {
    const token = state.token, request = ++meetingRequest;
    if (!token) return;
    try {
      const res = await window.ODMMember.teamFetch(ATTACHMENT_ORIGIN + '/api/team-meetings', {
        headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
        redirect: 'error', signal: AbortSignal.timeout(15000)
      });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.meetings)) throw Error();
      if (state.token !== token || request !== meetingRequest) return;
      state.meetings = data.meetings;
      state.meetingError = false;
    } catch {
      if (state.token !== token || request !== meetingRequest) return;
      state.meetings = [];
      state.meetingError = true;
    }
    state.meetingReady = true;
    if (state.tab === 'meetings' || state.tab === 'home') render();
    else modalEl.dispatchEvent(new Event('team-data-updated'));
  }

  let meetingScriptRequest;
  function ensureMeeting() {
    if (window.ODMMeeting) return Promise.resolve();
    return meetingScriptRequest ||= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './meeting.js?v=1';
      script.onerror = () => { meetingScriptRequest = null; script.remove(); reject(Error('会议录音组件加载失败，请重试')); };
      script.onload = () => window.ODMMeeting ? resolve() : script.onerror();
      document.head.append(script);
    });
  }

  async function previewMeeting() {
    if (modalEl.open) return;
    if (state.guest) return window.CudyApp.guestLocked('会议录音与纪要');
    if (!state.token) return;
    if (!window.ODMMeeting) {
      const indicator = setTimeout(() => toast('正在加载录音组件…'), 350);
      try { await ensureMeeting(); }
      catch (err) { toast(err.message); return; }
      finally { clearTimeout(indicator); }
      if (modalEl.open || !state.token) return;
    }
    window.ODMMeeting.mount(modalEl, {
      show: openModal,
      date: workDate.format(new Date()),
      translate: window.ODMMember.translate,
      ownerHandoff: date => window.CudyApp.openAiTool('meeting', date),
    });
  }

  function renderMeetingsTab() {
    const terms = normalizeTeamSearch(state.query).trim().split(/\s+/);
    const rows = state.meetings.filter(m => {
      const text = normalizeTeamSearch([m.date,m.title,m.content,m.actions].join(' '));
      return terms.every(t => text.includes(t));
    });
    const fallback = state.meetingError ? '读取失败，请点击右上角同步重试。' :
      !state.meetingReady ? '正在读取会议记录…' : state.meetings.length ? '未找到匹配的会议记录。' : '还没有已分享的会议纪要。';
    return `<div class="team-shell">
      <div class="filter-bar team-toolbar">
        <div class="search-box"><input type="search" id="searchInput" aria-label="搜索会议记录" placeholder="搜索日期、项目、负责人或行动项" value="${esc(state.query)}"></div>
        <span class="muted">每周二 14:00 · 共 ${rows.length} 份</span>
        <button type="button" class="primary" onclick="CudyApp.previewMeeting()">生成会议纪要</button>
      </div>
      <div class="team-list">${rows.map(m=>`<details class="card team-card team-acc" id="team-meeting-${esc(m.id)}" ${state.openRuleIds.has('meeting:'+m.id)?'open':''} ontoggle="CudyApp.ruleToggle(${esc(JSON.stringify('meeting:'+m.id))},this.open)">
        <summary class="team-card-head"><div class="team-card-meta"><span class="team-chev">▸</span><span class="rule-badge rc-link">${esc(m.date)}</span><h3>${esc(m.title)}</h3></div></summary>
        <div class="meeting-text">${esc(m.content)}</div>
        ${m.actions?`<div class="meeting-actions"><b>后续行动</b><div class="meeting-text">${esc(m.actions)}</div></div>`:''}
      </details>`).join('')||`<section class="card empty">${fallback}</section>`}</div>
    </div>`;
  }

  function renderRulesTab() {
    const all = libraryRules();
    const term = state.query.trim().toLowerCase();
    const filtered = all
      .filter(r =>
        (state.ruleCat === 'all' || ruleGroup(r) === state.ruleCat) &&
        (!term || [r.title, normRuleCat(r.category), r.content, r.author, ...(r.files || []).map(f => f.name)].filter(Boolean).join('\n').toLowerCase().includes(term))
      )
      .slice()
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(a.title || '').localeCompare(String(b.title || ''), 'zh-CN', {numeric:true}));
    const allCats = [...RULE_CATS, ...all.map(ruleGroup).filter(c => c && !RULE_CATS.includes(c))].filter((v, i, arr) => arr.indexOf(v) === i);
    const catBtns = `<button type="button" class="seg-btn ${state.ruleCat === 'all' ? 'is-active' : ''}" onclick="CudyApp.ruleFilter('all')">全部 ${all.length}</button>` +
      allCats.map(c => `<button type="button" class="seg-btn ${state.ruleCat === c ? 'is-active' : ''}" onclick="CudyApp.ruleFilter(${esc(JSON.stringify(c))})">${esc(c)} ${all.filter(x => ruleGroup(x) === c).length}</button>`).join('');
    const catTone = c => ({ '常用链接': 'rc-link', '商务规范': 'rc-biz', '业务与流程': 'rc-ops', '账号与地址': 'rc-acc' }[normRuleCat(c)] || 'rc-other');
    const card = r => {
      const fixed = isDivisionTable(r);
      const parsed = parseRuleTable(r.content || '');
      const isTbl = Boolean(parsed);
      const hint = isTbl ? `${parsed.rows.length} 条记录` : `${String(r.content || '').split('\n').filter(Boolean).length} 行`;
      return `<details id="team-rule-${esc(r.id)}" class="card team-card team-acc ${fixed || r.pinned ? 'is-pinned' : ''}"${state.openRuleIds.has(r.id) ? ' open' : ''} ontoggle="CudyApp.ruleToggle(${esc(JSON.stringify(r.id))}, this.open)">
      <summary class="team-card-head">
        <div class="team-card-meta">
          <span class="team-chev" aria-hidden="true">▸</span>
          ${fixed ? '' : `<span class="rule-badge ${catTone(ruleGroup(r))}">${esc(ruleGroup(r))}</span>`}
          ${fixed || r.pinned ? '<span class="pin-badge">📌 置顶</span>' : ''}
          <h3>${esc(r.title)}</h3>
          <span class="team-card-hint">${esc(hint)}${(r.files || []).length ? ` · ${r.files.length} 附件` : ''}</span>
        </div>
        <div class="actions" onclick="event.stopPropagation()">
          ${isTbl ? `<button type="button" class="ghost-btn" onclick="event.preventDefault();CudyApp.editRule(${esc(JSON.stringify(r.id))},{addRow:true})">＋ 加一行</button>` : ''}
          <button type="button" class="ghost-btn" data-copy="${esc(r.content || '')}" onclick="event.preventDefault();CudyApp.copyText(this)">复制</button>
          <button type="button" class="ghost-btn" onclick="event.preventDefault();CudyApp.editRule(${esc(JSON.stringify(r.id))})">编辑</button>
        </div>
      </summary>
      <div class="team-card-body">${renderTeamContent(r.content || '')}</div>
      ${renderTeamFileChips(r.files)}
      <div class="team-card-foot">
        <span>更新人：${esc(r.updatedBy || r.author || '团队成员')} · ${esc(r.updatedAt || r.createdAt || '')}</span>
      </div>
    </details>`;
    };
    const cards = filtered.filter(isDivisionTable).map(card).join('') + allCats.map(cat => {
      const group = filtered.filter(r => ruleGroup(r) === cat);
      if (!group.length) return '';
      const heading = state.ruleCat === 'all' ? `<h2 class="rule-group-title">${esc(cat)} <small>${group.length} 项</small></h2>` : '';
      return `<section class="rule-group">${heading}<div class="team-list">${group.map(card).join('')}</div></section>`;
    }).join('');
    return `<div class="team-shell">
      <div class="filter-bar team-toolbar">
        <div class="search-box"><input type="search" id="searchInput" placeholder="搜索资料、模板、备料周期、账号、分工…" value="${esc(state.query)}"></div>
        <div class="seg-group" role="group">${catBtns}</div>
        <div class="filter-spacer"></div>
        <button type="button" class="primary" onclick="CudyApp.editRule('')">＋ 新增资料</button>
      </div>
      ${cards ? `<div class="team-list">${cards}</div>` : (term || state.ruleCat !== 'all') ? `<section class="card empty">
        <p style="margin:0 0 8px"><b>没有找到匹配的资料或规范</b></p>
        <p class="muted" style="margin:0 0 14px;font-size:13px">${term ? `当前关键词「${esc(state.query)}」在「${state.ruleCat === 'all' ? '全部分类' : esc(state.ruleCat)}」下暂无结果。` : '当前分类下还没有资料。'}</p>
        <button type="button" class="ghost-btn" onclick="CudyApp.ruleReset()">清空筛选与搜索</button>
      </section>` : `<section class="card empty">
        <p style="margin:0 0 8px"><b>还没有录入部门资料或规范</b></p>
        <p class="muted" style="margin:0 0 14px;font-size:13px">可以把部门常用的链接、备料流程、商务口径、账号和团队分工统一存这里。</p>
        <button type="button" class="primary" onclick="CudyApp.editRule('')">＋ 新增第一条资料</button>
      </section>`}
    </div>`;
  }

  function renderDiscussionsTab() {
    const all = state.teamDiscussions || [];
    const guestFbAll = state.guestFeedbacks || [];
    const term = state.query.trim().toLowerCase();
    const onlyGuestFb = state.discStatus === '访客反馈';
    const filtered = onlyGuestFb ? [] : all
      .filter(d =>
        (state.discStatus === 'all' || (state.discStatus === '已解决' ? isDiscResolved(d.status) : !isDiscResolved(d.status))) &&
        (!term || [d.title, d.category, d.content, d.author, ...(d.comments || []).map(c => `${c.author} ${c.text}`), ...(d.files || []).map(f => f.name)].filter(Boolean).join('\n').toLowerCase().includes(term))
      )
      .slice()
      .sort((a, b) => (isDiscResolved(a.status) ? 1 : 0) - (isDiscResolved(b.status) ? 1 : 0) || String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
    const filteredFb = guestFbAll.filter(fb =>
      (onlyGuestFb || state.discStatus === 'all' || (state.discStatus === '已解决' ? fb.status === '已解决' : fb.status !== '已解决')) &&
      (!term || [fb.feature, fb.text, fb.author, fb.createdAt].filter(Boolean).join('\n').toLowerCase().includes(term))
    );
    const openCount = all.filter(x => !isDiscResolved(x.status)).length;
    const doneCount = all.filter(x => isDiscResolved(x.status)).length;
    const fbOpenCount = guestFbAll.filter(x => x.status !== '已解决').length;
    const stBtns = [
      ['all', `全部 ${all.length + guestFbAll.length}`],
      ['未解决', `未解决 ${openCount + fbOpenCount}`],
      ['已解决', `已解决 ${doneCount + (guestFbAll.length - fbOpenCount)}`],
      ['访客反馈', `访客反馈 ${guestFbAll.length}`],
    ].map(([val, lbl]) => `<button type="button" class="seg-btn ${state.discStatus === val ? 'is-active' : ''}" onclick="CudyApp.discFilter('status',${esc(JSON.stringify(val))})">${lbl}</button>`).join('');
    const fbCards = filteredFb.map(fb => {
      const done = fb.status === '已解决';
      const guestLabel = fb.author && fb.author !== '匿名' ? `访客 · ${fb.author}` : '匿名访客';
      return `<article id="guest-fb-${esc(fb.id)}" class="card disc-card ${done ? 'is-resolved' : ''}">
        <div class="disc-head">
          <div class="disc-title-row">
            <button type="button" class="disc-resolve-pill ${done ? 'is-done' : ''}" onclick="CudyApp.toggleGuestFeedback(${esc(JSON.stringify(fb.id))})" title="${done ? '点击重新标为未解决' : '点击标记为已解决'}">${done ? '✓ 已解决' : '○ 未解决'}</button>
            <h3>【${esc(fb.feature || '整体体验')}】${esc(fb.author && fb.author !== '匿名' ? fb.author : '访客')}留言</h3>
          </div>
          <div class="disc-actions">
            <button type="button" class="disc-act-btn ${done ? '' : 'is-resolve'}" onclick="CudyApp.toggleGuestFeedback(${esc(JSON.stringify(fb.id))})">${done ? '重新打开' : '标记已解决'}</button>
            <button type="button" class="disc-act-btn" onclick="CudyApp.deleteGuestFeedback(${esc(JSON.stringify(fb.id))})">删除</button>
          </div>
        </div>
        <div class="disc-meta">
          <span class="stage-badge st-replied" style="font-size:11px;padding:1px 7px">${esc(guestLabel)}</span>
          <span>·</span>
          <span>${esc(fb.createdAt || '')}</span>
          <span>·</span>
          <span>功能：${esc(fb.feature || '整体体验')}</span>
          ${done && fb.resolvedBy ? `<span>·</span><span style="color:#15803d">✓ ${esc(fb.resolvedBy)} 已处理${fb.resolvedAt ? ` (${esc(fb.resolvedAt)})` : ''}</span>` : ''}
        </div>
        <div class="disc-body">${esc(fb.text || '').replace(/\n/g, '<br>')}</div>
      </article>`;
    }).join('');
    const cards = filtered.map(d => {
      const comments = Array.isArray(d.comments) ? d.comments : [];
      const done = isDiscResolved(d.status);
      return `<article id="team-discussion-${esc(d.id)}" class="card disc-card ${done ? 'is-resolved' : ''}">
        <div class="disc-head">
          <div class="disc-title-row">
            <button type="button" class="disc-resolve-pill ${done ? 'is-done' : ''}" onclick="CudyApp.discToggleResolved(${esc(JSON.stringify(d.id))})" title="${done ? '点击重新标为未解决' : '点击标记为已解决'}">${done ? '✓ 已解决' : '○ 未解决'}</button>
            <h3>${esc(d.title)}</h3>
          </div>
          <div class="disc-actions">
            <button type="button" class="disc-act-btn ${done ? '' : 'is-resolve'}" onclick="CudyApp.discToggleResolved(${esc(JSON.stringify(d.id))})">${done ? '重新打开' : '标记已解决'}</button>
            <button type="button" class="disc-act-btn" onclick="CudyApp.promoteDiscussionToRule(${esc(JSON.stringify(d.id))})" title="将讨论结论沉淀进部门资料与规范库">沉淀进资料库</button>
            <button type="button" class="disc-act-btn" onclick="CudyApp.editDiscussion(${esc(JSON.stringify(d.id))})">编辑</button>
          </div>
        </div>
        <div class="disc-meta">
          <span>${esc(d.author || '团队成员')}</span>
          <span>·</span>
          <span>${esc(d.createdAt || '')}</span>
          ${d.category ? `<span>·</span><span>${esc(d.category)}</span>` : ''}
          ${done && d.resolvedBy ? `<span>·</span><span style="color:#15803d">✓ ${esc(d.resolvedBy)} 已解决${d.resolvedAt ? ` (${esc(d.resolvedAt)})` : ''}</span>` : ''}
        </div>
        <div class="disc-body">${renderTeamContent(d.content || '')}</div>
        ${renderTeamFileChips(d.files)}
        <div class="disc-thread-wrap">
          ${comments.length ? `<div class="disc-thread">${comments.map(c => `<div class="disc-reply-row" data-comment-id="${esc(c.id || c.createdAt || '')}">
            <div class="disc-reply-meta"><b>${esc(c.author || '团队成员')}</b><small>${esc(c.createdAt || '')}</small><button type="button" class="disc-del-btn" onclick="CudyApp.deleteComment(${esc(JSON.stringify(d.id))},${esc(JSON.stringify(c.id))})" title="删除回复">×</button></div>
            <div class="disc-reply-text">${esc(c.text).replace(/\n/g, '<br>')}</div>
          </div>`).join('')}</div>` : ''}
          <form class="disc-composer" onsubmit="event.preventDefault();CudyApp.addComment(${esc(JSON.stringify(d.id))},this)">
            <input name="reply" maxlength="2000" required placeholder="补充意见或结论，回车发送…">
            <button type="submit">发送</button>
          </form>
        </div>
      </article>`;
    }).join('');
    return `<div class="team-shell">
      <div class="filter-bar team-toolbar">
        <div class="search-box"><input type="search" id="searchInput" placeholder="搜索讨论主题、内容或回复…" value="${esc(state.query)}"></div>
        <div class="seg-group" role="group">${stBtns}</div>
        <div class="filter-spacer"></div>
        <button type="button" class="primary" onclick="CudyApp.editDiscussion('')">＋ 发起讨论</button>
      </div>
      ${(fbCards || cards) ? `<div class="disc-list">${fbCards}${cards}</div>` : `<section class="card empty">
        <p style="margin:0 0 8px"><b>${onlyGuestFb ? '暂无访客匿名留言' : (term || state.discStatus !== 'all') ? '没有匹配的讨论' : '暂无内部讨论'}</b></p>
        <p class="muted" style="margin:0 0 14px;font-size:13px">${onlyGuestFb ? '访客在访客模式下提交的匿名功能反馈会自动显示在这里。' : '有问题、建议或流程调整想法都可以发在这里，达成一致后一键沉淀进资料库。'}</p>
        ${onlyGuestFb ? '' : '<button type="button" class="primary" onclick="CudyApp.editDiscussion(\'\')">＋ 发起第一条讨论</button>'}
      </section>`}
    </div>`;
  }

  function renderHomeTab() {
    const guest = state.guest;
    const odms = guest ? [] : state.odmCustomers;
    const rules = guest ? [] : libraryRules();
    const discs = guest ? [] : state.teamDiscussions || [];
    const openDiscs = discs.filter(d => !isDiscResolved(d.status)).length;
    const coopCount = odms.filter(r => r.status === '已合作').length;
    const followCount = odms.filter(r => r.status === '跟进中').length;
    const todoCount = odms.filter(r => r.status === '待开发').length;
    const regionsMap = new Map(ODM_GLOBAL_REGIONS.map(region => [region, { total: 0, coop: 0 }]));
    for (const r of odms) {
      const rg = odmRegionName(r.region);
      if (!regionsMap.has(rg)) regionsMap.set(rg, { total: 0, coop: 0 });
      const cur = regionsMap.get(rg);
      cur.total++;
      if (r.status === '已合作') cur.coop++;
    }
    const regionStats = [...regionsMap.entries()].sort((a, b) => b[1].total - a[1].total);
    const maxRegion = Math.max(1, regionStats[0]?.[1].total || 0);
    const activeRegionCount = regionStats.filter(([, info]) => info.total > 0).length;

    const coopPct = odms.length ? Math.round((coopCount / odms.length) * 100) : 0;

    return `
      <section class="home-hero">
        <div>
          <span class="eyebrow">Cudy ODM Workspace</span>
          <h1>Cudy ODM部门工作台</h1>
        </div>
        <div class="actions home-hero-actions">
          <button type="button" class="team-home-search" onclick="CudyApp.openSearch()" aria-label="搜索工作台" title="搜索工作台（Ctrl / ⌘ K）">
            <span class="team-search-icon" aria-hidden="true"></span>
            <span class="team-home-search-label">搜索工作台</span>
            <kbd>Ctrl / ⌘ K</kbd>
          </button>
          <button type="button" class="primary home-add-odm" onclick="${guest ? "CudyApp.guestLocked('新增 ODM 客户')" : "CudyApp.editOdm('')"}" aria-label="新增 ODM 客户">
            <span class="home-add-label">＋ 新增 ODM 客户</span><span class="home-add-icon" aria-hidden="true">＋</span>
          </button>
        </div>
      </section>

      <section class="kpi-grid">
        <button type="button" class="kpi-card" onclick="CudyApp.openOdmPreset('all','all')">
          <span class="kpi-label">ODM 客户总数</span>
          <div class="kpi-num">${guest ? '—' : odms.length}</div>
          <div class="kpi-sub">${guest ? '仅团队可见' : `覆盖 ${activeRegionCount} 个全球大区`}</div>
        </button>
        <button type="button" class="kpi-card is-won" onclick="CudyApp.openOdmPreset('all','已合作')">
          <span class="kpi-label"><span class="seg-dot d-已合作"></span>已合作</span>
          <div class="kpi-num">${guest ? '—' : coopCount}</div>
          <div class="kpi-sub">${guest ? '仅团队可见' : `占客户池 ${coopPct}%`}</div>
        </button>
        <button type="button" class="kpi-card is-follow" onclick="CudyApp.openOdmPreset('all','跟进中')">
          <span class="kpi-label"><span class="seg-dot d-跟进中"></span>跟进中</span>
          <div class="kpi-num">${guest ? '—' : followCount}</div>
          <div class="kpi-sub">活跃推进中项目</div>
        </button>
        <button type="button" class="kpi-card is-todo" onclick="CudyApp.openOdmPreset('all','待开发')">
          <span class="kpi-label"><span class="seg-dot d-待开发"></span>待开发</span>
          <div class="kpi-num">${guest ? '—' : todoCount}</div>
          <div class="kpi-sub">潜力客户储备池</div>
        </button>
      </section>

      <section class="ot-home">
        <b>ODM工具箱</b>
        <button onclick="CudyApp.tools(0)">智能装柜</button>
        <button onclick="CudyApp.tools(1)">单据核对</button>
        <button type="button" onclick="CudyApp.openDocsStudio()">商务制单</button>
        <button onclick="CudyApp.tools(2)">产品选型</button>
        <button onclick="CudyApp.tools(4)">汇率换算</button>
        <button type="button" class="ot-translation" onclick="CudyApp.tools(5)">AI 翻译</button>
        <button type="button" onclick="CudyApp.openMeetings()">录音整理</button>
        <button onclick="CudyApp.projects()">出货排期</button>${state.guest?'':'<button type="button" onclick="location.assign(\'./materials.html\')">备料提醒</button>'}
      </section>
      <section class="home-bento">
        <div class="home-bento-modules is-2x2">
          <button type="button" class="module-card" onclick="CudyApp.openOdmPreset('all','all')">
            <div>
              <div class="module-head">
                <span class="module-icon is-blue">▦</span>
                <span class="stage-badge st-won">${guest ? '仅开放资料' : `${odms.length} 家`}</span>
              </div>
              <div class="module-body">
                <b>ODM 客户表</b>
                <span class="desc">全球大区客户池、多负责人分配、状态与出货推进，点格子直接协同编辑。</span>
              </div>
            </div>
            <span class="module-foot">进入客户表 →</span>
          </button>
          <button type="button" class="module-card" onclick="CudyApp.switchTab('catalog')">
            <div>
              <div class="module-head">
                <span class="module-icon is-teal">⊞</span>
                <span class="stage-badge st-follow">${state.catData?.total || 452} 款</span>
              </div>
              <div class="module-body">
                <b>产品规格库</b>
                <span class="desc">全系硬件规格秒筛、品类专项筛选、一键直下官方规格书 PDF 与内部备注。</span>
              </div>
            </div>
            <span class="module-foot">进入规格库 →</span>
          </button>
          <button type="button" class="module-card" onclick="CudyApp.switchTab('rules')">
            <div>
              <div class="module-head">
                <span class="module-icon is-amber">§</span>
                <span class="stage-badge st-quote">${guest ? '仅开放资料' : `${rules.length} 条`}</span>
              </div>
              <div class="module-body">
                <b>部门资料与规范库</b>
                <span class="desc">商务规范、装柜/备料物流、报关平台账号地址、国家分工与部门文档上传查询。</span>
              </div>
            </div>
            <span class="module-foot">进入资料库 →</span>
          </button>
          <button type="button" class="module-card" onclick="CudyApp.switchTab('discussions')">
            <div>
              <div class="module-head">
                <span class="module-icon is-purple">◈</span>
                <span class="stage-badge st-replied">${guest ? '可匿名留言' : (() => { const fbOpen = (state.guestFeedbacks || []).filter(x => x.status !== '已解决').length; if (openDiscs && fbOpen) return `${openDiscs} 讨论中 · ${fbOpen} 访客反馈`; if (fbOpen) return `${fbOpen} 访客反馈`; return openDiscs ? `${openDiscs} 讨论中` : `${discs.length} 条`; })()}</span>
              </div>
              <div class="module-body">
                <b>ODM 内部讨论区</b>
                <span class="desc">${guest ? '欢迎对工作台任意功能提出建议或反馈（默认匿名署名）。' : '团队提意见、讨论问题与流程建议，达成共识后可一键沉淀进资料库。'}</span>
              </div>
            </div>
            <span class="module-foot">进入讨论区 →</span>
          </button>
          <button type="button" class="module-card" onclick="CudyApp.openProduction()">
            <div>
              <div class="module-head"><span class="module-icon is-teal" aria-hidden="true">▤</span></div>
              <div class="module-body"><b>生产进度表</b><span class="desc">按型号和工单查贴片、插件、组装、测试与包装进展。</span></div>
            </div>
            <span class="module-foot">查看生产进度 →</span>
          </button>
          <button type="button" class="module-card" onclick="CudyApp.openStock()">
            <div>
              <div class="module-head"><span class="module-icon is-emerald" aria-hidden="true">◫</span></div>
              <div class="module-body"><b>在库明细</b><span class="desc">查邮件正文旧版本实物库存、存卡结余与客户备货分布。</span></div>
            </div>
            <span class="module-foot">查看在库明细 →</span>
          </button>
          ${guest?'':`<button type="button" class="module-card" onclick="CudyApp.switchTab('balances')">
            <div><div class="module-head"><span class="module-icon is-teal">¥</span></div>
            <div class="module-body"><b>到期余额表</b><span class="desc">按客户、销售员和到期日查询应收款，分币种汇总。</span></div></div>
            <span class="module-foot">查询余额 →</span></button>`}
          <button type="button" class="module-card meeting-home" onclick="CudyApp.switchTab('meetings')">
            <span class="module-icon is-blue" aria-hidden="true">◷</span>
            <span><b>会议记录</b><span class="desc">周二 14:00 · 部门例会纪要与后续行动</span></span>
            <span class="module-foot">查看纪要 →</span>
          </button>
        </div>

        <div class="card home-panel home-bento-regions">
          <div class="home-panel-head">
            <div>
              <h3>ODM 全球大区分布</h3>
              <small class="muted">点击任意大区直接筛选对应客户</small>
            </div>
            <button type="button" class="ghost-btn" onclick="CudyApp.openOdmPreset('all','all')">查看总表 →</button>
          </div>
          <div class="region-bars">
            ${guest ? `<div class="region-demo-wrap">
              <div class="region-demo-bars" aria-hidden="true">
                ${[['欧洲大区', 86], ['亚太大区', 68], ['拉美大区', 54], ['中东非大区', 42], ['北美大区', 30]].map(([rg, pct]) => `<div class="region-bar-row is-demo">
                  <span class="region-bar-name">${rg}${renderRegionClockBadge(rg)}</span>
                  <span class="region-bar-track"><span class="region-bar-fill" style="width:${pct}%"></span></span>
                  <span class="region-bar-val"><b>—</b> 家</span>
                </div>`).join('')}
              </div>
              <div class="region-demo-overlay">
                <span class="region-demo-pill">🔒 示例示意图 · 真实客户分布仅团队可见</span>
              </div>
            </div>` : regionStats.map(([rg, info]) => `<button type="button" class="region-bar-row" onclick="CudyApp.openOdmPreset(${esc(JSON.stringify(rg))},'all')">
              <span class="region-bar-name">${esc(rg)}${renderRegionClockBadge(rg)}</span>
              <span class="region-bar-track" aria-hidden="true">${info.total ? `<span class="region-bar-fill" style="width:${Math.max(8, Math.round((info.total / maxRegion) * 100))}%"></span>` : ''}</span>
              <span class="region-bar-val"><b>${info.total}</b> 家${info.coop ? `<em> · ${info.coop} 合作</em>` : ''}</span>
            </button>`).join('')}
          </div>
        </div>
      </section>`;
  }

  let guestRequest = 0;
  async function loadGuestMaterials() {
    const request = ++guestRequest;
    state.guestStatus = 'loading';
    try {
      const records = await window.ODMMember.guestMaterials();
      if (!state.guest || request !== guestRequest) return;
      state.guestRecords = records;
      state.guestStatus = 'ready';
    } catch {
      if (!state.guest || request !== guestRequest) return;
      state.guestRecords = [];
      state.guestStatus = 'error';
    }
    render();
  }
  async function loadGuestFeedbacks() {
    if (state.guest || !state.token) return;
    try {
      const res = await window.ODMMember.guestFeedback({ action: 'list' });
      if (state.guest || !state.token) return;
      const next = Array.isArray(res?.records) ? res.records : [];
      const changed = JSON.stringify(next) !== JSON.stringify(state.guestFeedbacks || []);
      state.guestFeedbacks = next;
      if (changed) {
        saveDataSnapshot();
        if (state.tab === 'discussions' || state.tab === 'home') render();
      }
    } catch { /* ignore background feedback fetch error */ }
  }

  function defaultGuestFeedbackFeature() {
    if (state.tab === 'catalog') return '产品选型目录';
    if (state.tab === 'meetings') return '会议纪要';
    return '整体体验';
  }

  function guestFeedbackFormHtml(defaultFeature = defaultGuestFeedbackFeature(), inline = false) {
    const opts = GUEST_FB_FEATURES.map(f => `<option value="${esc(f)}"${f === defaultFeature ? ' selected' : ''}>${esc(f)}</option>`).join('');
    const curName = state.guestName || '';
    return `<form class="form-stack" onsubmit="event.preventDefault();CudyApp.submitGuestFeedbackForm(this,${inline ? 'true' : 'false'})">
      <div class="formgrid">
        <label>针对哪个功能<select name="feature">${opts}</select></label>
        <label>你的称呼（选填）<input name="author" maxlength="24" value="${esc(curName)}" placeholder="留空则显示「匿名」"></label>
      </div>
      <label>你的建议或反馈 *<textarea name="text" rows="${inline ? 4 : 5}" maxlength="1000" required placeholder="欢迎写下使用体验、发现的问题或希望新增的功能（最多 1000 字）…"></textarea></label>
      <p class="muted" style="margin:0;font-size:12.5px">署名将显示为 <b>${esc(curName || '匿名')}</b>（可在上方修改），提交后仅工作台团队可见。</p>
      <div class="modal-foot" style="padding-top:4px">
        <div></div>
        <div class="actions">
          ${inline ? '' : '<button type="button" onclick="document.getElementById(\'modal\').close()">取消</button>'}
          <button type="submit" class="primary">提交反馈</button>
        </div>
      </div>
    </form>`;
  }

  function renderGuestTab() {
    const allInSection = state.guestRecords.filter(r => r.section === state.tab);
    const records = allInSection.filter(r =>
      r.title.toLowerCase().includes(state.query.trim().toLowerCase()));
    const isDisc = state.tab === 'discussions';
    const hasOpenMaterials = allInSection.length > 0;
    return `<div class="page-head"><div><h1>${esc(tabTitles[state.tab])}</h1></div></div>
      <section class="card guest-access">
        <div class="guest-access-main">
          <div class="guest-access-icon" aria-hidden="true">🔒</div>
          <div class="guest-access-text">
            <strong>ODM 内部资料，你无权查看</strong>
            <span>${isDisc ? '团队内部讨论仅登录成员可见；你可以直接在下方匿名给工作台功能提建议。' : '该栏目仅对团队登录成员开放；如有管理员单独开放的资料，会展示在下方。'}</span>
          </div>
        </div>
        <div class="guest-access-actions">
          <button type="button" class="ghost-btn" onclick="CudyApp.switchTab('home')">← 返回主页</button>
          <button type="button" class="primary" onclick="CudyApp.logout()">登录团队账号</button>
        </div>
      </section>
      ${isDisc ? `<section class="card guest-panel guest-fb-card">
        <div class="guest-panel-head">
          <div>
            <h3>💬 匿名功能反馈 / 提建议</h3>
            <p class="muted">对工作台任意功能有想法或发现问题，欢迎匿名告诉我们。</p>
          </div>
        </div>
        ${guestFeedbackFormHtml('整体体验', true)}
      </section>` : ''}
      ${(hasOpenMaterials || state.guestStatus === 'loading' || state.guestStatus === 'error' || !isDisc) ? `<section class="card guest-panel">
        <div class="guest-panel-head">
          <div>
            <h3>已开放的访客资料</h3>
            <p class="muted">${hasOpenMaterials ? `当前共开放 ${allInSection.length} 项资料，点击即可查看或下载` : '管理员如开放了本栏目的公开资料，将展示在这里'}</p>
          </div>
          ${hasOpenMaterials ? `<div class="search-box guest-search-box"><input type="search" id="searchInput" placeholder="搜索已开放资料…" value="${esc(state.query)}"></div>` : ''}
        </div>
        ${state.guestStatus === 'loading' ? '<div class="guest-empty"><p role="status">正在读取开放资料…</p></div>' :
          state.guestStatus === 'error' ? '<div class="guest-empty"><p role="status">暂时无法读取开放资料</p><button type="button" class="ghost-btn" onclick="CudyApp.refresh()">重试</button></div>' :
          records.length ? `<div class="guest-records">${guestRecordButtons(records)}</div>` :
          `<div class="guest-empty">
            <div class="guest-empty-icon" aria-hidden="true">📂</div>
            <b>${state.query ? '没有符合条件的开放资料' : '暂无对外开放的资料'}</b>
            <p>${state.query ? '可以尝试更换关键词，或清空搜索查看全部。' : '目前该栏目没有设置公开副本，可返回主页浏览产品规格库与实用工具箱。'}</p>
          </div>`}
      </section>` : ''}`;
  }

  function guestDialog(title, body) {
    openModal(`<div class="modal-head"><h2>${esc(title)}</h2><button type="button" onclick="this.closest('dialog').close()" aria-label="关闭">×</button></div>${body}`);
  }

  function guestRecordButtons(records) {
    return records.map(record => `<button type="button" class="guest-rec-card" onclick="CudyApp.openGuestMaterial(${esc(JSON.stringify(record.id))})">
      <div class="guest-rec-title">${esc(record.title)}</div>
      <div class="guest-rec-foot">${record.file ? `<span>📎 ${esc(record.file.name)}</span>` : '<span>📄 图文资料</span>'}<em>查看 →</em></div>
    </button>`).join('');
  }

  async function openGuestRecord(id) {
    if (!state.guest) return;
    guestDialog('开放资料', '<p id="guestRecordLoading" role="status">正在读取…</p>');
    const pending = document.getElementById('guestRecordLoading');
    try {
      const records = await window.ODMMember.guestMaterials();
      if (!state.guest || !pending.isConnected || !modalEl.open) return;
      const record = records.find(item => item.id === id);
      if (!record) {
        guestDialog('ODM 内部资料，你无权查看', '<p>该资料可能已撤回。</p>');
        if (guestSections.includes(state.tab)) void loadGuestMaterials();
        return;
      }
      guestDialog(record.title, `<div class="guest-copy">${esc(record.text)}</div>${record.file ?
        `<button type="button" id="guestDownload" class="ghost-btn">下载 ${esc(record.file.name)}</button>` : ''}`);
      const download=modalEl.querySelector('#guestDownload');
      if(download)download.onclick=async()=>{
        download.disabled=true;
        try{await window.ODMMember.downloadGuestFile(record.id,record.file.name)}
        catch(e){toast(e.message)}
        finally{download.disabled=false}
      };
    } catch {
      if (pending.isConnected && modalEl.open) pending.textContent = '访客资料暂不可用，请重试。';
    }
  }

  function openGuestSearch() {
    if (modalEl.open || !state.guest) return;
    guestDialog('搜索工作台', '<div class="guest-panel"><label>搜索开放资料<input type="search" id="guestSearch"></label><p class="muted">产品型号也可以在产品规格库中搜索。</p><div id="guestSearchResults" class="guest-records" role="status">正在读取开放资料…</div></div>');
    const input = document.getElementById('guestSearch');
    const results = document.getElementById('guestSearchResults');
    input.focus();
    window.ODMMember.guestMaterials().then(records => {
      if (!results.isConnected || !modalEl.open) return;
      const update = () => {
        const query = input.value.trim().toLowerCase();
        const matches = records.filter(r => r.title.toLowerCase().includes(query));
        results.innerHTML = guestRecordButtons(matches) || '<p class="muted">没有符合条件的开放资料。</p>';
      };
      input.addEventListener('input', update);
      update();
    }).catch(() => { results.textContent = '访客资料暂不可用，请重试。'; });
  }

  async function manageGuestMaterials() {
    if (state.editor !== 'Louie' || !state.token) return;
    guestDialog('访客可见资料', '<p id="guestManagerLoading" role="status">正在读取…</p>');
    const pending = document.getElementById('guestManagerLoading');
    const session = state.token;
    try {
      const [records] = await Promise.all([
        window.ODMMember.guestMaterials(),
        !state.meetingReady ? loadMeetings() : null,
      ]);
      if (session !== state.token || !pending.isConnected || !modalEl.open) return;
      const list = records.map((record, index) => `<li><div><b>${esc(record.title)}</b><small>${esc(tabTitles[record.section])}</small></div>
        <button type="button" data-edit-guest="${index}">编辑或撤回</button></li>`).join('');
      guestDialog('访客可见资料', `<p class="muted">访客只会收到你确认开放的副本。团队原件单独保存。</p>
        <button type="button" class="primary" id="newGuestMaterial">＋ 开放一项资料</button>
        ${list ? `<ul class="guest-admin-list">${list}</ul>` : '<p>还没有对访客开放的资料。</p>'}`);
      document.getElementById('newGuestMaterial').onclick = () => editGuestMaterial();
      modalEl.querySelectorAll('[data-edit-guest]').forEach(button => {
        button.onclick = () => editGuestMaterial(records[Number(button.dataset.editGuest)]);
      });
    } catch (error) {
      if (pending.isConnected && modalEl.open) pending.textContent = error.message;
    }
  }

  function editGuestMaterial(record = null) {
    const sources = [
      ...libraryRules().map(r => ({ section: 'rules', title: r.title, text: r.content, files: r.files })),
      ...state.teamDiscussions.map(r => ({ section: 'discussions', title: r.title, text: r.content, files: r.files })),
      ...state.meetings.map(r => ({ section: 'meetings', title: r.title, text: r.content })),
      ...state.odmCustomers.map(r => ({ section: 'odm', title: r.name || r.company })),
    ].filter(r => r.title);
    guestDialog(record ? '编辑访客资料' : '开放一项资料', `<form class="form-stack guest-editor" id="guestEditor">
      ${record ? '' : `<label>从现有资料选取（可选）<select name="source"><option value="">新建访客副本</option>
        ${sources.map((r, i) => `<option value="${i}">${esc(tabTitles[r.section])}：${esc(r.title)}</option>`).join('')}</select></label>`}
      <label>访客栏目<select name="section">${guestSections.map(key =>
        `<option value="${key}" ${(record?.section ?? 'rules') === key ? 'selected' : ''}>${esc(tabTitles[key])}</option>`).join('')}</select></label>
      <label>开放标题<input name="title" maxlength="140" required value="${esc(record?.title)}"></label>
      <label>开放正文<textarea name="text" rows="5" maxlength="8000">${esc(record?.text)}</textarea></label>
      ${record?.file ? `<label class="guest-check"><input type="checkbox" name="keepFile" checked> 保留已开放附件 ${esc(record.file.name)}</label>` : ''}
      <label>从选中的资料取一个附件<select name="existing" disabled><option value="">不开放原附件</option></select></label>
      <label>或选择一个本地文件（最多 2 MiB）<input name="file" type="file" accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.png,.jpeg,.jpg,.webp"></label>
      <label class="guest-check"><input name="confirmed" type="checkbox" required> 我已核对标题、正文和附件，允许通过密码验证的访客查看或下载。</label>
      <p role="status" class="muted"></p>
      <div class="modal-foot"><div>${record ? '<button type="button" class="danger" id="withdrawGuest">撤回访客访问</button>' : ''}</div>
        <div class="actions"><button type="button" id="backGuestManager">返回</button><button class="primary" type="submit">开放给访客</button></div></div>
    </form>`);
    const form = document.getElementById('guestEditor');
    const fields = form.elements;
    const status = form.querySelector('[role=status]');
    let files = [];
    if (fields.source) fields.source.onchange = () => {
      const source = fields.source.value === '' ? null : sources[Number(fields.source.value)];
      if (source) {
        fields.section.value = source.section;
        fields.title.value = source.title.slice(0, 140);
        fields.text.value = typeof source.text === 'string' ? source.text.slice(0, 8000) : '';
      }
      files = (Array.isArray(source?.files) ? source.files : []).filter(f => f.path && f.name && f.size <= guestFileLimit);
      fields.existing.replaceChildren(new Option('不开放原附件', ''), ...files.map((file, i) => new Option(file.name, String(i))));
      fields.existing.disabled = !files.length;
      fields.confirmed.checked = false;
    };
    document.getElementById('backGuestManager').onclick = manageGuestMaterials;
    const submit = form.querySelector('[type=submit]');
    const withdraw = document.getElementById('withdrawGuest');
    const save = async remove => {
      const session = state.token;
      if (!session || state.editor !== 'Louie' || submit.disabled) return;
      submit.disabled = true;
      if (withdraw) withdraw.disabled = true;
      try {
        status.textContent = remove ? '正在撤回…' : '正在保存…';
        const input = { id: record?.id ?? crypto.randomUUID(), version: record?.version ?? null };
        if (remove) input.remove = true;
        else {
          Object.assign(input, { title: fields.title.value, section: fields.section.value, text: fields.text.value,
            keepFile: fields.keepFile?.checked === true, confirmed: fields.confirmed.checked });
          const chosen = fields.file.files[0];
          const existing = fields.existing.value === '' ? null : files[Number(fields.existing.value)];
          if (chosen && existing) throw Error('请在原附件和本地文件中只选择一个。');
          const blob = chosen || (existing && await fetchTeamFileBlob(existing.path, existing.mime, existing.name, existing.parts || 1, existing.size));
          if (blob) {
            if (blob.size > guestFileLimit) throw Error('单个附件最大 2 MiB。');
            input.file = { name: chosen?.name || existing.name, content: bytesToB64(new Uint8Array(await blob.arrayBuffer())) };
          }
        }
        if (session !== state.token || !form.isConnected || !modalEl.open) return;
        await window.ODMMember.changeGuestMaterial(input);
        if (session !== state.token || !form.isConnected || !modalEl.open) return;
        toast(remove ? '已撤回访客访问' : '已开放给访客');
        void manageGuestMaterials();
      } catch (error) {
        status.textContent = error.message;
      } finally {
        submit.disabled = false;
        if (withdraw) withdraw.disabled = false;
      }
    };
    form.onsubmit = event => { event.preventDefault(); void save(false); };
    if (withdraw) withdraw.onclick = () => { if (confirm('确认撤回访客对这项资料的访问？')) void save(true); };
  }

  let notifLimit = 30;
  function notifReadKey() {
    return `cudy_notif_read_v1_${(state.editor || 'member').toLowerCase()}`;
  }
  function getReadNotifs(suffix = '') {
    try {
      const arr = JSON.parse(localStorage.getItem(notifReadKey()+suffix) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch { return new Set(); }
  }
  function saveReadNotifs(set, suffix = '') {
    try { localStorage.setItem(notifReadKey()+suffix, JSON.stringify([...set])); return true; }
    catch { toast('浏览器存储不可用，消息状态未保存'); return false; }
  }
  function refreshUserMenu() {
    const badge=appEl.querySelector('.sf-version');
    if(badge&&window.ODMReleases)badge.textContent='ODM v'+window.ODMReleases.feed.version;
    const wrap = document.getElementById('userMenuWrap');
    if (!wrap || !state.editor || state.guest) return;
    const dropdown = wrap.querySelector('#userMenuDropdown');
    const open = dropdown.classList.contains('is-open');
    const top = dropdown.scrollTop, listTop = dropdown.querySelector('.ud-notif-list').scrollTop;
    wrap.outerHTML = renderUserMenuHtml();
    if (open) {
      CudyApp.toggleUserMenu();
      const menu = document.getElementById('userMenuDropdown');
      menu.scrollTop = top;
      menu.querySelector('.ud-notif-list').scrollTop = listTop;
    }
  }
  let materialFeed=[],materialOwner='',materialHealth='等待检查',materialBusy=false;
  async function checkMaterialAlerts(){
    if(state.editor!=='Louie'||state.guest||!state.token||materialBusy)return;
    const token=state.token;
    materialBusy=true;
    try{
      const {alerts,last}=await window.ODMMember.materialAlerts();
      if(state.token!==token)return;
      const seen=last?new Date(last).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'暂无记录';
      materialHealth='备料后台最近连接　'+seen+'（北京时间）';
      const groups=new Map();
      for(const a of alerts){
        const k=['material',a.owner,a.id,a.day].join(':');
        if(!groups.has(k))groups.set(k,[]);
        groups.get(k).push(a);
      }
      materialFeed=Array.from(groups,([key,list])=>{
        const a=list[0], labels={normal:'常规备料',early:'急单备料',ask:'长周期询期'};
        const status=[...new Set(list.map(x=>x.status))].join(' / ');
        const issue=/核查|未绑定|已过期|停止发送/.test(status);
        const events=list.map(x=>labels[x.kind]+(x.pre?'预告':'到期')+'（'+x.target+'）').join('、');
        return {kind:'material',nid:key+(issue?':'+status:''),targetId:key,time:a.day,priority:issue?6:5,
          title:a.owner+' · '+(a.order?a.order+' · ':'')+(list.every(x=>x.pre)?'备料预告':'备料提醒'),
          preview:[status,events,a.model,a.ship&&'出货 '+a.ship].filter(Boolean).join(' · ')};
      });
      if(!last||Date.now()-last>600000)materialFeed.unshift({kind:'material',nid:'mat-offline:'+last,targetId:'offline',priority:7,
        title:'备料邮件后台未连接',preview:materialHealth+'。请检查 Mac 电源、网络和本地程序。',time:'需检查'});
      materialOwner=token;
    }catch{
      if(state.token!==token)return;
      if(materialOwner!==token)materialFeed=[];
      materialHealth='备料后台状态读取失败';
      materialFeed=materialFeed.filter(x=>x.targetId!=='offline');
      materialFeed.unshift({kind:'material',nid:'mat-unavailable',targetId:'offline',priority:7,title:materialHealth,preview:'无法确认最新提醒，请检查网络。页面将在下一分钟重试。',time:'需检查'});
      materialOwner=token;
    }finally{materialBusy=false}
    refreshUserMenu();
  }
  function checkReleases() {
    if (!state.token || !state.editor || state.guest || document.visibilityState !== 'visible') return;
    const session=state.token;
    void checkMaterialAlerts();
    window.ODMReleases?.refresh(refreshUserMenu).then(()=>{
      if (session!==state.token || state.guest) return;
      window.ODMReleases.prompt(session,()=>state.token===session&&!state.guest,version=>{
        const read=getReadNotifs();
        read.add('release:'+version);
        saveReadNotifs(read);
        refreshUserMenu();
      });
    });
  }
  window.addEventListener('storage',e=>{
    if (e.key===notifReadKey() || e.key===notifReadKey()+':deleted') refreshUserMenu();
  });
  function buildUserNotifications() {
    const me = String(state.editor || '').trim().toLowerCase();
    const readSet = getReadNotifs();
    const deleted = getReadNotifs(':deleted');
    const items = [];
    if (me && !state.guest) for (const a of window.ODMReleases?.feed.announcements || []) {
      const nid = 'release:'+a.version;
      items.push({nid, kind:'release', targetId:a.version, unread:!readSet.has(nid), priority:4,
        title:'版本更新 · v'+a.version, time:a.date,
        preview:[...a.updates,...a.fixes].join(' · ').slice(0,90)});
    }
    const admin = me === 'louie' && !state.guest;
    for (const d of (state.teamDiscussions || [])) {
      if (!me || state.guest) break;
      const comments = Array.isArray(d.comments) ? d.comments : [];
      const isToolFeedback = toolTopics.some(tool => d.id === 'odm-tool-' + tool);
      const author = String(d.author || '').trim();
      const mine = author.toLowerCase() === me;
      // 工具反馈的首条内容已在 comments 里，避免重复提醒。
      if (admin && !mine && !isToolFeedback && d.id) {
        const nid = 'topic:' + d.id;
        items.push({
          nid, kind: 'topic', targetId: d.id, unread: !readSet.has(nid),
          title: `${author || '团队成员'} 发起了「${String(d.title || '讨论').slice(0, 24)}」`,
          preview: String(d.content || '').replace(/\s+/g, ' ').slice(0, 64),
          time: String(d.createdAt || ''),
        });
      }
      if (!admin && !mine && !comments.some(c => String(c.author || '').trim().toLowerCase() === me)) continue;
      for (const c of comments) {
        const who = String(c.author || '').trim();
        if (!who || who.toLowerCase() === me) continue;
        const nid = `disc:${d.id}:${c.id || c.createdAt || ''}`;
        items.push({
          nid,
          kind: 'disc',
          targetId: d.id,
          unread: !readSet.has(nid),
          title: isToolFeedback
            ? `${who} 提交了「${String(d.title || '工具箱').replace(/^ODM\s*工具箱\s*·\s*/, '').slice(0, 24)}」反馈`
            : `${who} 回复了「${String(d.title || '讨论').slice(0, 24)}」`,
          preview: String(c.text || '').replace(/\s+/g, ' ').slice(0, 64),
          time: String(c.createdAt || ''),
        });
      }
    }
    for (const fb of (state.guestFeedbacks || [])) {
      if (fb.status === '已解决') continue;
      const nid = `fb:${fb.id}`;
      const who = fb.author && fb.author !== '匿名' ? `访客 · ${fb.author}` : '匿名访客';
      items.push({
        nid,
        kind: 'fb',
        targetId: fb.id,
        unread: !readSet.has(nid),
        title: `${who} 留言【${fb.feature || '整体体验'}】`,
        preview: String(fb.text || '').replace(/\s+/g, ' ').slice(0, 64),
        time: String(fb.createdAt || ''),
      });
    }
    if(me==='louie'&&!state.guest&&materialOwner===state.token)for(const item of materialFeed)items.push({...item,unread:!readSet.has(item.nid)});
    const shipTasks = window.ODMMember?.getUrgentTasks?.() || [];
    for (const t of shipTasks) {
      const nid = `ship:${t.id}:${t.end}:${t.status}`;
      const badge = t.tier === 0 ? '🔴 排期逾期 · ' : t.tier === 1 ? '🟠 今日截止 · ' : '🟡 排期提醒 · ';
      const when = t.daysLeft < 0 ? `已逾期 ${-t.daysLeft} 天` : t.daysLeft === 0 ? '今天截止' : `还剩 ${t.daysLeft} 天`;
      items.push({
        nid,
        kind: 'shipment',
        targetId: t.projectId,
        unread: !readSet.has(nid),
        priority: t.tier === 0 ? 3 : t.tier === 1 ? 2 : 1,
        title: `${badge}${String(t.projectName || '出货项目').slice(0, 22)}`,
        preview: `${t.stepName}${t.owner ? `（${t.owner}）` : ''} · ${t.end} 截止`,
        time: when,
      });
    }
    items.sort((a, b) => (b.unread ? 1 : 0) - (a.unread ? 1 : 0) || (b.priority || 0) - (a.priority || 0) || b.time.localeCompare(a.time));
    return items.filter(n=>!deleted.has(n.nid));
  }
  function renderUserMenuHtml() {
    const name = state.editor || '成员';
    const initial = name.slice(0, 1).toUpperCase();
    const isAdmin = name === 'Louie';
    const roleLabel = isAdmin ? '✦ ODM 管理员' : 'ODM 团队成员';
    const notifs = buildUserNotifications();
    const unreadCnt = notifs.filter(n => n.unread).length;
    const notifListHtml = notifs.length ? notifs.slice(0, notifLimit).map(n => `
      <div class="ud-message">
      <button type="button" class="ud-notif-item ${n.unread ? 'is-unread' : ''}" onclick="CudyApp.openNotification(${esc(JSON.stringify(n.nid))},${esc(JSON.stringify(n.kind))},${esc(JSON.stringify(n.targetId))})">
        <div class="ud-notif-top">
          <span class="ud-notif-dot" aria-hidden="true"></span>
          <b>${esc(n.title)}</b>
        </div>
        <div class="ud-notif-preview">${esc(n.preview)}</div>
      </button>
      <div class="ud-message-tools">
        <span class="ud-notif-time">${esc(n.time)}</span>
        <button type="button" class="ud-link-btn" onclick="event.stopPropagation();CudyApp.changeNotif(${esc(JSON.stringify(n.nid))},${n.unread})">${n.unread?'标为已读':'标为未读'}</button>
        <button type="button" class="ud-link-btn ud-delete" title="仅从自己的消息列表移除" onclick="event.stopPropagation();CudyApp.changeNotif(${esc(JSON.stringify(n.nid))},'delete')">删除</button>
      </div></div>`).join('') : `<div class="ud-notif-empty">暂无消息</div>`;
    return `<div class="user-menu-wrap" id="userMenuWrap">
      <button type="button" class="user-menu-btn ${isAdmin ? 'is-admin' : ''}" id="userMenuBtn" aria-haspopup="menu" aria-expanded="false" onclick="event.stopPropagation();CudyApp.toggleUserMenu()">
        <span class="user-avatar" aria-hidden="true">${esc(initial)}</span>
        <span class="user-menu-name">${esc(name)}</span>
        ${isAdmin ? '<span class="admin-pill" aria-label="管理员">ADMIN</span>' : ''}
        ${unreadCnt ? `<span class="notif-badge" aria-label="${unreadCnt} 条未读消息">${unreadCnt > 99 ? '99+' : unreadCnt}</span>` : ''}
        <span class="user-menu-caret" aria-hidden="true">▾</span>
      </button>
      <div class="user-dropdown" id="userMenuDropdown" role="menu">
        <div class="ud-head ${isAdmin ? 'is-admin' : ''}">
          <span class="user-avatar is-lg" aria-hidden="true">${esc(initial)}</span>
          <div class="ud-user-info">
            <b>${esc(name)}</b>
            <small>${esc(roleLabel)}</small>
          </div>
          <div class="ud-version" ${window.ODMReleases?'':'hidden'}>
            <button class="ud-link-btn" title="查看更新记录" onclick="CudyApp.closeUserMenu();window.ODMReleases.show()">v${esc(window.ODMReleases?.feed.version || '2.4.0')}</button>
          </div>
        </div>
        <div class="ud-section ud-theme-sec">
          <div class="ud-sec-head">
            <span>🌓 显示外观</span>
            <div class="ud-mode-switch" role="group" aria-label="切换浅色或暗夜模式">
              <button type="button" class="ud-mode-btn ${state.colorMode !== 'dark' ? 'is-active' : ''}" data-mode-val="light" aria-pressed="${state.colorMode !== 'dark' ? 'true' : 'false'}" onclick="event.stopPropagation();CudyApp.setColorMode('light')">浅色</button>
              <button type="button" class="ud-mode-btn ${state.colorMode === 'dark' ? 'is-active' : ''}" data-mode-val="dark" aria-pressed="${state.colorMode === 'dark' ? 'true' : 'false'}" onclick="event.stopPropagation();CudyApp.setColorMode('dark')">暗夜</button>
            </div>
          </div>
          <div class="ud-sec-head" style="margin-top:10px">
            <span>🎨 个人主题色</span>
            <small class="muted" style="font-weight:400">${isAdmin ? '含管理员专属金' : '自动记住'}</small>
          </div>
          <div class="ud-theme-row" role="group" aria-label="选择个人主题色">
            ${availableThemes(name).map(t => `<button type="button" class="ud-swatch ${t.id === 'gold' ? 'is-gold' : ''} ${state.theme === t.id ? 'is-active' : ''}" data-theme-id="${t.id}" aria-pressed="${state.theme === t.id ? 'true' : 'false'}" title="${esc(t.name)}" style="--sw:${t.color}" onclick="event.stopPropagation();CudyApp.setTheme(${esc(JSON.stringify(t.id))})"><span class="sr-only">${esc(t.name)}</span></button>`).join('')}
          </div>
        </div>
        <div class="ud-section">
          <div class="ud-sec-head">
            <span>🔔 个人消息${unreadCnt ? ` (${unreadCnt})` : ''}</span>
            ${unreadCnt ? '<button type="button" class="ud-link-btn" onclick="event.stopPropagation();CudyApp.markAllNotifsRead()">全部已读</button>' : ''}
          </div>
          ${isAdmin&&materialOwner===state.token?'<small>'+esc(materialHealth)+'</small>':''}
          <div class="ud-notif-list">${notifListHtml}
            ${notifs.length>notifLimit?'<button class="ud-link-btn" onclick="event.stopPropagation();CudyApp.moreNotifs()">查看更多</button>':''}
          </div>
        </div>
        <div class="ud-section ud-actions">
          <button type="button" class="ud-item" role="menuitem" onclick="CudyApp.closeUserMenu();CudyApp.projects()">
            <span>📅 我的项目与出货排期</span>
            <span class="ud-alert-tag" data-my-alerts>查看</span>
          </button>
          ${name === 'Louie' ? `<button type="button" class="ud-item" role="menuitem" onclick="CudyApp.closeUserMenu();CudyApp.manageGuestMaterials()">
            <span>👁 访客可见资料</span>
            <small>管理</small>
          </button>` : ''}
          <button type="button" class="ud-item" role="menuitem" onclick="CudyApp.closeUserMenu();CudyApp.openChangePassword()">
            <span>🔑 修改个人密码</span>
          </button>
          <div class="ud-divider"></div>
          <button type="button" class="ud-item ud-danger" role="menuitem" onclick="CudyApp.closeUserMenu();CudyApp.logout()">
            <span>退出登录</span>
          </button>
        </div>
      </div>
    </div>`;
  }

  function renderSiteFooter(guest = false) {
    return `<footer class="site-footer">
      <div class="site-footer-inner">
        <div class="sf-grid">
          <div class="sf-brand">
            <div class="sf-logo"><span class="sf-mark" aria-hidden="true">C</span><b>Cudy ODM Workspace</b></div>
            <p class="sf-desc">多酷科技 · ODM 业务部内部协同与 AI 提效平台。<br>聚焦全球网通 ODM 客户推进、全系硬件选型、商务交付与团队知识沉淀。</p>
            <div class="sf-tags">
              <span>全链路权限隔离</span>
              <span>AI 效率引擎</span>
              <span>全员实时协同</span>
            </div>
          </div>
          <div class="sf-col">
            <h4>常用入口</h4>
            <button type="button" onclick="CudyApp.switchTab('home')">工作台主页</button>
            <button type="button" onclick="CudyApp.switchTab('catalog')">产品规格库（452 款）</button>
            <button type="button" onclick="CudyApp.switchTab('rules')">部门资料与规范库</button>
            <a href="https://www.cudy.com" target="_blank" rel="noopener noreferrer">Cudy 官方网站 ↗</a>
          </div>
          <div class="sf-col">
            <h4>开发与维护</h4>
            <p class="sf-meta"><b>策划与开发：</b>Louie · Cudy ODM 业务部</p>
            <p class="sf-meta"><b>技术架构：</b>Cloudflare Workers · 私有云数据仓 · AI 工具链</p>
            <p class="sf-meta"><b>反馈渠道：</b>${guest ? '<button type="button" class="sf-inline-btn" onclick="CudyApp.openGuestFeedback()">点此给工作台提建议 →</button>' : '<button type="button" class="sf-inline-btn" onclick="CudyApp.switchTab(\'discussions\')">前往 ODM 内部讨论区 →</button>'}</p>
          </div>
        </div>
        <div class="sf-bottom">
          <strong class="sf-version">ODM v${esc(window.ODMReleases?.feed.version||'2.4.0')}</strong>
          <span>© 2026 Cudy ODM Workspace · Designed &amp; Built by Louie</span>
          <span class="sf-status"><i></i>云端协同运行中 · ${guest ? '访客演示模式' : '团队成员模式'}</span>
        </div>
      </div>
    </footer>`;
  }

  function render() {
    if (!state.token && !state.guest) {
      guideVersion++;
      state.loaded=false; state.syncError='';
      state.sha=''; state.vpnGuidesSha='';
      state.odmCustomers=[]; state.customers=[]; state.teamRules=[]; state.vpnGuides=[];
      state.teamDiscussions=[]; state.catalogNotes={}; state.updatedAt='';
      meetingRequest++;
      state.meetings = []; state.meetingReady = false; state.meetingError = false;
      productionFilters={}; productionSelection='';
      stockFilters={}; stockSelection='';
      if (modalEl.querySelector('.meeting-tool, .odm-tools, .ds-wrap')) modalEl.close();
      if (document.getElementById('teamSearchInput')) {
        modalEl.close();
        modalEl.removeAttribute('aria-labelledby');
        modalEl.replaceChildren();
      }
      renderLogin();
      return;
    }
    if(state.guest){
      if (state.tab !== 'home' && !['stock','production','catalog'].includes(state.tab) && !guestSections.includes(state.tab)) state.tab = 'home';
      appEl.innerHTML=`<header class="topbar"><div class="topbar-inner">
        <div class="brand"><span class="brand-title">Cudy 工作台 · 访客${state.guestName ? `（${esc(state.guestName)}）` : ''}</span>
        ${state.tab !== 'home' ? `<button type="button" class="ghost-btn" onclick="CudyApp.switchTab('home')">← 返回主页</button><span class="brand-crumb">${esc(tabTitles[state.tab])}</span>` : ''}</div>
        <div class="topbar-right">${renderModeToggleBtn()}<button type="button" class="primary" onclick="CudyApp.openGuestFeedback()">💬 提建议 / 反馈</button><button type="button" class="ghost-btn" onclick="CudyApp.logout()">返回登录</button></div>
        </div></header><main class="container">
        ${state.tab === 'home' ? renderHomeTab() : state.tab === 'catalog' ? renderCatalogTab().replaceAll('官网 + 备注','官网').replaceAll('内部备注','') : state.tab==='stock'?renderStockTab():state.tab==='production'?renderProductionTab():renderGuestTab()}</main>${renderSiteFooter(true)}`;
      appEl.querySelectorAll('[onclick]').forEach(b=>{const h=b.getAttribute('onclick');if(h.includes('catOpenNote')||h.includes('catFilter(')&&h.includes('noted'))b.remove()});
    }else{
    if (!['home', 'odm', 'catalog', 'rules', 'meetings', 'discussions', 'production', 'stock','balances'].includes(state.tab)) state.tab = 'home';
    const tabTitle = Object.hasOwn(tabTitles, state.tab) ? tabTitles[state.tab] : '';
    const timeLabel = state.updatedAt ? new Date(state.updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '已连接';
    appEl.innerHTML = `
      <header class="topbar">
        <div class="topbar-inner">
          <div class="brand">
            <span class="brand-title" style="cursor:pointer" onclick="CudyApp.switchTab('home')">Cudy 工作台</span>
            ${state.tab !== 'home' ? `<button type="button" class="ghost-btn" onclick="CudyApp.switchTab('home')">← 返回主页</button><span class="brand-crumb">${esc(tabTitle)}</span>` : ''}
          </div>
          <div class="topbar-right">
            ${state.tab !== 'home' ? '<button type="button" class="ghost-btn" onclick="CudyApp.openSearch()" title="工作台搜索（Ctrl / ⌘ K）">搜索</button>' : ''}
            ${renderModeToggleBtn()}
            <button type="button" class="sync-pill sync-pill-btn" onclick="CudyApp.refresh()" ${state.busy ? 'disabled' : ''} title="资料最后修改时间 ${esc(timeLabel)} · 点击重新同步"><span class="sync-dot ${state.busy ? 'is-busy' : ''}"></span>${state.busy ? '同步中…' : state.syncError ? '同步失败，点击重试' : !state.loaded ? '等待同步' : '已同步 ↻'}</button>
            ${renderUserMenuHtml()}
          </div>
        </div>
      </header>
      <main class="container">
        ${state.syncError && !state.busy ? `<div role="alert" class="card" style="padding:14px;color:#92400e;background:#fffbeb">${esc(state.syncError)}。${state.loaded ? '当前展示上次成功读取的数据。' : ''} <button class="ghost-btn" onclick="CudyApp.refresh()">重新同步</button></div>` : ''}
        ${!state.loaded && ['home','odm','rules','discussions'].includes(state.tab) ? (state.busy ? '<div class="card empty">正在同步团队资料…</div>' : '') : state.tab === 'home' ? renderHomeTab() : state.tab === 'catalog' ? renderCatalogTab() : state.tab === 'rules' ? renderRulesTab() : state.tab === 'meetings' ? renderMeetingsTab() : state.tab === 'production' ? renderProductionTab() : state.tab === 'stock' ? renderStockTab() : state.tab==='balances'?renderBalanceTab() : state.tab === 'discussions' ? renderDiscussionsTab() : renderOdmTab()}
      </main>
      ${renderSiteFooter(false)}`;
    window.ODMMember.refresh();
    }
    if(state.tab==='balances'&&!state.guest)mountBalances();
    if (state.tab === 'production' || state.tab === 'stock') void refreshMailCheck();
    if (state.tab === 'production') mountProductionTab();
    if (state.tab === 'stock') void mountStockTab();
    modalEl.dispatchEvent(new Event('team-data-updated'));
    const input = document.getElementById('searchInput');
    if (input) {
      let composing = false;
      let timer = null;
      const applySearch = (val, pos) => {
        clearTimeout(timer);
        if (state.query === val) return;
        state.query = val;
        render();
        const el = document.getElementById('searchInput');
        if (el) {
          el.focus();
          const p = typeof pos === 'number' ? Math.min(pos, el.value.length) : el.value.length;
          try { el.setSelectionRange(p, p); } catch {}
        }
      };
      input.addEventListener('compositionstart', () => { composing = true; clearTimeout(timer); });
      input.addEventListener('compositionend', (e) => {
        composing = false;
        applySearch(e.target.value, e.target.selectionStart);
      });
      input.addEventListener('input', (e) => {
        if (composing || e.isComposing) return;
        const val = e.target.value;
        const pos = e.target.selectionStart;
        clearTimeout(timer);
        if (!val) { applySearch('', 0); return; }
        timer = setTimeout(() => applySearch(val, pos), 140);
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !composing && !e.isComposing) {
          e.preventDefault();
          applySearch(e.target.value, e.target.selectionStart);
        }
      });
    }
  }

  function openModal(html) {
    modalEl.innerHTML = html;
    if(state.guest)modalEl.querySelectorAll('.cat-note-box').forEach(b=>b.remove());
    modalEl.showModal();
  }

  const productionFolders = ['每日新机进度', 'SMT-DIP 排程', '生产排程', '生产日报'];
  const productionStages = ['贴片 / SMT', '插件 / DIP', '组装', '测试', '包装', '入库'];
  const productionFields = ['query','stage','folder','from','to'];
  let productionFilters = {}, productionSelection = '';
  let stockFilters = {}, stockSelection = '';
  let stockModuleRequest;
  function ensureStock() {
    if (window.ODMStock) return Promise.resolve();
    return stockModuleRequest ||= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './stock.js?v=6-1ce96fd9';
      script.onerror = () => { stockModuleRequest = null; script.remove(); reject(Error('在库明细组件加载失败，请重试')); };
      script.onload = () => window.ODMStock ? resolve() : script.onerror();
      document.head.append(script);
    });
  }
  function openProduction(query='', selected='') {
    if (!state.token && !state.guest) return;
    productionFilters={query};
    productionSelection=selected;
    window.CudyApp.switchTab('production');
  }
  function openStock(query='', selected='') {
    if (!state.token && !state.guest) return;
    stockFilters = query ? { ...stockFilters, query } : { ...stockFilters, query: '' };
    stockSelection = selected;
    window.CudyApp.switchTab('stock');
  }
  function mailCheckLabel(ts) {
    if (!Number.isFinite(ts) || ts <= 0) return '等待首次邮箱检查';
    const minutes = Math.max(0, Math.floor((Date.now() - ts) / 60000));
    const ago = minutes < 1 ? '刚刚' : minutes < 60 ? minutes + ' 分钟前' :
      minutes < 1440 ? Math.floor(minutes / 60) + ' 小时前' : Math.floor(minutes / 1440) + ' 天前';
    const stamp = new Date(ts + 8 * 3600000).toISOString().slice(5, 16).replace('T', ' ');
    return `<strong>${ago}检查了邮箱</strong><span>${stamp}</span>`;
  }

  function archiveTitle(title) {
    return `<div class="archive-heading"><h1>${title}</h1>
      <div class="mail-check" data-mail-check title="最近一次成功检查邮箱的时间（北京时间），与报表日期分开记录">正在读取邮箱检查时间…</div></div>`;
  }
  async function refreshMailCheck() {
    const badge=appEl.querySelector('[data-mail-check]');
    const view=state.tab;
    if (!badge || !['stock','production'].includes(view) || document.visibilityState!=='visible' || badge.dataset.loading) return;
    badge.dataset.loading='1';
    try {
      const {checkedAt}=await window.ODMMember.production({action:'mail-status',view});
      if (!badge.isConnected) return;
      badge.dataset.ts=String(checkedAt||0);
      badge.innerHTML=mailCheckLabel(checkedAt);
    } catch {
      const ts=Number(badge.dataset.ts);
      badge.innerHTML=ts?mailCheckLabel(ts)+'<span>刷新失败</span>':'暂时无法读取邮箱检查时间';
    } finally {
      delete badge.dataset.loading;
    }
  }
  function renderBalanceTab(){
    return `<div class="page-head"><div><h1>到期余额表</h1><p class="muted">每期按收件时间归档，按北京时间今天判断到期。金额来自当期报表，回款情况请以财务确认为准。</p></div></div>
    <section class="card production-page balances"><div class="production-filter">
    <label>报表收件时间<select name="report"></select></label>
    <label>关键词<input type="search" placeholder="客户、编号、备注…" maxlength="160"></label>
    <label>销售员<select name="seller"></select></label>
    <label>到期状态<select name="stage"><option value="">全部日期</option><option>已到期</option><option>今日到期</option><option>7天内到期</option><option>以后到期</option></select></label>
    <button type="button">重置到最新一期</button></div>
    <div role="status"></div><div class="balance-list"></div></section>`;
  }
  function mountBalances(){
    const page=appEl.querySelector('.balances');
    const init=()=>{if(page?.isConnected)window.ODMBalances.mount(page,esc)};
    if(window.ODMBalances)return init();
    const script=document.createElement('script');
    script.src='./balances.js?v=1';
    script.onload=init;
    script.onerror=()=>{page.querySelector('[role=status]').textContent='余额表加载失败，请刷新重试'};
    document.head.append(script);
  }
  function renderProductionTab() {
    const options=(key, values)=>values.map(value=>`<option${productionFilters[key]===value?' selected':''}>${esc(value)}</option>`).join('');
    return `<div class="page-head"><div>${archiveTitle('生产进度表')}
      <p class="muted">工单按最近收件日排序，工单内按工序日期排列。修改筛选条件后自动更新。</p>
    </div><button type="button" class="ghost-btn" onclick="CudyApp.openStock()">查看在库明细 →</button></div>
    <section class="card production-page">
      <form class="production-filter">
        <label>型号 / 工单号<input type="search" name="query" maxlength="160" placeholder="如 AX3000、MO 工单号" value="${esc(productionFilters.query||'')}"></label>
        <label>工序<select name="stage"><option value="">全部工序</option>${options('stage',productionStages)}</select></label>
        <label>来源<select name="folder"><option value="">全部生产资料</option>${options('folder',productionFolders)}</select></label>
        <label>收件起始日<input type="date" name="from" value="${esc(productionFilters.from||'')}"></label>
        <label>收件结束日<input type="date" name="to" value="${esc(productionFilters.to||'')}"></label>
        <button type="submit" class="primary">查询</button>
      </form>
      <p data-production-status role="status" class="muted"></p>
      <div data-production-results></div>
      <section data-production-source aria-label="邮件原文" hidden></section>
    </section>`;
  }
  function renderStockTab() {
    return `<div class="page-head"><div>${archiveTitle('在库明细')}
      <p class="muted">最新一期每分钟查询已归档的在库明细邮件。选择历史周报后将保留所选期数。</p>
    </div><button type="button" class="ghost-btn" onclick="CudyApp.openProduction()">查看生产进度表 →</button></div>
    <section class="card production-page stock-page">
      <form class="stock-filter">
        <label>物料编码 / 客户代码<input type="search" name="query" maxlength="160" placeholder="如 WR3000、M1300、NAB、CDO" value="${esc(stockFilters.query||'')}"></label>
        <label>周报期数<select name="snapshot"><option value="">最新一期</option></select></label>
        <label>库存状态<select name="avail">
          <option value="all">全部型号</option>
          <option value="available">仍有结余（可分配）</option>
          <option value="reserved">有客户备货</option>
          <option value="zero">已全部备货（结余 0）</option>
          <option value="diff">有差异或备注</option>
        </select></label>
        <div class="stock-filter-actions">
          <button type="submit" class="primary">查询</button>
          <button type="button" class="ghost-btn" data-stock-clear>重置</button>
          <button type="button" class="ghost-btn" data-stock-export>导出 CSV</button>
        </div>
      </form>
      <div class="stock-kpi-strip" data-stock-kpis></div>
      <div class="stock-note-bar" data-stock-notes hidden></div>
      <div class="stock-subtabs" data-stock-subtabs role="tablist" aria-label="在库明细分类"></div>
      <p data-stock-status role="status" class="muted">正在加载在库明细…</p>
      <div data-stock-results></div>
      <section data-stock-source aria-label="邮件正文原文" hidden></section>
    </section>`;
  }
  async function mountStockTab() {
    const page = appEl.querySelector('.stock-page');
    if (!page) return;
    try {
      await ensureStock();
      if (!page.isConnected || state.tab !== 'stock') return;
      window.ODMStock.mount(page, {
        filters: stockFilters,
        selectedKey: stockSelection,
        onStateChange: next => {
          const { selectedKey = '', ...rest } = next || {};
          stockFilters = rest;
          stockSelection = selectedKey;
        },
      });
    } catch (error) {
      if (page.isConnected) {
        const status = page.querySelector('[data-stock-status]');
        if (status) status.textContent = error.message || '在库明细组件加载失败，请刷新重试。';
      }
    }
  }
  function refreshArchiveTab() {
    if (state.token||state.guest) void refreshMailCheck();
    if(document.visibilityState!=='visible'||(!state.token&&!state.guest)||state.busy||isEditingActive())return;
    if(state.tab==='production'||state.tab==='stock')appEl.querySelector('.production-page')?.refreshArchive?.();
  }
  function productionTimeline(records) {
    const groups=new Map();
    records.forEach((r,index)=>{
      const order=String(r.order||'').normalize('NFKC').trim().toUpperCase();
      const known=order&&!/^(?:无|未知|未明确|暂无|待定|N\/A|NONE|NULL|[-—]+)$/.test(order);
      const key=known?order:index;
      if(!groups.has(key))groups.set(key,{order:known?order:'',models:new Set(),dates:new Map(),parts:[]});
      const g=groups.get(key);
      if(r.model)g.models.add(r.model);
      if(r.date&&(!g.latest||r.date>g.latest))g.latest=r.date;
      if(r.material){g.parts.push({r,index});return}
      const plan=String(r.plan||'').trim();
      const match=plan.match(/^(\d{4})[年./-](\d{1,2})[月./-](\d{1,2})日?$/);
      const dated=match?[match[1],match[2].padStart(2,'0'),match[3].padStart(2,'0')].join('-'):plan;
      const label=dated||r.end||'日期待确认';
      if(!g.dates.has(label))g.dates.set(label,{date:match?dated:r.end||'9999',events:new Map()});
      const events=g.dates.get(label).events;
      const id=JSON.stringify([r.model,r.process,r.kind,r.quantity,r.key,r.dateLabel,r.end,plan]);
      if(!events.has(id))events.set(id,{row:r,notes:new Map()});
      const notes=events.get(id).notes;
      const note=r.status||(r.fallback?'原文命中，展开核对':'');
      if(!notes.has(note))notes.set(note,index);
    });
    const rank=r=>productionStages.findIndex(stage=>r.process?.includes(stage));
    const cards=[...groups.values()].sort((a,b)=>(b.latest||'').localeCompare(a.latest||'')).map(g=>{
      // Collapse only presentation variants, never distinct regional or hardware versions.
      const aliases=new Map();
      for(const name of g.models){
        const key=name.toUpperCase().replace(/\s+PCBA$/,'').replace(/[_ ]+REV(?=\d)/,'_V').replace(/[_ ]+V(?=\d)/,'_V');
        if(!aliases.has(key)||name.endsWith(' PCBA'))aliases.set(key,name);
      }
      const models=[...aliases.values()];
      const parts=g.parts.sort((a,b)=>Number(b.r.amount>0)-Number(a.r.amount>0));
      const materials=parts.length?`<details class="mo-materials"><summary>欠料表与物料明细（${parts.length} 项）</summary>
        <small>按物料显示最近记录。交货数量与库存缺料数量按各自原表列示。</small>
        ${parts.map(({r,index})=>`<div><span>${esc(r.status)}</span><small>${r.plan?'排期 '+esc(r.plan)+' · ':''}收件 ${esc(r.date)}</small><button type="button" data-production-row="${index}">看原文</button></div>`).join('')}</details>`:'';
      const days=[...g.dates].sort((a,b)=>a[1].date.localeCompare(b[1].date));
      return `<details class="mo-card" data-mo-order="${esc(g.order)}"><summary class="mo-heading"><strong>${esc(g.order||'未注明工单号')}</strong><span>${esc(models.join(' · '))}</span>${days.length?'':'<small class="muted">仅物料记录</small>'}<small class="muted" style="margin-left:auto">最近收件 ${esc(g.latest||'—')}</small></summary>
        ${days.length?`<div class="mo-columns"><span>工序日期</span><div class="mo-event"><span>工序 / 记录性质 / 数量</span><span>进展与异常</span><span>收件日期 / 来源</span></div></div>
        <ol>${days.map(([,day])=>[...day.events.values()].sort((a,b)=>rank(a.row)-rank(b.row)).map(({row:r,notes})=>{
          const dateType=r.dateLabel||(r.kind==='计划 / 待处理'?'计划日期':'工序日期');
          const when=r.plan?`<small>${esc(dateType)}</small>${esc(r.plan)}`:r.end?'':'日期待确认';
          const entries=[...notes],multiple=entries.length>1;
          return `<li><b>${when}${r.end?`<small>计划完成</small>${esc(r.end)}`:''}</b><div class="mo-event"><div class="mo-step"><strong>${esc(r.process||'其他进展')}</strong>
            <span class="production-kind" data-kind="${esc(r.kind)}">${esc(r.kind)}</span>
            ${models.length>1?esc(r.model):''} ${esc(r.quantity)}</div>
            <div class="mo-notes">${entries.map(([note,i])=>`<div>${esc(note)}${multiple?` <button type="button" data-production-row="${i}">看原文</button>`:''}</div>`).join('')}</div>
            <div class="mo-source">收件 ${esc(r.date)} · ${esc(r.folder)}${multiple?'':` <button type="button" data-production-row="${entries[0][1]}">看原文</button>`}</div></div></li>`;
        }).join('')).join('')}</ol>`:''}${materials}</details>`;
    });
    return {html:cards.join(''),count:[...groups.values()].filter(g=>g.order).length};
  }

  function mountProductionTab() {
    const page=appEl.querySelector('.production-page');
    const form=page.querySelector('form'), status=page.querySelector('[data-production-status]');
    const results=page.querySelector('[data-production-results]'), source=page.querySelector('[data-production-source]');
    let searchVersion=0, detailVersion=0;
    async function openSource(key, snippet='') {
      const version=++detailVersion;
      source.hidden=false;
      source.textContent='正在读取原文…';
      try {
        const {record}=await window.ODMMember.production({action:'detail',key});
        if(!page.isConnected||version!==detailVersion)return;
        source.innerHTML=`<div class="production-source-head"><h2>${esc(record.subject||'邮件原文')}</h2><button type="button" data-close-source>收起</button></div>
          <p class="muted">${esc(record.date)} · ${esc(record.folder)}${record.files.length?' · '+esc(record.files.join('、')):''}</p>
          ${snippet?`<pre class="production-snippet">${esc(snippet)}</pre>`:''}
          ${record.summary?`<p>${esc(record.summary)}</p>`:''}
          ${record.warnings.length?`<p class="muted">${esc(record.warnings.join('；'))}</p>`:''}
          <details${snippet?'':' open'}><summary>查看本机提取的原文</summary><pre>${esc(record.evidence)}</pre></details>`;
        source.querySelector('[data-close-source]').onclick=()=>{productionSelection='';source.hidden=true;};
        source.scrollIntoView?.({block:'nearest'});
      }catch(error){if(page.isConnected&&version===detailVersion)source.textContent=error.message||'原文读取失败。';}
    }
    let lastQueryAt=0,autoTimer,currentPage=0;
    const filters=()=>Object.fromEntries(productionFields.map(key=>[key,form.elements[key].value.trim()]));
    page.refreshArchive=()=>{
      const pending=filters();
      if(!source.hidden||Date.now()-lastQueryAt<55000||productionFields.some(k=>pending[k]!==productionFilters[k]))return;
      void search(true);
    };
    async function search(background=false) {
      const version=++searchVersion;
      clearTimeout(autoTimer);
      const values=filters();
      if(values.from&&values.to&&values.from>values.to){status.textContent='起始日应在结束日之前。';return;}
      productionFilters=values;
      lastQueryAt=Date.now();
      if(!background){status.textContent='正在查询生产记录…';results.replaceChildren();}
      try{
        const {records,references=[],referenceCount=0,page:shown=0,pages=1}=await window.ODMMember.production({action:'progress',...values,page:currentPage});
        if(!page.isConnected||version!==searchVersion)return;
        currentPage=shown;
        const timeline=productionTimeline(records);
        const refs=references.length?`<details class="mo-materials mo-refs"><summary>未关联工单的参考记录（${referenceCount} 条）</summary>
          <small>原文未识别出唯一工单号，未计入工单进度。${referenceCount>references.length?'仅展示最近 '+references.length+' 条，请缩小筛选范围。':''}</small>
          ${references.map((r,i)=>`<div><span>${esc(r.status||r.model||r.source||r.folder)}</span><small>${esc(r.date)} · ${esc(r.folder)}</small><button type="button" data-production-row="${records.length+i}">看原文</button></div>`).join('')}</details>`:'';
        status.textContent=records.length?`当前结果 · ${timeline.count} 个工单 / 订单，${records.filter(r=>!r.material).length} 条进度${pages>1?' · 第 '+(shown+1)+' / '+pages+' 页':''}`:
          refs?'仅找到未关联工单的参考记录。':'没有找到已归档的生产记录。可以试试缩短型号关键词或清除筛选。';
        const pager=pages>1?`<div class="mo-heading"><button type="button" data-mo-page="${shown-1}" ${shown?'':'disabled'}>上一页</button><span>第 ${shown+1} / ${pages} 页</span><button type="button" data-mo-page="${shown+1}" ${shown+1<pages?'':'disabled'}>下一页</button></div>`:'';
        const expanded=new Set([...results.querySelectorAll('.mo-card[open]')].map(card=>card.dataset.moOrder).filter(Boolean));
        const openParts=new Set([...results.querySelectorAll('.mo-card .mo-materials[open]')].map(el=>el.closest('.mo-card').dataset.moOrder));
        const openRefs=results.querySelector('.mo-refs')?.open;
        results.innerHTML=pager+timeline.html+pager+refs;
        if(openRefs&&refs)results.querySelector('.mo-refs').open=true;
        for(const card of results.querySelectorAll('.mo-card')){
          if(expanded.has(card.dataset.moOrder))card.open=true;
          const parts=card.querySelector('.mo-materials');
          if(parts&&openParts.has(card.dataset.moOrder))parts.open=true;
        }
        const sources=records.concat(references);
        results.onclick=event=>{
          const nav=event.target.closest('[data-mo-page]');
          if(nav){currentPage=Number(nav.dataset.moPage);runQuery(false);form.scrollIntoView({block:'nearest'});return}
          const button=event.target.closest('[data-production-row]');
          if(!button)return;
          const record=sources[Number(button.dataset.productionRow)];
          productionSelection=record.key;
          void openSource(record.key,record.evidence);
        };
      }catch(error){if(page.isConnected&&version===searchVersion)status.textContent=error.message||'查询失败，请重试。';}
    }
    function runQuery(reset=true){
      if(!page.isConnected)return;
      if(reset)currentPage=0;
      productionSelection='';detailVersion++;source.hidden=true;void search();
    }
    form.oninput=event=>{
      clearTimeout(autoTimer);searchVersion++;
      if(!event.isComposing)autoTimer=setTimeout(()=>runQuery(),event.target.name==='query'?280:80);
    };
    form.onchange=event=>{if(event.target.name!=='query')runQuery()};
    form.onsubmit=event=>{event.preventDefault();runQuery()};
    void search();
    if(productionSelection)void openSource(productionSelection);
  }

  const teamSearchKinds = { odm: 'ODM 客户', catalog: '产品规格', rules: '部门资料', meetings: '会议记录', discussions: '内部讨论', production:'生产进度', stock:'在库明细' };
  const teamSearchAliases = [
    ['mtk', 'mediatek', '联发科', 'filogic'],
    ['realtek', '瑞昱', '瑞雨', 'ruiyu'],
  ];
  const normalizeTeamSearch = value => String(value ?? '').normalize('NFKC').toLowerCase()
    .replace(/\b(ax|be)\s+(\d{3,5})\b/g, '$1$2');
  const fileNames = items => (items || []).map(file => file.name);

  function teamSearchRows() {
    const rows = [];
    const add = (type, id, title, label, fields, preview) => {
      if (!title) return;
      rows.push({ type, id, title, label, preview, heading: normalizeTeamSearch(title),
        context: normalizeTeamSearch(label), body: normalizeTeamSearch(fields.join(' ')) });
    };
    for (const row of state.odmCustomers) {
      add('odm', row.id, row.name, [row.country, row.region, row.owner, row.status].filter(Boolean).join(' · '),
        [row.models, row.product, row.contact, row.contactInfo, row.progress, row.note, row.opportunity, row.type], row.models || row.product || row.progress);
    }
    for (const product of state.catData?.products || []) {
      const chips = catalogChipText(product.id);
      add('catalog', product.id, product.model, product.cat,
        [product._search, catNote(product.id), chips], chips || product.title);
    }
    for (const rule of visibleTeamRules()) {
      if (rule.id === toolboxPlanId) {
        add('rules', rule.id, 'ODM工具箱 · 待开发', '功能建议', [rule.title, rule.content], parseRuleTable(rule.content)?.rows.map(r=>r[1]).join(' · ') || rule.title);
        continue;
      }
      add('rules', rule.id, rule.title, [isDivisionTable(rule) ? '置顶分工表' : ruleGroup(rule), rule.author].filter(Boolean).join(' · '),
        [normRuleCat(rule.category), rule.content, ...fileNames(rule.files)], fileNames(rule.files).join(' · ') || rule.content);
    }
    for (const m of state.meetings) add('meetings', m.id, m.title, m.date, [m.content, m.actions], m.actions || m.content);
    for (const topic of state.teamDiscussions) {
      const comments = (topic.comments || []).flatMap(comment => [comment.author, comment.text]);
      add('discussions', topic.id, topic.title, [topic.category, topic.author, isDiscResolved(topic.status) ? '已解决' : '未解决'].filter(Boolean).join(' · '),
        [topic.content, ...comments, ...fileNames(topic.files)], topic.content || comments.join(' '));
    }
    return rows;
  }

  function findTeamResults(rows, query, scope) {
    const terms = normalizeTeamSearch(query).split(/[\s,，、]+/).filter(Boolean);
    if (!terms.length) return [];
    const variants = terms.map(term => teamSearchAliases.find(group => group.includes(term)) || [term]);
    return rows.flatMap(row => {
      if (scope !== 'all' && row.type !== scope) return [];
      let score = 0;
      for (const options of variants) {
        const weight = options.includes(row.heading) ? 16 : options.some(t => row.heading.includes(t)) ? 8 :
          options.some(t => row.context.includes(t)) ? 4 : options.some(t => row.body.includes(t)) ? 1 : 0;
        if (!weight) return [];
        score += weight;
      }
      return [{ row, score }];
    }).sort((a, b) => b.score - a.score).map(match => match.row);
  }

  function openTeamResult(row) {
    if (!state.token) return;
    state.tab = row.type;
    state.query = '';
    if (row.type === 'odm') {
      state.odmRegion = state.odmStatus = state.odmOwner = 'all';
    } else if (row.type === 'rules') {
      state.ruleCat = 'all';
    } else if (row.type === 'discussions') {
      state.discStatus = 'all';
    }
    render();
    if (row.type === 'catalog') {
      window.CudyApp.catOpenProduct(row.id);
      return;
    }
    const prefix = { odm: 'odm', rules: 'rule', meetings: 'meeting', discussions: 'discussion' }[row.type];
    const target = document.getElementById('team-' + prefix + '-' + row.id);
    if (!target) return;
    if (target.tagName === 'DETAILS') target.open = true;
    target.classList.add('team-search-target');
    target.scrollIntoView({ block: 'center', inline: 'nearest' });
  }

  function openTeamSearch() {
    if (!state.token || modalEl.open) return;
    openModal(`<div class="modal-head team-search-head">
      <h2 id="teamSearchTitle">搜索工作台</h2>
      <button type="button" data-team-search-close aria-label="关闭搜索">×</button>
    </div>
    <div class="team-search-fields">
      <input type="search" id="teamSearchInput" aria-label="搜索关键词" maxlength="160" placeholder="例如：印度、MTK AX3000、备料">
      <select aria-label="搜索范围"><option value="all">全部</option>${Object.entries(teamSearchKinds).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select>
    </div>
    <p class="team-search-status" role="status"></p><ul class="team-search-results"></ul>
    <button type="button" class="ghost-btn team-search-more" hidden>显示更多</button>`);
    const input = document.getElementById('teamSearchInput');
    modalEl.setAttribute('aria-labelledby', 'teamSearchTitle');
    const scope = modalEl.querySelector('select');
    const list = modalEl.querySelector('.team-search-results');
    const status = modalEl.querySelector('.team-search-status');
    const more = modalEl.querySelector('.team-search-more');
    let matches = [];
    let limit = 25;
    let cachedRows = null;
    let searchTimer = null;
    let productionQuery = '', productionRows = [], productionPending = false, productionError = '';
    let stockQuery = '', stockRows = [], stockPending = false, stockError = '';
    const getRows = () => (cachedRows ||= teamSearchRows());
    const draw = () => {
      if (!modalEl.open || !input.isConnected || !state.token) return;
      const query = input.value.trim();
      const wantsProduction = query && ['all','production'].includes(scope.value);
      const wantsStock = query && ['all','stock'].includes(scope.value);
      if(wantsProduction&&productionQuery!==query){
        productionQuery=query;productionRows=[];productionPending=true;productionError='';
        void window.ODMMember.production({action:'search',query}).then(result=>{
          if(productionQuery!==query||!input.isConnected)return;
          productionRows=(result.records||[]).map(r=>({type:'production',id:r.key,title:r.subject||r.folder,label:r.folder+' · '+r.date,preview:r.excerpt?.[0]||r.summary}));
        }).catch(()=>{if(productionQuery===query)productionError='生产进度暂时无法检索';})
          .finally(()=>{if(productionQuery===query){productionPending=false;draw();}});
      }
      if(wantsStock&&stockQuery!==query){
        stockQuery=query;stockRows=[];stockPending=true;stockError='';
        void window.ODMMember.production({action:'stock-search',query}).then(result=>{
          if(stockQuery!==query||!input.isConnected)return;
          stockRows=(result.records||[]).map(r=>({type:'stock',id:r.key,title:r.sku||r.subject,label:`${r.kind} · ${r.date}`,preview:r.summary}));
        }).catch(()=>{if(stockQuery===query)stockError='在库明细暂时无法检索';})
          .finally(()=>{if(stockQuery===query){stockPending=false;draw();}});
      }
      const all = query ? findTeamResults(getRows(), query, scope.value) : [];
      if(wantsStock)all.push(...(scope.value==='stock'?stockRows:stockRows.slice(0,6)));
      if(wantsProduction)all.push(...(scope.value==='production'?productionRows:productionRows.slice(0,8)));
      matches = all.slice(0, limit);
      status.textContent = query ? [
        all.length ? `找到 ${all.length} 项` : (wantsProduction&&productionPending)||(wantsStock&&stockPending)||(state.catLoading&&['all','catalog'].includes(scope.value)) ? '' : '没有匹配的结果',
        wantsStock ? stockPending ? '正在查找在库明细…' : stockError : '',
        wantsProduction ? productionPending ? '正在查找生产进度…' : productionError : '',
        ['all', 'catalog'].includes(scope.value) ? state.catLoading ? '正在加载产品规格…' : state.catError : '',
        state.busy && !state.loaded ? '正在同步团队资料…' : '',
      ].filter(Boolean).join(' · ') : '';
      list.innerHTML = matches.map((item, index) => `<li><button type="button" data-team-result="${index}">
        <strong>${esc(item.title)}</strong><small>${esc([teamSearchKinds[item.type], item.label].filter(Boolean).join(' · '))}</small>
        ${item.preview ? `<span>${esc(String(item.preview).replace(/\s+/g, ' ').slice(0, 170))}</span>` : ''}
      </button></li>`).join('');
      more.hidden = matches.length >= all.length;
    };
    const refreshRowsAndDraw = () => { cachedRows = null; draw(); };
    const choose = index => {
      const row = matches[index];
      if (!row || !state.token) return;
      modalEl.removeAttribute('aria-labelledby');
      if (row.type === 'production') {
        const query=input.value;
        modalEl.close();
        openProduction(query,row.id);
        return;
      }
      if (row.type === 'stock') {
        const query=input.value;
        modalEl.close();
        openStock(query,row.id);
        return;
      }
      if (row.type === 'rules' && row.id === toolboxPlanId) {
        modalEl.addEventListener('close', () => window.CudyApp.tools(3), {once:true});
        modalEl.close();
        return;
      }
      modalEl.close();
      openTeamResult(row);
    };
    input.addEventListener('input', event => {
      if (event.isComposing) return;
      clearTimeout(searchTimer);
      limit = 25;
      if (!input.value.trim()) { draw(); return; }
      searchTimer = setTimeout(draw, 90);
    });
    input.addEventListener('compositionend', () => { clearTimeout(searchTimer); limit = 25; draw(); });
    scope.addEventListener('change', () => { clearTimeout(searchTimer); limit = 25; draw(); });
    modalEl.querySelector('[data-team-search-close]').onclick = () => modalEl.close();
    more.onclick = () => { const first = matches.length; limit += 25; draw(); list.querySelector(`[data-team-result="${first}"]`)?.focus(); };
    list.onclick = event => {
      const button = event.target.closest('[data-team-result]');
      if (button) choose(Number(button.dataset.teamResult));
    };
    const onKey = event => {
      if (event.isComposing) return;
      if (event.key === 'Enter' && event.target === input) { clearTimeout(searchTimer); draw(); }
      if (!matches.length) return;
      const current = event.target.closest('[data-team-result]');
      if (event.key === 'Enter' && event.target === input) { event.preventDefault(); choose(0); }
      if ((current || event.target === input) && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
        event.preventDefault();
        const index = current ? Number(current.dataset.teamResult) + (event.key === 'ArrowDown' ? 1 : -1) : event.key === 'ArrowDown' ? 0 : matches.length - 1;
        if (index < 0) input.focus();
        else list.querySelector(`[data-team-result="${Math.min(matches.length - 1, index)}"]`)?.focus();
      }
    };
    modalEl.addEventListener('keydown', onKey);
    modalEl.addEventListener('team-data-updated', refreshRowsAndDraw);
    modalEl.addEventListener('close', () => {
      clearTimeout(searchTimer);
      modalEl.removeEventListener('keydown', onKey);
      modalEl.removeEventListener('team-data-updated', refreshRowsAndDraw);
      if (input.isConnected) {
        modalEl.removeAttribute('aria-labelledby');
        modalEl.replaceChildren();
      }
    }, { once: true });
    draw();
    input.focus();
    void loadMeetings();
    void ensureCatalogLoaded().then(refreshRowsAndDraw);
  }

  document.addEventListener('keydown', event => {
    if ((!state.token && !state.guest) || modalEl.open || event.isComposing || event.altKey || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
    event.preventDefault();
    window.CudyApp.openSearch();
  });

  function freightStore(session) {
    const url = `https://api.github.com/repos/${OWNER}/${DATA_REPO}/contents/files/freight/models.json`;
    function checkSession() {
      if (!session || state.token !== session || state.guest) throw Error('请重新登录团队账号');
    }
    return {
      async read() {
        checkSession();
        const {ok,data} = await ghApi(url, {cache:'no-store',signal:AbortSignal.timeout(20000)});
        if (!ok) throw Error('团队箱规暂时不可用');
        return {sha:data.sha, rows:JSON.parse(b64ToUtf8(data.content))};
      },
      async write(rows,sha) {
        checkSession();
        const content = utf8ToB64('[\n'+rows.map(r=>JSON.stringify(r)).join(',\n')+'\n]\n');
        const {ok,status,data} = await ghApi(url, {
          method:'PUT', signal:AbortSignal.timeout(45000),
          body:JSON.stringify({message:'更新智能装柜型号信息',content,sha,branch:'main'})
        });
        if (status===409 || status===422) throw Error('团队箱规已更新，请保留本次修改，重新打开后核对再保存');
        if (!ok || !data.content?.sha) throw Error('保存失败，请重试');
        return data.content.sha;
      }
    };
  }

  let toolboxRequest;
  function ensureToolbox() {
    if (window.ODMTools) return Promise.resolve();
    return toolboxRequest ||= new Promise((resolve,reject)=>{
      const script = document.createElement('script');
      script.src = './toolbox.js?v=63-ebb68d54';
      script.onerror = () => { toolboxRequest = null; script.remove(); reject(Error('工具箱加载失败，请重试')); };
      script.onload = () => window.ODMTools ? resolve() : script.onerror();
      document.head.append(script);
    });
  }
  let docsStudioRequest;
  let docsStudioCssRequest;
  function ensureDocsStudio() {
    const css = docsStudioCssRequest ||= new Promise(resolve => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = './docs-studio.css?v=1';
      link.onload = () => resolve();
      link.onerror = () => { docsStudioCssRequest = null; link.remove(); resolve(); };
      document.head.append(link);
    });
    const js = window.ODMDocsStudio ? Promise.resolve() : (docsStudioRequest ||= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './docs-studio.js?v=1';
      script.onerror = () => { docsStudioRequest = null; script.remove(); reject(Error('商务制单组件加载失败，请重试')); };
      script.onload = () => window.ODMDocsStudio ? resolve() : script.onerror();
      document.head.append(script);
    }));
    return Promise.all([css, js]);
  }
  // Warm the small tool bundle & product catalog on intent, without blocking the dashboard.
  for (const event of ['pointerover','focusin','pointerdown']) {
    appEl.addEventListener(event,e=>{
      if (state.token && e.target.closest?.('.ot-home') && !window.ODMTools) void ensureToolbox().catch(()=>{});
      if (state.token && e.target.closest?.('[onclick*="openDocsStudio"]') && !window.ODMDocsStudio) void ensureDocsStudio().catch(()=>{});
      if (state.token && e.target.closest?.('[onclick*="openStock"]') && !window.ODMStock) void ensureStock().catch(()=>{});
      if ((state.token || state.guest) && !state.catData && !state.catLoading && e.target.closest?.('[onclick*="switchTab(\'catalog\')"],[onclick*="tools(2)"],[onclick*="openDocsStudio"]')) void ensureCatalogLoaded();
    });
  }
  let toolClick=0;
  window.CudyApp = {
    openProduction,
    openStock,
    openGuestMaterial: openGuestRecord,
    manageGuestMaterials,
    guestLocked(title) {
      if (state.guest) guestDialog(title, '<p><strong>ODM 内部资料，你无权查看</strong></p><p>请使用团队账号登录后操作。</p>');
    },
    openAiTool(mode, date='') {
      if(!state.token || mode!=='meeting')return;
      const url=new URL(ATTACHMENT_ORIGIN);
      url.searchParams.set('ai',mode);
      if(/^\d{4}-\d{2}-\d{2}$/.test(date))url.searchParams.set('date',date);
      window.open(url.href,'_blank','noopener,noreferrer');
    },
    async tools(mode) {
      if (state.guest && [3, 5].includes(mode)) return window.CudyApp.guestLocked(mode === 5 ? 'AI 翻译' : '待开发');
      if (modalEl.open||(!state.token&&!(state.guest&&[0,1,2,4].includes(mode))))return;
      const click=++toolClick, session=state.token;
      const indicator=setTimeout(()=>{if(click===toolClick) toast('正在加载工具箱…');},500);
      try {
        await Promise.all([ensureToolbox(),mode===3&&!toolboxPlan()?guideRequest:null]);
      } catch (err) { toast(err.message); return; }
      finally { clearTimeout(indicator); }
      if (click!==toolClick || session!==state.token || modalEl.open) return;
      window.ODMTools.open(modalEl,mode,state.catData?.products || [],verifiedCatalogChips,{
        freight: mode===0 && session && !state.guest ? freightStore(session) : null,
        plan: toolboxPlan, priorities: toolPriorities, guideOwner: state.guest?'guest':state.editor,
        translate: state.guest?null:window.ODMMember.translate,
        translationKey: state.guest?null:window.ODMMember.translationKey,
        feedback: state.guest?null:{ read:toolFeedback, post:postToolFeedback, author:state.editor || '团队成员',
          uid:()=>uid('cm'), refresh:async()=>{
            if (!state.token || state.busy) return false;
            return await loadData(true);
          } },
        catalog: async () => { await Promise.race([ensureCatalogLoaded(), new Promise(resolve=>setTimeout(resolve,8000))]); return state.catData?.products || []; },
        edit(addRow, resume) {
          if (!state.token || !toolboxPlan()) return;
          window.CudyApp.editRule(toolboxPlanId,{addRow});
          modalEl.addEventListener('close', () => {
            if (state.token && !modalEl.open && toolboxPlan()) resume();
          }, {once:true});
        }
      });
    },
    setColorMode(mode) {
      applyColorMode(mode);
      toast(state.colorMode === 'dark' ? '已切换为暗夜模式' : '已切换为浅色模式');
    },
    toggleDarkMode() {
      applyColorMode(state.colorMode === 'dark' ? 'light' : 'dark');
      toast(state.colorMode === 'dark' ? '已切换为暗夜模式' : '已切换为浅色模式');
    },
    setTheme(id) {
      const t = availableThemes().find(x => x.id === id);
      if (!t) return;
      applyTheme(t.id, { persistRemote: true });
      toast(`已切换为「${t.name}」并同步到你的账号`);
    },
    toggleUserMenu() {
      const dd = document.getElementById('userMenuDropdown');
      const btn = document.getElementById('userMenuBtn');
      if (!dd) return;
      const open = dd.classList.toggle('is-open');
      if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    },
    closeUserMenu() {
      const dd = document.getElementById('userMenuDropdown');
      const btn = document.getElementById('userMenuBtn');
      if (dd) dd.classList.remove('is-open');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    },
    moreNotifs() { notifLimit += 30; refreshUserMenu(); },
    changeNotif(nid, action) {
      const suffix = action==='delete' ? ':deleted' : '';
      const set = getReadNotifs(suffix);
      if (action===false) set.delete(nid);
      else set.add(nid);
      if (saveReadNotifs(set, suffix)) refreshUserMenu();
    },
    markAllNotifsRead() {
      const set = getReadNotifs();
      for (const n of buildUserNotifications()) set.add(n.nid);
      if (!saveReadNotifs(set)) return;
      refreshUserMenu();
      toast('已将所有消息标为已读');
    },
    openNotification(nid, kind, targetId) {
      const set = getReadNotifs();
      if (nid) { set.add(nid); saveReadNotifs(set); }
      CudyApp.closeUserMenu();
      if (kind === 'release') {
        refreshUserMenu();
        window.ODMReleases.show(targetId);
        return;
      }
      if(kind==='material'){
        refreshUserMenu();
        const item=materialFeed.find(n=>n.nid===nid);
        if(state.editor==='Louie'&&!state.guest&&materialOwner===state.token&&item){
          openModal(`<form method="dialog" style="max-width:500px;padding:24px;overflow-wrap:anywhere"><h2>${esc(item.title)}</h2><p>${esc(item.time)} · ${esc(item.preview)}</p><p>${esc(materialHealth)}</p><p>“已交给邮件 App”仅表示本地已提交。如需核查，请在 Cudy 邮箱检查发件箱、已发送和退信。</p><button>关闭</button></form>`);
        }
        return;
      }
      if (kind === 'shipment') {
        location.assign('./shipment.html' + (targetId ? '#project=' + encodeURIComponent(targetId) : ''));
        return;
      }
      state.tab = 'discussions';
      state.query = '';
      state.discStatus = kind === 'fb' ? '访客反馈' : 'all';
      render();
      const domId = kind === 'fb' ? `guest-fb-${targetId}` : `team-discussion-${targetId}`;
      const topic = document.getElementById(domId);
      const replyId = kind === 'disc' && nid ? nid.slice(`disc:${targetId}:`.length) : '';
      const reply = replyId && topic && Array.from(topic.querySelectorAll('[data-comment-id]')).find(node => node.dataset.commentId === replyId);
      const el = reply || topic;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        topic.classList.add('is-flash');
        setTimeout(() => topic.classList.remove('is-flash'), 1800);
      }
    },
    openChangePassword() {
      if (state.guest || !state.token) return;
      openModal(`
        <div class="modal-head"><h2>修改个人密码</h2><button type="button" onclick="document.getElementById('modal').close()" aria-label="关闭">✕</button></div>
        <form id="changePassForm" class="form-stack">
          <p class="muted" style="margin:0;font-size:13px">当前账号：<b>${esc(state.editor)}</b>。修改后其他已登录设备将自动退出。</p>
          <label>当前密码 *<input type="password" name="oldPass" autocomplete="current-password" required></label>
          <label>新密码 *<input type="password" name="newPass" autocomplete="new-password" minlength="4" required placeholder="输入新密码"></label>
          <label>确认新密码 *<input type="password" name="repeatPass" autocomplete="new-password" minlength="4" required placeholder="再次输入新密码"></label>
          <div class="modal-foot">
            <div></div>
            <div class="actions">
              <button type="button" onclick="document.getElementById('modal').close()">取消</button>
              <button type="submit" class="primary">确认修改</button>
            </div>
          </div>
        </form>`);
      const form = document.getElementById('changePassForm');
      if (form) form.onsubmit = async (e) => {
        e.preventDefault();
        const oldPass = form.elements.oldPass.value;
        const newPass = form.elements.newPass.value;
        const repeatPass = form.elements.repeatPass.value;
        if (newPass !== repeatPass) { toast('两次输入的新密码不一致'); return; }
        const btn = form.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = '修改中…'; }
        try {
          const res = await window.ODMMember.changePassword(oldPass, newPass);
          if (res?.sid) state.token = res.sid;
          modalEl.close();
          toast('密码修改成功，请牢记新密码');
        } catch (err) {
          toast(err?.message || '修改失败，请重试');
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '确认修改'; }
        }
      };
    },
    openSearch() { if (state.guest) openGuestSearch(); else openTeamSearch(); },
    previewMeeting,
    async openDocsStudio() {
      if (state.guest) return window.CudyApp.guestLocked('商务制单');
      if (modalEl.open || !state.token) return;
      const click = ++toolClick, session = state.token;
      const indicator = setTimeout(() => { if (click === toolClick) toast('正在加载商务制单…'); }, 350);
      try { await ensureDocsStudio(); }
      catch (err) { toast(err.message); return; }
      finally { clearTimeout(indicator); }
      if (click !== toolClick || session !== state.token || modalEl.open) return;
      window.ODMDocsStudio.mount(modalEl, {
        show: openModal,
        catalog: async () => { await Promise.race([ensureCatalogLoaded(), new Promise(resolve => setTimeout(resolve, 8000))]); return state.catData?.products || []; },
        parsePo: window.ODMMember.parsePo,
        toast,
      });
    },
    openMeetings() {
      window.CudyApp.switchTab('meetings');
      if (!state.guest) previewMeeting();
    },
    async downloadMailAttachment(button) {
      if (button.disabled || !state.token) return;
      const { customer: customerId, mail: mailId, file: fileId } = button.dataset;
      const label = button.textContent;
      button.disabled = true;
      button.textContent = '准备下载…';
      try {
        const response = await window.ODMMember.teamFetch(ATTACHMENT_ORIGIN + '/api/team-mail-attachments/ticket', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + state.token },
          signal: AbortSignal.timeout(20000),
          body: JSON.stringify({ customerId, mailId, fileId }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || '暂时无法下载附件。');
        if (!/^\/team-mail-attachment\?ticket=[\w-]+\.[\w-]+$/.test(result.downloadPath)) throw new Error('下载地址无效。');
        const link = document.createElement('a');
        link.href = ATTACHMENT_ORIGIN + result.downloadPath;
        link.referrerPolicy = 'no-referrer';
        document.body.append(link);
        link.click();
        link.remove();
      } catch (error) {
        toast(error.name === 'TimeoutError' || error instanceof TypeError ? '附件连接超时或中断，请重试。' : error.message);
      } finally {
        button.disabled = false;
        button.textContent = label;
      }
    },

    switchTab(tab) {
      state.tab = tab; state.customerId = ''; state.query = '';
      if (tab === 'catalog') void ensureCatalogLoaded();
      if (state.guest && guestSections.includes(tab)) void loadGuestMaterials();
      if (!state.guest && tab === 'meetings') void loadMeetings();
      if (!state.guest && tab === 'discussions') void loadGuestFeedbacks();
      render();
    },
    openGuestFeedback(defaultFeature = '') {
      guestDialog('匿名提建议 / 功能反馈', guestFeedbackFormHtml(defaultFeature || defaultGuestFeedbackFeature(), false));
    },
    async submitGuestFeedbackForm(form, inline = false) {
      const btn = form.querySelector('button[type="submit"]');
      const feature = form.elements.feature?.value || '整体体验';
      const author = (form.elements.author?.value || '').trim().slice(0, 24);
      const text = (form.elements.text?.value || '').trim();
      if (!text) { toast('请填写留言内容'); return; }
      if (author) state.guestName = author;
      if (btn) { btn.disabled = true; btn.textContent = '提交中…'; }
      try {
        await window.ODMMember.submitGuestFeedback({ feature, text, author: author || '匿名' });
        if (form.elements.text) form.elements.text.value = '';
        if (!inline && modalEl.open) modalEl.close();
        if (state.guest) render();
        toast(`感谢反馈！已以「${author || '匿名'}」提交给工作台`);
      } catch (err) {
        toast(err?.message || '提交失败，请稍后重试');
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '提交反馈'; }
      }
    },
    async toggleGuestFeedback(id) {
      try {
        const res = await window.ODMMember.guestFeedback({ action: 'toggle', id });
        if (res?.record) {
          state.guestFeedbacks = (state.guestFeedbacks || []).map(x => x.id === id ? res.record : x);
          render();
          toast(res.record.status === '已解决' ? '已标记为已解决' : '已重新打开');
        }
      } catch (err) { toast(err?.message || '操作失败'); }
    },
    async deleteGuestFeedback(id) {
      if (!confirm('确定删除这条匿名访客留言？')) return;
      try {
        await window.ODMMember.guestFeedback({ action: 'remove', id });
        state.guestFeedbacks = (state.guestFeedbacks || []).filter(x => x.id !== id);
        render();
        toast('已删除留言');
      } catch (err) { toast(err?.message || '删除失败'); }
    },
    reloadCatalog() { state.catData = null; state.catError = ''; void ensureCatalogLoaded(); render(); },
    catFilter(key, val) {
      state.catLimit = 60;
      if (key === 'cat') { state.catCategory = val; state.catSubFeats = new Set(); }
      else if (key === 'wifi') state.catWifi = val;
      else if (key === 'cell') state.catCell = val;
      else if (key === 'port') state.catPort = val;
      else if (key === 'ram') state.catRam = val;
      else if (key === 'flash') state.catFlash = val;
      else if (key === 'cert') state.catCert = val;
      else if (key === 'country') { state.catCountry = val; if (val !== 'all') state.catCountryFilterOn = true; }
      else if (key === 'countryToggle') state.catCountryFilterOn = !state.catCountryFilterOn;
      else if (key === 'chip') state.catChip = val;
      else if (key === '3d') state.catOnly3D = !state.catOnly3D;
      else if (key === 'noted') state.catOnlyNoted = !state.catOnlyNoted;
      else if (key === 'sub') { if (state.catSubFeats.has(val)) state.catSubFeats.delete(val); else state.catSubFeats.add(val); }
      else if (key === 'feat') { if (state.catFeats.has(val)) state.catFeats.delete(val); else state.catFeats.add(val); }
      else if (key === 'reset') {
        state.catCategory = 'all'; state.catWifi = 'all'; state.catCell = 'all'; state.catPort = 'all';
        state.catRam = 'all'; state.catFlash = 'all'; state.catCert = 'all'; state.catCountry = 'all'; state.catCountryFilterOn = true; state.catChip = 'all'; state.catOnlyNoted = false; state.catOnly3D = false; state.catFeats = new Set(); state.catSubFeats = new Set(); state.query = '';
      }
      render();
    },
    catMore() { state.catLimit += 80; render(); },
    catToggleCompare(id) {
      const idx = state.catCompare.indexOf(id);
      if (idx >= 0) state.catCompare.splice(idx, 1);
      else {
        if (state.catCompare.length >= 4) { toast('最多同时对比 4 款产品'); return; }
        state.catCompare.push(id);
      }
      render();
    },
    catClearCompare() { state.catCompare = []; render(); },
    async catCopy(id, lang = 'zh') {
      const p = (state.catData?.products || []).find(x => x.id === id);
      if (!p) return;
      try {
        await navigator.clipboard.writeText(formatCatCopy(p, lang));
        toast(lang === 'en' ? '已复制英文规格摘要，可直接贴进回复邮件' : '已复制中文规格摘要');
      } catch { toast('复制失败，请手动复制'); }
    },
    catImgZoom(mode) {
      const img = document.getElementById('catZoomImg');
      const lbl = document.getElementById('catZoomLbl');
      if (!img) return;
      let z = Number(img.dataset.zoom || '1');
      if (mode === 'toggle') z = z === 1 ? 1.8 : 1;
      else if (mode === 'in') z = Math.min(3, +(z + 0.4).toFixed(2));
      else if (mode === 'out') z = Math.max(1, +(z - 0.4).toFixed(2));
      else z = 1;
      img.dataset.zoom = String(z);
      img.style.width = z === 1 ? 'auto' : `${Math.round(z * 100)}%`;
      img.style.maxHeight = z === 1 ? '68vh' : 'none';
      img.style.maxWidth = z === 1 ? '100%' : 'none';
      img.classList.toggle('is-zoomed', z > 1);
      if (lbl) lbl.textContent = z === 1 ? '适合窗口' : `${Math.round(z * 100)}%`;
    },
    async catDownloadImg(id) {
      const p = (state.catData?.products || []).find(x => x.id === id);
      if (!p?.img) { toast('该型号暂无官网产品图'); return; }
      const full = catFullImgUrl(p.img);
      const ext = (full.match(/\.([a-z0-9]+)(?:\?|$)/i)?.[1] || 'png').toLowerCase();
      const fname = `${String(p.model || p.id).replace(/[^a-zA-Z0-9._-]+/g, '_')}.${ext}`;
      try {
        const res = await fetch(full, { signal: AbortSignal.timeout(25000) });
        if (!res.ok) throw new Error('http');
        const blob = await res.blob();
        const obj = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = obj; a.download = fname; document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(obj), 4000);
        toast(`已开始下载 ${p.model} 产品图`);
      } catch {
        window.open(full, '_blank', 'noopener,noreferrer');
        toast('已在新标签打开高清原图，可直接右键保存');
      }
    },
    catOpenImage(id, fromSpec = false) {
      const p = (state.catData?.products || []).find(x => x.id === id);
      if (!p?.img) { toast('该型号暂无官网产品图'); return; }
      const full = catFullImgUrl(p.img);
      openModal(`<div class="modal-head"><div style="min-width:0"><h3>${esc(p.model)} · 产品高清图</h3><small class="muted">${esc(p.title)}（点击图片可放大 / 还原）</small></div><div class="actions">${modelLink(p)}${fromSpec ? `<button type="button" class="ghost-btn" onclick="CudyApp.catOpenProduct(${esc(JSON.stringify(p.id))})">← 返回规格</button>` : ''}<button type="button" class="ghost-btn" onclick="CudyApp.catImgZoom('out')" title="缩小">－</button><button type="button" class="ghost-btn" id="catZoomLbl" onclick="CudyApp.catImgZoom('reset')" title="重置缩放">适合窗口</button><button type="button" class="ghost-btn" onclick="CudyApp.catImgZoom('in')" title="放大">＋</button><button type="button" class="primary" onclick="CudyApp.catDownloadImg(${esc(JSON.stringify(p.id))})">↓ 下载原图</button><button type="button" onclick="document.getElementById('modal').close()">✕</button></div></div>
        <div class="cat-img-stage"><img id="catZoomImg" data-zoom="1" src="${esc(full)}" alt="${esc(p.model)}" onclick="CudyApp.catImgZoom('toggle')" title="点击放大 / 还原"></div>`);
    },
    catAppendChip(elId, tag) {
      const ta = document.getElementById(elId);
      if (!ta) return;
      const cur = ta.value.trim();
      ta.value = cur ? `${cur} | ${tag}` : tag;
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    },
    async catSaveNote(id, text, closeAfter = false) {
      if (!/^[\w-]{1,120}$/.test(id)) return;
      const v = String(text ?? '').trim().slice(0, 2000);
      const ok = await persist(({ catalogNotes }) => {
        const next = { ...(catalogNotes || {}) };
        if (v) next[id] = v;
        else delete next[id];
        return { catalogNotes: next };
      }, v ? `Update catalog note ${id}` : `Clear catalog note ${id}`);
      if (ok && closeAfter) modalEl.close();
      const st = document.getElementById('catNoteStatus');
      if (ok && st) { st.textContent = v ? '已保存至云端 ✓' : '已清空'; setTimeout(() => { if (st) st.textContent = ''; }, 2200); }
      const clr = document.getElementById('catNoteClear');
      if (ok && clr) clr.hidden = !v;
    },
    catOpenNote(id) {
      if(!state.token)return;
      const p = (state.catData?.products || []).find(x => x.id === id);
      if (!p) return;
      const cur = catNote(p.id);
      openModal(`<div class="modal-head"><div><h3>${esc(p.model)} · 内部备注</h3><small class="muted">${esc(p.title)}（仅团队私有云端可见，支持在规格库直接搜索备注）</small></div><button type="button" onclick="document.getElementById('modal').close()">✕</button></div>
        <form id="catNoteForm" class="form-stack" style="margin-top:12px">
          <label>型号备注 / 定制背景<textarea id="catModalNote" name="note" rows="5" maxlength="2000" placeholder="例如：芯片 MT7981B，专为 XX 客户开发、支持定制外壳/固件、已过 XX 认证、底价区间等…">${esc(cur)}</textarea></label>
          <div class="cat-chip-quick"><span>快捷标芯片：</span>${['芯片：MTK ', '芯片：高通 Qualcomm ', '芯片：博通 Broadcom ', '芯片：瑞昱 Realtek ', '芯片：达发 Airoha ', '芯片：Intel '].map(t => `<button type="button" class="ghost-btn" onclick="CudyApp.catAppendChip('catModalNote',${esc(JSON.stringify(t))})">＋ ${esc(t.replace('芯片：', '').trim())}</button>`).join('')}</div>
          <div class="modal-foot">
            <div>${cur ? `<button type="button" class="danger" onclick="CudyApp.catSaveNote(${esc(JSON.stringify(p.id))},'',true)">清空备注</button>` : ''}</div>
            <div class="actions"><button type="button" onclick="document.getElementById('modal').close()">取消</button><button type="submit" class="primary">保存备注</button></div>
          </div>
        </form>`);
      const form = document.getElementById('catNoteForm');
      const ta = form?.querySelector('textarea');
      ta?.focus();
      ta?.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); form.requestSubmit(); } });
      if (form) form.onsubmit = async (e) => { e.preventDefault(); await CudyApp.catSaveNote(p.id, ta?.value || '', true); };
    },
    async catDownloadPdf(url, fallbackName = 'Cudy_Datasheet.pdf') {
      if (!url) return;
      const rawName = decodeURIComponent(String(url).split('/').pop()?.split('?')[0] || '') || fallbackName;
      const fname = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
      toast(`正在下载 ${fname}…`);
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
        if (!res.ok) throw new Error('http');
        const blob = await res.blob();
        const obj = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = obj; a.download = fname; document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(obj), 5000);
        toast(`已开始下载 ${fname}`);
      } catch {
        window.open(url, '_blank', 'noopener,noreferrer');
        toast('已在新标签打开规格书 PDF');
      }
    },
    catDownloadDs(id) {
      const p = (state.catData?.products || []).find(x => x.id === id);
      if (!p) return;
      const list = catDatasheets(p);
      if (list.length === 1) {
        void CudyApp.catDownloadPdf(list[0].u, `${String(p.model || p.id).replace(/[^a-zA-Z0-9._-]+/g, '_')}_Datasheet.pdf`);
        return;
      }
      if (list.length > 1) {
        openModal(`<div class="modal-head"><div><h3>${esc(p.model)} · 选择规格书版本下载</h3><small class="muted">该型号在 Cudy 官网有 ${list.length} 个地区/版本 Datasheet，点击即可直接下载 PDF</small></div><button type="button" onclick="document.getElementById('modal').close()">✕</button></div>
          <div style="display:grid;gap:8px;margin-top:12px">${list.map(d => `<button type="button" class="primary" style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px" onclick="CudyApp.catDownloadPdf(${esc(JSON.stringify(d.u))},${esc(JSON.stringify(String(p.model || p.id) + '_Datasheet.pdf'))})"><span>📄 ${esc(d.l)}</span><span>↓ 直接下载 PDF</span></button>`).join('')}</div>
          <div class="modal-foot" style="margin-top:14px"><a class="ghost-btn" href="${esc(catDownloadCenterUrl(p))}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">去官网下载中心（含固件/指南）↗</a><button type="button" onclick="document.getElementById('modal').close()">关闭</button></div>`);
        return;
      }
      window.open(catDownloadCenterUrl(p), '_blank', 'noopener,noreferrer');
      toast('该型号官网未单列 Datasheet PDF，已为你打开官网下载中心');
    },
    catOpenProduct(id) {
      const p = (state.catData?.products || []).find(x => x.id === id);
      if (!p) return;
      const dsList = catDatasheets(p);
      const dlCenter = catDownloadCenterUrl(p);
      const curNote = catNote(p.id);
      const quick = [
        ['产品大类', p.cat], ['处理器 CPU', p.cpu || '官网未单列'],
        ...(verifiedCatalogChips[p.id] || []), ['内存 RAM', p.ram || '官网未单列'],
        ['闪存 Flash', p.flash || '官网未单列'], ['无线规格', [p.wifiGen, p.wifiSpeeds].filter(Boolean).join(' · ') || '—'],
        ['蜂窝制式', p.cellular || '—'], ['蜂窝频段', p.cellBands || '—'], ['网口与接口', p.ports || '—'],
        ['天线', p.antennas || '—'], ['PoE 预算', p.poeBudget || '—'],
        ['传输 / 覆盖距离', p.range || '—'], ['防护 / 工作温度', [p.ipRating, p.opTemp].filter(Boolean).join(' · ') || '—'],
        ['安装方式', p.install || '—'], ['品类核心指标', (p.catSpecs || []).join(' · ') || '—'],
        ['认证', p.certs || '—'], ['装箱数', p.carton || '—'],
      ].filter(([, v]) => v && v !== '—');
      const secHtml = (p.specs || []).length
        ? p.specs.map(sec => `<div class="cat-sec"><h4>${esc(sec.s)}</h4><table class="cat-kv"><tbody>${sec.rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div>`).join('')
        : '<p class="muted">该产品官网页面暂无详细参数表，可点击右上角打开官网原页查看。</p>';
      openModal(`<div class="modal-head"><div style="display:flex;align-items:center;gap:12px;min-width:0">${catThumbHtml(p.img, 'cat-thumb-lg', p.id, true)}<div style="min-width:0"><h3>${esc(p.model)}</h3><small class="muted">${esc(p.title)}${p.img ? ' · 点击左侧图片可放大/下载' : ''}</small></div></div><div class="actions">${modelLink(p)}${p.img ? `<button type="button" class="ghost-btn" onclick="CudyApp.catOpenImage(${esc(JSON.stringify(p.id))},true)">放大 / 下载图</button>` : ''}<button type="button" class="ghost-btn" onclick="CudyApp.catCopy(${esc(JSON.stringify(p.id))},'en')">复制英文</button><button type="button" class="ghost-btn" onclick="CudyApp.catCopy(${esc(JSON.stringify(p.id))},'zh')">复制中文</button>${dsList.length ? `<button type="button" class="primary" onclick="CudyApp.catDownloadDs(${esc(JSON.stringify(p.id))})" title="直接下载官网 Datasheet PDF">↓ 规格书 PDF${dsList.length > 1 ? ` (${dsList.length})` : ''}</button>` : `<a class="primary" href="${esc(dlCenter)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;padding:7px 12px;border-radius:8px;font-size:12.5px">下载中心 ↗</a>`}<a class="ghost-btn" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">官网原页 ↗</a><button type="button" onclick="document.getElementById('modal').close()">✕</button></div></div>
        <div class="cat-modal-body">${p.features?.length ? `<div class="cat-tags" style="margin-bottom:12px">${p.features.map(f => `<span class="model-chip">${esc(f)}</span>`).join('')}</div>` : ''}<div class="cat-note-box"><div class="cat-note-head"><b>📝 内部备注 / 定制背景</b><div class="actions"><span id="catNoteStatus" class="cat-note-status" role="status"></span><button type="button" id="catNoteClear" class="ghost-btn" ${curNote ? '' : 'hidden'} onclick="const el=document.getElementById('catDetailNote');if(el)el.value='';CudyApp.catSaveNote(${esc(JSON.stringify(p.id))},'',false)">清空</button><button type="button" class="primary" onclick="CudyApp.catSaveNote(${esc(JSON.stringify(p.id))},document.getElementById('catDetailNote')?.value||'',false)">保存备注</button></div></div><textarea id="catDetailNote" rows="2" maxlength="2000" placeholder="自己记录这个型号的专属信息，比如：芯片 MT7981B、专为哪家客户开发、客制化差异、底价区间…（Ctrl/⌘+Enter 保存）" onkeydown="if((event.metaKey||event.ctrlKey)&&event.key==='Enter'){event.preventDefault();CudyApp.catSaveNote(${esc(JSON.stringify(p.id))},this.value,false)}">${esc(curNote)}</textarea><div class="cat-chip-quick"><span>快捷标芯片：</span>${['芯片：MTK ', '芯片：高通 Qualcomm ', '芯片：博通 Broadcom ', '芯片：瑞昱 Realtek ', '芯片：达发 Airoha ', '芯片：Intel '].map(t => `<button type="button" class="ghost-btn" onclick="CudyApp.catAppendChip('catDetailNote',${esc(JSON.stringify(t))})">＋ ${esc(t.replace('芯片：', '').trim())}</button>`).join('')}</div></div><table class="cat-kv" style="margin-bottom:16px"><tbody>${quick.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table><h4 style="margin:0 0 10px">官网完整硬件与软件规格表</h4>${secHtml}<div class="cat-doc-foot"><div><b>📄 ${esc(p.model)} 官方规格书（Datasheet）</b><small>${dsList.length ? '直连 Cudy 官网 Download 按钮，点击即自动下载原版 PDF 规格书' : '该型号官网未单列 Datasheet PDF，可点击右侧进入官网下载中心查看'}</small></div><div class="actions">${p.img ? `<button type="button" class="ghost-btn" onclick="CudyApp.catDownloadImg(${esc(JSON.stringify(p.id))})">↓ 下载高清产品图</button>` : ''}${dsList.length ? dsList.map(d => `<button type="button" class="primary" onclick="CudyApp.catDownloadPdf(${esc(JSON.stringify(d.u))},${esc(JSON.stringify(String(p.model || p.id) + '_Datasheet.pdf'))})">↓ 下载 ${esc(d.l)} PDF</button>`).join('') + `<a class="ghost-btn" href="${esc(dlCenter)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">下载中心 ↗</a>` : `<a class="primary" href="${esc(dlCenter)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;padding:8px 14px;border-radius:8px;font-size:12.5px">打开官网下载中心 ↗</a>`}</div></div></div>`);
    },
    catOpenCompare() {
      const items = state.catCompare.map(id => (state.catData?.products || []).find(x => x.id === id)).filter(Boolean);
      if (items.length < 2) { toast('请先勾选至少 2 款产品再对比'); return; }
      const rows = [
        ['产品大类', p => p.cat || '—'], ['处理器 CPU', p => p.cpu || '—'], ['内存 RAM', p => p.ram || '—'],
        ['闪存 Flash', p => p.flash || '—'], ['Wi-Fi 代际', p => p.wifiGen || '—'], ['无线速率', p => p.wifiSpeeds || '—'],
        ['蜂窝制式', p => p.cellular || '—'], ['蜂窝频段', p => p.cellBands || '—'], ['网口/接口', p => p.ports || '—'],
        ['天线', p => p.antennas || '—'], ['PoE 预算', p => p.poeBudget || '—'],
        ['传输 / 覆盖距离', p => p.range || '—'], ['防护 / 工作温度', p => [p.ipRating, p.opTemp].filter(Boolean).join(' · ') || '—'],
        ['品类核心指标', p => (p.catSpecs || []).join(' · ') || '—'], ['认证', p => p.certs || '—'],
        ['装箱规格', p => p.carton || '—'], ['特性标签', p => (p.features || []).join(' · ') || '—'],
      ];
      openModal(`<div class="modal-head"><div><h3>Cudy 型号规格并排对比（${items.length} 款）</h3><small class="muted">自动标黄差异项</small></div><div class="actions"><button type="button" class="ghost-btn" onclick="document.getElementById('modal').close();CudyApp.catClearCompare()">清空已选</button><button type="button" onclick="document.getElementById('modal').close()">✕</button></div></div>
        <div class="cat-modal-body"><table class="cat-cmp"><thead><tr><th>规格项</th>${items.map(p => `<th><div class="cat-cmp-h">${catThumbHtml(p.img, 'cat-thumb')}<b>${esc(p.model)}</b><small>${esc(p.title)}</small>${modelLink(p)}</div></th>`).join('')}</tr></thead><tbody>${rows.map(([label, fn]) => { const vals = items.map(fn); const diff = new Set(vals).size > 1; return `<tr class="${diff ? 'is-diff' : ''}"><th>${label}</th>${vals.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`);
    },
    switchMailTab(btn, mode) {
      const box = btn?.closest('.mail-box');
      if (!box) return;
      box.dataset.mailMode = mode;
      box.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('is-active'));
      btn.classList.add('is-active');
    },
    openCustomer(id) { state.customerId = id; render(); },
    jumpCustomer(id) { state.tab = 'customers'; state.customerId = id; state.query = ''; render(); },
    openOdmPreset(region = 'all', status = 'all') {
      if (state.guest) return window.CudyApp.switchTab('odm');
      state.tab = 'odm';
      state.customerId = '';
      state.query = '';
      state.odmRegion = region;
      state.odmStatus = status;
      render();
    },
    refresh() {
      if (!state.guest) return void loadData();
      void loadGuestMaterials();
      render();
    },
    projects(){
      if(!state.token&&!state.guest)return;
      const url='./shipment.html'+(state.guest?'?guest':'');
      location.assign(url);
    },
    async logout(){
      materialFeed=[];materialOwner='';
      guestRequest++;state.guestRecords=[];state.guestStatus='';
      clearDataSnapshots();
      state.token='';state.guest=false;state.guestName='';state.theme='blue';delete document.documentElement.dataset.theme;delete document.documentElement.dataset.role;clearStoredToken();appEl.replaceChildren();modalEl.close();modalEl.replaceChildren();
      const end=window.ODMMember.logout();await Promise.race([end,new Promise(r=>setTimeout(r,1500))]);location.reload();
    },
    custFilter(kind, value) {
      if (kind === 'country') state.custCountry = value || 'all';
      if (kind === 'stage') state.custStage = (value === 'all' || state.custStage === value) ? 'all' : value;
      if (kind === 'sort') state.custSort = value || 'first_desc';
      if (kind === 'reset') {
        state.custCountry = 'all';
        state.custStage = 'all';
        state.custSort = 'first_desc';
        state.query = '';
      }
      render();
    },
    odmFilter(kind, value) {
      if (kind === 'region') state.odmRegion = value || 'all';
      if (kind === 'owner') state.odmOwner = value || 'all';
      if (kind === 'status') state.odmStatus = (value === 'all' || state.odmStatus === value) ? 'all' : value;
      render();
    },
    inlineEdit(kind, id, field, td, multiline = false) {
      if (!td || td.querySelector('input,textarea,select')) return;
      const list = kind === 'odm' ? state.odmCustomers : state.customers;
      const row = list.find(x => x.id === id);
      if (!row) return;
      const orig = String(row[field] ?? '');
      const el = document.createElement(multiline ? 'textarea' : 'input');
      el.className = multiline ? 'inline-textarea' : 'inline-input';
      el.value = orig;
      td.innerHTML = '';
      td.appendChild(el);
      el.focus();
      if (!multiline) el.select();
      let done = false;
      const commit = async (save) => {
        if (done) return;
        done = true;
        const nextVal = el.value.trim();
        if (!save || nextVal === orig) { render(); return; }
        await persist(
          ({ customers, odmCustomers }) => kind === 'odm'
            ? { odmCustomers: odmCustomers.map(x => x.id === id ? { ...x, [field]: nextVal } : x) }
            : { customers: customers.map(x => x.id === id ? { ...x, [field]: nextVal } : x) },
          `Inline edit ${row.name} (${field})`
        );
      };
      el.addEventListener('blur', () => commit(true));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); commit(false); }
        else if (e.key === 'Enter' && (!multiline || e.metaKey || e.ctrlKey)) { e.preventDefault(); el.blur(); }
      });
    },
    inlineOwners(id, td) {
      if (!td || td.querySelector('.owner-pop')) return;
      const row = state.odmCustomers.find(x => x.id === id);
      if (!row) return;
      const origArr = parseOwners(row.owner);
      const cur = new Set(origArr);
      const origStr = origArr.join(', ');
      const pop = document.createElement('div');
      pop.className = 'owner-pop';
      pop.onclick = e => e.stopPropagation();
      pop.innerHTML = `<div class="owner-pop-list">${ODM_OWNERS.map(o => `<label><input type="checkbox" value="${o}" ${cur.has(o) ? 'checked' : ''}><span>${o}</span></label>`).join('')}</div><div class="owner-pop-foot"><button type="button" class="primary" data-save>确定</button></div>`;
      td.innerHTML = '';
      td.appendChild(pop);
      let done = false;
      const finish = async (save) => {
        if (done) return;
        done = true;
        document.removeEventListener('mousedown', onOutside, true);
        const picked = [...pop.querySelectorAll('input:checked')].map(i => i.value);
        const nextVal = picked.join(', ');
        if (!save || nextVal === origStr) { render(); return; }
        await persist(
          ({ odmCustomers }) => ({ odmCustomers: odmCustomers.map(x => x.id === id ? { ...x, owner: nextVal } : x) }),
          `Inline owners ${row.name} -> ${nextVal || '未分配'}`
        );
      };
      const onOutside = e => { if (!pop.contains(e.target)) void finish(true); };
      pop.querySelector('[data-save]').onclick = () => void finish(true);
      setTimeout(() => document.addEventListener('mousedown', onOutside, true), 0);
    },
    ruleFilter(cat) { state.ruleCat = cat || 'all'; render(); },
    ruleReset() { state.ruleCat = 'all'; state.query = ''; render(); },
    ruleToggle(id, isOpen) {
      if (!id) return;
      if (isOpen) state.openRuleIds.add(id);
      else state.openRuleIds.delete(id);
    },
    discFilter(kind, val) {
      if (kind === 'status') state.discStatus = val || 'all';
      if (kind === 'cat') state.discCat = val || 'all';
      render();
    },
    async downloadTeamFile(path, name, mime = '', parts = 1, size) {
      try {
        toast(`正在下载 ${name}…`);
        const blob = await fetchTeamFileBlob(path, mime, name, parts, size, (cur, total) => {
          toast(`正在下载 ${name}（${cur}/${total}）…`);
        });
        const obj = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = obj; a.download = name || 'download'; document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(obj), 5000);
        toast(`已开始下载 ${name}`);
      } catch (e) { toast(e.message || '下载失败'); }
    },
    async previewTeamFile(path, name, mime = '', parts = 1, size) {
      clearTeamPreviewUrl();
      openModal(`<div class="modal-head"><div><h3>${esc(name)}</h3><small class="muted">正在从私有云端安全加载预览…</small></div><button type="button" onclick="document.getElementById('modal').close()">✕</button></div><div class="empty" style="padding:36px">正在加载文件内容…</div>`);
      try {
        const blob = await fetchTeamFileBlob(path, mime, name, parts, size);
        const type = blob.type || mime || '';
        const dlBtn = `<button type="button" class="primary" onclick="CudyApp.downloadTeamFile(${esc(JSON.stringify(path))},${esc(JSON.stringify(name))},${esc(JSON.stringify(type))},${parts},${Number.isFinite(size) ? size : "null"})">↓ 下载原文件</button>`;
        let bodyHtml = '';
        if (type === 'application/pdf' || /\.pdf$/i.test(name)) {
          teamPreviewUrl = URL.createObjectURL(blob);
          bodyHtml = `<iframe class="team-preview-frame" src="${teamPreviewUrl}" title="${esc(name)}"></iframe>`;
        } else if (type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(name)) {
          teamPreviewUrl = URL.createObjectURL(blob);
          bodyHtml = `<div class="cat-img-stage"><img src="${teamPreviewUrl}" alt="${esc(name)}"></div>`;
        } else if (type.startsWith('text/') || /\.(txt|md|csv|json|log)$/i.test(name)) {
          const text = await blob.text();
          bodyHtml = `<pre class="team-text-preview">${esc(text.slice(0, 80000))}</pre>`;
        } else {
          bodyHtml = `<div class="empty" style="padding:36px"><p style="margin:0 0 12px">该文档格式（${esc(name.split('.').pop()?.toUpperCase() || '文件')}）请直接下载到本地用 Office / WPS 打开查看。</p>${dlBtn}</div>`;
        }
        openModal(`<div class="modal-head"><div style="min-width:0"><h3 style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(name)}</h3><small class="muted">${fmtSize(blob.size)} · 私有文档</small></div><div class="actions">${dlBtn}<button type="button" onclick="document.getElementById('modal').close()">✕</button></div></div><div class="cat-modal-body">${bodyHtml}</div>`);
        modalEl.addEventListener('close', clearTeamPreviewUrl, { once: true });
      } catch (e) {
        openModal(`<div class="modal-head"><h3>预览失败</h3><button type="button" onclick="document.getElementById('modal').close()">✕</button></div><p class="muted">${esc(e.message || '无法加载文件')}</p>`);
      }
    },
    editRule(id = '', preset = null) {
      const old = id ? visibleTeamRules().find(x => x.id === id) : null;
      const isVpnGuide = !!old && state.vpnGuides.some(row => row.id === old.id);
      const r = old || {
        id: uid('rule'),
        title: preset?.title || '',
        category: preset?.category || '商务规范',
        content: preset?.content || '',
        pinned: false,
        files: Array.isArray(preset?.files) ? preset.files.slice() : [],
        author: state.editor || '团队成员',
        createdAt: workDate.format(new Date()),
      };
      let files = Array.isArray(r.files) ? r.files.slice() : [];
      const fixedDivision = !!old && isDivisionTable(old);
      const parsedTbl = parseRuleTable(r.content || '');
      let editorMode = (parsedTbl || preset?.addRow) ? 'table' : 'text';
      let tblNote = parsedTbl ? parsedTbl.note : '';
      let tblHeader = parsedTbl ? parsedTbl.header.slice() : ['客户', '业务', '商务'];
      let tblRows = parsedTbl ? parsedTbl.rows.map(row => row.slice()) : [['', '', '']];
      if (preset?.addRow) tblRows.push(tblHeader.map(() => ''));

      let pendingFiles = [];
      const renderFileList = () => {
        const box = document.getElementById('ruleFilesBox');
        if (!box) return;
        const savedHtml = files.map((f, idx) => `<span class="team-file-chip"><span class="team-file-open">📎 <b>${esc(f.name)}</b><small>${fmtSize(f.size)}</small></span><button type="button" class="team-file-dl" data-rm="${idx}" title="移除附件">×</button></span>`).join('');
        const pendingHtml = pendingFiles.map((f, idx) => `<span class="team-file-chip"><span class="team-file-open">📎 <b>${esc(f.name)}</b><small>${fmtSize(f.size)} · 待上传</small></span><button type="button" class="team-file-dl" data-rm-pending="${idx}" title="取消上传">×</button></span>`).join('');
        box.innerHTML = savedHtml + pendingHtml;
        box.style.display = (files.length || pendingFiles.length) ? 'flex' : 'none';
        box.querySelectorAll('[data-rm]').forEach(btn => {
          btn.onclick = () => { files.splice(Number(btn.dataset.rm), 1); renderFileList(); };
        });
        box.querySelectorAll('[data-rm-pending]').forEach(btn => {
          btn.onclick = () => { pendingFiles.splice(Number(btn.dataset.rmPending), 1); renderFileList(); };
        });
      };

      const renderContentEditor = (focusRowIdx = -1) => {
        const host = document.getElementById('ruleEditorBody');
        const modeBar = document.getElementById('ruleModeBar');
        if (!host) return;
        if (modeBar) {
          modeBar.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('is-active', b.dataset.mode === editorMode));
        }
        if (editorMode === 'text') {
          host.innerHTML = `<textarea name="content" id="ruleTextArea" rows="8" maxlength="8000" placeholder="输入正文内容（网址自动可点击）…">${esc(r.content || '')}</textarea>`;
          return;
        }
        const cellEditor = (h,ci,row,ri) => {
          const val=row[ci]||'';
          const attrs=`data-r="${ri}" data-c="${ci}"`;
          if (id===toolboxPlanId && /^(建议顺序|优先级)$/.test(h.trim())) {
            const choices=val&&!toolPriorities.includes(val)?[...toolPriorities,val]:toolPriorities;
            return `<select class="ot-priority" aria-label="第 ${ri+1} 行优先级" ${attrs} data-level="${esc(val)}"><option value="">未设置</option>${choices.map(x=>`<option value="${esc(x)}" ${val===x?'selected':''}>${esc(x)}</option>`).join('')}</select>`;
          }
          return `<input type="text" ${attrs} value="${esc(val)}" placeholder="${esc(h||'输入内容')}"${dlFor(h)}>`;
        };
        const dlFor = colName => {
          const h = String(colName || '').trim();
          if (/^(业务|负责人|跟进人)/.test(h)) return ' list="dlSalesOwners"';
          if (/^商务/.test(h)) return ' list="dlBizOwners"';
          return '';
        };
        host.innerHTML = `
          <div class="tbl-editor-wrap">
            <datalist id="dlSalesOwners"><option value="Michael"><option value="Daniel"><option value="Louie"><option value="Daniel/Louie"><option value="Michael/Louie"><option value="Michael/Daniel"></datalist>
            <datalist id="dlBizOwners"><option value="Icy"><option value="Cassie"><option value="Helena"><option value="Cyma"><option value="Vicky"><option value="Helena/Cyma"><option value="Cassie/Vicky"></datalist>
            <textarea id="tblNoteInput" rows="${tblNote ? Math.min(6, Math.max(3, tblNote.split('\n').length + 1)) : 2}" maxlength="4000" placeholder="说明文字（选填，显示在表格上方，网址自动可点击）…" style="margin-bottom:10px">${esc(tblNote)}</textarea>
            <div class="tbl-editor-scroll">
              <table class="tbl-editor">
                <thead>
                  <tr>
                    ${tblHeader.map((h, ci) => `<th><div class="tbl-th-cell"><input type="text" data-th="${ci}" value="${esc(h)}" placeholder="列名">${tblHeader.length > 1 ? `<button type="button" class="tbl-icon-btn" data-del-col="${ci}" title="删除此列">×</button>` : ''}</div></th>`).join('')}
                    <th style="width:36px"></th>
                  </tr>
                </thead>
                <tbody>
                  ${tblRows.map((row, ri) => `<tr>
                    ${tblHeader.map((h, ci) => `<td>${cellEditor(h,ci,row,ri)}</td>`).join('')}
                    <td style="text-align:center"><button type="button" class="tbl-icon-btn" data-del-row="${ri}" title="删除此行">×</button></td>
                  </tr>`).join('')}
                </tbody>
              </table>
            </div>
            <div class="tbl-editor-foot">
              <button type="button" class="ghost-btn" id="tblAddRowBtn">＋ 加一行</button>
              <button type="button" class="ghost-btn" id="tblAddColBtn">＋ 加一列</button>
            </div>
          </div>`;
        const noteInp = document.getElementById('tblNoteInput');
        if (noteInp) noteInp.oninput = () => { tblNote = noteInp.value; };
        host.querySelectorAll('[data-th]').forEach(inp => {
          inp.oninput = () => { tblHeader[Number(inp.dataset.th)] = inp.value; };
        });
        host.querySelectorAll('[data-r]').forEach(inp => {
          const ri = Number(inp.dataset.r), ci = Number(inp.dataset.c);
          inp.oninput = () => { if (!tblRows[ri]) tblRows[ri] = tblHeader.map(() => ''); tblRows[ri][ci] = inp.value; };
          if (inp.tagName==='SELECT') {
            inp.onchange=()=>{inp.oninput();inp.dataset.level=inp.value;};
            return;
          }
          inp.onkeydown = ev => {
            if (ev.key === 'Enter') {
              ev.preventDefault();
              if (ri === tblRows.length - 1) {
                tblRows.push(tblHeader.map(() => ''));
                renderContentEditor(tblRows.length - 1);
              } else {
                const next = host.querySelector(`[data-r="${ri + 1}"][data-c="${ci}"]`);
                if (next) next.focus();
              }
            }
          };
          inp.onpaste = ev => {
            const clip = (ev.clipboardData || window.clipboardData)?.getData('text') || '';
            if (!clip.includes('\t') && !clip.includes('\n')) return;
            ev.preventDefault();
            const pastedRows = clip.replace(/\r\n?/g, '\n').split('\n').filter(l => l.trim() !== '').map(l => l.split('\t').map(s => s.trim()));
            if (!pastedRows.length) return;
            pastedRows.forEach((pr, dr) => {
              while (tblRows.length <= ri + dr) tblRows.push(tblHeader.map(() => ''));
              pr.forEach((val, dc) => {
                while (tblHeader.length <= ci + dc) {
                  tblHeader.push(`列${tblHeader.length + 1}`);
                  tblRows.forEach(x => x.push(''));
                }
                tblRows[ri + dr][ci + dc] = val;
              });
            });
            renderContentEditor();
          };
        });
        host.querySelectorAll('[data-del-row]').forEach(btn => {
          btn.onclick = () => {
            const ri = Number(btn.dataset.delRow);
            if (tblRows.length <= 1) tblRows = [tblHeader.map(() => '')];
            else tblRows.splice(ri, 1);
            renderContentEditor();
          };
        });
        host.querySelectorAll('[data-del-col]').forEach(btn => {
          btn.onclick = () => {
            if (tblHeader.length <= 1) return;
            const ci = Number(btn.dataset.delCol);
            tblHeader.splice(ci, 1);
            tblRows.forEach(row => row.splice(ci, 1));
            renderContentEditor();
          };
        });
        const addBtn = document.getElementById('tblAddRowBtn');
        const addColBtn = document.getElementById('tblAddColBtn');
        if (addBtn) addBtn.onclick = () => { tblRows.push(tblHeader.map(() => '')); renderContentEditor(tblRows.length - 1); };
        if (addColBtn) addColBtn.onclick = () => {
          tblHeader.push(`新列${tblHeader.length + 1}`);
          tblRows.forEach(row => row.push(''));
          renderContentEditor();
        };
        if (focusRowIdx >= 0) {
          const target = host.querySelector(`[data-r="${focusRowIdx}"][data-c="0"]`);
          if (target) { target.scrollIntoView({ block: 'nearest' }); target.focus(); }
        }
      };

      openModal(`
        <div class="modal-head"><h2>${old ? '编辑资料' : '新增资料'}</h2><button type="button" onclick="document.getElementById('modal').close()">✕</button></div>
        <form id="ruleForm" class="form-stack">
          <div class="formgrid">
            <label>标题 *<input name="title" required maxlength="120" value="${esc(r.title)}" placeholder="输入资料标题"></label>
            ${fixedDivision ? '<span class="pin-badge">📌 资料库顶部</span>' : `<label>分类<select name="category">${RULE_CATS.map(c => `<option ${c === ruleGroup(r) ? 'selected' : ''}>${c}</option>`).join('')}</select></label>`}
          </div>
          <div>
            <div class="rule-editor-head">
              <span class="rule-editor-label">内容 *</span>
              <div class="seg-group" id="ruleModeBar" role="group">
                <button type="button" class="seg-btn ${editorMode === 'text' ? 'is-active' : ''}" data-mode="text">文本</button>
                <button type="button" class="seg-btn ${editorMode === 'table' ? 'is-active' : ''}" data-mode="table">表格</button>
              </div>
            </div>
            <div id="ruleEditorBody"></div>
          </div>
          <div>
            <div class="rule-meta-bar">
              <div class="actions">
                <input type="file" id="ruleFileInput" multiple style="display:none">
                <button type="button" class="ghost-btn" id="rulePickFileBtn">📎 上传附件</button>
              </div>
              ${fixedDivision ? '' : `<label class="check-inline"><input type="checkbox" name="pinned" ${r.pinned ? 'checked' : ''}><span>📌 置顶</span></label>`}
            </div>
            <div id="ruleFilesBox" class="team-files" style="margin-top:8px"></div>
          </div>
          <div class="modal-foot">
            <div>${old ? `<button type="button" class="danger" id="delRuleBtn">删除</button>` : ''}</div>
            <div class="actions"><button type="button" onclick="document.getElementById('modal').close()">取消</button><button type="submit" class="primary">保存</button></div>
          </div>
        </form>`);
      const pickBtn = document.getElementById('rulePickFileBtn');
      const fileInp = document.getElementById('ruleFileInput');
      if (pickBtn && fileInp) {
        pickBtn.onclick = () => fileInp.click();
        fileInp.onchange = () => {
          if (fileInp.files?.length) {
            pendingFiles.push(...fileInp.files);
            fileInp.value = '';
            renderFileList();
          }
        };
      }
      renderFileList();
      renderContentEditor(preset?.addRow ? tblRows.length - 1 : -1);
      document.getElementById('ruleModeBar')?.querySelectorAll('[data-mode]').forEach(btn => {
        btn.onclick = () => {
          const nextMode = btn.dataset.mode;
          if (nextMode === editorMode) return;
          if (editorMode === 'table') {
            r.content = serializeRuleTable(tblNote, tblHeader, tblRows);
          } else {
            const ta = document.getElementById('ruleTextArea');
            r.content = ta ? ta.value : r.content;
            const p = parseRuleTable(r.content);
            if (p) { tblNote = p.note; tblHeader = p.header; tblRows = p.rows.length ? p.rows : [p.header.map(() => '')]; }
            else { tblNote = String(r.content || '').trim(); tblHeader = ['客户', '业务', '商务']; tblRows = [['', '', '']]; }
          }
          editorMode = nextMode;
          renderContentEditor();
        };
      });
      document.getElementById('ruleForm').onsubmit = async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        const finalContent = editorMode === 'table'
          ? serializeRuleTable(tblNote, tblHeader, tblRows)
          : String(document.getElementById('ruleTextArea')?.value || '').trim();
        if (editorMode === 'table' && !tblRows.some(row => row.some(v => String(v || '').trim()))) {
          toast('请至少填写一行表格内容');
          return;
        }
        if (!finalContent) {
          toast('请填写详细内容');
          return;
        }
        if (btn) { btn.disabled = true; btn.textContent = '上传并保存中…'; }
        try {
          const fd = new FormData(e.target);
          const uploaded = [];
          for (const file of pendingFiles) uploaded.push(await uploadTeamFile(file, (part, total) => {
            if (btn) btn.textContent = `上传 ${file.name}（${part}/${total}）…`;
          }));
          const nowDate = workDate.format(new Date());
          const nextRow = {
            ...r,
            title: String(fd.get('title') || '').trim(),
            category: fixedDivision ? old.category : String(fd.get('category') || '商务规范'),
            content: finalContent,
            pinned: fixedDivision || Boolean(fd.get('pinned')),
            files: [...files, ...uploaded],
            updatedBy: state.editor || r.author || '团队成员',
            updatedAt: nowDate,
          };
          const ok = isVpnGuide ? await saveVpnGuide(old.id, nextRow) : await persist(
            ({ teamRules }) => ({ teamRules: old ? (teamRules || []).map(x => x.id === old.id ? nextRow : x) : [nextRow, ...(teamRules || [])] }),
            `${old ? 'Update' : 'Add'} team rule: ${nextRow.title}`
          );
          if (ok) { if (id !== toolboxPlanId) state.tab = 'rules'; modalEl.close(); render(); }
        } catch (err) { toast(err.message || '保存失败'); }
        finally { if (btn) { btn.disabled = false; btn.textContent = '保存'; } }
      };
      const delBtn = document.getElementById('delRuleBtn');
      if (delBtn) delBtn.onclick = async () => {
        if (!confirm(`确定删除「${r.title}」？`)) return;
        try {
          const ok = isVpnGuide ? await saveVpnGuide(r.id, null) :
            await persist(({ teamRules }) => ({ teamRules: (teamRules || []).filter(x => x.id !== r.id) }), `Delete team rule: ${r.title}`);
          if (ok) modalEl.close();
        } catch (error) { toast(error.message || '删除失败'); }
      };
    },
    editDiscussion(id = '') {
      const old = id ? (state.teamDiscussions || []).find(x => x.id === id) : null;
      const d = old || {
        id: uid('disc'),
        title: '',
        category: '问题讨论',
        status: '未解决',
        content: '',
        files: [],
        comments: [],
        author: state.editor || '团队成员',
        createdAt: workDate.format(new Date()),
      };
      let files = Array.isArray(d.files) ? d.files.slice() : [];
      let pendingFiles = [];
      const renderFileList = () => {
        const box = document.getElementById('discFilesBox');
        if (!box) return;
        const savedHtml = files.map((f, idx) => `<span class="team-file-chip"><span class="team-file-open">📎 <b>${esc(f.name)}</b><small>${fmtSize(f.size)}</small></span><button type="button" class="team-file-dl" data-rm="${idx}" title="移除附件">×</button></span>`).join('');
        const pendingHtml = pendingFiles.map((f, idx) => `<span class="team-file-chip"><span class="team-file-open">📎 <b>${esc(f.name)}</b><small>${fmtSize(f.size)} · 待上传</small></span><button type="button" class="team-file-dl" data-rm-pending="${idx}" title="取消上传">×</button></span>`).join('');
        box.innerHTML = savedHtml + pendingHtml;
        box.style.display = (files.length || pendingFiles.length) ? 'flex' : 'none';
        box.querySelectorAll('[data-rm]').forEach(btn => {
          btn.onclick = () => { files.splice(Number(btn.dataset.rm), 1); renderFileList(); };
        });
        box.querySelectorAll('[data-rm-pending]').forEach(btn => {
          btn.onclick = () => { pendingFiles.splice(Number(btn.dataset.rmPending), 1); renderFileList(); };
        });
      };
      openModal(`
        <div class="modal-head"><h2>${old ? '编辑讨论' : '发起讨论'}</h2><button type="button" onclick="document.getElementById('modal').close()">✕</button></div>
        <form id="discForm" class="form-stack">
          <div class="formgrid">
            <label>标题 *<input name="title" required maxlength="120" value="${esc(d.title)}" placeholder="输入讨论主题"></label>
            <label>分类<select name="category">${DISC_CATS.map(c => `<option ${c === d.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
          </div>
          <label>内容 *<textarea name="content" rows="6" required maxlength="8000" placeholder="写明问题、背景或建议…">${esc(d.content)}</textarea></label>
          <div>
            <div class="rule-meta-bar">
              <div class="actions">
                <input type="file" id="discFileInput" multiple style="display:none">
                <button type="button" class="ghost-btn" id="discPickFileBtn">📎 上传附件</button>
              </div>
            </div>
            <div id="discFilesBox" class="team-files" style="margin-top:8px"></div>
          </div>
          <div class="modal-foot">
            <div>${old ? `<button type="button" class="danger" id="delDiscBtn">删除</button>` : ''}</div>
            <div class="actions"><button type="button" onclick="document.getElementById('modal').close()">取消</button><button type="submit" class="primary">发布</button></div>
          </div>
        </form>`);
      const pickBtn = document.getElementById('discPickFileBtn');
      const fileInp = document.getElementById('discFileInput');
      if (pickBtn && fileInp) {
        pickBtn.onclick = () => fileInp.click();
        fileInp.onchange = () => {
          if (fileInp.files?.length) {
            pendingFiles.push(...fileInp.files);
            fileInp.value = '';
            renderFileList();
          }
        };
      }
      renderFileList();
      document.getElementById('discForm').onsubmit = async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = '发布中…'; }
        try {
          const fd = new FormData(e.target);
          const uploaded = [];
          for (const file of pendingFiles) uploaded.push(await uploadTeamFile(file, (part, total) => {
            if (btn) btn.textContent = `上传 ${file.name}（${part}/${total}）…`;
          }));
          const nowIso = new Date().toISOString();
          const nextRow = {
            ...d,
            title: String(fd.get('title') || '').trim(),
            category: String(fd.get('category') || '问题讨论'),
            content: String(fd.get('content') || '').trim(),
            files: [...files, ...uploaded],
            updatedAt: nowIso,
          };
          const ok = await persist(
            ({ teamDiscussions }) => ({ teamDiscussions: old ? (teamDiscussions || []).map(x => x.id === old.id ? {...nextRow, comments:x.comments} : x) : [nextRow, ...(teamDiscussions || [])] }),
            `${old ? 'Update' : 'Add'} discussion: ${nextRow.title}`
          );
          if (ok) modalEl.close();
        } catch (err) { toast(err.message || '发布失败'); }
        finally { if (btn) { btn.disabled = false; btn.textContent = '发布'; } }
      };
      const delBtn = document.getElementById('delDiscBtn');
      if (delBtn) delBtn.onclick = async () => {
        if (!confirm(`确定删除讨论「${d.title}」？`)) return;
        if (await persist(({ teamDiscussions }) => ({ teamDiscussions: (teamDiscussions || []).filter(x => x.id !== d.id) }), `Delete discussion: ${d.title}`)) modalEl.close();
      };
    },
    async discToggleResolved(id) {
      const cur = (state.teamDiscussions || []).find(x => x.id === id);
      if (!cur) return;
      const nextResolved = !isDiscResolved(cur.status);
      const nextStatus = nextResolved ? '已解决' : '未解决';
      const nowDate = workDate.format(new Date());
      await persist(
        ({ teamDiscussions }) => ({
          teamDiscussions: (teamDiscussions || []).map(x => x.id === id ? {
            ...x,
            status: nextStatus,
            resolvedBy: nextResolved ? (state.editor || '团队成员') : '',
            resolvedAt: nextResolved ? nowDate : '',
            updatedAt: new Date().toISOString(),
          } : x),
        }),
        `${nextResolved ? 'Resolve' : 'Reopen'} discussion: ${cur.title}`
      );
    },
    async discSetStatus(id, status) {
      if (!DISC_STATUSES.includes(status)) return;
      const nextResolved = isDiscResolved(status);
      const nowDate = workDate.format(new Date());
      await persist(
        ({ teamDiscussions }) => ({
          teamDiscussions: (teamDiscussions || []).map(x => x.id === id ? {
            ...x,
            status,
            resolvedBy: nextResolved ? (state.editor || '团队成员') : '',
            resolvedAt: nextResolved ? nowDate : '',
            updatedAt: new Date().toISOString(),
          } : x),
        }),
        `Update discussion status -> ${status}`
      );
    },
    async addComment(discId, form) {
      const inp = form?.elements?.reply;
      const text = String(inp?.value || '').trim().slice(0, 2000);
      if (!text) return;
      const nowStr = new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
      const item = { id: uid('cm'), author: state.editor || '团队成员', text, createdAt: nowStr };
      const ok = await persist(
        ({ teamDiscussions }) => ({ teamDiscussions: (teamDiscussions || []).map(x => x.id === discId ? { ...x, comments: [...(x.comments || []), item], updatedAt: new Date().toISOString() } : x) }),
        `Reply to discussion`
      );
      if (ok && inp) inp.value = '';
    },
    async deleteComment(discId, cmId) {
      if (!confirm('确定删除这条回复？')) return;
      await persist(
        ({ teamDiscussions }) => ({ teamDiscussions: (teamDiscussions || []).map(x => x.id === discId ? { ...x, comments: (x.comments || []).filter(c => c.id !== cmId) } : x) }),
        `Delete discussion comment`
      );
    },
    promoteDiscussionToRule(discId) {
      const d = (state.teamDiscussions || []).find(x => x.id === discId);
      if (!d) return;
      const replyNotes = (d.comments || []).map(c => `- ${c.author}: ${c.text}`).join('\n');
      const mergedContent = [d.content, replyNotes ? `\n【讨论结论与补充】\n${replyNotes}` : ''].filter(Boolean).join('\n');
      CudyApp.editRule('', { title: d.title, category: d.category === '流程建议' ? '业务与流程' : '商务规范', content: mergedContent, files: d.files || [] });
    },
    inlineSelect(kind, id, field, td) {
      if (!td || td.querySelector('select')) return;
      const list = kind === 'odm' ? state.odmCustomers : state.customers;
      const row = list.find(x => x.id === id);
      if (!row) return;
      const isOwner = field === 'owner';
      const opts = isOwner ? ['', ...ODM_OWNERS] : (kind === 'odm' ? ODM_STATUSES : STAGES);
      const orig = isOwner ? String(row.owner || '') : String(row[field] ?? opts[0]);
      const sel = document.createElement('select');
      sel.className = 'inline-select';
      sel.innerHTML = opts.map(o => `<option value="${esc(o)}" ${o === orig ? 'selected' : ''}>${esc(o || '未分配')}</option>`).join('');
      td.innerHTML = '';
      td.appendChild(sel);
      sel.focus();
      let done = false;
      const commit = async (save) => {
        if (done) return;
        done = true;
        const nextVal = sel.value;
        if (!save || nextVal === orig) { render(); return; }
        await persist(
          ({ customers, odmCustomers }) => kind === 'odm'
            ? { odmCustomers: odmCustomers.map(x => x.id === id ? { ...x, [field]: nextVal } : x) }
            : { customers: customers.map(x => x.id === id ? { ...x, [field]: nextVal } : x) },
          `Inline ${field} ${row.name} -> ${nextVal || '未分配'}`
        );
      };
      sel.addEventListener('change', () => commit(true));
      sel.addEventListener('blur', () => commit(false));
      sel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); commit(false); } });
    },
    async copyText(btn) {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy || '');
        const old = btn.textContent; btn.textContent = '已复制'; setTimeout(() => { btn.textContent = old; }, 1400);
      } catch { toast('复制失败'); }
    },
    editCustomer(id) {
      const old = state.customers.find(x => x.id === id);
      const c = old || { id: uid('cust'), name: '', country: '', contact: '', email: '', revenue: '', scale: '', customs: '', website: '', matchedModels: '', background: '', stage: '新询盘', nextStep: '', followUp: '', history: [] };
      openModal(`
        <div class="modal-head"><h2>${old ? '编辑客户资料' : '新增 Cudy 询盘客户'}</h2><button type="button" onclick="document.getElementById('modal').close()">✕</button></div>
        <form id="custForm" class="form-stack">
          <div class="formgrid">
            <label>客户公司 *<input name="name" required maxlength="120" value="${esc(c.name)}"></label>
            <label>国家 / 地区<input name="country" maxlength="80" value="${esc(c.country)}"></label>
            <label>联系人<input name="contact" maxlength="100" value="${esc(c.contact)}"></label>
            <label>邮箱<input name="email" maxlength="200" value="${esc(c.email)}"></label>
            <label>年营收<input name="revenue" maxlength="160" value="${esc(c.revenue)}"></label>
            <label>公司人数 / 体量<input name="scale" maxlength="160" value="${esc(c.scale)}"></label>
            <label>官网<input name="website" maxlength="500" placeholder="https://..." value="${esc(c.website)}"></label>
            <label>跟进阶段<select name="stage">${STAGES.map(s => `<option ${s === c.stage ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
            <label>计划跟进日期<input name="followUp" type="date" value="${esc(c.followUp)}"></label>
          </div>
          <label>我司匹配样机（每行一条，格式：型号 — 匹配点）<textarea name="matchedModels" rows="3" maxlength="1000" placeholder="例如：M3000 2.5G — AX3000 Mesh（客户实测款）&#10;WR3000S — MT7981 备选单机">${esc(c.matchedModels || '')}</textarea></label>
          <label>海关数据<textarea name="customs" rows="2" maxlength="400">${esc(c.customs)}</textarea></label>
          <label>客户背景<textarea name="background" rows="4" maxlength="4000">${esc(c.background)}</textarea></label>
          <label>下一步跟进<textarea name="nextStep" rows="2" maxlength="1000">${esc(c.nextStep)}</textarea></label>
          <div class="modal-foot">
            <div>${old ? `<button type="button" class="danger" id="delCustBtn">删除客户</button>` : ''}</div>
            <div class="actions"><button type="button" onclick="document.getElementById('modal').close()">取消</button><button type="submit" class="primary">保存</button></div>
          </div>
        </form>`);
      document.getElementById('custForm').onsubmit = async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = '保存中…'; }
        const fd = new FormData(e.target);
        const nextRow = { ...c, name: String(fd.get('name') || '').trim(), country: String(fd.get('country') || '').trim(), contact: String(fd.get('contact') || '').trim(), email: String(fd.get('email') || '').trim(), revenue: String(fd.get('revenue') || '').trim(), scale: String(fd.get('scale') || '').trim(), customs: String(fd.get('customs') || '').trim(), website: String(fd.get('website') || '').trim(), matchedModels: String(fd.get('matchedModels') || '').trim(), background: String(fd.get('background') || '').trim(), stage: String(fd.get('stage') || '新询盘'), nextStep: String(fd.get('nextStep') || '').trim(), followUp: String(fd.get('followUp') || '').trim() };
        const ok = await persist(
          ({ customers }) => ({ customers: old ? customers.map(x => x.id === old.id ? nextRow : x) : [...customers, nextRow] }),
          `${old ? 'Update' : 'Add'} customer: ${nextRow.name}`
        );
        if (ok) modalEl.close();
        else if (btn) { btn.disabled = false; btn.textContent = '保存'; }
      };
      const delBtn = document.getElementById('delCustBtn');
      if (delBtn) delBtn.onclick = async () => {
        if (!confirm(`确定删除客户「${c.name}」？`)) return;
        if (await persist(({ customers }) => ({ customers: customers.filter(x => x.id !== c.id) }), `Delete customer: ${c.name}`)) { state.customerId = ''; modalEl.close(); }
      };
    },
    editContact(custId, histId = '') {
      const cust = state.customers.find(x => x.id === custId);
      if (!cust) return;
      const old = (cust.history || []).find(x => x.id === histId);
      const h = old || { id: uid('h'), date: new Date().toISOString().slice(0, 10), kind: '客户来信', subject: '', summary: '', questions: '', body: '', source: '' };
      openModal(`
        <div class="modal-head"><h2>${old ? '编辑沟通记录' : '记录新沟通'}</h2><button type="button" onclick="document.getElementById('modal').close()">✕</button></div>
        <form id="histForm" class="form-stack">
          <div class="formgrid">
            <label>日期<input name="date" type="date" required value="${esc(h.date)}"></label>
            <label>方向<select name="kind"><option ${h.kind === '客户来信' ? 'selected' : ''}>客户来信</option><option ${h.kind === '我方回复' ? 'selected' : ''}>我方回复</option></select></label>
          </div>
          <label>主题 *<input name="subject" required maxlength="160" value="${esc(h.subject)}"></label>
          <label>中文沟通摘要<textarea name="summary" rows="3" maxlength="4000">${esc(h.summary)}</textarea></label>
          <label>客户核心问题（每行一条）<textarea name="questions" rows="4" maxlength="2000" placeholder="1. 推荐型号与规格书&#10;2. MOQ 与报价">${esc(h.questions || '')}</textarea></label>
          <label>邮件原文<textarea name="body" rows="6" maxlength="12000">${esc(h.body)}</textarea></label>
          <div class="modal-foot">
            <div>${old ? `<button type="button" class="danger" id="delHistBtn">删除记录</button>` : ''}</div>
            <div class="actions"><button type="button" onclick="document.getElementById('modal').close()">取消</button><button type="submit" class="primary">保存</button></div>
          </div>
        </form>`);
      document.getElementById('histForm').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const nextEntry = { ...h, date: String(fd.get('date') || ''), kind: String(fd.get('kind') || '客户来信'), subject: String(fd.get('subject') || '').trim(), summary: String(fd.get('summary') || '').trim(), questions: String(fd.get('questions') || '').trim(), body: String(fd.get('body') || '').trim() };
        const ok = await persist(
          ({ customers }) => ({
            customers: customers.map(x => x.id === cust.id ? {
              ...x,
              history: old ? (x.history || []).map(i => i.id === old.id ? nextEntry : i) : [...(x.history || []), nextEntry],
            } : x),
          }),
          `Update history for ${cust.name}`
        );
        if (ok) modalEl.close();
      };
      const delBtn = document.getElementById('delHistBtn');
      if (delBtn) delBtn.onclick = async () => {
        if (!confirm('确定删除这条沟通记录？')) return;
        const ok = await persist(
          ({ customers }) => ({
            customers: customers.map(x => x.id === cust.id ? { ...x, history: (x.history || []).filter(i => i.id !== h.id) } : x),
          }),
          `Delete history for ${cust.name}`
        );
        if (ok) modalEl.close();
      };
    },
    openDueDiligence(id = '') {
      const cust = id ? state.customers.find(x => x.id === id) : null;
      const initName = cust?.name || '';
      const initDomain = cust?.website ? cust.website.replace(/^https?:\/\//i, '').replace(/\/.*$/, '') : '';
      const dims = [
        ['1. 海关与进出口数据（看真实采购与前任代工厂）', [
          '高透明提单级：美国（US CBP）、印度、拉美（巴西/墨西哥/秘鲁/智利/哥伦比亚/阿根廷）、独联体（俄/哈/乌）、越南、印尼、巴基斯坦、菲律宾——可查具体发货人/中国代工厂、HS 编码、重量与频次。',
          '半透明/隐去收货人：欧盟/英国（GDPR）、日韩、中东（阿联酋/沙特/阿曼）——实操上通过中国/印度/越南出口摘要或美国转运提单反推。',
          'Cudy 核心 HS Code：8517.62（路由器/AP/交换机/4G-5G CPE/ONT）、8517.69（通信设备）、8517.70/71/79（PCBA/天线/SKD 散件）、8504.40（PoE/电源）。',
          '反向穿透绝招：一旦在 ImportYeti / Volza / Panjiva 查到对方过往供应商（如 TP-Link、Tenda、Zyxel、Sercomm、Arcadyan、GL.iNet），即可判断其价格带、芯片偏好与真实年采量。'
        ]],
        ['2. 国内外工商登记与企业信用（天眼查 + 各国官方库）', [
          '中国大陆：天眼查、企查查、爱企查、国家企业信用信息公示系统（gsxt.gov.cn）、中国海关企业信用公示（credit.customs.gov.cn）。硬核看实缴资本、社保参保人数、关联工厂、涉诉与中标记录。',
          '欧美权威库：OpenCorporates（全球聚合）、英国 Companies House（免费公开完整财报与实控人）、爱尔兰 CRO、法国 Pappers（免费看营收人数）、德国 North Data、欧盟 VIES（VAT 税号）、美国 SEC EDGAR / SAM.gov。',
          '亚太/俄语/中东：韩国 DART（年报营收）+ BizNo/JobKorea；日本法人番号；台湾 findbiz/MOPS；香港 ICRIS；俄罗斯 Rusprofile/Checko（免费看准确营收人数）；哈萨克斯坦 Kompra/Uchet；土耳其 İTO/MERSIS；印度 ZaubaCorp/MCA；伊朗 RasmiO/IranTalent；巴西 CNPJ。'
        ]],
        ['3. 网通/电信行业硬核背调（Cudy ODM 最值钱）', [
          '无线电型号核准库反查：美国 FCC ID（fccid.io 可直接看内部拆机照、芯片方案与原 ODM 厂！）、韩国 KC/RRA、印尼 SDPPI/DJID、巴西 ANATEL、台湾 NCC、日本 TELEC、欧盟 DoC。',
          'ISP / 运营商真实规模：查 bgp.he.net、PeeringDB、APNIC/RIPE/AFRINIC/LACNIC WHOIS——看有没有独立 ASN、持有多少 IPv4（/24 小 WISP vs /16 区域大网）及上游带宽。',
          '电信监管牌照与研发实力：查各国通信管理局（ARPCE/NCC/BTK/CRA/TRA）牌照；查 Wi-Fi Alliance 认证机型、GitHub 与 OpenWrt 社区代码活跃度，验证“自研固件”真伪。'
        ]],
        ['4. 年营收、体量/人数与融资信号', [
          '上市公司直接查交易所财报（SEC / DART / 港交所）；私营企业交叉核对 LinkedIn（在职人数 + 岗位分布，看有无真硬件/嵌入式/采购岗）、PitchBook、Crunchbase、D&B。',
          '当地招聘站反查（极准）：JobKorea、IranTalent、Kariyer.net、hh.ru、Indeed、BOSS直聘——从在招职位与薪资规模判断真实团队实力。'
        ]],
        ['5. 渠道动销、域名年龄与实地地址核验', [
          '主流电商查自有品牌在售 SKU、价位与评论数：Amazon、MercadoLibre、Trendyol、Coupang、Ozon/Wildberries、Shopee/Lazada、MediaMarkt/DNS。',
          'WHOIS 查域名注册年份（警惕刚注册数周却自称老牌大厂）、Wayback Machine 看历史业务演变、Google Maps / Street View 核实厂房或写字楼地址真伪。'
        ]],
        ['6. 联系人身份与决策链核实', [
          '核对发件邮箱域名与官网是否一致；使用 Gmail/Yahoo/QQ 等免费邮箱时需额外核实官方身份。',
          '通过 LinkedIn、官网管理层页、行业展会（MWC/Computex/GITEX/CES）核实职位（Founder/CTO/工程总监/采购经理/贸易中介）及真实决策权。'
        ]],
        ['7. 风控、合规与异常红线（外贸必查）', [
          '制裁与出口管制：筛查 OFAC SDN、EU/UN 制裁清单与美国 BIS 实体清单；涉及伊朗、俄罗斯、白俄罗斯等高敏地区，提前标明合规、芯片限制与收汇风险。',
          '跨行业预警：工商/海关主营农产品、大宗化工或贸易代理却突然询盘数千台路由器时，标明“跨界待核实（自用/孵化/代采）”。',
          '供应商反向开发信识别：辨别对方是买家还是来推销代工/安防的供应商，反向推销标“暂停”。'
        ]],
        ['8. 档案口径与客户初评铁律', [
          '严禁杜撰：查不到公开数据时写清“未公开 / 公开渠道未查到明细（原因）”。',
          '背景分块：严格拆分【已核实事实】（附来源链接）与【客户来信自述】，并给 A/B/C/D 初评（A 成熟运营商/大牌，B 成长期软硬件项目，C 初创/小单/跨界待核实，D 信息极少或反向推销）。'
        ]]
      ];
      const buildLinks = (rawName, rawDomain) => {
        const q = String(rawName || '').trim();
        const d = String(rawDomain || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0].trim();
        const enc = s => encodeURIComponent(s);
        const term = q || d || 'TP-Link';
        const g = s => `https://www.google.com/search?q=${enc(s)}`;
        return [
          ['海关与提单', [
            ['ImportYeti（美线查代工厂）', `https://www.importyeti.com/search?q=${enc(term)}`],
            ['Google 查 HS 851762 提单', g(`"${term}" ("851762" OR "8517.62" OR "customs" OR "shipment" OR "bill of lading")`)],
            ['Volza 进出口摘要', g(`site:volza.com "${term}"`)],
            ['Panjiva / Trademo 摘要', g(`(site:panjiva.com OR site:trademo.com OR site:eximpedia.app) "${term}"`)],
            ['中国海关企业信用公示', 'http://credit.customs.gov.cn/']
          ]],
          ['国内外工商与信用', [
            ['天眼查（中国大陆）', `https://www.tianyancha.com/search?key=${enc(term)}`],
            ['企查查（中国大陆）', `https://www.qcc.com/web/search?key=${enc(term)}`],
            ['OpenCorporates（全球工商）', `https://opencorporates.com/companies?q=${enc(term)}`],
            ['英国 Companies House', `https://find-and-update.company-information.service.gov.uk/search?q=${enc(term)}`],
            ['法国 Pappers（营收人数）', `https://www.pappers.fr/recherche?q=${enc(term)}`],
            ['韩国 DART 电子公示', 'https://dart.fss.or.kr/'],
            ['俄语区 Rusprofile', g(`site:rusprofile.ru OR site:kompra.kz "${term}"`)]
          ]],
          ['网通 / 电信硬核背调', [
            ['FCC ID（拆机与前任代工厂）', g(`site:fccid.io "${term}"`)],
            ['bgp.he.net（查 ISP ASN/IP）', `https://bgp.he.net/search?search%5Bsearch%5D=${enc(term)}&commit=Search`],
            ['PeeringDB（运营商互联）', `https://www.peeringdb.com/search?q=${enc(term)}`],
            ['Wi-Fi Alliance 认证机型', g(`site:wi-fi.org "${term}"`)],
            ['GitHub / OpenWrt 研发查验', g(`(site:github.com OR site:openwrt.org) "${term}"`)],
            ['韩国 KC / 印尼 SDPPI 核准', g(`"${term}" ("KC certification" OR "rra.go.kr" OR "SDPPI" OR "ANATEL")`)]
          ]],
          ['规模 / 渠道 / 地址 / 风控', [
            ['LinkedIn 公司与员工', g(`site:linkedin.com/company "${term}"`)],
            ['Crunchbase / PitchBook', g(`(site:crunchbase.com OR site:pitchbook.com) "${term}"`)],
            ['Wayback Machine（建站史）', `https://web.archive.org/web/*/${d || term}`],
            ['WHOIS 查域名年龄', `https://who.is/whois/${enc(d || term)}`],
            ['Google Maps 查地址真伪', `https://www.google.com/maps/search/${enc(term)}`],
            ['Amazon 搜品牌在售', `https://www.amazon.com/s?k=${enc(term)}`],
            ['OFAC 制裁名单筛查', 'https://sanctionssearch.ofac.treas.gov/']
          ]]
        ];
      };
      openModal(`
        <div class="modal-head"><div><span class="eyebrow">CUDY DUE DILIGENCE SOP</span><h2 style="margin:2px 0 0">客户背景调查手册 &amp; 一键背调工具</h2></div><button type="button" onclick="document.getElementById('modal').close()">✕</button></div>
        <div class="dd-modal-body">
          <div class="dd-skill-banner">
            <b>已接入 Antigravity 自动背调 Skill：</b><code>cudy-customer-due-diligence</code>
            <span>今后每封新询盘都会严格按以下 8 大维度多源交叉核查并自动写入客户档案。</span>
          </div>
          <div class="dd-launcher">
            <div class="dd-inputs">
              <label>目标公司 / 品牌名<input id="cudyDdName" type="text" value="${esc(initName)}" placeholder="输入任意公司名，实时刷新下方直达链接…"></label>
              <label>官网域名（选填）<input id="cudyDdDomain" type="text" value="${esc(initDomain)}" placeholder="例如 seetrol.com"></label>
            </div>
            <div id="cudyDdLinks" class="dd-link-groups"></div>
          </div>
          <h3 class="dd-sec-title">8 大维度完整背调方法论（Skill 标准流程）</h3>
          <div class="dd-grid">${dims.map(([title, items]) => `<section class="dd-card"><h4>${esc(title)}</h4><ul>${items.map(it => `<li>${esc(it)}</li>`).join('')}</ul></section>`).join('')}</div>
        </div>`);
      const renderLinks = () => {
        const box = document.getElementById('cudyDdLinks');
        if (!box) return;
        const groups = buildLinks(document.getElementById('cudyDdName')?.value, document.getElementById('cudyDdDomain')?.value);
        box.innerHTML = groups.map(([gTitle, links]) => `<div class="dd-link-group"><b>${esc(gTitle)}</b><div class="dd-chips">${links.map(([label, href]) => `<a class="dd-chip" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`).join('')}</div></div>`).join('');
      };
      renderLinks();
      document.getElementById('cudyDdName')?.addEventListener('input', renderLinks);
      document.getElementById('cudyDdDomain')?.addEventListener('input', renderLinks);
    },
    async researchOdm(id, { auto = false } = {}) {
      const row = state.odmCustomers.find(x => x.id === id);
      if (!row || !row.name || !state.token) return false;
      if (auto && /【自动背调/.test(String(row.note || ''))) return false;
      try {
        const res = await window.ODMMember.teamFetch(`${ATTACHMENT_ORIGIN}/api/work/odm-research`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${state.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: row.name,
            country: row.country,
            region: row.region,
            type: row.type,
            product: row.product,
            model: row.models,
            contactInfo: row.contactInfo,
            note: row.note,
          }),
        });
        let data;
    try { data = await res.json(); }
    catch (error) {
      if (res.ok) throw error;
      data = {};
    }
    if (!res.ok && data?.error && !data.message) data.message = data.error;
        if (!res.ok || !data.summary) {
          if (!auto) toast(data.error || '自动背调暂时不可用');
          return false;
        }
        const dateStr = data.date || workDate.format(new Date());
        const block = `【自动背调 ${dateStr}】\n${String(data.summary).trim()}`;
        const mergeNote = (prev) => {
          const raw = String(prev || '').trim();
          if (!raw) return block;
          const idx = raw.indexOf('【自动背调');
          if (idx >= 0) {
            if (auto) return raw;
            const userPart = raw.slice(0, idx).trim();
            return userPart ? `${userPart}\n\n${block}` : block;
          }
          return `${raw}\n\n${block}`;
        };
        const ok = await persist(
          ({ odmCustomers }) => ({
            odmCustomers: odmCustomers.map(x => x.id === id ? { ...x, note: mergeNote(x.note) } : x),
          }),
          `Auto-research ODM: ${row.name}`
        );
        if (ok) toast(`已为「${row.name}」自动补充背调备注`);
        return ok;
      } catch {
        if (!auto) toast('自动背调网络异常，请稍后重试');
        return false;
      }
    },
    editOdm(id, presetRegion = '') {
      const old = state.odmCustomers.find(x => x.id === id);
      const defaultOwner = (state.odmOwner !== 'all' && state.odmOwner !== '_none') ? state.odmOwner : (ODM_OWNERS.find(o => o.toLowerCase() === (state.editor || '').toLowerCase()) || '');
      const r = old || { id: uid('odm'), region: presetRegion || (state.odmRegion !== 'all' ? state.odmRegion : '东亚'), country: '', type: '', name: '', owner: defaultOwner, status: '待开发', progress: '', product: '', models: '', opportunity: '', volume: '', shipment26: '', potential: '', contact: '', contactInfo: '', note: '' };
      openModal(`
        <div class="modal-head"><h2>${old ? '编辑 ODM 客户' : '新增 ODM 客户'}</h2><button type="button" onclick="document.getElementById('modal').close()">✕</button></div>
        <form id="odmForm" class="form-stack">
          <div class="formgrid">
            <label>大区 *<input name="region" required maxlength="40" value="${esc(r.region)}"></label>
            <label>国家/地区 *<input name="country" required maxlength="60" value="${esc(r.country)}"></label>
            <label>客户名称 *<input name="name" required maxlength="120" value="${esc(r.name)}"></label>
            <div class="owner-field"><span>负责人（可多选）</span><div class="owner-checks">${ODM_OWNERS.map(o => `<label><input type="checkbox" name="ownerCheck" value="${o}" ${parseOwners(r.owner).includes(o) ? 'checked' : ''}><span>${o}</span></label>`).join('')}</div></div>
            <label>客户类型<input name="type" maxlength="60" value="${esc(r.type)}"></label>
            <label>合作状态<select name="status">${ODM_STATUSES.map(s => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
            <label>项目进展<input name="progress" maxlength="160" value="${esc(r.progress)}"></label>
            <label>订单总量<input name="volume" maxlength="80" value="${esc(r.volume)}"></label>
            <label>26年出货金额<input name="shipment26" maxlength="80" value="${esc(r.shipment26)}"></label>
            <label>业务潜力<input name="potential" maxlength="80" value="${esc(r.potential)}"></label>
            <label>联系人<input name="contact" maxlength="100" value="${esc(r.contact)}"></label>
            <label>联系方式<input name="contactInfo" maxlength="200" value="${esc(r.contactInfo)}"></label>
          </div>
          <label>产品/方向<textarea name="product" rows="2" maxlength="300">${esc(r.product)}</textarea></label>
          <label>合作型号<textarea name="models" rows="2" maxlength="600">${esc(r.models)}</textarea></label>
          <label>后续合作机会<textarea name="opportunity" rows="2" maxlength="400">${esc(r.opportunity)}</textarea></label>
          <div>
            <div class="rule-editor-head">
              <span class="rule-editor-label">备注${old ? '' : '（保存新客户后会自动在末尾追加背调信息）'}</span>
              <button type="button" class="ghost-btn" id="odmAutoResearchBtn">🔍 立即背调并追加</button>
            </div>
            <textarea name="note" id="odmNoteArea" rows="4" maxlength="2500" placeholder="填写内部备注；新客户保存后会自动调查背景并追加在原有内容后面…">${esc(r.note)}</textarea>
          </div>
          <div class="modal-foot">
            <div>${old ? `<button type="button" class="danger" id="delOdmBtn">删除</button>` : ''}</div>
            <div class="actions"><button type="button" onclick="document.getElementById('modal').close()">取消</button><button type="submit" class="primary">保存</button></div>
          </div>
        </form>`);
      const resBtn = document.getElementById('odmAutoResearchBtn');
      if (resBtn) resBtn.onclick = async () => {
        const form = document.getElementById('odmForm');
        const noteEl = document.getElementById('odmNoteArea');
        const fd = new FormData(form);
        const name = String(fd.get('name') || '').trim();
        if (name.length < 2) { toast('请先填写客户名称'); return; }
        resBtn.disabled = true;
        resBtn.textContent = '背调中…';
        try {
          const resp = await window.ODMMember.teamFetch(`${ATTACHMENT_ORIGIN}/api/work/odm-research`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${state.token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name,
              country: String(fd.get('country') || '').trim(),
              region: String(fd.get('region') || '').trim(),
              type: String(fd.get('type') || '').trim(),
              product: String(fd.get('product') || '').trim(),
              model: String(fd.get('models') || '').trim(),
              contactInfo: String(fd.get('contactInfo') || '').trim(),
              note: String(noteEl?.value || '').trim(),
            }),
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || !data.summary) throw new Error(data.error || '背调失败');
          const block = `【自动背调 ${data.date || workDate.format(new Date())}】\n${String(data.summary).trim()}`;
          const cur = String(noteEl?.value || '').trim();
          const idx = cur.indexOf('【自动背调');
          if (idx >= 0) {
            const userPart = cur.slice(0, idx).trim();
            noteEl.value = userPart ? `${userPart}\n\n${block}` : block;
          } else {
            noteEl.value = cur ? `${cur}\n\n${block}` : block;
          }
          toast('背调完成，已追加到备注末尾（未覆盖原内容）');
        } catch (err) {
          toast(err.message || '自动背调失败');
        } finally {
          resBtn.disabled = false;
          resBtn.textContent = '🔍 立即背调并追加';
        }
      };
      document.getElementById('odmForm').onsubmit = async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector('button[type="submit"]');
        if (btn) { btn.disabled = true; btn.textContent = '保存中…'; }
        const fd = new FormData(e.target);
        const fields = ['region', 'country', 'type', 'name', 'status', 'progress', 'product', 'models', 'opportunity', 'volume', 'shipment26', 'potential', 'contact', 'contactInfo', 'note'];
        const nextRow = { id: r.id, owner: fd.getAll('ownerCheck').map(s => String(s).trim()).filter(Boolean).join(', ') };
        for (const f of fields) nextRow[f] = String(fd.get(f) || '').trim();
        const ok = await persist(
          ({ odmCustomers }) => ({ odmCustomers: old ? odmCustomers.map(x => x.id === old.id ? nextRow : x) : [...odmCustomers, nextRow] }),
          `${old ? 'Update' : 'Add'} ODM: ${nextRow.name}`
        );
        if (ok) {
          modalEl.close();
          if (!old && nextRow.name.length >= 2 && !/【自动背调/.test(nextRow.note)) {
            toast(`已新增「${nextRow.name}」，后台正在自动背调并追加备注…`);
            void CudyApp.researchOdm(nextRow.id, { auto: true });
          }
        }
        else if (btn) { btn.disabled = false; btn.textContent = '保存'; }
      };
      const delBtn = document.getElementById('delOdmBtn');
      if (delBtn) delBtn.onclick = async () => {
        if (!confirm(`确定删除 ODM 客户「${r.name}」？`)) return;
        if (await persist(({ odmCustomers }) => ({ odmCustomers: odmCustomers.filter(x => x.id !== r.id) }), `Delete ODM: ${r.name}`)) modalEl.close();
      };
    },
  };

  function isEditingActive() {
    if (modalEl?.open) return true;
    const tag = document.activeElement?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  document.addEventListener('click', (e) => {
    const wrap = document.getElementById('userMenuWrap');
    if (wrap && !wrap.contains(e.target)) window.CudyApp?.closeUserMenu?.();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') window.CudyApp?.closeUserMenu?.();
  });

  let clockTickTimer = 0;
  function refreshRegionClocks() {
    const now = new Date();
    document.querySelectorAll('.region-clock[data-tz]').forEach(el => {
      const label = el.dataset.tzLabel || '';
      const info = formatZoneClock(el.dataset.tz, label, now);
      if (!info) return;
      const key = `${info.time}|${info.isWork ? 1 : 0}`;
      if (el.dataset.clockKey === key) return;
      el.dataset.clockKey = key;
      el.classList.toggle('is-work', info.isWork);
      el.title = info.isWork ? `${label}当地时间 ${info.time}（工作时间，适合联系）` : `${label}当地时间 ${info.time}（${info.isWeekend ? '周末' : '非工作时间'}）`;
      el.innerHTML = `<i></i>${esc(info.time)} ${esc(label)}`;
    });
  }
  function scheduleClockTick() {
    clearTimeout(clockTickTimer);
    const msToNextMinute = 60000 - (Date.now() % 60000) + 50;
    clockTickTimer = setTimeout(() => {
      refreshRegionClocks();
      scheduleClockTick();
    }, msToNextMinute);
  }
  scheduleClockTick();

  const onTabReturn = () => {
    checkReleases();
    refreshRegionClocks();
    scheduleClockTick();
    if (document.visibilityState === 'visible' && state.token && !state.busy && Date.now()-lastSync>30000 && !isEditingActive()) loadData(true);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {refreshArchiveTab();onTabReturn();}
  });
  window.addEventListener('focus', () => { refreshRegionClocks(); scheduleClockTick(); });
  window.addEventListener('pageshow', () => { refreshRegionClocks(); scheduleClockTick(); });

  setInterval(() => {
    checkReleases();
    refreshRegionClocks();
    refreshArchiveTab();
    if (document.visibilityState === 'visible' && state.token && !state.busy && Date.now()-lastSync>30000 && !isEditingActive()) loadData(true);
  }, 60000);

  (async () => {
    clearStoredToken();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isMobile = window.innerWidth <= 768;
    let splashSeen = false;
    try { splashSeen = sessionStorage.getItem('cudy_splash_seen') === '1'; } catch {}
    const minVisibleMs = splashSeen ? 450 : (isMobile ? 1350 : 1650);
    const paintStart = typeof window.__bootPaintAt === 'number' ? window.__bootPaintAt : (typeof performance !== 'undefined' ? performance.now() : 0);
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const waitMs = Math.max(0, minVisibleMs - Math.max(0, nowMs - paintStart));
    const minBeat = reduced ? Promise.resolve() : new Promise(r => setTimeout(r, waitMs));
    let dataPromise = null;
    const restoreFlow = window.ODMMember.restore((name, token, remoteTheme) => {
      const statusEl = document.getElementById('boot-status');
      if (statusEl) statusEl.textContent = '正在同步团队数据…';
      dataPromise = enterAccount(name, token, remoteTheme, { deferRender: true });
    },enterGuest);
    const [restored] = await Promise.all([restoreFlow, minBeat]);
    if (restored && dataPromise && !state.loaded) {
      await Promise.race([dataPromise, new Promise(r => setTimeout(r, isMobile ? 1200 : 1800))]);
    }
    try { sessionStorage.setItem('cudy_splash_seen', '1'); } catch {}
    const stage = document.getElementById('bootStage');
    if (stage && !reduced) {
      stage.classList.add('is-leaving');
      await new Promise(r => setTimeout(r, splashSeen ? 180 : 300));
    }
    window.stopBootParticles?.();
    const prevSha = state.sha;
    render();
    appEl.classList.add('is-entering');
    setTimeout(() => appEl.classList.remove('is-entering'), 380);
    if (dataPromise) dataPromise.then(() => { if (state.token && (!prevSha || state.sha !== prevSha || state.syncError)) render(); });
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      const reg = () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(r => r.update?.()).catch(() => {});
      if (document.readyState === 'complete') reg();
      else window.addEventListener('load', reg, { once: true });
    }
  })().catch(error => {
    console.error('工作台初始化失败', error);
    const status = document.getElementById('boot-status');
    if (!status) return;
    status.textContent = '工作台初始化失败，请重新加载。';
    document.getElementById('boot-retry').hidden = false;
  });
})();
