/* Notifications only: private pages and API responses are never cached. */
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
 let data = {}; try { data = event.data ? event.data.json() : {}; } catch {}
 let url = new URL('/', self.location.origin);
 try { url = new URL(typeof data.url === 'string' ? data.url : '/', self.location.origin); } catch {}
 event.waitUntil(self.registration.showNotification('朝夕小记', {
  body: typeof data.body === 'string' ? data.body : '你们的手账有新动态，打开看看吧。',
  icon: '/icons/icon-192.png', badge: '/icons/icon-192.png',
  tag: typeof data.tag === 'string' ? data.tag : 'chaoxi-update',
  data: {url: url.origin === self.location.origin ? url.href : self.location.origin + '/'}
 }));
});
self.addEventListener('notificationclick', event => {
 event.notification.close();
 event.waitUntil((async () => {
  const url = new URL(event.notification.data?.url || '/', self.location.origin);
  if (url.origin !== self.location.origin) return;
  const windows = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
  for (const client of windows) {
   if (new URL(client.url).origin === self.location.origin) {
    await client.navigate(url.href); await client.focus(); return;
   }
  }
  await self.clients.openWindow(url.href);
 })());
});
