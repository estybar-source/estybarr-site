// Sign-in with an email code, favorites/likes saved to the account, comments,
// real coupons and anonymous view counts. Runs after the main script in index.html
// and uses the helpers it shares as window.EB (R, route, ls, toast, esc, $, $$). If the server part is
// not active yet, everything stays as it was.
(() => {
  const EB = window.EB;
  if (!EB) return;
  const { route, ls, toast, esc, $, $$, COUPONS } = EB;
  const S = { me: null, cfg: { signin: false, comments: false, coupons: [] }, step: 'email', email: '' };
  const post = (u, d) =>
    fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(d || {}) })
      .then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) }));
  const getj = (u) => fetch(u, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  // ---------- anonymous counts ----------
  const q = [];
  let qt = null;
  const send = () => {
    qt = null;
    if (!q.length) return;
    const b = JSON.stringify({ e: q.splice(0, 5) });
    try {
      if (!(navigator.sendBeacon && navigator.sendBeacon('/api/track', new Blob([b], { type: 'application/json' }))))
        fetch('/api/track', { method: 'POST', body: b, headers: { 'content-type': 'application/json' }, keepalive: true });
    } catch (e) {}
    if (q.length) qt = setTimeout(send, 50);
  };
  const hit = (k, v) => { q.push([k, v]); if (!qt) qt = setTimeout(send, 400); };
  try {
    const d = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem('eb_day') !== d) { localStorage.setItem('eb_day', d); hit('visitor', '-'); }
  } catch (e) {}
  let lastView = '';
  const viewNow = () => {
    const h = location.hash.slice(1) || 'home';
    if (h === lastView) return;
    lastView = h;
    if (h.startsWith('r-')) hit('recipe', h.slice(2));
    else if (/^(home|recipes|coupons|me)$/.test(h)) hit('page', h);
  };
  let played = '';
  window.addEventListener('play', (e) => {
    if (!(e.target instanceof HTMLVideoElement)) return;
    const h = location.hash.slice(1);
    if (h.startsWith('r-') && played !== h) { played = h; hit('video', h.slice(2)); }
  }, true);
  addEventListener('hashchange', () => { played = ''; });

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
    if (S.me) post('/api/me/toggle', { k, id, on });
  });
  // searches
  window.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.id === 'hs' || f.id === 'rs') { const v = (f.querySelector('input') || {}).value || ''; if (v.trim()) hit('search', v.trim().slice(0, 60)); }
  }, true);

  // ---------- sign-in sheet ----------
  const sheet = $('#sheet');
  const openSheet = () => { renderSheet(); sheet.showModal ? sheet.showModal() : null; };
  function renderSheet(msg) {
    const step = S.step;
    sheet.innerHTML = `<h3 id="shT">כניסה עם מייל</h3>
      ${step === 'email'
        ? `<p>כותבים מייל ומקבלים קוד של 6 ספרות, בלי סיסמה. כך המועדפים, הלייקים והתגובות נשמרים בכל מכשיר.</p>
           <form id="sf"><input type="email" required placeholder="name@example.com" aria-label="כתובת מייל" autocomplete="email" value="${esc(S.email)}"><button class="btn pri" type="submit">שליחת קוד</button></form>`
        : `<p>שלחנו קוד ל־<b dir="ltr">${esc(S.email)}</b>. כדאי לבדוק גם בקידומי מכירות ובספאם.</p>
           <form id="sf"><input inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="123456" aria-label="הקוד מהמייל" dir="ltr"><button class="btn pri" type="submit">כניסה</button></form>
           <p><button type="button" class="lk" id="sfBack">למייל אחר או לקוד חדש</button></p>`}
      ${msg ? `<p class="sfmsg" role="alert">${esc(msg)}</p>` : ''}
      <p class="sfp"><a href="/privacy.html" target="_blank" rel="noopener">מדיניות הפרטיות</a></p>`;
    const i = sheet.querySelector('input');
    if (i) setTimeout(() => i.focus(), 50);
  }
  const ERR = {
    bad_email: 'כתובת המייל לא נראית תקינה.',
    signin_off: 'הכניסה עם מייל עוד לא פעילה. בינתיים הכול נשמר בטלפון הזה.',
    slow_down: 'יותר מדי ניסיונות. כדאי לנסות שוב בעוד כמה דקות.',
    send_failed: 'לא הצלחנו לשלוח את המייל. כדאי לנסות שוב.',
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
      const r = await post('/api/auth/start', { email: S.email });
      if (r.ok) { S.step = 'code'; renderSheet(); } else renderSheet(ERR[r.error] || 'משהו השתבש. כדאי לנסות שוב.');
    } else {
      const r = await post('/api/auth/verify', { email: S.email, code: v });
      if (!r.ok) { renderSheet(ERR[r.error] || 'משהו השתבש. כדאי לנסות שוב.'); return; }
      S.step = 'email';
      sheet.close();
      const m = await post('/api/me/sync', { favs: ls.get('eb_fav', []), likes: ls.get('eb_like', []) });
      if (!m.user) { sheet.showModal && sheet.showModal(); renderSheet('ההתחברות לא נשמרה בדפדפן הזה. כדאי לנסות שוב.'); return; }
      setMe(m.user);
      toast('נכנסת בהצלחה');
      route();
    }
  }, true);
  sheet.addEventListener('click', (e) => { if (e.target.id === 'sfBack') { S.step = 'email'; renderSheet(); } });

  function setMe(u) {
    S.me = u || null;
    if (S.me) { ls.set('eb_fav', S.me.favs); ls.set('eb_like', S.me.likes); }
  }

  // clicks that open the sheet: when signed in they do something else
  window.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('#ebOut')) {
      e.stopImmediatePropagation();
      await post('/api/auth/logout');
      S.me = null;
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
      if (s.classList.contains('sw')) { toast('מייל על מתכון חדש יגיע בקרוב'); return; }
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
  const clearPhoto = () => { CM.photo = null; const i = $('#cmI'); if (i) { i.hidden = true; i.textContent = ''; } const f = $('#cmF'); if (f) f.value = ''; };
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
      CM.photo = await shrink(f);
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
    if (!S.me) { openSheet(); return; }
    const t = $('#cmT'), n = $('#cmN'), id = curId(), btn = e.target.querySelector('button[type=submit]');
    if (!t.value.trim() && !CM.photo) { t.focus(); return; }
    if (btn) btn.disabled = true;
    try {
      let photo;
      if (CM.photo) {
        const pr = await fetch('/api/comments/photo', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'image/jpeg' }, body: CM.photo })
          .then((r) => r.json()).catch(() => ({}));
        if (!pr.ok) { toast(pr.error === 'slow_down' ? 'יותר מדי תמונות בשעה האחרונה.' : 'לא הצלחתי להעלות את התמונה. אפשר לנסות שוב.'); return; }
        photo = pr.photo;
      }
      const r = await post('/api/comments', { r: id, body: t.value, name: n ? n.value : '', parent: CM.parent || undefined, photo });
      if (r.ok) {
        t.value = ''; clearPhoto(); setParent(null);
        toast('התגובה נשלחה. היא תופיע אחרי שאסתי תאשר אותה.');
        if (n) S.me.name = n.value.trim();
      } else toast(r.error === 'slow_down' ? 'יותר מדי תגובות בשעה האחרונה.' : 'לא הצלחתי לשלוח. כדאי לנסות שוב.');
    } finally { if (btn) btn.disabled = false; }
  }, true);

  window.addEventListener('click', (e) => {
    if (e.target.id === 'cmToX') { setParent(null); return; }
    if (e.target.id === 'cmX' && S.cfg.comments) { CM.photo = null; return; } // the main script clears the preview
    const b = e.target.closest('[data-rp]');
    if (!b) return;
    e.stopImmediatePropagation();
    if (!S.me) { openSheet(); return; }
    setParent(+b.dataset.rp, b.dataset.nm);
  }, true);

  const bubble = (c, own) => `<div class="cmq"><span class="av3" aria-hidden="true">${esc((c.name || 'ג').slice(0, 1))}</span><div class="cmc"><div class="cmbub"><b>${esc(c.name)}</b>${c.body ? `<p>${esc(c.body)}</p>` : ''}${c.photo ? `<img class="cmph" src="${esc(c.photo)}" alt="תמונה מהתגובה" loading="lazy">` : ''}</div><div class="cma"><button type="button" class="lk" data-rp="${own}" data-nm="${esc(c.name)}">השב</button></div></div></div>`;
  const esty = (t, own) => `<div class="cmq"><span class="av3 e" aria-hidden="true">א</span><div class="cmc"><div class="cmbub e"><b>אסתי בר<span class="badge">יוצרת המתכון</span></b><p>${esc(t)}</p></div>${own ? `<div class="cma"><button type="button" class="lk" data-rp="${own}" data-nm="אסתי בר">השב</button></div>` : ''}</div></div>`;
  function drawComments(list, all) {
    const top = all.filter((c) => !c.parent_id).reverse(); // newest thread first
    const kids = (id) => all.filter((c) => c.parent_id === id);
    list.innerHTML = top.map((c) => {
      const rs = kids(c.id);
      const inner = (c.reply ? esty(c.reply, c.id) : '') + rs.map((r) => bubble(r, c.id) + (r.reply ? esty(r.reply, c.id) : '')).join('');
      return `<article class="cm">${bubble(c, c.id)}${inner ? `<div class="cmr">${inner}</div>` : ''}</article>`;
    }).join('');
  }

  // ---------- enhance each view after the main script draws it ----------
  function enhance() {
    viewNow();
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
          c.after(a);
        }
      });
    }
    // personal area
    if (h === 'me') {
      const j = $('.join');
      if (j && S.me) {
        j.innerHTML = `<p>החשבון: <b dir="ltr">${esc(S.me.email)}</b>. המועדפים והלייקים נשמרים בכל מכשיר.</p>
          <div class="stack">${S.me.admin ? '<a class="btn pri" href="/admin/">ללוח הניהול</a>' : ''}<button class="btn sec" type="button" id="ebOut">יציאה</button></div>`;
        const st = $$('.stats b'); if (st[2]) st[2].textContent = S.me.comments || 0;
        const set = $('.set');
        if (set && !$('#ebDel')) set.insertAdjacentHTML('beforeend', '<div class="row"><span>מחיקת החשבון מהאתר</span><button class="mini" type="button" id="ebDel">מחיקה</button></div>');
      } else if (j && S.cfg.signin) {
        const p = j.querySelector('p'); if (p) p.textContent = 'נכנסים עם קוד במייל, בלי סיסמה, כדי שהמועדפים והתגובות יישמרו בכל מכשיר.';
      }
    }
    // comments on a recipe
    const id = curId();
    const box = $('#comments');
    if (id && box && S.cfg.comments && S.cfg.signin) {
      const soon = box.querySelector('.soonc');
      if (soon) soon.textContent = S.me ? 'התגובה תופיע אחרי שאסתי תאשר אותה.' : 'כדי לפרסם מתחברים עם קוד במייל.';
      if (CM.parent && !$('#cmTo')) setParent(null);
      const row = box.querySelector('.cmrow');
      if (row && S.me && !$('#cmN')) row.insertAdjacentHTML('afterbegin', `<input id="cmN" maxlength="40" placeholder="השם שיופיע" aria-label="השם שיופיע ליד התגובה" value="${esc(S.me.name || '')}">`);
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
#cmN{flex:1;min-width:0;font:15px Heebo,sans-serif;padding:8px 12px;border-radius:999px;border:1.5px solid var(--line);background:#fff}
.cpgo{background:var(--deep)!important;text-decoration:none}.cms.live{margin-bottom:12px}
.cmph{display:block;max-width:100%;max-height:320px;margin-top:8px;border-radius:14px;border:1px solid var(--line)}
#cmTo{display:flex;align-items:center;gap:10px;font-size:13.5px;font-weight:700;color:var(--deep)}#cmTo button{all:unset;cursor:pointer;color:var(--acc)}
#cmp button[disabled]{opacity:.5}`;
  document.head.appendChild(st);

  // ---------- start ----------
  Promise.all([getj('/api/config'), getj('/api/me')]).then(([c, m]) => {
    if (c && c.ok) S.cfg = c;
    if (S.cfg.signin) renderSheet();
    if (S.cfg.coupons && S.cfg.coupons.length && COUPONS) {
      COUPONS.length = 0;
      S.cfg.coupons.forEach((x) => COUPONS.push({ s: x.store, c: x.code, t: x.text || '' }));
    }
    if (m && m.user) setMe(m.user);
    if (EB.R.length) route(); else enhance();
  });
})();
