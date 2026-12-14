/* =====================================================================
 * state.js — 資料模型、復原／重做、自動儲存
 * ---------------------------------------------------------------------
 * 專案 project 的結構（存檔的 .json 就是這個）：
 * {
 *   app: 'circuit-studio', version: 1, nid: 下一個編號,
 *   style: { lineWidth 線寬, labelSize 標籤字級, font 字型, dot 節點大小,
 *            labelBold 標籤粗體, nameItalic 名稱斜體, railDots 電源軌上畫節點,
 *            subUpright 下標不斜體, symbols 符號組 'default'|'razavi' },
 *   sheets: [ { id, name, items: [...], wires: [...] } ]   // 每個分頁一張圖
 * }
 * items 裡的物件依 type 分四種：
 *   comp 元件 {id,type:'comp',kind,x,y,rot,flip,color,labelColor 字的顏色（空白＝跟元件相同）,labelFont 字的字型（空白＝跟隨圖面）,subStyle 下標 ''跟隨圖面|'italic'|'upright',name,value,showName,showValue,nameOff,valueOff}
 *   text 文字 {id,type:'text',x,y,text,size,bold,italic,color,anchor,font 字型（空白＝跟隨圖面）}
 *   rect 方框 {id,type:'rect',x,y,w,h,color,width,dash,fill,shape,dir,signs,spread}
 *        shape 'rect' 方框／'tri' 三角形；dir 三角形尖端朝向 right/left/up/down；
 *        signs '' 不顯示／'pn' 上正下負／'np' 上負下正；spread 兩個正負號的距離（佔底邊比例）
 *   line 線條 {id,type:'line',pts:[a,b],color,width,dash,arrow:'none'|'end'|'both',head 箭頭大小倍數}
 * wires 導線 {id,pts:[{x,y},...],color,w 線寬(0=跟隨圖面),dash 虛線}
 * ===================================================================== */
