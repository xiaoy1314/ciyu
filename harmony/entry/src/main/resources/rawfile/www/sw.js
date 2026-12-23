/* 词宇 App Service Worker：缓存应用壳，支持离线打开与秒开 */
var CACHE_NAME = 'ciyu-shell-v42-2';
var SHELL = [
  './',
  './index.html',
  './styles.css',
  './liquid-glass.css',
  './app.js',
  './data.js',
  './dictdata.js',
  './fullpacks.js',
  './freqdata.js',
  './memory.js',
  './publicpacks.js',
  './ocrwords.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-rounded.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(SHELL.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE_NAME) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; // 第三方接口（发音/词典/OCR CDN）不走缓存

  // 页面导航：网络优先，失败回退缓存的首页
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        var cp = res.clone();
        caches.open(CACHE_NAME).then(function (c) { c.put('./index.html', cp); });
        return res;
      }).catch(function () {
        return caches.match('./index.html').then(function (r) {
          return r || caches.match('./');
        });
      })
    );
    return;
  }

  // 静态资源：网络优先并更新缓存，离线回退缓存
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var cp = res.clone();
        caches.open(CACHE_NAME).then(function (c) { c.put(url.pathname.replace(/^\//, './'), cp); }).catch(function () {});
      }
      return res;
    }).catch(function () {
      return caches.match(url.pathname.replace(/^\//, './')).then(function (hit) {
        return hit || caches.match(req);
      });
    })
  );
});
