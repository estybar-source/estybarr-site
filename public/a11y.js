/* נגישות: תפריט התאמות (גודל טקסט, ניגודיות, עצירת תנועה, הדגשת קישורים), קישור דילוג */
(function () {
  'use strict';
  const KEY = 'eb_ax';
  const FAB = true; // כפתור נגישות צף (בקשת אסתי 31.12). העיצוב הרגיל לא משתנה
  const de = document.documentElement;
  const get = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const set = (p) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {} };
  const apply = (p) => {
    de.classList.toggle('ax-t1', p.t === 1);
    de.classList.toggle('ax-t2', p.t === 2);
    de.classList.toggle('ax-hc', !!p.hc);
    de.classList.toggle('ax-still', !!p.still);
    de.classList.toggle('ax-links', !!p.links);
    de.classList.toggle('ax-on', !!(p.t || p.hc || p.still || p.links));
    if (p.still) document.querySelectorAll('video.hv2').forEach((v) => { try { v.pause(); } catch (e) {} });
  };
  apply(get());

  // קישור הדילוג: מעביר את המיקוד לתוכן בלי לשנות את הכתובת (הכתובת משמשת לניווט באתר)
  document.addEventListener('click', (e) => {
    const s = e.target.closest('#skipL');
    if (s) { e.preventDefault(); const m = document.getElementById('view'); const h = m && m.querySelector('h1'); const t = h || m; if (t) { if (h) h.setAttribute('tabindex', '-1'); t.focus(); } }
    if (e.target.closest('#shX')) { const d = document.getElementById('sheet'); if (d && d.open) d.close(); }
    if (e.target.closest('#axOpen,#axFab')) open();
  });

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4.5" r="1.8" fill="currentColor" stroke="none"/><path d="M5 8.5c2.3.7 4.6 1 7 1s4.7-.3 7-1"/><path d="M12 9.5v4.5"/><path d="m8.5 21 3.5-7 3.5 7"/></svg>';
  let dlg = null;
  function build() {
    dlg = document.createElement('dialog');
    dlg.id = 'axd';
    dlg.setAttribute('aria-labelledby', 'axT');
    document.body.appendChild(dlg);
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) { dlg.close(); return; }
      const b = e.target.closest('button[data-ax]');
      if (!b) return;
      const p = get(); const k = b.dataset.ax;
      if (k === 'close') { dlg.close(); return; }
      if (k === 'reset') { set({}); apply({}); draw(); say('האתר חזר לעיצוב הרגיל'); return; }
      if (k === 't') p.t = +b.dataset.v || 0; else p[k] = !p[k];
      set(p); apply(p); draw();
    });
  }
  function draw() {
    const p = get(); const t = p.t || 0;
    const tb = (v, l) => `<button type="button" class="axb" data-ax="t" data-v="${v}" aria-pressed="${t === v}">${l}</button>`;
    const tg = (k, l) => `<button type="button" class="axb" data-ax="${k}" aria-pressed="${!!p[k]}">${l}</button>`;
    const f = document.activeElement && document.activeElement.closest && document.activeElement.closest('#axd') ? document.activeElement.dataset : null;
    dlg.innerHTML = `<button type="button" class="circ shx" data-ax="close" aria-label="סגירה">×</button>
      <h3 id="axT">התאמות נגישות</h3>
      <p>ההתאמות נשמרות בטלפון הזה.</p>
      <div class="axg">
        <div class="axrow" role="group" aria-labelledby="axTL"><span class="axl" id="axTL">גודל הטקסט</span><div class="axseg">${tb(0, 'רגיל')}${tb(1, 'גדול')}${tb(2, 'גדול מאוד')}</div></div>
        ${tg('hc', 'ניגודיות גבוהה')}${tg('still', 'עצירת תנועה וסרטונים')}
        ${tg('links', 'הדגשת קישורים')}<button type="button" class="axb" data-ax="reset">חזרה לעיצוב הרגיל</button>
      </div>
      <div class="axfoot"><a href="/accessibility.html">להצהרת הנגישות</a></div>
      <p class="vh" role="status" id="axS"></p>`;
    if (f && f.ax) { const sel = f.ax === 't' ? `[data-ax="t"][data-v="${f.v}"]` : `[data-ax="${f.ax}"]`; const b = dlg.querySelector(sel); if (b) b.focus(); }
  }
  function say(m) { const s = document.getElementById('axS'); if (s) s.textContent = m; }
  function open() {
    if (!dlg) build();
    draw();
    if (dlg.showModal) dlg.showModal();
    const first = dlg.querySelector('[aria-pressed="true"]') || dlg.querySelector('.axb');
    if (first) first.focus();
  }

  if (FAB) {
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'axFab'; b.className = 'axfab';
    b.setAttribute('aria-label', 'התאמות נגישות');
    b.innerHTML = ICON;
    document.body.appendChild(b);
  }
})();
