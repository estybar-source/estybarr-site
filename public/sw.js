// אסתי בר מתכונים: התראת "הטיפ היומי".
// ההתראה נשלחת בלי תוכן, והטקסט קבוע כאן. לחיצה פותחת את האתר עם הטיפ של היום.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  e.waitUntil(self.registration.showNotification('💡 הטיפ היומי', {
    body: 'לחצי כאן כדי לחשוף את הטיפ היומי!',
    icon: '/icon-192.png',
    badge: '/icon-96.png',
    dir: 'rtl',
    lang: 'he',
    tag: 'daily-tip',
    renotify: true,
    data: { url: '/?tip=1#home' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/?tip=1#home', self.location.origin).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin) {
        try { await c.focus(); } catch (x) {}
        c.postMessage({ type: 'eb:tip' });
        return;
      }
    }
    const w = await self.clients.openWindow(url);
    if (w) setTimeout(() => { try { w.postMessage({ type: 'eb:tip' }); } catch (x) {} }, 1500);
  })());
});
