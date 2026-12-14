/* =====================================================================
 * ui.js — 介面：選單、工具列、元件庫、屬性面板、分頁、狀態列、對話框、快捷鍵
 * ---------------------------------------------------------------------
 * 所有功能都登記在 App.actions（下面的 ACTIONS），
 * 選單、工具列、快捷鍵都只是去呼叫這些動作。
 * 想加新功能：在 ACTIONS 加一筆，再把名字放進 MENUS 或工具列即可。
 * ===================================================================== */
(function () {
  const App = window.App;
  const S = App.state, doc = App.doc, geo = App.geo;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = geo.esc;
  const ed = () => App.ed;
  const COLORS = ['#111111', '#2563eb', '#dc2626', '#16a34a', '#ea580c', '#9333ea', '#6b7280'];

  /* ---------- 圖示（24×24，線條風格） ---------- */
  const ICON = {
    select: 'M5 3l12 9-5.5 1 3 6.5-2.2 1-3-6.5L5 17z',
    wire: 'M4 19V8h16M4 19h0',
    text: 'M5 5h14M12 5v14M9 19h6',
    rect: 'M4 6h16v12H4z',
    tri: 'M5 4v16l15-8z',
    line: 'M5 19L19 5M19 5h-6M19 5v6',
    undo: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2',
    redo: 'M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h2',
    rotate: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',
    flip: 'M12 3v18M8 7L4 12l4 5zM16 7l4 5-4 5z',
    del: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
    zin: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM16 16l5 5M8 11h6M11 8v6',
    zout: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM16 16l5 5M8 11h6',
    fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
    lib: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    props: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
    exp: 'M12 4v11M7 10l5 5 5-5M5 20h14',
    hand: 'M8 12V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V5.5a1.5 1.5 0 0 1 3 0V12M17 12V8.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1a6 6 0 0 1-5-2.7L4 14.5a1.5 1.5 0 0 1 2.5-1.7L8 15',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;

  /* ---------- 動作 ---------- */
  const isNarrow = () => window.matchMedia('(max-width: 760px)').matches;
  /** 套用圖面風格（線寬、字型、粗體…），整個專案一起換 */
  function applyPreset(k) {
    const p = doc.PRESETS[k];
    if (!p) return;
    doc.pushUndo();
    const { name, ...st } = p;
    Object.assign(S.project.style, st);
    doc.commit();
    buildLibrary();
    toast('已套用「' + name + '」');
  }
  function isPreset(k) {
    const p = doc.PRESETS[k], st = doc.style();
    return !!p && Object.keys(p).every((key) => key === 'name' || st[key] === p[key]);
  }
  const togglePref = (k) => { S.prefs[k] = !S.prefs[k]; doc.savePrefs(); applyLayout(); App.render.draw(); refresh(); };

  const ACTIONS = {
    newProject: { label: '新增專案', run: () => confirmDirty('開新專案', () => { doc.newProject(); doc.commit({ clean: true }); ed().fit(); }) },
    open: { label: '開啟專案…', key: 'Ctrl+O', run: () => confirmDirty('開啟其他專案', () => App.io.open()) },
    save: { label: '儲存', key: 'Ctrl+S', run: () => App.io.save() },
    saveAs: { label: '另存新檔…', key: 'Ctrl+Shift+S', run: () => App.io.save(true) },
    exportImg: { label: '匯出圖片…', key: 'Ctrl+E', run: () => dlgExport() },
    copyImg: { label: '複製圖片到剪貼簿', key: 'Ctrl+Shift+C', run: () => App.io.copyImage({ selection: S.sel.size > 0 }) },
    netlist: { label: '檢視網表（SPICE）…', run: () => dlgNetlist() },

    undo: { label: '復原', key: 'Ctrl+Z', run: () => doc.undo(), enabled: () => S.undo.length > 0 },
    redo: { label: '重做', key: 'Ctrl+Y', keys: ['Ctrl+Shift+Z'], run: () => doc.redo(), enabled: () => S.redo.length > 0 },
    cut: { label: '剪下', key: 'Ctrl+X', run: () => ed().cut(), enabled: () => S.sel.size > 0 },
    copy: { label: '複製', key: 'Ctrl+C', run: () => ed().copy(), enabled: () => S.sel.size > 0 },
    paste: { label: '貼上', key: 'Ctrl+V', run: () => ed().paste(), enabled: () => !!S.clip },
    dup: { label: '再製一份', key: 'Ctrl+D', run: () => ed().dup(), enabled: () => S.sel.size > 0 },
    del: { label: '刪除', key: 'Delete', keys: ['Backspace'], run: () => ed().del(), enabled: () => S.sel.size > 0 },
    selectAll: { label: '全選', key: 'Ctrl+A', run: () => ed().selectAll() },
    rotate: { label: '順時針旋轉', key: 'R', run: () => ed().rotate() },
    rotateCCW: { label: '逆時針旋轉', key: 'Shift+R', run: () => ed().rotateCCW() },
    flipH: { label: '左右翻轉', key: 'X', run: () => ed().flipH() },
    flipV: { label: '上下翻轉', key: 'Y', run: () => ed().flipV() },

    tool_select: { label: '選取', key: 'V', run: () => ed().setTool('select'), on: () => S.tool === 'select' },
    tool_pan: { label: '平移（手形）', key: 'H', run: () => ed().setTool('pan'), on: () => S.tool === 'pan' },
    tool_wire: { label: '導線', key: 'W', run: () => ed().setTool('wire'), on: () => S.tool === 'wire' },
    tool_text: { label: '文字', key: 'T', run: () => ed().setTool('text'), on: () => S.tool === 'text' },
    tool_rect: { label: '方框', key: 'B', run: () => ed().setTool('rect'), on: () => S.tool === 'rect' },
    tool_tri: { label: '三角形（放大器）', key: 'A', run: () => ed().setTool('tri'), on: () => S.tool === 'tri' },
    tool_line: { label: '線條／箭頭', key: 'L', run: () => ed().setTool('line'), on: () => S.tool === 'line' },

    zoomIn: { label: '放大', key: '+', keys: ['='], run: () => ed().zoomBy(1.25) },
    zoomOut: { label: '縮小', key: '-', run: () => ed().zoomBy(0.8) },
    zoom100: { label: '實際大小', key: '1', run: () => ed().zoomTo(1.5) },
    fit: { label: '全部顯示', key: 'F', run: () => ed().fit() },
    zoomSel: { label: '縮放到選取範圍', key: 'Shift+F', run: () => ed().zoomSel(), enabled: () => S.sel.size > 0 },
    zoom50: { label: '50%', run: () => ed().zoomTo(0.75) },
    zoom200: { label: '200%', run: () => ed().zoomTo(3) },
    zoom400: { label: '400%', run: () => ed().zoomTo(6) },
    toggleMinimap: { label: '小地圖', key: 'M', run: () => togglePref('minimap'), on: () => S.prefs.minimap },
    toggleGrid: { label: '顯示格點', key: 'G', run: () => togglePref('grid'), on: () => S.prefs.grid },
    toggleSnap: { label: '對齊格點', run: () => togglePref('snap'), on: () => S.prefs.snap },
    toggleLib: { label: '元件庫', run: () => togglePref('library'), on: () => S.prefs.library },
    toggleInspector: { label: '屬性面板', run: () => togglePref('inspector'), on: () => S.prefs.inspector },
    preset_textbook: { label: '風格：教科書（Sedra）', run: () => applyPreset('textbook'), on: () => isPreset('textbook') },
    preset_razavi: { label: '風格：Razavi（粗線、粗體）', run: () => applyPreset('razavi'), on: () => isPreset('razavi') },
    preset_ieee: { label: '風格：IEEE 論文（細線）', run: () => applyPreset('ieee'), on: () => isPreset('ieee') },

    newSheet: { label: '新增分頁', run: () => { doc.pushUndo(); const sh = doc.newSheet(); S.sheetId = sh.id; S.sel.clear(); doc.commit(); } },
    renameSheet: { label: '重新命名分頁', run: () => renameTab(S.sheetId) },
    deleteSheet: { label: '刪除分頁', run: () => closeTab(S.sheetId), enabled: () => S.project.sheets.length > 1 },

    shortcuts: { label: '快捷鍵一覽', key: '?', run: () => dlgShortcuts() },
    about: { label: '關於', run: () => dlgAbout() },
    escape: { label: '取消', key: 'Escape', run: () => { if (!$('#dialog').hidden) return closeDialog(); closeMenu(); ed().escape(); } },
    finishWire: { label: '完成導線', key: 'Enter', run: () => ed().finishWire() },
  };
  App.actions = ACTIONS;

  /* 上方選單（字串是 ACTIONS 的名字，'-' 是分隔線） */
  const MENUS = [
    { name: '檔案', items: ['newProject', 'open', 'save', 'saveAs', '-', 'exportImg', 'copyImg', 'netlist'] },
    { name: '編輯', items: ['undo', 'redo', '-', 'cut', 'copy', 'paste', 'dup', 'del', '-', 'selectAll', '-', 'rotate', 'rotateCCW', 'flipH', 'flipV'] },
    { name: '插入', items: ['tool_wire', 'tool_text', 'tool_rect', 'tool_tri', 'tool_line'] },
    { name: '檢視', items: ['tool_pan', '-', 'zoomIn', 'zoomOut', 'zoom100', 'fit', 'zoomSel', '-', 'toggleMinimap', 'preset_textbook', 'preset_razavi', 'preset_ieee', '-', 'toggleGrid', 'toggleSnap', '-', 'toggleLib', 'toggleInspector'] },
    { name: '分頁', items: ['newSheet', 'renameSheet', 'deleteSheet'] },
    { name: '說明', items: ['shortcuts', 'about'] },
  ];

  /* ---------- 快捷鍵 ---------- */
  const keymap = new Map();
  const norm = (s) => s.toLowerCase().replace(/\s/g, '');
  for (const [name, a] of Object.entries(ACTIONS)) for (const k of [a.key, ...(a.keys || [])]) if (k) keymap.set(norm(k), name);

  function keyOf(e) {
    let k = e.key;
    if (k === ' ') k = 'Space';
    if (k.length === 1) k = k.toUpperCase();
    const mods = [];
    if (e.ctrlKey || e.metaKey) mods.push('ctrl');
    if (e.shiftKey && !(k.length === 1 && !/[A-Z]/.test(k))) mods.push('shift');
    if (e.altKey) mods.push('alt');
    return norm([...mods, k].join('+'));
  }

  function onKey(e) {
    const t = e.target;
    const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (typing) {
      if (e.key === 'Escape') t.blur();
      if ((e.ctrlKey || e.metaKey) && /^[sSzZyY]$/.test(e.key) && t.tagName !== 'TEXTAREA') { /* 讓存檔、復原在輸入框也能用 */ } else return;
    }
    if (!$('#dialog').hidden && e.key !== 'Escape') return;
    if (e.key === ' ' && !typing) { ed().space = true; $('#canvas').classList.add('grab'); e.preventDefault(); return; }
    if (e.key.startsWith('Arrow') && !S.sel.size && !e.ctrlKey && !e.metaKey) {
      // 沒選東西時，方向鍵移動畫面（Shift 移比較多）
      const st = e.shiftKey ? 300 : 100;
      const d = { ArrowLeft: [st, 0], ArrowRight: [-st, 0], ArrowUp: [0, st], ArrowDown: [0, -st] }[e.key];
      e.preventDefault(); ed().panBy(d[0], d[1]); return;
    }
    if (e.key.startsWith('Arrow') && S.sel.size && !e.ctrlKey && !e.metaKey) {
      const st = e.altKey ? 1 : App.GRID;
      const d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
      e.preventDefault(); ed().nudge(d[0], d[1]); return;
    }
    const name = keymap.get(keyOf(e));
    if (!name) return;
    const a = ACTIONS[name];
    if (a.enabled && !a.enabled()) return;
    e.preventDefault();
    a.run();
  }

  /* ---------- 選單 ---------- */
  let openMenu = null;
  function buildMenubar() {
    $('#menus').innerHTML = MENUS.map((m, i) => `<button class="mb" data-menu="${i}">${m.name}</button>`).join('');
    $('#menus').addEventListener('click', (e) => {
      const b = e.target.closest('[data-menu]');
      if (!b) return;
      openMenu === +b.dataset.menu ? closeMenu() : showMenu(+b.dataset.menu);
    });
    $('#menus').addEventListener('pointerover', (e) => {
      const b = e.target.closest('[data-menu]');
      if (b && openMenu !== null && openMenu !== +b.dataset.menu) showMenu(+b.dataset.menu);
    });
    document.addEventListener('pointerdown', (e) => { if (openMenu !== null && !e.target.closest('#menuPop,#menus,#stZoom')) closeMenu(); });
    $('#menuPop').addEventListener('click', (e) => {
      const it = e.target.closest('[data-act]');
      if (!it || it.disabled) return;
      closeMenu();
      ACTIONS[it.dataset.act].run();
    });
  }
  function showMenu(i) {
    openMenu = i;
    const b = $(`[data-menu="${i}"]`), r = b.getBoundingClientRect(), pop = $('#menuPop');
    pop.innerHTML = MENUS[i].items.map((n) => {
      if (n === '-') return '<div class="msep"></div>';
      const a = ACTIONS[n], dis = a.enabled && !a.enabled(), on = a.on ? a.on() : null;
      return `<button class="mi" data-act="${n}"${dis ? ' disabled' : ''}><span class="ck">${on ? '✓' : ''}</span><span>${a.label}</span><kbd>${a.key || ''}</kbd></button>`;
    }).join('');
    pop.style.left = Math.min(r.left, window.innerWidth - 270) + 'px';
    pop.style.top = r.bottom + 2 + 'px';
    pop.hidden = false;
    document.querySelectorAll('[data-menu]').forEach((x) => x.classList.toggle('open', +x.dataset.menu === i));
  }
  /** 在某個按鈕旁邊打開一串動作（縮放百分比選單用） */
  function showListMenu(anchor, items, above) {
    openMenu = -1;
    const r = anchor.getBoundingClientRect(), pop = $('#menuPop');
    pop.innerHTML = items.map((n) => {
      if (n === '-') return '<div class="msep"></div>';
      const a = ACTIONS[n], dis = a.enabled && !a.enabled(), on = a.on ? a.on() : null;
      return `<button class="mi" data-act="${n}"${dis ? ' disabled' : ''}><span class="ck">${on ? '✓' : ''}</span><span>${a.label}</span><kbd>${a.key || ''}</kbd></button>`;
    }).join('');
    pop.hidden = false;
    const h = pop.getBoundingClientRect().height;
    pop.style.left = Math.min(r.left, window.innerWidth - 270) + 'px';
    pop.style.top = (above ? r.top - h - 4 : r.bottom + 2) + 'px';
  }
  function closeMenu() { openMenu = null; $('#menuPop').hidden = true; document.querySelectorAll('[data-menu]').forEach((x) => x.classList.remove('open')); }

  /* ---------- 工具列 ---------- */
  function buildToolbar() {
    const btn = (act, ic, label, cls = '') => `<button class="tb ${cls}" data-act="${act}" title="${ACTIONS[act].label}${ACTIONS[act].key ? '（' + ACTIONS[act].key + '）' : ''}">${icon(ic)}<span>${label}</span></button>`;
    $('#toolbar').innerHTML =
      `<button class="tb narrow-only" data-act="toggleLib" title="元件庫">${icon('lib')}<span>元件庫</span></button>` +
      `<div class="tg">${btn('tool_select', 'select', '選取')}${btn('tool_pan', 'hand', '平移')}${btn('tool_wire', 'wire', '導線')}${btn('tool_text', 'text', '文字')}${btn('tool_rect', 'rect', '方框')}${btn('tool_tri', 'tri', '三角形')}${btn('tool_line', 'line', '箭頭')}</div>` +
      `<div class="tg">${btn('undo', 'undo', '復原')}${btn('redo', 'redo', '重做')}</div>` +
      `<div class="tg">${btn('rotate', 'rotate', '旋轉')}${btn('flipH', 'flip', '翻轉')}${btn('del', 'del', '刪除')}</div>` +
      `<div class="tg">${btn('zoomOut', 'zout', '縮小')}${btn('zoomIn', 'zin', '放大')}${btn('fit', 'fit', '全部')}</div>` +
      `<span class="grow"></span>` +
      `<button class="tb narrow-only" data-act="toggleInspector" title="屬性">${icon('props')}<span>屬性</span></button>` +
      btn('exportImg', 'exp', '匯出圖片', 'pri');
    $('#toolbar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (b && !b.disabled) ACTIONS[b.dataset.act].run();
    });
  }

  /* ---------- 元件庫 ---------- */
  let lastPtr = 'mouse';
  function buildLibrary() {
    const q = ($('#libSearch').value || '').trim().toLowerCase();
    let h = '';
    for (const cat of App.CATEGORIES) {
      const list = Object.entries(App.COMPONENTS).filter(([k, d]) => d.cat === cat.id && !d.hidden && (!q || d.name.toLowerCase().includes(q) || k.includes(q)));
      if (!list.length) continue;
      const closed = !q && S.prefs.closedCats.includes(cat.id);
      h += `<section class="cat${closed ? ' closed' : ''}"><button class="cath" data-cat="${cat.id}"><span class="car">▾</span>${cat.name}<em>${list.length}</em></button><div class="tiles">`;
      for (const [k, d] of list) {
        const [a, b, c, dd] = d.bb, p = 7;
        h += `<button class="tile" data-kind="${k}" title="${esc(d.name)}"><svg viewBox="${a - p} ${b - p} ${c - a + 2 * p} ${dd - b + 2 * p}"><g color="currentColor" stroke="currentColor" fill="none" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${App.render.symbolOf(d)}</g></svg><span>${esc(d.name)}</span></button>`;
      }
      h += '</div></section>';
    }
    $('#libList').innerHTML = h || '<p class="empty">找不到符合的元件</p>';
  }
  function bindLibrary() {
    $('#libSearch').addEventListener('input', buildLibrary);
    const list = $('#libList');
    list.addEventListener('pointerdown', (e) => {
      lastPtr = e.pointerType;
      const t = e.target.closest('[data-kind]');
      if (t && e.pointerType === 'mouse' && e.button === 0) { ed().setTool('place', t.dataset.kind); ed().libDrag = true; }
    });
    list.addEventListener('click', (e) => {
      const c = e.target.closest('[data-cat]');
      if (c) {
        const id = c.dataset.cat, l = S.prefs.closedCats;
        S.prefs.closedCats = l.includes(id) ? l.filter((x) => x !== id) : [...l, id];
        doc.savePrefs(); return buildLibrary();
      }
      const t = e.target.closest('[data-kind]');
      if (!t) return;
      if (lastPtr !== 'mouse') { ed().placeAtCenter(t.dataset.kind); if (isNarrow()) { S.prefs.library = false; applyLayout(); } }
      else { ed().libDrag = false; toast('點畫布放置元件 · R 旋轉 · X 翻轉 · 按住 Shift 可連續放置'); }
    });
  }

  /* ---------- 屬性面板 ---------- */
  let inspSig = '', editUndo = false;
  /** 顏色選擇列；field 是要改的欄位（color 元件本身、labelColor 元件的字），same 代表多一個「跟元件相同」按鈕 */
  /**
   * 色號解析：#2EB7F8、2EB7F8、#2BF、rgb(46,183,248)、46,183,248、46 183 248 都可以
   * 回傳 '#RRGGBB'（大寫），看不懂就回傳 null
   */
  function parseColor(str) {
    let s = String(str || '').trim();
    let m = /^#?([0-9a-f]{6})$/i.exec(s);
    if (m) return '#' + m[1].toUpperCase();
    m = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
    if (m) return ('#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toUpperCase();
    m = /^(?:rgba?\s*\()?\s*(\d{1,3})\s*[,，\s]\s*(\d{1,3})\s*[,，\s]\s*(\d{1,3})\s*(?:[,，\s]\s*[\d.]+\s*)?\)?$/i.exec(s);
    if (m && [m[1], m[2], m[3]].every((v) => +v <= 255))
      return '#' + [m[1], m[2], m[3]].map((v) => (+v).toString(16).padStart(2, '0')).join('').toUpperCase();
    return null;
  }
  const toRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ');
  const sameC = (a, b) => !!a && !!b && a.toUpperCase() === b.toUpperCase();
  /** 把顏色存進「我的顏色」（重複的不會再存一次） */
  function rememberColor(c) {
    const l = S.prefs.customColors;
    if (l.some((x) => sameC(x, c))) return;
    l.push(c.toUpperCase());
    if (l.length > 30) l.shift();
    doc.savePrefs();
  }

  /** 顏色選擇列；field 是要改的欄位（color 元件本身、labelColor 元件的字），same 代表多一個「跟元件相同」按鈕 */
  const swatches = (cur, field = 'color', same) => `<div class="sws">${same ? `<button class="sw same${!cur ? ' on' : ''}" data-color="" data-cf="${field}" title="跟元件相同" aria-label="跟元件相同">=</button>` : ''}${COLORS.map((c) => `<button class="sw${sameC(c, cur) ? ' on' : ''}" data-color="${c}" data-cf="${field}" style="--c:${c}" aria-label="顏色 ${c}"></button>`).join('')}${S.prefs.customColors.map((c) => `<button class="sw mine${sameC(c, cur) ? ' on' : ''}" data-color="${c}" data-cf="${field}" style="--c:${c}" title="${c}（我的顏色）" aria-label="我的顏色 ${c}"></button>`).join('')}<label class="sw custom" title="用調色盤選顏色"><input type="color" data-color-input data-cf="${field}" value="${cur && /^#/.test(cur) ? cur : '#111111'}"></label></div>
    <div class="hexrow"><input class="hexin" data-hex-for="${field}" value="${cur && /^#/.test(cur) ? cur.toUpperCase() : ''}" placeholder="#2EB7F8 或 46,183,248" spellcheck="false" autocomplete="off"><button class="ib" data-hex-apply="${field}">套用</button></div>`;
  const row = (label, ctl) => `<label class="row"><span>${label}</span>${ctl}</label>`;
  const inp = (p, v, extra = '') => `<input data-p="${p}" value="${esc(v ?? '')}" ${extra}>`;
  /** 插入符號的小按鈕列（分數、括號分數、下標、上標） */
  const insBar = (p) => `<div class="insbar">
      <button type="button" data-ins="frac" data-for="${p}" title="插入分數 \\frac{}{}（先選字就會變成分子）"><span class="fr"><i>a</i><i>b</i></span>分數</button>
      <button type="button" data-ins="pfrac" data-for="${p}" title="插入括號分數 \\pfrac{}{}"><span class="pr">(</span><span class="fr"><i>a</i><i>b</i></span><span class="pr">)</span>括號分數</button>
      <button type="button" data-ins="sqrt" data-for="${p}" title="插入根號 \\sqrt{}（先選字就會放進根號）">√‾ 根號</button>
      <button type="button" data-ins="paren" data-for="${p}" title="插入會跟著內容長高的括號 \\paren{}">( ) 大括號</button>
      <button type="button" data-ins="sub" data-for="${p}" title="插入下標 _{}">x<sub>n</sub> 下標</button>
      <button type="button" data-ins="sup" data-for="${p}" title="插入上標 ^{}">x<sup>n</sup> 上標</button>
    </div>`;
  const num = (p, v, min, max, step = 1, scope = '') => `<input type="number" data-p="${p}" data-t="num" ${scope} value="${v}" min="${min}" max="${max}" step="${step}">`;
  const chk = (p, v, label, scope = '') => `<label class="chk"><input type="checkbox" data-p="${p}" data-t="bool" ${scope}${v ? ' checked' : ''}><span>${label}</span></label>`;
  const sel = (p, v, opts, scope = '') => `<select data-p="${p}" ${scope}>${opts.map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const SUBOPTS = [['', '跟隨圖面設定'], ['italic', '斜體'], ['upright', '正體（不斜）']];
  const act = (a, label, cls = '') => `<button class="ib ${cls}" data-act="${a}">${label}</button>`;

  function inspectorHTML() {
    const items = doc.selected();
    if (!items.length) {
      const sh = doc.sheet(), st = doc.style();
      const nc = sh.items.filter((o) => o.type === 'comp').length;
      return `<h3>圖面設定</h3>
        ${row('分頁名稱', `<input data-p="name" data-scope="sheet" value="${esc(sh.name)}">`)}
        ${row('線寬', num('lineWidth', st.lineWidth, 0.5, 6, 0.1, 'data-scope="style"'))}
        ${row('標籤字級', num('labelSize', st.labelSize, 6, 60, 1, 'data-scope="style"'))}
        ${row('節點大小', num('dot', st.dot, 1, 10, 0.2, 'data-scope="style"'))}
        <div class="field"><span>風格</span><div class="btns">${Object.entries(doc.PRESETS).map(([k, p]) => `<button class="ib${isPreset(k) ? ' on' : ''}" data-act="preset_${k}">${p.name}</button>`).join('')}</div></div>
        ${row('字型', sel('font', st.font, Object.entries(doc.FONT_NAMES), 'data-scope="style"'))}
        <p class="muted">元件名稱、數值和沒有另外指定字型的文字，都用這個字型</p>
        <div class="checks">${chk('labelBold', st.labelBold, '標籤粗體', 'data-scope="style"')}${chk('nameItalic', st.nameItalic, '名稱斜體', 'data-scope="style"')}${chk('railDots', st.railDots, '電源軌接點畫黑點', 'data-scope="style"')}${chk('subUpright', st.subUpright, '下標改成正體（不斜）', 'data-scope="style"')}${chk('autoUnit', st.autoUnit !== false, '數值自動加單位', 'data-scope="style"')}</div>
        ${row('符號', sel('symbols', st.symbols, [['default', '標準'], ['razavi', 'Razavi（小接地、窄電阻）']], 'data-scope="style"'))}
        <div class="checks">${chk('grid', S.prefs.grid, '顯示格點', 'data-scope="pref"')}${chk('snap', S.prefs.snap, '對齊格點', 'data-scope="pref"')}${chk('minimap', S.prefs.minimap, '小地圖', 'data-scope="pref"')}</div>
        ${row('滑鼠滾輪', sel('wheel', S.prefs.wheel, [['zoom', '縮放'], ['pan', '上下平移（Ctrl＋滾輪縮放）']], 'data-scope="pref"'))}
        <p class="muted">${nc} 個元件 · ${sh.wires.length} 條導線</p>
        <h3>我的顏色</h3>
        <div class="mycolors">${S.prefs.customColors.length ? S.prefs.customColors.map((c) => `<div class="myc"><i style="background:${c}"></i><span>${c}<small>rgb(${toRGB(c)})</small></span><button class="ib" data-del-color="${c}" aria-label="刪除 ${c}">刪除</button></div>`).join('') : '<p class="muted">還沒有。輸入色號按「加入」，或在任何物件的顏色欄輸入色號套用，都會自動記下來。</p>'}</div>
        <div class="hexrow"><input class="hexin" data-hex-for="__palette" placeholder="#2EB7F8 或 rgb(46,183,248)" spellcheck="false" autocomplete="off"><button class="ib" data-hex-apply="__palette">加入</button></div>
        <h3>小提示</h3>
        <ul class="tips"><li>從左邊元件庫點一下，再點畫布放置</li><li>導線模式：點端點開始，點到另一個端點自動結束</li><li>文字輸入 <code>V_{DD}</code> 變下標、<code>x^2</code> 變上標</li><li>拖空白處框選，空白鍵＋拖曳平移</li></ul>`;
    }
    if (items.length > 1) {
      return `<h3>已選取 ${items.length} 個物件</h3>
        ${items.some((x) => x.type === 'comp' || x.type === 'text') ? row('字型', sel('anyFont', '', [['', '跟隨圖面設定'], ...Object.entries(doc.FONT_NAMES)])) + row('下標', sel('subStyle', '', SUBOPTS)) : ''}
        <div class="field"><span>顏色（元件、導線、文字）</span>${swatches('')}</div>
        ${items.some((x) => x.type === 'comp') ? `<div class="field"><span>元件的字的顏色（＝ 跟元件相同）</span>${swatches('', 'labelColor', true)}</div>` : ''}
        <div class="btns">${act('rotate', '旋轉')}${act('flipH', '翻轉')}${act('dup', '再製')}${act('del', '刪除', 'danger')}</div>
        <div class="btns">${act('copyImg', '複製選取範圍的圖片')}</div>`;
    }
    const o = items[0];
    if (o.type === 'comp') {
      const D = App.COMPONENTS[o.kind];
      return `<h3>${esc(D.name)}</h3>
        ${row('名稱', inp('name', o.name, 'data-live placeholder="例如 M_1、R_{D}"'))}
        ${insBar('name')}
        <div class="checks">${chk('showName', o.showName !== false, '顯示名稱')}</div>
        ${row('數值', inp('value', o.value, 'data-live placeholder="例如 10k、2.2u、W/L=10/1"'))}
        ${insBar('value')}
        ${D.unit ? `<p class="muted">只填數字會自動加單位：10k → 10 k${D.unit}${D.unit === 'F' ? '、2.2u → 2.2 μF' : ''}</p>` : ''}
        <div class="checks">${chk('showValue', o.showValue !== false, '顯示數值')}</div>
        <div class="field"><span>方向</span><div class="btns">${act('rotateCCW', '↺')}${act('rotate', '↻')}${act('flipH', '左右翻')}${act('flipV', '上下翻')}</div></div>
        ${row('字型', sel('labelFont', o.labelFont || '', [['', '跟隨圖面設定'], ...Object.entries(doc.FONT_NAMES)]))}
        ${row('下標', sel('subStyle', o.subStyle || '', SUBOPTS))}
        <div class="field"><span>元件顏色</span>${swatches(o.color)}</div>
        <div class="field"><span>名稱／數值的字的顏色（＝ 跟元件相同）</span>${swatches(o.labelColor || '', 'labelColor', true)}</div>
        <div class="btns">${o.nameOff || o.valueOff ? act('resetLabels', '標籤回到預設位置') : ''}${act('dup', '再製')}${act('del', '刪除', 'danger')}</div>
        <p class="muted">${D.pins.length ? '端點：' + D.pins.map((p) => esc(p.n)).join('、') : ''}</p>`;
    }
    if (o.type === 'text') {
      return `<h3>文字</h3>
        <label class="row col"><span>內容（Shift+Enter 換行）</span><textarea data-p="text" data-live rows="3">${esc(o.text)}</textarea></label>
        ${insBar('text')}
        <p class="muted"><code>_</code> 下標、<code>^</code> 上標、<code>{ }</code> 包多個字，例如 <code>V_{out}</code><br>
        分數：<code>\\frac{W_2}{L}</code>；加括號：<code>\\pfrac{W_2}{L}</code>；按 Tab 從分子跳到分母<br>
        根號 <code>\\sqrt{x}</code>、大括號 <code>\\paren{x}</code>，可以互相包；<code>k'_n</code> 撇號和下標會上下疊</p>
        ${row('字級', num('size', o.size, 4, 200))}
        <div class="checks">${chk('bold', o.bold, '粗體')}${chk('italic', o.italic, '斜體')}</div>
        ${row('字型', sel('font', o.font || '', [['', '跟隨圖面設定'], ...Object.entries(doc.FONT_NAMES)]))}
        ${row('下標', sel('subStyle', o.subStyle || '', SUBOPTS))}
        ${row('對齊', sel('anchor', o.anchor, [['start', '靠左'], ['middle', '置中'], ['end', '靠右']]))}
        <div class="field"><span>顏色</span>${swatches(o.color)}</div>
        <div class="btns">${act('dup', '再製')}${act('del', '刪除', 'danger')}</div>`;
    }
    if (o.type === 'rect') {
      const tri = o.shape === 'tri';
      return `<h3>${tri ? '三角形' : '方框'}</h3>
        ${row('形狀', sel('shape', o.shape || 'rect', [['rect', '方框'], ['tri', '三角形']]))}
        ${row('寬', num('w', o.w, 4, 5000))}${row('高', num('h', o.h, 4, 5000))}
        ${tri ? `${row('尖端朝向', sel('dir', o.dir || 'right', [['right', '右'], ['left', '左'], ['up', '上'], ['down', '下']]))}
        ${row('正負號', sel('signs', o.signs || '', [['pn', '上正下負'], ['np', '上負下正'], ['', '不顯示']]))}
        ${o.signs ? `<label class="row"><span>正負號間距</span><span class="rng"><input type="range" data-p="spread" data-t="num" data-live min="0.1" max="0.9" step="0.05" value="${o.spread || 0.4}"><output>${Math.round((o.spread || 0.4) * 100)}%</output></span></label>` : ''}` : ''}
        ${row('線寬', num('width', o.width, 0.3, 10, 0.1))}
        <div class="checks">${chk('dash', o.dash, '虛線')}</div>
        ${row('填色', sel('fill', o.fill, [['', '無'], ['#eef3ff', '淡藍'], ['#f1f2f4', '淡灰'], ['#d4d4d4', '灰'], ['#e7f6ec', '淡綠'], ['#fdecec', '淡紅'], ['#fff7e0', '淡黃']]))}
        <div class="field"><span>框線顏色</span>${swatches(o.color)}</div>
        <div class="btns">${act('dup', '再製')}${act('del', '刪除', 'danger')}</div>`;
    }
    if (o.type === 'line') {
      return `<h3>線條／箭頭</h3>
        ${row('箭頭', sel('arrow', o.arrow, [['none', '無'], ['end', '終點'], ['both', '兩端']]))}
        ${o.arrow !== 'none' ? `<label class="row"><span>箭頭大小</span><span class="rng"><input type="range" data-p="head" data-t="num" data-live min="0.4" max="3" step="0.1" value="${o.head || 1}"><output>${Math.round((o.head || 1) * 100)}%</output></span></label>` : ''}
        ${row('線寬', num('width', o.width, 0.3, 10, 0.1))}
        <div class="checks">${chk('dash', o.dash, '虛線')}</div>
        <div class="field"><span>顏色</span>${swatches(o.color)}</div>
        <div class="btns">${act('dup', '再製')}${act('del', '刪除', 'danger')}</div>`;
    }
    return `<h3>導線</h3>
      <p class="muted">拖曳導線的一段可以移動它；Delete 刪除</p>
      ${row('線寬', num('w', o.w || 0, 0, 12, 0.2))}
      <p class="muted">0 代表跟著圖面設定（目前 ${doc.style().lineWidth}）</p>
      <div class="checks">${chk('dash', o.dash, '虛線')}</div>
      <div class="field"><span>顏色</span>${swatches(o.color)}</div>
      <div class="btns">${act('railWire', '設為電源軌（粗線）')}${act('del', '刪除', 'danger')}</div>`;
  }

  ACTIONS.railWire = { label: '設為電源軌（粗線）', run: () => {
    const ws = doc.selected().filter((o) => o.pts && !o.type);
    if (!ws.length) return;
    doc.pushUndo(); ws.forEach((w) => (w.w = Math.round(doc.style().lineWidth * 2 * 10) / 10)); doc.commit();
  } };
  ACTIONS.resetLabels = { label: '標籤回到預設位置', run: () => {
    const cs = doc.selected().filter((o) => o.type === 'comp');
    if (!cs.length) return;
    doc.pushUndo(); cs.forEach((c) => { c.nameOff = null; c.valueOff = null; }); doc.commit();
  } };

  function renderInspector(force) {
    const box = $('#inspBody');
    const sig = [...S.sel].join(',') + '|' + S.sheetId;
    const a = document.activeElement;
    if (!force && sig === inspSig && a && box.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox') return;
    inspSig = sig;
    box.innerHTML = inspectorHTML();
  }

  /** 屬性面板改值：寫進物件 */
  function applyProp(el, live) {
    const p = el.dataset.p, scope = el.dataset.scope || '', t = el.dataset.t;
    let v = t === 'bool' ? el.checked : el.value;
    if (t === 'num') { v = parseFloat(v); if (!Number.isFinite(v)) return; v = geo.clamp(v, +el.min || -1e9, +el.max || 1e9); }
    if (scope === 'pref') { S.prefs[p] = v; doc.savePrefs(); App.render.draw(); return; }
    if (!live) doc.pushUndo();
    if (scope === 'style') { S.project.style[p] = v; if (p === 'symbols') buildLibrary(); }
    else if (scope === 'sheet') doc.sheet()[p] = String(v).slice(0, 60);
    else if (p === 'anyFont') {   // 多選時一次改字型：元件改字的字型、文字改本身字型
      for (const o of doc.selected()) { if (o.type === 'comp') o.labelFont = v; else if (o.type === 'text') o.font = v; }
    } else if (p === 'subStyle') {
      for (const o of doc.selected()) if (o.type === 'comp' || o.type === 'text') o.subStyle = v;
    } else for (const o of doc.selected()) o[p] = v;
    if (live) { S.dirty = true; App.render.draw(); doc.autosave(); if (scope === 'sheet') renderTabs(); }
    else doc.commit();
  }

  /** 在輸入框的游標位置插入語法；有選字時把選的字放進第一個括號 */
  const INS = { frac: ['\\frac{', '}{}'], pfrac: ['\\pfrac{', '}{}'], sub: ['_{', '}'], sup: ['^{', '}'], sqrt: ['\\sqrt{', '}'], paren: ['\\paren{', '}'] };
  function insertSyntax(el, kind) {
    const [a, b] = INS[kind];
    if (document.activeElement !== el) el.focus();          // 會觸發 focusin 存一次復原
    const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
    const sel = el.value.slice(s, e);
    el.value = el.value.slice(0, s) + a + sel + b + el.value.slice(e);
    // 沒選字：游標放在第一個 { } 裡；有選字（分數）：游標放到分母
    const pos = sel && b.startsWith('}{') ? s + a.length + sel.length + 2 : s + a.length + sel.length;
    el.setSelectionRange(pos, pos);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function bindInspector() {
    const box = $('#inspBody');
    // 按鈕按下時不要搶走輸入框的游標
    box.addEventListener('mousedown', (e) => { if (e.target.closest('[data-ins]')) e.preventDefault(); });
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ins]');
      if (!b) return;
      const el = box.querySelector(`[data-p="${b.dataset.for}"]:not([data-scope])`);
      if (el) insertSyntax(el, b.dataset.ins);
    });
    // 在分子裡按 Tab → 跳到分母
    box.addEventListener('keydown', (e) => {
      const el = e.target;
      if (e.key !== 'Tab' || e.shiftKey || !el.matches('[data-p="text"],[data-p="name"],[data-p="value"]')) return;
      const i = el.value.indexOf('}{', el.selectionStart);
      const before = el.value.slice(0, el.selectionStart);
      if (i < 0 || !/\\p?frac\{[^{}]*$/.test(before + el.value.slice(el.selectionStart, i))) return;
      e.preventDefault();
      el.setSelectionRange(i + 2, i + 2);
    });
    box.addEventListener('focusin', (e) => { if (e.target.matches('[data-live],[data-scope="sheet"]')) { doc.pushUndo(); editUndo = true; } });
    box.addEventListener('focusout', () => { editUndo = false; refreshChrome(); });
    box.addEventListener('input', (e) => {
      const el = e.target;
      if (el.matches('[data-color-input]')) return;
      if (el.matches('[data-live],[data-scope="sheet"]')) applyProp(el, true);
      if (el.type === 'range' && el.nextElementSibling) el.nextElementSibling.textContent = Math.round(el.value * 100) + '%';
    });
    box.addEventListener('change', (e) => {
      const el = e.target;
      if (el.matches('[data-color-input]')) { rememberColor(el.value); return setColor(el.value.toUpperCase(), el.dataset.cf); }
      if (el.dataset.p && !el.matches('[data-live],[data-scope="sheet"]')) applyProp(el, false);
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches('.hexin')) { e.preventDefault(); return applyHex(e.target.dataset.hexFor); }
      // Enter 完成輸入；文字框裡 Shift+Enter 才換行
      if (e.key === 'Enter' && !(e.shiftKey && e.target.tagName === 'TEXTAREA')) { e.preventDefault(); e.target.blur(); }
    });
    box.addEventListener('click', (e) => {
      const h = e.target.closest('[data-hex-apply]');
      if (h) return applyHex(h.dataset.hexApply);
      const d = e.target.closest('[data-del-color]');
      if (d) {
        S.prefs.customColors = S.prefs.customColors.filter((x) => !sameC(x, d.dataset.delColor));
        doc.savePrefs(); toast('已刪除 ' + d.dataset.delColor); return renderInspector(true);
      }
      const c = e.target.closest('[data-color]');
      if (c) return setColor(c.dataset.color, c.dataset.cf);
      const b = e.target.closest('[data-act]');
      if (b) ACTIONS[b.dataset.act].run();
    });
  }
  /** 輸入色號後按「套用」或「加入」 */
  function applyHex(field) {
    const el = $(`#inspBody .hexin[data-hex-for="${field}"]`);
    if (!el) return;
    const c = parseColor(el.value);
    if (!c) return toast('看不懂這個色號，請輸入像 #2EB7F8 或 46,183,248');
    el.blur();
    rememberColor(c);
    if (field === '__palette') { toast('已加入 ' + c); return renderInspector(true); }
    setColor(c, field);
    toast('已套用 ' + c + '，也記在「我的顏色」');
  }
  function setColor(c, field = 'color') {
    let items = doc.selected();
    if (field === 'labelColor') items = items.filter((o) => o.type === 'comp');   // 字的顏色只有元件有
    if (!items.length) return;
    doc.pushUndo();
    items.forEach((o) => (o[field] = c));
    doc.commit();
  }

  function focusField(name, selectAll) {
    if (!S.prefs.inspector) { S.prefs.inspector = true; applyLayout(); }
    renderInspector(true);
    const el = $(`#inspBody [data-p="${name}"]`);
    if (el) { el.focus(); if (selectAll && el.select) el.select(); }
  }

  /* ---------- 分頁 ---------- */
  function renderTabs() {
    $('#tabs').innerHTML = S.project.sheets.map((s) =>
      `<div class="tab${s.id === S.sheetId ? ' on' : ''}" data-sheet="${esc(s.id)}"><span class="tn">${esc(s.name)}</span>${S.project.sheets.length > 1 ? `<button class="tx" data-close="${esc(s.id)}" aria-label="關閉分頁">×</button>` : ''}</div>`
    ).join('') + `<button class="tadd" data-act="newSheet" title="新增分頁">＋</button>`;
  }
  function bindTabs() {
    const t = $('#tabs');
    t.addEventListener('click', (e) => {
      const x = e.target.closest('[data-close]');
      if (x) return closeTab(x.dataset.close);
      if (e.target.closest('[data-act]')) return ACTIONS.newSheet.run();
      const tab = e.target.closest('[data-sheet]');
      if (tab && tab.dataset.sheet !== S.sheetId) {
        S.sheetId = tab.dataset.sheet; S.sel.clear(); ed().setTool('select');
        const fresh = !S.views[S.sheetId];
        refresh(); if (fresh) ed().fit();
      }
    });
    t.addEventListener('dblclick', (e) => { const tab = e.target.closest('[data-sheet]'); if (tab) renameTab(tab.dataset.sheet); });
  }
  function renameTab(id) {
    const s = S.project.sheets.find((x) => x.id === id);
    if (!s) return;
    dialog('重新命名分頁', `<input id="dlgIn" class="dlg-input" value="${esc(s.name)}" maxlength="60">`, [
      ['取消', null],
      ['確定', () => { const v = $('#dlgIn').value.trim(); if (v) { doc.pushUndo(); s.name = v; doc.commit(); } }, 'pri'],
    ]);
    setTimeout(() => { const i = $('#dlgIn'); if (i) { i.focus(); i.select(); } });
  }
  function closeTab(id) {
    if (S.project.sheets.length < 2) return;
    const s = S.project.sheets.find((x) => x.id === id);
    const go = () => {
      doc.pushUndo();
      S.project.sheets = S.project.sheets.filter((x) => x.id !== id);
      if (S.sheetId === id) S.sheetId = S.project.sheets[0].id;
      S.sel.clear(); doc.commit();
    };
    if (s.items.length || s.wires.length) dialog('刪除分頁', `<p>確定要刪除「${esc(s.name)}」嗎？可以按「復原」找回。</p>`, [['取消', null], ['刪除', go, 'danger']]);
    else go();
  }

  /* ---------- 狀態列 ---------- */
  const HINTS = {
    select: '點選物件 · 拖空白處框選 · 按住 Alt 拖曳可以不對齊格點 · 空白鍵／中鍵／右鍵拖曳平移 · 滾輪縮放',
    pan: '拖曳移動畫面 · 滾輪縮放 · V 回到選取',
    wire: '點端點開始連線 · 點空白處轉彎 · 點到端點或雙擊結束 · Esc 取消',
    text: '點畫布放置文字',
    rect: '在畫布上拖曳畫出方框',
    tri: '在畫布上拖曳畫出三角形（可調大小、正負號）',
    line: '在畫布上拖曳畫出線條或箭頭',
    place: '點畫布放置 · R 旋轉 · X 翻轉 · Shift 連續放置 · Esc 取消',
  };
  function status() {
    $('#stHint').textContent = HINTS[S.tool] || '';
    const n = S.sel.size;
    $('#stSel').textContent = n ? `已選取 ${n} 個` : '';
    $('#stZoom').textContent = Math.round(doc.view().s / 1.5 * 100) + '%';
    $('#stGrid').setAttribute('aria-pressed', S.prefs.grid);
    $('#stSnap').setAttribute('aria-pressed', S.prefs.snap);
  }
  function coords(w) { $('#stXY').textContent = `x ${Math.round(w.x)}, y ${Math.round(w.y)}`; }

  /* ---------- 對話框 ---------- */
  function dialog(title, body, buttons, wide) {
    const d = $('#dialog');
    d.innerHTML = `<div class="dlg${wide ? ' wide' : ''}" role="dialog" aria-label="${esc(title)}"><h2>${esc(title)}</h2><div class="dlgb">${body}</div><div class="dlgf">${buttons.map(([l, , c], i) => `<button class="db ${c || ''}" data-i="${i}">${l}</button>`).join('')}</div></div>`;
    d.hidden = false;
    d.onclick = (e) => {
      if (e.target === d) return closeDialog();
      const b = e.target.closest('.dlgf [data-i]');
      if (!b) return;
      const fn = buttons[+b.dataset.i][1];
      const keep = fn && fn() === 'keep';
      if (!keep) closeDialog();
    };
  }
  function closeDialog() { const d = $('#dialog'); d.hidden = true; d.innerHTML = ''; }
  function confirmDirty(what, go) {
    if (!S.dirty) return go();
    dialog(what, '<p>目前的圖還沒存檔，要先儲存嗎？</p>', [
      ['取消', null],
      ['不儲存', go],
      ['先儲存', async () => { await App.io.save(); go(); }, 'pri'],
    ]);
  }

  /* 匯出圖片 */
  const exOpt = { fmt: 'png', scale: 3, bg: 'white', selection: false };
  function dlgExport() {
    exOpt.selection = S.sel.size > 0 && exOpt.selection;
    const seg = (k, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-o="${k}" data-v="${v}" aria-pressed="${String(exOpt[k]) === String(v)}">${l}</button>`).join('')}</div>`;
    const body = () => `<div class="opts">
        <div><span>格式</span>${seg('fmt', [['png', 'PNG 圖片'], ['svg', 'SVG 向量']])}</div>
        <div${exOpt.fmt === 'svg' ? ' class="dim"' : ''}><span>解析度</span>${seg('scale', [[1, '1×'], [2, '2×'], [3, '3×'], [4, '4×']])}</div>
        <div><span>背景</span>${seg('bg', [['white', '白底黑線'], ['black', '黑底白線'], ['clear', '透明・黑線'], ['clearw', '透明・白線']])}</div>
        <div><span>範圍</span>${seg('selection', [[false, '整張圖'], [true, '只有選取的']])}</div>
      </div><div class="pv"><img id="exImg" alt="預覽"></div><p class="muted" id="exInfo"></p>`;
    let cur = null;
    const update = async () => {
      $('.dlgb').innerHTML = body();
      const o = App.io.buildSVG(exOpt);
      cur = o;
      const img = $('#exImg');
      if (!o) { $('#exInfo').textContent = exOpt.selection ? '沒有選取任何物件' : '圖是空的'; return; }
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(o.svg);
      $('#exInfo').textContent = exOpt.fmt === 'png' ? `${Math.round(o.w * exOpt.scale)} × ${Math.round(o.h * exOpt.scale)} 像素` : `${o.w} × ${o.h}（向量，放大不失真）`;
    };
    dialog('匯出圖片', '', [
      ['取消', null],
      ['複製到剪貼簿', () => { App.io.copyImage(exOpt); }],
      ['匯出', async () => {
        if (!cur) return 'keep';
        const name = `${App.io.baseName()}-${App.io.stamp()}`;
        if (exOpt.fmt === 'svg') await App.io.saveBlob(name + '.svg', cur.svg, 'image/svg+xml', 'SVG 圖片', '.svg');
        else { try { await App.io.saveBlob(name + '.png', await App.io.toPNG(cur, exOpt.scale), 'image/png', 'PNG 圖片', '.png'); } catch (e) { toast('PNG 產生失敗，請改用 SVG'); } }
      }, 'pri'],
    ], true);
    $('.dlgb').addEventListener('click', (e) => {
      const b = e.target.closest('[data-o]');
      if (!b) return;
      const k = b.dataset.o, v = b.dataset.v;
      exOpt[k] = k === 'scale' ? +v : k === 'fmt' || k === 'bg' ? v : v === 'true';
      if (k === 'selection' && exOpt.selection && !S.sel.size) { exOpt.selection = false; toast('先在圖上選取物件'); }
      update();
    });
    update();
  }

  function dlgNetlist() {
    const text = App.io.netlist();
    dialog('網表（SPICE 格式）', `<p class="muted">根據導線的連接自動產生。接地＝節點 0；VDD、端點的名稱會當作節點名稱。元件的「數值」會寫在每行最後。</p><textarea class="net" readonly>${esc(text)}</textarea>`, [
      ['關閉', null],
      ['複製', () => { navigator.clipboard.writeText(text).then(() => toast('已複製網表'), () => toast('無法複製')); return 'keep'; }],
      ['下載 .cir', () => { App.io.saveBlob(App.io.baseName() + '.cir', text, 'text/plain', 'SPICE 網表', '.cir'); }, 'pri'],
    ], true);
  }

  function dlgShortcuts() {
    const rows = Object.values(ACTIONS).filter((a) => a.key).map((a) => `<tr><td>${a.label}</td><td><kbd>${a.key}</kbd></td></tr>`).join('');
    dialog('快捷鍵', `<table class="keys"><tbody>${rows}<tr><td>微調位置</td><td><kbd>方向鍵</kbd>（Alt 微調 1）</td></tr><tr><td>平移畫面</td><td><kbd>空白鍵</kbd>＋拖曳、中鍵或右鍵拖曳</td></tr><tr><td>多選</td><td><kbd>Shift</kbd>＋點選</td></tr></tbody></table>`, [['關閉', null]], true);
  }
  function dlgAbout() {
    dialog('關於電路繪圖', `<p><b>Circuit Studio</b> 版本 ${App.VERSION}</p>
      <p>完全在你的瀏覽器裡執行，不需要帳號，也不會上傳任何資料。圖會自動暫存在這台裝置上；重要的圖請用「檔案 → 儲存」存成 .json。</p>
      <p class="muted">程式碼在 js/ 資料夾，每個檔案開頭都有中文說明，任何人或 AI 都可以修改。</p>`, [['關閉', null]]);
  }

  /* ---------- 提示訊息 ---------- */
  function toast(m) {
    const t = $('#toast');
    t.textContent = m; t.classList.add('on');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600);
  }

  /* ---------- 版面 ---------- */
  function applyLayout() {
    document.body.classList.toggle('no-lib', !S.prefs.library);
    document.body.classList.toggle('no-insp', !S.prefs.inspector);
    App.render.schedule();
  }

  function refreshChrome() {
    for (const b of document.querySelectorAll('#toolbar [data-act]')) {
      const a = ACTIONS[b.dataset.act];
      if (a.on) b.setAttribute('aria-pressed', a.on());
      b.disabled = !!(a.enabled && !a.enabled());
    }
    $('#docName').textContent = (S.fileName || '未命名') + (S.dirty ? ' •' : '');
    document.title = (S.dirty ? '• ' : '') + (S.fileName || '未命名') + ' — 電路繪圖';
  }
  function refresh() { refreshChrome(); renderTabs(); renderInspector(); status(); }

  function init() {
    buildMenubar(); buildToolbar(); buildLibrary(); bindLibrary(); bindInspector(); bindTabs();
    $('#stGrid').onclick = () => ACTIONS.toggleGrid.run();
    $('#stSnap').onclick = () => ACTIONS.toggleSnap.run();
    $('#stZoom').onclick = (e) => { e.stopPropagation(); showListMenu($('#stZoom'), ['zoom50', 'zoom100', 'zoom200', 'zoom400', '-', 'fit', 'zoomSel', '-', 'toggleMinimap'], true); };
    $('#libClose').onclick = () => ACTIONS.toggleLib.run();
    $('#inspClose').onclick = () => ACTIONS.toggleInspector.run();
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', (e) => { if (e.key === ' ') { ed().space = false; $('#canvas').classList.remove('grab'); } });
    window.addEventListener('beforeunload', (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });
    if (isNarrow()) { S.prefs.library = false; S.prefs.inspector = false; S.prefs.minimap = false; }
    applyLayout();
  }

  App.ui = { init, refresh, refreshChrome, status, coords, toast, focusField, dialog, closeDialog, applyLayout };
})();
