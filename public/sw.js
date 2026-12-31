// אסתי בר מתכונים: התראת "הטיפ היומי".
// ההתראה נשלחת בלי תוכן. כאן בודקים מה נשלח (טיפ או מתכון חדש) ומציגים את הטקסט. לחיצה פותחת את הטיפ או את המתכון.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
const TIP = { title: '💡 הטיפ היומי', body: 'לחצי כאן כדי לחשוף את הטיפ היומי!', tag: 'daily-tip', url: '/?tip=1#home' };
// counts only: which kind of notification was shown or tapped, nothing about who
const ping = (k) => fetch('/api/track', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ e: [['push', k]] }), keepalive: true }).catch(() => {});
async function what() {
  try {
    const sub = await self.registration.pushManager.getSubscription();
    if (!sub) return TIP;
    const r = await fetch('/api/push/last', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
    const j = await r.json();
    if (j && j.kind === 'rec' && j.ref && j.ref.id) {
      return { title: '🍰 מתכון חדש באתר!', body: `${j.ref.title || 'מתכון חדש'}. לחצי כדי לראות`, tag: 'new-recipe', url: '/r/' + encodeURIComponent(j.ref.id) };
    }
  } catch (e) {}
  return TIP;
}
self.addEventListener('push', (e) => {
  e.waitUntil(what().then((n) => { ping((n.tag === 'new-recipe' ? 'rec' : 'tip') + '_shown'); return n; }).then((n) => self.registration.showNotification(n.title, {
    body: n.body,
    icon: '/icon-192.png',
    badge: '/icon-96.png',
    dir: 'rtl',
    lang: 'he',
    tag: n.tag,
    renotify: true,
    data: { url: n.url },
  })));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(ping((e.notification.tag === 'new-recipe' ? 'rec' : 'tip') + '_open'));
  const url = new URL((e.notification.data && e.notification.data.url) || '/?tip=1#home', self.location.origin).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).origin === self.location.origin) {
        try { await c.focus(); } catch (x) {}
        c.postMessage({ type: 'eb:go', url });
        return;
      }
    }
    const w = await self.clients.openWindow(url);
    if (w) setTimeout(() => { try { w.postMessage({ type: 'eb:go', url }); } catch (x) {} }, 1500);
  })());
});
