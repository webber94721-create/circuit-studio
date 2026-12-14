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

  /* ---------- 數學排版：分數、根號、括號、上下標疊在一起 ----------
   * \frac{a}{b}   分數        \pfrac{a}{b}  分數外加括號
   * \sqrt{x}      根號        \paren{x}     依內容長高的括號
   * x^a_b / x_b^a 上下標疊在一起；k'_n 的撇號會自動放到上標
   * 這些可以互相包，例如 \sqrt{I/\paren{k'_n\frac{W}{L}}}
   */
  const MATH_RE = /\\(p?frac|sqrt|paren)\{|'_|\^(\{[^{}]*\}|[^{\\])_|_(\{[^{}]*\}|[^{\\])\^/;
  const isMath = (line) => MATH_RE.test(line);

  /** 把字串拆成節點樹 */
  function parseMath(s) {
    let i = 0;
    function group() {          // 讀 {…}，回傳裡面的節點
      if (s[i] !== '{') return null;
      i++;
      const out = list('}');
      if (s[i] === '}') i++;
      return out;
    }
    function scriptArg() {      // _ 或 ^ 後面：{…} 或單一字
      if (s[i] === '{') return group();
      if (s[i] === '\\') { const n = command(); if (n) return [n]; }
      return i < s.length ? [{ t: 'txt', s: s[i++] }] : [];
    }
    function command() {        // \frac \pfrac \sqrt \paren
      const m = /^\\(pfrac|frac|sqrt|paren)(?=\{)/.exec(s.slice(i));
      if (!m) return null;
      const save = i;
      i += m[0].length;
      const a = group();
      if (m[1] === 'sqrt' || m[1] === 'paren') return { t: m[1], a };
      const b = s[i] === '{' ? group() : null;
      if (!b) { i = save; return null; }
      return m[1] === 'pfrac' ? { t: 'paren', a: [{ t: 'frac', a, b }] } : { t: 'frac', a, b };
    }
    function list(end) {
      const out = [];
      let buf = '';
      const flush = () => { if (buf) out.push({ t: 'txt', s: buf }); buf = ''; };
      while (i < s.length && s[i] !== end) {
        const c = s[i];
        if (c === '\\' && (s[i + 1] === '_' || s[i + 1] === '^' || s[i + 1] === '{' || s[i + 1] === '}')) { buf += s[i + 1]; i += 2; continue; }
        if (c === '\\') { const n = command(); if (n) { flush(); out.push(n); continue; } }
        if ((c === '_' || c === '^') && i + 1 < s.length) {
          // 上下標只接在前一個「字」或前一個節點後面
          let base;
          if (buf) {
            if (c === '_' && buf.endsWith("'") && buf.length > 1) {   // k'_n：撇號變上標
              const last = buf.slice(-2, -1);
              buf = buf.slice(0, -2); flush();
              base = { t: 'sc', base: [{ t: 'txt', s: last }], sup: [{ t: 'txt', s: '′' }] };
            } else {
              const last = buf.slice(-1);
              buf = buf.slice(0, -1); flush();
              base = { t: 'sc', base: [{ t: 'txt', s: last }] };
            }
          } else {
            const prev = out.pop();
            base = prev && prev.t === 'sc' && !prev[c === '_' ? 'sub' : 'sup'] ? prev : { t: 'sc', base: prev ? [prev] : [] };
          }
          i++;
          base[c === '_' ? 'sub' : 'sup'] = scriptArg();
          out.push(base);
          continue;
        }
        buf += c; i++;
      }
      flush();
      return out;
    }
    return list(null);
  }

  /** 用畫布量文字寬度 */
  const mctx = document.createElement('canvas').getContext('2d');
  const f2 = (v) => +v.toFixed(2);

  /**
   * 排版：回傳 { w, asc, desc, svg(x, y) }，y 是基線
   * ctx = { z: 這層字級, z0: 最外層字級, italic, bold, font, color, subMode, script: 是否在上下標裡 }
   */
  function layout(nodes, ctx) {
    const boxes = nodes.map((n) => box(n, ctx));
    let w = 0, asc = ctx.z * 0.72, desc = ctx.z * 0.22;
    for (const b of boxes) { w += b.w; asc = Math.max(asc, b.asc); desc = Math.max(desc, b.desc); }
    return {
      w, asc, desc,
      svg(x, y) { let h = '', cx = x; for (const b of boxes) { h += b.svg(cx, y); cx += b.w; } return h; },
    };
  }

  function box(n, ctx) {
    const z = ctx.z, sw = Math.max(0.8, ctx.z0 * 0.06);
    const line = (d) => `<path d="${d}" fill="none" stroke="${ctx.color}" stroke-width="${f2(sw)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (n.t === 'txt') {
      const sty = ctx.script && ctx.subMode === 'upright' ? false : ctx.script && ctx.subMode === 'italic' ? true : ctx.italic;
      mctx.font = `${sty ? 'italic ' : ''}${ctx.bold ? 'bold ' : ''}${z}px ${ctx.font}`;
      const w = mctx.measureText(n.s).width;
      return {
        w, asc: z * 0.72, desc: z * 0.22,
        svg: (x, y) => `<text xml:space="preserve" x="${f2(x)}" y="${f2(y)}" font-family="${ctx.font}" font-size="${f2(z)}" fill="${ctx.color}"${sty ? ' font-style="italic"' : ' font-style="normal"'}${ctx.bold ? ' font-weight="bold"' : ''}>${App.geo.esc(n.s)}</text>`,
      };
    }
    if (n.t === 'sc') {        // 上下標（可同時有）
      const base = layout(n.base, ctx);
      const sc = { ...ctx, z: Math.max(ctx.z0 * 0.45, z * 0.68), script: true };
      const sub = n.sub ? layout(n.sub, sc) : null, sup = n.sup ? layout(n.sup, sc) : null;
      const supUp = Math.max(z * 0.38, base.asc - sc.z * 0.45);
      const subDn = Math.max(z * 0.28, sup ? z * 0.32 : 0, base.desc - sc.z * 0.1);
      const sw2 = Math.max(sub ? sub.w : 0, sup ? sup.w : 0);
      return {
        w: base.w + sw2 + z * 0.03,
        asc: Math.max(base.asc, sup ? supUp + sup.asc : 0),
        desc: Math.max(base.desc, sub ? subDn + sub.desc : 0),
        svg: (x, y) => base.svg(x, y) + (sup ? sup.svg(x + base.w + z * 0.03, y - supUp) : '') + (sub ? sub.svg(x + base.w + z * 0.01, y + subDn) : ''),
      };
    }
    if (n.t === 'frac') {
      const inner = { ...ctx, z: Math.max(ctx.z0 * 0.5, z * (z >= ctx.z0 * 0.99 ? 0.8 : 0.85)) };
      const a = layout(n.a, inner), b = layout(n.b, inner);
      const axis = z * 0.3, gap = z * 0.1, pad = z * 0.1;
      const w = Math.max(a.w, b.w) + pad * 2;
      return {
        w: w + z * 0.12,
        asc: axis + gap + a.desc + a.asc,
        desc: Math.max(0, gap + b.asc + b.desc - axis),
        svg: (x, y) => {
          const bar = y - axis, x0 = x + z * 0.06;
          return a.svg(x0 + (w - a.w) / 2, bar - gap - a.desc)
            + line(`M${f2(x0 + z * 0.03)} ${f2(bar)}H${f2(x0 + w - z * 0.03)}`)
            + b.svg(x0 + (w - b.w) / 2, bar + gap + b.asc);
        },
      };
    }
    if (n.t === 'paren') {     // 依內容高度長的括號
      const c = layout(n.a, ctx);
      const asc = Math.max(c.asc, z * 0.75) + z * 0.06, desc = Math.max(c.desc, z * 0.22) + z * 0.06;
      const h = asc + desc, pw = Math.max(z * 0.26, h * 0.13), sp = z * 0.04;
      return {
        w: c.w + pw * 2 + sp * 2,
        asc, desc,
        svg: (x, y) => {
          const t = y - asc, bt = y + desc, m = (t + bt) / 2;
          return line(`M${f2(x + pw * 0.85)} ${f2(t)}Q${f2(x + pw * 0.05)} ${f2(m)} ${f2(x + pw * 0.85)} ${f2(bt)}`)
            + c.svg(x + pw + sp, y)
            + line(`M${f2(x + pw + sp * 2 + c.w + pw * 0.15)} ${f2(t)}Q${f2(x + pw * 2 + sp * 2 + c.w - pw * 0.05)} ${f2(m)} ${f2(x + pw + sp * 2 + c.w + pw * 0.15)} ${f2(bt)}`);
        },
      };
    }
    if (n.t === 'sqrt') {      // 根號：勾勾＋上面一條線
      const c = layout(n.a, ctx);
      const gap = z * 0.12, asc = Math.max(c.asc, z * 0.72) + gap + sw, desc = Math.max(c.desc, z * 0.2) + z * 0.06;
      const h = asc + desc, r = Math.max(z * 0.5, h * 0.3), pad = z * 0.08;
      return {
        w: r + c.w + pad * 2 + z * 0.05,
        asc, desc,
        svg: (x, y) => {
          const T = y - asc + sw / 2, B = y + desc;
          return line(`M${f2(x + r * 0.05)} ${f2(B - h * 0.38)}L${f2(x + r * 0.25)} ${f2(B - h * 0.46)}L${f2(x + r * 0.55)} ${f2(B)}L${f2(x + r)} ${f2(T)}H${f2(x + r + c.w + pad * 2)}`)
            + c.svg(x + r + pad, y);
        },
      };
    }
    return layout([], ctx);
  }

  /* ---------- 可調大小的三角形（放大器） ---------- */
  /** u：沿著底邊（0~1，上→下或左→右）；v：從底邊往尖端（0~1） */
  function triMap(o) {
    const { x, y, w, h } = o;
    return {
      right: (u, v) => [x + v * w, y + u * h], left: (u, v) => [x + w - v * w, y + u * h],
      down: (u, v) => [x + u * w, y + v * h], up: (u, v) => [x + u * w, y + h - v * h],
    }[o.dir || 'right'];
  }
  function triPoints(o) {
    const m = triMap(o);
    return [m(0, 0), m(1, 0), m(0.5, 1)].map((p) => p.map((v) => +v.toFixed(2)).join(',')).join(' ');
  }
  function triSVG(o, da) {
    let h = `<polygon points="${triPoints(o)}" fill="${o.fill || 'none'}" stroke="${o.color}" stroke-width="${o.width}" stroke-linejoin="miter"${da}/>`;
    if (o.signs) {
      const m = triMap(o), horiz = o.dir === 'right' || o.dir === 'left';
      const base = horiz ? o.h : o.w, depth = horiz ? o.w : o.h;
      const s = App.geo.clamp(base * 0.045, 4, 9);            // 正負號半長
      const off = (s * 1.8 + o.width) / depth;                 // 離底邊多遠
      const sw = Math.max(1.2, Math.min(o.width, 2));
      const sp = o.spread || 0.4, u1 = 0.5 - sp / 2, u2 = 0.5 + sp / 2;
      const [top, bot] = o.signs === 'pn' ? ['+', '-'] : ['-', '+'];
      const mark = (u, c) => {
        const [cx, cy] = m(u, off);
        let d = `M${+(cx - s).toFixed(2)} ${+cy.toFixed(2)}H${+(cx + s).toFixed(2)}`;
        if (c === '+') d += `M${+cx.toFixed(2)} ${+(cy - s).toFixed(2)}V${+(cy + s).toFixed(2)}`;
        return `<path d="${d}" fill="none" stroke="${o.color}" stroke-width="${sw}"/>`;
      };
      h += mark(u1, top) + mark(u2, bot);
    }
    return h;
  }

  /** 一行數學式的大小（給外框用） */
  function mathMetrics(line, z, italic, bold, font) {
    const b = layout(parseMath(line), { z, z0: z, italic, bold, font: font || App.doc.font(App.doc.style().font), color: '#000', subMode: '' });
    return { w: b.w, asc: b.asc, desc: b.desc };
  }

  /** 一段文字（可多行）；subStyle：這段文字自己的下標設定（'' 跟隨圖面、'italic'、'upright'） */
  function textSVG(x, y, text, z, color, anchor, italic, bold, font, subStyle) {
    const subMode = subStyle || (App.doc.style().subUpright ? 'upright' : '');
    let yy = y, prevDesc = 0;
    return String(text).split('\n').map((line, i) => {
      const b = isMath(line) ? layout(parseMath(line), { z, z0: z, italic, bold, font, color, subMode }) : null;
      const asc = b ? Math.max(b.asc, z * 0.85) : z * 0.85;
      if (i) yy += Math.max(z * 1.25, prevDesc + asc + z * 0.1);
      prevDesc = b ? Math.max(b.desc, z * 0.3) : z * 0.3;
      if (!b) return `<text x="${x}" y="${+yy.toFixed(2)}" font-family="${font}" font-size="${z}" fill="${color}" text-anchor="${anchor}"${italic ? ' font-style="italic"' : ''}${bold ? ' font-weight="bold"' : ''}>${richSVG(line, z, subMode)}</text>`;
      const x0 = anchor === 'middle' ? x - b.w / 2 : anchor === 'end' ? x - b.w : x;
      return b.svg(x0, yy);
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
    for (const o of sheet.items) if (o.type === 'rect' && has(o)) {
      const da = o.dash ? ` stroke-dasharray="${o.width * 3.5} ${o.width * 2.5}"` : '';
      if (o.shape === 'tri') h += triSVG(o, da);
      else h += `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.fill || 'none'}" stroke="${o.color}" stroke-width="${o.width}"${da}/>`;
    }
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
      if (it.type === 'rect' && it.shape === 'tri') {
        o += `<polygon data-k="item" data-id="${id}" points="${triPoints(it)}" fill="${it.fill ? 'transparent' : 'none'}" stroke="transparent" stroke-width="${14 * k}"${it.fill ? '' : ' pointer-events="stroke"'}/>`;
      } else if (it.type === 'rect') {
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

  App.render = { mathMetrics, isMath, contentSVG, compSVG, symbolOf, draw, schedule, scheduleView, applyView, SEL };
})();
