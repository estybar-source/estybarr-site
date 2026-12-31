// Sign-in with an email code, favorites/likes saved to the account, comments,
// real coupons and anonymous view counts. Runs after the main script in index.html
// and uses the helpers it shares as window.EB (R, route, ls, toast, esc, $, $$). If the server part is
// not active yet, everything stays as it was.
(() => {
  const EB = window.EB;
  if (!EB) return;
  const { route, ls, toast, esc, $, $$, COUPONS } = EB;
  const S = { me: null, cfg: { signin: false, comments: false, coupons: [] }, step: 'email', email: '' };
  // preview only: ?demo=1 on the workers.dev preview shows the sign-in flow without sending email
  const DEMO = /\.workers\.dev$/.test(location.hostname) && /[?&]demo=1/.test(location.search);
  const post = (u, d) =>
    fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(d || {}) })
      .then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
  const getj = (u) => fetch(u, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  // ---------- consent for one anonymous cookie (her wording, Dec 27) ----------
  const CK = {
    get: () => { try { return localStorage.getItem('eb_consent') || ''; } catch (e) { return ''; } },
    set: (v) => { try { localStorage.setItem('eb_consent', v); } catch (e) {} },
  };
  const rnd = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  let VIDC = null;
  function visitorId() {
    if (CK.get() !== 'yes') return null;
    const m = document.cookie.match(/(?:^|;\s*)eb_vid=([a-f0-9]{24})/);
    let v = (m && m[1]) || VIDC;
    if (!v) { v = rnd(); document.cookie = `eb_vid=${v}; Max-Age=31536000; Path=/; SameSite=Lax; Secure`; }
    VIDC = v;
    return v;
  }
  function sessionId() {
    try {
      const now = Date.now(), last = +sessionStorage.getItem('eb_st') || 0;
      let sid = sessionStorage.getItem('eb_sid');
      if (!sid || now - last > 30 * 60e3) { sid = rnd(); sessionStorage.setItem('eb_sid', sid); }
      sessionStorage.setItem('eb_st', String(now));
      return sid;
    } catch (e) { return null; }
  }

  // ---------- anonymous counts ----------
  const q = [];
  let qt = null;
  // for the "on the site now" count: a random number that lives only while the page is open, never saved
  const LIVE = Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x.toString(16).padStart(2, '0')).join('');
  const send = () => {
    qt = null;
    if (!q.length) return;
    const vid = visitorId();
    const b = JSON.stringify({ e: q.splice(0, 10), l: LIVE, ...(vid ? { v: vid, s: sessionId() } : {}) });
    try {
      if (!(navigator.sendBeacon && navigator.sendBeacon('/api/track', new Blob([b], { type: 'application/json' }))))
        fetch('/api/track', { method: 'POST', body: b, headers: { 'content-type': 'application/json' }, keepalive: true });
    } catch (e) {}
    if (q.length) qt = setTimeout(send, 50);
  };
  const hit = (k, v, n) => { if (DEMO) return; q.push(n === undefined ? [k, v] : [k, v, n]); if (!qt) qt = setTimeout(send, 400); }; // the preview demo counts nothing
  addEventListener('pagehide', () => { leaveView(); if (qt) { clearTimeout(qt); } send(); });
  try {
    const d = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem('eb_day') !== d) {
      localStorage.setItem('eb_day', d); hit('visitor', '-');
      // once a day, with no id: where the visit came from, which device, first visit or back again
      const ref = (() => { try { return document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) { return ''; } })();
      const utm = (new URLSearchParams(location.search).get('utm_source') || '').toLowerCase();
      const src = /insta|^ig$/.test(utm) || /instagram\.com$/.test(ref) ? 'instagram'
        : /whatsapp|^wa$/.test(utm) || /whatsapp\.com$|^wa\.me$/.test(ref) ? 'whatsapp'
        : /facebook|^fb$/.test(utm) || /facebook\.com$|^fb\.me$/.test(ref) ? 'facebook'
        : /tiktok/.test(utm + ref) ? 'tiktok' : /pinterest/.test(utm + ref) ? 'pinterest'
        : /mail|newsletter/.test(utm) || /mail\./.test(ref) ? 'email'
        : /google|bing|duckduckgo|yahoo/.test(utm + ref) ? 'google'
        : !ref || ref === location.hostname ? 'direct' : 'other';
      hit('src', src);
      const ua = navigator.userAgent;
      hit('dev', /iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'tablet' : /Mobi|Android|iPhone/i.test(ua) ? 'phone' : 'computer');
      hit('ret', localStorage.getItem('eb_first') ? 'back' : 'new');
      if (!localStorage.getItem('eb_first')) localStorage.setItem('eb_first', d);
    }
  } catch (e) {}
  // which recipe tools get used: once per recipe page view
  const used = new Set();
  const tool = (k) => { const key = k + '|' + location.hash; if (used.has(key)) return; used.add(key); const h = location.hash.slice(1); hit('tool', k, h.startsWith('r-') ? h.slice(2) : '-'); };
  document.addEventListener('change', (e) => { if (e.target.closest && e.target.closest('.ing input')) tool('tick'); }, true);
  document.addEventListener('click', (e) => {
    if (e.target.closest('.step')) tool('step');
    else if (e.target.closest('#cook')) tool('cook');
    else if (e.target.closest('[data-ai]')) tool('ai');
    else if (e.target.closest('a[href^="print.html"]')) tool('print');
  }, true);
  addEventListener('hashchange', () => used.clear());
  let lastView = '';
  const V = { key: '', start: 0, hidden: 0, hidAt: 0, depth: 0 };
  const viewKey = (h) => (h.startsWith('r-') ? h.slice(2) : /^(home|recipes|coupons|me)$/.test(h) ? h : '');
  function leaveView() {
    if (!V.key || !V.start) return;
    const ms = Date.now() - V.start - V.hidden - (V.hidAt ? Date.now() - V.hidAt : 0);
    if (ms >= 2000) hit('time', V.key, Math.round(ms / 1000));
    V.start = 0;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { V.hidAt = Date.now(); } else if (V.hidAt) { V.hidden += Date.now() - V.hidAt; V.hidAt = 0; }
  });
  addEventListener('scroll', () => {
    if (!V.key) return;
    const d = document.documentElement, max = d.scrollHeight - innerHeight;
    const pct = max <= 0 ? 100 : Math.min(100, Math.round((scrollY / max) * 100));
    for (const t of [25, 50, 75, 100]) if (pct >= t - 2 && V.depth < t) { V.depth = t; hit('scroll', V.key, t); }
  }, { passive: true });
  const viewNow = () => {
    const h = location.hash.slice(1) || 'home';
    if (h === lastView) return;
    leaveView();
    lastView = h;
    Object.assign(V, { key: viewKey(h), start: Date.now(), hidden: 0, hidAt: document.visibilityState === 'hidden' ? Date.now() : 0, depth: 0 });
    if (h.startsWith('r-')) { hit('recipe', h.slice(2)); seenRecipe(h.slice(2)); }
    else if (/^(home|recipes|coupons|me)$/.test(h)) hit('page', h);
  };
  let played = '';
  window.addEventListener('play', (e) => {
    if (!(e.target instanceof HTMLVideoElement)) return;
    const h = location.hash.slice(1);
    if (h.startsWith('r-') && played !== h) { played = h; hit('video', h.slice(2)); }
  }, true);
  addEventListener('hashchange', () => { played = ''; vq.clear(); });
  const vq = new Set();
  window.addEventListener('timeupdate', (e) => {
    const v = e.target;
    if (!(v instanceof HTMLVideoElement) || !v.duration) return;
    const h = location.hash.slice(1);
    if (!h.startsWith('r-')) return;
    const pct = (v.currentTime / v.duration) * 100;
    for (const t of [25, 50, 75, 100]) if (pct >= (t === 100 ? 97 : t) && !vq.has(t)) { vq.add(t); hit('vprog', h.slice(2), t); }
  }, true);
  // coupons: seen, code copied, went to the store
  const seenCp = new Set();
  const cpObs = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((en) => {
    if (!en.isIntersecting) return;
    const c = en.target.querySelector('.cpy'); const code = c && c.dataset.c;
    if (code && !seenCp.has(code + location.hash)) { seenCp.add(code + location.hash); hit('cp_view', code); }
  }), { threshold: 0.6 }) : null;
  document.addEventListener('click', (e) => {
    const c = e.target.closest('.cpy'); if (c && c.dataset.c) { hit('cp_copy', c.dataset.c); return; }
    const g = e.target.closest('.cpgo'); if (g) { const k = g.closest('.cp'); const code = k && k.querySelector('.cpy'); if (code && code.dataset.c) hit('cp_go', code.dataset.c); return; }
    const t = e.target.closest('[data-ev]'); if (t) hit('ev', String(t.dataset.ev).toLowerCase().slice(0, 64));
  }, true);

  // each question sent to the AI is counted (the question itself is not sent here)
  window.addEventListener('submit', (e) => { if (e.target.id === 'aiF') { const h = location.hash.slice(1); hit('ask', h.startsWith('r-') ? h.slice(2) : '-'); } }, true);
  // ---------- server sync of likes and favorites ----------
  const curId = () => { const h = location.hash.slice(1); return h.startsWith('r-') ? h.slice(2) : ''; };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#like,#save,#share');
    if (!b) return;
    const id = curId();
    if (!id) return;
    if (b.id === 'share') { hit('share', id); return; }
    const on = b.getAttribute('aria-pressed') === 'true';
    const k = b.id === 'like' ? 'like' : 'fav';
    if (on) hit(k, id);
    if (S.me && !DEMO) post('/api/me/toggle', { k, id, on });
    if (on && !S.me && S.cfg.signin) setTimeout(() => nudge('fav'), 700);
  });
  // the heart on a recipe card (index.html sends eb:fav): same as the save button on the recipe page
  document.addEventListener('eb:fav', (e) => {
    const d = e.detail || {}; if (!d.id) return;
    if (d.on) hit('fav', d.id);
    if (S.me && !DEMO) post('/api/me/toggle', { k: 'fav', id: d.id, on: !!d.on });
    if (d.on && !S.me && S.cfg.signin) setTimeout(() => nudge('fav'), 700);
  });
  // searches
  window.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.id === 'hs' || f.id === 'rs') { const v = (f.querySelector('input') || {}).value || ''; if (v.trim()) hit('search', v.trim().slice(0, 60)); }
  }, true);

  // ---------- sign-in sheet ----------
  const sheet = $('#sheet');
  const openSheet = () => { hit('nudge', 'open'); hideBar(); renderSheet(); sheet.showModal ? sheet.showModal() : null; };
  function renderSheet(msg) {
    const step = S.step;
    if (step === 'name') {
      sheet.innerHTML = `<button type="button" class="circ shx" id="shX" aria-label="סגירה">×</button><h3 id="shT">איך לקרוא לך?</h3>
        <p>השם יופיע באזור האישי שלך וליד התגובות שתכתבי.</p>
        <form id="sfName"><input id="sfNameI" maxlength="40" required placeholder="השם הפרטי שלך" aria-label="השם הפרטי שלך" autocomplete="given-name" value="${esc((S.me && S.me.name) || '')}"><button class="btn pri" type="submit">שמירה</button></form>
        <p><button type="button" class="lk" id="sfSkip">${S.me && S.me.name ? 'ביטול' : 'דילוג'}</button></p>`;
      const i = sheet.querySelector('input'); if (i) setTimeout(() => i.focus(), 50);
      return;
    }
    sheet.innerHTML = `<button type="button" class="circ shx" id="shX" aria-label="סגירה">×</button><h3 id="shT">התחברות לאתר</h3>
      ${step === 'email'
        ? `<p>רוצה לחזור אל המתכונים שאהבת שוב ושוב? התחברי לאתר תוך 3 שניות.</p>
           ${S.cfg.google ? `<button type="button" class="btn sec gbtn" id="sfG"><svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>התחברי לאתר עם Google</button>${S.mail ? '' : '<p class="sfor"><button type="button" class="lk" id="sfMail">אין לך Google? התחברי עם קוד במייל</button></p>'}` : ''}
           <label class="axlbl" for="sfE"${S.cfg.google && !S.mail ? ' hidden' : ''}>כתובת המייל שלך</label><form id="sf"${S.cfg.google && !S.mail ? ' hidden' : ''}><input id="sfE" type="email" required placeholder="name@example.com" aria-label="כתובת מייל" autocomplete="email" value="${esc(S.email)}"><button class="btn pri" type="submit">שליחת קוד</button></form>`
        : `<p>שלחתי קוד ל־<b dir="ltr">${esc(S.email)}</b>. כדאי לבדוק גם בקידומי מכירות ובספאם.</p>${DEMO ? '<p class="sfmsg">תצוגה מקדימה: לא נשלח מייל. אפשר לכתוב 123456.</p>' : ''}
           <label class="axlbl" for="sfC">הקוד שקיבלת במייל</label><form id="sf"><input id="sfC" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="123456" aria-label="הקוד מהמייל" dir="ltr"><button class="btn pri" type="submit">כניסה</button></form>
           <p><button type="button" class="lk" id="sfBack">למייל אחר או לקוד חדש</button></p>`}
      ${msg ? `<p class="sfmsg" role="alert">${esc(msg)}</p>` : ''}
      <p class="sfp"><a href="/privacy.html" target="_blank" rel="noopener">מדיניות הפרטיות</a></p>`;
    const i = sheet.querySelector('input');
    if (i && !matchMedia('(pointer:coarse)').matches) setTimeout(() => i.focus(), 50);
  }
  const ERR = {
    bad_email: 'כתובת המייל לא נראית תקינה.',
    signin_off: 'הכניסה עם מייל עוד לא פעילה. בינתיים הכול נשמר בטלפון הזה.',
    slow_down: 'יותר מדי ניסיונות. כדאי לנסות שוב בעוד כמה דקות.',
    send_failed: 'לא הצלחתי לשלוח את המייל. כדאי לנסות שוב.',
    bad_code: 'הקוד לא נכון. כדאי לבדוק ולנסות שוב.',
    code_expired: 'הקוד כבר לא בתוקף. אפשר לבקש קוד חדש.',
  };
  window.addEventListener('submit', async (e) => {
    if (e.target.id !== 'sf' || !S.cfg.signin) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    const v = e.target.querySelector('input').value.trim();
    if (S.step === 'email') {
      S.email = v.toLowerCase();
      const nb = $('#sfNews'); S.news = !!(nb && nb.checked);
      const r = DEMO ? { ok: true } : await post('/api/auth/start', { email: S.email });
      if (r.ok) { hit('nudge', 'code'); S.step = 'code'; renderSheet(); } else renderSheet(ERR[r.error] || 'משהו השתבש. כדאי לנסות שוב.');
    } else {
      const r = DEMO ? { ok: v === '123456', error: 'bad_code' } : await post('/api/auth/verify', { email: S.email, code: v });
      if (!r.ok) { renderSheet(ERR[r.error] || 'משהו השתבש. כדאי לנסות שוב.'); return; }
      S.step = 'email';
      sheet.close();
      const m = DEMO ? { user: { email: S.email, name: '', favs: ls.get('eb_fav', []), likes: ls.get('eb_like', []), made: ls.get('eb_made', []), comments: 0 } }
        : await post('/api/me/sync', { favs: ls.get('eb_fav', []), likes: ls.get('eb_like', []), made: ls.get('eb_made', []) });
      if (!m.user) { sheet.showModal && sheet.showModal(); renderSheet('ההתחברות לא נשמרה בדפדפן הזה. כדאי לנסות שוב.'); return; }
      hit('nudge', 'signup');
      hit('signup_from', curId() || (location.hash.slice(1) || 'home'));
      if (S.news) { if (!DEMO) await post('/api/me/news', { on: true }); m.user.news = true; }
      S.news = false;
      setMe(m.user);
      route();
      if (!m.user.name) { S.step = 'name'; renderSheet(); sheet.showModal && sheet.showModal(); }
      else toast(`איזה כיף שהתחברת, ${first(m.user.name)}! המתכונים שאהבת מחכים לך באזור האישי.`);
    }
  }, true);
  sheet.addEventListener('click', (e) => {
    if (e.target.id === 'sfBack') { S.step = 'email'; renderSheet(); }
    if (e.target.id === 'sfMail') { S.mail = true; renderSheet(); setTimeout(() => { const x = sheet.querySelector('input[type=email]'); if (x) x.focus(); }, 50); }
    if (e.target.id === 'sfSkip') { const had = S.me && S.me.name; S.step = 'email'; sheet.close(); if (!had) toast('איזה כיף שהתחברת! אפשר להוסיף שם מתי שתרצי באזור האישי.'); renderSheet(); }
    const g = e.target.closest('#sfG');
    if (g) {
      const nb = $('#sfNews'); const next = (location.hash.slice(1) || 'me').replace(/[^a-z0-9-]/g, '').slice(0, 80) || 'me';
      hit('nudge', 'google');
      if (DEMO) { sheet.close(); setMe({ email: 'lea@example.com', name: 'לאה', favs: ls.get('eb_fav', []), likes: ls.get('eb_like', []), made: ls.get('eb_made', []), comments: 0, news: !!(nb && nb.checked) }); route(); toast('איזה כיף שהתחברת, לאה! המתכונים שאהבת מחכים לך באזור האישי.'); return; }
      location.href = `/api/auth/google?next=${next}${nb && nb.checked ? '&news=1' : ''}`;
    }
  });
  window.addEventListener('submit', async (e) => {
    if (e.target.id !== 'sfName') return;
    e.preventDefault(); e.stopImmediatePropagation();
    const v = ($('#sfNameI').value || '').trim().slice(0, 40);
    if (!v) return;
    const r = DEMO ? { ok: true, name: v } : await post('/api/me/name', { name: v });
    if (!r.ok) { toast('לא הצלחתי לשמור את השם. כדאי לנסות שוב.'); return; }
    const was = S.me.name; S.me.name = r.name || v; S.step = 'email'; sheet.close(); renderSheet();
    toast(was ? 'השם עודכן' : `נעים להכיר, ${first(S.me.name)}! המתכונים שאהבת מחכים לך באזור האישי.`);
    const n = $('#cmN'); if (n && !n.value) n.value = S.me.name;
    route();
  }, true);

  function first(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function meMark() {
    const a = document.querySelector('.circ[href="#me"]');
    if (!a) return;
    a.classList.toggle('on', !!S.me);
    a.setAttribute('aria-label', S.me ? 'האזור האישי, את מחוברת' : 'האזור האישי');
  }
  function setMe(u) {
    S.me = u || null;
    meMark();
    if (S.me) { ls.set('eb_fav', S.me.favs); ls.set('eb_like', S.me.likes); if (S.me.made) ls.set('eb_made', S.me.made); hideBar(); }
  }

  // clicks that open the sheet: when signed in they do something else
  window.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('#ebNm')) { e.stopImmediatePropagation(); S.step = 'name'; renderSheet(); sheet.showModal && sheet.showModal(); return; }
    if (t.closest('#ebOut')) {
      e.stopImmediatePropagation();
      if (!DEMO) await post('/api/auth/logout');
      S.me = null; meMark();
      toast('יצאת מהחשבון. המועדפים נשארים גם בטלפון הזה.');
      route();
      return;
    }
    if (t.closest('#ebDel')) {
      e.stopImmediatePropagation();
      if (!confirm('למחוק את החשבון, המועדפים, הלייקים והתגובות שלך מהאתר? אי אפשר לבטל את זה.')) return;
      const r = await post('/api/me/delete');
      if (r.ok) { S.me = null; toast('החשבון נמחק'); route(); } else toast('לא הצלחתי למחוק. כדאי לנסות שוב.');
      return;
    }
    if (!S.cfg.signin) return;
    const s = t.closest('[data-sign]');
    if (s) {
      e.stopImmediatePropagation();
      if (!S.me) { openSheet(); return; }
      if (s.classList.contains('sw')) {
        const on = s.getAttribute('aria-checked') !== 'true';
        const r = DEMO ? { ok: true } : await post('/api/me/news', { on });
        if (r.ok) { S.me.news = on; s.setAttribute('aria-checked', String(on)); toast(on ? 'מעולה! אשלח לך מייל כשיעלה מתכון חדש' : 'לא אשלח לך יותר מייל על מתכונים חדשים'); }
        else toast('לא הצלחתי לשמור. כדאי לנסות שוב.');
        return;
      }
      const c = $('#cmT'); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.focus(); }
    }
  }, true);

  // comment form: a photo is shrunk in the phone before it is sent, and a reply
  // goes under the comment it answers. Both wait for Esty's approval.
  const CM = { photo: null, parent: null, parentName: '' };
  const shrink = (file) => new Promise((res, rej) => {
    const u = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1080 / Math.max(im.width, im.height));
      const c = document.createElement('canvas');
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      const go = (q) => c.toBlob((b) => (b && b.size > 850000 && q > 0.5 ? go(q - 0.15) : b ? res(b) : rej(new Error('blob'))), 'image/jpeg', q);
      go(0.82);
    };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('img')); };
    im.src = u;
  });
  const cmReady = () => {
    const f = $('#cmp'), t = $('#cmT'); if (!f || !t) return;
    const b = f.querySelector('button[type=submit]'); if (!b || b.dataset.busy) return;
    b.disabled = t.value.trim().length < 2 && !CM.photo;
  };
  window.addEventListener('input', (e) => { if (e.target.id === 'cmT') cmReady(); if (e.target.id === 'cmN') { const a = $('#cmAnon'); if (a) a.remove(); } });
  const clearPhoto = () => { CM.photo = null; setTimeout(cmReady, 0); const i = $('#cmI'); if (i) { i.hidden = true; i.textContent = ''; } const f = $('#cmF'); if (f) f.value = ''; };
  const setParent = (id, name) => {
    CM.parent = id; CM.parentName = name || '';
    const f = $('#cmp'); if (!f) return;
    let r = $('#cmTo');
    if (!id) { if (r) r.remove(); return; }
    if (!r) { r = document.createElement('div'); r.id = 'cmTo'; f.insertBefore(r, $('#cmT')); }
    r.innerHTML = `<span>תשובה ל־${esc(name)}</span><button type="button" id="cmToX">ביטול</button>`;
    const t = $('#cmT'); if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); t.focus(); }
  };
  window.addEventListener('change', async (e) => {
    if (e.target.id !== 'cmF' || !S.cfg.signin || !S.cfg.comments) return;
    e.stopImmediatePropagation();
    const f = e.target.files && e.target.files[0];
    const box = $('#cmI'); box.textContent = ''; CM.photo = null;
    if (!f) { box.hidden = true; return; }
    if (!S.me) { e.target.value = ''; openSheet(); return; }
    try {
      CM.photo = await shrink(f); setTimeout(cmReady, 0);
      const im = document.createElement('img'); im.alt = ''; im.src = URL.createObjectURL(CM.photo);
      const x = document.createElement('button'); x.type = 'button'; x.id = 'cmX'; x.textContent = 'הסרה';
      box.append(im, x); box.hidden = false;
    } catch (er) { e.target.value = ''; toast('לא הצלחתי לפתוח את התמונה. אפשר לנסות תמונה אחרת.'); }
  }, true);

  window.addEventListener('submit', async (e) => {
    if (e.target.id !== 'cmp' || !S.cfg.signin) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!S.cfg.comments) { toast('התגובות באתר ייפתחו בקרוב'); return; }
    const t = $('#cmT'), n = $('#cmN'), id = curId(), btn = e.target.querySelector('button[type=submit]');
    // nothing written and no photo: nothing to send, so no sign-in either
    if (!t || (t.value.trim().length < 2 && !CM.photo)) { if (t) t.focus(); return; }
    if (!S.me) { nudge('cm'); return; }
    // no name written: ask once whether to post without a name
    if (n && !n.value.trim() && !CM.anon) {
      if (!$('#cmAnon')) e.target.querySelector('.cmrow').insertAdjacentHTML('afterend', '<div id="cmAnon" role="group" aria-label="לפרסם בלי שם?"><span>לפרסם בלי שם?</span><button type="button" class="mini" id="cmAnonY">לפרסם כאנונימית</button><button type="button" class="mini ghost" id="cmAnonN">להוסיף שם</button></div>');
      return;
    }
    if (btn) { btn.disabled = true; btn.dataset.busy = '1'; }
    try {
      let photo;
      if (CM.photo) {
        const pr = await fetch('/api/comments/photo', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'image/jpeg' }, body: CM.photo })
          .then((r) => r.json()).catch(() => ({}));
        if (!pr.ok) { toast(pr.error === 'slow_down' ? 'יותר מדי תמונות בשעה האחרונה.' : 'לא הצלחתי להעלות את התמונה. אפשר לנסות שוב.'); return; }
        photo = pr.photo;
      }
      const r = await post('/api/comments', { r: id, body: t.value, name: n ? n.value : '', anon: CM.anon && !(n && n.value.trim()) ? true : undefined, parent: CM.parent || undefined, photo });
      if (r.ok) {
        t.value = ''; clearPhoto(); setParent(null); CM.anon = false;
        toast('התגובה נשלחה. היא תופיע אחרי שאסתי תאשר אותה.');
        if (n) S.me.name = n.value.trim();
      } else toast(r.error === 'slow_down' ? 'יותר מדי תגובות בשעה האחרונה.' : 'לא הצלחתי לשלוח. כדאי לנסות שוב.');
    } finally { if (btn) { delete btn.dataset.busy; } cmReady(); }
  }, true);

  window.addEventListener('click', (e) => {
    if (e.target.id === 'cmToX') { setParent(null); return; }
    if (e.target.id === 'cmAnonY') { CM.anon = true; const a = $('#cmAnon'); if (a) a.remove(); const f = $('#cmp'); if (f) f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); return; }
    if (e.target.id === 'cmAnonN') { const a = $('#cmAnon'); if (a) a.remove(); const n = $('#cmN'); if (n) n.focus(); return; }
    if (e.target.id === 'cmX' && S.cfg.comments) { CM.photo = null; return; } // the main script clears the preview
    if (e.target.closest('.cmpic') && !S.me && S.cfg.comments) { e.preventDefault(); e.stopImmediatePropagation(); nudge('photo'); return; }
    const b = e.target.closest('[data-rp]');
    if (!b) return;
    e.stopImmediatePropagation();
    if (!S.me) { openSheet(); return; }
    setParent(+b.dataset.rp, b.dataset.nm);
  }, true);

  const bubble = (c, own) => `<div class="cmq"><span class="av3" aria-hidden="true">${esc((c.name || 'ג').slice(0, 1))}</span><div class="cmc"><div class="cmbub"><b>${esc(c.name)}</b>${c.body ? `<p>${esc(c.body)}</p>` : ''}${c.photo ? `<img class="cmph" src="${esc(c.photo)}" alt="תמונה מהתגובה" loading="lazy">` : ''}</div><div class="cma"><button type="button" class="lk" data-rp="${own}" data-nm="${esc(c.name)}">להשיב</button></div></div></div>`;
  const esty = (t, own) => `<div class="cmq"><span class="av3 e" aria-hidden="true">א</span><div class="cmc"><div class="cmbub e"><b>אסתי בר<span class="badge">יוצרת המתכון</span></b><p>${esc(t)}</p></div>${own ? `<div class="cma"><button type="button" class="lk" data-rp="${own}" data-nm="אסתי בר">להשיב</button></div>` : ''}</div></div>`;
  function drawComments(list, all) {
    const top = all.filter((c) => !c.parent_id).reverse(); // newest thread first
    const kids = (id) => all.filter((c) => c.parent_id === id);
    list.innerHTML = top.map((c) => {
      const rs = kids(c.id);
      const inner = (c.reply ? esty(c.reply, c.id) : '') + rs.map((r) => bubble(r, c.id) + (r.reply ? esty(r.reply, c.id) : '')).join('');
      return `<article class="cm">${bubble(c, c.id)}${inner ? `<div class="cmr">${inner}</div>` : ''}</article>`;
    }).join('');
  }

  // ---------- cookie banner (approved text) and Clarity, only after a yes ----------
  function showConsent() {
    const b = document.createElement('div');
    b.id = 'ebCk'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'עוגיות');
    b.innerHTML = `<p>האתר משתמש בעוגיות כדי לשפר את חוויית הגלישה. למידע נוסף: <a href="/terms.html" target="_blank" rel="noopener">תנאי השימוש</a> ו<a href="/privacy.html" target="_blank" rel="noopener">מדיניות הפרטיות</a></p><div class="row"><button type="button" class="btn pri" id="ebCkY">מאשרת</button><button type="button" class="btn sec" id="ebCkN">לא תודה</button></div>`;
    document.body.appendChild(b);
    requestAnimationFrame(() => b.classList.add('on'));
  }
  function loadClarity() {
    const id = S.cfg && S.cfg.clarity;
    if (!id || !/^[a-z0-9]{6,20}$/i.test(id) || CK.get() !== 'yes' || window.clarity || DEMO) return;
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', id);
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('#ebCkR')) { VIDC = null; try { localStorage.removeItem('eb_consent'); } catch (er) {} document.cookie = 'eb_vid=; Max-Age=0; Path=/; Secure'; const r = $('#ebCkR'); if (r) r.closest('.row').remove(); showConsent(); return; }
    const y = e.target.closest('#ebCkY'), n = e.target.closest('#ebCkN');
    if (!y && !n) return;
    CK.set(y ? 'yes' : 'no'); mark('ck'); hit('consent', y ? 'yes' : 'no');
    if (y) { visitorId(); loadClarity(); }
    const b = $('#ebCk'); if (b) b.remove();
  });

  // ---------- gentle nudges to sign in (never on the first visit, never twice in a row) ----------
  const DAY = 864e5;
  const quiet = (k, days) => Date.now() - (ls.get('eb_n_' + k, 0) || 0) < days * DAY;
  const mark = (k) => ls.set('eb_n_' + k, Date.now());
  // different girls per recipe: once a day per phone, with no id
  function dayOnce(id) {
    try { const d = new Date().toISOString().slice(0, 10); let o = JSON.parse(localStorage.getItem('eb_rd') || '{}'); if (o.d !== d) o = { d, ids: [] };
      if (!o.ids.includes(id)) { o.ids.push(id); localStorage.setItem('eb_rd', JSON.stringify(o)); hit('urecipe', id); } } catch (e) {}
  }
  function seenRecipe(id) {
    dayOnce(id);
    const l = ls.get('eb_seen', []);
    if (!l.includes(id)) { l.push(id); ls.set('eb_seen', l.slice(-30)); }
    if (l.length >= 2 && !S.me && S.cfg.signin && !quiet('bar', 7)) setTimeout(showBar, 2500);
  }
  function showBar() {
    if (S.me || $('#ebBar') || $('#ebCk') || !CK.get() || quiet('ck', 1 / 1440) || (sheet.open)) return;
    mark('bar'); hit('nudge', 'bar_shown');
    const b = document.createElement('div');
    b.id = 'ebBar'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'הזמנה להתחבר לאתר');
    b.innerHTML = `<p><b>בואי להיות חלק <svg class="ebHrt" viewBox="228 216 144 114" width="26" height="21" role="img" aria-label="לב"><path fill="#C47A57" d="M300.0 327.2C300.0 327.2 246.0 293.6 235.2 262.4C228.0 240.2 241.8 218.0 265.2 218.0C279.6 218.0 291.0 226.4 300.0 239.0C309.0 226.4 320.4 218.0 334.8 218.0C358.2 218.0 372.0 240.2 364.8 262.4C354.0 293.6 300.0 327.2 300.0 327.2Z"/></svg></b><span>ספר מתכונים משלך, שמחכה לך בכל מכשיר. אפשר גם לשאול שאלות, להעלות תמונות ולהתייעץ.</span></p><button type="button" class="btn pri" id="ebBarGo">התחברי לאתר</button><button type="button" class="ebx" id="ebBarX" aria-label="סגירה">×</button>`;
    document.body.appendChild(b);
    requestAnimationFrame(() => b.classList.add('on'));
  }
  function hideBar() { const b = $('#ebBar'); if (b) b.remove(); }
  // her wording (Dec 31): one look for every action that needs sign-in
  const NUDGE = {
    fav: 'כדי שהמתכון יחכה לך בספר המתכונים שלך, בכל מכשיר.',
    cm: 'כדי לשאול שאלה או לספר איך יצא לך. אשמח לשמוע!',
    photo: 'הכנת? תעלי תמונה, ואולי תראי אותה בסטורי ובסטטוס שלי!',
  };
  function nudge(kind) {
    if (!NUDGE[kind] || S.me || (sheet.open) || $('#ebFav')) return;
    if (kind === 'fav' && quiet('fav', 3)) return;
    const ck = $('#ebCk'); if (ck) ck.remove();
    if (kind === 'fav') mark('fav');
    hit('nudge', kind + '_shown'); hideBar();
    const d = document.createElement('div');
    d.id = 'ebFav'; d.dataset.k = kind; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'התחברות לאתר');
    d.innerHTML = `<p><b>בואי להיות חלק <svg class="ebHrt" viewBox="228 216 144 114" width="26" height="21" role="img" aria-label="לב"><path fill="#C47A57" d="M300.0 327.2C300.0 327.2 246.0 293.6 235.2 262.4C228.0 240.2 241.8 218.0 265.2 218.0C279.6 218.0 291.0 226.4 300.0 239.0C309.0 226.4 320.4 218.0 334.8 218.0C358.2 218.0 372.0 240.2 364.8 262.4C354.0 293.6 300.0 327.2 300.0 327.2Z"/></svg></b><span>${NUDGE[kind]}</span></p><div class="row"><button type="button" class="btn pri" id="ebFavGo">התחברי לאתר</button><button type="button" class="btn sec" id="ebFavX">לא עכשיו</button></div>`;
    document.body.appendChild(d);
    requestAnimationFrame(() => d.classList.add('on'));
  }

  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('#ebBarGo')) { hit('nudge', 'bar_click'); openSheet(); return; }
    if (t.closest('#ebBarX')) { hideBar(); return; }
    if (t.closest('#ebFavGo')) { hit('nudge', (($('#ebFav') || {}).dataset || {}).k + '_click'); $('#ebFav').remove(); openSheet(); return; }
    if (t.closest('#ebFavX')) { $('#ebFav').remove(); return; }
    if (t.closest('#ebAsk')) { hit('nudge', 'cm_click'); openSheet(); return; }
    const m = t.closest('#ebMade');
    if (m) {
      const id = curId(); if (!id) return;
      const l = ls.get('eb_made', []); const on = !l.includes(id);
      ls.set('eb_made', on ? [...l, id] : l.filter((x) => x !== id));
      m.setAttribute('aria-pressed', String(on)); m.querySelector('span').textContent = on ? 'הכנתי את זה' : 'סימון שהכנתי';
      if (on) { tool('made'); toast(S.me ? 'סומן ברשימה שלך' : 'סומן בטלפון הזה'); }
      if (S.me && !DEMO) post('/api/me/toggle', { k: 'made', id, on });
    }
  });


  // views per recipe: shown to Esty when she's signed in, or to everyone if she turns it on
  const VW = { at: 0, v: null, busy: false };
  const fmtV = (n) => (n || 0).toLocaleString('he-IL') + (n === 1 ? ' צפייה' : ' צפיות');
  async function showViews() {
    if (!((S.me && S.me.adminUrl) || (S.cfg && S.cfg.views))) return;
    if ((!VW.v || Date.now() - VW.at > 60e3) && !VW.busy) {
      VW.busy = true;
      try { const r = await fetch('/api/views', { credentials: 'same-origin', cache: 'no-store' }).then((x) => x.ok ? x.json() : null); if (r && r.ok) { VW.v = r.views; VW.u = r.uniq || {}; VW.at = Date.now(); } } catch (e) {}
      VW.busy = false;
    }
    if (!VW.v) return;
    const h = location.hash.slice(1);
    if (h.startsWith('r-')) {
      const t = document.querySelector('main h1, h1'); const id = h.slice(2);
      if (t && !t.parentNode.querySelector('.ebv')) t.insertAdjacentHTML('afterend', `<p class="ebv">${fmtV(VW.v[id])}${VW.u && VW.u[id] ? ` · ${VW.u[id].toLocaleString('he-IL')} ${VW.u[id] === 1 ? 'גולשת' : 'בנות שונות'}` : ''}</p>`);
    }
    $$('a.card[href^="#r-"]').forEach((a) => { if (a.querySelector('.ebv')) return; const id = a.getAttribute('href').slice(3); const b = a.querySelector('b'); if (b) b.insertAdjacentHTML('afterend', `<small class="ebv">${fmtV(VW.v[id])}</small>`); });
  }
  function enhance() {
    viewNow();
    showViews();
    if (cpObs) $$('.cp').forEach((x) => { if (!x.dataset.obs) { x.dataset.obs = '1'; cpObs.observe(x); } });
    if (!CK.get() && !$('#ebCk')) showConsent();
    const h = location.hash.slice(1) || 'home';
    // coupons
    if (S.cfg.coupons.length) {
      $$('.cp .k.cat').forEach((x) => { if (x.textContent === 'דוגמה') x.remove(); });
      const n = $('.note'); if (n && /לדוגמה/.test(n.textContent)) n.remove();
      $$('.cp').forEach((cp) => {
        const c = cp.querySelector('.cpy'); if (!c) return;
        const real = S.cfg.coupons.find((x) => x.code === c.dataset.c);
        if (real && real.url && !cp.querySelector('.cpgo')) {
          const a = document.createElement('a');
          a.className = 'mini cpgo'; a.href = real.url; a.target = '_blank'; a.rel = 'noopener sponsored'; a.textContent = 'לאתר';
          const br = cp.querySelector('.vbr,.top b'); a.setAttribute('aria-label', 'מעבר לאתר של ' + (br ? br.textContent.trim() : 'החנות') + ' (נפתח בחלון חדש)');
          c.after(a);
        }
      });
    }
    // "I made this" mark on a recipe
    const rid = curId();
    if (rid && !$('#ebMade')) {
      const st = $('.stack #reset');
      const on = ls.get('eb_made', []).includes(rid);
      if (st) st.insertAdjacentHTML('beforebegin', `<button class="btn sec" type="button" id="ebMade" aria-pressed="${on}">✓ <span>${on ? 'הכנתי את זה' : 'סימון שהכנתי'}</span></button>`);
    }
    // personal area: recipes she made
    if (h === 'me' && !$('#ebMadeL')) {
      const ids = ls.get('eb_made', []);
      const list = EB.R.filter((r) => ids.includes(r.id));
      const set = [...document.querySelectorAll('#view h2')].find((x) => x.textContent.trim() === 'הגדרות');
      if (set) set.insertAdjacentHTML('beforebegin', `<h2 id="ebMadeL">מתכונים שהכנתי</h2><div class="grid">${list.length && EB.card ? list.map(EB.card).join('') : '<p class="empty">עוד לא סימנת. בדף מתכון לוחצים על "סימון שהכנתי".</p>'}</div>`);
      const st = $$('.stats');
      if (st[0] && !st[0].querySelector('.ebm')) st[0].insertAdjacentHTML('beforeend', `<div class="ebm"><b>${ids.length}</b><span>הכנתי</span></div>`);
    }
    // personal area: change the cookie choice
    if (h === 'me' && !$('#ebCkR')) { const set = $('.set'); if (set) set.insertAdjacentHTML('beforeend', `<div class="row"><span>שינוי הבחירה בעוגיות${CK.get() ? ` (עכשיו: ${CK.get() === 'yes' ? 'מאושר' : 'לא מאושר'})` : ''}</span><button class="mini" type="button" id="ebCkR">שינוי</button></div>`); }
    // personal area
    if (h === 'me') {
      const j = $('.join');
      const h1 = $('.hello h1');
      if (h1 && S.me && S.me.name) { h1.textContent = `שלום ${first(S.me.name)}`; }
      const set0 = $('.set');
      if (set0 && S.me && !$('#ebNm')) set0.insertAdjacentHTML('afterbegin', `<div class="row"><span>${S.me.name ? `השם שלי: <b></b>` : 'עוד לא הוספת שם'}</span><button class="mini" type="button" id="ebNm">${S.me.name ? 'שינוי' : 'הוספה'}</button></div>`);
      if (S.me && S.me.name) { const b = $('#ebNm') && $('#ebNm').parentNode.querySelector('b'); if (b) b.textContent = S.me.name; }
      if (j && S.me) {
        j.innerHTML = `<p>החשבון: <b dir="ltr">${esc(S.me.email)}</b>. המועדפים והלייקים נשמרים בכל מכשיר.</p>
          <div class="stack">${S.me.adminUrl ? `<a class="btn pri" href="${esc(S.me.adminUrl)}">ללוח הניהול</a>` : ''}<button class="btn sec" type="button" id="ebOut">יציאה</button></div>`;
        const st = $$('.stats b'); if (st[2]) st[2].textContent = S.me.comments || 0;
        const nsw = $('.set .sw'); if (nsw) nsw.setAttribute('aria-checked', String(!!S.me.news));
        const set = $('.set');
        if (set && !$('#ebDel')) set.insertAdjacentHTML('beforeend', '<div class="row"><span>מחיקת החשבון מהאתר</span><button class="mini" type="button" id="ebDel">מחיקה</button></div>');
      } else if (j && S.cfg.signin) {
        const p = j.querySelector('p'); if (p) p.textContent = 'התחברי לאתר, והמועדפים והתגובות שלך יישמרו בכל מכשיר.'; const jb = j.querySelector('[data-sign]'); if (jb) jb.textContent = 'התחברי לאתר';
      }
    }
    // comments on a recipe
    const id = curId();
    const box = $('#comments');
    if (id && box && S.cfg.comments && S.cfg.signin) {
      const soon = box.querySelector('.soonc');
      if (soon) soon.textContent = S.me ? 'התגובה תופיע אחרי שאסתי תאשר אותה.' : 'כדי לפרסם, התחברי לאתר.';
      if (!S.me && !$('#ebAsk')) { const f = $('#cmp'); if (f) f.insertAdjacentHTML('afterbegin', '<button type="button" class="btn pri" id="ebAsk">התחברי לאתר כדי להגיב. אשמח לשמוע איך יצא לך</button>'); }
      if (CM.parent && !$('#cmTo')) setParent(null);
      const row = box.querySelector('.cmrow');
      if (row && S.me && !$('#cmN')) row.insertAdjacentHTML('afterbegin', `<input id="cmN" maxlength="40" placeholder="השם שלך" aria-label="השם שיופיע ליד התגובה" value="${esc(S.me.name || '')}">`);
      getj('/api/comments?r=' + encodeURIComponent(id)).then((d) => {
        if (!d || !d.comments || !d.comments.length || curId() !== id) return;
        let list = box.querySelector('.cms.live');
        if (!list) { list = document.createElement('div'); list.className = 'cms live'; box.querySelector('#cmp').before(list); }
        drawComments(list, d.comments);
      });
    }
  }
  const view = $('#view');
  if (view) new MutationObserver(() => enhance()).observe(view, { childList: true });

  const st = document.createElement('style');
  st.textContent = `.sfmsg{color:#9b2c2c;font-weight:700;opacity:1!important}.sfp{font-size:13px!important}.sfp a{color:var(--deep)}
#sheet input[inputmode=numeric]{text-align:center;letter-spacing:8px;font-size:22px}
#cmN{flex:1 1 90px;min-width:0;font:16px Heebo,sans-serif;padding:8px 12px;border-radius:999px;border:1.5px solid var(--line);background:#fff;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;transition:flex-basis .2s}#cmN::placeholder{text-overflow:ellipsis}.cmrow:has(#cmN){flex-wrap:wrap}#cmN:focus{flex-basis:100%;order:-1}#cmT{font-size:16px}
.cpgo{background:var(--deep)!important;text-decoration:none}.cms.live{margin-bottom:12px}
.cmph{display:block;max-width:100%;max-height:320px;margin-top:8px;border-radius:14px;border:1px solid var(--line)}
#cmTo{display:flex;align-items:center;gap:10px;font-size:13.5px;font-weight:700;color:var(--deep)}#cmTo button{all:unset;cursor:pointer;color:var(--acc)}
#cmp button[disabled]{opacity:.5}#cmAnon{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;font-size:14px;font-weight:700;color:var(--deep)}.cmpic{padding:6px 12px;font-size:13.5px;gap:5px}.cmpic svg{width:16px;height:16px;flex:none}.ebv{margin:2px 0 6px;font-size:13px;font-weight:600;color:var(--soft,#6F5148)}a.card .ebv{display:block;padding:0 10px 8px;font-size:12px}
#ebCk,#ebBar,#ebFav{position:fixed;inset-inline:12px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:30;background:#fff;border:1.5px solid var(--line);border-radius:18px;box-shadow:0 10px 30px rgba(59,36,24,.18);padding:12px 14px;display:flex;gap:10px;align-items:center;transform:translateY(20px);opacity:0;transition:transform .35s ease,opacity .35s ease;max-width:560px;margin:auto}
#ebCk.on,#ebBar.on,#ebFav.on{transform:none;opacity:1}
#ebCk{flex-direction:column;align-items:stretch}#ebCk p{margin:0;font-size:14px;line-height:1.5}#ebCk p a{color:var(--deep)}#ebCk .row{display:flex;gap:8px;margin-top:10px}#ebCk .btn{flex:1 1 0;padding:10px;min-height:44px;line-height:1.2;margin:0;box-shadow:none;border:1.5px solid transparent;font-weight:600}#ebCk .btn.pri{border-color:var(--acc);font-weight:800}#ebCk .btn.sec{border-color:var(--line)}
#ebBar p,#ebFav p{margin:0;flex:1;font-size:14px;line-height:1.4}#ebBar p,#ebFav p{text-align:center}.ebHrt{display:inline-block;vertical-align:-4px;margin-inline-start:2px}#ebBar p b,#ebFav p b{margin-bottom:4px}#ebBar p span,#ebFav p span{display:block;font-size:14px}#ebFav .row{margin-top:10px}#ebBar p b,#ebFav p b{display:block;font-size:15px;color:var(--deep)}
#ebBar{flex-direction:column;align-items:stretch;padding:14px 16px 12px}#ebBar p{padding-inline-end:26px}#ebBar .btn{width:100%;padding:10px 16px}
.ebx{all:unset;cursor:pointer;font-size:22px;line-height:1;padding:4px 6px;opacity:.6;position:absolute;top:8px;inset-inline-end:8px}
#ebFav{flex-direction:column;align-items:stretch}#ebFav .row{display:flex;gap:8px}#ebFav .btn{flex:1 1 0;padding:10px;min-height:44px;line-height:1.2;margin:0;box-shadow:none;border:1.5px solid transparent;font-weight:600}#ebFav .btn.pri{border-color:var(--acc);font-weight:800}#ebFav .btn.sec{border-color:var(--line)}#ebCk .btn,#ebFav .btn,#ebBar .btn{border-radius:var(--r-btn,10px)}#ebCk,#ebBar,#ebFav{border-radius:14px}
.stats:has(.ebm){grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.stats:has(.ebm) div{padding:10px 4px}
.gbtn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;margin:6px 0 4px;min-height:52px;font-size:16px;font-weight:700}#sf[hidden]{display:none}.sfor{text-align:center;font-size:13.5px!important;opacity:.75;margin:6px 0!important}#sfName{display:flex;flex-direction:column;gap:10px}#sfName input{font-size:16px}.sfnews{display:flex;gap:10px;align-items:center;margin:10px 0 12px;font-size:15px;cursor:pointer}.sfnews input{width:20px;height:20px;flex:none;accent-color:var(--acc)}
#ebAsk{display:block;width:100%;margin-bottom:10px;line-height:1.4}#ebMade[aria-pressed=true]{background:var(--deep);color:#fff;border-color:var(--deep)}
@media (prefers-reduced-motion:reduce){#ebCk,#ebBar,#ebFav{transition:none}}`;
  document.head.appendChild(st);

  // ---------- start ----------
  Promise.all([getj('/api/config'), getj('/api/me')]).then(([c, m]) => {
    if (c && c.ok) S.cfg = c;
    if (DEMO) { S.cfg.signin = true; S.cfg.comments = true; S.cfg.google = true; }
    loadClarity();
    if (S.cfg.signin) renderSheet();
    if (S.cfg.coupons && S.cfg.coupons.length && COUPONS) {
      COUPONS.length = 0;
      S.cfg.coupons.forEach((x) => COUPONS.push({ s: x.store, c: x.code, t: x.text || '' }));
    }
    if (m && m.user && !DEMO) setMe(m.user);
    if (EB.R.length) route(); else enhance();
    const back = new URLSearchParams(location.search).get('signin');
    if (back) {
      history.replaceState(history.state, '', location.pathname + location.hash);
      if (back === 'google' && S.me) { hit('nudge', 'signup'); toast(S.me.name ? `איזה כיף שהתחברת, ${first(S.me.name)}! המתכונים שאהבת מחכים לך באזור האישי.` : 'איזה כיף שהתחברת!'); if (!S.me.name) { S.step = 'name'; renderSheet(); sheet.showModal && sheet.showModal(); } }
      else if (back === 'failed' || back === 'slow' || back === 'google') { renderSheet(back === 'slow' ? 'יותר מדי ניסיונות. כדאי לנסות שוב בעוד כמה דקות.' : 'ההתחברות עם Google לא הצליחה. אפשר לנסות שוב, או להתחבר עם קוד במייל.'); sheet.showModal && sheet.showModal(); }
    }
  });
})();
