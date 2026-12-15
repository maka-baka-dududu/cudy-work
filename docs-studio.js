(() => {
  'use strict';

  const PRESETS_KEY = 'cudy_docs_presets_v1';
  const DRAFT_KEY = 'cudy_docs_draft_v1';

  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const round = (n, d = 2) => {
    const f = 10 ** d;
    return Math.round((Number(n) || 0) * f + Number.EPSILON) / f;
  };
  const fmtNum = (n, d = 2) => Number.isFinite(Number(n)) ? Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '0.00';
  const fmtInt = n => Number.isFinite(Number(n)) ? Math.round(Number(n)).toLocaleString('en-US') : '0';
  const todayIso = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());

  // Common Cudy networking HS codes & China Customs declaration elements
  // Keep specific product types before generic router/mesh catch-all
  const HS_CATALOG = [
    { match: /\b(4g|5g|lte|sim)\b|\b(lt|p|mf)\d|蜂窝/i, hs: '8517622990', cnName: '无线数据终端(4G/5G路由器)', enCat: '4G/5G Cellular Router', spec: '1:品名;2:品牌类型(境内自主/OEM);3:出口享惠情况;4:功能(移动通信数据路由);5:通信制式;6:品牌;7:型号' },
    { match: /\b(gp\d|pon|xpon|gpon|onu|ont)\b|光猫/i, hs: '8517622990', cnName: '光网络终端(PON/ONU)', enCat: 'Optical Network Terminal', spec: '1:品名;2:品牌类型;3:出口享惠情况;4:功能(光纤接入);5:品牌;6:型号' },
    { match: /switch|\b(gs|fs|hs|ig|if|xs)\d|交换机/i, hs: '8517623200', cnName: '以太网交换机', enCat: 'Ethernet Switch', spec: '1:品名;2:品牌类型;3:出口享惠情况;4:功能(局域网数据交换);5:品牌;6:型号;7:非加密' },
    { match: /bridge|\b(wb|ap|re)\d|extender|access point|网桥|无线 ap|扩展器/i, hs: '8517629900', cnName: '无线接入点/网桥', enCat: 'Wireless Access Point / Bridge', spec: '1:品名;2:品牌类型;3:出口享惠情况;4:功能(无线接入与信号桥接);5:品牌;6:型号' },
    { match: /\b(poe\d|ch\d)|injector|power adapter|charger|供电器|电源/i, hs: '8504401990', cnName: 'PoE供电器/电源适配器', enCat: 'PoE Injector / Power Adapter', spec: '1:品名;2:品牌类型;3:出口享惠情况;4:用途(网络设备供电);5:品牌;6:型号;7:输出规格' },
    { match: /\b(sfp|sm\d|mc\d)|transceiver|media converter|光模块|收发器/i, hs: '8517799000', cnName: '光通信收发模块/转换器', enCat: 'Optical Transceiver / Media Converter', spec: '1:品名;2:品牌类型;3:出口享惠情况;4:用途;5:品牌;6:型号' },
    { match: /\b(wu|we|ue|uh|bu)\d|usb.*adapter|网卡/i, hs: '8517629900', cnName: '无线网卡/网络适配器', enCat: 'Network Adapter', spec: '1:品名;2:品牌类型;3:出口享惠情况;4:功能(网络数据收发);5:品牌;6:型号' },
    { match: /router|mesh|\b(wr|tr)\d|\bm\d{3,4}|ax\d|be\d|路由器/i, hs: '8517623690', cnName: '无线路由器', enCat: 'Wireless Router', spec: '1:品名;2:品牌类型(境内自主/OEM);3:出口享惠情况;4:功能(无线路由与数据转发);5:品牌;6:型号;7:不带加密功能' },
  ];

  function inferHs(model = '', cat = '', desc = '') {
    const hay = `${model} ${cat} ${desc}`;
    for (const row of HS_CATALOG) {
      if (row.match.test(hay)) return row;
    }
    return HS_CATALOG[HS_CATALOG.length - 1];
  }

  // Convert currency amount to formal English commercial invoice words
  const ONES = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
  const TENS = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
  const SCALES = ['', 'THOUSAND', 'MILLION', 'BILLION'];

  function intToWords(n) {
    n = Math.floor(Math.abs(Number(n) || 0));
    if (n === 0) return 'ZERO';
    const parts = [];
    let scale = 0;
    while (n > 0 && scale < SCALES.length) {
      const chunk = n % 1000;
      if (chunk > 0) {
        const words = [];
        const h = Math.floor(chunk / 100);
        const rem = chunk % 100;
        if (h) words.push(ONES[h] + ' HUNDRED');
        if (rem >= 20) {
          words.push(TENS[Math.floor(rem / 10)] + (rem % 10 ? '-' + ONES[rem % 10] : ''));
        } else if (rem > 0) {
          words.push(ONES[rem]);
        }
        if (SCALES[scale]) words.push(SCALES[scale]);
        parts.unshift(words.join(' '));
      }
      n = Math.floor(n / 1000);
      scale++;
    }
    return parts.join(' ');
  }

  const CURRENCY_NAMES = {
    USD: ['US DOLLARS', 'CENTS'],
    EUR: ['EUROS', 'CENTS'],
    GBP: ['BRITISH POUNDS', 'PENCE'],
    JPY: ['JAPANESE YEN', ''],
    CNY: ['CHINESE YUAN', 'FEN'],
    HKD: ['HONG KONG DOLLARS', 'CENTS'],
  };

  function amountToWords(amount, currency = 'USD') {
    const cur = (currency || 'USD').toUpperCase();
    const [major, minor] = CURRENCY_NAMES[cur] || [cur, 'CENTS'];
    const totalCents = Math.round(Math.abs(Number(amount) || 0) * 100);
    const whole = Math.floor(totalCents / 100);
    const cents = totalCents % 100;
    if (!minor || cents === 0) return `SAY ${major} ${intToWords(whole)} ONLY`;
    return `SAY ${major} ${intToWords(whole)} AND ${minor} ${intToWords(cents)} ONLY`;
  }

  // Extract carton & weight metadata from Cudy catalog product
  function extractProductPack(p) {
    const rows = (p?.specs || []).flatMap(s => s.rows || []);
    const get = k => rows.filter(r => r[0] === k).map(r => r[1]).join(' ');
    const dims = [...get('Carton Dimension').matchAll(/([\d.]+)\s*[×x]\s*([\d.]+)\s*[×x]\s*([\d.]+)\s*(mm|cm)/gi)];
    const unitsRaw = get('Units per Carton').trim();
    const unitsMatch = unitsRaw.match(/\d+/);
    let pcs = unitsMatch ? Number(unitsMatch[0]) : 0;
    if (!pcs && typeof p?.carton === 'string') {
      const m = p.carton.match(/(\d+)\s*台/);
      if (m) pcs = Number(m[1]);
    }
    let lCm = 0, wCm = 0, hCm = 0;
    if (dims.length >= 1) {
      const d = dims[0];
      const factor = d[4].toLowerCase() === 'mm' ? 0.1 : 1;
      lCm = round(Number(d[1]) * factor, 1);
      wCm = round(Number(d[2]) * factor, 1);
      hCm = round(Number(d[3]) * factor, 1);
    }
    // Prefer official Carton Net/Gross Weight from Cudy catalog, fallback to retail/product weight
    const parseKg = str => {
      if (!str) return 0;
      const km = str.match(/([\d.]+)\s*kg\b/i);
      if (km) return round(Number(km[1]), 2);
      const gm = str.match(/([\d.]+)\s*g\b/i);
      if (gm) return round(Number(gm[1]) / 1000, 3);
      return 0;
    };
    let cartonNw = parseKg(get('Carton Net Weight'));
    let cartonGw = parseKg(get('Carton Gross Weight'));
    if (!cartonNw) {
      const unitKg = parseKg(get('Retail Package Weight') || get('Product Weight') || get('Weight'));
      if (pcs && unitKg) cartonNw = round(pcs * unitKg, 2);
    }
    if (!cartonGw && cartonNw) cartonGw = round(cartonNw + 0.8, 2);
    const hs = inferHs(p?.model, p?.cat, p?.title);
    return {
      model: p?.model || '',
      description: p?.title || `${hs.enCat} (${p?.model || ''})`,
      pcs: pcs || 10,
      lCm, wCm, hCm,
      cartonNw, cartonGw,
      hsCode: hs.hs,
      cnName: hs.cnName,
      declareSpec: hs.spec,
    };
  }

  // Lazy load vendor SheetJS and PDF.js reusing existing site vendor assets
  let xlsxPromise = null;
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return (xlsxPromise ||= new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = './vendor/sheetjs/xlsx.full.min.js';
      s.onload = () => window.XLSX ? resolve(window.XLSX) : reject(Error('Excel 组件初始化失败'));
      s.onerror = () => { xlsxPromise = null; s.remove(); reject(Error('Excel 组件加载失败，请重试')); };
      document.head.append(s);
    }));
  }

  let pdfPromise = null;
  function loadPdfJs() {
    return (pdfPromise ||= import('./vendor/pdfjs/pdf.min.mjs').then(lib => {
      lib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      return lib;
    }).catch(err => { pdfPromise = null; throw err; }));
  }

  async function extractFileText(file) {
    const name = (file?.name || '').toLowerCase();
    if (file.size > 25 * 1024 * 1024) throw Error('单份文件请小于 25 MB');
    if (/\.(txt|csv|tsv|md|json|eml)$/i.test(name)) {
      return await file.text();
    }
    if (/\.(xlsx|xls|xlsm|xlsb|ods)$/i.test(name)) {
      const XLSX = await loadXlsx();
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      return wb.SheetNames.map(sn => {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' });
        const lines = rows
          .filter(r => r.some(c => String(c ?? '').trim() !== ''))
          .map(r => r.map(c => String(c ?? '').replace(/\s+/g, ' ').trim()).join('\t'));
        return `=== Sheet: ${sn} ===\n` + lines.join('\n');
      }).join('\n\n');
    }
    if (/\.pdf$/i.test(name)) {
      const pdfjs = await loadPdfJs();
      const task = pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        isEvalSupported: false,
        useSystemFonts: true,
        cMapUrl: new URL('./vendor/pdfjs/cmaps/', document.baseURI).href,
        cMapPacked: true,
      });
      const pdf = await task.promise;
      const pages = [];
      const maxPages = Math.min(pdf.numPages, 20);
      for (let i = 1; i <= maxPages; i++) {
        const page = await pdf.getPage(i);
        const tc = await page.getTextContent();
        const items = tc.items
          .filter(it => it.str && it.str.trim())
          .map(it => ({ str: it.str, x: Math.round(it.transform?.[4] || 0), y: Math.round(it.transform?.[5] || 0) }))
          .sort((a, b) => (Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x));
        const lines = [];
        let curY = null, buf = [];
        for (const it of items) {
          if (curY !== null && Math.abs(curY - it.y) > 4) {
            lines.push(buf.join('  '));
            buf = [];
          }
          curY = it.y;
          buf.push(it.str);
        }
        if (buf.length) lines.push(buf.join('  '));
        pages.push(`--- Page ${i} ---\n` + lines.join('\n'));
      }
      const out = pages.join('\n\n').trim();
      if (!out) throw Error('这份 PDF 似乎是纯图片扫描件，没有可提取文字；请改传 Excel/文本或先用 OCR 识别后粘贴。');
      return out;
    }
    throw Error('暂支持 PDF / Excel (.xlsx/.xls) / CSV / TXT 文件，其他格式可直接复制正文粘贴。');
  }

  // Default customer document presets
  const BUILTIN_PRESETS = [
    {
      id: 'preset-std-en',
      name: '通用英文标准版（FOB 深圳 · USD）',
      builtin: true,
      seller: 'SHENZHEN CUDY TECHNOLOGY CO., LTD.\nRoom A606, Gaoxinqi Industrial Park, Liuxianyi Road, Baoan 67 District, Shenzhen, China',
      buyer: '',
      consignee: '',
      currency: 'USD',
      incoterm: 'FOB SHENZHEN',
      paymentTerms: '30% T/T deposit in advance, 70% balance before shipment',
      pol: 'SHENZHEN, CHINA',
      pod: '',
      markTitle: 'CUDY',
      markOrigin: 'MADE IN CHINA',
      bankInfo: 'Beneficiary: SHENZHEN CUDY TECHNOLOGY CO., LTD.\nBank: [Fill Bank Name]\nAccount No.: [Fill Account No.]\nSWIFT Code: [Fill SWIFT]',
      tradeMode: '一般贸易',
      exemption: '照章征税',
      originPlace: '广东深圳',
      cols: { customerPn: false, poNo: true, hsCode: true, origin: true, cartons: true, weights: true, bank: true },
    },
    {
      id: 'preset-jp',
      name: '日本客户版（JPY / CIF 东京 · 含客户料号）',
      builtin: true,
      seller: 'SHENZHEN CUDY TECHNOLOGY CO., LTD.\nRoom A606, Gaoxinqi Industrial Park, Liuxianyi Road, Baoan 67 District, Shenzhen, China',
      buyer: '',
      consignee: '',
      currency: 'JPY',
      incoterm: 'CIF TOKYO',
      paymentTerms: 'T/T 30 days after B/L date',
      pol: 'SHENZHEN, CHINA',
      pod: 'TOKYO, JAPAN',
      markTitle: 'C/NO.',
      markOrigin: 'MADE IN CHINA',
      bankInfo: 'Beneficiary: SHENZHEN CUDY TECHNOLOGY CO., LTD.\nCurrency: JPY / USD\n[Fill Beneficiary Bank Details]',
      tradeMode: '一般贸易',
      exemption: '照章征税',
      originPlace: '广东深圳',
      cols: { customerPn: true, poNo: true, hsCode: true, origin: true, cartons: true, weights: true, bank: true },
    },
    {
      id: 'preset-eu',
      name: '欧洲客户版（EUR / FOB 深圳 · 含 CE/原产地）',
      builtin: true,
      seller: 'SHENZHEN CUDY TECHNOLOGY CO., LTD.\nRoom A606, Gaoxinqi Industrial Park, Liuxianyi Road, Baoan 67 District, Shenzhen, China',
      buyer: '',
      consignee: '',
      currency: 'EUR',
      incoterm: 'FOB SHENZHEN',
      paymentTerms: '30% T/T deposit, 70% against copy of B/L',
      pol: 'SHENZHEN, CHINA',
      pod: 'ROTTERDAM, NETHERLANDS',
      markTitle: 'CUDY EU',
      markOrigin: 'MADE IN CHINA',
      bankInfo: 'Beneficiary: SHENZHEN CUDY TECHNOLOGY CO., LTD.\n[Fill EUR Bank Details]',
      tradeMode: '一般贸易',
      exemption: '照章征税',
      originPlace: '广东深圳',
      cols: { customerPn: true, poNo: true, hsCode: true, origin: true, cartons: true, weights: true, bank: true },
    },
  ];

  function loadUserPresets() {
    try {
      const raw = JSON.parse(localStorage.getItem(PRESETS_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch { return []; }
  }
  function saveUserPresets(list) {
    try { localStorage.setItem(PRESETS_KEY, JSON.stringify(list)); } catch {}
  }
  function allPresets() {
    return [...BUILTIN_PRESETS, ...loadUserPresets()];
  }

  function makeLine(patch = {}) {
    return {
      id: crypto.randomUUID(),
      customerPn: '',
      model: '',
      description: '',
      poNo: '',
      qty: 1000,
      unitPrice: 0,
      pcs: 20,
      lCm: 49.5,
      wCm: 32.5,
      hCm: 48.0,
      cartonNw: 12.0,
      cartonGw: 13.0,
      hsCode: '8517623690',
      cnName: '无线路由器',
      declareSpec: '1:品名;2:品牌类型;3:出口享惠情况;4:功能;5:品牌;6:型号',
      ...patch,
    };
  }

  function defaultDoc() {
    const p = BUILTIN_PRESETS[0];
    const d = todayIso();
    return {
      presetId: p.id,
      docNo: 'CD-' + d.replaceAll('-', '') + '-01',
      poNo: '',
      date: d,
      seller: p.seller,
      buyer: '',
      consignee: '',
      currency: p.currency,
      incoterm: p.incoterm,
      paymentTerms: p.paymentTerms,
      pol: p.pol,
      pod: '',
      startCtn: 1,
      markTitle: p.markTitle,
      markOrigin: p.markOrigin,
      markExtra: '',
      markShow: { poNo: true, customerPn: false, model: true, qty: true, nw: true, gw: true, meas: true, ctn: true },
      freightFee: 0,
      insuranceFee: 0,
      discount: 0,
      bankInfo: p.bankInfo,
      tradeMode: p.tradeMode,
      exemption: p.exemption,
      originPlace: p.originPlace,
      remark: 'Country of Origin: China.',
      cols: { ...p.cols },
      items: [
        makeLine({ model: 'WR3000 1.0', description: 'AX3000 Gigabit Wi-Fi 6 Router', _autoDesc: 'AX3000 Gigabit Wi-Fi 6 Router', qty: 3000, unitPrice: 18.5, pcs: 20, lCm: 49.5, wCm: 32.5, hCm: 48.0, cartonNw: 11.6, cartonGw: 12.5 }),
      ],
    };
  }

  function loadDraft() {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (saved && Array.isArray(saved.items) && saved.items.length) {
        return { ...defaultDoc(), ...saved, cols: { ...defaultDoc().cols, ...(saved.cols || {}) }, markShow: { ...defaultDoc().markShow, ...(saved.markShow || {}) } };
      }
    } catch {}
    return defaultDoc();
  }
  function saveDraft(doc) {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(doc)); } catch {}
  }

  // Core deterministic PL / Carton Range / Weight / CBM / CI calculation
  function computeShipment(doc) {
    let cursor = Math.max(1, Math.floor(Number(doc.startCtn) || 1));
    let totalQty = 0, totalCartons = 0, totalNw = 0, totalGw = 0, totalCbm = 0, subTotal = 0;
    const rows = (doc.items || []).map((it, idx) => {
      const qty = Math.max(0, Math.round(Number(it.qty) || 0));
      const pcs = Math.max(1, Math.round(Number(it.pcs) || 1));
      const unitPrice = Math.max(0, Number(it.unitPrice) || 0);
      const fullCartons = Math.floor(qty / pcs);
      const tailQty = qty % pcs;
      const cartons = qty > 0 ? Math.ceil(qty / pcs) : 0;
      const ctnStart = cartons > 0 ? cursor : 0;
      const ctnEnd = cartons > 0 ? cursor + cartons - 1 : 0;
      if (cartons > 0) cursor = ctnEnd + 1;

      const lCm = Math.max(0, Number(it.lCm) || 0);
      const wCm = Math.max(0, Number(it.wCm) || 0);
      const hCm = Math.max(0, Number(it.hCm) || 0);
      const singleCbm = lCm && wCm && hCm ? (lCm * wCm * hCm) / 1e6 : 0;
      const cbm = round(singleCbm * cartons, 3);

      const cNw = Math.max(0, Number(it.cartonNw) || 0);
      const cGw = Math.max(0, Number(it.cartonGw) || 0);
      const ratio = tailQty > 0 ? tailQty / pcs : 0;
      const nw = round(cNw * (fullCartons + ratio), 2);
      const tare = Math.max(0, cGw - cNw);
      const tailGw = tailQty > 0 ? (cNw * ratio + tare) : 0;
      const gw = round(cGw * fullCartons + tailGw, 2);
      const amount = round(qty * unitPrice, 2);

      totalQty += qty;
      totalCartons += cartons;
      totalNw = round(totalNw + nw, 2);
      totalGw = round(totalGw + gw, 2);
      totalCbm = round(totalCbm + cbm, 3);
      subTotal = round(subTotal + amount, 2);

      const ctnRange = cartons === 0 ? '—' : ctnStart === ctnEnd ? String(ctnStart) : `${ctnStart}-${ctnEnd}`;
      const measText = lCm && wCm && hCm ? `${lCm}×${wCm}×${hCm} CM` : '—';
      return {
        ...it,
        index: idx + 1,
        qty, pcs, unitPrice, fullCartons, tailQty, cartons,
        ctnStart, ctnEnd, ctnRange,
        singleCbm: round(singleCbm, 4), cbm, nw, gw, amount, measText,
      };
    });
    const freight = round(Number(doc.freightFee) || 0, 2);
    const insurance = round(Number(doc.insuranceFee) || 0, 2);
    const discount = round(Number(doc.discount) || 0, 2);
    const grandTotal = round(Math.max(0, subTotal + freight + insurance - discount), 2);
    const totalCtnEnd = totalCartons > 0 ? Math.max(1, Math.floor(Number(doc.startCtn) || 1)) + totalCartons - 1 : 0;
    return {
      rows,
      totalQty,
      totalCartons,
      totalCtnEnd,
      totalNw,
      totalGw,
      totalCbm,
      subTotal,
      freight,
      insurance,
      discount,
      grandTotal,
      amountWords: amountToWords(grandTotal, doc.currency),
    };
  }

  function findCatalogProduct(products, rawModel) {
    if (!products?.length || !rawModel) return null;
    const cleaned = String(rawModel).replace(/^\s*cudy\s+/i, '').trim();
    const q = cleaned.toLowerCase();
    const normKey = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const score = p => (p.cat && p.cat !== '其他产品' ? 2 : 0) + (p.carton ? 1 : 0);
    const sorted = [...products].sort((a, b) => score(b) - score(a));
    const exact = sorted.find(p => p.model.toLowerCase() === q);
    if (exact) return exact;
    const prefix = sorted.find(p => p.model.toLowerCase().startsWith(q + ' '));
    if (prefix) return prefix;
    const k = normKey(cleaned);
    const kBase = normKey(cleaned.split(/[\s(（]/)[0]);
    return sorted.find(p => {
      const pm = normKey(p.model);
      const pb = normKey(String(p.model || '').replace(/\s+\d+\.\d+$/, ''));
      return (k && (pm === k || pb === k)) || (kBase && (pm === kBase || pb === kBase));
    }) || null;
  }

  // Deterministic verification of AI-parsed PO
  function auditParsedPo(parsed, products) {
    const mathIssues = [];
    let calcGrand = 0;
    const items = (parsed?.items || []).map((it, i) => {
      const qty = typeof it.qty === 'number' && Number.isFinite(it.qty) ? it.qty : null;
      const unitPrice = typeof it.unitPrice === 'number' && Number.isFinite(it.unitPrice) ? it.unitPrice : null;
      const statedAmount = typeof it.statedAmount === 'number' && Number.isFinite(it.statedAmount) ? it.statedAmount : null;
      const calcAmount = qty !== null && unitPrice !== null ? round(qty * unitPrice, 2) : null;
      if (calcAmount !== null) calcGrand = round(calcGrand + calcAmount, 2);
      let amountDiff = null;
      if (calcAmount !== null && statedAmount !== null) {
        const diff = round(calcAmount - statedAmount, 2);
        if (Math.abs(diff) >= 0.01) {
          amountDiff = diff;
          mathIssues.push(`第 ${it.lineNo || i + 1} 行（${it.model || it.customerPn || '未命名'}）：数量 ${qty} × 单价 ${unitPrice} = ${fmtNum(calcAmount)}，但客户 PO 写的是 ${fmtNum(statedAmount)}（差额 ${diff > 0 ? '+' : ''}${fmtNum(diff)}）`);
        }
      }
      const matchedProd = findCatalogProduct(products, it.model);
      const pack = matchedProd ? extractProductPack(matchedProd) : null;
      const tailQty = pack && qty !== null && pack.pcs > 0 ? qty % pack.pcs : 0;
      const cartons = pack && qty !== null && pack.pcs > 0 ? Math.ceil(qty / pack.pcs) : null;
      return { ...it, calcAmount, amountDiff, matchedProd, pack, tailQty, cartons };
    });

    const statedTotal = typeof parsed?.header?.statedTotal === 'number' ? parsed.header.statedTotal : null;
    let totalDiff = null;
    if (statedTotal !== null && items.some(x => x.calcAmount !== null)) {
      const diff = round(calcGrand - statedTotal, 2);
      if (Math.abs(diff) >= 0.01) {
        totalDiff = diff;
        mathIssues.push(`整单总金额核对不一致：各行验算合计 ${fmtNum(calcGrand)}，但客户 PO 总金额写的是 ${fmtNum(statedTotal)}（差额 ${diff > 0 ? '+' : ''}${fmtNum(diff)}）`);
      }
    }
    return {
      header: parsed?.header || {},
      items,
      risks: parsed?.risks || [],
      missingInfo: parsed?.missingInfo || [],
      calcGrand,
      statedTotal,
      totalDiff,
      mathIssues,
    };
  }

  function buildShippingMarkText(doc, calc, row) {
    const lines = [];
    if (doc.markTitle) lines.push(doc.markTitle.toUpperCase());
    if (doc.pod) lines.push(`DEST.: ${doc.pod.toUpperCase()}`);
    if (doc.markShow.poNo && (row.poNo || doc.poNo)) lines.push(`P/O NO.: ${row.poNo || doc.poNo}`);
    if (doc.markShow.customerPn && row.customerPn) lines.push(`ITEM NO.: ${row.customerPn}`);
    if (doc.markShow.model && row.model) lines.push(`MODEL: ${row.model}`);
    if (doc.markShow.qty) lines.push(`QTY: ${row.pcs} PCS/CTN` + (row.tailQty ? ` (LAST CTN: ${row.tailQty} PCS)` : ''));
    if (doc.markShow.nw && row.cartonNw) lines.push(`N.W.: ${fmtNum(row.cartonNw, 2)} KGS`);
    if (doc.markShow.gw && row.cartonGw) lines.push(`G.W.: ${fmtNum(row.cartonGw, 2)} KGS`);
    if (doc.markShow.meas && row.measText !== '—') lines.push(`MEAS: ${row.measText}`);
    if (doc.markShow.ctn) lines.push(`C/NO.: ${row.ctnRange} OF ${calc.totalCtnEnd || calc.totalCartons}`);
    if (doc.markOrigin) lines.push(doc.markOrigin.toUpperCase());
    if (doc.markExtra) lines.push(doc.markExtra);
    return lines.join('\n');
  }

  // Export multi-sheet Excel workbook (CI / PI / PL / Customs / Shipping Marks)
  async function exportStandardWorkbook(doc, calc, kind = 'all') {
    const XLSX = await loadXlsx();
    const wb = XLSX.utils.book_new();
    const cur = (doc.currency || 'USD').toUpperCase();
    const cols = doc.cols || {};

    const addInvoiceSheet = (sheetName, title) => {
      const aoa = [
        [title],
        ['Seller / Shipper:', doc.seller.replace(/\n/g, ' | '), '', 'No.:', doc.docNo],
        ['Buyer:', doc.buyer.replace(/\n/g, ' | '), '', 'Date:', doc.date],
        ['Consignee:', (doc.consignee || doc.buyer).replace(/\n/g, ' | '), '', 'PO No.:', doc.poNo],
        ['Trade Term:', doc.incoterm, '', 'Currency:', cur],
        ['Port of Loading:', doc.pol, '', 'Destination:', doc.pod],
        ['Payment Terms:', doc.paymentTerms],
        [],
      ];
      const hdr = ['#'];
      if (cols.poNo) hdr.push('PO No.');
      if (cols.customerPn) hdr.push('Customer P/N');
      hdr.push('Model', 'Description');
      if (cols.hsCode) hdr.push('HS Code');
      if (cols.origin) hdr.push('Origin');
      hdr.push('Qty (PCS)', `Unit Price (${cur})`, `Amount (${cur})`);
      if (cols.cartons) hdr.push('Cartons', 'C/NO.');
      aoa.push(hdr);

      for (const r of calc.rows) {
        const line = [r.index];
        if (cols.poNo) line.push(r.poNo || doc.poNo);
        if (cols.customerPn) line.push(r.customerPn);
        line.push(r.model, r.description);
        if (cols.hsCode) line.push(r.hsCode);
        if (cols.origin) line.push('China');
        line.push(r.qty, r.unitPrice, r.amount);
        if (cols.cartons) line.push(r.cartons, r.ctnRange);
        aoa.push(line);
      }
      aoa.push([]);
      const totalRow = new Array(hdr.length).fill('');
      totalRow[0] = 'TOTAL';
      const qtyIdx = hdr.indexOf('Qty (PCS)');
      const amtIdx = hdr.indexOf(`Amount (${cur})`);
      const ctnIdx = hdr.indexOf('Cartons');
      if (qtyIdx >= 0) totalRow[qtyIdx] = calc.totalQty;
      if (amtIdx >= 0) totalRow[amtIdx] = calc.subTotal;
      if (ctnIdx >= 0) totalRow[ctnIdx] = calc.totalCartons;
      aoa.push(totalRow);
      if (calc.freight) aoa.push(['Freight:', calc.freight]);
      if (calc.insurance) aoa.push(['Insurance:', calc.insurance]);
      if (calc.discount) aoa.push(['Discount:', -calc.discount]);
      aoa.push([`GRAND TOTAL (${cur}):`, calc.grandTotal]);
      aoa.push(['TOTAL IN WORDS:', calc.amountWords]);
      if (doc.remark) aoa.push(['Remarks:', doc.remark]);
      if (cols.bank && doc.bankInfo) {
        aoa.push([], ['Bank Information:']);
        doc.bankInfo.split('\n').forEach(l => aoa.push([l]));
      }
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = hdr.map(h => ({ wch: /Description/i.test(h) ? 32 : /Model|Customer|HS|PO/i.test(h) ? 16 : 12 }));
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    };

    const addPackingSheet = () => {
      const aoa = [
        ['PACKING LIST'],
        ['Seller / Shipper:', doc.seller.replace(/\n/g, ' | '), '', 'PL No.:', doc.docNo],
        ['Buyer / Consignee:', (doc.consignee || doc.buyer).replace(/\n/g, ' | '), '', 'Date:', doc.date],
        ['Port of Loading:', doc.pol, '', 'Destination:', doc.pod],
        ['PO No.:', doc.poNo, '', 'Shipping Mark:', doc.markTitle],
        [],
        ['C/NO.', 'Model', 'Customer P/N', 'Description', 'Qty (PCS)', 'PCS/CTN', 'Cartons', 'Tail PCS', 'N.W. (KG)', 'G.W. (KG)', 'Carton Size (CM)', 'Volume (CBM)'],
      ];
      for (const r of calc.rows) {
        aoa.push([r.ctnRange, r.model, r.customerPn, r.description, r.qty, r.pcs, r.cartons, r.tailQty || '', r.nw, r.gw, r.measText, r.cbm]);
      }
      aoa.push([]);
      aoa.push(['TOTAL', '', '', '', calc.totalQty, '', calc.totalCartons, '', calc.totalNw, calc.totalGw, '', calc.totalCbm]);
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [11, 16, 15, 28, 11, 10, 10, 10, 11, 11, 18, 12].map(wch => ({ wch }));
      XLSX.utils.book_append_sheet(wb, ws, 'Packing List');
    };

    const addCustomsSheet = () => {
      const aoa = [
        ['出口报关草单（复核版）'],
        ['合同协议号:', doc.poNo || doc.docNo, '贸易方式:', doc.tradeMode, '征免性质:', doc.exemption],
        ['成交方式:', doc.incoterm, '币制:', cur, '境内货源地:', doc.originPlace],
        ['总件数(箱):', calc.totalCartons, '总毛重(KG):', calc.totalGw, '总净重(KG):', calc.totalNw],
        ['总体积(CBM):', calc.totalCbm, '总金额:', calc.grandTotal, '抵运港:', doc.pod],
        [],
        ['项号', 'HS 编码', '中文品名', '英文型号', '数量(台)', `单价(${cur})`, `总价(${cur})`, '箱数', '净重(KG)', '毛重(KG)', '规范申报要素（请逐项补齐）'],
      ];
      for (const r of calc.rows) {
        aoa.push([r.index, r.hsCode, r.cnName, r.model, r.qty, r.unitPrice, r.amount, r.cartons, r.nw, r.gw, r.declareSpec]);
      }
      aoa.push(['合计', '', '', '', calc.totalQty, '', calc.subTotal, calc.totalCartons, calc.totalNw, calc.totalGw, '']);
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [6, 14, 22, 16, 10, 12, 13, 8, 11, 11, 56].map(wch => ({ wch }));
      XLSX.utils.book_append_sheet(wb, ws, '报关草单');
    };

    const addMarksSheet = () => {
      const aoa = [['外箱正侧唛汇总表'], ['单号:', doc.docNo, 'PO:', doc.poNo, '总箱数:', calc.totalCartons], [], ['项号', '型号', '箱号区间', '箱数', '每箱台数', '尾箱台数', '正侧唛内容']];
      for (const r of calc.rows) {
        aoa.push([r.index, r.model, r.ctnRange, r.cartons, r.pcs, r.tailQty || '', buildShippingMarkText(doc, calc, r)]);
      }
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = [6, 16, 12, 8, 10, 10, 48].map(wch => ({ wch }));
      XLSX.utils.book_append_sheet(wb, ws, '外箱唛头');
    };

    if (kind === 'pi') addInvoiceSheet('Proforma Invoice', 'PROFORMA INVOICE');
    else if (kind === 'ci') addInvoiceSheet('Commercial Invoice', 'COMMERCIAL INVOICE');
    else if (kind === 'pl') { addPackingSheet(); addMarksSheet(); }
    else if (kind === 'customs') addCustomsSheet();
    else {
      addInvoiceSheet('Commercial Invoice', 'COMMERCIAL INVOICE');
      addInvoiceSheet('Proforma Invoice', 'PROFORMA INVOICE');
      addPackingSheet();
      addCustomsSheet();
      addMarksSheet();
    }

    const suffix = { pi: 'PI', ci: 'CI', pl: 'PL-Marks', customs: 'Customs', all: 'Full-Docs' }[kind] || 'Docs';
    const fileName = `${(doc.docNo || 'Cudy-Doc').replace(/[^\w.-]+/g, '_')}_${suffix}.xlsx`;
    XLSX.writeFile(wb, fileName);
  }

  // Custom customer .xlsx template placeholder filler (preserves sheets, merges, column widths)
  const HEADER_TOKENS = (doc, calc) => ({
    '{{INV_NO}}': doc.docNo,
    '{{DOC_NO}}': doc.docNo,
    '{{PO_NO}}': doc.poNo,
    '{{DATE}}': doc.date,
    '{{SELLER}}': doc.seller,
    '{{BUYER}}': doc.buyer,
    '{{CONSIGNEE}}': doc.consignee || doc.buyer,
    '{{CURRENCY}}': (doc.currency || 'USD').toUpperCase(),
    '{{INCOTERM}}': doc.incoterm,
    '{{PAYMENT_TERMS}}': doc.paymentTerms,
    '{{POL}}': doc.pol,
    '{{POD}}': doc.pod,
    '{{MARK}}': doc.markTitle,
    '{{BANK_INFO}}': doc.bankInfo,
    '{{REMARK}}': doc.remark,
    '{{TOTAL_QTY}}': calc.totalQty,
    '{{TOTAL_CTNS}}': calc.totalCartons,
    '{{TOTAL_NW}}': calc.totalNw,
    '{{TOTAL_GW}}': calc.totalGw,
    '{{TOTAL_CBM}}': calc.totalCbm,
    '{{SUB_TOTAL}}': calc.subTotal,
    '{{FREIGHT}}': calc.freight,
    '{{INSURANCE}}': calc.insurance,
    '{{DISCOUNT}}': calc.discount,
    '{{TOTAL_AMOUNT}}': calc.grandTotal,
    '{{AMOUNT_WORDS}}': calc.amountWords,
  });

  const ROW_TOKENS = (doc, calc, r) => ({
    '{{ITEM_NO}}': r.index,
    '{{MODEL}}': r.model,
    '{{CUSTOMER_PN}}': r.customerPn,
    '{{ITEM_PO}}': r.poNo || doc.poNo,
    '{{DESC}}': r.description,
    '{{CN_NAME}}': r.cnName,
    '{{HS_CODE}}': r.hsCode,
    '{{DECLARE_SPEC}}': r.declareSpec,
    '{{QTY}}': r.qty,
    '{{UNIT_PRICE}}': r.unitPrice,
    '{{AMOUNT}}': r.amount,
    '{{PCS_PER_CTN}}': r.pcs,
    '{{CTNS}}': r.cartons,
    '{{TAIL_QTY}}': r.tailQty || '',
    '{{CTN_RANGE}}': r.ctnRange,
    '{{CTN_OF}}': `${r.ctnRange} OF ${calc.totalCtnEnd || calc.totalCartons}`,
    '{{NW}}': r.nw,
    '{{GW}}': r.gw,
    '{{CBM}}': r.cbm,
    '{{MEAS}}': r.measText,
    '{{MARK_TEXT}}': buildShippingMarkText(doc, calc, r),
  });

  const ROW_TOKEN_RE = /\{\{(?:ITEM_NO|MODEL|CUSTOMER_PN|ITEM_PO|DESC|CN_NAME|HS_CODE|DECLARE_SPEC|QTY|UNIT_PRICE|AMOUNT|PCS_PER_CTN|CTNS|TAIL_QTY|CTN_RANGE|CTN_OF|NW|GW|CBM|MEAS|MARK_TEXT)\}\}/;

  function substituteCell(val, map) {
    if (typeof val !== 'string' || !val.includes('{{')) return { value: val, replaced: false };
    const trimmed = val.trim();
    if (Object.hasOwn(map, trimmed)) return { value: map[trimmed], replaced: true };
    let replaced = false;
    const out = val.replace(/\{\{[A-Z0-9_]+\}\}/g, token => {
      if (Object.hasOwn(map, token)) { replaced = true; return String(map[token] ?? ''); }
      return token;
    });
    return { value: out, replaced };
  }

  function fillCustomerTemplateWorkbook(wb, XLSX, doc, calc) {
    const hMap = HEADER_TOKENS(doc, calc);
    let totalReplaced = 0;

    for (const sheetName of wb.SheetNames) {
      const ws = wb.Sheets[sheetName];
      if (!ws['!ref']) continue;
      const range = XLSX.utils.decode_range(ws['!ref']);

      // 1. Find any template row containing ROW_TOKEN_RE
      let templateRowIdx = -1;
      for (let r = range.s.r; r <= range.e.r; r++) {
        for (let c = range.s.c; c <= range.e.c; c++) {
          const cell = ws[XLSX.utils.encode_cell({ r, c })];
          if (cell && typeof cell.v === 'string' && ROW_TOKEN_RE.test(cell.v)) {
            templateRowIdx = r;
            break;
          }
        }
        if (templateRowIdx >= 0) break;
      }

      // 2. If template row exists and items.length > 1, shift rows below down to make room
      if (templateRowIdx >= 0 && calc.rows.length > 0) {
        const extra = calc.rows.length - 1;
        const tplCells = {};
        for (let c = range.s.c; c <= range.e.c; c++) {
          const addr = XLSX.utils.encode_cell({ r: templateRowIdx, c });
          if (ws[addr]) tplCells[c] = structuredClone(ws[addr]);
        }
        if (extra > 0) {
          for (let r = range.e.r; r > templateRowIdx; r--) {
            for (let c = range.s.c; c <= range.e.c; c++) {
              const oldAddr = XLSX.utils.encode_cell({ r, c });
              const newAddr = XLSX.utils.encode_cell({ r: r + extra, c });
              if (ws[oldAddr]) { ws[newAddr] = ws[oldAddr]; delete ws[oldAddr]; }
              else delete ws[newAddr];
            }
          }
          if (Array.isArray(ws['!merges'])) {
            const extraMerges = [];
            for (const m of ws['!merges']) {
              if (m.s.r > templateRowIdx) { m.s.r += extra; m.e.r += extra; }
              else if (m.s.r === templateRowIdx && m.e.r === templateRowIdx) {
                for (let k = 1; k <= extra; k++) {
                  extraMerges.push({ s: { r: templateRowIdx + k, c: m.s.c }, e: { r: templateRowIdx + k, c: m.e.c } });
                }
              }
            }
            if (extraMerges.length) ws['!merges'].push(...extraMerges);
          }
          if (Array.isArray(ws['!rows'])) {
            const tplRowMeta = ws['!rows'][templateRowIdx];
            ws['!rows'].splice(templateRowIdx + 1, 0, ...Array.from({ length: extra }, () => tplRowMeta ? { ...tplRowMeta } : undefined));
          }
          range.e.r += extra;
          ws['!ref'] = XLSX.utils.encode_range(range);
        }
        // Populate each item row
        calc.rows.forEach((rowData, i) => {
          const rMap = { ...hMap, ...ROW_TOKENS(doc, calc, rowData) };
          const targetR = templateRowIdx + i;
          for (let c = range.s.c; c <= range.e.c; c++) {
            const addr = XLSX.utils.encode_cell({ r: targetR, c });
            const base = tplCells[c] ? structuredClone(tplCells[c]) : null;
            if (!base) { delete ws[addr]; continue; }
            const sub = substituteCell(base.v, rMap);
            if (sub.replaced) {
              totalReplaced++;
              base.v = sub.value;
              base.t = typeof sub.value === 'number' ? 'n' : 's';
              delete base.w;
            }
            ws[addr] = base;
          }
        });
      }

      // 3. Replace header/footer tokens across all remaining cells
      for (let r = range.s.r; r <= range.e.r; r++) {
        for (let c = range.s.c; c <= range.e.c; c++) {
          const addr = XLSX.utils.encode_cell({ r, c });
          const cell = ws[addr];
          if (!cell || typeof cell.v !== 'string') continue;
          const sub = substituteCell(cell.v, hMap);
          if (sub.replaced) {
            totalReplaced++;
            cell.v = sub.value;
            cell.t = typeof sub.value === 'number' ? 'n' : 's';
            delete cell.w;
          }
        }
      }
    }
    return { totalReplaced };
  }

  async function fillCustomerTemplate(file, doc, calc) {
    const XLSX = await loadXlsx();
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellStyles: true });
    const { totalReplaced } = fillCustomerTemplateWorkbook(wb, XLSX, doc, calc);
    const stem = file.name.replace(/\.[^.]+$/, '');
    const outName = `${stem}_${(doc.docNo || todayIso()).replace(/[^\w.-]+/g, '_')}.xlsx`;
    XLSX.writeFile(wb, outName);
    return { outName, totalReplaced };
  }

  async function downloadSampleTemplate() {
    const XLSX = await loadXlsx();
    const wb = XLSX.utils.book_new();
    const aoa = [
      ['COMMERCIAL INVOICE (客户专属模板示例 - 可自由调整排版/字体/边框)'],
      ['Invoice No.:', '{{INV_NO}}', '', 'Date:', '{{DATE}}'],
      ['PO No.:', '{{PO_NO}}', '', 'Incoterm:', '{{INCOTERM}}'],
      ['Buyer:', '{{BUYER}}', '', 'Currency:', '{{CURRENCY}}'],
      ['Port of Loading:', '{{POL}}', '', 'Destination:', '{{POD}}'],
      [],
      ['No.', 'Customer P/N', 'Model', 'Description', 'HS Code', 'Qty', 'Unit Price', 'Amount', 'Cartons', 'C/NO.', 'CBM'],
      ['{{ITEM_NO}}', '{{CUSTOMER_PN}}', '{{MODEL}}', '{{DESC}}', '{{HS_CODE}}', '{{QTY}}', '{{UNIT_PRICE}}', '{{AMOUNT}}', '{{CTNS}}', '{{CTN_RANGE}}', '{{CBM}}'],
      [],
      ['TOTAL', '', '', '', '', '{{TOTAL_QTY}}', '', '{{TOTAL_AMOUNT}}', '{{TOTAL_CTNS}}', '', '{{TOTAL_CBM}}'],
      ['IN WORDS:', '{{AMOUNT_WORDS}}'],
      ['BANK INFO:', '{{BANK_INFO}}'],
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [8, 16, 16, 30, 14, 10, 12, 13, 10, 12, 10].map(wch => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, 'CI_Template');
    XLSX.writeFile(wb, 'Cudy_客户单证占位符示例模板.xlsx');
  }

  function printShippingMarks(doc, calc) {
    const w = window.open('', '_blank', 'width=900,height=720');
    if (!w) throw Error('浏览器拦截了打印弹窗，请允许本站弹窗后重试');
    const cards = calc.rows.map(r => `
      <section class="mk">
        <div class="mk-hd"><span>${esc(r.model || 'Item ' + r.index)}</span><b>C/NO.: ${esc(r.ctnRange)} OF ${esc(calc.totalCtnEnd || calc.totalCartons)}</b></div>
        <pre>${esc(buildShippingMarkText(doc, calc, r))}</pre>
      </section>`).join('');
    w.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>外箱唛头 - ${esc(doc.docNo)}</title><style>
      body{font-family:system-ui,-apple-system,sans-serif;margin:20px;color:#111}
      .bar{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;padding-bottom:10px;border-bottom:1px solid #ddd}
      .bar button{padding:8px 16px;border:0;border-radius:8px;background:#1d4ed8;color:#fff;font-weight:600;cursor:pointer}
      .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
      .mk{border:2px solid #111;border-radius:6px;padding:16px;page-break-inside:avoid;break-inside:avoid}
      .mk-hd{display:flex;justify-content:space-between;border-bottom:1.5px solid #111;padding-bottom:6px;margin-bottom:10px;font-size:13px}
      pre{margin:0;font-family:"SF Mono",Menlo,Consolas,monospace;font-size:14px;line-height:1.65;white-space:pre-wrap;font-weight:600}
      @media print{.bar{display:none}body{margin:8mm}}
    </style></head><body>
      <div class="bar"><div><strong>外箱正侧唛打印单</strong> · 单号 ${esc(doc.docNo)} · 总计 ${calc.totalCartons} 箱</div><button onclick="window.print()">打印 / 另存为 PDF</button></div>
      <div class="grid">${cards}</div>
    </body></html>`);
    w.document.close();
  }

  function printCommercialDoc(doc, calc, kind) {
    const w = window.open('', '_blank', 'width=980,height=760');
    if (!w) throw Error('浏览器拦截了打印弹窗，请允许本站弹窗后重试');
    const cur = (doc.currency || 'USD').toUpperCase();
    const title = kind === 'pi' ? 'PROFORMA INVOICE' : kind === 'pl' ? 'PACKING LIST' : kind === 'customs' ? '出口报关草单' : 'COMMERCIAL INVOICE';
    const cols = doc.cols || {};
    let headRow = '', bodyRows = '', footRow = '';
    if (kind === 'pl') {
      headRow = '<th>C/NO.</th><th>Model</th><th>Description</th><th>Qty</th><th>PCS/CTN</th><th>CTNS</th><th>N.W.(KG)</th><th>G.W.(KG)</th><th>MEAS(CM)</th><th>CBM</th>';
      bodyRows = calc.rows.map(r => `<tr><td>${esc(r.ctnRange)}</td><td><b>${esc(r.model)}</b>${r.customerPn ? `<br><small>${esc(r.customerPn)}</small>` : ''}</td><td>${esc(r.description)}</td><td class="r">${fmtInt(r.qty)}</td><td class="r">${r.pcs}${r.tailQty ? `<br><small>尾${r.tailQty}</small>` : ''}</td><td class="r">${r.cartons}</td><td class="r">${fmtNum(r.nw)}</td><td class="r">${fmtNum(r.gw)}</td><td>${esc(r.measText)}</td><td class="r">${fmtNum(r.cbm, 3)}</td></tr>`).join('');
      footRow = `<tr><td colspan="3"><b>TOTAL</b></td><td class="r"><b>${fmtInt(calc.totalQty)}</b></td><td></td><td class="r"><b>${fmtInt(calc.totalCartons)}</b></td><td class="r"><b>${fmtNum(calc.totalNw)}</b></td><td class="r"><b>${fmtNum(calc.totalGw)}</b></td><td></td><td class="r"><b>${fmtNum(calc.totalCbm, 3)}</b></td></tr>`;
    } else if (kind === 'customs') {
      headRow = '<th>项号</th><th>HS 编码</th><th>中文品名</th><th>型号</th><th>数量</th><th>单价</th><th>总价</th><th>箱数</th><th>净重/毛重</th><th>规范申报要素</th>';
      bodyRows = calc.rows.map(r => `<tr><td>${r.index}</td><td>${esc(r.hsCode)}</td><td>${esc(r.cnName)}</td><td>${esc(r.model)}</td><td class="r">${fmtInt(r.qty)}</td><td class="r">${fmtNum(r.unitPrice)}</td><td class="r">${fmtNum(r.amount)}</td><td class="r">${r.cartons}</td><td class="r">${fmtNum(r.nw)} / ${fmtNum(r.gw)}</td><td><small>${esc(r.declareSpec)}</small></td></tr>`).join('');
      footRow = `<tr><td colspan="4"><b>合计</b></td><td class="r"><b>${fmtInt(calc.totalQty)}</b></td><td></td><td class="r"><b>${fmtNum(calc.subTotal)}</b></td><td class="r"><b>${fmtInt(calc.totalCartons)}</b></td><td class="r"><b>${fmtNum(calc.totalNw)} / ${fmtNum(calc.totalGw)}</b></td><td>总体积 ${fmtNum(calc.totalCbm, 3)} CBM</td></tr>`;
    } else {
      headRow = `<th>#</th>${cols.poNo ? '<th>PO No.</th>' : ''}${cols.customerPn ? '<th>Customer P/N</th>' : ''}<th>Model &amp; Description</th>${cols.hsCode ? '<th>HS Code</th>' : ''}<th>Qty</th><th>Unit Price (${esc(cur)})</th><th>Amount (${esc(cur)})</th>${cols.cartons ? '<th>CTNS / C/NO.</th>' : ''}`;
      bodyRows = calc.rows.map(r => `<tr><td>${r.index}</td>${cols.poNo ? `<td>${esc(r.poNo || doc.poNo)}</td>` : ''}${cols.customerPn ? `<td>${esc(r.customerPn)}</td>` : ''}<td><b>${esc(r.model)}</b><br><small>${esc(r.description)}</small></td>${cols.hsCode ? `<td>${esc(r.hsCode)}</td>` : ''}<td class="r">${fmtInt(r.qty)}</td><td class="r">${fmtNum(r.unitPrice)}</td><td class="r">${fmtNum(r.amount)}</td>${cols.cartons ? `<td>${r.cartons} (${esc(r.ctnRange)})</td>` : ''}</tr>`).join('');
      const span = 2 + (cols.poNo ? 1 : 0) + (cols.customerPn ? 1 : 0) + (cols.hsCode ? 1 : 0);
      footRow = `<tr><td colspan="${span}"><b>TOTAL</b></td><td class="r"><b>${fmtInt(calc.totalQty)}</b></td><td></td><td class="r"><b>${fmtNum(calc.grandTotal)}</b></td>${cols.cartons ? `<td><b>${fmtInt(calc.totalCartons)} CTNS</b></td>` : ''}</tr>`;
    }
    w.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(title)} - ${esc(doc.docNo)}</title><style>
      body{font-family:system-ui,-apple-system,sans-serif;margin:24px;color:#111;font-size:12.5px;line-height:1.5}
      .bar{display:flex;justify-content:space-between;margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid #ddd}
      .bar button{padding:7px 14px;border:0;border-radius:8px;background:#1d4ed8;color:#fff;font-weight:600;cursor:pointer}
      h1{text-align:center;margin:0 0 14px;font-size:20px;letter-spacing:.06em}
      .meta{display:grid;grid-template-columns:1.35fr 1fr;gap:12px;margin-bottom:14px}
      .box{border:1px solid #cbd5e1;padding:10px;border-radius:6px;white-space:pre-wrap}
      table{width:100%;border-collapse:collapse;margin-bottom:12px}
      th,td{border:1px solid #94a3b8;padding:6px 7px;vertical-align:top}
      th{background:#f1f5f9;font-weight:700;text-align:left}
      .r{text-align:right}
      .words{font-weight:700;margin:8px 0}
      .bank{border:1px solid #cbd5e1;padding:10px;border-radius:6px;white-space:pre-wrap;margin-top:10px}
      @media print{.bar{display:none}body{margin:10mm}}
    </style></head><body>
      <div class="bar"><span>${esc(title)} · ${esc(doc.docNo)}</span><button onclick="window.print()">打印 / 另存为 PDF</button></div>
      <h1>${esc(title)}</h1>
      <div class="meta">
        <div class="box"><b>SHIPPER / SELLER:</b>\n${esc(doc.seller)}\n\n<b>BUYER / CONSIGNEE:</b>\n${esc(doc.buyer || '—')}${doc.consignee && doc.consignee !== doc.buyer ? '\nConsignee: ' + esc(doc.consignee) : ''}</div>
        <div class="box"><b>No.:</b> ${esc(doc.docNo)}\n<b>Date:</b> ${esc(doc.date)}\n<b>PO No.:</b> ${esc(doc.poNo || '—')}\n<b>Trade Term:</b> ${esc(doc.incoterm || '—')} (${esc(cur)})\n<b>POL → POD:</b> ${esc(doc.pol || '—')} → ${esc(doc.pod || '—')}\n<b>Payment:</b> ${esc(doc.paymentTerms || '—')}</div>
      </div>
      <table><thead><tr>${headRow}</tr></thead><tbody>${bodyRows}</tbody><tfoot>${footRow}</tfoot></table>
      ${kind !== 'pl' ? `<div class="words">${esc(calc.amountWords)}</div>` : ''}
      ${calc.freight || calc.insurance || calc.discount ? `<p>Subtotal: ${fmtNum(calc.subTotal)} ${esc(cur)}${calc.freight ? ` · Freight: +${fmtNum(calc.freight)}` : ''}${calc.insurance ? ` · Insurance: +${fmtNum(calc.insurance)}` : ''}${calc.discount ? ` · Discount: -${fmtNum(calc.discount)}` : ''} · <b>Grand Total: ${fmtNum(calc.grandTotal)} ${esc(cur)}</b></p>` : ''}
      ${doc.remark ? `<p><b>Remarks:</b> ${esc(doc.remark)}</p>` : ''}
      ${(kind === 'pi' || kind === 'ci') && cols.bank && doc.bankInfo ? `<div class="bank"><b>BANK DETAILS:</b>\n${esc(doc.bankInfo)}</div>` : ''}
    </body></html>`);
    w.document.close();
  }

  async function copyText(text, toastFn, okMsg = '已复制到剪贴板') {
    try {
      await navigator.clipboard.writeText(text);
      toastFn?.(okMsg);
    } catch {
      toastFn?.('复制失败，请手动选中复制');
    }
  }

  function mount(modal, { show, catalog, parsePo, toast }) {
    let doc = loadDraft();
    let activeTab = 'po'; // 'po' | 'pl' | 'docs'
    let docSub = 'ci'; // 'ci' | 'pi' | 'customs' | 'template'
    let products = [];
    let poRawText = '';
    let poFileName = '';
    let poAudit = null;
    let poBusy = false;
    let poStatus = '';
    let tplStatus = '';
    let disposed = false;

    void Promise.resolve(catalog?.()).then(list => {
      if (!disposed && Array.isArray(list)) {
        products = list;
        if (activeTab === 'pl') refreshModelDatalist();
      }
    }).catch(() => {});

    show(`<div class="ds-wrap">
      <header class="ds-head">
        <div>
          <h2 id="docsStudioTitle">商务制单</h2>
          <p class="ds-sub">PO 智能拆单防雷 · PL 自动算箱号与唛头 · PI / CI / 报关草单与客户模板套打</p>
        </div>
        <button type="button" class="ds-close" data-close aria-label="关闭">×</button>
      </header>
      <nav class="ds-tabs" role="tablist" aria-label="商务制单页签">
        <button type="button" role="tab" data-tab="po" aria-selected="true">1. PO 拆单防雷</button>
        <button type="button" role="tab" data-tab="pl" aria-selected="false">2. PL 装箱单 &amp; 唛头</button>
        <button type="button" role="tab" data-tab="docs" aria-selected="false">3. PI / CI / 报关 &amp; 模板</button>
      </nav>
      <div class="ds-body" data-body></div>
      <datalist id="dsModelList"></datalist>
    </div>`);

    modal.setAttribute('aria-labelledby', 'docsStudioTitle');
    const wrap = modal.querySelector('.ds-wrap');
    const bodyEl = wrap.querySelector('[data-body]');
    const datalistEl = wrap.querySelector('#dsModelList');

    function refreshModelDatalist() {
      if (!datalistEl || !products.length) return;
      const seen = new Set();
      const sorted = [...products].sort((a, b) => (b.cat !== '其他产品' ? 1 : 0) - (a.cat !== '其他产品' ? 1 : 0));
      datalistEl.innerHTML = sorted.filter(p => {
        if (!p.model || seen.has(p.model)) return false;
        seen.add(p.model);
        return true;
      }).map(p => `<option value="${esc(p.model)}">${esc(p.cat || '')}</option>`).join('');
    }

    function setTab(next) {
      activeTab = next;
      wrap.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === activeTab)));
      renderTab();
    }

    function renderPoTab() {
      const a = poAudit;
      const riskBadge = lvl => lvl === 'high' ? ['ds-risk-high', '高风险'] : lvl === 'medium' ? ['ds-risk-med', '需注意'] : ['ds-risk-info', '提示'];
      const resultHtml = a ? `
        <div class="ds-section">
          <div class="ds-sec-head">
            <h3>核对结果总览</h3>
            <div class="ds-btn-row">
              <button type="button" class="ds-btn" data-po-copy-missing>复制待确认项</button>
              <button type="button" class="ds-btn" data-po-export>导出核对表 Excel</button>
              <button type="button" class="primary" data-po-import>一键导入制单（PL / 唛头 / CI）→</button>
            </div>
          </div>
          ${a.mathIssues.length ? `<div class="ds-alert is-err"><b>⚠️ 发现金额验算差异（共 ${a.mathIssues.length} 处）</b><ul>${a.mathIssues.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`
            : `<div class="ds-alert is-ok"><b>✓ 金额验算通过</b>：各行 <code>数量 × 单价</code> 及整单合计均核对一致（验算合计 ${fmtNum(a.calcGrand)} ${esc(a.header.currency || '')}）。</div>`}
          <div class="ds-kv-grid">
            <div><small>PO 号</small><b>${esc(a.header.poNo || '未写明')}</b></div>
            <div><small>客户抬头</small><b>${esc(a.header.buyer || '未写明')}</b></div>
            <div><small>币种 / 条款</small><b>${esc([a.header.currency, a.header.incoterm].filter(Boolean).join(' · ') || '未写明')}</b></div>
            <div><small>要求交期</small><b>${esc(a.header.deliveryDate || '未写明')}</b></div>
            <div><small>目的港 / 运输</small><b>${esc([a.header.destinationPort, a.header.shippingMethod].filter(Boolean).join(' · ') || '未写明')}</b></div>
            <div><small>付款方式</small><b>${esc(a.header.paymentTerms || '未写明')}</b></div>
          </div>
          ${a.risks.length ? `<div class="ds-risks"><h4>特殊条款与防雷提醒（${a.risks.length} 条）</h4>${a.risks.map(r => {
            const [cls, tag] = riskBadge(r.level);
            return `<article class="ds-risk ${cls}">
              <div class="ds-risk-top"><span class="ds-pill">${tag}</span><b>${esc(r.category)} · ${esc(r.title)}</b></div>
              <p>${esc(r.detail)}</p>
              ${r.quote ? `<q>原文摘录：${esc(r.quote)}</q>` : ''}
            </article>`;
          }).join('')}</div>` : '<p class="ds-muted">未检出明显高危条款（仍请人工复核合同附件）。</p>'}
          ${a.missingInfo.length ? `<div class="ds-missing"><h4>❓ 建议向客户补充确认（${a.missingInfo.length} 项）</h4><ul>${a.missingInfo.map(m => `<li>${esc(m)}</li>`).join('')}</ul></div>` : ''}
          <h4>PO 明细行硬核验算（${a.items.length} 行）</h4>
          <div class="ds-table-wrap"><table class="ds-table">
            <thead><tr><th>行</th><th>客户料号</th><th>型号</th><th>数量</th><th>单价</th><th>PO 原小计</th><th>验算小计</th><th>整箱预检</th><th>特殊备注</th></tr></thead>
            <tbody>${a.items.map(it => `<tr class="${it.amountDiff !== null ? 'is-err-row' : ''}">
              <td>${esc(it.lineNo)}</td>
              <td>${esc(it.customerPn || '—')}</td>
              <td><b>${esc(it.model || '—')}</b>${it.matchedProd ? '<span class="ds-tag-ok">库内匹配</span>' : ''}<br><small>${esc(it.description || '')}</small></td>
              <td class="r">${it.qty !== null ? fmtInt(it.qty) : '—'}</td>
              <td class="r">${it.unitPrice !== null ? fmtNum(it.unitPrice) : '—'}</td>
              <td class="r">${it.statedAmount !== null ? fmtNum(it.statedAmount) : '—'}</td>
              <td class="r"><b>${it.calcAmount !== null ? fmtNum(it.calcAmount) : '—'}</b>${it.amountDiff !== null ? `<br><span class="ds-err-txt">差 ${it.amountDiff > 0 ? '+' : ''}${fmtNum(it.amountDiff)}</span>` : ''}</td>
              <td>${it.pack ? `${it.cartons} 箱 (${it.pack.pcs}/箱)${it.tailQty ? `<br><span class="ds-warn-txt">余 ${it.tailQty} 台尾箱</span>` : ''}` : '<small class="ds-muted">未匹配箱规</small>'}</td>
              <td><small>${esc(it.specNote || '—')}</small></td>
            </tr>`).join('') || '<tr><td colspan="9" class="ds-empty">未识别出明细行，请核对原文是否包含型号/数量表格。</td></tr>'}</tbody>
          </table></div>
        </div>` : '';

      bodyEl.innerHTML = `
        <div class="ds-section">
          <div class="ds-drop" data-po-drop>
            <input type="file" accept=".pdf,.xlsx,.xls,.xlsm,.csv,.txt" hidden data-po-file>
            <div><b>拖入客户 PO / 合同文件</b>（支持 PDF、Excel、CSV、TXT），或直接粘贴客户邮件/采购单全文</div>
            <div class="ds-btn-row">
              <button type="button" class="ds-btn" data-po-pick>📄 选择 PO 文件</button>
              <button type="button" class="ds-btn" data-po-sample>填入示例 PO 试用</button>
              ${poFileName ? `<span class="ds-file-chip">已载入：${esc(poFileName)}</span>` : ''}
            </div>
          </div>
          <label class="ds-field">PO / 合同原文（文件读取后可在此删减无关页再解析）
            <textarea rows="7" data-po-text placeholder="粘贴客户英文/日文/西语/中文 PO 正文，或点击上方选择 PDF / Excel 文件…">${esc(poRawText)}</textarea>
          </label>
          <div class="ds-sec-head">
            <span class="ds-status" role="status" data-po-status>${esc(poStatus)}</span>
            <div class="ds-btn-row">
              <button type="button" class="ds-btn" data-po-clear>清空</button>
              <button type="button" class="primary" data-po-run ${poBusy ? 'disabled' : ''}>${poBusy ? '正在解析与验算…' : '🔍 AI 拆单 + 硬核验算'}</button>
            </div>
          </div>
        </div>
        ${resultHtml}`;

      const fileInput = bodyEl.querySelector('[data-po-file]');
      const dropZone = bodyEl.querySelector('[data-po-drop]');
      const textarea = bodyEl.querySelector('[data-po-text]');

      const handleFile = async file => {
        if (!file) return;
        poStatus = `正在本地读取「${file.name}」…`;
        renderPoTab();
        try {
          const text = await extractFileText(file);
          poRawText = text.slice(0, 50000);
          poFileName = file.name;
          poStatus = `已提取 ${poRawText.length.toLocaleString()} 字（本地完成），请点击「AI 拆单 + 硬核验算」。`;
        } catch (err) {
          poStatus = err?.message || '文件读取失败';
        }
        renderPoTab();
      };

      bodyEl.querySelector('[data-po-pick]').onclick = () => fileInput.click();
      fileInput.onchange = () => { const f = fileInput.files?.[0]; fileInput.value = ''; void handleFile(f); };
      dropZone.ondragover = e => { e.preventDefault(); dropZone.classList.add('is-over'); };
      dropZone.ondragleave = () => dropZone.classList.remove('is-over');
      dropZone.ondrop = e => { e.preventDefault(); dropZone.classList.remove('is-over'); void handleFile(e.dataTransfer?.files?.[0]); };
      textarea.oninput = () => { poRawText = textarea.value; };
      bodyEl.querySelector('[data-po-clear]').onclick = () => { poRawText = ''; poFileName = ''; poAudit = null; poStatus = ''; renderPoTab(); };
      bodyEl.querySelector('[data-po-sample]').onclick = () => {
        poFileName = 'Sample_PO_2026.txt';
        poRawText = `PURCHASE ORDER\nPO No.: PO-EU-2026-0819\nDate: 2026-12-15\nBuyer: EuroNet Distribution GmbH, Berliner Str. 44, Frankfurt, Germany\nIncoterm: FOB Shenzhen | Currency: USD\nPayment Terms: 30% T/T deposit, 70% balance against B/L copy\nRequested Shipment: 2027-02-10 to Port of Hamburg\n\nItems:\n1. Cust P/N: EN-AX3000 | Model: WR3000 1.0 | AX3000 Wi-Fi 6 Router | Qty: 3000 pcs | Unit Price: $18.50 | Amount: $55,500.00 (EU Plug, CE DoC required)\n2. Cust P/N: EN-4G300 | Model: LT300 3.0 | 4G LTE N300 Router | Qty: 1050 pcs | Unit Price: $24.20 | Amount: $25,400.00 (Note: Neutral white-label giftbox without vendor logo, custom TR-069 preset)\nTotal Amount: $80,900.00\n\nSpecial Terms:\n- Late delivery penalty: 0.5% per week after Feb 10.\n- Must provide Form A / Certificate of Origin and CE Declaration of Conformity.\n- Warranty: 24 months + 1% FOC spare units.`;
        poStatus = '已填入示例 PO（含 1 处客户算错金额 + 白牌红线 + 尾箱 + 罚则），可点右侧「AI 拆单 + 硬核验算」体验。';
        renderPoTab();
      };
      bodyEl.querySelector('[data-po-run]').onclick = async () => {
        const text = (poRawText || '').trim();
        if (!text) { toast?.('请先上传或粘贴客户 PO 内容'); return; }
        if (poBusy) return;
        poBusy = true;
        poStatus = '正在调用团队 DeepSeek 抽取明细与风险条款…';
        renderPoTab();
        try {
          const parsed = await parsePo({ text, fileName: poFileName });
          if (disposed) return;
          poAudit = auditParsedPo(parsed, products);
          poStatus = `解析完成：识别 ${poAudit.items.length} 条明细、${poAudit.risks.length} 条条款提醒、${poAudit.mathIssues.length} 处金额差异。`;
        } catch (err) {
          if (disposed) return;
          poStatus = err?.message || '解析失败，请稍后重试';
        } finally {
          poBusy = false;
          if (!disposed) renderPoTab();
        }
      };

      if (a) {
        bodyEl.querySelector('[data-po-copy-missing]').onclick = () => {
          const lines = [
            `【PO ${a.header.poNo || ''} 商务核对待确认清单】`,
            ...(a.mathIssues.length ? ['\n一、金额差异：', ...a.mathIssues.map((x, i) => `${i + 1}. ${x}`)] : []),
            ...(a.risks.length ? ['\n二、特殊条款核对：', ...a.risks.map((r, i) => `${i + 1}. [${r.category}] ${r.title} — ${r.detail}`)] : []),
            ...(a.missingInfo.length ? ['\n三、待补充信息：', ...a.missingInfo.map((m, i) => `${i + 1}. ${m}`)] : []),
          ];
          void copyText(lines.join('\n'), toast, '已复制待确认清单');
        };
        bodyEl.querySelector('[data-po-export]').onclick = async () => {
          try {
            const XLSX = await loadXlsx();
            const wb = XLSX.utils.book_new();
            const aoa = [
              ['PO 商务下单核对表'],
              ['PO 号', a.header.poNo, '客户', a.header.buyer, '币种', a.header.currency],
              ['贸易条款', a.header.incoterm, '付款方式', a.header.paymentTerms, '交期', a.header.deliveryDate],
              [],
              ['行号', '客户料号', 'Cudy 型号', '描述', '数量', '单价', '客户原小计', '验算小计', '差额', '预估箱数', '每箱台数', '尾箱台数', '特殊要求'],
              ...a.items.map(it => [it.lineNo, it.customerPn, it.model, it.description, it.qty ?? '', it.unitPrice ?? '', it.statedAmount ?? '', it.calcAmount ?? '', it.amountDiff ?? 0, it.cartons ?? '', it.pack?.pcs ?? '', it.tailQty || '', it.specNote]),
              [],
              ['条款防雷提醒', '级别', '分类', '标题', '说明', '原文摘录'],
              ...a.risks.map(r => ['', r.level, r.category, r.title, r.detail, r.quote]),
            ];
            const ws = XLSX.utils.aoa_to_sheet(aoa);
            XLSX.utils.book_append_sheet(wb, ws, 'PO核对表');
            XLSX.writeFile(wb, `PO核对_${(a.header.poNo || todayIso()).replace(/[^\w.-]+/g, '_')}.xlsx`);
          } catch (e) { toast?.(e.message || '导出失败'); }
        };
        bodyEl.querySelector('[data-po-import]').onclick = () => {
          const h = a.header;
          if (h.poNo) doc.poNo = h.poNo;
          if (h.buyer) doc.buyer = h.buyer;
          if (h.consignee) doc.consignee = h.consignee;
          if (h.currency) doc.currency = h.currency;
          if (h.incoterm) doc.incoterm = h.incoterm;
          if (h.paymentTerms) doc.paymentTerms = h.paymentTerms;
          if (h.destinationPort) doc.pod = h.destinationPort;
          if (a.items.length) {
            doc.items = a.items.map(it => {
              const pack = it.pack;
              const hs = inferHs(it.model, it.matchedProd?.cat, it.description);
              return makeLine({
                customerPn: it.customerPn || '',
                model: pack?.model || it.model || '',
                description: it.description || pack?.description || '',
                poNo: h.poNo || '',
                qty: it.qty || 0,
                unitPrice: it.unitPrice || 0,
                pcs: pack?.pcs || 20,
                lCm: pack?.lCm || 0,
                wCm: pack?.wCm || 0,
                hCm: pack?.hCm || 0,
                cartonNw: pack?.cartonNw || 0,
                cartonGw: pack?.cartonGw || 0,
                hsCode: pack?.hsCode || hs.hs,
                cnName: pack?.cnName || hs.cnName,
                declareSpec: pack?.declareSpec || hs.spec,
              });
            });
          }
          saveDraft(doc);
          toast?.(`已将 ${doc.items.length} 行 PO 明细带入 PL 与单证！`);
          setTab('pl');
        };
      }
    }

    function applyPreset(preset) {
      if (!preset) return;
      doc.presetId = preset.id;
      if (preset.seller) doc.seller = preset.seller;
      if (preset.buyer) doc.buyer = preset.buyer;
      if (preset.consignee) doc.consignee = preset.consignee;
      if (preset.currency) doc.currency = preset.currency;
      if (preset.incoterm) doc.incoterm = preset.incoterm;
      if (preset.paymentTerms) doc.paymentTerms = preset.paymentTerms;
      if (preset.pol) doc.pol = preset.pol;
      if (preset.pod) doc.pod = preset.pod;
      if (preset.markTitle) doc.markTitle = preset.markTitle;
      if (preset.markOrigin) doc.markOrigin = preset.markOrigin;
      if (preset.bankInfo) doc.bankInfo = preset.bankInfo;
      if (preset.tradeMode) doc.tradeMode = preset.tradeMode;
      if (preset.exemption) doc.exemption = preset.exemption;
      if (preset.originPlace) doc.originPlace = preset.originPlace;
      if (preset.cols) doc.cols = { ...doc.cols, ...preset.cols };
      saveDraft(doc);
    }

    function renderPlTab() {
      const calc = computeShipment(doc);
      const presets = allPresets();
      const curPreset = presets.find(p => p.id === doc.presetId);
      const cur = (doc.currency || 'USD').toUpperCase();

      bodyEl.innerHTML = `
        <div class="ds-section ds-preset-bar">
          <label>客户单证档案
            <select data-preset>
              ${presets.map(p => `<option value="${esc(p.id)}" ${p.id === doc.presetId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
            </select>
          </label>
          <div class="ds-btn-row">
            <button type="button" class="ds-btn" data-save-preset>💾 存为客户档案</button>
            ${curPreset && !curPreset.builtin ? '<button type="button" class="ds-btn is-danger" data-del-preset>删除此档案</button>' : ''}
          </div>
        </div>

        <div class="ds-section">
          <div class="ds-form-grid">
            <label>发票 / 箱单号<input data-h="docNo" value="${esc(doc.docNo)}"></label>
            <label>PO 号<input data-h="poNo" value="${esc(doc.poNo)}" placeholder="如 PO-2026-001"></label>
            <label>日期<input type="date" data-h="date" value="${esc(doc.date)}"></label>
            <label>起始箱号<input type="number" min="1" data-h="startCtn" value="${esc(doc.startCtn)}"></label>
            <label>起运港 (POL)<input data-h="pol" value="${esc(doc.pol)}"></label>
            <label>目的港 (POD)<input data-h="pod" value="${esc(doc.pod)}" placeholder="如 HAMBURG, GERMANY"></label>
            <label class="ds-span2">客户抬头 (Buyer)<input data-h="buyer" value="${esc(doc.buyer)}" placeholder="客户公司全称与地址"></label>
          </div>
        </div>

        <div class="ds-kpi-strip" data-kpi>
          <div><small>总台数</small><b>${fmtInt(calc.totalQty)}</b></div>
          <div><small>总箱数</small><b>${fmtInt(calc.totalCartons)} 箱</b></div>
          <div><small>总净重 N.W.</small><b>${fmtNum(calc.totalNw)} kg</b></div>
          <div><small>总毛重 G.W.</small><b>${fmtNum(calc.totalGw)} kg</b></div>
          <div><small>总体积 CBM</small><b>${fmtNum(calc.totalCbm, 3)}</b></div>
          <div><small>货值小计 (${esc(cur)})</small><b>${fmtNum(calc.subTotal)}</b></div>
        </div>

        <div class="ds-section">
          <div class="ds-sec-head">
            <h3>出货明细（PL &amp; CI 共用同一数据源）</h3>
            <div class="ds-btn-row">
              <button type="button" class="ds-btn" data-paste-rows>📋 粘贴表格多行</button>
              <button type="button" class="primary" data-add-row>＋ 添加型号</button>
            </div>
          </div>
          <div class="ds-table-wrap"><table class="ds-table ds-edit-table">
            <thead><tr>
              <th>箱号区间</th><th>Cudy 型号（输入自动带箱规）</th><th>客户料号</th><th>数量</th><th>台/箱</th>
              <th>箱长×宽×高 (cm)</th><th>单箱 N.W./G.W.(kg)</th><th>单价(${esc(cur)})</th><th>箱数 / CBM / 小计</th><th></th>
            </tr></thead>
            <tbody data-rows>${calc.rows.map((r, idx) => `<tr data-idx="${idx}">
              <td class="ds-ctn-cell"><b>${esc(r.ctnRange)}</b>${r.tailQty ? `<br><span class="ds-warn-txt">尾${r.tailQty}台</span>` : ''}</td>
              <td>
                <input list="dsModelList" data-f="model" value="${esc(r.model)}" placeholder="搜型号如 WR3000">
                <input data-f="description" value="${esc(r.description)}" placeholder="英文品名描述" class="ds-sub-in">
              </td>
              <td><input data-f="customerPn" value="${esc(r.customerPn)}" placeholder="选填"></td>
              <td><input type="number" min="0" data-f="qty" value="${r.qty}" class="ds-num"></td>
              <td><input type="number" min="1" data-f="pcs" value="${r.pcs}" class="ds-num"></td>
              <td class="ds-dims">
                <input type="number" step="0.1" min="0" data-f="lCm" value="${r.lCm}" aria-label="长">×<input type="number" step="0.1" min="0" data-f="wCm" value="${r.wCm}" aria-label="宽">×<input type="number" step="0.1" min="0" data-f="hCm" value="${r.hCm}" aria-label="高">
              </td>
              <td class="ds-dims">
                <input type="number" step="0.1" min="0" data-f="cartonNw" value="${r.cartonNw}" aria-label="单箱净重">/<input type="number" step="0.1" min="0" data-f="cartonGw" value="${r.cartonGw}" aria-label="单箱毛重">
              </td>
              <td><input type="number" step="0.01" min="0" data-f="unitPrice" value="${r.unitPrice}" class="ds-num"></td>
              <td class="r ds-calc-cell"><b>${r.cartons} 箱</b><br>${fmtNum(r.cbm, 3)} CBM<br>${fmtNum(r.amount)}</td>
              <td><button type="button" class="ds-icon-btn" data-del-row="${idx}" aria-label="删除行">×</button></td>
            </tr>`).join('')}</tbody>
          </table></div>
          <div class="ds-sec-head" style="margin-top:12px">
            <span class="ds-muted">提示：输入型号后按回车或移出光标，会自动匹配 452 款 Cudy 规格库带出箱规、每箱台数和 HS 编码。</span>
            <div class="ds-btn-row">
              <button type="button" class="ds-btn" data-copy-pl>复制 PL 明细（可贴入自有 Excel）</button>
              <button type="button" class="ds-btn" data-print-pl>打印 / 存 PL PDF</button>
              <button type="button" class="primary" data-exp-pl>导出 PL + 唛头 Excel</button>
            </div>
          </div>
        </div>

        <div class="ds-section">
          <div class="ds-sec-head">
            <h3>🏷️ 正唛 &amp; 侧唛实时生成（自动续接箱号区间）</h3>
            <div class="ds-btn-row">
              <button type="button" class="ds-btn" data-copy-marks>复制全部唛头给工厂</button>
              <button type="button" class="primary" data-print-marks>打印 / 导出 A4 唛头 PDF</button>
            </div>
          </div>
          <div class="ds-form-grid">
            <label>主唛抬头<input data-h="markTitle" value="${esc(doc.markTitle)}" placeholder="如 CUDY / 客户简称"></label>
            <label>原产地字样<input data-h="markOrigin" value="${esc(doc.markOrigin)}"></label>
            <label class="ds-span2">附加唛头文字（选填）<input data-h="markExtra" value="${esc(doc.markExtra)}" placeholder="如 KEEP DRY / HANDLE WITH CARE / 客户代码"></label>
          </div>
          <div class="ds-checks">
            ${[['poNo', 'PO 号'], ['customerPn', '客户料号'], ['model', '型号'], ['qty', '装箱台数'], ['nw', '净重 N.W.'], ['gw', '毛重 G.W.'], ['meas', '外箱尺寸 MEAS'], ['ctn', '箱号 C/NO.']].map(([k, l]) =>
              `<label><input type="checkbox" data-ms="${k}" ${doc.markShow[k] ? 'checked' : ''}>${l}</label>`
            ).join('')}
          </div>
          <div class="ds-marks-grid" data-marks>${calc.rows.map(r => `
            <article class="ds-mark-card">
              <div class="ds-mark-hd"><span>${esc(r.model || '行 ' + r.index)}</span><b>C/NO.: ${esc(r.ctnRange)} OF ${esc(calc.totalCtnEnd || calc.totalCartons)}</b></div>
              <pre>${esc(buildShippingMarkText(doc, calc, r))}</pre>
            </article>`).join('')}</div>
        </div>`;

      refreshModelDatalist();

      const updateOutputs = () => {
        saveDraft(doc);
        const next = computeShipment(doc);
        const kpi = bodyEl.querySelector('[data-kpi]');
        if (kpi) {
          kpi.innerHTML = `<div><small>总台数</small><b>${fmtInt(next.totalQty)}</b></div>
            <div><small>总箱数</small><b>${fmtInt(next.totalCartons)} 箱</b></div>
            <div><small>总净重 N.W.</small><b>${fmtNum(next.totalNw)} kg</b></div>
            <div><small>总毛重 G.W.</small><b>${fmtNum(next.totalGw)} kg</b></div>
            <div><small>总体积 CBM</small><b>${fmtNum(next.totalCbm, 3)}</b></div>
            <div><small>货值小计 (${esc((doc.currency || 'USD').toUpperCase())})</small><b>${fmtNum(next.subTotal)}</b></div>`;
        }
        next.rows.forEach((r, idx) => {
          const tr = bodyEl.querySelector(`tr[data-idx="${idx}"]`);
          if (!tr) return;
          const ctnCell = tr.querySelector('.ds-ctn-cell');
          if (ctnCell) ctnCell.innerHTML = `<b>${esc(r.ctnRange)}</b>${r.tailQty ? `<br><span class="ds-warn-txt">尾${r.tailQty}台</span>` : ''}`;
          const calcCell = tr.querySelector('.ds-calc-cell');
          if (calcCell) calcCell.innerHTML = `<b>${r.cartons} 箱</b><br>${fmtNum(r.cbm, 3)} CBM<br>${fmtNum(r.amount)}`;
        });
        const marks = bodyEl.querySelector('[data-marks]');
        if (marks) {
          marks.innerHTML = next.rows.map(r => `<article class="ds-mark-card">
            <div class="ds-mark-hd"><span>${esc(r.model || '行 ' + r.index)}</span><b>C/NO.: ${esc(r.ctnRange)} OF ${esc(next.totalCtnEnd || next.totalCartons)}</b></div>
            <pre>${esc(buildShippingMarkText(doc, next, r))}</pre>
          </article>`).join('');
        }
      };

      bodyEl.querySelector('[data-preset]').onchange = e => {
        const picked = allPresets().find(p => p.id === e.target.value);
        if (picked) { applyPreset(picked); renderPlTab(); toast?.(`已切换档案：${picked.name}`); }
      };
      bodyEl.querySelector('[data-save-preset]').onclick = () => {
        const name = prompt('给这套客户单证档案起个名字（如：I-O DATA 日本版 / 巴基斯坦 Najeeb）：', doc.buyer.split(/[,\n]/)[0] || '');
        if (!name || !name.trim()) return;
        const list = loadUserPresets();
        const id = 'user-' + crypto.randomUUID().slice(0, 8);
        list.push({
          id, name: name.trim().slice(0, 60), builtin: false,
          seller: doc.seller, buyer: doc.buyer, consignee: doc.consignee,
          currency: doc.currency, incoterm: doc.incoterm, paymentTerms: doc.paymentTerms,
          pol: doc.pol, pod: doc.pod, markTitle: doc.markTitle, markOrigin: doc.markOrigin,
          bankInfo: doc.bankInfo, tradeMode: doc.tradeMode, exemption: doc.exemption,
          originPlace: doc.originPlace, cols: { ...doc.cols },
        });
        saveUserPresets(list);
        doc.presetId = id;
        saveDraft(doc);
        renderPlTab();
        toast?.(`已保存客户档案「${name.trim()}」`);
      };
      const delBtn = bodyEl.querySelector('[data-del-preset]');
      if (delBtn) delBtn.onclick = () => {
        if (!confirm('删除当前自定义客户档案？')) return;
        const list = loadUserPresets().filter(p => p.id !== doc.presetId);
        saveUserPresets(list);
        doc.presetId = BUILTIN_PRESETS[0].id;
        saveDraft(doc);
        renderPlTab();
      };

      bodyEl.querySelectorAll('[data-h]').forEach(el => {
        el.oninput = () => {
          const k = el.dataset.h;
          doc[k] = el.type === 'number' ? Number(el.value) : el.value;
          updateOutputs();
        };
      });
      bodyEl.querySelectorAll('[data-ms]').forEach(el => {
        el.onchange = () => { doc.markShow[el.dataset.ms] = el.checked; updateOutputs(); };
      });
      bodyEl.querySelector('[data-add-row]').onclick = () => { doc.items.push(makeLine({ poNo: doc.poNo })); saveDraft(doc); renderPlTab(); };
      bodyEl.querySelector('[data-paste-rows]').onclick = () => {
        const raw = prompt('从 Excel 复制多行后粘贴到这里（每行 Tab 或逗号分隔：型号, 数量, 单价, 每箱台数）：');
        if (!raw || !raw.trim()) return;
        const lines = raw.trim().split(/\r?\n/).filter(Boolean);
        const added = [];
        for (const line of lines) {
          const parts = line.split(/\t|[,，]/).map(s => s.trim());
          if (!parts[0]) continue;
          const matched = findCatalogProduct(products, parts[0]);
          const pack = matched ? extractProductPack(matched) : null;
          const hs = inferHs(parts[0], matched?.cat, '');
          added.push(makeLine({
            model: pack?.model || parts[0],
            description: pack?.description || hs.enCat,
            poNo: doc.poNo,
            qty: Number(parts[1]?.replace(/,/g, '')) || 0,
            unitPrice: Number(parts[2]?.replace(/[,$€£¥]/g, '')) || 0,
            pcs: Number(parts[3]) || pack?.pcs || 20,
            lCm: pack?.lCm || 0, wCm: pack?.wCm || 0, hCm: pack?.hCm || 0,
            cartonNw: pack?.cartonNw || 0, cartonGw: pack?.cartonGw || 0,
            hsCode: pack?.hsCode || hs.hs, cnName: pack?.cnName || hs.cnName, declareSpec: pack?.declareSpec || hs.spec,
          }));
        }
        if (added.length) {
          doc.items = [...doc.items, ...added];
          saveDraft(doc);
          renderPlTab();
          toast?.(`已批量导入 ${added.length} 行型号`);
        }
      };

      const tbody = bodyEl.querySelector('[data-rows]');
      tbody.oninput = e => {
        const inp = e.target;
        const tr = inp.closest('tr[data-idx]');
        if (!tr || !inp.dataset.f) return;
        const item = doc.items[Number(tr.dataset.idx)];
        if (!item) return;
        item[inp.dataset.f] = inp.type === 'number' ? Number(inp.value) : inp.value;
        updateOutputs();
      };
      tbody.onchange = e => {
        const inp = e.target;
        if (inp.dataset.f !== 'model') return;
        const tr = inp.closest('tr[data-idx]');
        const item = doc.items[Number(tr?.dataset.idx)];
        if (!item || !products.length) return;
        const found = findCatalogProduct(products, inp.value);
        if (!found) return;
        const pack = extractProductPack(found);
        item.model = pack.model;
        if (!item.description || item.description === item._autoDesc) {
          item.description = pack.description;
          item._autoDesc = pack.description;
        }
        if (pack.pcs) item.pcs = pack.pcs;
        if (pack.lCm) { item.lCm = pack.lCm; item.wCm = pack.wCm; item.hCm = pack.hCm; }
        if (pack.cartonNw) { item.cartonNw = pack.cartonNw; item.cartonGw = pack.cartonGw; }
        item.hsCode = pack.hsCode; item.cnName = pack.cnName; item.declareSpec = pack.declareSpec;
        saveDraft(doc);
        renderPlTab();
        toast?.(`已带入 ${pack.model} 箱规（${pack.pcs} 台/箱）`);
      };
      tbody.onclick = e => {
        const btn = e.target.closest('[data-del-row]');
        if (!btn) return;
        const idx = Number(btn.dataset.delRow);
        if (doc.items.length <= 1) { toast?.('至少保留一行明细'); return; }
        doc.items.splice(idx, 1);
        saveDraft(doc);
        renderPlTab();
      };

      bodyEl.querySelector('[data-copy-pl]').onclick = () => {
        const c = computeShipment(doc);
        const header = ['C/NO.', 'Model', 'Customer P/N', 'Qty(PCS)', 'PCS/CTN', 'Cartons', 'Tail', 'N.W.(KG)', 'G.W.(KG)', 'MEAS(CM)', 'CBM'].join('\t');
        const rows = c.rows.map(r => [r.ctnRange, r.model, r.customerPn, r.qty, r.pcs, r.cartons, r.tailQty || '', r.nw, r.gw, r.measText, r.cbm].join('\t'));
        const total = ['TOTAL', '', '', c.totalQty, '', c.totalCartons, '', c.totalNw, c.totalGw, '', c.totalCbm].join('\t');
        void copyText([header, ...rows, total].join('\n'), toast, '已复制 PL 制表符明细，可直接粘贴到任意 Excel');
      };
      bodyEl.querySelector('[data-print-pl]').onclick = () => { try { printCommercialDoc(doc, computeShipment(doc), 'pl'); } catch (e) { toast?.(e.message); } };
      bodyEl.querySelector('[data-exp-pl]').onclick = () => { void exportStandardWorkbook(doc, computeShipment(doc), 'pl').catch(e => toast?.(e.message || '导出失败')); };
      bodyEl.querySelector('[data-copy-marks]').onclick = () => {
        const c = computeShipment(doc);
        const all = c.rows.map(r => `=== ${r.model || 'Item ' + r.index} (${r.ctnRange}) ===\n${buildShippingMarkText(doc, c, r)}`).join('\n\n');
        void copyText(all, toast, '已复制全部正侧唛文本');
      };
      bodyEl.querySelector('[data-print-marks]').onclick = () => { try { printShippingMarks(doc, computeShipment(doc)); } catch (e) { toast?.(e.message); } };
    }

    function renderDocsTab() {
      const calc = computeShipment(doc);
      const cur = (doc.currency || 'USD').toUpperCase();
      const cols = doc.cols || {};

      let subHtml = '';
      if (docSub === 'template') {
        subHtml = `
          <div class="ds-section">
            <div class="ds-sec-head">
              <h3>🎯 上传客户专属 Excel 模板原样套打（解决不同客户格式差异）</h3>
              <button type="button" class="ds-btn" data-dl-sample-tpl>📥 下载占位符示例模板</button>
            </div>
            <p class="ds-muted">把客户或公司原有的 <code>.xlsx</code> 模板里需要填数的位置改成 <code>{{占位符}}</code>（改一次永久复用）。上传后工具在浏览器本地把算好的抬头和明细行灌进去，<strong>完整保留原模板的列宽、合并单元格、边框和工作表</strong>。</p>
            <div class="ds-drop" data-tpl-drop>
              <input type="file" accept=".xlsx,.xlsm" hidden data-tpl-file>
              <div><b>拖入客户专属 .xlsx 模板</b>，立即灌入当前 ${calc.rows.length} 行出货数据并下载成品 Excel</div>
              <button type="button" class="primary" data-tpl-pick>📂 选择模板并立即套打导出</button>
              <p class="ds-status" role="status">${esc(tplStatus)}</p>
            </div>
            <details class="ds-fold" open><summary>可用占位符速查表（直接复制填进 Excel 模板单元格）</summary>
              <div class="ds-token-grid">
                <div><b>表头 / 汇总占位符</b><code>{{INV_NO}}</code> 发票号 · <code>{{PO_NO}}</code> PO号 · <code>{{DATE}}</code> 日期<br><code>{{SELLER}}</code> 卖方 · <code>{{BUYER}}</code> 买方 · <code>{{CONSIGNEE}}</code> 收货人<br><code>{{CURRENCY}}</code> 币种 · <code>{{INCOTERM}}</code> 条款 · <code>{{PAYMENT_TERMS}}</code> 付款<br><code>{{POL}}</code> 起运港 · <code>{{POD}}</code> 目的港 · <code>{{BANK_INFO}}</code> 银行信息<br><code>{{TOTAL_QTY}}</code> 总台数 · <code>{{TOTAL_CTNS}}</code> 总箱数 · <code>{{TOTAL_NW}}</code> 总净重<br><code>{{TOTAL_GW}}</code> 总毛重 · <code>{{TOTAL_CBM}}</code> 总CBM · <code>{{TOTAL_AMOUNT}}</code> 总金额<br><code>{{AMOUNT_WORDS}}</code> 英文大写金额</div>
                <div><b>明细循环行占位符（写在同一行即可自动向下展开）</b><code>{{ITEM_NO}}</code> 序号 · <code>{{MODEL}}</code> 型号 · <code>{{CUSTOMER_PN}}</code> 客户料号<br><code>{{DESC}}</code> 英文品名 · <code>{{HS_CODE}}</code> HS编码 · <code>{{QTY}}</code> 数量<br><code>{{UNIT_PRICE}}</code> 单价 · <code>{{AMOUNT}}</code> 行小计 · <code>{{PCS_PER_CTN}}</code> 台/箱<br><code>{{CTNS}}</code> 箱数 · <code>{{CTN_RANGE}}</code> 箱号区间 · <code>{{CTN_OF}}</code> 1-75 OF 167<br><code>{{NW}}</code> 行净重 · <code>{{GW}}</code> 行毛重 · <code>{{CBM}}</code> 行CBM · <code>{{MEAS}}</code> 箱规</div>
              </div>
            </details>
          </div>`;
      } else if (docSub === 'customs') {
        subHtml = `
          <div class="ds-section">
            <div class="ds-sec-head">
              <h3>🛃 出口报关草单（内置 Cudy 网通 HS 编码与规范申报要素）</h3>
              <div class="ds-btn-row">
                <button type="button" class="ds-btn" data-copy-customs>复制报关明细</button>
                <button type="button" class="ds-btn" data-print-doc="customs">打印 / PDF</button>
                <button type="button" class="primary" data-exp-doc="customs">导出报关草单 Excel</button>
              </div>
            </div>
            <div class="ds-form-grid">
              <label>贸易方式<input data-h="tradeMode" value="${esc(doc.tradeMode)}"></label>
              <label>征免性质<input data-h="exemption" value="${esc(doc.exemption)}"></label>
              <label>境内货源地<input data-h="originPlace" value="${esc(doc.originPlace)}"></label>
              <label>成交方式<input data-h="incoterm" value="${esc(doc.incoterm)}"></label>
            </div>
            <div class="ds-table-wrap"><table class="ds-table ds-edit-table">
              <thead><tr><th>项号</th><th>型号</th><th>HS 编码</th><th>中文品名</th><th>数量/金额(${esc(cur)})</th><th>净重/毛重</th><th>规范申报要素（可直接编辑）</th></tr></thead>
              <tbody data-customs-rows>${calc.rows.map((r, idx) => `<tr data-idx="${idx}">
                <td>${r.index}</td>
                <td><b>${esc(r.model)}</b></td>
                <td><input data-cf="hsCode" value="${esc(r.hsCode)}" class="ds-hs-in"></td>
                <td><input data-cf="cnName" value="${esc(r.cnName)}"></td>
                <td class="r">${fmtInt(r.qty)} 台<br><b>${fmtNum(r.amount)}</b></td>
                <td class="r">${fmtNum(r.nw)} / ${fmtNum(r.gw)} kg</td>
                <td><input data-cf="declareSpec" value="${esc(r.declareSpec)}"></td>
              </tr>`).join('')}</tbody>
            </table></div>
          </div>`;
      } else {
        const isPi = docSub === 'pi';
        subHtml = `
          <div class="ds-section">
            <div class="ds-sec-head">
              <h3>${isPi ? '📑 Proforma Invoice (PI 形式发票)' : '🧾 Commercial Invoice (CI 商业发票)'}</h3>
              <div class="ds-btn-row">
                <button type="button" class="ds-btn" data-copy-ci>复制明细块（贴进客户表）</button>
                <button type="button" class="ds-btn" data-print-doc="${docSub}">打印 / 存 PDF</button>
                <button type="button" class="ds-btn" data-exp-doc="${docSub}">导出单表 Excel</button>
                <button type="button" class="primary" data-exp-doc="all">📦 一键导出全套五表 Excel</button>
              </div>
            </div>
            <div class="ds-checks">
              <span>显示列开关：</span>
              ${[['poNo', 'PO 号'], ['customerPn', '客户料号'], ['hsCode', 'HS 编码'], ['origin', '原产地'], ['cartons', '箱数与箱号'], ['bank', '银行收款信息']].map(([k, l]) =>
                `<label><input type="checkbox" data-col="${k}" ${cols[k] ? 'checked' : ''}>${l}</label>`
              ).join('')}
            </div>
            <div class="ds-form-grid">
              <label>币种<select data-h="currency">${['USD', 'EUR', 'JPY', 'GBP', 'CNY', 'HKD'].map(c => `<option ${c === cur ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
              <label>贸易条款<input data-h="incoterm" value="${esc(doc.incoterm)}" placeholder="FOB SHENZHEN"></label>
              <label>运费 (+)<input type="number" step="0.01" data-h="freightFee" value="${doc.freightFee}"></label>
              <label>保费 (+)<input type="number" step="0.01" data-h="insuranceFee" value="${doc.insuranceFee}"></label>
              <label>折扣 (-)<input type="number" step="0.01" data-h="discount" value="${doc.discount}"></label>
              <label class="ds-span3">付款条款<input data-h="paymentTerms" value="${esc(doc.paymentTerms)}"></label>
              <label class="ds-span2">卖方抬头 (Seller)<textarea rows="2" data-h="seller">${esc(doc.seller)}</textarea></label>
              <label class="ds-span2">收货人 (Consignee，留空同 Buyer)<textarea rows="2" data-h="consignee">${esc(doc.consignee)}</textarea></label>
              <label class="ds-span2">收款银行信息<textarea rows="3" data-h="bankInfo">${esc(doc.bankInfo)}</textarea></label>
              <label class="ds-span2">条款与备注<textarea rows="3" data-h="remark">${esc(doc.remark)}</textarea></label>
            </div>
            <div class="ds-inv-summary" data-inv-summary>
              <div><small>货值小计</small><b>${fmtNum(calc.subTotal)} ${esc(cur)}</b></div>
              <div><small>最终总金额</small><b class="ds-total-big">${fmtNum(calc.grandTotal)} ${esc(cur)}</b></div>
              <div class="ds-words-box"><small>英文大写金额（自动生成）</small><b>${esc(calc.amountWords)}</b></div>
            </div>
            <div class="ds-table-wrap"><table class="ds-table">
              <thead><tr><th>#</th>${cols.poNo ? '<th>PO No.</th>' : ''}${cols.customerPn ? '<th>Customer P/N</th>' : ''}<th>Model / Description</th>${cols.hsCode ? '<th>HS Code</th>' : ''}<th>Qty</th><th>Unit Price</th><th>Amount (${esc(cur)})</th>${cols.cartons ? '<th>CTNS / C/NO.</th>' : ''}</tr></thead>
              <tbody>${calc.rows.map(r => `<tr>
                <td>${r.index}</td>
                ${cols.poNo ? `<td>${esc(r.poNo || doc.poNo)}</td>` : ''}
                ${cols.customerPn ? `<td>${esc(r.customerPn)}</td>` : ''}
                <td><b>${esc(r.model)}</b><br><small>${esc(r.description)}</small></td>
                ${cols.hsCode ? `<td>${esc(r.hsCode)}</td>` : ''}
                <td class="r">${fmtInt(r.qty)}</td>
                <td class="r">${fmtNum(r.unitPrice)}</td>
                <td class="r"><b>${fmtNum(r.amount)}</b></td>
                ${cols.cartons ? `<td>${r.cartons} (${esc(r.ctnRange)})</td>` : ''}
              </tr>`).join('')}</tbody>
            </table></div>
          </div>`;
      }

      bodyEl.innerHTML = `
        <div class="ds-subtabs">
          <button type="button" data-sub="ci" aria-pressed="${docSub === 'ci'}">CI 商业发票</button>
          <button type="button" data-sub="pi" aria-pressed="${docSub === 'pi'}">PI 形式发票</button>
          <button type="button" data-sub="customs" aria-pressed="${docSub === 'customs'}">报关草单</button>
          <button type="button" data-sub="template" aria-pressed="${docSub === 'template'}">🎯 客户专属模板套打</button>
        </div>
        ${subHtml}`;

      bodyEl.querySelectorAll('[data-sub]').forEach(b => {
        b.onclick = () => { docSub = b.dataset.sub; renderDocsTab(); };
      });
      bodyEl.querySelectorAll('[data-col]').forEach(el => {
        el.onchange = () => { doc.cols[el.dataset.col] = el.checked; saveDraft(doc); renderDocsTab(); };
      });
      const updateInvSummary = () => {
        const box = bodyEl.querySelector('[data-inv-summary]');
        if (!box) return;
        const next = computeShipment(doc);
        const c = (doc.currency || 'USD').toUpperCase();
        box.innerHTML = `<div><small>货值小计</small><b>${fmtNum(next.subTotal)} ${esc(c)}</b></div>
          <div><small>最终总金额</small><b class="ds-total-big">${fmtNum(next.grandTotal)} ${esc(c)}</b></div>
          <div class="ds-words-box"><small>英文大写金额（自动生成）</small><b>${esc(next.amountWords)}</b></div>`;
      };
      bodyEl.querySelectorAll('[data-h]').forEach(el => {
        const sync = () => {
          const k = el.dataset.h;
          doc[k] = el.type === 'number' ? Number(el.value) : el.value;
          saveDraft(doc);
          if (k === 'currency') renderDocsTab();
          else if (['freightFee', 'insuranceFee', 'discount'].includes(k)) updateInvSummary();
        };
        el.oninput = sync;
        if (el.tagName === 'SELECT') el.onchange = sync;
      });
      const customsBody = bodyEl.querySelector('[data-customs-rows]');
      if (customsBody) {
        customsBody.oninput = e => {
          const inp = e.target;
          const tr = inp.closest('tr[data-idx]');
          if (!tr || !inp.dataset.cf) return;
          doc.items[Number(tr.dataset.idx)][inp.dataset.cf] = inp.value;
          saveDraft(doc);
        };
      }
      bodyEl.querySelectorAll('[data-exp-doc]').forEach(b => {
        b.onclick = () => { void exportStandardWorkbook(doc, computeShipment(doc), b.dataset.expDoc).catch(e => toast?.(e.message || '导出失败')); };
      });
      bodyEl.querySelectorAll('[data-print-doc]').forEach(b => {
        b.onclick = () => { try { printCommercialDoc(doc, computeShipment(doc), b.dataset.printDoc); } catch (e) { toast?.(e.message); } };
      });
      const copyCi = bodyEl.querySelector('[data-copy-ci]');
      if (copyCi) copyCi.onclick = () => {
        const c = computeShipment(doc);
        const lines = [
          ['#', 'Model', 'Customer P/N', 'Description', 'HS Code', 'Qty', 'Unit Price', 'Amount', 'CTNS', 'C/NO.'].join('\t'),
          ...c.rows.map(r => [r.index, r.model, r.customerPn, r.description, r.hsCode, r.qty, r.unitPrice, r.amount, r.cartons, r.ctnRange].join('\t')),
          ['TOTAL', '', '', '', '', c.totalQty, '', c.grandTotal, c.totalCartons, ''].join('\t'),
          c.amountWords,
        ];
        void copyText(lines.join('\n'), toast, '已复制发票明细与大写金额，可直接贴进任意客户 Excel');
      };
      const copyCustoms = bodyEl.querySelector('[data-copy-customs]');
      if (copyCustoms) copyCustoms.onclick = () => {
        const c = computeShipment(doc);
        const lines = [
          ['项号', 'HS编码', '中文品名', '型号', '数量', '单价', '总价', '箱数', '净重(KG)', '毛重(KG)', '规范申报要素'].join('\t'),
          ...c.rows.map(r => [r.index, r.hsCode, r.cnName, r.model, r.qty, r.unitPrice, r.amount, r.cartons, r.nw, r.gw, r.declareSpec].join('\t')),
        ];
        void copyText(lines.join('\n'), toast, '已复制报关草单明细');
      };
      const dlSample = bodyEl.querySelector('[data-dl-sample-tpl]');
      if (dlSample) dlSample.onclick = () => { void downloadSampleTemplate().catch(e => toast?.(e.message || '下载失败')); };
      const tplInput = bodyEl.querySelector('[data-tpl-file]');
      const tplDrop = bodyEl.querySelector('[data-tpl-drop]');
      const runTemplate = async file => {
        if (!file) return;
        if (!/\.xlsx?m?$/i.test(file.name)) { tplStatus = '请上传 .xlsx 格式的 Excel 模板文件'; renderDocsTab(); return; }
        tplStatus = `正在将当前 ${doc.items.length} 行数据灌入「${file.name}」…`;
        renderDocsTab();
        try {
          const res = await fillCustomerTemplate(file, doc, computeShipment(doc));
          tplStatus = res.totalReplaced > 0
            ? `✓ 套打完成！已替换 ${res.totalReplaced} 处占位符并下载「${res.outName}」。`
            : `已导出「${res.outName}」，但未在模板中检测到 {{...}} 占位符（可先下载上方示例模板对照添加）。`;
        } catch (e) {
          tplStatus = e?.message || '模板处理失败，请确认文件为未加密的标准 .xlsx';
        }
        renderDocsTab();
      };
      if (tplInput && tplDrop) {
        bodyEl.querySelector('[data-tpl-pick]').onclick = () => tplInput.click();
        tplInput.onchange = () => { const f = tplInput.files?.[0]; tplInput.value = ''; void runTemplate(f); };
        tplDrop.ondragover = e => { e.preventDefault(); tplDrop.classList.add('is-over'); };
        tplDrop.ondragleave = () => tplDrop.classList.remove('is-over');
        tplDrop.ondrop = e => { e.preventDefault(); tplDrop.classList.remove('is-over'); void runTemplate(e.dataTransfer?.files?.[0]); };
      }
    }

    function renderTab() {
      if (activeTab === 'po') renderPoTab();
      else if (activeTab === 'pl') renderPlTab();
      else renderDocsTab();
    }

    wrap.querySelectorAll('[data-tab]').forEach(btn => {
      btn.onclick = () => setTab(btn.dataset.tab);
    });
    wrap.querySelector('[data-close]').onclick = () => modal.close();
    modal.addEventListener('close', () => {
      disposed = true;
      if (wrap.parentNode === modal) {
        modal.removeAttribute('aria-labelledby');
        wrap.remove();
      }
    }, { once: true });

    renderTab();
  }

  window.ODMDocsStudio = { mount, computeShipment, amountToWords, auditParsedPo, inferHs, extractProductPack, fillCustomerTemplateWorkbook };
})();