(function () {
  const App = window.App;
  const AUTOSAVE = 'circuit-studio-autosave-v1';
  const PREFS = 'circuit-studio-prefs-v1';

  const S = (App.state = {
    project: null,
    sheetId: null,
    sel: new Set(),       // 目前選取的物件 id
    tool: 'select',       // select / wire / text / rect / line / place
    views: {},            // 每個分頁的視角 {tx,ty,s}
    undo: [], redo: [],
    clip: null,           // 剪貼簿（複製 / 貼上）
    fileHandle: null,     // 瀏覽器支援時，記住存檔的位置
    fileName: '未命名',
    dirty: false,
    prefs: { grid: true, snap: true, library: true, inspector: true, closedCats: [], wheel: 'zoom', minimap: true, customColors: [] },
  });

  /* 字型清單：key → CSS 字型（找不到第一個就用下一個）
   * stix 是 App 內建的字型檔（fonts/ 資料夾），所以每台裝置看起來都一樣；其他是電腦本身的字型 */
  const FONTS = {
    serif: 'Times New Roman, Times, serif',
    stix: "'STIX Two Text', 'Times New Roman', serif",
    cambria: 'Cambria Math, Cambria, Times New Roman, serif',
    georgia: 'Georgia, serif',
    palatino: 'Palatino Linotype, Palatino, Book Antiqua, serif',
    garamond: 'Garamond, EB Garamond, serif',
    sans: 'Arial, Helvetica, sans-serif',
    helvetica: 'Helvetica Neue, Helvetica, Arial, sans-serif',
    calibri: 'Calibri, Carlito, Arial, sans-serif',
    segoe: 'Segoe UI, -apple-system, Arial, sans-serif',
    kai: 'DFKai-SB, BiauKai, KaiTi, serif',
    jhenghei: 'Microsoft JhengHei, PingFang TC, Noto Sans TC, sans-serif',
    mono: 'Consolas, Menlo, Courier New, monospace',
  };
  const FONT_NAMES = {
    serif: 'Times New Roman（論文常用）', stix: 'STIX Two（教科書數學斜體，內建）', cambria: 'Cambria Math', georgia: 'Georgia',
    palatino: 'Palatino', garamond: 'Garamond', sans: 'Arial（Razavi 常用）', helvetica: 'Helvetica', calibri: 'Calibri',
    segoe: 'Segoe UI', kai: '標楷體', jhenghei: '微軟正黑體', mono: 'Consolas（等寬）',
  };

  function defaultStyle() { return { lineWidth: 1.6, labelSize: 15, font: 'serif', dot: 3.2, labelBold: false, nameItalic: true, railDots: true, subUpright: false, symbols: 'default', autoUnit: true }; }

  /* 圖面風格預設組合：想加新風格，在這裡加一筆，再到 ui.js 的 ACTIONS 加按鈕 */
  const PRESETS = {
    textbook: { name: '教科書（Sedra 風格）', lineWidth: 1.6, labelSize: 15, font: 'serif', dot: 3.2, labelBold: false, nameItalic: true, railDots: true, subUpright: false, symbols: 'default' },
    razavi: { name: 'Razavi 風格', lineWidth: 2, labelSize: 16, font: 'sans', dot: 3.6, labelBold: true, nameItalic: true, railDots: false, subUpright: true, symbols: 'razavi' },
    ieee: { name: 'IEEE 論文（細線）', lineWidth: 1.2, labelSize: 13, font: 'serif', dot: 2.8, labelBold: false, nameItalic: true, railDots: true, subUpright: false, symbols: 'default' },
  };

  const doc = (App.doc = {
    FONTS, FONT_NAMES, PRESETS,
    uid() { return 'o' + S.project.nid++; },
    style() { return (S.project && S.project.style) || defaultStyle(); },
    font(k) { return FONTS[k || doc.style().font] || FONTS.serif; },
    sheet() { return S.project.sheets.find((s) => s.id === S.sheetId) || S.project.sheets[0]; },
    view() { return S.views[S.sheetId] || (S.views[S.sheetId] = { tx: 200, ty: 150, s: 1.5 }); },
    find(id) { const sh = doc.sheet(); return sh.items.find((o) => o.id === id) || sh.wires.find((w) => w.id === id) || null; },
    selected() { return [...S.sel].map(doc.find).filter(Boolean); },

    newSheet(name) {
      const sh = { id: 's' + S.project.nid++, name: name || '電路 ' + (S.project.sheets.length + 1), items: [], wires: [] };
      S.project.sheets.push(sh);
      return sh;
    },
    newProject() {
      S.project = { app: 'circuit-studio', version: 2, nid: 1, style: defaultStyle(), sheets: [] };
      const sh = doc.newSheet('電路 1');
      S.sheetId = sh.id; S.views = {}; S.sel.clear(); S.undo = []; S.redo = [];
      S.fileHandle = null; S.fileName = '未命名'; S.dirty = false;
    },

    /* ---------- 復原 / 重做：每次修改前存一份快照 ---------- */
    snapshot() { return JSON.stringify({ p: S.project, s: S.sheetId }); },
    pushUndo() {
      S.undo.push(doc.snapshot());
      if (S.undo.length > 200) S.undo.shift();
      S.redo = [];
    },
    restore(snap) { const o = JSON.parse(snap); S.project = o.p; S.sheetId = o.s; S.sel.clear(); },
    undo() { if (!S.undo.length) return; S.redo.push(doc.snapshot()); doc.restore(S.undo.pop()); doc.commit(); },
    redo() { if (!S.redo.length) return; S.undo.push(doc.snapshot()); doc.restore(S.redo.pop()); doc.commit(); },

    /** 每次修改完都呼叫：整理導線、重畫、更新介面、自動儲存 */
    commit(opts = {}) {
      const sh = doc.sheet();
      const idx = App.geo.pinIndex(sh);
      for (const w of sh.wires) w.pts = App.geo.route(w.pts, idx);
      sh.wires = sh.wires.filter((w) => w.pts.length >= 2);
      S.sel = new Set([...S.sel].filter((id) => doc.find(id)));
      if (!opts.clean) S.dirty = true;
      App.render.draw();
      App.ui && App.ui.refresh();
      doc.autosave();
    },

    autosave() {
      clearTimeout(doc._t);
      doc._t = setTimeout(() => {
        try { localStorage.setItem(AUTOSAVE, JSON.stringify({ project: S.project, sheetId: S.sheetId, fileName: S.fileName })); } catch (e) {}
      }, 400);
    },
    loadAutosave() {
      try {
        const o = JSON.parse(localStorage.getItem(AUTOSAVE));
        if (!o || !o.project) return false;
        S.project = doc.sanitize(o.project);
        S.sheetId = S.project.sheets.some((s) => s.id === o.sheetId) ? o.sheetId : S.project.sheets[0].id;
        S.fileName = typeof o.fileName === 'string' ? o.fileName.slice(0, 80) : '未命名';
        return true;
      } catch (e) { return false; }
    },
    savePrefs() { try { localStorage.setItem(PREFS, JSON.stringify(S.prefs)); } catch (e) {} },
    loadPrefs() {
      try { const p = JSON.parse(localStorage.getItem(PREFS)); if (p) Object.assign(S.prefs, p); } catch (e) {}
      if (!Array.isArray(S.prefs.closedCats)) S.prefs.closedCats = [];
      // 我的顏色：只留合法的色號，最多 30 個
      S.prefs.customColors = (Array.isArray(S.prefs.customColors) ? S.prefs.customColors : [])
        .filter((c) => /^#[0-9A-F]{6}$/.test(c)).slice(0, 30);
    },

    /** 開檔時檢查資料，壞掉或可疑的值一律換成安全的預設值 */
    sanitize(j) {
      const okC = (c, d = '#111111') => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : d);
      const okId = (v) => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);
      const N = (v, d = 0) => (Number.isFinite(+v) ? Math.round(+v * 100) / 100 : d);
      const str = (v, n = 300) => String(v ?? '').slice(0, n);
      const off = (o) => (o && typeof o === 'object' ? { x: N(o.x), y: N(o.y), a: ['start', 'middle', 'end'].includes(o.a) ? o.a : 'start' } : null);
      const pt = (p) => ({ x: N(p && p.x), y: N(p && p.y) });
      let mx = 0;
      const seen = new Set();
      const take = (id) => {
        if (!okId(id) || seen.has(id)) return false;
        seen.add(id);
        const m = /^[os](\d+)$/.exec(id); if (m) mx = Math.max(mx, +m[1]);
        return true;
      };
      const st = Object.assign(defaultStyle(), j && j.style);
      const style = {
        lineWidth: App.geo.clamp(N(st.lineWidth, 1.6), 0.5, 6),
        labelSize: App.geo.clamp(N(st.labelSize, 15), 6, 60),
        font: FONTS[st.font] ? st.font : 'serif',
        dot: App.geo.clamp(N(st.dot, 3.2), 1, 10),
        labelBold: !!st.labelBold,
        nameItalic: st.nameItalic !== false,
        railDots: st.railDots !== false,
        subUpright: !!st.subUpright,
        symbols: st.symbols === 'razavi' ? 'razavi' : 'default',
        autoUnit: st.autoUnit !== false,
      };
      const sheets = [];
      for (const s of (j && Array.isArray(j.sheets) ? j.sheets : []).slice(0, 100)) {
        if (!s || !take(s.id)) continue;
        const items = [], wires = [];
        for (const o of (Array.isArray(s.items) ? s.items : []).slice(0, 20000)) {
          if (!o || !take(o.id)) continue;
          if (o.type === 'comp' && App.COMPONENTS[o.kind]) items.push({
            id: o.id, type: 'comp', kind: o.kind, x: N(o.x), y: N(o.y), rot: ((N(o.rot) | 0) % 4 + 4) % 4, flip: !!o.flip,
            color: okC(o.color), labelColor: /^#[0-9a-fA-F]{6}$/.test(o.labelColor) ? o.labelColor : '',
            labelFont: FONTS[o.labelFont] ? o.labelFont : '', subStyle: ['italic', 'upright'].includes(o.subStyle) ? o.subStyle : '', name: str(o.name, 80), value: str(o.value, 120),
            showName: o.showName !== false, showValue: o.showValue !== false, nameOff: off(o.nameOff), valueOff: off(o.valueOff) });
          else if (o.type === 'text') items.push({
            id: o.id, type: 'text', x: N(o.x), y: N(o.y), text: str(o.text, 2000), size: App.geo.clamp(N(o.size, 16), 4, 200),
            bold: !!o.bold, italic: !!o.italic, color: okC(o.color), anchor: ['start', 'middle', 'end'].includes(o.anchor) ? o.anchor : 'start',
            font: FONTS[o.font] ? o.font : '', subStyle: ['italic', 'upright'].includes(o.subStyle) ? o.subStyle : '' });
          else if (o.type === 'rect') items.push({
            id: o.id, type: 'rect', x: N(o.x), y: N(o.y), w: Math.max(4, N(o.w, 100)), h: Math.max(4, N(o.h, 60)),
            color: okC(o.color), width: App.geo.clamp(N(o.width, 1.6), 0.3, 10), dash: !!o.dash, fill: o.fill ? okC(o.fill, '#eef3ff') : '',
            shape: o.shape === 'tri' ? 'tri' : 'rect', dir: ['right', 'left', 'up', 'down'].includes(o.dir) ? o.dir : 'right',
            signs: ['pn', 'np'].includes(o.signs) ? o.signs : '', spread: App.geo.clamp(N(o.spread, 0.4) || 0.4, 0.1, 0.9) });
          else if (o.type === 'line' && Array.isArray(o.pts) && o.pts.length === 2) items.push({
            id: o.id, type: 'line', pts: o.pts.map(pt), color: okC(o.color), width: App.geo.clamp(N(o.width, 1.6), 0.3, 10),
            dash: !!o.dash, arrow: ['none', 'end', 'both'].includes(o.arrow) ? o.arrow : 'none', head: App.geo.clamp(N(o.head, 1) || 1, 0.2, 5) });
        }
        for (const w of (Array.isArray(s.wires) ? s.wires : []).slice(0, 20000)) {
          if (!w || !Array.isArray(w.pts) || w.pts.length < 2 || !take(w.id)) continue;
          wires.push({ id: w.id, pts: w.pts.slice(0, 1000).map(pt), color: okC(w.color), w: App.geo.clamp(N(w.w, 0), 0, 12), dash: !!w.dash });
        }
        sheets.push({ id: s.id, name: str(s.name, 60) || '電路', items, wires });
      }
      if (!sheets.length) { const id = 's' + (mx + 1); mx++; sheets.push({ id, name: '電路 1', items: [], wires: [] }); }
      // 第 1 版的檔案：元件引線比較長，把導線接到新的端點位置
      let next = mx + 1;
      if ((Number(j && j.version) || 1) < 2) for (const sh of sheets) doc.migrateV1(sh, () => 'o' + next++);
      return { app: 'circuit-studio', version: 2, nid: Math.max(next, N(j && j.nid, 1) | 0), style, sheets };
    },

    /** 舊檔轉換：端點往內縮之後，把原本接在舊端點的導線改接到新端點 */
    migrateV1(sh, newId) {
      const OLD = App.OLD_PINS_V1 || {}, geo = App.geo, key = geo.key;
      const moved = new Map();                 // 舊位置 → [新位置...]
      for (const c of sh.items) {
        if (c.type !== 'comp' || !OLD[c.kind]) continue;
        const D = App.COMPONENTS[c.kind];
        OLD[c.kind].forEach((op, i) => {
          const np = D.pins[i]; if (!np) return;
          const o = geo.tp(c, op.x, op.y), n = geo.tp(c, np.x, np.y);
          if (o.x === n.x && o.y === n.y) return;
          if (!moved.has(key(o))) moved.set(key(o), []);
          moved.get(key(o)).push(n);
        });
      }
      if (!moved.size) return;
      const stay = new Set();                  // 沒有移動的端點位置
      for (const c of sh.items) if (c.type === 'comp') for (const p of geo.pins(c)) stay.add(key(p));
      // 做法：導線完全不動，從新端點補一小段線接回舊位置，所以舊圖看起來和以前一樣、連線也不會斷
      const add = (a, b) => sh.wires.push({ id: newId(), pts: [{ ...a }, { ...b }], color: '#111111' });
      const wirePts = sh.wires.map((w) => w.pts);
      for (const [k, list] of moved) {
        const [x, y] = k.split(',').map(Number), old = { x, y };
        const atEnd = wirePts.some((p) => (p[0].x === x && p[0].y === y) || (p[p.length - 1].x === x && p[p.length - 1].y === y));
        const onWire = wirePts.some((p) => p.some((q, i) => i && geo.onSeg(old, p[i - 1], q)));
        if (atEnd || onWire || stay.has(k) || list.length > 1) for (const n of list) add(n, old);
      }
    },
  });
})();
