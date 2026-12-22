// Service worker: кэширует приложение и данные иероглифов для офлайн-работы.
// Имя кэша привязано к номеру сборки: когда выходит новая версия, старый кэш
// автоматически удаляется при активации нового SW — на устройство не оседает
// устаревший index.html/библиотеки.
const VERSION = '1.13.10';
const CACHE = `hanzi-trainer-${VERSION}`;
// Отдельный ПОСТОЯННЫЙ кэш синтезированной озвучки (Google-TTS): не привязан к версии,
// поэтому переживает обновления — офлайн-озвучка работает, повторные проигрывания идут из кэша.
const TTS_CACHE = 'hanzi-trainer-tts';

const LIBS = [
  'https://cdn.jsdelivr.net/npm/hanzi-writer@3.6/dist/hanzi-writer.min.js',
  'https://cdn.jsdelivr.net/npm/pinyin-pro@3.29.4/dist/index.min.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      // Одна недоступная CDN-библиотека не должна отменять установку всего SW:
      // приложение всё равно сможет загрузить её из сети при первом онлайн-запуске.
      .then((c) => Promise.allSettled(LIBS.map((url) => c.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Не удаляем TTS_CACHE — озвучка должна переживать обновление версии.
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== TTS_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Сеть с запасом в кэш:
// - index.html и sw-файлы — всегда пробуем сеть (чтобы не оставаться на старой версии приложения);
// - встроенные библиотеки и данные иероглифов — кэшируем навсегда (быстро + офлайн).
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;

  if (/hanzi-writer-data/.test(url.href)) {
    e.respondWith(
      caches.open(CACHE).then(async (c) => {
        const hit = await c.match(e.request);
        if (hit) return hit;
        const resp = await fetch(e.request);
        if (resp.ok) c.put(e.request, resp.clone());
        return resp;
      })
    );
    return;
  }

  // Google-TTS mp3 — cache-first с запасом в сеть: повторное проигрывание идёт из кэша
  // мгновенно (без повторной загрузки), офлайн отдаём ранее сохранённый (озвучка работает
  // без интернета). Кэш отдельный ПОСТОЯННЫЙ (TTS_CACHE), не привязан к версии сборки.
  if (/translate\.google\.com\/translate_tts/.test(url.href)) {
    e.respondWith(
      caches.open(TTS_CACHE).then(async (c) => {
        const hit = await c.match(e.request);
        if (hit) return hit;
        const resp = await fetch(e.request);
        if (resp.ok) c.put(e.request, resp.clone()).catch(() => {});
        return resp;
      })
    );
    return;
  }

  // html/фреймы с того же origin — network-first: каждую перезагрузку сверяемся с сетью,
  // чтобы новая версия index.html появлялась без ручной чистки кэша.
  const sameOrigin = url.origin === location.origin;
  const isPage = e.request.mode === 'navigate' || (/\.html?$/.test(url.pathname) && sameOrigin);

  if (isPage) {
    e.respondWith(
      fetch(e.request)
        .then((resp) => {
          if (resp.ok) {
            const cl = resp.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', cl));
          }
          return resp;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then((hit) => {
      const fetched = fetch(e.request)
        .then((resp) => {
          if (resp.ok && (sameOrigin || /jsdelivr|unpkg/.test(url.host))) {
            const cl = resp.clone();
            caches.open(CACHE).then((c) => c.put(e.request, cl));
          }
          return resp;
        })
        .catch(() => hit);
      return hit || fetched;
    })
  );
});