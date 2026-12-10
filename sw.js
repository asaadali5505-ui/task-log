/* سجل المهام: يحفظ ملفات البرنامج على الجهاز ليعمل دون إنترنت، ويعرض إشعارات الفريق.
   عند تعديل أي ملف: غيّر رقم الإصدار أدناه حتى تصل النسخة الجديدة للأجهزة. */
const CACHE = 'task-log-v4';
// مجلد (مساعد التداول) تطبيق مستقل له عامل خدمة خاص به، فلا يتدخل هذا الملف في طلباته ولا في ملفاته المحفوظة.
const TRADING = new URL('./trading', self.location).pathname;
const ASSETS = [
  './',
  './index.html',
  './app.css',
  './app.js',
  './xlsx.js',
  './manifest.webmanifest',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('task-log-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === TRADING || url.pathname.startsWith(TRADING + '/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => cached || fetch(req))
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});

/* إشعارات الفريق: مهمة أُسندت إليك، أو مهمة أسندتها أُنجزت */
function appWindows() {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then((list) => list.filter((c) => c.url.startsWith(self.registration.scope) && !new URL(c.url).pathname.startsWith(TRADING)));
}

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; }
  catch (e) { d = { body: event.data ? event.data.text() : '' }; }
  const title = d.title || 'سجل المهام';
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, {
      body: d.body || '',
      tag: d.tag || undefined,
      renotify: !!d.tag,
      icon: 'icon-192.png',
      badge: 'icon-192.png',
      dir: 'rtl',
      lang: 'ar',
      data: { url: d.url || './' }
    }),
    appWindows().then((list) => list.forEach((c) => c.postMessage({ type: 'sync' })))
  ]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil(appWindows().then((list) => {
    for (const c of list) {
      if ('focus' in c) {
        c.postMessage({ type: 'open-task', url });
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});
