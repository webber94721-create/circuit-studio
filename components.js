/* =====================================================================
 * components.js — 元件庫（想新增元件，只要改這個檔案）
 * ---------------------------------------------------------------------
 * 每個元件是一筆資料：
 *
 *   key: {
 *     cat:    分類 id（見下方 App.CATEGORIES）
 *     name:   顯示在元件庫的名稱
 *     prefix: 自動命名前綴，例如 'R' → R1、R2…；'' 代表不自動命名
 *     label:  固定名稱（例如 VDD 符號固定叫 V_{DD}），有這個就不編號
 *     pins:   端點 [{n:'端點名稱', x, y}]
 *             座標以元件中心為原點，向右 +x、向下 +y，必須是 10 的倍數
 *     bb:     外框 [x1, y1, x2, y2]，用來點選和擺放標籤
 *     svg:    圖形（SVG 片段），線條請用 currentColor，不要寫死顏色
 *     spice:  （可選）網表輸出 {order:[端點名稱順序], dflt:'沒填數值時的預設值'}
 *     nameInside: （可選）true 代表名稱標籤預設放在元件正中間（方塊用）
 *     hidden: （可選）true 代表不在元件庫顯示，但舊檔案用到時照常顯示
 *     styles: （可選）不同符號組的圖形，例如 {razavi:'<path .../>'}；沒寫就用 svg
 *   }
 *
 * 範例：新增一個「保險絲」
 *   fuse: { cat:'passive', name:'保險絲', prefix:'F',
 *     pins:[{n:'1',x:0,y:-30},{n:'2',x:0,y:30}], bb:[-8,-30,8,30],
 *     svg:'<path d="M0 -30V-14M0 14V30"/><rect x="-6" y="-14" width="12" height="28"/>' },
 * ===================================================================== */
