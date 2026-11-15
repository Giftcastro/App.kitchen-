// Kitchen Co. service worker: shows Kitchen Messages pushed by the push-dispatch
// function and opens the right page when one is tapped. It does not cache anything.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { title: 'Kitchen Co.', body: event.data ? event.data.text() : '' };
  }
  const data = payload.data || {};
  event.waitUntil(
    self.registration.showNotification(payload.title || 'Kitchen Co.', {
      body: payload.body || '',
      icon: '/app-icon.png',
      badge: '/app-icon.png',
      tag: data.messageId || undefined,
      data: { url: typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/messages' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/messages';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const open = clients.find((c) => new URL(c.url).origin === self.location.origin);
      if (open) {
        // The open app routes itself, keeping the customer signed in and in place.
        open.postMessage({ type: 'kitchenco:open', url });
        return open.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
