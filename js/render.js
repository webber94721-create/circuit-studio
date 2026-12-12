/* =====================================================================
 * render.js — 把資料畫成 SVG
 *   contentSVG()：圖面本身（匯出圖片也用這個）
 *   draw()：      更新畫布，含選取框、點選範圍等「編輯用」的覆蓋層
 * ===================================================================== */
(function () {
  const App = window.App;
  const { esc, richSVG, route, pinIndex, junctions, labels, itemBox, pins } = App.geo;
  const SEL = '#2563eb';
  const pts = (a) => a.map((p) => p.x + ',' + p.y).join(' ');

  /** 箭頭（直接算成三角形，匯出時不會跑掉） */
  /** k：箭頭大小倍數（1 = 預設） */
  function arrowHead(a, b, w, color, k = 1) {
    const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const len = (8 + w * 3.5) * k, half = (3.5 + w * 1.8) * k;
    const bx = b.x - ux * len, by = b.y - uy * len;
    return `<path d="M${b.x} ${b.y}L${(bx - uy * half).toFixed(2)} ${(by + ux * half).toFixed(2)}L${(bx + uy * half).toFixed(2)} ${(by - ux * half).toFixed(2)}Z" fill="${color}" stroke="none"/>`;
  }

  /** 一個元件的圖形 */
  /** 依目前的符號組挑圖形（例如 Razavi 風格的接地比較小） */
  function symbolOf(D) { const v = App.doc.style().symbols; return (D.styles && D.styles[v]) || D.svg; }

  function compSVG(c, lw, extra = '') {
    const D = App.COMPONENTS[c.kind];
    if (!D) return '';
    return `<g transform="translate(${c.x} ${c.y}) rotate(${(c.rot || 0) * 90}) scale(${c.flip ? -1 : 1} 1)" color="${c.color}" stroke="currentColor" fill="none" stroke-width="${lw}" stroke-linejoin="round" stroke-linecap="round"${extra}>${symbolOf(D)}</g>`;
  }

  /* ---------- 分數：\frac{分子}{分母}、\pfrac{分子}{分母}（外面加大括號） ---------- */

  /** 把一行文字拆成「一般文字」和「分數」 */
  function splitFrac(line) {
    const out = [];
    let i = 0, buf = '';
    const group = (j) => {              // 讀 {…}，支援巢狀大括號
      if (line[j] !== '{') return null;
      let d = 0, k = j;
      for (; k < line.length; k++) { if (line[k] === '{') d++; else if (line[k] === '}' && --d === 0) break; }
      return k < line.length ? [line.slice(j + 1, k), k + 1] : null;
    };
    while (i < line.length) {
      const m = /^\\(p?)frac/.exec(line.slice(i));
      if (m) {
        const a = group(i + m[0].length), b = a && group(a[1]);
        if (a && b) {
          if (buf) out.push({ t: buf }); buf = '';
          out.push({ num: a[0], den: b[0], paren: !!m[1] });
          i = b[1]; continue;
        }
      }
      buf += line[i++];
    }
    if (buf) out.push({ t: buf });
    return out;
  }

  /** 用畫布量文字寬度（含上下標） */
  const mctx = document.createElement('canvas').getContext('2d');
  function measure(s, z, italic, bold, font) {
    let w = 0;
    for (const [t, m] of App.geo.textSegs(s)) {
      mctx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${m ? z * 0.68 : z}px ${font}`;
      w += mctx.measureText(t).width;
    }
    return w;
  }

  /** 含分數的一行：每一塊分開排 */
  function fracLineSVG(x, y, line, z, color, anchor, italic, bold, font, subMode) {
    const fz = z * 0.78, gap = z * 0.12, pw = z * 0.32;
    const parts = splitFrac(line).map((p) => {
      if (p.t !== undefined) return { ...p, w: measure(p.t, z, italic, bold, font) };
      const inner = Math.max(measure(p.num, fz, italic, bold, font), measure(p.den, fz, italic, bold, font)) + z * 0.2;
      return { ...p, inner, w: inner + (p.paren ? pw * 2 : 0) + gap * 2 };
    });
    const W = parts.reduce((a, p) => a + p.w, 0);
    let cx = anchor === 'middle' ? x - W / 2 : anchor === 'end' ? x - W : x;
    const st = `font-family="${font}" fill="${color}"${italic ? ' font-style="italic"' : ''}${bold ? ' font-weight="bold"' : ''}`;
    const f2 = (v) => +v.toFixed(2);
    let h = '';
    for (const p of parts) {
      if (p.t !== undefined) {
        h += `<text x="${f2(cx)}" y="${f2(y)}" font-size="${z}" ${st}>${richSVG(p.t, z, subMode)}</text>`;
      } else {
        let lx = cx + gap;
        // 分子有下標時要抬高一點，免得下標碰到分數線
        const bar = y - z * 0.3, sw = Math.max(0.8, z * 0.065);
        const numBase = bar - (/_/.test(p.num) ? fz * 0.48 : fz * 0.22), denBase = bar + fz * 0.9;
        const top = numBase - fz * 0.85, bot = denBase + fz * (/_/.test(p.den) ? 0.45 : 0.25);
        if (p.paren) {   // 左括號：一段弧線
          h += `<path d="M${f2(lx + pw * 0.8)} ${f2(top)}Q${f2(lx)} ${f2((top + bot) / 2)} ${f2(lx + pw * 0.8)} ${f2(bot)}" fill="none" stroke="${color}" stroke-width="${f2(sw)}" stroke-linecap="round"/>`;
          lx += pw;
        }
        const mid = lx + p.inner / 2;
        h += `<text x="${f2(mid)}" y="${f2(numBase)}" font-size="${f2(fz)}" text-anchor="middle" ${st}>${richSVG(p.num, fz, subMode)}</text>`;
        h += `<line x1="${f2(lx + z * 0.05)}" y1="${f2(bar)}" x2="${f2(lx + p.inner - z * 0.05)}" y2="${f2(bar)}" stroke="${color}" stroke-width="${f2(sw)}"/>`;
        h += `<text x="${f2(mid)}" y="${f2(denBase)}" font-size="${f2(fz)}" text-anchor="middle" ${st}>${richSVG(p.den, fz, subMode)}</text>`;
        if (p.paren) {   // 右括號
          const rx = lx + p.inner;   // 和左括號同高
          h += `<path d="M${f2(rx + pw * 0.2)} ${f2(top)}Q${f2(rx + pw)} ${f2((top + bot) / 2)} ${f2(rx + pw * 0.2)} ${f2(bot)}" fill="none" stroke="${color}" stroke-width="${f2(sw)}" stroke-linecap="round"/>`;
        }
      }
      cx += p.w;
    }
    return h;
  }

  /** 一段文字（可多行）；subStyle：這段文字自己的下標設定（'' 跟隨圖面、'italic'、'upright'） */
  function textSVG(x, y, text, z, color, anchor, italic, bold, font, subStyle) {
    const subMode = subStyle || (App.doc.style().subUpright ? 'upright' : '');
    let yy = y;
    return String(text).split('\n').map((line, i) => {
      const hasFrac = /\\p?frac\{/.test(line);
      if (i) yy += z * (hasFrac ? 1.9 : 1.25);
      return hasFrac
        ? fracLineSVG(x, yy, line, z, color, anchor, italic, bold, font, subMode)
        : `<text x="${x}" y="${+yy.toFixed(2)}" font-family="${font}" font-size="${z}" fill="${color}" text-anchor="${anchor}"${italic ? ' font-style="italic"' : ''}${bold ? ' font-weight="bold"' : ''}>${richSVG(line, z, subMode)}</text>`;
    }).join('');
  }

  /**
   * 圖面本身的 SVG 字串
   * opts.only：只畫這些 id（匯出選取範圍用）
   */
  function contentSVG(sheet, opts = {}) {
    const st = App.doc.style(), lw = st.lineWidth, font = App.doc.font();
    const only = opts.only;
    const has = (o) => !only || only.has(o.id);
    if (only) sheet = { items: sheet.items.filter(has), wires: sheet.wires.filter(has) };
    const idx = pinIndex(sheet);
    const routed = sheet.wires.map((w) => [w, route(w.pts, idx)]);
    let h = '';
    // 1. 方框（放最底層）
    for (const o of sheet.items) if (o.type === 'rect' && has(o))
      h += `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.fill || 'none'}" stroke="${o.color}" stroke-width="${o.width}"${o.dash ? ` stroke-dasharray="${o.width * 3.5} ${o.width * 2.5}"` : ''}/>`;
    // 2. 導線
    for (const [w, r] of routed) if (has(w)) {
      const ww = w.w || lw;
      h += `<polyline points="${pts(r)}" fill="none" stroke="${w.color}" stroke-width="${ww}" stroke-linejoin="round" stroke-linecap="${w.dash ? 'butt' : 'round'}"${w.dash ? ` stroke-dasharray="${ww * 2.5} ${ww * 2}"` : ''}/>`;
    }
    // 3. 元件
    for (const o of sheet.items) if (o.type === 'comp' && has(o)) h += compSVG(o, lw);
    // 4. 節點黑點
    // 電源軌（比一般線粗的導線）上的接點，依設定可以不畫黑點
    const rails = st.railDots ? [] : routed.filter(([w]) => w.w && w.w > lw * 1.3).map(([, r]) => r);
    const onRail = (j) => rails.some((r) => r.some((p, i) => (p.x === j.x && p.y === j.y) || (i && App.geo.onSeg(j, r[i - 1], p))));
    for (const j of junctions(sheet, routed, idx)) if (!onRail(j))
      h += `<circle cx="${j.x}" cy="${j.y}" r="${st.dot}" fill="${j.color}"/>`;
    // 5. 線條與箭頭
    for (const o of sheet.items) if (o.type === 'line' && has(o)) {
      const [a, b] = o.pts;
      // 有箭頭的那一端，線要停在箭頭裡面，不然線的圓頭會從箭頭尖端凸出來
      const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
      const hk = o.head || 1;
      const cut = Math.min((8 + o.width * 3.5) * hk * 0.8, L / 2);
      const e = o.arrow === 'end' || o.arrow === 'both' ? cut : 0, s0 = o.arrow === 'both' ? cut : 0;
      const ax = +(a.x + ux * s0).toFixed(2), ay = +(a.y + uy * s0).toFixed(2), bx = +(b.x - ux * e).toFixed(2), by = +(b.y - uy * e).toFixed(2);
      h += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${o.color}" stroke-width="${o.width}" stroke-linecap="${e || s0 ? 'butt' : 'round'}"${o.dash ? ` stroke-dasharray="${o.width * 3.5} ${o.width * 2.5}"` : ''}/>`;
      if (o.arrow === 'end' || o.arrow === 'both') h += arrowHead(a, b, o.width, o.color, hk);
      if (o.arrow === 'both') h += arrowHead(b, a, o.width, o.color, hk);
    }
    // 6. 元件標籤與文字（放最上層）
    for (const o of sheet.items) if (o.type === 'comp' && has(o))
      for (const L of labels(o)) h += textSVG(L.x, L.y, L.text, L.z, o.labelColor || o.color, L.a, L.f === 'name' && st.nameItalic, st.labelBold, o.labelFont ? App.doc.font(o.labelFont) : font, o.subStyle);
    for (const o of sheet.items) if (o.type === 'text' && has(o))
      h += textSVG(o.x, o.y, o.text, o.size, o.color, o.anchor, o.italic, o.bold, o.font ? App.doc.font(o.font) : font, o.subStyle);
    return h;
  }

  /* ---------- 畫布 ---------- */
  let raf = 0;
  const $ = (s) => document.querySelector(s);

  /* ---------- 只更新視角（平移、縮放時用，很快） ---------- */
  let rafV = 0, fullT = 0, drawnS = null, contentBox = null;
  function applyView() {
    const S = App.state, v = App.doc.view(), svg = $('#canvas');
    if (!svg) return;
    $('#world').setAttribute('transform', `translate(${v.tx.toFixed(2)} ${v.ty.toFixed(2)}) scale(${v.s.toFixed(4)})`);
    const r = svg.getBoundingClientRect(), x0 = -v.tx / v.s, y0 = -v.ty / v.s;
    for (const g of [$('#grid'), $('#grid2')]) {
      g.setAttribute('x', x0 - 100); g.setAttribute('y', y0 - 100);
      g.setAttribute('width', r.width / v.s + 200); g.setAttribute('height', r.height / v.s + 200);
    }
    $('#grid').style.display = S.prefs.grid && v.s >= 0.6 ? '' : 'none';
    $('#grid2').style.display = S.prefs.grid ? '' : 'none';
    minimap(x0, y0, r.width / v.s, r.height / v.s);
    App.ui && App.ui.status && App.ui.status();
  }
  /** 平移、縮放時呼叫：下一個畫面只換視角；縮放停下後再完整重畫一次（調整點選範圍） */
  function scheduleView() {
    if (rafV) return;
    rafV = requestAnimationFrame(() => {
      rafV = 0; applyView();
      if (drawnS !== App.doc.view().s) { clearTimeout(fullT); fullT = setTimeout(draw, 140); }
    });
  }

  /* ---------- 小地圖（右下角，顯示整張圖與目前看到的範圍） ---------- */
  function minimap(x, y, w, h) {
    const box = $('#minimap');
    if (!box) return;
    const on = App.state.prefs.minimap && contentBox && (contentBox.width || contentBox.height);
    box.hidden = !on;
    if (!on) return;
    const b = contentBox, pad = 30;
    const x1 = Math.min(b.x - pad, x), y1 = Math.min(b.y - pad, y);
    const x2 = Math.max(b.x + b.width + pad, x + w), y2 = Math.max(b.y + b.height + pad, y + h);
    const mm = $('#mm');
    mm.setAttribute('viewBox', `${x1} ${y1} ${x2 - x1} ${y2 - y1}`);
    const vr = $('#mmView');
    vr.setAttribute('x', x); vr.setAttribute('y', y); vr.setAttribute('width', w); vr.setAttribute('height', h);
    vr.setAttribute('stroke-width', Math.max(x2 - x1, y2 - y1) / 90);
  }

  function draw() {
    const S = App.state, sh = App.doc.sheet(), v = App.doc.view(), ed = App.ed || {};
    const svg = $('#canvas');
    if (!svg) return;
    $('#content').innerHTML = contentSVG(sh);
    try { contentBox = $('#content').getBBox(); } catch (e) { contentBox = null; }
    drawnS = v.s;
    applyView();

    // 覆蓋層：點選範圍、選取框、控制點、繪製中的預覽
    const k = 1 / v.s, idx = pinIndex(sh);
    let o = '';
    for (const w of sh.wires) {
      const rt = route(w.pts, idx);
      if (S.sel.has(w.id)) o += `<polyline points="${pts(rt)}" fill="none" stroke="${SEL}" stroke-opacity=".35" stroke-width="${7 * k}" stroke-linejoin="round" pointer-events="none"/>`;
      for (let i = 0; i < rt.length - 1; i++)
        o += `<line data-k="wire" data-id="${esc(w.id)}" data-seg="${i}" x1="${rt[i].x}" y1="${rt[i].y}" x2="${rt[i + 1].x}" y2="${rt[i + 1].y}" stroke="transparent" stroke-width="${14 * k}" stroke-linecap="round"/>`;
    }
    const order = ['rect', 'line', 'comp', 'text'];
    const items = [...sh.items].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    for (const it of items) {
      const b = itemBox(it), bw = b.x2 - b.x1, bh = b.y2 - b.y1, sel = S.sel.has(it.id), id = esc(it.id);
      if (it.type === 'rect') {
        o += it.fill
          ? `<rect data-k="item" data-id="${id}" x="${b.x1}" y="${b.y1}" width="${bw}" height="${bh}" fill="transparent" stroke="transparent" stroke-width="${14 * k}"/>`
          : `<rect data-k="item" data-id="${id}" x="${b.x1}" y="${b.y1}" width="${bw}" height="${bh}" fill="none" stroke="transparent" stroke-width="${14 * k}" pointer-events="stroke"/>`;
      } else if (it.type === 'line') {
        const [a, c] = it.pts;
        o += `<line data-k="item" data-id="${id}" x1="${a.x}" y1="${a.y}" x2="${c.x}" y2="${c.y}" stroke="transparent" stroke-width="${14 * k}"/>`;
      } else {
        const px = Math.max(3 * k, (24 * k - bw) / 2), py = Math.max(3 * k, (24 * k - bh) / 2);
        o += `<rect data-k="item" data-id="${id}" x="${b.x1 - px}" y="${b.y1 - py}" width="${bw + 2 * px}" height="${bh + 2 * py}" fill="transparent"/>`;
      }
      if (it.type === 'comp') for (const L of labels(it)) {
        const lb = L.box;
        o += `<rect data-k="label" data-id="${id}" data-f="${L.f}" x="${lb.x1 - 2 * k}" y="${lb.y1 - 2 * k}" width="${lb.x2 - lb.x1 + 4 * k}" height="${lb.y2 - lb.y1 + 4 * k}" fill="transparent"/>`;
      }
      if (sel) {
        if (it.type === 'line') {
          const [a, c] = it.pts;
          o += `<line x1="${a.x}" y1="${a.y}" x2="${c.x}" y2="${c.y}" stroke="${SEL}" stroke-opacity=".35" stroke-width="${7 * k}" pointer-events="none"/>`;
        } else {
          const p = 4 * k;
          o += `<rect x="${b.x1 - p}" y="${b.y1 - p}" width="${bw + 2 * p}" height="${bh + 2 * p}" fill="none" stroke="${SEL}" stroke-width="${1.2 * k}" stroke-dasharray="${4 * k} ${3 * k}" pointer-events="none"/>`;
        }
      }
    }
    // 只選一個方框或線條時，顯示可以拖的控制點
    if (S.sel.size === 1) {
      const it = App.doc.find([...S.sel][0]);
      const hd = (x, y, extra) => `<circle cx="${x}" cy="${y}" r="${6 * k}" fill="#fff" stroke="${SEL}" stroke-width="${2 * k}" ${extra}/>`;
      if (it && it.type === 'rect') o += hd(it.x + it.w, it.y + it.h, `data-k="rh" data-id="${esc(it.id)}" style="cursor:nwse-resize"`);
      if (it && it.type === 'line') it.pts.forEach((p, i) => (o += hd(p.x, p.y, `data-k="lh" data-id="${esc(it.id)}" data-i="${i}" style="cursor:move"`)));
    }
    // 導線模式：顯示所有端點
    if (S.tool === 'wire') {
      for (const kk of idx.keys()) {
        const [x, y] = kk.split(',');
        o += `<circle cx="${x}" cy="${y}" r="${3 * k}" fill="#fff" stroke="${SEL}" stroke-width="${1.2 * k}" pointer-events="none"/>`;
      }
      if (ed.hover) o += `<circle cx="${ed.hover.x}" cy="${ed.hover.y}" r="${7 * k}" fill="${SEL}" fill-opacity=".18" stroke="${SEL}" stroke-width="${1.2 * k}" pointer-events="none"/>`;
      if (ed.drawing) {
        const d = ed.drawing, all = d.cur ? [...d.pts, d.cur] : d.pts;
        o += `<polyline points="${pts(route(all, idx))}" fill="none" stroke="${SEL}" stroke-width="${Math.max(App.doc.style().lineWidth, 2 * k)}" stroke-linejoin="round" pointer-events="none"/>`;
        for (const p of d.pts) o += `<circle cx="${p.x}" cy="${p.y}" r="${3.5 * k}" fill="${SEL}" pointer-events="none"/>`;
      }
    }
    // 放置中的元件預覽
    if (S.tool === 'place' && ed.ghost && ed.ghost.x != null) o += compSVG(ed.ghost, App.doc.style().lineWidth, ` opacity=".55" pointer-events="none"`);
    // 框選 / 拉框預覽
    if (ed.marquee) {
      const m = ed.marquee, x = Math.min(m.x1, m.x2), y = Math.min(m.y1, m.y2);
      o += `<rect x="${x}" y="${y}" width="${Math.abs(m.x2 - m.x1)}" height="${Math.abs(m.y2 - m.y1)}" fill="${SEL}" fill-opacity=".06" stroke="${SEL}" stroke-width="${k}" stroke-dasharray="${4 * k} ${3 * k}" pointer-events="none"/>`;
    }
    if (ed.lineDraft) {
      const [a, b] = ed.lineDraft;
      o += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${SEL}" stroke-width="${1.6}" pointer-events="none"/>`;
    }
    $('#overlay').innerHTML = o;
  }

  function schedule() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }

  App.render = { contentSVG, compSVG, symbolOf, draw, schedule, scheduleView, applyView, SEL };
})();
