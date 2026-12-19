// 가성비냥 서비스 워커: 화면 파일만 저장해 두고(서버가 잠들어 있어도 화면은 바로 뜨게), /api 는 절대 저장하지 않는다.
const CACHE = 'gsn-v4';
const SHELL = [
  '/', '/css/app.css', '/manifest.webmanifest',
  '/js/app.js', '/js/api.js', '/js/auth.js', '/js/compare-ui.js', '/js/history-ui.js',
  '/js/ocr.js', '/js/photo.js', '/js/prefs.js', '/js/toast.js',
  '/shared/auth-rules.js', '/shared/compare.js', '/shared/ocr-extract.js',
  '/vendor/fonts/jua/index.css', '/vendor/fonts/gowun-dodum/index.css',
  '/icons/icon-192.png', '/img/ragdoll-thinking.webp', '/img/ragdoll-happy.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // 다른 사이트(글자 인식 데이터 등)·GET 아닌 요청·API 는 손대지 않음 → 기록·로그인 정보는 저장되지 않는다
  if (event.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // 화면 파일: 먼저 서버에서 새로 받고, 3초 안에 안 오면(서버가 잠들어 있으면) 저장본을 보여 준다
  const key = event.request.mode === 'navigate' ? '/' : event.request;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const fresh = fetch(event.request).then((res) => {
      if (res.ok && res.type === 'basic') cache.put(key, res.clone());
      return res;
    });
    const cached = await cache.match(key);
    if (!cached) return fresh;
    const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), 3000));
    return Promise.race([fresh.catch(() => cached), timeout]);
  })());
});
