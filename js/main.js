/* =====================================================================
 * main.js — 程式進入點：載入資料、啟動各模組
 * ===================================================================== */
(function () {
  const App = window.App;
  App.VERSION = '1.13.2'; // 每次更新功能時改這裡，也要改 sw.js 的 VERSION

  const S = App.state, doc = App.doc;

  /** 第一次打開時的範例電路 */
  function example() {
    const sh = doc.sheet();
    const C = (kind, x, y, name, value = '') => sh.items.push({ id: doc.uid(), type: 'comp', kind, x, y, rot: 0, flip: false, color: '#111111',
      name, value, showName: true, showValue: true, nameOff: null, valueOff: null });
    C('vdd', 240, 70, 'V_{DD}');
    C('res', 240, 120, 'R_D', '10k');
    C('nmos', 230, 170, 'M_1');
    C('gnd', 240, 210, '');
    C('vac', 120, 220, 'v_{in}');
    C('gnd', 120, 270, '');
    C('term', 320, 150, 'V_{out}');
    sh.wires.push({ id: doc.uid(), pts: [{ x: 120, y: 190 }, { x: 120, y: 170 }, { x: 200, y: 170 }], color: '#111111' });
    sh.wires.push({ id: doc.uid(), pts: [{ x: 240, y: 150 }, { x: 320, y: 150 }], color: '#111111' });
    sh.items.push({ id: doc.uid(), type: 'text', x: 90, y: 30, text: '範例：共源極放大器（檔案 → 新增專案 可清空）', size: 13, bold: false, italic: false, color: '#2563eb', anchor: 'start' });
  }

  doc.loadPrefs();
  if (!doc.loadAutosave()) { doc.newProject(); example(); }

  App.ed.init();
  App.ui.init();
  doc.commit({ clean: true });
  requestAnimationFrame(() => App.ed.fit());

  /* 在 Claude 網頁預覽裡：用 Claude 的下載功能 */
  try {
    if (window.claude && typeof window.claude.use === 'function')
      window.claude.use('downloads').then((d) => { App.io.claudeDl = d; }, () => {});
  } catch (e) {}

  /* 離線使用與自動更新（放在網站上時才會啟動） */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    try {
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register('sw.js').catch(() => {});
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) return;
        App.ui.dialog('有新版本', '<p>電路繪圖已經更新，重新整理後就會換成新版。你的圖會保留。</p>', [
          ['稍後', null],
          ['重新整理', () => location.reload(), 'pri'],
        ]);
      });
    } catch (e) {}
  }
})();
