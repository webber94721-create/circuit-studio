/* =====================================================================
 * editor.js — 滑鼠／觸控操作與編輯動作
 * ---------------------------------------------------------------------
 * 工具 S.tool：
 *   select 選取／移動    wire 導線    text 文字    rect 方框
 *   line 線條／箭頭       place 放置元件（從元件庫點選後）
 * 操作：
 *   滑鼠：左鍵拖空白處框選、中鍵／右鍵／空白鍵+拖曳平移、滾輪縮放
 *   觸控：單指拖空白處平移、兩指縮放
 * ===================================================================== */
(function () {
  const App = window.App;
  const S = App.state, doc = App.doc, geo = App.geo, G = App.GRID;

  /* 編輯過程中的暫時狀態（不會存檔） */
  const ed = (App.ed = { drawing: null, ghost: null, marquee: null, hover: null, lineDraft: null, libDrag: false, space: false, mouse: null, pasteN: 0 });

  let svg = null, act = null, pinch = null;
  const ptrs = new Map();
  const gs = (v) => Math.round(v / G) * G;                                    // 一律對齊格點
  // 依設定對齊格點；拖曳時按住 Alt 可以暫時不對齊（精細微調）
  const sn = (v) => (S.prefs.snap && !(App.ed && App.ed.free) ? Math.round(v / G) * G : Math.round(v));
  const draw = () => App.render.draw();
  const refresh = () => { App.render.draw(); App.ui.refresh(); };

  function toW(e) {
    const r = svg.getBoundingClientRect(), v = doc.view();
    return { x: (e.clientX - r.left - v.tx) / v.s, y: (e.clientY - r.top - v.ty) / v.s };
  }

  /* ---------- 工具切換 ---------- */
  function setTool(t, kind) {
    if (t !== 'wire') ed.drawing = null;
    if (t !== 'place') { ed.ghost = null; ed.libDrag = false; }
    ed.hover = null; ed.marquee = null; ed.lineDraft = null;
    S.tool = t;
    if (t === 'place') ed.ghost = { type: 'comp', kind, rot: 0, flip: false, color: '#111111', x: ed.mouse ? gs(ed.mouse.x) : null, y: ed.mouse ? gs(ed.mouse.y) : null };
    if (svg) svg.dataset.tool = t;
    refresh();
  }

  /* ---------- 元件命名與放置 ---------- */
  function nextName(prefix) {
    let mx = 0;
    const re = new RegExp('^' + prefix.replace(/\W/g, '\\$&') + '_?\\{?(\\d+)\\}?$');
    for (const sh of S.project.sheets) for (const o of sh.items)
      if (o.type === 'comp') { const m = re.exec(o.name); if (m) mx = Math.max(mx, +m[1]); }
    const n = mx + 1;
    return n < 10 ? `${prefix}_${n}` : `${prefix}_{${n}}`;
  }

  function placeComp(kind, x, y, rot = 0, flip = false) {
    const D = App.COMPONENTS[kind];
    if (!D) return null;
    doc.pushUndo();
    const c = { id: doc.uid(), type: 'comp', kind, x: gs(x), y: gs(y), rot, flip, color: '#111111',
      name: D.label || (D.prefix ? nextName(D.prefix) : ''), value: '', showName: true, showValue: true, nameOff: null, valueOff: null };
    doc.sheet().items.push(c);
    S.sel = new Set([c.id]);
    doc.commit();
    return c;
  }

  /** 觸控：直接放在畫面中央 */
  function placeAtCenter(kind) {
    const r = svg.getBoundingClientRect(), v = doc.view();
    let x = gs((r.width / 2 - v.tx) / v.s), y = gs((r.height / 2 - v.ty) / v.s);
    while (doc.sheet().items.some((o) => o.type === 'comp' && o.x === x && o.y === y)) { x += 20; y += 20; }
    placeComp(kind, x, y);
    setTool('select');
  }

  function placeFromGhost(w, keep) {
    const g = ed.ghost;
    if (!g) return;
    placeComp(g.kind, w.x, w.y, g.rot, g.flip);
    ed.libDrag = false;
    if (!keep) setTool('select'); else draw();
  }

  /* ---------- 導線 ---------- */
  /** 找滑鼠附近可以接的點：元件端點 > 導線端點 > 導線上 > 格點 */
  function target(w) {
    const sh = doc.sheet(), R0 = 12 / doc.view().s;
    let best = null, bd = R0;
    const tryP = (p, t) => { const d = Math.hypot(p.x - w.x, p.y - w.y); if (d < bd) { bd = d; best = { t, p: { x: p.x, y: p.y } }; } };
    for (const o of sh.items) if (o.type === 'comp') for (const p of geo.pins(o)) tryP(p, 'pin');
    const idx = geo.pinIndex(sh), RT = sh.wires.map((x) => geo.route(x.pts, idx));
    for (const r of RT) { tryP(r[0], 'pin'); tryP(r[r.length - 1], 'pin'); }
    if (best) return best;
    for (const r of RT) for (let i = 0; i < r.length - 1; i++) {
      const a = r[i], b = r[i + 1];
      const q = a.x === b.x
        ? { x: a.x, y: geo.clamp(gs(w.y), Math.min(a.y, b.y), Math.max(a.y, b.y)) }
        : { x: geo.clamp(gs(w.x), Math.min(a.x, b.x), Math.max(a.x, b.x)), y: a.y };
      tryP(q, 'wire');
    }
    return best || { t: 'grid', p: { x: gs(w.x), y: gs(w.y) } };
  }

  function finishWire() {
    if (!ed.drawing) return;
    const pts = geo.route(ed.drawing.pts, geo.pinIndex(doc.sheet()));
    ed.drawing = null;
    if (pts.length >= 2) { doc.pushUndo(); doc.sheet().wires.push({ id: doc.uid(), pts, color: '#111111' }); }
    doc.commit();
  }
  function cancelWire() { ed.drawing = null; refresh(); }

  /* ---------- 拖曳移動（連著的導線會跟著走） ---------- */
  function shiftEnd(p, i, j, dx, dy) {
    const e = p[i], n = p[j];
    const wasH = e.y === n.y && e.x !== n.x, wasV = e.x === n.x && e.y !== n.y;
    e.x += dx; e.y += dy;
    if (p.length > 2) { if (wasH) n.y = e.y; else if (wasV) n.x = e.x; }
  }

  function beginMove() {
    doc.pushUndo();
    const sh = doc.sheet();
    const its = sh.items.filter((o) => S.sel.has(o.id));
    const orig = new Map(its.map((o) => [o.id, o.type === 'line' ? { pts: o.pts.map((p) => ({ ...p })) } : { x: o.x, y: o.y }]));
    const pk = new Set();
    for (const o of its) if (o.type === 'comp') for (const p of geo.pins(o)) pk.add(geo.key(p));
    const idx = geo.pinIndex(sh), ws = [];
    for (const w of sh.wires) {
      w.pts = geo.route(w.pts, idx);
      const full = S.sel.has(w.id), a = pk.has(geo.key(w.pts[0])), b = pk.has(geo.key(w.pts[w.pts.length - 1]));
      if (full || a || b) ws.push({ w, o: w.pts.map((p) => ({ ...p })), full, a, b });
    }
    return { its, orig, ws };
  }
  function doMove(mv, dx, dy) {
    for (const o of mv.its) {
      const q = mv.orig.get(o.id);
      if (o.type === 'line') o.pts = q.pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
      else { o.x = q.x + dx; o.y = q.y + dy; }
    }
    for (const { w, o, full, a, b } of mv.ws) {
      const p = o.map((q) => ({ ...q }));
      if (full) p.forEach((q) => { q.x += dx; q.y += dy; });
      else { if (a) shiftEnd(p, 0, 1, dx, dy); if (b) shiftEnd(p, p.length - 1, p.length - 2, dx, dy); }
      w.pts = p;
    }
  }

  /** 拖導線的一段：橫線上下移、直線左右移 */
  function beginSeg(id, seg) {
    const w = doc.find(id);
    if (!w || !w.pts) return null;
    doc.pushUndo();
    w.pts = geo.route(w.pts, geo.pinIndex(doc.sheet()));
    let k = seg;
    if (!(k >= 0 && k < w.pts.length - 1)) return null;
    if (k === 0) { w.pts.unshift({ ...w.pts[0] }); k++; }
    if (k + 1 === w.pts.length - 1) w.pts.push({ ...w.pts[w.pts.length - 1] });
    return { w, k, o: w.pts.map((p) => ({ ...p })), h: w.pts[k].y === w.pts[k + 1].y };
  }
  function doSeg(sg, dx, dy) {
    const { w, k, o, h } = sg;
    w.pts = o.map((p) => ({ ...p }));
    if (h) { w.pts[k].y += dy; w.pts[k + 1].y += dy; } else { w.pts[k].x += dx; w.pts[k + 1].x += dx; }
  }

  /* ---------- 新增文字／方框／線條 ---------- */
  function makeText(w) {
    doc.pushUndo();
    const t = { id: doc.uid(), type: 'text', x: sn(w.x), y: sn(w.y), text: '文字', size: 16, bold: false, italic: false, color: '#111111', anchor: 'start' };
    doc.sheet().items.push(t);
    S.sel = new Set([t.id]);
    S.tool = 'select'; svg.dataset.tool = 'select';
    doc.commit();
    App.ui.focusField('text', true);
  }
  function makeRect(m, p0) {
    const tri = S.tool === 'tri';
    doc.pushUndo();
    let r;
    if (m && Math.abs(m.x2 - m.x1) >= 10 && Math.abs(m.y2 - m.y1) >= 10) {
      const x1 = sn(Math.min(m.x1, m.x2)), y1 = sn(Math.min(m.y1, m.y2));
      r = { x: x1, y: y1, w: Math.max(10, sn(Math.max(m.x1, m.x2)) - x1), h: Math.max(10, sn(Math.max(m.y1, m.y2)) - y1) };
    } else r = tri ? { x: sn(p0.x), y: sn(p0.y), w: 100, h: 100 } : { x: sn(p0.x), y: sn(p0.y), w: 120, h: 80 };
    const o = tri
      ? { id: doc.uid(), type: 'rect', ...r, color: '#111111', width: 1.6, dash: false, fill: '', shape: 'tri', dir: 'right', signs: 'pn', spread: 0.4 }
      : { id: doc.uid(), type: 'rect', ...r, color: '#111111', width: 1.2, dash: true, fill: '', shape: 'rect' };
    doc.sheet().items.push(o);
    S.sel = new Set([o.id]);
    S.tool = 'select'; svg.dataset.tool = 'select';
    doc.commit();
  }
  function makeLine(d) {
    if (!d || Math.hypot(d[1].x - d[0].x, d[1].y - d[0].y) < 5) return draw();
    doc.pushUndo();
    const o = { id: doc.uid(), type: 'line', pts: d, color: '#111111', width: 1.4, dash: false, arrow: 'end' };
    doc.sheet().items.push(o);
    S.sel = new Set([o.id]);
    S.tool = 'select'; svg.dataset.tool = 'select';
    doc.commit();
  }

  function selectRect(m, add) {
    if (!add) S.sel.clear();
    if (!m) return;
    const x1 = Math.min(m.x1, m.x2), x2 = Math.max(m.x1, m.x2), y1 = Math.min(m.y1, m.y2), y2 = Math.max(m.y1, m.y2);
    const sh = doc.sheet();
    for (const o of sh.items) { const b = geo.itemBox(o); if (b.x1 >= x1 && b.x2 <= x2 && b.y1 >= y1 && b.y2 <= y2) S.sel.add(o.id); }
    for (const w of sh.wires) if (w.pts.every((p) => p.x >= x1 && p.x <= x2 && p.y >= y1 && p.y <= y2)) S.sel.add(w.id);
  }

  /* ---------- 編輯動作（選單、工具列、快捷鍵都呼叫這些） ---------- */
  function transformComps(fn) {
    if (S.tool === 'place' && ed.ghost) { fn(ed.ghost); return draw(); }
    const cs = doc.selected().filter((o) => o.type === 'comp');
    if (!cs.length) return;
    doc.pushUndo();
    const sh = doc.sheet();
    for (const c of cs) {
      const before = geo.pins(c);
      fn(c);
      c.nameOff = null; c.valueOff = null;
      const after = geo.pins(c);
      for (const w of sh.wires) {
        const p = w.pts;
        for (const [i, j] of [[0, 1], [p.length - 1, p.length - 2]]) {
          const bi = before.findIndex((q) => q.x === p[i].x && q.y === p[i].y);
          if (bi >= 0) shiftEnd(p, i, j, after[bi].x - p[i].x, after[bi].y - p[i].y);
        }
      }
    }
    doc.commit();
  }
  const rotate = () => transformComps((c) => (c.rot = ((c.rot || 0) + 1) % 4));
  const rotateCCW = () => transformComps((c) => (c.rot = ((c.rot || 0) + 3) % 4));
  const flipH = () => transformComps((c) => (c.flip = !c.flip));
  const flipV = () => transformComps((c) => { c.flip = !c.flip; c.rot = ((c.rot || 0) + 2) % 4; });

  function del() {
    if (!S.sel.size) return;
    doc.pushUndo();
    const sh = doc.sheet();
    sh.items = sh.items.filter((o) => !S.sel.has(o.id));
    sh.wires = sh.wires.filter((w) => !S.sel.has(w.id));
    S.sel.clear();
    doc.commit();
  }

  /** 複製一份物件到目前分頁，位移 dx,dy，元件會自動重新編號 */
  function cloneIn(data, dx, dy) {
    const sh = doc.sheet(), ids = [];
    for (const o of data.items) {
      const n = JSON.parse(JSON.stringify(o));
      n.id = doc.uid();
      if (n.type === 'line') n.pts = n.pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
      else { n.x += dx; n.y += dy; }
      if (n.type === 'comp') {
        const D = App.COMPONENTS[n.kind];
        if (D && D.prefix && new RegExp('^' + D.prefix.replace(/\W/g, '\\$&') + '_?\\{?\\d+\\}?$').test(n.name)) n.name = nextName(D.prefix);
      }
      sh.items.push(n); ids.push(n.id);
    }
    for (const w of data.wires) {
      const n = { id: doc.uid(), color: w.color, pts: w.pts.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
      sh.wires.push(n); ids.push(n.id);
    }
    S.sel = new Set(ids);
  }
  function grab() {
    const sh = doc.sheet();
    return { items: sh.items.filter((o) => S.sel.has(o.id)), wires: sh.wires.filter((w) => S.sel.has(w.id)) };
  }
  function copy() {
    const g = grab(), n = g.items.length + g.wires.length;
    if (!n) return false;
    S.clip = JSON.stringify(g); ed.pasteN = 0;
    App.ui.toast(`已複製 ${n} 個物件`);
    return true;
  }
  function cut() { if (copy()) del(); }
  function paste() {
    if (!S.clip) return App.ui.toast('剪貼簿是空的');
    doc.pushUndo();
    ed.pasteN++;
    cloneIn(JSON.parse(S.clip), 20 * ed.pasteN, 20 * ed.pasteN);
    doc.commit();
  }
  function dup() {
    const g = grab();
    if (!g.items.length && !g.wires.length) return;
    doc.pushUndo();
    cloneIn(JSON.parse(JSON.stringify(g)), 20, 20);
    doc.commit();
  }
  function selectAll() {
    const sh = doc.sheet();
    S.sel = new Set([...sh.items.map((o) => o.id), ...sh.wires.map((w) => w.id)]);
    refresh();
  }
  function nudge(dx, dy) {
    if (!S.sel.size) return;
    const mv = beginMove();
    doMove(mv, dx, dy);
    doc.commit();
  }
  function escape() {
    if (ed.drawing) return cancelWire();
    if (S.tool !== 'select') return setTool('select');
    S.sel.clear(); refresh();
  }

  /* ---------- 縮放與平移 ---------- */
  const MINS = 0.1, MAXS = 10;
  const view = () => App.render.scheduleView();
  let anim = 0, inertia = 0;
  function stopMotion() { cancelAnimationFrame(anim); cancelAnimationFrame(inertia); anim = inertia = 0; }

  /** 以螢幕上某一點為中心縮放（那一點底下的東西不動） */
  function zoomAt(cx, cy, f) {
    const r = svg.getBoundingClientRect(), v = doc.view();
    const s2 = geo.clamp(v.s * f, MINS, MAXS), x = cx - r.left, y = cy - r.top;
    v.tx = x - (x - v.tx) * (s2 / v.s); v.ty = y - (y - v.ty) * (s2 / v.s); v.s = s2;
    view();
  }
  /** 平滑移動到指定視角（0.2 秒；系統設定「減少動態效果」時直接跳過去） */
  function animateTo(t) {
    stopMotion();
    const v = doc.view(), from = { ...v };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { Object.assign(v, t); return draw(); }
    const t0 = performance.now(), D = 200;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
      // 縮放用對數內插，看起來比較等速
      const s = Math.exp(Math.log(from.s) + (Math.log(t.s) - Math.log(from.s)) * e);
      const cx = (r0.width / 2 - from.tx) / from.s + ((r0.width / 2 - t.tx) / t.s - (r0.width / 2 - from.tx) / from.s) * e;
      const cy = (r0.height / 2 - from.ty) / from.s + ((r0.height / 2 - t.ty) / t.s - (r0.height / 2 - from.ty) / from.s) * e;
      Object.assign(v, { s, tx: r0.width / 2 - cx * s, ty: r0.height / 2 - cy * s });
      App.render.applyView();
      if (k < 1) anim = requestAnimationFrame(step); else { anim = 0; draw(); }
    };
    const r0 = svg.getBoundingClientRect();
    anim = requestAnimationFrame(step);
  }
  /** 縮放：滑鼠在畫布上時以滑鼠為中心，否則以畫面中央為中心 */
  function zoomBy(f) {
    const r = svg.getBoundingClientRect(), v = doc.view();
    const s2 = geo.clamp(v.s * f, MINS, MAXS);
    const p = ed.client && ed.mouseIn ? { x: ed.client.x - r.left, y: ed.client.y - r.top } : { x: r.width / 2, y: r.height / 2 };
    animateTo({ s: s2, tx: p.x - (p.x - v.tx) * (s2 / v.s), ty: p.y - (p.y - v.ty) * (s2 / v.s) });
  }
  function zoomTo(s) {
    const r = svg.getBoundingClientRect(), v = doc.view(), s2 = geo.clamp(s, MINS, MAXS);
    const cx = (r.width / 2 - v.tx) / v.s, cy = (r.height / 2 - v.ty) / v.s;
    animateTo({ s: s2, tx: r.width / 2 - cx * s2, ty: r.height / 2 - cy * s2 });
  }
  /** 把畫面對準一個範圍 b={x,y,width,height} */
  function fitBox(b, maxS = 3, instant) {
    const r = svg.getBoundingClientRect();
    const s = geo.clamp(Math.min((r.width - 80) / Math.max(b.width, 1), (r.height - 80) / Math.max(b.height, 1)), 0.2, maxS);
    const t = { s, tx: r.width / 2 - (b.x + b.width / 2) * s, ty: r.height / 2 - (b.y + b.height / 2) * s };
    if (instant) { Object.assign(doc.view(), t); draw(); } else animateTo(t);
  }
  function fit(instant) {
    draw();
    const r = svg.getBoundingClientRect(), v = doc.view();
    let b = null;
    try { b = document.querySelector('#content').getBBox(); } catch (e) {}
    if (!b || (!b.width && !b.height)) { Object.assign(v, { s: 1.5, tx: r.width / 2, ty: r.height / 2 }); return draw(); }
    fitBox(b, 3, instant === true);
  }
  /** 縮放到選取的物件 */
  function zoomSel() {
    const items = doc.selected();
    if (!items.length) return App.ui.toast('先選取物件');
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const o of items) { const b = geo.itemBox(o); x1 = Math.min(x1, b.x1); y1 = Math.min(y1, b.y1); x2 = Math.max(x2, b.x2); y2 = Math.max(y2, b.y2); }
    fitBox({ x: x1 - 20, y: y1 - 20, width: x2 - x1 + 40, height: y2 - y1 + 40 }, 4);
  }
  /** 用鍵盤平移畫面 */
  function panBy(dx, dy) {
    const v = doc.view();
    animateTo({ s: v.s, tx: v.tx + dx, ty: v.ty + dy });
  }
  /** 把某個畫布座標移到畫面中央（小地圖用） */
  function centerOn(x, y) {
    const r = svg.getBoundingClientRect(), v = doc.view();
    v.tx = r.width / 2 - x * v.s; v.ty = r.height / 2 - y * v.s; view();
  }

  /** 手指平移放開後的慣性滑動 */
  function startInertia(vx, vy) {
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(40, now - last); last = now;
      const v = doc.view();
      v.tx += vx * dt; v.ty += vy * dt;
      const decay = Math.pow(0.992, dt);
      vx *= decay; vy *= decay;
      App.render.applyView();
      if (Math.hypot(vx, vy) > 0.02) inertia = requestAnimationFrame(step); else { inertia = 0; draw(); }
    };
    inertia = requestAnimationFrame(step);
  }

  /* 拖曳物件時，滑鼠靠近畫布邊緣會自動捲動 */
  let edgeRaf = 0, lastDrag = null;
  const EDGE_KINDS = ['move', 'seg', 'label', 'resize', 'lend', 'marq', 'rdraw', 'ldraw', 'wstart'];
  function edgeSpeed(e) {
    const r = svg.getBoundingClientRect(), Z = 36, M = 14;
    const f = (d) => (d < Z ? ((Z - d) / Z) * M : 0);
    return { x: f(e.clientX - r.left) - f(r.right - e.clientX), y: f(e.clientY - r.top) - f(r.bottom - e.clientY) };
  }
  function edgeLoop() {
    edgeRaf = 0;
    if (!act || !act.moved || !lastDrag || !EDGE_KINDS.includes(act.kind)) return;
    const sp = edgeSpeed(lastDrag);
    if (!sp.x && !sp.y) return;
    const v = doc.view();
    v.tx += sp.x; v.ty += sp.y;
    dragStep(lastDrag);
    App.render.schedule();
    edgeRaf = requestAnimationFrame(edgeLoop);
  }

  /* ---------- 指標事件 ---------- */
  function cancelAct() {
    if (act && act.moved && (act.mv || act.sg || act.lab || act.rz || act.le)) doc.commit();
    ed.marquee = null; ed.lineDraft = null; act = null;
  }

  function startDrag(a) {
    if (a.kind === 'move') { if (a.shift && !S.sel.has(a.id)) S.sel.add(a.id); a.mv = beginMove(); }
    else if (a.kind === 'seg') a.sg = beginSeg(a.id, a.seg);
    else if (a.kind === 'label') {
      const c = doc.find(a.id), L = c && geo.labels(c).find((l) => l.f === a.f);
      if (L) { doc.pushUndo(); a.lab = { c, o: { x: L.x - c.x, y: L.y - c.y, a: L.a } }; }
    } else if (a.kind === 'resize') { const o = doc.find(a.id); if (o) { doc.pushUndo(); a.rz = { o, w: o.w, h: o.h }; } }
    else if (a.kind === 'lend') { const o = doc.find(a.id); if (o) { doc.pushUndo(); a.le = { o, p: { ...o.pts[a.i] } }; } }
    else if (a.kind === 'wstart') ed.drawing = { pts: [a.tg.p], cur: a.tg.p };
  }

  function onDown(e) {
    stopMotion();
    try { svg.setPointerCapture(e.pointerId); } catch (_) {}
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) {
      cancelAct();
      const [a, b] = [...ptrs.values()], v = doc.view();
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, tx: v.tx, ty: v.ty, s: v.s };
      return;
    }
    if (ptrs.size > 2) return;
    const w = toW(e), el = e.target.closest ? e.target.closest('[data-k]') : null, v = doc.view();
    const touch = e.pointerType !== 'mouse';
    act = { sx: e.clientX, sy: e.clientY, w0: w, moved: false, touch, tx0: v.tx, ty0: v.ty, kind: '',
      k: el ? el.dataset.k : '', id: el ? el.dataset.id : '', seg: el ? +el.dataset.seg : -1, f: el ? el.dataset.f : '', i: el ? +el.dataset.i : -1,
      shift: e.shiftKey || e.ctrlKey || e.metaKey };
    act.was = !!act.id && S.sel.has(act.id);
    if (e.button === 1 || e.button === 2 || ed.space) {
      if (e.button === 2 && S.tool === 'wire' && ed.drawing) { finishWire(); act = null; return; }
      if (e.button === 2 && S.tool === 'place') { setTool('select'); act = null; return; }
      act.kind = 'pan'; return;
    }
    if (S.tool === 'pan') { act.kind = 'pan'; svg.classList.add('grabbing'); return; }
    switch (S.tool) {
      case 'select':
        if (act.k === 'item' || act.k === 'label' || act.k === 'wire') {
          if (!act.shift && !act.was) { S.sel = new Set([act.id]); refresh(); }
          act.kind = act.k === 'label' ? 'label' : act.k === 'wire' ? 'seg' : 'move';
        } else if (act.k === 'rh') act.kind = 'resize';
        else if (act.k === 'lh') act.kind = 'lend';
        else act.kind = touch ? 'pan' : 'marq';
        break;
      case 'wire': act.tg = target(w); act.kind = ed.drawing ? 'wtap' : touch && act.tg.t === 'grid' ? 'wpan' : 'wstart'; break;
      case 'place': act.kind = 'place'; if (ed.ghost) { ed.ghost.x = gs(w.x); ed.ghost.y = gs(w.y); draw(); } break;
      case 'text': act.kind = 'tplace'; break;
      case 'rect': case 'tri': act.kind = 'rdraw'; break;
      case 'line': act.kind = 'ldraw'; break;
    }
  }

  function onMove(e) {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()], r = svg.getBoundingClientRect(), v = doc.view();
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const s = geo.clamp((pinch.s * d) / pinch.d, 0.1, 10);
      const wx = (pinch.cx - r.left - pinch.tx) / pinch.s, wy = (pinch.cy - r.top - pinch.ty) / pinch.s;
      Object.assign(v, { s, tx: cx - r.left - wx * s, ty: cy - r.top - wy * s });
      return view();
    }
    const w = toW(e);
    ed.mouse = w; ed.client = { x: e.clientX, y: e.clientY };
    App.ui.coords(w);
    if (S.tool === 'place' && ed.ghost) { ed.ghost.x = gs(w.x); ed.ghost.y = gs(w.y); App.render.schedule(); }
    if (S.tool === 'wire' && !(act && act.kind === 'wpan' && act.moved)) {
      const t = target(w);
      ed.hover = t.t !== 'grid' ? t.p : null;
      if (ed.drawing && (e.pointerType === 'mouse' || (act && act.moved))) ed.drawing.cur = t.p;
      App.render.schedule();
    }
    if (!act || !ptrs.has(e.pointerId)) return;
    const dxp = e.clientX - act.sx, dyp = e.clientY - act.sy;
    if (!act.moved) {
      if (Math.hypot(dxp, dyp) < (act.touch ? 8 : 4)) return;
      act.moved = true;
      startDrag(act);
    }
    // 平移：只換視角，並記錄速度給慣性滑動用
    if (['pan', 'wpan', 'wtap', 'tplace'].includes(act.kind)) {
      const v = doc.view(), now = performance.now();
      if (act.lt) {
        const dt = Math.max(1, now - act.lt);
        act.vx = 0.7 * ((e.clientX - act.lx) / dt) + 0.3 * (act.vx || 0);
        act.vy = 0.7 * ((e.clientY - act.ly) / dt) + 0.3 * (act.vy || 0);
      }
      act.lt = now; act.lx = e.clientX; act.ly = e.clientY;
      v.tx = act.tx0 + dxp; v.ty = act.ty0 + dyp;
      return view();
    }
    ed.free = e.altKey;
    lastDrag = { clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId };
    dragStep(lastDrag);
    App.render.schedule();
    if (!edgeRaf && e.pointerType !== 'touch') { const sp = edgeSpeed(e); if (sp.x || sp.y) edgeRaf = requestAnimationFrame(edgeLoop); }
  }

  /** 拖曳中：依照目前指標位置更新物件 */
  function dragStep(e) {
    if (!act) return;
    const w = toW(e);
    const dx = sn(w.x - act.w0.x), dy = sn(w.y - act.w0.y);
    switch (act.kind) {
      case 'move': if (act.mv) doMove(act.mv, dx, dy); break;
      case 'seg': if (act.sg) doSeg(act.sg, gs(w.x - act.w0.x), gs(w.y - act.w0.y)); break;
      case 'label': if (act.lab) act.lab.c[act.f + 'Off'] = { x: Math.round(act.lab.o.x + w.x - act.w0.x), y: Math.round(act.lab.o.y + w.y - act.w0.y), a: act.lab.o.a }; break;
      case 'resize': if (act.rz) { act.rz.o.w = Math.max(10, act.rz.w + dx); act.rz.o.h = Math.max(10, act.rz.h + dy); } break;
      case 'lend': if (act.le) act.le.o.pts[act.i] = { x: sn(act.le.p.x + w.x - act.w0.x), y: sn(act.le.p.y + w.y - act.w0.y) }; break;
      case 'marq': case 'rdraw': ed.marquee = { x1: act.w0.x, y1: act.w0.y, x2: w.x, y2: w.y }; break;
      case 'ldraw': ed.lineDraft = [{ x: sn(act.w0.x), y: sn(act.w0.y) }, { x: sn(w.x), y: sn(w.y) }]; break;
      case 'wstart': if (ed.drawing) ed.drawing.cur = target(w).p; break;
    }
  }

  function onUp(e) {
    if (!ptrs.has(e.pointerId)) {
      // 從元件庫拖過來放開
      if (ed.libDrag && S.tool === 'place' && e.type === 'pointerup') placeFromGhost(toW(e), e.shiftKey);
      return;
    }
    ptrs.delete(e.pointerId);
    if (pinch) { if (ptrs.size < 2) { pinch = null; act = null; } return; }
    svg.classList.remove('grabbing');
    if (!act) return;
    const a = act, w = toW(e);
    act = null; lastDrag = null; cancelAnimationFrame(edgeRaf); edgeRaf = 0;
    // 手指平移放開：如果還在滑動就繼續慣性滑一段
    if (a.moved && ['pan', 'wpan', 'wtap', 'tplace'].includes(a.kind)) {
      if (a.touch && a.lt && performance.now() - a.lt < 80 && Math.hypot(a.vx || 0, a.vy || 0) > 0.25) startInertia(a.vx, a.vy);
      else draw();
      return;
    }
    if (e.type === 'pointercancel') { if (a.moved && (a.mv || a.sg || a.lab || a.rz || a.le)) doc.commit(); ed.marquee = null; ed.lineDraft = null; return draw(); }
    if (a.moved) {
      if (a.mv || a.sg || a.lab || a.rz || a.le) return doc.commit();
      if (a.kind === 'marq') { selectRect(ed.marquee, a.shift); ed.marquee = null; return refresh(); }
      if (a.kind === 'rdraw') { const m = ed.marquee; ed.marquee = null; return makeRect(m, a.w0); }
      if (a.kind === 'ldraw') { const d = ed.lineDraft; ed.lineDraft = null; return makeLine(d); }
      if (a.kind === 'wstart' && ed.drawing) {
        const t = target(w);
        if (geo.key(t.p) !== geo.key(ed.drawing.pts[0])) { ed.drawing.pts.push(t.p); finishWire(); }
        else { ed.drawing.cur = null; refresh(); }
        return;
      }
      if (a.kind === 'place') return placeFromGhost(w, e.shiftKey);
      return draw();
    }
    // 單擊
    switch (a.kind) {
      case 'move': case 'seg': case 'label':
        if (a.shift) { a.was ? S.sel.delete(a.id) : S.sel.add(a.id); }
        refresh(); break;
      case 'marq': case 'pan':
        if (!a.shift) S.sel.clear();
        refresh(); break;
      case 'wstart': case 'wpan':
        ed.drawing = { pts: [a.tg.p], cur: null }; refresh(); break;
      case 'wtap': {
        const t = target(w), d = ed.drawing, last = d.pts[d.pts.length - 1];
        if (geo.key(t.p) === geo.key(last)) { finishWire(); break; }
        d.pts.push(t.p); d.cur = null;
        if (t.t !== 'grid' && geo.key(t.p) !== geo.key(d.pts[0])) finishWire(); else draw();
        break;
      }
      case 'place': placeFromGhost(w, e.shiftKey); break;
      case 'tplace': {
        const hit = a.k === 'item' ? doc.find(a.id) : null;
        if (hit && hit.type === 'text') { S.sel = new Set([hit.id]); setTool('select'); App.ui.focusField('text'); }
        else makeText(w);
        break;
      }
      case 'rdraw': makeRect(null, a.w0); break;
      case 'ldraw': { const p = { x: sn(a.w0.x), y: sn(a.w0.y) }; makeLine([p, { x: p.x + 60, y: p.y }]); break; }
    }
  }

  /**
   * 滾輪：
   *   觸控板雙指滑動 → 平移；觸控板捏合（瀏覽器會帶 ctrlKey）→ 縮放
   *   滑鼠滾輪 → 依設定縮放或平移；Shift+滾輪 → 左右平移；Ctrl+滾輪 → 一定是縮放
   */
  function onWheel(e) {
    e.preventDefault();
    stopMotion();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const dx = e.deltaX * unit, dy = e.deltaY * unit;
    // 滑鼠滾輪：一次跳一大格、沒有左右分量（Windows 顯示縮放時數值可能不是整數，所以不看整數）
    // 觸控板：數值小、常帶左右分量
    const mouseWheel = e.deltaMode !== 0 || (Math.abs(e.deltaX) < 1 && Math.abs(e.deltaY) >= 15);
    const v = doc.view();
    if (e.ctrlKey || e.metaKey) return zoomAt(e.clientX, e.clientY, Math.exp(-dy * (mouseWheel ? 0.0015 : 0.01)));
    if (mouseWheel) {
      if (e.shiftKey) { v.tx -= dy || dx; return view(); }
      if (S.prefs.wheel === 'pan') { v.ty -= dy; v.tx -= dx; return view(); }
      return zoomAt(e.clientX, e.clientY, Math.exp(-dy * 0.0015));
    }
    v.tx -= dx; v.ty -= dy; view();
  }

  function onDbl(e) {
    if (S.tool !== 'select') return;
    const el = e.target.closest && e.target.closest('[data-k]');
    const o = el && doc.find(el.dataset.id);
    if (!o) return;
    S.sel = new Set([o.id]); refresh();
    if (o.type === 'text') App.ui.focusField('text', true);
    else if (o.type === 'comp') App.ui.focusField(el.dataset.k === 'label' && el.dataset.f === 'value' ? 'value' : 'name', true);
  }

  function init() {
    svg = document.querySelector('#canvas');
    svg.addEventListener('pointerdown', onDown);
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', onUp);
    svg.addEventListener('pointerenter', () => { ed.mouseIn = true; });
    svg.addEventListener('pointerleave', () => { ed.mouseIn = false; if (S.tool === 'place' && ed.ghost && !act) { ed.ghost.x = null; draw(); } });
    svg.addEventListener('dblclick', onDbl);
    svg.addEventListener('wheel', onWheel, { passive: false });
    svg.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerup', (e) => { if (ed.libDrag && !svg.contains(e.target)) ed.libDrag = false; });
    new ResizeObserver(() => App.render.schedule()).observe(svg);
    // 小地圖：點一下或拖曳就移動畫面到那裡
    const mm = document.querySelector('#mm');
    if (mm) {
      let dragging = false;
      const go = (e) => {
        const p = mm.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
        const q = p.matrixTransform(mm.getScreenCTM().inverse());
        centerOn(q.x, q.y);
      };
      mm.addEventListener('pointerdown', (e) => { stopMotion(); dragging = true; try { mm.setPointerCapture(e.pointerId); } catch (_) {} go(e); });
      mm.addEventListener('pointermove', (e) => { if (dragging) go(e); });
      mm.addEventListener('pointerup', () => { dragging = false; draw(); });
      mm.addEventListener('pointercancel', () => { dragging = false; });
    }
  }

  Object.assign(ed, { init, setTool, placeComp, placeAtCenter, finishWire, cancelWire, rotate, rotateCCW, flipH, flipV, del, copy, cut, paste, dup,
    selectAll, nudge, escape, zoomBy, zoomTo, fit, zoomSel, panBy, nextName });
})();
