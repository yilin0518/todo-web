// Minimal service worker to enable PWA "Add to Home Screen" without stale API caching
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Always let API requests and navigations go straight to network for real-time cloud sync
  if (event.request.url.includes('/api/')) return;
});
