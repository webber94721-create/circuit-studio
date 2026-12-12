/* =====================================================================
 * sw.js — 讓 App 可以離線使用
 * 更新功能後，把 VERSION 改成新的號碼（例如 1.0.1），
 * 使用者下次打開時就會自動下載新版。
 * ===================================================================== */
const VERSION = '1.14.1';
const CACHE = 'circuit-studio-' + VERSION;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/components.js', 'js/components-more.js', 'js/geometry.js', 'js/state.js', 'js/render.js',
  'js/editor.js', 'js/export.js', 'js/ui.js', 'js/main.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/stix-two-text-latin-400-normal.woff2', 'fonts/stix-two-text-latin-400-italic.woff2',
  'fonts/stix-two-text-latin-700-normal.woff2', 'fonts/stix-two-text-latin-700-italic.woff2',
];

self.addEventListener('install', (e) => {
  // cache: 'reload'：一定從網路抓新檔，不用瀏覽器的舊快取
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('circuit-studio-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* 先用網路抓最新的，沒網路時用快取 */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // cache: 'no-cache'：每次都向伺服器確認有沒有新版（GitHub Pages 預設會讓瀏覽器快取 10 分鐘）
  const req = e.request.mode === 'navigate' ? new Request(e.request.url, { cache: 'no-cache' }) : new Request(e.request, { cache: 'no-cache' });
  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
