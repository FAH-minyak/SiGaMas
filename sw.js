// Menyimpan halaman di HP agar bisa dibuka saat offline
const CACHE = "gagal-kemas-v5";
const LIB = "https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js";
const FILES = ["./", "index.html", "config.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "favicon-48.png", LIB];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

// Ambil versi terbaru dulu; jika offline pakai yang tersimpan
self.addEventListener("fetch", e => {
  const url = e.request.url;
  if (e.request.method !== "GET" || !(url.startsWith(self.location.origin) || url === LIB)) return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) {
        const salinan = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, salinan));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
