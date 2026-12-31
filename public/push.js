// אסתי בר מתכונים: הרשמה להתראת הטיפ היומי, ופתיחת הטיפ כשנכנסים מההתראה.
(() => {
  const LS = 'eb_push';
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const b64u = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };

  const MOCK = `<div class="nmock" aria-hidden="true"><img src="/icon-96.png" alt=""><div><div class="nmh"><b>💡 הטיפ היומי</b><span>עכשיו</span></div><div class="nmb">לחצי כאן כדי לחשוף את הטיפ היומי!</div><div class="nms">אסתי בר מתכונים</div></div></div>`;
  let dlg;
  function open(html) {
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'pushD'; dlg.className = 'pdlg pushd';
      document.body.append(dlg);
      dlg.addEventListener('click', (x) => { if (x.target === dlg || x.target.closest('[data-x]')) dlg.close(); });
    }
    dlg.innerHTML = `<div class="aih"><h3>🔔 הטיפ היומי</h3><button class="circ" type="button" data-x aria-label="סגירה">×</button></div>${html}`;
    if (!dlg.open) dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', '');
  }
  const msg = (t) => { const m = dlg && dlg.querySelector('.pmsg'); if (m) m.textContent = t; };

  async function reg() {
    const r = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    return r;
  }
  async function currentSub() {
    if (!supported) return null;
    const r = await navigator.serviceWorker.getRegistration('/');
    return r ? r.pushManager.getSubscription() : null;
  }
  async function post(path, body) {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || 'failed');
    return j;
  }

  async function subscribe() {
    msg('רגע…');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { msg('לא אישרת התראות, אז לא נשלח כלום. אפשר לנסות שוב מתי שתרצי.'); return; }
      const k = await (await fetch('/api/push/key')).json();
      if (!k.key) throw new Error('nokey');
      const r = await reg();
      let s = await r.pushManager.getSubscription();
      if (!s) s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(k.key) });
      await post('/api/push/subscribe', s.toJSON());
      localStorage.setItem(LS, '1');
      document.dispatchEvent(new CustomEvent('eb:push'));
      show();
    } catch (e) {
      msg('משהו לא עבד. נסי שוב עוד רגע.');
    }
  }
  async function unsubscribe() {
    msg('רגע…');
    try {
      const s = await currentSub();
      if (s) { await post('/api/push/unsubscribe', { endpoint: s.endpoint }).catch(() => {}); await s.unsubscribe(); }
      localStorage.removeItem(LS);
      open('<p>הפסקנו. לא יגיעו יותר התראות על הטיפ היומי.</p><p class="pmsg"></p>');
    } catch (e) { msg('משהו לא עבד. נסי שוב עוד רגע.'); }
  }
  async function test() {
    msg('שולחת…');
    try {
      const s = await currentSub();
      if (!s) throw new Error('nosub');
      await post('/api/push/test', { endpoint: s.endpoint });
      msg('נשלחה. ההתראה תקפוץ עוד כמה שניות.');
    } catch (e) { msg(e.message === 'wait' ? 'אפשר לשלוח דוגמה פעם בדקה.' : 'לא הצלחתי לשלוח דוגמה כרגע.'); }
  }

  async function show() {
    if (isIOS && !standalone) {
      open(`<p>כל בוקר ב־8:00 תקפוץ לך התראה כזאת, ובלחיצה עליה נפתח הטיפ של היום:</p>${MOCK}
<p><b>באייפון צריך קודם להוסיף את האתר למסך הבית:</b></p>
<ol class="psteps"><li>לוחצים בספארי על כפתור השיתוף <span aria-hidden="true">⬆️</span></li><li>בוחרים "הוספה למסך הבית"</li><li>פותחים את האתר מהאייקון החדש, ולוחצים כאן שוב</li></ol>`);
      return;
    }
    if (!supported) {
      open('<p>הדפדפן הזה לא יודע לקבל התראות. אפשר לנסות מכרום או מספארי בגרסה עדכנית.</p>');
      return;
    }
    const s = await currentSub().catch(() => null);
    if (s && Notification.permission === 'granted') {
      open(`<p class="pok">✓ את רשומה. כל בוקר ב־8:00 תקפוץ לך התראה עם הטיפ היומי.</p>
<div class="pbtns"><button type="button" class="btn pri" data-pt>שלחי לי דוגמה עכשיו</button><button type="button" class="btn ghost" data-pu>להפסיק את ההתראות</button></div><p class="pmsg" role="status"></p>`);
      return;
    }
    if (Notification.permission === 'denied') {
      open('<p>ההתראות חסומות לאתר הזה בדפדפן. כדי לקבל את הטיפ צריך לאפשר התראות בהגדרות האתר בדפדפן, ואז ללחוץ כאן שוב.</p>');
      return;
    }
    open(`<p>כל בוקר ב־8:00 תקפוץ לך התראה כזאת, ולחיצה עליה פותחת את הטיפ של היום:</p>${MOCK}
<p class="psm">זה בחינם, ואפשר להפסיק מתי שרוצים.</p>
<div class="pbtns"><button type="button" class="btn pri" data-ps>כן, אני רוצה</button></div><p class="pmsg" role="status"></p>`);
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('#pushBtn,[data-push]')) { e.preventDefault(); show(); return; }
    if (!dlg || !dlg.contains(e.target)) return;
    if (e.target.closest('[data-ps]')) subscribe();
    else if (e.target.closest('[data-pu]')) unsubscribe();
    else if (e.target.closest('[data-pt]')) test();
  });

  // מי שהגיעה מלחיצה על ההתראה: מגיעים ישר לטיפ היומי ופותחים אותו
  let going = false, doneAt = 0;
  function goTip() {
    if (going || Date.now() - doneAt < 6000) return; going = true;
    const onHome = location.pathname === '/' && (!location.hash || location.hash === '#home');
    if (!onHome) { location.href = '/?tip=1#home'; return; }
    let n = 0;
    const t = setInterval(() => {
      const b = document.getElementById('tipBtn');
      if (b) {
        clearInterval(t);
        b.scrollIntoView({ block: 'center' });
        setTimeout(() => { if (!document.querySelector('dialog[open]')) b.click(); doneAt = Date.now(); going = false; }, 450);
        if (/[?&]tip=1\b/.test(location.search)) history.replaceState(history.state, '', location.pathname + location.search.replace(/[?&]tip=1\b/, '').replace(/^&/, '?') + location.hash);
      } else if (++n > 150) { clearInterval(t); going = false; }
    }, 150);
  }
  if (/[?&]tip=1\b/.test(location.search)) goTip();
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'eb:tip') goTip(); });
})();
