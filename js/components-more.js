/* =====================================================================
 * components-more.js — 擴充元件庫（開關、類比方塊、邏輯閘、訊號流、
 *                      標註、特殊二極體、特殊電晶體、各種裝置）
 * 格式和 components.js 完全一樣；新增元件可以加在任一個檔案。
 * ===================================================================== */
(function () {
  const App = window.App;
  const C = App.COMPONENTS;

  /* 分類（取代 components.js 的分類順序） */
  App.CATEGORIES = [
    { id: 'transistor', name: '電晶體' },
    { id: 'passive', name: '被動元件' },
    { id: 'power', name: '電源符號與端點' },
    { id: 'source', name: '電源' },
    { id: 'switch', name: '開關' },
    { id: 'analog', name: '類比方塊' },
    { id: 'logic', name: '邏輯閘' },
    { id: 'signal', name: '訊號流' },
    { id: 'annot', name: '標註' },
    { id: 'diode', name: '二極體' },
    { id: 'special', name: '特殊電晶體' },
    { id: 'ext', name: '其他裝置' },
  ];
  // 舊元件換到新分類
  const move = { amp: 'analog', inv: 'logic', block2: 'analog', block4: 'analog', mixer: 'analog', opamp: 'analog', opamp_fd: 'analog',
    sw: 'switch', arrow: 'annot', battery: 'power', xfmr: 'ext', dot: 'power', term: 'power' };
  for (const [k, cat] of Object.entries(move)) if (C[k]) C[k].cat = cat;
  for (const d of Object.values(C)) if (d.cat === 'amp') d.cat = 'analog';
  if (C.idc) C.idc.name = '電流源（上）';

  /* ---------- 共用小工具 ---------- */
  const F = (d) => `<path d="${d}" fill="currentColor" stroke="none"/>`;
  const P = (d) => `<path d="${d}"/>`;
  const T = (x, y, s, size = 9, extra = '') =>
    `<text x="${x}" y="${y}" font-size="${size}" font-family="Arial, Helvetica, sans-serif" font-weight="bold" text-anchor="middle" fill="currentColor" stroke="none"${extra}>${s}</text>`;
  const GM = (x, y) => `<text x="${x}" y="${y}" font-size="9" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-style="italic" text-anchor="middle" fill="currentColor" stroke="none">g<tspan font-size="6.5" dy="2.5">m</tspan></text>`;
  const pin = (n, x, y) => ({ n, x, y });
  const OC = (x, y, r = 2.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff"/>`;     // 空心小圈
  const DOT = (x, y, r = 2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
  /** 垂直半圓線圈：從 (x,y0) 往下 n 圈，每圈高 2r，side=1 往右凸 */
  const bumpsV = (x, y0, n, r, side = 1) => { let s = ''; for (let i = 1; i <= n; i++) s += `A${r} ${r} 0 0 ${side} ${x} ${y0 + i * 2 * r}`; return s; };
  /** 水平半圓線圈：從 (x0,y) 往右 n 圈，up=1 往上凸 */
  const bumpsH = (x0, y, n, r, up = 1) => { let s = ''; for (let i = 1; i <= n; i++) s += `A${r} ${r} 0 0 ${up} ${x0 + i * 2 * r} ${y}`; return s; };
  /** 垂直「彈簧」線圈（有小迴圈） */
  function loopsV(y0, y1, n, w = 8) {
    const st = (y1 - y0) / n;
    let s = `M0 ${y0}`;
    for (let i = 0; i < n; i++) {
      const a = y0 + i * st, b = a + st;
      s += `C${w} ${a} ${w} ${b + 3} 0 ${b + 3}`;
      if (i < n - 1) s += `C${-w * 0.55} ${b + 3} ${-w * 0.55} ${b - 1} 0 ${b}`;
    }
    return s;
  }
  /**
   * 螺旋線圈（側面看的彈簧，每圈是一個完整的橢圓圈）
   * top：起點 y；turns：圈數（可帶 .5）；R：左右半寬；h：橢圓半高；pitch：每圈往下移多少
   * 回傳從 (0,top) 到線圈底部的路徑（不含開頭的 M）
   */
  function helixV(top, turns, R = 11, h = 6, pitch = 8) {
    const y0 = top + h, n = Math.round(turns * 48), end = turns * 2 * Math.PI;
    let s = '';
    for (let i = 1; i <= n; i++) {
      const t = (end * i) / n;
      const x = R * Math.sin(t), y = y0 + (pitch * t) / (2 * Math.PI) - h * Math.cos(t);
      s += `L${x.toFixed(2)} ${y.toFixed(2)}`;
    }
    return { d: s, bottom: y0 + pitch * turns + h * (Math.round(turns * 2) % 2 ? 1 : -1) };
  }
  /** 直立電感：上下引線（一般線寬）＋螺旋線圈（粗線） */
  function coil(turns, R, h, pitch, w = 2.6) {
    const top = -(pitch * turns + 2 * h) / 2;
    const c = helixV(top, turns, R, h, pitch);
    return P(`M0 -40V${top.toFixed(2)}M0 ${c.bottom.toFixed(2)}V40`) + `<path d="M0 ${top.toFixed(2)}${c.d}" stroke-width="${w}"/>`;
  }

  /** 箭頭（從 a 指向 b，實心箭頭頭） */
  function arr(x1, y1, x2, y2, head = 5) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const bx = x2 - ux * head * 1.6, by = y2 - uy * head * 1.6, f = (v) => +v.toFixed(2);
    return `<path d="M${x1} ${y1}L${f(bx)} ${f(by)}" stroke-width="2.2"/>` + F(`M${x2} ${y2}L${f(bx - uy * head * 0.75)} ${f(by + ux * head * 0.75)}L${f(bx + uy * head * 0.75)} ${f(by - ux * head * 0.75)}Z`);
  }
  const V2 = [pin('1', 0, -30), pin('2', 0, 30)];           // 直立兩腳（±30）
  const V4 = [pin('1', 0, -40), pin('2', 0, 40)];           // 直立兩腳（±40）
  const H4 = [pin('1', -40, 0), pin('2', 40, 0)];           // 水平兩腳（±40）
  const H3 = [pin('1', -30, 0), pin('2', 30, 0)];           // 水平兩腳（±30）
  const RES = 'M0 -40V-20L5 -17.5L-5 -12.5L5 -7.5L-5 -2.5L5 2.5L-5 7.5L5 12.5L-5 17.5L0 20V40';
  const DIO = 'M0 -30V-6M0 6V30M-7 -6H7L0 6Z';               // 二極體本體（不含橫槓）
  const OPS = 'M-20 -20V20L20 0Z';                           // 小三角形
  const OPSIN = 'M-40 -10H-20M-40 10H-20M-16 -10H-11M-16 10H-11M-13.5 7.5V12.5';
  const OPF = 'M-30 -35V35L35 0Z';                           // 大三角形
  const OPFIN = 'M-50 -20H-30M-50 20H-30M-25 -20H-19M-25 20H-19M-22 17V23';
  const OPIN = [pin('-', -50, -20), pin('+', -50, 20)];
  const OPSPINS = [pin('-', -40, -10), pin('+', -40, 10)];
  const GATE_IN2 = [pin('A', -40, -10), pin('B', -40, 10), pin('Y', 40, 0)];
  const GATE_IN3 = [pin('A', -40, -10), pin('B', -40, 0), pin('C', -40, 10), pin('Y', 40, 0)];
  const AND = 'M-16 -16H0A16 16 0 0 1 0 16H-16Z';
  const OR = 'M-18 -16Q-9 0 -18 16Q8 16 18 0Q8 -16 -18 -16Z';
  const MOSG = 'M-30 0H-10M-10 -12V12';                       // MOS 閘極
  const LEGS = 'M-4 -10H10V-30M-4 10H10V30';                  // MOS 汲極、源極腳
  const P3 = [pin('G', -30, 0), pin('D', 10, -30), pin('S', 10, 30)];
  const BOX = (w, h) => `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}"/>`;

  const ADD = {
    /* ---------- 被動元件 ---------- */
    ind_loop: { cat: 'passive', name: '電感（彈簧）', prefix: 'L', pins: V4, bb: [-6, -40, 9, 40], svg: P('M0 -40V-20' + loopsV(-20, 17, 4).slice(6) + 'V40'), spice: { order: ['1', '2'], dflt: '1n' } },
    ind_big: { cat: 'passive', name: '電感（大）', prefix: 'L', pins: V4, bb: [-7, -40, 11, 40], svg: P('M0 -40V-24' + loopsV(-24, 21, 5, 10).slice(6) + 'V40'), spice: { order: ['1', '2'], dflt: '1u' } },
    var_res: { cat: 'passive', name: '可變電阻', prefix: 'R', pins: V4, bb: [-12, -40, 13, 40], svg: P(RES) + arr(-12, 15, 12, -15) },
    pot: { cat: 'passive', name: '可調電阻（三端）', prefix: 'R', pins: [...V4, pin('W', 20, 0)], bb: [-6, -40, 20, 40], svg: P(RES) + arr(20, 0, 7, 0) },
    ldr: { cat: 'passive', name: '光敏電阻', prefix: 'R', pins: V4, bb: [-20, -40, 6, 40], svg: P(RES) + arr(-20, -18, -9, -9, 3) + arr(-20, -8, -9, 1, 3) },
    fuse: { cat: 'passive', name: '保險絲', prefix: 'F', pins: V2, bb: [-6, -30, 6, 30], svg: P('M0 -30V30') + '<rect x="-5" y="-14" width="10" height="28"/>' },
    var_cap: { cat: 'passive', name: '可變電容', prefix: 'C', pins: V2, bb: [-12, -30, 13, 30], svg: P('M0 -30V-3M-10 -3H10M-10 3H10M0 3V30') + arr(-12, 12, 12, -12) },
    mos_var: { cat: 'passive', name: 'MOS 可變電容', prefix: 'C', pins: [pin('1', -40, 0), pin('2', 40, 0), pin('B', 0, -30)], bb: [-40, -30, 40, 10],
      svg: P('M-40 0H-12M-12 -9V9M-6 -9V9M-6 0H6M6 -9V9M12 -9V9M12 0H40M0 0V-30') },
    var_ind: { cat: 'passive', name: '可變電感', prefix: 'L', pins: V4, bb: [-12, -40, 13, 40], svg: P('M0 -40V-20' + loopsV(-20, 17, 4).slice(6) + 'V40') + arr(-12, 16, 12, -16) },
    z: { cat: 'passive', name: '阻抗 Z', prefix: 'Z', pins: V2, bb: [-6, -30, 6, 30], svg: P('M0 -30V-15M0 15V30') + '<rect x="-6" y="-15" width="12" height="30"/>' },
    crystal: { cat: 'passive', name: '石英晶體', prefix: 'X', pins: V2, bb: [-10, -30, 10, 30], svg: P('M0 -30V-11M-10 -11H10M-10 11H10M0 11V30') + '<rect x="-7" y="-6" width="14" height="12"/>' },
    tline: { cat: 'passive', name: '傳輸線', prefix: 'T', pins: H4, bb: [-40, -9, 40, 9],
      svg: P('M-40 0H-24M-20 -8H18M-20 8H18M22 0H40M18 -8A4 8 0 0 1 18 8') + '<ellipse cx="-20" cy="0" rx="4" ry="8"/>' },

    /* ---------- 電源符號與端點 ---------- */
    vdd_rail: { cat: 'power', name: 'VDD 電源軌', label: 'V_{DD}', pins: [pin('1', -20, 20), pin('2', 0, 20), pin('3', 20, 20)], bb: [-28, -2, 28, 20],
      svg: '<path d="M-28 0H28" stroke-width="3.2"/>' + P('M-20 0V20M0 0V20M20 0V20') },
    noconn: { cat: 'power', name: '不連接 ×', pins: [pin('N', 0, 0)], bb: [-6, -6, 6, 6], svg: P('M-6 -6L6 6M6 -6L-6 6') },
    bias: { cat: 'power', name: '偏壓輸入', label: 'V_b', pins: [pin('B', 20, 0)], bb: [-5, -5, 20, 5], svg: P('M4 0H20') + DOT(0, 0, 4.5) },
    pin_io: { cat: 'power', name: '輸入輸出端', prefix: '', pins: [pin('P', 20, 0)], bb: [-5, -5, 20, 5], svg: P('M4 0H20') + OC(0, 0, 3.6) },

    /* ---------- 電源 ---------- */
    vsrc: { cat: 'source', name: '電壓源（±在外）', prefix: 'V', pins: [pin('+', 0, -40), pin('-', 0, 40)], bb: [-22, -40, 12, 40],
      svg: '<circle r="12"/>' + P('M0 -40V-12M0 12V40M-20 -16H-14M-17 -19V-13M-20 16H-14'), spice: { order: ['+', '-'], dflt: 'DC 1' } },
    idc_dn: { cat: 'source', name: '電流源（下）', prefix: 'I', pins: [pin('+', 0, -40), pin('-', 0, 40)], bb: [-12, -40, 12, 40],
      svg: '<circle r="12"/>' + P('M0 -40V-12M0 12V40M0 -7V2') + F('M0 8L-3.5 1.5H3.5Z'), spice: { order: ['+', '-'], dflt: 'DC 1m' } },
    vcvs: { cat: 'source', name: 'VCVS（E）', prefix: 'E', pins: [pin('+', 0, -40), pin('-', 0, 40)], bb: [-12, -40, 12, 40], svg: '<circle r="12"/>' + P('M0 -40V-12M0 12V40') + T(0, 3.5, 'E', 10) },
    vccs: { cat: 'source', name: 'VCCS（G）', prefix: 'G', pins: [pin('+', 0, -40), pin('-', 0, 40)], bb: [-12, -40, 12, 40], svg: '<circle r="12"/>' + P('M0 -40V-12M0 12V40') + T(0, 3.5, 'G', 10) },
    cccs: { cat: 'source', name: 'CCCS（F）', prefix: 'F', pins: [pin('+', 0, -40), pin('-', 0, 40)], bb: [-12, -40, 12, 40], svg: '<circle r="12"/>' + P('M0 -40V-12M0 12V40') + T(0, 3.5, 'F', 10) },
    ccvs: { cat: 'source', name: 'CCVS（H）', prefix: 'H', pins: [pin('+', 0, -40), pin('-', 0, 40)], bb: [-12, -40, 12, 40], svg: '<circle r="12"/>' + P('M0 -40V-12M0 12V40') + T(0, 3.5, 'H', 10) },
    noise_src: { cat: 'source', name: '雜訊源', prefix: 'V', pins: V4, bb: [-12, -40, 12, 40], svg: '<circle r="12"/>' + P('M0 -40V-12M0 12V40M-8 0L-5 -5L-2 5L1 -5L4 5L7 0') },
    ctrl_i: { cat: 'source', name: '受控電流源（四端）', prefix: 'G', pins: [pin('+', 0, -40), pin('-', 0, 40), pin('C+', -30, 0), pin('C-', 30, 0)], bb: [-30, -40, 30, 40],
      svg: '<circle r="12"/>' + P('M0 -40V-12M0 12V40M-30 0H-12M12 0H30M0 -7V2') + F('M0 8L-3.5 1.5H3.5Z') },
    solar: { cat: 'source', name: '太陽能電池', prefix: 'V', pins: [pin('+', 0, -30), pin('-', 0, 30)], bb: [-22, -30, 14, 30],
      svg: P('M0 -30V-3M-10 -3H10M0 3V30M8 -12H14M11 -15V-9') + '<path d="M-5 3H5" stroke-width="3"/>' + arr(-22, -18, -12, -8, 3) + arr(-22, -6, -12, 4, 3) },
    thermo: { cat: 'source', name: '熱電偶', prefix: 'TC', pins: V2, bb: [-4, -30, 10, 30], svg: P('M0 -30V-10L8 0L0 10V30') + DOT(8, 0, 2.5) + P('M3 -20H9M6 -23V-17') },
    mic: { cat: 'source', name: '麥克風', prefix: 'MIC', pins: [pin('+', -30, -10), pin('-', -30, 10)], bb: [-30, -14, 8, 14],
      svg: P('M-30 -10H-6M-30 10H-6M-6 -14V14M-6 -12A12 12 0 0 1 -6 12') },
    ammeter: { cat: 'source', name: '電流表', prefix: 'AM', pins: V2, bb: [-12, -30, 12, 30], svg: '<circle r="12"/>' + P('M0 -30V-12M0 12V30') + T(0, 3.5, 'A', 11) },
    voltmeter: { cat: 'source', name: '電壓表', prefix: 'VM', pins: V2, bb: [-12, -30, 12, 30], svg: '<circle r="12"/>' + P('M0 -30V-12M0 12V30') + T(0, 3.5, 'V', 11) },

    /* ---------- 開關 ---------- */
    sw_open: { cat: 'switch', name: '開關（開）', prefix: 'S', pins: H3, bb: [-30, -12, 30, 3], svg: P('M-30 0H-12M12 0H30M-8 -1.5L10 -11') + OC(-10, 0) + OC(10, 0) },
    sw_closed: { cat: 'switch', name: '開關（閉）', prefix: 'S', pins: H3, bb: [-30, -6, 30, 3], svg: P('M-30 0H-12M12 0H30M-8 -1.5L10 -3') + OC(-10, 0) + OC(10, 0) },
    sw_ctrl: { cat: 'switch', name: '受控開關', prefix: 'S', pins: [pin('1', 0, -30), pin('2', 0, 30), pin('C', -30, 0)], bb: [-30, -30, 4, 30],
      svg: P('M0 -30V-12M0 12V30M-1.5 8L-12 -8M-30 0H-7') + OC(0, -10) + OC(0, 10) },
    sw_s: { cat: 'switch', name: '電壓控制開關', prefix: 'S', pins: [...H3, pin('C+', -30, 20), pin('C-', 30, 20)], bb: [-30, -12, 30, 26],
      svg: P('M-30 0H-12M12 0H30M-8 -1.5L10 -11M-30 20H-14M14 20H30') + OC(-10, 0) + OC(10, 0) + '<path d="M0 -5V14" stroke-dasharray="2 2"/>' + '<rect x="-14" y="14" width="28" height="12"/>' + T(-6, 23, '+', 8) + T(6, 23, '−', 8) },
    chopper: { cat: 'switch', name: '截波器', prefix: 'S', pins: [pin('1', -20, -10), pin('2', -20, 10), pin('3', 20, -10), pin('4', 20, 10)], bb: [-20, -22, 20, 22],
      svg: '<rect x="-8" y="-20" width="16" height="40"/>' + P('M-8 -20L8 20M8 -20L-8 20M-20 -10H-8M-20 10H-8M8 -10H20M8 10H20') },
    sw_simple: { cat: 'switch', name: '開關（簡化）', prefix: 'S', pins: H3, bb: [-30, -10, 30, 2], svg: P('M-30 0H-10L6 -9M10 0H30') },
    spdt: { cat: 'switch', name: '單刀雙擲', prefix: 'S', pins: [pin('C', -30, 0), pin('A', 30, -10), pin('B', 30, 10)], bb: [-30, -13, 30, 13],
      svg: P('M-30 0H-12M12 -10H30M12 10H30M-8 -1L8.5 -8') + OC(-10, 0) + OC(10, -10) + OC(10, 10) },

    /* ---------- 類比方塊 ---------- */
    opamp_s: { cat: 'analog', name: '運算放大器（小）', prefix: 'OP', pins: [...OPSPINS, pin('OUT', 40, 0)], bb: [-40, -20, 40, 20],
      svg: P(OPS + OPSIN + 'M20 0H40'), spice: { order: ['+', '-', 'OUT'], dflt: 'OPAMP' } },
    fd_s: { cat: 'analog', name: '全差動（小）', prefix: 'OP', pins: [...OPSPINS, pin('OUTP', 40, -10), pin('OUTN', 40, 10)], bb: [-40, -20, 40, 20],
      svg: P(OPS + OPSIN + 'M0 -10H40M0 10H40') },
    fd_cmfb: { cat: 'analog', name: '全差動（CMFB 腳）', prefix: 'OP', pins: [...OPIN, pin('OUTP', 60, -10), pin('OUTN', 60, 10), pin('CM', 0, -40), pin('VCM', 10, -40)], bb: [-50, -40, 60, 35],
      svg: P(OPF + OPFIN + 'M20 -8.6H60M20 8.6H60M0 -40V-18.8M10 -40V-13.5') },
    en_amp: { cat: 'analog', name: '放大器（致能腳）', prefix: 'OP', pins: [...OPIN, pin('OUT', 60, 0), pin('EN', 0, 40)], bb: [-50, -35, 60, 40],
      svg: P(OPF + OPFIN + 'M35 0H60M0 40V18.8') },
    bias_amp: { cat: 'analog', name: '放大器（偏壓腳）', prefix: 'OP', pins: [...OPIN, pin('OUT', 60, 0), pin('B', -10, 40)], bb: [-50, -35, 60, 40],
      svg: P(OPF + OPFIN + 'M35 0H60M-10 40V24.2') },
    s2d: { cat: 'analog', name: '單端轉差動', prefix: 'A', pins: [pin('IN', -50, 0), pin('OUTP', 60, -10), pin('OUTN', 60, 10)], bb: [-50, -35, 60, 35],
      svg: P(OPF + 'M-50 0H-30M20 -8.6H60M20 8.6H60M23 -15H29M26 -18V-12M23 15H29') },
    vid_amp: { cat: 'analog', name: '全差動（電源腳）', prefix: 'OP', pins: [...OPIN, pin('OUTP', 60, -10), pin('OUTN', 60, 10), pin('V+', 0, -40), pin('V-', 0, 40)], bb: [-50, -40, 60, 40],
      svg: P(OPF + OPFIN + 'M20 -8.6H60M20 8.6H60M0 -40V-18.8M0 40V18.8') },
    line_drv: { cat: 'analog', name: '線路驅動器', prefix: 'U', pins: [pin('IN', -40, 0), pin('OUT', 40, 0)], bb: [-40, -20, 40, 20],
      svg: P('M-20 -20V20L16 0ZM-40 0H-20M24 0H40') + '<circle cx="20" r="4"/>' },
    gm: { cat: 'analog', name: 'gm 轉導', prefix: 'G', pins: H4, bb: [-40, -24, 40, 24], svg: P('M-20 -24L20 -14V14L-20 24ZM-40 0H-20M20 0H40') + GM(-2, 3) },
    gm_diff: { cat: 'analog', name: 'gm（差動輸入）', prefix: 'G', pins: [pin('+', -40, -10), pin('-', -40, 10), pin('OUT', 40, 0)], bb: [-40, -24, 40, 24],
      svg: P('M-20 -24L20 -14V14L-20 24ZM-40 -10H-20M-40 10H-20M20 0H40M-17 -10H-12M-14.5 -12.5V-7.5M-17 10H-12') + GM(2, 3) },
    gm_fd: { cat: 'analog', name: 'gm（全差動）', prefix: 'G', pins: [pin('+', -40, -10), pin('-', -40, 10), pin('OUTN', 40, -10), pin('OUTP', 40, 10)], bb: [-40, -24, 40, 24],
      svg: P('M-20 -24L20 -14V14L-20 24ZM-40 -10H-20M-40 10H-20M20 -10H40M20 10H40M-17 -10H-12M-14.5 -12.5V-7.5M-17 10H-12M12 -10H17M12 10H17M14.5 7.5V12.5') + GM(0, 3) },
    comp: { cat: 'analog', name: '比較器', prefix: 'U', pins: [...OPSPINS, pin('OUT', 40, 0)], bb: [-40, -20, 40, 20], svg: P(OPS + OPSIN + 'M20 0H40M-6 5H-1V-4H5') },
    fd_comp: { cat: 'analog', name: '全差動比較器', prefix: 'U', pins: [...OPSPINS, pin('OUTP', 40, -10), pin('OUTN', 40, 10)], bb: [-40, -20, 40, 20], svg: P(OPS + OPSIN + 'M0 -10H40M0 10H40M-6 5H-1V-4H5') },
    adc: { cat: 'analog', name: 'ADC', prefix: 'U', pins: H4, bb: [-40, -12, 40, 12], svg: P('M-40 0H-24M24 0H40M-24 0L-14 -12H24V12H-14Z') + T(2, 3, 'ADC', 8) },
    dac: { cat: 'analog', name: 'DAC', prefix: 'U', pins: H4, bb: [-40, -12, 40, 12], svg: P('M-40 0H-24M24 0H40M-24 -12H14L24 0L14 12H-24Z') + T(-2, 3, 'DAC', 8) },
    adc_diff: { cat: 'analog', name: 'ADC（差動）', prefix: 'U', pins: [pin('+', -40, -10), pin('-', -40, 10), pin('OUT', 40, 0)], bb: [-40, -14, 40, 14],
      svg: P('M-40 -10H-20M-40 10H-20M24 0H40M-26 0L-16 -14H24V14H-16Z') + T(4, 3, 'ADC', 8) },
    dac_diff: { cat: 'analog', name: 'DAC（差動）', prefix: 'U', pins: [pin('IN', -40, 0), pin('+', 40, -10), pin('-', 40, 10)], bb: [-40, -14, 40, 14],
      svg: P('M-40 0H-24M20 -10H40M20 10H40M-24 -14H16L26 0L16 14H-24Z') + T(-4, 3, 'DAC', 8) },
    twoport: { cat: 'analog', name: '雙埠網路', prefix: 'N', nameInside: true, pins: [pin('1', -40, -10), pin('1\'', -40, 10), pin('2', 40, -10), pin('2\'', 40, 10)], bb: [-40, -18, 40, 18],
      svg: '<rect x="-18" y="-18" width="36" height="36"/>' + P('M-40 -10H-18M-40 10H-18M18 -10H40M18 10H40') },

    /* ---------- 邏輯閘 ---------- */
    buf: { cat: 'logic', name: '緩衝器', prefix: 'U', pins: [pin('A', -40, 0), pin('Y', 40, 0)], bb: [-40, -14, 40, 14], svg: P('M-16 -14V14L12 0ZM-40 0H-16M12 0H40') },
    and2: { cat: 'logic', name: 'AND', prefix: 'U', pins: GATE_IN2, bb: [-40, -16, 40, 16], svg: P(AND + 'M-40 -10H-16M-40 10H-16M16 0H40') },
    or2: { cat: 'logic', name: 'OR', prefix: 'U', pins: GATE_IN2, bb: [-40, -16, 40, 16], svg: P(OR + 'M-40 -10H-14M-40 10H-14M18 0H40') },
    nand2: { cat: 'logic', name: 'NAND', prefix: 'U', pins: GATE_IN2, bb: [-40, -16, 40, 16], svg: P(AND + 'M-40 -10H-16M-40 10H-16M24 0H40') + '<circle cx="20" r="4"/>' },
    nor2: { cat: 'logic', name: 'NOR', prefix: 'U', pins: GATE_IN2, bb: [-40, -16, 40, 16], svg: P(OR + 'M-40 -10H-14M-40 10H-14M26 0H40') + '<circle cx="22" r="4"/>' },
    xor2: { cat: 'logic', name: 'XOR', prefix: 'U', pins: GATE_IN2, bb: [-40, -16, 40, 16], svg: P(OR + 'M-24 -16Q-15 0 -24 16M-40 -10H-20M-40 10H-20M18 0H40') },
    xnor2: { cat: 'logic', name: 'XNOR', prefix: 'U', pins: GATE_IN2, bb: [-40, -16, 40, 16], svg: P(OR + 'M-24 -16Q-15 0 -24 16M-40 -10H-20M-40 10H-20M26 0H40') + '<circle cx="22" r="4"/>' },
    and3: { cat: 'logic', name: 'AND（三輸入）', prefix: 'U', pins: GATE_IN3, bb: [-40, -16, 40, 16], svg: P(AND + 'M-40 -10H-16M-40 0H-16M-40 10H-16M16 0H40') },
    nand3: { cat: 'logic', name: 'NAND（三輸入）', prefix: 'U', pins: GATE_IN3, bb: [-40, -16, 40, 16], svg: P(AND + 'M-40 -10H-16M-40 0H-16M-40 10H-16M24 0H40') + '<circle cx="20" r="4"/>' },
    or3: { cat: 'logic', name: 'OR（三輸入）', prefix: 'U', pins: GATE_IN3, bb: [-40, -16, 40, 16], svg: P(OR + 'M-40 -10H-14M-40 0H-12M-40 10H-14M18 0H40') },
    nor3: { cat: 'logic', name: 'NOR（三輸入）', prefix: 'U', pins: GATE_IN3, bb: [-40, -16, 40, 16], svg: P(OR + 'M-40 -10H-14M-40 0H-12M-40 10H-14M26 0H40') + '<circle cx="22" r="4"/>' },
    dff: { cat: 'logic', name: 'D 正反器', prefix: 'FF', pins: [pin('D', -40, -10), pin('CK', -40, 10), pin('Q', 40, -10), pin('QB', 40, 10)], bb: [-40, -22, 40, 22],
      svg: '<rect x="-20" y="-22" width="40" height="44"/>' + P('M-40 -10H-20M-40 10H-20M20 -10H40M20 10H40M-20 5L-14 10L-20 15') + T(-13, -7, 'D', 8) + T(-6, 13, 'CK', 7) + T(13, -7, 'Q', 8) + T(13, 13, 'Q', 8) + P('M10 4.5H16') },
    dff_r: { cat: 'logic', name: 'D 正反器（重置）', prefix: 'FF', pins: [pin('D', -40, -10), pin('CK', -40, 10), pin('Q', 40, -10), pin('QB', 40, 10), pin('RST', 0, 40)], bb: [-40, -22, 40, 40],
      svg: '<rect x="-20" y="-22" width="40" height="44"/>' + P('M-40 -10H-20M-40 10H-20M20 -10H40M20 10H40M0 22V40M-20 5L-14 10L-20 15') + T(-13, -7, 'D', 8) + T(-6, 13, 'CK', 7) + T(13, -7, 'Q', 8) + T(13, 13, 'Q', 8) + P('M10 4.5H16') + T(0, 19, 'RST', 6) },
    dfq: { cat: 'logic', name: 'D 正反器（單輸出）', prefix: 'FF', pins: [pin('D', -40, -10), pin('CK', -40, 10), pin('Q', 40, -10)], bb: [-40, -22, 40, 22],
      svg: '<rect x="-20" y="-22" width="40" height="44"/>' + P('M-40 -10H-20M-40 10H-20M20 -10H40M-20 5L-14 10L-20 15') + T(-13, -7, 'D', 8) + T(-6, 13, 'CK', 7) + T(13, -7, 'Q', 8) },
    delay: { cat: 'logic', name: '延遲單元', prefix: 'DL', pins: H4, bb: [-40, -9, 40, 9], svg: '<rect x="-20" y="-9" width="40" height="18"/>' + P('M-40 0H-20M20 0H40') + T(0, 3.5, 'ΔT', 9, ' font-style="italic"') },

    /* ---------- 訊號流 ---------- */
    sum: { cat: 'signal', name: '加法器', pins: [pin('A', -30, 0), pin('Y', 30, 0), pin('B', 0, 30)], bb: [-30, -12, 30, 30], svg: '<circle r="12"/>' + P('M-30 0H-12M12 0H30M0 12V30M-7 0H7M0 -7V7') },
    mult: { cat: 'signal', name: '乘法器', pins: [pin('A', -30, 0), pin('Y', 30, 0), pin('B', 0, 30)], bb: [-30, -12, 30, 30], svg: '<circle r="12"/>' + P('M-30 0H-12M12 0H30M0 12V30M-5.5 -5.5L5.5 5.5M5.5 -5.5L-5.5 5.5') },
    integ: { cat: 'signal', name: '積分 1/s', pins: H4, bb: [-40, -16, 40, 16], svg: BOX(32, 32) + P('M-40 0H-16M16 0H40M-6 0H6') + T(0, -4, '1', 9) + T(0, 11, 's', 9, ' font-style="italic"') },
    zinv: { cat: 'signal', name: '延遲 z⁻¹', pins: H4, bb: [-40, -11, 40, 11], svg: BOX(32, 22) + P('M-40 0H-16M16 0H40') + `<text x="-2" y="4" font-size="10" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-style="italic" text-anchor="middle" fill="currentColor" stroke="none">z<tspan font-size="7" dy="-4">−1</tspan></text>` },
    dtint: { cat: 'signal', name: '離散積分', pins: H4, bb: [-40, -16, 40, 16], svg: BOX(44, 32) + P('M-40 0H-22M22 0H40M-14 0H14') + `<text x="0" y="-4" font-size="8" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-style="italic" text-anchor="middle" fill="currentColor" stroke="none">z<tspan font-size="6" dy="-3">−1</tspan></text><text x="0" y="11" font-size="8" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-style="italic" text-anchor="middle" fill="currentColor" stroke="none">1−z<tspan font-size="6" dy="-3">−1</tspan></text>` },
    quant: { cat: 'signal', name: '量化器', pins: H4, bb: [-40, -16, 40, 16], svg: BOX(32, 32) + P('M-40 0H-16M16 0H40M-10 10H-5V4H0V-2H5V-8H10') },

    /* ---------- 標註（沒有端點） ---------- */
    an_arrow: { cat: 'annot', name: '箭頭', pins: [], bb: [-30, -5, 30, 5], svg: arr(-30, 0, 30, 0, 4) },
    an_line: { cat: 'annot', name: '線', pins: [], bb: [-30, -2, 30, 2], svg: P('M-30 0H30') },
    an_poly: { cat: 'annot', name: '折線', pins: [], bb: [-20, -20, 20, 20], svg: P('M-20 20V-20H20') },
    an_rect: { cat: 'annot', name: '矩形', pins: [], bb: [-30, -20, 30, 20], svg: '<rect x="-30" y="-20" width="60" height="40"/>' },
    an_circle: { cat: 'annot', name: '圓', pins: [], bb: [-20, -20, 20, 20], svg: '<circle r="20"/>' },
    an_arc: { cat: 'annot', name: '弧', pins: [], bb: [-25, -12, 25, 2], svg: P('M-25 0Q0 -24 25 0') },
    an_vmark: { cat: 'annot', name: '電壓標記 + V −', prefix: 'V', nameInside: true, pins: [], bb: [-8, -24, 8, 24], svg: P('M-4 -20H4M0 -24V-16M-4 20H4') },
    an_plus: { cat: 'annot', name: '＋ 號', pins: [], bb: [-6, -6, 6, 6], svg: P('M-6 0H6M0 -6V6') },
    an_minus: { cat: 'annot', name: '－ 號', pins: [], bb: [-6, -2, 6, 2], svg: P('M-6 0H6') },
    an_dots: { cat: 'annot', name: '省略號 …', pins: [], bb: [-14, -3, 14, 3], svg: DOT(-10, 0, 2.2) + DOT(0, 0, 2.2) + DOT(10, 0, 2.2) },

    /* ---------- 二極體 ---------- */
    tl431: { cat: 'diode', name: 'TL431（可調穩壓）', prefix: 'U', pins: [pin('K', 0, -30), pin('A', 0, 30), pin('REF', -30, 0)], bb: [-30, -30, 10, 30],
      svg: P('M0 -30V-6M0 6V30M-7 6H7L0 -6ZM-9 -9L-7 -6H7L9 -3M-30 0H-4') },
    photo_d: { cat: 'diode', name: '光二極體', prefix: 'D', pins: [pin('A', 0, -30), pin('K', 0, 30)], bb: [-7, -30, 20, 30], svg: P(DIO + 'M-7 6H7') + arr(20, -14, 10, -4, 3) + arr(20, -4, 10, 6, 3) },
    varactor: { cat: 'diode', name: '變容二極體', prefix: 'D', pins: [pin('A', 0, -30), pin('K', 0, 30)], bb: [-7, -30, 7, 30], svg: P('M0 -30V-8M0 10V30M-7 -8H7L0 4ZM-7 4H7M-7 10H7') },
    crd: { cat: 'diode', name: '定電流二極體', prefix: 'D', pins: [pin('A', 0, -30), pin('K', 0, 30)], bb: [-8, -30, 8, 30], svg: P('M0 -30V-4M0 6V30M-8 -4H8') + F('M-8 -2A8 8 0 0 0 8 -2Z') },
    schottky: { cat: 'diode', name: '蕭特基二極體', prefix: 'D', pins: [pin('A', 0, -30), pin('K', 0, 30)], bb: [-10, -30, 10, 30], svg: P(DIO + 'M-10 3V6H10V9M-10 3H-7M10 9H7') },
    shockley: { cat: 'diode', name: '肖克利二極體', prefix: 'D', pins: [pin('A', 0, -30), pin('K', 0, 30)], bb: [-7, -30, 10, 30], svg: P(DIO + 'M-7 6H7V10') },
    scr: { cat: 'diode', name: 'SCR 閘流體', prefix: 'D', pins: [pin('A', 0, -30), pin('K', 0, 30), pin('G', 20, 20)], bb: [-7, -30, 20, 30], svg: P(DIO + 'M-7 6H7M5 7L20 20') },
    put: { cat: 'diode', name: 'PUT', prefix: 'D', pins: [pin('A', 0, -30), pin('K', 0, 30), pin('G', 20, -20)], bb: [-7, -30, 20, 30], svg: P(DIO + 'M-7 6H7M5 -5L20 -20') },

    /* ---------- 特殊電晶體 ---------- */
    njfet: { cat: 'special', name: 'N-JFET', prefix: 'J', pins: P3, bb: [-30, -30, 11, 30], svg: P('M0 -14V14M0 -10H10V-30M0 10H10V30') + arr(-30, 0, 0, 0, 3.5), spice: { order: ['D', 'G', 'S'], dflt: 'NJF' } },
    pjfet: { cat: 'special', name: 'P-JFET', prefix: 'J', pins: P3, bb: [-30, -30, 11, 30], svg: P('M0 -14V14M0 -10H10V-30M0 10H10V30M-30 0H-12') + F('M-14 0L-6 -3.5V3.5Z') + P('M-7 0H0'), spice: { order: ['D', 'G', 'S'], dflt: 'PJF' } },
    ujt: { cat: 'special', name: 'UJT', prefix: 'Q', pins: [pin('E', -30, 10), pin('B2', 10, -30), pin('B1', 10, 30)], bb: [-30, -30, 11, 30], svg: P('M0 -14V14M0 -10H10V-30M0 10H10V30') + arr(-30, 10, -1, 2, 3.5) },
    photo_q: { cat: 'special', name: '光電晶體', prefix: 'Q', pins: [pin('B', -30, 0), pin('C', 10, -30), pin('E', 10, 30)], bb: [-30, -30, 11, 30],
      svg: P('M-30 0H-6M-6 -11V11M-6 -5L10 -15V-30M-6 5L10 15V30') + F('M7.6 13.5L0.9 12.8L4.1 7.8Z') + arr(-26, -24, -14, -12, 3) + arr(-18, -28, -6, -16, 3) },
    sch_npn: { cat: 'special', name: '蕭特基 NPN', prefix: 'Q', pins: [pin('B', -30, 0), pin('C', 10, -30), pin('E', 10, 30)], bb: [-30, -30, 11, 30],
      svg: P('M-30 0H-6M-6 -11V11M-6 -11H-2V-8M-6 11H-10V8M-6 -5L10 -15V-30M-6 5L10 15V30') + F('M7.6 13.5L0.9 12.8L4.1 7.8Z') },
    igbt: { cat: 'special', name: 'IGBT', prefix: 'Q', pins: [pin('G', -30, 0), pin('C', 10, -30), pin('E', 10, 30)], bb: [-30, -30, 11, 30],
      svg: P('M-30 0H-10M-10 -12V12M-4 -14V14M-4 -7L10 -16V-30M-4 7L10 16V30') + F('M8 14.7L0.9 13.4L4.3 8.3Z') },
    mesfet: { cat: 'special', name: 'MESFET', prefix: 'Z', pins: P3, bb: [-30, -30, 11, 30], svg: P('M-30 0H0M0 -14V14M0 -10H10V-30M0 10H10V30') },
    dnmos: { cat: 'special', name: '空乏型 NMOS', prefix: 'M', pins: P3, bb: [-30, -30, 11, 30], svg: P(MOSG + LEGS) + '<rect x="-5.5" y="-14" width="3" height="28" fill="currentColor" stroke="none"/>' + F('M9 10L2 6.8V13.2Z') },
    dpmos: { cat: 'special', name: '空乏型 PMOS', prefix: 'M', pins: [pin('G', -30, 0), pin('S', 10, -30), pin('D', 10, 30)], bb: [-30, -30, 11, 30], svg: P(MOSG + LEGS) + '<rect x="-5.5" y="-14" width="3" height="28" fill="currentColor" stroke="none"/>' + F('M-3 -10L4 -13.2V-6.8Z') },
    ndmos: { cat: 'special', name: '功率 NMOS（DMOS）', prefix: 'M', pins: P3, bb: [-30, -30, 11, 30], svg: P(MOSG + LEGS + 'M-4 -15V-7M-4 -4V4M-4 7V15M-4 0H10V10') + F('M-3 0L4 -3.2V3.2Z') },

    /* ---------- 其他裝置 ---------- */
    tcoil: { cat: 'ext', name: 'T 線圈', prefix: 'L', pins: [pin('1', -40, 0), pin('2', 40, 0), pin('C', 0, 20)], bb: [-40, -26, 40, 20],
      svg: P('M-40 0H-26' + bumpsH(-26, 0, 3, 4) + 'H6' + bumpsH(2, 0, 3, 4) + 'M26 0H40M0 0V20M-32 0V-18H-4M4 -18H32V0M-4 -25V-11M4 -25V-11') + DOT(0, 0, 2) },
    ct_coil: { cat: 'ext', name: '中心抽頭線圈', prefix: 'L', pins: [pin('1', -40, 0), pin('2', 40, 0), pin('C', 0, 20)], bb: [-40, -9, 40, 20],
      svg: P('M-40 0H-26' + bumpsH(-26, 0, 3, 4) + 'H6' + bumpsH(2, 0, 3, 4) + 'M26 0H40M0 0V20') + DOT(0, 0, 2) },
    xfmr_h: { cat: 'ext', name: '變壓器（橫）', prefix: 'T', pins: [pin('P1', -30, -10), pin('P2', 30, -10), pin('S1', -30, 10), pin('S2', 30, 10)], bb: [-30, -20, 30, 20],
      svg: P('M-30 -10H-20' + bumpsH(-20, -10, 4, 5, 1) + 'H30M-30 10H-20' + bumpsH(-20, 10, 4, 5, 0) + 'H30') + DOT(24, -17) + DOT(24, 17) },
    ct_xfmr: { cat: 'ext', name: '中心抽頭變壓器', prefix: 'T', pins: [pin('P1', -20, -40), pin('P2', -20, 40), pin('S1', 20, -40), pin('S2', 20, 40), pin('CT', 30, 0)], bb: [-26, -40, 30, 40],
      svg: P('M-20 -40V-24' + bumpsV(-20, -24, 4, 6, 1) + 'V40M20 -40V-24' + bumpsV(20, -24, 4, 6, 0) + 'V40M-3 -24V24M3 -24V24M20 0H30') + DOT(-26, -30) + DOT(26, -30) },
    relay: { cat: 'ext', name: '繼電器', prefix: 'K', pins: [pin('1', -20, -30), pin('2', -20, 30), pin('COM', 40, 20), pin('NO', 40, -10)], bb: [-24, -30, 40, 30],
      svg: P('M-20 -30V-16' + bumpsV(-20, -16, 4, 4, 1) + 'V30M40 20H22M40 -10H22M18 18L10 -4') + '<path d="M-12 0H12" stroke-dasharray="2 2"/>' + OC(20, 20) + OC(20, -10) },
    speaker: { cat: 'ext', name: '喇叭', prefix: 'SP', pins: V2, bb: [-6, -30, 16, 30], svg: '<rect x="-6" y="-10" width="12" height="20"/>' + P('M0 -30V-10M0 10V30M6 -10L16 -20V20L6 10') },
    motor: { cat: 'ext', name: '馬達', prefix: 'M', pins: V2, bb: [-12, -30, 12, 30], svg: '<circle r="12"/>' + P('M0 -30V-12M0 12V30') + T(0, 3.5, 'M', 11) },
    buzzer: { cat: 'ext', name: '蜂鳴器', prefix: 'BZ', pins: V2, bb: [-11, -30, 11, 30], svg: P('M0 -30V-6M-11 -6H11M-11 6A11 11 0 0 1 11 6ZM0 6V30') },
    antenna: { cat: 'ext', name: '天線', prefix: 'ANT', pins: [pin('A', 0, 30)], bb: [-11, -20, 11, 30], svg: P('M0 30V-6M-11 -20L0 -6L11 -20H-11') },
    reg78: { cat: 'ext', name: '穩壓 IC（78xx）', prefix: 'U', pins: [pin('IN', -40, 0), pin('OUT', 40, 0), pin('GND', 0, 30)], bb: [-40, -11, 40, 30],
      svg: '<rect x="-20" y="-11" width="40" height="22"/>' + P('M-40 0H-20M20 0H40M0 11V30') + T(0, 3.5, 'REG', 9) },
    vref: { cat: 'ext', name: '參考電壓 IC', prefix: 'U', pins: H4, bb: [-40, -11, 40, 11], svg: '<rect x="-20" y="-11" width="40" height="22"/>' + P('M-40 0H-20M20 0H40') + T(0, 3.5, 'REF', 9) },
  };

  Object.assign(C, ADD);

  /* =====================================================================
   * 形狀校正：電晶體、電阻、電容、電感統一成「扁寬」比例
   *   MOS：閘極板與通道離得較遠、通道較長、汲極源極的橫腳較長
   *   BJT：基極豎線較長、斜腳較長
   *   電阻：鋸齒短而寬；電容：極板較寬；電感：彈簧狀線圈
   * 端點位置完全不變，所以舊的圖打開後線不會斷。
   * 這些元件在所有風格（含 Razavi）都用同一個形狀。
   * ===================================================================== */
  const TP = (d, w = 3) => `<path d="${d}" stroke-width="${w}"/>`;   // 粗線（閘極板、通道、電容極板）
  const MG = 'M-30 0H-21.5';                               // 閘極引線
  const GP = TP('M-20 -9V9');                              // 閘極板（比通道短、粗）
  const CH = TP('M-13 -14V14');                            // 通道（短、粗）
  const ML = 'M-13 -10H10V-30M-13 10H10V30';               // 汲極、源極橫腳
  const NARR = 'M10 10L-1 4.5V15.5Z';                      // NMOS 源極箭頭（向外，加大）
  const PARR = 'M-12 -10L-1 -15.5V-4.5Z';                  // PMOS 源極箭頭（向內，加大）
  const BJ = 'M-30 0H-17.5M-16 -7L10 -18V-30M-16 7L10 18V30';    // BJT 引線（基極豎板另外用粗線畫）
  const BB3 = '<path d="M-16 -16V16" stroke-width="3"/>';              // BJT 基極豎板（短、粗，跟 MOS 一樣）
  const NPNA = 'M7.9 17.1L-4.15 17.4L-0.25 8.2Z';
  const PNPA = 'M-9.5 -9.75L2.6 -9.4L-1.3 -18.6Z';
  // 電阻：三個鋸齒、比較扁；引線一般線寬、鋸齒粗線
  const RESZ = '<path d="M0 -15L7 -12.5L-7 -7.5L7 -2.5L-7 2.5L7 7.5L-7 12.5L0 15" stroke-width="2.6"/>';
  const RESL = 'M0 -40V-15M0 15V40';
  const TPB = (d, w = 3) => `<path d="${d}" stroke-width="${w}" stroke-linecap="butt"/>`;   // 粗線、直角端點（電容極板）
  const CAP = P('M0 -30V-3.5M0 3.5V30') + TPB('M-10 -3.5H10M-10 3.5H10');
  const UPA = '<path d="M0 6V0" stroke-width="2.2"/>' + F('M0 -8L-5 1H5Z');   // 圓裡向上的箭頭（短）
  const DNA = '<path d="M0 -6V0" stroke-width="2.2"/>' + F('M0 8L-5 -1H5Z');   // 圓裡向下的箭頭（短）
  const VCC = P('M0 20V-2') + F('M0 -12L-5.5 0H5.5Z');                            // 箭頭電源（一般線寬）
  const SHAPE = {
    nmos: P(MG + ML) + GP + CH + F(NARR),
    pmos: P(MG + ML) + GP + CH + F(PARR),
    nmos4: P(MG + ML + 'M-13 0H20') + GP + CH + F('M-11 0L0 -5.5V5.5Z'),
    pmos4: P(MG + ML + 'M-13 0H20') + GP + CH + F('M11 0L0 -5.5V5.5Z'),
    nmos_s: P(MG + ML) + GP + CH,
    pmos_o: P('M-30 0H-25' + ML) + GP + CH + '<circle cx="-22.8" r="2.4"/>',
    dnmos: P(MG + ML) + GP + '<rect x="-15.5" y="-14" width="5" height="28" fill="currentColor" stroke="none"/>' + F(NARR),
    dpmos: P(MG + ML) + GP + '<rect x="-15.5" y="-14" width="5" height="28" fill="currentColor" stroke="none"/>' + F(PARR),
    ndmos: P(MG + ML + 'M-13 0H10V10') + GP + TP('M-13 -14V-7M-13 -3.5V3.5M-13 7V14') + F('M-11 0L0 -5.5V5.5Z'),
    igbt: P(MG + 'M-13 -8L10 -16V-30M-13 8L10 16V30') + GP + CH + F('M7.7 15.2L-4.3 16.3L-1.1 6.9Z'),
    npn: P(BJ) + BB3 + F(NPNA),
    pnp: P(BJ) + BB3 + F(PNPA),
    photo_q: P(BJ) + BB3 + F(NPNA) + arr(-34, -26, -22, -14, 3) + arr(-26, -30, -14, -18, 3),
    sch_npn: P(BJ + 'M-16 -16H-12V-12M-16 16H-20V12') + BB3 + F(NPNA),
    njfet: P(ML) + CH + arr(-30, 0, -14.5, 0, 4.5),
    pjfet: P(ML + 'M-30 0H-24') + CH + '<path d="M-17 0H-14.5" stroke-width="2.2"/>' + F('M-27 0L-16 -5.5V5.5Z'),
    mesfet: P('M-30 0H-14.5' + ML) + CH,
    ujt: P(ML) + CH + arr(-30, 10, -15, 3, 4.5),
    res: P(RESL) + RESZ,
    var_res: P(RESL) + RESZ + arr(-13, 15, 13, -15),
    pot: P(RESL) + RESZ + arr(20, 0, 8, 0),
    ldr: P(RESL) + RESZ + arr(-22, -18, -10, -8, 3) + arr(-22, -6, -10, 4, 3),
    cap: CAP,
    var_cap: CAP + arr(-13, 13, 13, -13),
    cap_pol: P('M0 -30V-3.5M0 4.5V30M-14 -10H-8M-11 -13V-7') + TPB('M-10 -3.5H10') + TPB('M-10 7.5Q0 2.5 10 7.5'),
    mos_var: P('M-40 0H-9M-5.5 0H5.5M9 0H40M0 0V-30') + TPB('M-9 -8V8M-5.5 -8V8M5.5 -8V8M9 -8V8'),
    battery: P('M0 -30V-3.5M0 3.5V30M-15 -11H-9M-12 -14V-8') + TPB('M-12 -3.5H12', 2.2) + TPB('M-6 3.5H6', 3.5),
    idc: '<circle r="14"/>' + P('M0 -40V-14M0 14V40') + UPA,
    idc_dn: '<circle r="14"/>' + P('M0 -40V-14M0 14V40') + DNA,
    dep_i: P('M0 -40V-16M0 16V40M0 -16L16 0L0 16L-16 0Z') + UPA,
    ctrl_i: '<circle r="14"/>' + P('M0 -40V-14M0 14V40M-30 0H-14M14 0H30') + DNA,
    arrow: '<path d="M0 -20V9" stroke-width="2.2"/>' + F('M0 23L-6 8H6Z'),
    vdd: VCC,
    vdd_arrow: VCC,
    ind: coil(3.5, 11, 4, 8),          // 3.5 圈：右邊看起來是 4 圈，而且線從底部中間出來
    ind_loop: coil(3.5, 11, 4, 8),
    ind_big: coil(5.5, 12, 4, 7),
    var_ind: coil(3.5, 11, 4, 8) + arr(-15, 17, 15, -17),
  };
  // 原本的橫線 VDD 保留成另一個元件
  C.vdd_bar = { cat: 'power', name: 'VDD（橫線）', label: 'V_{DD}', pins: [{ n: 'VDD', x: 0, y: 20, d: 'v' }], bb: [-12, 0, 12, 20], svg: P('M0 20V0') + TP('M-12 0H12', 2.6) };
  C.vdd.name = 'VCC／VDD（箭頭）';
  C.vdd_arrow.name = 'VDD 箭頭';
  // 不在元件庫顯示（舊檔案裡用到的還是能正常顯示）
  if (C.vss) C.vss.hidden = true;
  const BB = { vdd: [-6, -12, 6, 20], vdd_arrow: [-6, -12, 6, 20], idc: [-14, -40, 14, 40], idc_dn: [-14, -40, 14, 40], ctrl_i: [-30, -40, 30, 40], arrow: [-6, -20, 6, 23],
    res: [-8, -40, 8, 40], ind: [-11, -40, 11, 40], ind_loop: [-11, -40, 11, 40], ind_big: [-12, -40, 12, 40], var_ind: [-15, -40, 15, 40], cap: [-12, -30, 12, 30],
    nmos4: [-30, -30, 20, 30], pmos4: [-30, -30, 20, 30], photo_q: [-34, -30, 11, 30] };
  for (const [k, svg] of Object.entries(SHAPE)) {
    const D = C[k];
    if (!D) continue;
    D.svg = svg;
    if (D.styles) delete D.styles.razavi;
    D.bb = BB[k] || (D.pins.length === 3 && D.cat !== 'passive' ? [-30, -30, 11, 30] : D.bb);
  }

  /* =====================================================================
   * 縮短引線（專案格式第 2 版）
   *   直立兩腳元件 ±40 → ±30、小型兩腳元件 ±30 → ±20、
   *   MOS／JFET 的汲極源極 ±30 → ±20、運算放大器輸入 -50 → -40、輸出 60 → 50
   * 舊端點位置記在 App.OLD_PINS_V1，state.js 開舊檔時會自動把導線接到新端點。
   * ===================================================================== */
  const OLD = (App.OLD_PINS_V1 = {});
  function shorten(keys, pinFn, svgFn, bbFn) {
    for (const k of keys) {
      const D = C[k];
      if (!D) continue;
      OLD[k] = D.pins.map((p) => ({ ...p }));
      D.pins = D.pins.map((p) => ({ ...p, ...pinFn(p) }));
      D.svg = svgFn(D.svg);
      if (D.styles) for (const s of Object.keys(D.styles)) D.styles[s] = svgFn(D.styles[s]);
      D.bb = bbFn(D.bb.slice());
    }
  }
  const endY = (from, to) => (svg) => svg.replace(new RegExp(`M0 -${from}V`, 'g'), `M0 -${to}V`).replace(new RegExp(`V${from}(?![\\d.])`, 'g'), `V${to}`);
  // 直立兩腳 ±40 → ±30
  shorten(['res', 'res_box', 'var_res', 'pot', 'ldr', 'ind', 'ind_loop', 'ind_big', 'var_ind', 'vdc', 'vac', 'idc', 'idc_dn', 'vsrc', 'dep_v', 'dep_i',
    'vcvs', 'vccs', 'cccs', 'ccvs', 'noise_src', 'ctrl_i'],
    (p) => (p.x === 0 && Math.abs(p.y) === 40 ? { y: Math.sign(p.y) * 30 } : {}), endY(40, 30),
    (b) => [b[0], b[1] === -40 ? -30 : b[1], b[2], b[3] === 40 ? 30 : b[3]]);
  // 小型兩腳 ±30 → ±20
  shorten(['cap', 'cap_pol', 'var_cap', 'battery', 'diode', 'zener', 'led', 'photo_d', 'varactor', 'crd', 'schottky', 'shockley', 'scr', 'put', 'tl431',
    'crystal', 'ammeter', 'voltmeter', 'motor', 'solar'],
    (p) => (p.x === 0 && Math.abs(p.y) === 30 ? { y: Math.sign(p.y) * 20 } : {}), endY(30, 20),
    (b) => [b[0], b[1] === -30 ? -20 : b[1], b[2], b[3] === 30 ? 20 : b[3]]);
  // MOS / JFET 汲極源極 ±30 → ±20
  shorten(['nmos', 'pmos', 'nmos4', 'pmos4', 'nmos_s', 'pmos_o', 'dnmos', 'dpmos', 'ndmos', 'njfet', 'pjfet', 'mesfet', 'ujt'],
    (p) => (p.x === 10 && Math.abs(p.y) === 30 ? { y: Math.sign(p.y) * 20 } : {}),
    (svg) => svg.replace(/H10V-30/g, 'H10V-20').replace(/H10V30(?![\d.])/g, 'H10V20'),
    (b) => [b[0], -24, b[2], 24]);   // 外框留高一點，名稱標籤才會放在右邊
  // 運算放大器輸入 -50 → -40、輸出 60 → 50
  shorten(['opamp', 'opamp_fd', 'fd_cmfb', 'en_amp', 'bias_amp', 's2d', 'vid_amp'],
    (p) => (p.x === -50 ? { x: -40 } : p.x === 60 ? { x: 50 } : {}),
    (svg) => svg.replace(/M-50 /g, 'M-40 ').replace(/H60(?![\d.])/g, 'H50'),
    (b) => [b[0] === -50 ? -40 : b[0], b[1], b[2] === 60 ? 50 : b[2], b[3]]);

  /* 上正下負的運算放大器、大一點的放大器；放在原本那個的後面 */
  {
    const pnSvg = (s) => s.replace('M-21 16V24', 'M-21 -24V-16').replace('M-22 17V23', 'M-22 -23V-17');
    const pn = (k, name) => {
      const o = C[k];
      return { ...o, name, pins: o.pins.map((p) => (p.n === '-' ? { ...p, n: '+' } : p.n === '+' ? { ...p, n: '-' } : { ...p })),
        svg: pnSvg(o.svg), styles: o.styles && { razavi: pnSvg(o.styles.razavi) }, spice: o.spice && { ...o.spice } };
    };
    const add = {
      opamp: ['opamp_pn', pn('opamp', '運算放大器（上正下負）')],
      opamp_fd: ['opamp_fd_pn', pn('opamp_fd', '全差動放大器（上正下負）')],
      amp: ['amp_big', { cat: 'analog', name: '放大器（大）', prefix: 'A', pins: [pin('IN', -50, 0), pin('OUT', 50, 0)], bb: [-50, -30, 50, 30],
        svg: '<path d="M-30 -30V30L30 0ZM-50 0H-30M30 0H50"/>', styles: { razavi: '<path d="M-28 -28V28L28 0ZM-50 0H-28M28 0H50"/>' } }],
    };
    // 重新排順序：新元件插在原本元件的後面（元件庫照這個順序顯示）
    const all = Object.entries(C);
    for (const [k] of all) delete C[k];
    for (const [k, v] of all) { C[k] = v; if (add[k]) C[add[k][0]] = add[k][1]; }
  }

  /* 數值的單位：數值只填數字（例如 10k、2.2u）時，圖上會自動補上這個單位 */
  const UNITS = {
    res: 'Ω', res_box: 'Ω', var_res: 'Ω', pot: 'Ω', ldr: 'Ω', z: 'Ω',
    cap: 'F', cap_pol: 'F', var_cap: 'F', mos_var: 'F',
    ind: 'H', ind_loop: 'H', ind_big: 'H', var_ind: 'H', tcoil: 'H', ct_coil: 'H',
    vdc: 'V', vsrc: 'V', battery: 'V', solar: 'V', vdd: 'V', vdd_arrow: 'V', vdd_bar: 'V', vdd_rail: 'V', bias: 'V',
    idc: 'A', idc_dn: 'A', crystal: 'Hz',
  };
  for (const [k, u] of Object.entries(UNITS)) if (C[k]) C[k].unit = u;

  /* 新元件也要補上端點方向 */
  for (const def of Object.values(C))
    for (const p of def.pins) if (p.d === undefined) p.d = p.x === 0 && p.y === 0 ? '' : Math.abs(p.x) >= Math.abs(p.y) ? 'h' : 'v';
})();
