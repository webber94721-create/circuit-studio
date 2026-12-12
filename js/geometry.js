/* =====================================================================
 * geometry.js — 幾何計算：座標轉換、端點位置、導線轉彎、節點黑點、文字
 * 這個檔案只做計算，不碰畫面。
 * ===================================================================== */
(function () {
  const App = window.App;
  const G = (App.GRID = 10); // 格點間距

  const key = (p) => p.x + ',' + p.y;
  const snap = (v) => Math.round(v / G) * G;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* ---------- 元件座標 ---------- */

  /** 把元件自己的座標 (px,py) 轉成畫布座標：先翻轉、再旋轉、最後平移 */
  function tp(c, px, py) {
    let x = c.flip ? -px : px, y = py;
    for (let i = 0; i < (c.rot || 0); i++) { const t = x; x = -y; y = t; }
    return { x: c.x + x, y: c.y + y };
  }

  /** 元件所有端點在畫布上的位置 [{x,y,d,n}] */
  function pins(c) {
    const D = App.COMPONENTS[c.kind];
    if (!D) return [];
    return D.pins.map((p) => {
      const q = tp(c, p.x, p.y);
      q.n = p.n;
      q.d = p.d ? ((c.rot || 0) % 2 ? (p.d === 'v' ? 'h' : 'v') : p.d) : '';
      return q;
    });
  }

  /** 元件圖形的外框（畫布座標） */
  function compBox(c) {
    const D = App.COMPONENTS[c.kind];
    const [a, b, cc, d] = D ? D.bb : [-10, -10, 10, 10];
    const q = [tp(c, a, b), tp(c, cc, b), tp(c, a, d), tp(c, cc, d)];
    return {
      x1: Math.min(...q.map((p) => p.x)), y1: Math.min(...q.map((p) => p.y)),
      x2: Math.max(...q.map((p) => p.x)), y2: Math.max(...q.map((p) => p.y)),
    };
  }

  /* ---------- 文字：支援下標 _ 與上標 ^ ---------- */

  /** 把 "V_{DD}^2" 拆成 [[文字, 0一般/1下標/2上標], ...] */
  function textSegs(s) {
    const out = [];
    let buf = '', i = 0;
    const push = (t, m) => { if (t) out.push([t, m]); };
    s = String(s);
    while (i < s.length) {
      const c = s[i];
      if (c === '\\' && (s[i + 1] === '_' || s[i + 1] === '^')) { buf += s[i + 1]; i += 2; continue; }
      if ((c === '_' || c === '^') && i + 1 < s.length) {
        push(buf, 0); buf = '';
        let g;
        if (s[i + 1] === '{') {
          const j = s.indexOf('}', i + 2);
          g = j < 0 ? s.slice(i + 2) : s.slice(i + 2, j);
          i = j < 0 ? s.length : j + 1;
        } else { g = s[i + 1]; i += 2; }
        push(g, c === '_' ? 1 : 2);
      } else { buf += c; i++; }
    }
    push(buf, 0);
    return out;
  }

  /** 產生 SVG <tspan>，z 是字體大小 */
  /** subMode：'upright' 下標正體、'italic' 下標斜體、其他＝跟著整段文字（舊參數 true 等於 'upright'） */
  function richSVG(s, z, subMode) {
    if (subMode === true) subMode = 'upright';
    const subAttr = subMode === 'upright' ? ' font-style="normal"' : subMode === 'italic' ? ' font-style="italic"' : '';
    let cur = 0;
    return textSegs(s).map(([t, m]) => {
      const off = m === 1 ? z * 0.3 : m === 2 ? -z * 0.38 : 0;
      const dy = off - cur; cur = off;
      return `<tspan${dy ? ` dy="${+dy.toFixed(2)}"` : ''} font-size="${+(m ? z * 0.68 : z).toFixed(2)}"${m ? subAttr : ''}>${esc(t)}</tspan>`;
    }).join('');
  }

  /** 估計文字寬度（中文字算比較寬） */
  function textWidth(s, z) {
    // 分數：寬度算分子分母較長的那個（\pfrac 多算括號）
    s = String(s).replace(/\\(p?)frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, p, a, b) => (a.length > b.length ? a : b) + (p ? '()' : ''));
    return textSegs(s).reduce((a, [t, m]) =>
      a + [...t].reduce((b, ch) => b + (/[^\x00-\xff]/.test(ch) ? 1.0 : 0.55), 0) * (m ? 0.68 : 1), 0) * z;
  }

  /** 文字的外框（多行用 \n 分隔）；有分數、根號的行用實際排版量 */
  function textBox(x, y, s, z, anchor) {
    const R = App.render;
    const ms = String(s).split('\n').map((l) => R && R.isMath(l)
      ? (({ w, asc, desc }) => ({ w, asc: Math.max(asc, z * 0.85), desc: Math.max(desc, z * 0.3) }))(R.mathMetrics(l, z))
      : { w: textWidth(l, z), asc: z * 0.85, desc: z * 0.3 });
    const w = Math.max(z * 0.5, ...ms.map((m) => m.w));
    const x1 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
    let yy = y;
    for (let i = 1; i < ms.length; i++) yy += Math.max(z * 1.25, ms[i - 1].desc + ms[i].asc + z * 0.1);
    return { x1, y1: y - ms[0].asc, x2: x1 + w, y2: yy + ms[ms.length - 1].desc };
  }

  /* ---------- 數值自動補單位 ----------
   * 10k → 10 kΩ（電阻）、2.2u → 2.2 μF（電容）、5.8meg → 5.8 MΩ
   * 已經寫了單位或其他文字（例如 W/L=10/1、SIN(...)）就不動 */
  function withUnit(c) {
    const v = String(c.value || '');
    const D = App.COMPONENTS[c.kind] || {};
    if (!D.unit || App.doc.style().autoUnit === false) return v;
    const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(meg|Meg|MEG|[fpnuμmkKMGT])?\s*$/.exec(v);
    if (!m) return v;
    let p = m[2] || '';
    if (/^meg$/i.test(p)) p = 'M';
    if (p === 'u') p = 'μ';
    if (p === 'K') p = 'k';
    return `${m[1]} ${p}${D.unit}`;
  }

  /* ---------- 元件標籤（名稱 / 數值）的位置 ---------- */
  function labels(c) {
    const D = App.COMPONENTS[c.kind] || {};
    const z = App.doc.style().labelSize;
    const fields = [];
    if (c.showName !== false && c.name) fields.push(['name', c.name]);
    if (c.showValue !== false && c.value) fields.push(['value', withUnit(c)]);
    if (!fields.length) return [];
    const b = compBox(c);
    const horiz = b.x2 - b.x1 > (b.y2 - b.y1) * 1.2;
    return fields.map(([f, text], i) => {
      const off = c[f + 'Off'];
      let x, y, a;
      if (off) { x = c.x + off.x; y = c.y + off.y; a = off.a || 'start'; }
      else if (D.nameInside && f === 'name') { x = c.x; y = c.y + z * 0.35; a = 'middle'; }
      else if (D.nameInside) { x = c.x; y = b.y2 + z * 1.1; a = 'middle'; }
      else if (horiz) { a = 'middle'; x = (b.x1 + b.x2) / 2; y = i === 0 ? b.y1 - 6 : b.y2 + z * 1.05; }
      else {
        a = 'start'; x = b.x2 + 5;
        y = (b.y1 + b.y2) / 2 + z * 0.35 + (fields.length === 2 ? (i === 0 ? -z * 0.6 : z * 0.6) : 0);
      }
      return { f, text, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, a, z, box: textBox(x, y, text, z, a) };
    });
  }

  /** 任何物件的外框（點選、框選、排列用） */
  function itemBox(it) {
    if (it.type === 'comp') return compBox(it);
    if (it.type === 'text') return textBox(it.x, it.y, it.text, it.size, it.anchor);
    if (it.type === 'rect') return { x1: it.x, y1: it.y, x2: it.x + it.w, y2: it.y + it.h };
    if (it.type === 'line') {
      const [a, b] = it.pts;
      return { x1: Math.min(a.x, b.x), y1: Math.min(a.y, b.y), x2: Math.max(a.x, b.x), y2: Math.max(a.y, b.y) };
    }
    if (it.pts) { // 導線
      const xs = it.pts.map((p) => p.x), ys = it.pts.map((p) => p.y);
      return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
    }
    return { x1: 0, y1: 0, x2: 0, y2: 0 };
  }

  /* ---------- 導線 ---------- */

  /** 建立「位置 → 端點方向」的索引，導線轉彎時用來決定先橫走或先直走 */
  function pinIndex(sheet) {
    const m = new Map();
    for (const it of sheet.items) if (it.type === 'comp')
      for (const p of pins(it)) {
        const k = key(p);
        if (!m.has(k)) m.set(k, []);
        m.get(k).push(p.d);
      }
    return m;
  }

  /** 決定兩點之間的轉角點。ph=true 代表上一段是水平線 */
  function elbow(a, b, ph, idx) {
    if (ph === true) return { x: a.x, y: b.y };
    if (ph === false) return { x: b.x, y: a.y };
    const dir = (p) => { const l = idx && idx.get(key(p)); return l ? l.find(Boolean) || '' : ''; };
    const da = dir(a), db = dir(b);
    if (da === 'v') return { x: a.x, y: b.y };
    if (db === 'v') return { x: b.x, y: a.y };
    if (da === 'h') return { x: b.x, y: a.y };
    if (db === 'h') return { x: a.x, y: b.y };
    return { x: b.x, y: a.y };
  }

  /** 去掉重複點和同一直線上的多餘點 */
  function clean(p) {
    const o = [];
    for (const q of p) {
      const l = o[o.length - 1];
      if (l && l.x === q.x && l.y === q.y) continue;
      o.push({ x: q.x, y: q.y });
    }
    for (let i = 1; i < o.length - 1;) {
      const a = o[i - 1], b = o[i], c = o[i + 1];
      if ((a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)) { o.splice(i, 1); if (i > 1) i--; }
      else i++;
    }
    return o;
  }

  /** 把一串點變成全部橫平豎直的折線 */
  function route(pts, idx) {
    const o = [];
    for (const b of pts) {
      const a = o[o.length - 1];
      if (a && a.x !== b.x && a.y !== b.y) {
        let ph;
        const z = o[o.length - 2];
        if (z) ph = z.y === a.y && z.x !== a.x ? true : z.x === a.x && z.y !== a.y ? false : undefined;
        o.push(elbow(a, b, ph, idx));
      }
      o.push({ x: b.x, y: b.y });
    }
    return clean(o);
  }

  /** 點 p 是否在線段 a-b 的中間（不含兩端） */
  function onSeg(p, a, b) {
    if (a.x === b.x && p.x === a.x) return p.y > Math.min(a.y, b.y) && p.y < Math.max(a.y, b.y);
    if (a.y === b.y && p.y === a.y) return p.x > Math.min(a.x, b.x) && p.x < Math.max(a.x, b.x);
    return false;
  }

  /** 找出要畫實心黑點的位置：三條以上的線（或端點）在同一點相接 */
  function junctions(sheet, routed, idx) {
    const cnt = new Map(), col = new Map();
    for (const [w, r] of routed) {
      if (r.length < 2) continue;
      for (const p of [r[0], r[r.length - 1]]) {
        const k = key(p);
        cnt.set(k, (cnt.get(k) || 0) + 1);
        if (!col.has(k)) col.set(k, w.color);
      }
    }
    for (const [k, l] of idx) cnt.set(k, (cnt.get(k) || 0) + l.length);
    const skip = new Set(sheet.items.filter((o) => o.type === 'comp' && (o.kind === 'term' || o.kind === 'dot')).map(key));
    const out = [];
    for (const [k, n] of cnt) {
      if (skip.has(k)) continue;
      const [x, y] = k.split(',').map(Number), p = { x, y };
      let m = n;
      for (const [w, r] of routed) {
        let hit = false;
        for (let i = 0; i < r.length - 1 && !hit; i++) if (onSeg(p, r[i], r[i + 1])) hit = true;
        for (let i = 1; i < r.length - 1 && !hit; i++) if (r[i].x === x && r[i].y === y) hit = true; // 落在別條線的轉角
        if (hit) { m += 2; if (!col.has(k)) col.set(k, w.color); }
      }
      if (m >= 3) out.push({ x, y, color: col.get(k) || '#111111' });
    }
    return out;
  }

  App.geo = { key, snap, clamp, esc, withUnit, tp, pins, compBox, textSegs, richSVG, textWidth, textBox, labels, itemBox,
    pinIndex, elbow, clean, route, onSeg, junctions };
})();
