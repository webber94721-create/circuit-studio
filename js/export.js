/* =====================================================================
 * export.js — 存檔、開檔、匯出圖片、網表
 * ---------------------------------------------------------------------
 * 存檔方式會自動選擇：
 *   1. 在 Claude 網頁預覽裡 → 用 Claude 提供的下載功能
 *   2. Chrome / Edge → 跳出「另存新檔」視窗，之後 Ctrl+S 直接覆蓋同一個檔案
 *   3. 其他瀏覽器 → 一般下載
 * ===================================================================== */
(function () {
  const App = window.App;
  const S = App.state, doc = App.doc, geo = App.geo;
  const io = (App.io = { claudeDl: null });

  const stamp = () => {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
  };
  const baseName = () => (S.fileName || '未命名').replace(/\.json$/i, '').replace(/[\\/:*?"<>|]/g, '_');

  /** 存一個檔案給使用者 */
  async function saveBlob(name, data, mime, desc, ext) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
    if (io.claudeDl) {
      try { await io.claudeDl.save({ filename: name, data: blob }); App.ui.toast('已儲存 ' + name); return true; }
      catch (e) {
        const c = e && e.code;
        App.ui.toast(c === 'declined' ? '已取消' : c === 'host_unavailable' ? '這個 App 不能存檔，請改用瀏覽器開啟' : '無法下載（' + (c || '錯誤') + '）');
        return false;
      }
    }
    if (window.showSaveFilePicker) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: desc, accept: { [mime]: [ext] } }] });
        const w = await h.createWritable(); await w.write(blob); await w.close();
        App.ui.toast('已儲存 ' + h.name);
        return h;
      } catch (e) { if (e && e.name === 'AbortError') return false; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    App.ui.toast('已下載 ' + name);
    return true;
  }

  /* ---------- 專案檔 ---------- */
  function projectJSON() { return JSON.stringify(S.project, null, 1); }

  async function save(as) {
    const json = projectJSON();
    if (!as && S.fileHandle) {
      try {
        const w = await S.fileHandle.createWritable(); await w.write(json); await w.close();
        S.dirty = false; App.ui.refresh(); App.ui.toast('已儲存 ' + S.fileHandle.name); return;
      } catch (e) { S.fileHandle = null; }
    }
    const r = await saveBlob(baseName() + '.json', json, 'application/json', '電路專案', '.json');
    if (r && r !== true) { S.fileHandle = r; S.fileName = r.name; }
    if (r) { S.dirty = false; App.ui.refresh(); doc.autosave(); }
  }

  function loadText(text, name) {
    let j;
    try { j = JSON.parse(text); } catch (e) { return App.ui.toast('這不是有效的專案檔'); }
    if (!j || !Array.isArray(j.sheets)) return App.ui.toast('這不是電路繪圖的專案檔');
    doc.pushUndo();
    S.project = doc.sanitize(j);
    S.sheetId = S.project.sheets[0].id;
    S.views = {}; S.sel.clear();
    S.fileName = (name || '未命名').replace(/\.json$/i, '');
    S.dirty = false;
    doc.commit({ clean: true });
    requestAnimationFrame(() => App.ed.fit());
    App.ui.toast('已開啟 ' + S.fileName);
  }

  async function open() {
    if (window.showOpenFilePicker && !io.claudeDl) {
      try {
        const [h] = await window.showOpenFilePicker({ types: [{ description: '電路專案', accept: { 'application/json': ['.json'] } }] });
        const f = await h.getFile();
        loadText(await f.text(), f.name);
        S.fileHandle = h;
        return;
      } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => { const f = inp.files[0]; if (f) loadText(await f.text(), f.name); };
    inp.click();
  }

  /* ---------- 匯出圖片 ---------- */
  /**
   * 產生獨立的 SVG 字串
   * opts: { selection: 只匯出選取的物件, pad: 邊距,
   *         bg: 'white' 白底黑線 | 'clear' 透明黑線 | 'black' 黑底白線 | 'clearw' 透明白線 }
   *   （舊參數 transparent: true 等於 bg:'clear'）
   */
  /* ---------- 內建字型：匯出圖片時把字型檔一起包進 SVG，圖片才會用到正確的字 ---------- */
  const FONT_FILES = [
    ['stix-two-text-latin-400-normal.woff2', 400, 'normal'], ['stix-two-text-latin-400-italic.woff2', 400, 'italic'],
    ['stix-two-text-latin-700-normal.woff2', 700, 'normal'], ['stix-two-text-latin-700-italic.woff2', 700, 'italic'],
  ];
  let fontCSS = '';
  async function loadFonts() {
    try {
      const parts = await Promise.all(FONT_FILES.map(async ([f, w, st]) => {
        const buf = await (await fetch('fonts/' + f)).arrayBuffer();
        let bin = ''; const u = new Uint8Array(buf);
        for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
        return `@font-face{font-family:'STIX Two Text';src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2');font-weight:${w};font-style:${st}}`;
      }));
      fontCSS = parts.join('');
    } catch (e) { fontCSS = ''; /* 直接雙擊 index.html 開啟時讀不到字型檔，匯出會改用 Times New Roman */ }
  }

  function buildSVG(opts = {}) {
    const sh = doc.sheet();
    const only = opts.selection && S.sel.size ? new Set(S.sel) : null;
    const bgMode = opts.bg || (opts.transparent ? 'clear' : 'white');
    const dark = bgMode === 'black' || bgMode === 'clearw';
    let inner = App.render.contentSVG(sh, { only });
    // 黑底白線：黑色換成白色、白色（空心圈的底）換成黑色，其他顏色不變
    if (dark) inner = inner.replace(/#ffffff/gi, '@@BG@@').replace(/#111111/gi, '#ffffff').replace(/@@BG@@/g, '#000000');
    // 用隱藏的 SVG 量出圖面大小
    const probe = document.querySelector('#probe');
    probe.innerHTML = `<g>${inner}</g>`;
    let b;
    try { b = probe.firstChild.getBBox(); } catch (e) { b = null; }
    probe.innerHTML = '';
    if (!b || (!b.width && !b.height)) return null;
    const p = opts.pad ?? 5;   // 邊距：留一點點白，不會完全貼齊（也要容納線條的粗細）
    const x = Math.floor(b.x - p), y = Math.floor(b.y - p), w = Math.ceil(b.width + 2 * p), h = Math.ceil(b.height + 2 * p);
    const bg = bgMode === 'clear' || bgMode === 'clearw' ? '' : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${dark ? '#000000' : '#ffffff'}"/>`;
    const defs = fontCSS && inner.includes('STIX Two Text') ? `<defs><style>${fontCSS}</style></defs>` : '';
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${defs}${bg}${inner}</svg>`, w, h };
  }

  function toPNG(o, scale) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = Math.round(o.w * scale); c.height = Math.round(o.h * scale);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          c.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png');
        } catch (e) { rej(e); }
      };
      img.onerror = rej;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(o.svg);
    });
  }

  async function copyImage(opts = {}) {
    const o = buildSVG(opts);
    if (!o) return App.ui.toast('沒有東西可以複製');
    try {
      const blob = await toPNG(o, opts.scale || 3);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      App.ui.toast('圖片已複製，可以直接貼到 Word、PPT');
    } catch (e) { App.ui.toast('這個瀏覽器不支援複製圖片，請改用匯出 PNG'); }
  }

  /* ---------- 網表（SPICE 格式） ---------- */
  function netlist() {
    const sh = doc.sheet();
    const idx = geo.pinIndex(sh);
    const parent = new Map();
    const find = (k) => { if (!parent.has(k)) parent.set(k, k); let r = k; while (parent.get(r) !== r) r = parent.get(r); parent.set(k, r); return r; };
    const unite = (a, b) => { const x = find(a), y = find(b); if (x !== y) parent.set(x, y); };
    const routed = sh.wires.map((w) => geo.route(w.pts, idx));
    // 1. 同一條導線上的所有點相連
    for (const r of routed) for (let i = 1; i < r.length; i++) unite(geo.key(r[0]), geo.key(r[i]));
    // 2. 落在別條導線中間的端點（T 字接點）也相連
    const ends = [...routed.flatMap((r) => [r[0], r[r.length - 1]])];
    for (const it of sh.items) if (it.type === 'comp') ends.push(...geo.pins(it));
    for (const p of ends) for (const r of routed)
      for (let i = 0; i < r.length - 1; i++) if (geo.onSeg(p, r[i], r[i + 1])) unite(geo.key(p), geo.key(r[0]));
    // 3. 幫每個網路取名字：接地 = 0，電源符號、端點用它們的名稱，其他自動編號
    const names = new Map();
    const plain = (s) => String(s).replace(/[_^{}]/g, '').replace(/\s+/g, '_');
    for (const it of sh.items) if (it.type === 'comp') {
      const ps = geo.pins(it);
      if (!ps.length) continue;
      const root = find(geo.key(ps[0]));
      if (it.kind === 'gnd') names.set(root, '0');
      else if (['vdd', 'vdd_arrow', 'vss', 'term'].includes(it.kind) && it.name && !names.has(root)) names.set(root, plain(it.name));
    }
    let n = 1;
    const netOf = (p) => {
      const root = find(geo.key(p));
      if (!names.has(root)) names.set(root, 'N' + String(n++).padStart(3, '0'));
      return names.get(root);
    };
    // 4. 輸出每個元件
    const lines = [`* ${S.fileName} / ${sh.name}`, `* 由電路繪圖 Circuit Studio 產生`];
    for (const it of sh.items) {
      if (it.type !== 'comp') continue;
      const D = App.COMPONENTS[it.kind];
      if (!D.spice) continue;
      const ps = geo.pins(it), byName = {};
      ps.forEach((p) => (byName[p.n] = p));
      const nodes = D.spice.order.map((pn) => (byName[pn] ? netOf(byName[pn]) : '?'));
      let name = plain(it.name || D.prefix + '?');
      const letter = { M: 'M', Q: 'Q', R: 'R', C: 'C', L: 'L', D: 'D', V: 'V', I: 'I', E: 'E', G: 'G' }[D.prefix] || 'X';
      if (name[0].toUpperCase() !== letter) name = letter + name;
      lines.push(`${name} ${nodes.join(' ')} ${it.value || D.spice.dflt}`.trim());
    }
    lines.push('.end');
    return lines.join('\n');
  }

  loadFonts();
  Object.assign(io, { loadFonts, saveBlob, save, open, loadText, buildSVG, toPNG, copyImage, netlist, stamp, baseName, projectJSON });
})();
