// play.js: points, levels, visit streak, badges, the daily "נחשי את המתכון" puzzle,
// star burst + soft sound. Everything is kept in this browser (localStorage).
// Runs after index.html's main script and uses window.EB.
(() => {
  const EB = window.EB; if (!EB) return;
  const { ls, toast, esc, $, $$ } = EB;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- dates (Israel) ----------
  const iso = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(d);
  const dayN = (s) => Math.floor(Date.parse(s + 'T00:00:00Z') / 864e5);
  const TODAY = iso();

  // ---------- state ----------
  const P = Object.assign({ pts: 0, streak: 0, best: 0, last: '', log: {}, badges: [], sound: false }, ls.get('eb_play', {}));
  const save = () => ls.set('eb_play', P);
  // daily keys start with the date; drop those older than 3 days so the log stays small
  Object.keys(P.log).forEach((k) => { const m = /^(\d{4}-\d{2}-\d{2})\|/.exec(k); if (m && dayN(m[1]) < dayN(TODAY) - 3) delete P.log[k]; });

  const LEVELS = [
    [0, 'טועמת', '🥄'], [40, 'אופה מתחילה', '🧁'], [120, 'מבשלת ביתית', '🍳'],
    [300, 'אופה מתמידה', '🥐'], [600, 'קונדיטורית', '🎂'], [1000, 'שפית', '👩‍🍳'], [1800, 'שפית על', '🏆'],
  ];
  const BADGES = {
    s3: ['🔥', '3 ימים ברצף'], s7: ['⭐', 'שבוע ברצף'], s14: ['💫', 'שבועיים ברצף'], s30: ['👑', 'חודש ברצף'],
    g1: ['🧩', 'פתרה חידה ראשונה'], g10: ['🕵️‍♀️', '10 חידות'], g_first: ['🎯', 'ניחוש מהפעם הראשונה'],
    f5: ['💛', '5 מתכונים שמורים'], c1: ['✅', 'סיימה מתכון ראשון'], c10: ['🏅', '10 מתכונים עד הסוף'],
  };
  const lvl = (p = P.pts) => { let i = 0; LEVELS.forEach((l, j) => { if (p >= l[0]) i = j; }); return i; };

  // ---------- sound (off until the visitor turns it on) ----------
  let AC = null;
  const chime = (big) => {
    if (!P.sound) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      const notes = big ? [784, 988, 1175, 1568] : [880, 1320];
      notes.forEach((f, i) => {
        const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + i * 0.08;
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        o.connect(g).connect(AC.destination); o.start(t); o.stop(t + 0.4);
      });
    } catch (e) {}
  };

  // ---------- star burst ----------
  const burst = (el, n, big) => {
    const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    const x = r && r.width ? r.left + r.width / 2 : innerWidth / 2, y = r && r.height ? r.top + r.height / 2 : innerHeight / 2;
    const plus = document.createElement('div'); plus.className = 'pplus'; plus.textContent = '+' + n;
    plus.style.left = x + 'px'; plus.style.top = y + 'px'; document.body.append(plus);
    setTimeout(() => plus.remove(), 1100);
    if (!RM) {
      const k = big ? 14 : 7;
      for (let i = 0; i < k; i++) {
        const s = document.createElement('span'); s.className = 'pstar'; s.textContent = i % 3 ? '✦' : '⭐';
        const a = (Math.PI * 2 * i) / k + Math.random() * 0.5, d = (big ? 90 : 55) + Math.random() * 30;
        s.style.left = x + 'px'; s.style.top = y + 'px';
        s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', Math.sin(a) * d - 20 + 'px');
        document.body.append(s); setTimeout(() => s.remove(), 900);
      }
    }
    const pill = $('#ptsB');
    if (pill && !RM) { pill.classList.remove('pop'); void pill.offsetWidth; pill.classList.add('pop'); }
    chime(big);
  };

  // ---------- award ----------
  const badge = (id) => {
    if (P.badges.includes(id) || !BADGES[id]) return;
    P.badges.push(id); save();
    setTimeout(() => { burst(null, 10, true); P.pts += 10; save(); paint(); toast(BADGES[id][0] + ' תג חדש: ' + BADGES[id][1]); }, 700);
  };
  const award = (key, n, el, daily = true) => {
    const k = (daily ? TODAY + '|' : '') + key;
    if (P.log[k]) return false;
    const before = lvl(); P.log[k] = 1; P.pts += n; save();
    burst(el, n, false); paint();
    const after = lvl();
    if (after > before) setTimeout(() => { burst(null, 0, true); toast(LEVELS[after][2] + ' עלית לרמה: ' + LEVELS[after][1] + '!'); }, 650);
    return true;
  };
  const count = (pref) => Object.keys(P.log).filter((k) => k.startsWith(pref)).length;

  // ---------- visit streak ----------
  const visit = () => {
    if (P.last === TODAY) return;
    const gap = P.last ? dayN(TODAY) - dayN(P.last) : 99;
    P.streak = gap === 1 ? P.streak + 1 : 1; P.best = Math.max(P.best, P.streak); P.last = TODAY; save();
    setTimeout(() => {
      award('visit', 5 + Math.min(P.streak - 1, 10), $('#ptsB'));
      if (P.streak > 1) toast('🔥 ' + P.streak + ' ימים ברצף!');
      [[3, 's3'], [7, 's7'], [14, 's14'], [30, 's30']].forEach(([n, id]) => { if (P.streak >= n) badge(id); });
    }, 900);
  };

  // ---------- header pill ----------
  const head = () => {
    if ($('#ptsB')) return;
    const me = $('header a[href="#me"]'); if (!me) return;
    const w = document.createElement('div'); w.className = 'hdr-r';
    w.innerHTML = '<button type="button" class="ptsb" id="ptsB" aria-label="הנקודות שלי"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#B5714F" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg><b id="ptsN">0</b></button>';
    me.replaceWith(w); w.append(me);
  };
  const paint = () => {
    const n = $('#ptsN'); if (n) n.textContent = P.pts;
    const c = $('#playCard'); if (c) c.innerHTML = cardHTML();
  };

  // ---------- the daily puzzle ----------
  let POOL = null;
  const pool = () => POOL || (POOL = EB.R.filter((r) => r.img && r.groups.reduce((a, g) => a + g.items.length, 0) >= 4).sort((a, b) => a.id.localeCompare(b.id)));
  const puzzle = () => { const l = pool(); if (!l.length) return null; const n = dayN(TODAY); return l[(n * 37 + 11) % l.length]; };
  const MAXG = 5;
  const G = () => ls.get('eb_game_' + TODAY, { g: [], done: false, win: false });
  const setG = (s) => ls.set('eb_game_' + TODAY, s);
  const items = (r) => r.groups.flatMap((g) => g.items).filter((x) => !/^(מלח|קורט מלח)$/.test(x.trim()));
  const norm = (t) => String(t || '').replace(/[״"׳'’,.\-–:()!]/g, '').replace(/\s+/g, ' ').trim();

  const cardHTML = () => {
    const s = G(), L = LEVELS[lvl()], nx = LEVELS[lvl() + 1];
    const pct = nx ? Math.round(((P.pts - L[0]) / (nx[0] - L[0])) * 100) : 100;
    return `<div class="pc"><div class="pch"><div><b>${esc(L[1])}</b><span>${P.pts} נקודות${nx ? ' · עוד ' + (nx[0] - P.pts) + ' ל' + esc(nx[1]) : ''}</span></div><span class="pcst" title="רצף ימים"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2.3-4.8.3 1.6 1 2.6 2 3.1C11 9 11.2 6 12 3z"/></svg> ${P.streak || 1}</span></div>
      <div class="ppath" aria-hidden="true" style="--pp:${Math.min(1,(lvl()+pct/100)/(LEVELS.length-1)).toFixed(3)}">${LEVELS.map((l,j)=>`<i class="${j<lvl()?'on':j===lvl()?'cur':''}"></i>`).join('')}</div>
      <div class="pbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="התקדמות לרמה הבאה"><i style="width:${pct}%"></i></div>
      <button type="button" class="pgame" id="gOpen" data-ev="game:play"><span class="pgq" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.3-4.3"/><path d="M9.5 9.2a1.7 1.7 0 1 1 2.3 1.6c-.5.2-.8.6-.8 1.1v.4M11 14.3v.1"/></svg></span><span><b>נחשי את המתכון של היום</b><small>${s.done ? (s.win ? 'פתרת היום! חידה חדשה מחר' : 'החידה של היום נגמרה. חדשה מחר') : 'רמז אחרי רמז, עד 5 ניחושים. עד 45 נקודות'}</small></span></button>
      <button type="button" class="pmore" id="pOpen" data-ev="game:badges">התגים והנקודות שלי</button></div>`;
  };

  const dlg = (id, html) => {
    let d = $('#' + id);
    if (!d) { d = document.createElement('dialog'); d.id = id; d.className = 'pdlg'; document.body.append(d); d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); }
    d.innerHTML = html; if (!d.open) (d.showModal ? d.showModal() : d.setAttribute('open', ''));
    return d;
  };

  const gameHTML = () => {
    const r = puzzle(); if (!r) return '<p>אין חידה היום.</p>';
    const s = G(), wrong = s.g.filter((x) => x !== r.id).length;
    const its = items(r), show = s.done ? its.length : Math.min(its.length, 1 + wrong);
    const blur = s.done ? 0 : [26, 15, 9, 5, 2][Math.min(wrong, 4)];
    const tries = s.g.map((id) => { const x = EB.R.find((y) => y.id === id); return `<li class="${id === r.id ? 'ok' : 'no'}">${id === r.id ? '✓' : '✕'} ${esc(x ? x.title : id)}</li>`; }).join('');
    const end = s.done ? `<div class="gend ${s.win ? 'w' : 'l'}"><b>${s.win ? '🎉 נכון! זה ' + esc(r.title) : 'הפעם זה היה ' + esc(r.title)}</b><span>${s.win ? 'פתרת ב־' + s.g.length + ' מתוך ' + MAXG : 'מחר יש חידה חדשה'}</span>
        <div class="grow"><a class="mini" href="#r-${esc(r.id)}" id="gGo" data-ev="game:${s.win ? 'win_recipe' : 'lose_recipe'}">למתכון</a><button type="button" class="mini ghost" id="gShare" data-ev="game:share">שיתוף התוצאה</button></div></div>` :
      `<div class="gsug" id="gS" role="listbox" aria-label="הצעות"></div><form id="gF" class="gf"><input id="gQ" type="text" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="איזה מתכון זה?" aria-label="הניחוש שלך"><button class="btn pri" type="submit">ניחוש</button></form><p class="gleft">נשארו ${MAXG - s.g.length} ניחושים. כל טעות חושפת עוד מצרך ומחדדת את התמונה.</p>`;
    return `<div class="aih"><h3>נחשי את המתכון</h3><button class="circ" type="button" data-x aria-label="סגירה">×</button></div>
      <div class="gimg"><img src="${esc(r.img)}" alt="" style="filter:blur(${blur}px)"></div>
      <h4 class="gh">המצרכים שנחשפו</h4><ul class="gits">${its.slice(0, show).map((x) => `<li>${esc(x)}</li>`).join('')}${show < its.length ? `<li class="hid">עוד ${its.length - show} מצרכים מוסתרים</li>` : ''}</ul>
      ${tries ? `<ul class="gtr">${tries}</ul>` : ''}${end}`;
  };
  const openGame = () => { const d = dlg('gameD', gameHTML()); wireGame(d); };
  const wireGame = (d) => {
    d.querySelector('[data-x]')?.addEventListener('click', () => d.close());
    d.querySelector('#gGo')?.addEventListener('click', () => d.close());
    d.querySelector('#gShare')?.addEventListener('click', shareGame);
    const f = d.querySelector('#gF'); if (!f) return;
    const q = d.querySelector('#gQ'), sg = d.querySelector('#gS');
    const sugg = () => {
      const v = norm(q.value); if (v.length < 2) { sg.innerHTML = ''; return; }
      const tried = G().g, hits = EB.R.filter((x) => !tried.includes(x.id) && norm(x.title).includes(v)).slice(0, 5);
      sg.innerHTML = hits.map((x) => `<button type="button" class="gso" data-id="${esc(x.id)}">${esc(x.title)}</button>`).join('') || '<span class="gsn">בחרי מתכון מהרשימה שנפתחת כשמקלידים</span>';
    };
    q.addEventListener('input', sugg);
    sg.addEventListener('click', (e) => { const b = e.target.closest('.gso'); if (!b) return; const x = EB.R.find((y) => y.id === b.dataset.id); if (!x) return; q.value = x.title; sg.innerHTML = ''; f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit', { cancelable: true })); });
    f.addEventListener('submit', (e) => {
      e.preventDefault(); e.stopPropagation();
      const r = puzzle(), v = norm(d.querySelector('#gQ').value); if (!v) return;
      const hits = EB.R.filter((x) => norm(x.title).includes(v)); const pick = EB.R.find((x) => norm(x.title) === v) || (hits.length === 1 ? hits[0] : null);
      if (!pick) { toast(hits.length ? 'בחרי אחד מהמתכונים שמופיעים מעל' : 'בחרי מתכון מהרשימה שנפתחת כשמקלידים'); sugg(); return; }
      const s = G(); if (s.done || s.g.includes(pick.id)) { if (s.g.includes(pick.id)) toast('כבר ניחשת את זה'); return; }
      s.g.push(pick.id);
      if (pick.id === r.id) { s.done = true; s.win = true; }
      else if (s.g.length >= MAXG) { s.done = true; }
      setG(s);
      const box = d.querySelector('.gimg');
      if (s.win) {
        const n = 20 + (MAXG - s.g.length) * 5;
        award('game', n, box); badge('g1'); if (s.g.length === 1) badge('g_first');
        P.log['g|' + TODAY] = 1; save(); if (count('g|') >= 10) badge('g10');
      } else if (s.done) { award('game', 5, box); }
      else if (!RM) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }
      d.innerHTML = gameHTML(); wireGame(d); paint();
    });
  };
  const shareGame = async () => {
    const s = G(), r = puzzle();
    const sq = s.g.map((id) => (id === r.id ? '🟩' : '🟥')).join('');
    const t = `נחשי את המתכון של אסתי בר 🧩\n${s.win ? 'פתרתי ב־' + s.g.length + '/' + MAXG : 'לא הצלחתי היום'} ${sq}\nנסו גם: https://estybarr.com/`;
    award('share-game', 5, $('#gShare'));
    try { if (navigator.share) { await navigator.share({ text: t }); return; } } catch (e) { return; }
    location.href = 'https://wa.me/?text=' + encodeURIComponent(t);
  };

  // ---------- profile ----------
  const openMe = () => {
    const L = LEVELS[lvl()];
    const d = dlg('meD', `<div class="aih"><h3>${L[2]} ${esc(L[1])}</h3><button class="circ" type="button" data-x aria-label="סגירה">×</button></div>
      <h4 class="gh">איך צוברים נקודות</h4><ul class="how"><li>כניסה כל יום, ובונוס על רצף</li><li>פתרון החידה היומית</li><li>שמירת מתכון למועדפים</li><li>סימון כל השלבים במתכון</li><li>שיתוף מתכון או תוצאה</li><li>שאלה ל־AI על מתכון</li><li>חשיפת טיפ היום</li><li>הרשמה להתראת הטיפ היומי</li></ul>
      <div class="stats"><div><b>${P.pts}</b><span>נקודות</span></div><div><b>${P.streak || 1}</b><span>ימים ברצף</span></div><div><b>${P.best || 1}</b><span>הרצף הכי ארוך</span></div></div>
      <h4 class="gh">התגים שלי</h4><div class="bdg">${Object.entries(BADGES).map(([id, b]) => `<div class="${P.badges.includes(id) ? 'on' : ''}"><span>${b[0]}</span><small>${esc(b[1])}</small></div>`).join('')}</div>

      <div class="set"><div class="row"><span>צלילים</span><button class="sw lt" type="button" role="switch" aria-checked="${P.sound}" aria-label="צלילים" id="sndT"></button></div></div>
      <p class="hint">הנקודות נשמרות בטלפון הזה.</p>`);
    d.querySelector('[data-x]').addEventListener('click', () => d.close());
    d.querySelector('#sndT').addEventListener('click', (e) => { P.sound = !P.sound; save(); e.currentTarget.setAttribute('aria-checked', String(P.sound)); if (P.sound) chime(false); });
  };

  // ---------- hooks on the site's own actions ----------
  const rid = () => (location.hash.match(/^#r-(.+)$/) || [])[1];
  document.addEventListener('click', (e) => {
    if (e.target.closest('#ptsB') || e.target.closest('#pOpen')) { openMe(); return; }
    if (e.target.closest('#gOpen')) { openGame(); return; }
    const sv = e.target.closest('#save');
    if (sv && sv.getAttribute('aria-pressed') === 'true') { award('fav|' + rid(), 3, sv, false) && count('fav|') >= 5 && badge('f5'); return; }
    if (e.target.closest('#share')) { award('share|' + rid(), 5, e.target.closest('#share')); return; }
    const st = e.target.closest('.step');
    if (st) {
      const all = $$('.step'), on = all.filter((b) => b.getAttribute('aria-pressed') === 'true');
      if (all.length && on.length === all.length && award('done|' + rid(), 15, st)) {
        P.log['c|' + rid()] = 1; save(); badge('c1'); if (count('c|') >= 10) badge('c10');
      }
    }
  });
  // שמירה מהסימנייה בכרטיס: אותן 3 נקודות, פעם אחת לכל מתכון (כמו בדף המתכון)
  document.addEventListener('eb:fav', (e) => { const d = e.detail || {}; if (d.on && d.id) { award('fav|' + d.id, 3, d.el || null, false) && count('fav|') >= 5 && badge('f5'); } });
  document.addEventListener('eb:tip', () => award('tip', 2, $('#tipBtn')));
  document.addEventListener('eb:push', () => award('push', 10, $('#pushBtn'), false));
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'aiF') return;
    if (!$('#aiQ').value.trim()) return;
    for (let i = 1; i <= 3; i++) if (award('ai' + i, 3, $('#aiB'))) break;
  }, true);

  // redraw the home card whenever the main script draws a view
  const mo = new MutationObserver(() => { head(); paint(); });
  const view = $('#view'); if (view) mo.observe(view, { childList: true });
  head(); paint(); visit();
  window.EBplay = { openGame, openMe };
})();