(function () {
  const App = (window.App = window.App || {});

  /* 元件庫的分類，順序就是側欄顯示的順序 */
  App.CATEGORIES = [
    { id: 'transistor', name: '電晶體' },
    { id: 'passive', name: '被動元件' },
    { id: 'diode', name: '二極體' },
    { id: 'source', name: '電源' },
    { id: 'power', name: '電源符號與端點' },
    { id: 'amp', name: '放大器與方塊' },
    { id: 'misc', name: '其他' },
  ];

  /* 共用的圖形片段 */
  const MOS = '<path d="M-30 0H-10M-10 -14V14M-4 -16V16M-4 -12H10V-30M-4 12H10V30"/>';
  const BJT = '<path d="M-30 0H-8M-8 -14V14M-8 -6L10 -18V-30M-8 6L10 18V30"/>';
  const CIRCLE = '<circle r="16"/><path d="M0 -40V-16M0 16V40"/>';
  const DIAMOND = '<path d="M0 -40V-16M0 16V40M0 -16L16 0L0 16L-16 0Z"/>';
  const FILL = (d) => `<path d="${d}" fill="currentColor" stroke="none"/>`;
  const P2 = [{ n: '1', x: 0, y: -40 }, { n: '2', x: 0, y: 40 }];
  const P2S = [{ n: '1', x: 0, y: -30 }, { n: '2', x: 0, y: 30 }];
  const PSRC = [{ n: '+', x: 0, y: -40 }, { n: '-', x: 0, y: 40 }];
  const PMOS3 = [{ n: 'G', x: -30, y: 0 }, { n: 'D', x: 10, y: -30 }, { n: 'S', x: 10, y: 30 }];
  const PBJT = [{ n: 'B', x: -30, y: 0 }, { n: 'C', x: 10, y: -30 }, { n: 'E', x: 10, y: 30 }];

  App.COMPONENTS = {
    /* ---------- 電晶體 ---------- */
    nmos: { cat: 'transistor', name: 'NMOS', prefix: 'M', pins: PMOS3, bb: [-30, -30, 11, 30],
      svg: MOS + FILL('M9 12L1 8.5V15.5Z'), spice: { order: ['D', 'G', 'S', 'S'], dflt: 'NMOS' } },
    pmos: { cat: 'transistor', name: 'PMOS', prefix: 'M',
      pins: [{ n: 'G', x: -30, y: 0 }, { n: 'S', x: 10, y: -30 }, { n: 'D', x: 10, y: 30 }], bb: [-30, -30, 11, 30],
      svg: MOS + FILL('M-3 -12L5 -15.5V-8.5Z'), spice: { order: ['D', 'G', 'S', 'S'], dflt: 'PMOS' } },
    nmos4: { cat: 'transistor', name: 'NMOS 四端', prefix: 'M',
      pins: [...PMOS3, { n: 'B', x: 20, y: 0 }], bb: [-30, -30, 20, 30],
      svg: MOS + '<path d="M-4 0H20"/>' + FILL('M-3 0L5 -3.5V3.5Z'), spice: { order: ['D', 'G', 'S', 'B'], dflt: 'NMOS' } },
    pmos4: { cat: 'transistor', name: 'PMOS 四端', prefix: 'M',
      pins: [{ n: 'G', x: -30, y: 0 }, { n: 'S', x: 10, y: -30 }, { n: 'D', x: 10, y: 30 }, { n: 'B', x: 20, y: 0 }], bb: [-30, -30, 20, 30],
      svg: MOS + '<path d="M-4 0H20"/>' + FILL('M13 0L5 -3.5V3.5Z'), spice: { order: ['D', 'G', 'S', 'B'], dflt: 'PMOS' } },
    nmos_s: { cat: 'transistor', name: 'NMOS（簡化）', prefix: 'M', pins: PMOS3, bb: [-30, -30, 11, 30],
      svg: MOS, spice: { order: ['D', 'G', 'S', 'S'], dflt: 'NMOS' } },
    pmos_o: { cat: 'transistor', name: 'PMOS（圓圈）', prefix: 'M',
      pins: [{ n: 'G', x: -30, y: 0 }, { n: 'S', x: 10, y: -30 }, { n: 'D', x: 10, y: 30 }], bb: [-30, -30, 11, 30],
      svg: '<path d="M-30 0H-16M-10 -14V14M-4 -16V16M-4 -12H10V-30M-4 12H10V30"/><circle cx="-13" r="3"/>', spice: { order: ['D', 'G', 'S', 'S'], dflt: 'PMOS' } },
    npn: { cat: 'transistor', name: 'NPN', prefix: 'Q', pins: PBJT, bb: [-30, -30, 11, 30],
      svg: BJT + FILL('M7 16L-0.7 15L3.1 9.2Z'), spice: { order: ['C', 'B', 'E'], dflt: 'NPN' } },
    pnp: { cat: 'transistor', name: 'PNP', prefix: 'Q',
      pins: [{ n: 'B', x: -30, y: 0 }, { n: 'E', x: 10, y: -30 }, { n: 'C', x: 10, y: 30 }], bb: [-30, -30, 11, 30],
      svg: BJT + FILL('M-1.7 -10.2L6 -11.2L2.2 -17Z'), spice: { order: ['C', 'B', 'E'], dflt: 'PNP' } },

    /* ---------- 被動元件 ---------- */
    res: { cat: 'passive', name: '電阻', prefix: 'R', pins: P2, bb: [-8, -40, 8, 40],
      svg: '<path d="M0 -40V-24L7 -20L-7 -12L7 -4L-7 4L7 12L-7 20L0 24V40"/>', spice: { order: ['1', '2'], dflt: '1k' },
      styles: { razavi: '<path d="M0 -40V-20L5 -17.5L-5 -12.5L5 -7.5L-5 -2.5L5 2.5L-5 7.5L5 12.5L-5 17.5L0 20V40"/>' } },
    res_box: { cat: 'passive', name: '電阻（方框）', prefix: 'R', pins: P2, bb: [-7, -40, 7, 40],
      svg: '<path d="M0 -40V-20M0 20V40"/><rect x="-7" y="-20" width="14" height="40"/>', spice: { order: ['1', '2'], dflt: '1k' } },
    cap: { cat: 'passive', name: '電容', prefix: 'C', pins: P2S, bb: [-14, -30, 14, 30],
      svg: '<path d="M0 -30V-5M-14 -5H14M-14 5H14M0 5V30"/>', spice: { order: ['1', '2'], dflt: '1p' } },
    cap_pol: { cat: 'passive', name: '極性電容', prefix: 'C', pins: P2S, bb: [-14, -30, 14, 30],
      svg: '<path d="M0 -30V-5M-14 -5H14M-14 9Q0 3 14 9M0 6V30M-13 -12H-7M-10 -15V-9"/>', spice: { order: ['1', '2'], dflt: '1u' } },
    ind: { cat: 'passive', name: '電感', prefix: 'L', pins: P2, bb: [-3, -40, 7, 40],
      svg: '<path d="M0 -40V-24A6 6 0 0 1 0 -12A6 6 0 0 1 0 0A6 6 0 0 1 0 12A6 6 0 0 1 0 24V40"/>', spice: { order: ['1', '2'], dflt: '1n' } },
    xfmr: { cat: 'passive', name: '變壓器', prefix: 'T',
      pins: [{ n: 'P1', x: -20, y: -40 }, { n: 'P2', x: -20, y: 40 }, { n: 'S1', x: 20, y: -40 }, { n: 'S2', x: 20, y: 40 }], bb: [-20, -40, 20, 40],
      svg: '<path d="M-20 -40V-24A6 6 0 0 1 -20 -12A6 6 0 0 1 -20 0A6 6 0 0 1 -20 12A6 6 0 0 1 -20 24V40M20 -40V-24A6 6 0 0 0 20 -12A6 6 0 0 0 20 0A6 6 0 0 0 20 12A6 6 0 0 0 20 24V40M-3 -24V24M3 -24V24"/>' },
    sw: { cat: 'passive', name: '開關', prefix: 'S', pins: [{ n: '1', x: -30, y: 0 }, { n: '2', x: 30, y: 0 }], bb: [-30, -12, 30, 4],
      svg: '<path d="M-30 0H-14M14 0H30M-10 -1L12 -11"/><circle cx="-12" r="2"/><circle cx="12" r="2"/>' },

    /* ---------- 二極體 ---------- */
    diode: { cat: 'diode', name: '二極體', prefix: 'D', pins: [{ n: 'A', x: 0, y: -30 }, { n: 'K', x: 0, y: 30 }], bb: [-10, -30, 10, 30],
      svg: '<path d="M0 -30V-8M0 8V30M-10 8H10M-10 -8H10L0 8Z"/>', spice: { order: ['A', 'K'], dflt: 'D' } },
    zener: { cat: 'diode', name: '齊納二極體', prefix: 'D', pins: [{ n: 'A', x: 0, y: -30 }, { n: 'K', x: 0, y: 30 }], bb: [-13, -30, 13, 30],
      svg: '<path d="M0 -30V-8M0 8V30M-13 11L-10 8H10L13 5M-10 -8H10L0 8Z"/>', spice: { order: ['A', 'K'], dflt: 'DZ' } },
    led: { cat: 'diode', name: 'LED', prefix: 'D', pins: [{ n: 'A', x: 0, y: -30 }, { n: 'K', x: 0, y: 30 }], bb: [-10, -30, 20, 30],
      svg: '<path d="M0 -30V-8M0 8V30M-10 8H10M-10 -8H10L0 8ZM8 -2L14 -8M12 4L18 -2"/>' + FILL('M16 -10L14 -4.9L10.9 -8ZM20 -4L18 1.1L14.9 -2Z'),
      spice: { order: ['A', 'K'], dflt: 'LED' } },

    /* ---------- 電源 ---------- */
    vdc: { cat: 'source', name: '直流電壓源', prefix: 'V', pins: PSRC, bb: [-16, -40, 16, 40],
      svg: CIRCLE + '<path d="M-4 -8H4M0 -12V-4M-4 8H4"/>', spice: { order: ['+', '-'], dflt: 'DC 1' } },
    vac: { cat: 'source', name: '交流電壓源', prefix: 'V', pins: PSRC, bb: [-16, -40, 16, 40],
      svg: CIRCLE + '<path d="M-9 0C-6 -9 -3 -9 0 0S6 9 9 0"/>', spice: { order: ['+', '-'], dflt: 'SIN(0 1 1k)' } },
    idc: { cat: 'source', name: '電流源', prefix: 'I', pins: [{ n: '+', x: 0, y: -40 }, { n: '-', x: 0, y: 40 }], bb: [-16, -40, 16, 40],
      svg: CIRCLE + '<path d="M0 9V-5"/>' + FILL('M0 -11L-4 -4H4Z'), spice: { order: ['-', '+'], dflt: 'DC 1m' } },
    battery: { cat: 'source', name: '電池', prefix: 'V', pins: [{ n: '+', x: 0, y: -30 }, { n: '-', x: 0, y: 30 }], bb: [-14, -30, 14, 30],
      svg: '<path d="M0 -30V-4M-14 -4H14M0 4V30M-12 -12H-6M-9 -15V-9"/><path d="M-7 4H7" stroke-width="3"/>', spice: { order: ['+', '-'], dflt: 'DC 1.5' } },
    dep_v: { cat: 'source', name: '受控電壓源', prefix: 'E', pins: PSRC, bb: [-16, -40, 16, 40],
      svg: DIAMOND + '<path d="M-4 -6H4M0 -10V-2M-4 7H4"/>', spice: { order: ['+', '-'], dflt: '' } },
    dep_i: { cat: 'source', name: '受控電流源', prefix: 'G', pins: PSRC, bb: [-16, -40, 16, 40],
      svg: DIAMOND + '<path d="M0 9V-5"/>' + FILL('M0 -11L-4 -4H4Z'), spice: { order: ['-', '+'], dflt: '' } },

    /* ---------- 電源符號與端點 ---------- */
    vdd: { cat: 'power', name: 'VDD 橫線', label: 'V_{DD}', pins: [{ n: 'VDD', x: 0, y: 20 }], bb: [-12, 0, 12, 20],
      svg: '<path d="M0 20V0M-12 0H12"/>', styles: { razavi: '<path d="M0 20V0M-8 0H8"/>' } },
    vdd_arrow: { cat: 'power', name: 'VDD 箭頭', label: 'V_{DD}', pins: [{ n: 'VDD', x: 0, y: 20 }], bb: [-5, -10, 5, 20],
      svg: '<path d="M0 20V-2"/>' + FILL('M0 -10L-4.5 -1H4.5Z') },
    gnd: { cat: 'power', name: '接地', pins: [{ n: 'GND', x: 0, y: -20 }], bb: [-12, -20, 12, 10],
      svg: '<path d="M0 -20V0M-12 0H12M-7 5H7M-2 10H2"/>',
      styles: { razavi: '<path d="M0 -20V0M-8 0H8M-5 4H5M-2 8H2"/>' } },
    vss: { cat: 'power', name: 'VSS', label: 'V_{SS}', pins: [{ n: 'VSS', x: 0, y: -20 }], bb: [-12, -20, 12, 0],
      svg: '<path d="M0 -20V0M-12 0H12"/>' },
    term: { cat: 'power', name: '端點（空心）', prefix: '', pins: [{ n: 'T', x: 0, y: 0 }], bb: [-5, -5, 5, 5],
      svg: '<circle r="4" fill="#ffffff"/>', styles: { razavi: '<circle r="3" fill="#ffffff" stroke-width="1.4"/>' } },
    dot: { cat: 'power', name: '節點（實心）', prefix: '', pins: [{ n: 'N', x: 0, y: 0 }], bb: [-4, -4, 4, 4],
      svg: '<circle r="3.5" fill="currentColor"/>' },

    /* ---------- 放大器與方塊 ---------- */
    opamp: { cat: 'amp', name: '運算放大器', prefix: 'OP',
      pins: [{ n: '-', x: -50, y: -20 }, { n: '+', x: -50, y: 20 }, { n: 'OUT', x: 60, y: 0 }], bb: [-50, -40, 60, 40],
      svg: '<path d="M-30 -40V40L40 0ZM-50 -20H-30M-50 20H-30M40 0H60M-25 -20H-17M-25 20H-17M-21 16V24"/>',
      spice: { order: ['+', '-', 'OUT'], dflt: 'OPAMP' } },
    opamp_fd: { cat: 'amp', name: '全差動放大器', prefix: 'OP',
      pins: [{ n: '-', x: -50, y: -20 }, { n: '+', x: -50, y: 20 }, { n: 'OUTP', x: 60, y: -10 }, { n: 'OUTN', x: 60, y: 10 }], bb: [-50, -40, 60, 40],
      svg: '<path d="M-30 -40V40L40 0ZM-50 -20H-30M-50 20H-30M22.5 -10H60M22.5 10H60M-25 -20H-17M-25 20H-17M-21 16V24"/>',
      spice: { order: ['+', '-', 'OUTP', 'OUTN'], dflt: 'FDAMP' } },
    amp: { cat: 'amp', name: '放大器', prefix: 'A', pins: [{ n: 'IN', x: -40, y: 0 }, { n: 'OUT', x: 40, y: 0 }], bb: [-40, -20, 40, 20],
      svg: '<path d="M-20 -20V20L20 0ZM-40 0H-20M20 0H40"/>' },
    inv: { cat: 'amp', name: '反相器', prefix: 'U', pins: [{ n: 'IN', x: -40, y: 0 }, { n: 'OUT', x: 40, y: 0 }], bb: [-40, -16, 40, 16],
      svg: '<path d="M-20 -16V16L10 0ZM-40 0H-20M18 0H40"/><circle cx="14" r="4"/>' },
    block2: { cat: 'amp', name: '方塊（左右）', prefix: 'B', nameInside: true,
      pins: [{ n: 'IN', x: -50, y: 0 }, { n: 'OUT', x: 50, y: 0 }], bb: [-50, -20, 50, 20],
      svg: '<rect x="-30" y="-20" width="60" height="40"/><path d="M-50 0H-30M30 0H50"/>' },
    block4: { cat: 'amp', name: '方塊（四邊）', prefix: 'B', nameInside: true,
      pins: [{ n: 'L', x: -50, y: 0 }, { n: 'R', x: 50, y: 0 }, { n: 'T', x: 0, y: -40 }, { n: 'B', x: 0, y: 40 }], bb: [-50, -40, 50, 40],
      svg: '<rect x="-30" y="-20" width="60" height="40"/><path d="M-50 0H-30M30 0H50M0 -40V-20M0 20V40"/>' },
    mixer: { cat: 'amp', name: '混頻器', prefix: 'MX',
      pins: [{ n: 'RF', x: -40, y: 0 }, { n: 'IF', x: 40, y: 0 }, { n: 'LO', x: 0, y: 40 }], bb: [-40, -16, 40, 40],
      svg: '<circle r="16"/><path d="M-11.3 -11.3L11.3 11.3M11.3 -11.3L-11.3 11.3M-40 0H-16M16 0H40M0 16V40"/>' },

    /* ---------- 其他 ---------- */
    arrow: { cat: 'misc', name: '電流箭頭', prefix: 'I', pins: [], bb: [-5, -20, 5, 22],
      svg: '<path d="M0 -20V12"/>' + FILL('M0 22L-4.5 11H4.5Z') },
  };

  /* =====================================================================
   * Razavi 符號組：屬性面板「符號」選 Razavi 時用這些圖形
   * 端點位置和標準符號完全一樣，所以切換風格時連好的線不會斷。
   * 特色：元件更精簡、電阻窄而密、接地小、電源和電流源是小圓、
   *       受控電流源也畫成圓形（gm·v 的畫法）。
   * ===================================================================== */
  const RMOS = '<path d="M-30 0H-10M-10 -12V12M-4 -14V14M-4 -10H10V-30M-4 10H10V30"/>';
  const RBJT = '<path d="M-30 0H-6M-6 -11V11M-6 -5L10 -15V-30M-6 5L10 15V30"/>';
  const RCIR = '<circle r="12"/><path d="M0 -40V-12M0 12V40"/>';
  const RAZAVI = {
    nmos: RMOS + FILL('M9 10L2 6.8V13.2Z'),
    pmos: RMOS + FILL('M-3 -10L4 -13.2V-6.8Z'),
    nmos4: RMOS + '<path d="M-4 0H20"/>' + FILL('M-3 0L4 -3.2V3.2Z'),
    pmos4: RMOS + '<path d="M-4 0H20"/>' + FILL('M12 0L5 -3.2V3.2Z'),
    nmos_s: RMOS,
    pmos_o: '<path d="M-30 0H-15M-10 -12V12M-4 -14V14M-4 -10H10V-30M-4 10H10V30"/><circle cx="-12.5" r="2.5"/>',
    npn: RBJT + FILL('M7.6 13.5L0.9 12.8L4.1 7.8Z'),
    pnp: RBJT + FILL('M-1.2 -8L5.5 -8.7L2.3 -13.7Z'),
    res: '<path d="M0 -40V-20L5 -17.5L-5 -12.5L5 -7.5L-5 -2.5L5 2.5L-5 7.5L5 12.5L-5 17.5L0 20V40"/>',
    res_box: '<path d="M0 -40V-16M0 16V40"/><rect x="-5" y="-16" width="10" height="32"/>',
    cap: '<path d="M0 -30V-3M-10 -3H10M-10 3H10M0 3V30"/>',
    cap_pol: '<path d="M0 -30V-3M-10 -3H10M-10 7Q0 2 10 7M0 4.5V30M-14 -9H-9M-11.5 -11.5V-6.5"/>',
    ind: '<path d="M0 -40V-20A5 5 0 0 1 0 -10A5 5 0 0 1 0 0A5 5 0 0 1 0 10A5 5 0 0 1 0 20V40"/>',
    diode: '<path d="M0 -30V-6M0 6V30M-7 6H7M-7 -6H7L0 6Z"/>',
    zener: '<path d="M0 -30V-6M0 6V30M-9 9L-7 6H7L9 3M-7 -6H7L0 6Z"/>',
    led: '<path d="M0 -30V-6M0 6V30M-7 6H7M-7 -6H7L0 6ZM7 -1L12 -6M10 4L15 -1"/>' + FILL('M14 -8L12.6 -3.9L10.1 -6.4ZM17 -3L15.6 1.1L13.1 -1.4Z'),
    vdc: RCIR + '<path d="M-3 -5H3M0 -8V-2M-3 5H3"/>',
    vac: RCIR + '<path d="M-7 0C-5 -7 -2 -7 0 0S5 7 7 0"/>',
    idc: RCIR + '<path d="M0 7V-2"/>' + FILL('M0 -8L-3.5 -1.5H3.5Z'),
    dep_i: RCIR + '<path d="M0 7V-2"/>' + FILL('M0 -8L-3.5 -1.5H3.5Z'),
    dep_v: '<path d="M0 -40V-13M0 13V40M0 -13L13 0L0 13L-13 0ZM-3 -5H3M0 -8V-2M-3 5H3"/>',
    battery: '<path d="M0 -30V-3M-10 -3H10M0 3V30M-13 -10H-8M-10.5 -12.5V-7.5"/><path d="M-5 3H5" stroke-width="3"/>',
    vdd: '<path d="M0 20V0M-8 0H8"/>',
    gnd: '<path d="M0 -20V0M-8 0H8M-5 4H5M-2 8H2"/>',
    vss: '<path d="M0 -20V0M-8 0H8"/>',
    term: '<circle r="3" fill="#ffffff" stroke-width="1.4"/>',
    dot: '<circle r="4" fill="currentColor"/>',
    opamp: '<path d="M-30 -35V35L35 0ZM-50 -20H-30M-50 20H-30M35 0H60M-25 -20H-19M-25 20H-19M-22 17V23"/>',
    opamp_fd: '<path d="M-30 -35V35L35 0ZM-50 -20H-30M-50 20H-30M20 -8.6H60M20 8.6H60M-25 -20H-19M-25 20H-19M-22 17V23"/>',
    amp: '<path d="M-18 -18V18L18 0ZM-40 0H-18M18 0H40"/>',
    inv: '<path d="M-18 -14V14L8 0ZM-40 0H-18M15 0H40"/><circle cx="11.5" r="3.5"/>',
    sw: '<path d="M-30 0H-12M12 0H30M-10 -1L11 -9"/><circle cx="-11" r="1.8" fill="currentColor"/><circle cx="11" r="1.8" fill="currentColor"/>',
    arrow: '<path d="M0 -20V13"/>' + FILL('M0 22L-4 12H4Z'),
  };
  for (const [k, svg] of Object.entries(RAZAVI)) {
    const D = App.COMPONENTS[k];
    if (D) D.styles = Object.assign({}, D.styles, { razavi: svg });
  }

  /* 自動補上每個端點的方向（水平 h / 垂直 v），導線轉彎時會參考 */
  for (const def of Object.values(App.COMPONENTS)) {
    for (const p of def.pins) {
      if (!p.d) p.d = p.x === 0 && p.y === 0 ? '' : Math.abs(p.x) >= Math.abs(p.y) ? 'h' : 'v';
    }
  }
})();
