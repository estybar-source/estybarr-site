// אסתי בר מתכונים: הרשמה להתראות (הטיפ היומי, מתכון חדש), ופתיחת הטיפ או המתכון כשנכנסים מההתראה.
(() => {
  const LS = 'eb_push';
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const b64u = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };

  const mock = (title, body) => `<div class="nmock" aria-hidden="true"><img src="/icon-96.png" alt=""><div><div class="nmh"><b>${title}</b><span>עכשיו</span></div><div class="nmb">${body}</div><div class="nms">אסתי בר מתכונים</div></div></div>`;
  const newest = () => { try { const R = window.EB && window.EB.R; return R && R[0] && R[0].title ? R[0].title : 'מיני טארטלטים במילוי קרמל מלוח'; } catch (e) { return 'מתכון חדש'; } };
  const IOS_STEPS = `<p>עוד לא? ככה מוסיפים:</p>
<ol class="psteps"><li>לוחצים בספארי על כפתור השיתוף <span aria-hidden="true">⬆️</span></li><li>בוחרים "הוספה למסך הבית"</li><li>פותחים את האתר <b>מהאייקון החדש</b>, ולוחצים כאן שוב</li></ol>
<p class="pimp"><b>חשוב: ההתראה עובדת רק מהאייקון שבמסך הבית. פתחי את האתר משם ולחצי שוב על 'הפעילי התראה'.</b></p>`;
  // הטקסטים של שני סוגי ההתראות
  const T = {
    tip: {
      head: '🔔 הטיפ היומי', ls: LS,
      mock: () => mock('💡 הטיפ היומי', 'לחצי כאן כדי לחשוף את הטיפ היומי!'),
      ios: 'כל בוקר ב־8:00 תקפוץ לך התראה כזאת, ובלחיצה עליה נפתח הטיפ של היום:',
      intro: 'כל בוקר ב־8:00 תקפוץ לך התראה כזאת, ולחיצה עליה פותחת את הטיפ של היום:',
      ask: 'כדי לא לפספס אף טיפ, לחצי כאן ונשלח לך אותו כל בוקר ב־8:00.',
      done: 'כבר הוספת את האתר למסך הבית והפעלת שם התראה? אז הכל מוכן, והטיפ יגיע אלייך כל בוקר ב־8:00.',
      mark: 'את מקבלת את הטיפ היומי כל בוקר',
      offer: 'רוצה לקבל גם את הטיפ היומי כל בוקר?',
      on: '✓ את רשומה! כל בוקר ב־8:00 תקפוץ לך התראה, ולחיצה עליה תביא אותך ישר לטיפ של היום.',
      go: 'לטיפ של היום',
      sure: 'בטוחה? בלי ההתראה קל לפספס טיפים.',
      off: 'הפסקנו. לא יגיעו יותר התראות על הטיפ היומי.',
    },
    rec: {
      head: '🔔 מתכון חדש', ls: 'eb_push_rec',
      mock: () => mock('🍰 מתכון חדש באתר!', esc(newest()) + '. לחצי כדי לראות'),
      ios: 'בכל פעם שעולה מתכון חדש תקפוץ לך התראה כזאת, ובלחיצה עליה נפתח המתכון:',
      intro: 'בכל פעם שעולה מתכון חדש תקפוץ לך התראה כזאת, ולחיצה עליה פותחת את המתכון:',
      ask: 'רוצה לדעת ראשונה על כל מתכון חדש? לחצי כאן ונשלח לך התראה.',
      done: 'כבר הוספת את האתר למסך הבית והפעלת שם התראה? אז הכל מוכן, ותקבלי התראה על כל מתכון חדש.',
      mark: 'את מקבלת התראה על כל מתכון חדש',
      offer: 'רוצה לדעת ראשונה גם על כל מתכון חדש?',
      on: '✓ את רשומה! בכל פעם שעולה מתכון חדש תקפוץ לך התראה, ולחיצה עליה תפתח את המתכון.',
      go: '',
      sure: 'בטוחה? בלי ההתראה קל לפספס מתכונים חדשים.',
      off: 'הפסקנו. לא יגיעו יותר התראות על מתכונים חדשים.',
    },
  };
  let dlg, topic = 'tip';
  function open(html) {
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'pushD'; dlg.className = 'pdlg pushd';
      document.body.append(dlg);
      dlg.addEventListener('click', (x) => { if (x.target === dlg || x.target.closest('[data-x]')) dlg.close(); });
    }
    dlg.innerHTML = `<div class="aih"><h3>${T[topic].head}</h3><button class="circ" type="button" data-x aria-label="סגירה">×</button></div>${html}`;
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
  async function status(s) {
    try {
      const j = await post('/api/push/status', { endpoint: s.endpoint });
      for (const k of ['tip', 'rec']) localStorage.setItem(T[k].ls, j[k] ? '1' : '');
      return { tip: !!j.tip, rec: !!j.rec };
    } catch (e) { return { tip: localStorage.getItem(T.tip.ls) === '1', rec: localStorage.getItem(T.rec.ls) === '1' }; }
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
      await post('/api/push/subscribe', { ...s.toJSON(), topic });
      localStorage.setItem(T[topic].ls, '1');
      document.dispatchEvent(new CustomEvent('eb:push'));
      markLines();
      show(topic);
    } catch (e) {
      msg('משהו לא עבד. נסי שוב עוד רגע.');
    }
  }
  async function unsubscribe() {
    msg('רגע…');
    try {
      const s = await currentSub();
      if (s) {
        await post('/api/push/unsubscribe', { endpoint: s.endpoint, topic }).catch(() => {});
        const st = await post('/api/push/status', { endpoint: s.endpoint }).catch(() => null);
        if (st && !st.tip && !st.rec) await s.unsubscribe();
      }
      localStorage.removeItem(T[topic].ls);
      markLines();
      open(`<p>${T[topic].off}</p><p class="pmsg"></p>`);
    } catch (e) { msg('משהו לא עבד. נסי שוב עוד רגע.'); }
  }

  async function show(which) {
    topic = which === 'rec' ? 'rec' : 'tip';
    const t = T[topic];
    if (isIOS && !standalone) { open(`<p>${t.ios}</p>${t.mock()}<p>${t.done}</p>${IOS_STEPS}`); return; }
    if (!supported) { open('<p>הדפדפן הזה לא יודע לקבל התראות. אפשר לנסות מכרום או מספארי בגרסה עדכנית.</p>'); return; }
    const s = await currentSub().catch(() => null);
    const st = s && Notification.permission === 'granted' ? await status(s) : null;
    if (st && st[topic]) {
      const other = topic === 'tip' ? 'rec' : 'tip';
      const offer = st[other] ? '' : `<button type="button" class="tpush tpush2 pother" data-po="${other}">${T[other].offer} <u>הפעילי התראה</u></button>`;
      open(`<p class="pok">${t.on}</p>${t.go ? `<div class="pbtns"><button type="button" class="btn pri" data-pg>${t.go}</button></div>` : ''}${offer}<button type="button" class="pstop" data-pq>הפסקת ההתראות</button><p class="pmsg" role="status"></p>`);
      return;
    }
    if (Notification.permission === 'denied') {
      open('<p>ההתראות חסומות לאתר הזה בדפדפן. כדי לקבל אותן צריך לאפשר התראות בהגדרות האתר בדפדפן, ואז ללחוץ כאן שוב.</p>');
      return;
    }
    open(`<p>${t.intro}</p>${t.mock()}<p>${t.ask}</p><div class="pbtns"><button type="button" class="btn pri" data-ps>כן, אני רוצה</button></div><p class="pmsg" role="status"></p>`);
  }
  function sure() {
    open(`<p>${T[topic].sure}</p><div class="pbtns"><button type="button" class="btn pri" data-x>להשאיר את ההתראות</button></div><button type="button" class="pstop" data-pu>להפסיק בכל זאת</button><p class="pmsg" role="status"></p>`);
  }

  document.addEventListener('click', (e) => {
    const pb = !(dlg && dlg.contains(e.target)) && e.target.closest('#pushBtn,[data-push]');
    if (pb) { e.preventDefault(); show(pb.dataset.push); return; }
    if (!dlg || !dlg.contains(e.target)) return;
    if (e.target.closest('[data-ps]')) subscribe();
    else if (e.target.closest('[data-pq]')) sure();
    else if (e.target.closest('[data-pu]')) unsubscribe();
    else if (e.target.closest('[data-po]')) { topic = e.target.closest('[data-po]').dataset.po === 'rec' ? 'rec' : 'tip'; subscribe(); }
    else if (e.target.closest('[data-pg]')) { dlg.close(); doneAt = 0; goTip(); }
  });

  // מי שכבר רשומה: השורות של "הפעילי התראה" מראות שהיא כבר מקבלת
  function markLines() {
    const granted = supported && Notification.permission === 'granted';
    document.querySelectorAll('#pushBtn,[data-push]').forEach((b) => {
      const k = b.dataset.push === 'rec' ? 'rec' : 'tip';
      const on = granted && localStorage.getItem(T[k].ls) === '1';
      if (on && b.dataset.on !== '1') {
        if (!b.dataset.orig) b.dataset.orig = b.innerHTML;
        b.dataset.on = '1';
        b.innerHTML = `<span aria-hidden="true">✓</span> ${T[k].mark}`;
      } else if (!on && b.dataset.on === '1') {
        b.dataset.on = ''; b.innerHTML = b.dataset.orig || b.innerHTML;
      }
    });
  }
  let mq = 0;
  new MutationObserver(() => { if (!mq) mq = requestAnimationFrame(() => { mq = 0; markLines(); }); }).observe(document.body, { childList: true, subtree: true });
  markLines();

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
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => {
    const d = e.data || {};
    if (d.type === 'eb:tip') { goTip(); return; }
    if (d.type !== 'eb:go' || !d.url) return;
    const u = new URL(d.url, location.origin);
    if (u.origin !== location.origin) return;
    if (/[?&]tip=1\b/.test(u.search)) { goTip(); return; }
    if (u.pathname + u.hash !== location.pathname + location.hash) location.href = u.pathname + u.search + u.hash;
  });
})();
