// אסתי בר מתכונים: התראת "הטיפ היומי" (Web Push).
// ההתראה נשלחת בלי תוכן (הטקסט קבוע ב-public/sw.js), אז אין צורך בהצפנת תוכן, רק בחתימת VAPID.
// מפתחות ה-VAPID נוצרים בפעם הראשונה ונשמרים בטבלה push_keys ב-D1.

import { getRecipes } from './site.js';
const J = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: J });

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, p256dh TEXT, auth TEXT, created_at TEXT NOT NULL, last_ok TEXT, fails INTEGER NOT NULL DEFAULT 0, last_test INTEGER)`,
  `CREATE TABLE IF NOT EXISTS push_keys (id INTEGER PRIMARY KEY CHECK (id = 1), pub TEXT NOT NULL, priv TEXT NOT NULL, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS push_log (day TEXT PRIMARY KEY, sent INTEGER, gone INTEGER, at TEXT)`,
  `CREATE TABLE IF NOT EXISTS push_state (k TEXT PRIMARY KEY, v TEXT)`,
];
// עמודות שנוספו אחר כך: לאיזו התראה נרשמו (טיפ / מתכון חדש), ומה נשלח אחרון לכל מכשיר
const COLS = ['tip INTEGER NOT NULL DEFAULT 1', 'rec INTEGER NOT NULL DEFAULT 0', 'last_kind TEXT', 'last_ref TEXT'];
let ready = false;
async function init(env) {
  if (ready) return;
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  for (const c of COLS) { try { await env.DB.prepare(`ALTER TABLE push_subs ADD COLUMN ${c}`).run(); } catch (e) { /* כבר קיימת */ } }
  ready = true;
}

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = new TextEncoder();

let keyCache = null;
async function keys(env) {
  if (keyCache) return keyCache;
  await init(env);
  let row = await env.DB.prepare('SELECT pub, priv FROM push_keys WHERE id = 1').first();
  if (!row) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const pub = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
    const priv = JSON.stringify(await crypto.subtle.exportKey('jwk', kp.privateKey));
    await env.DB.prepare('INSERT OR IGNORE INTO push_keys (id, pub, priv, created_at) VALUES (1, ?, ?, ?)').bind(pub, priv, new Date().toISOString()).run();
    row = await env.DB.prepare('SELECT pub, priv FROM push_keys WHERE id = 1').first();
  }
  const key = await crypto.subtle.importKey('jwk', JSON.parse(row.priv), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  keyCache = { pub: row.pub, key };
  return keyCache;
}

// only real browser push services, so the server never calls an address a visitor made up
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^(.+\.)?push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^(.+\.)?notify\.windows\.com$/, /^(.+\.)?push\.services\.mozilla\.com$/];
function okEndpoint(ep) {
  try {
    const u = new URL(ep);
    return u.protocol === 'https:' && PUSH_HOSTS.some((r) => r.test(u.hostname)) && ep.length < 1000;
  } catch { return false; }
}

async function vapidHeader(env, endpoint) {
  const { pub, key } = await keys(env);
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://estybarr.com' })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${pub}`;
}

async function sendOne(env, endpoint) {
  const r = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidHeader(env, endpoint), TTL: '43200', Urgency: 'normal', 'Content-Length': '0' },
  });
  return r.status;
}

async function sendTo(env, endpoint, kind = 'tip', ref = null) {
  await env.DB.prepare('UPDATE push_subs SET last_kind = ?, last_ref = ? WHERE endpoint = ?').bind(kind, ref, endpoint).run();
  const st = await sendOne(env, endpoint).catch(() => 0);
  const now = new Date().toISOString();
  if (st === 404 || st === 410) {
    await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(endpoint).run();
    return 'gone';
  }
  if (st >= 200 && st < 300) {
    await env.DB.prepare('UPDATE push_subs SET last_ok = ?, fails = 0 WHERE endpoint = ?').bind(now, endpoint).run();
    return 'ok';
  }
  await env.DB.prepare('UPDATE push_subs SET fails = fails + 1 WHERE endpoint = ?').bind(endpoint).run();
  return 'fail';
}

const ilParts = (d = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
};

// called every hour by the cron; sends once a day, in the 08:00 Israel-time run
export async function sendDailyTip(env) {
  const { day, hour } = ilParts();
  if (hour !== 8) return;
  // her rule: on Shabbat the tip doesn't change and no tip notification goes out
  if (ilWd() === 'Sat') return;
  await init(env);
  const claim = await env.DB.prepare('INSERT OR IGNORE INTO push_log (day, at) VALUES (?, ?)').bind(day, new Date().toISOString()).run();
  if (!claim.meta || claim.meta.changes !== 1) return;
  // drop subscriptions that failed again and again
  await env.DB.prepare('DELETE FROM push_subs WHERE fails >= 5').run();
  const { results } = await env.DB.prepare('SELECT endpoint FROM push_subs WHERE tip = 1').all();
  let sent = 0, gone = 0;
  for (let i = 0; i < results.length; i += 20) {
    const out = await Promise.all(results.slice(i, i + 20).map((r) => sendTo(env, r.endpoint)));
    sent += out.filter((x) => x === 'ok').length;
    gone += out.filter((x) => x === 'gone').length;
  }
  await env.DB.prepare('UPDATE push_log SET sent = ?, gone = ? WHERE day = ?').bind(sent, gone, day).run();
}

const ilWd = () => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'short' }).format(new Date());
async function stGet(env, k) { const r = await env.DB.prepare('SELECT v FROM push_state WHERE k = ?').bind(k).first(); return r ? JSON.parse(r.v) : null; }
async function stSet(env, k, v) { await env.DB.prepare('INSERT INTO push_state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, JSON.stringify(v)).run(); }
// called every hour by the cron: one notification for each new recipe, to whoever signed up for new recipes.
// keeps its own list of recipes it already announced, separate from the new-recipe email.
export async function sendNewRecipePush(env, origin = 'https://estybarr.com') {
  if (!env.DB) return;
  await init(env);
  const list = await getRecipes(env, origin);
  const ids = list.map((r) => r.id);
  const known = await stGet(env, 'rec_known');
  if (!known) { await stSet(env, 'rec_known', ids); return; }
  const kset = new Set(known);
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
  const fresh = list.filter((r) => !kset.has(r.id) && String(r.date || '') >= weekAgo);
  const old = ids.filter((id) => !kset.has(id) && !fresh.some((r) => r.id === id));
  if (old.length) { known.push(...old); await stSet(env, 'rec_known', known); }
  if (!fresh.length) return;
  // not at night and not over Shabbat, like the email
  const { hour } = ilParts(); const wd = ilWd();
  // from 9:00, so it never meets the 8:00 tip in the same run
  if (hour < 9 || hour >= 21 || (wd === 'Fri' && hour >= 13) || wd === 'Sat') return;
  const r = fresh[0]; // one per run, the rest go out in the next runs
  known.push(r.id); await stSet(env, 'rec_known', known);
  await env.DB.prepare('DELETE FROM push_subs WHERE fails >= 5').run();
  const { results } = await env.DB.prepare('SELECT endpoint FROM push_subs WHERE rec = 1').all();
  const ref = JSON.stringify({ id: r.id, title: String(r.title || '').slice(0, 120) });
  for (let i = 0; i < results.length; i += 20) await Promise.all(results.slice(i, i + 20).map((x) => sendTo(env, x.endpoint, 'rec', ref)));
}
export async function handlePush(req, env) {
  const path = new URL(req.url).pathname;
  if (!path.startsWith('/api/push/')) return null;
  try {
    if (path === '/api/push/key' && req.method === 'GET') {
      return json({ ok: true, key: (await keys(env)).pub });
    }
    if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
    const body = await req.json().catch(() => ({}));
    const ep = String(body.endpoint || '');
    if (!okEndpoint(ep)) return json({ ok: false, error: 'endpoint' }, 400);
    await init(env);
    if (path === '/api/push/subscribe') {
      const k = body.keys || {};
      const rec = body.topic === 'rec';
      await env.DB.prepare(`INSERT INTO push_subs (endpoint, p256dh, auth, created_at, tip, rec) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET fails = 0, ${rec ? 'rec' : 'tip'} = 1`)
        .bind(ep, String(k.p256dh || '').slice(0, 200), String(k.auth || '').slice(0, 100), new Date().toISOString(), rec ? 0 : 1, rec ? 1 : 0).run();
      return json({ ok: true });
    }
    if (path === '/api/push/status') {
      const row = await env.DB.prepare('SELECT tip, rec FROM push_subs WHERE endpoint = ?').bind(ep).first();
      return json({ ok: true, tip: !!(row && row.tip), rec: !!(row && row.rec) });
    }
    if (path === '/api/push/last') {
      const row = await env.DB.prepare('SELECT last_kind, last_ref FROM push_subs WHERE endpoint = ?').bind(ep).first();
      let ref = null; try { ref = row && row.last_ref ? JSON.parse(row.last_ref) : null; } catch (e) {}
      return json({ ok: true, kind: (row && row.last_kind) || 'tip', ref });
    }
    if (path === '/api/push/unsubscribe') {
      if (body.topic === 'rec' || body.topic === 'tip') {
        await env.DB.prepare(`UPDATE push_subs SET ${body.topic} = 0 WHERE endpoint = ?`).bind(ep).run();
        await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND tip = 0 AND rec = 0').bind(ep).run();
      } else await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(ep).run();
      return json({ ok: true });
    }
    if (path === '/api/push/test') {
      const row = await env.DB.prepare('SELECT last_test FROM push_subs WHERE endpoint = ?').bind(ep).first();
      if (!row) return json({ ok: false, error: 'nosub' }, 404);
      const now = Date.now();
      if (row.last_test && now - row.last_test < 60000) return json({ ok: false, error: 'wait' }, 429);
      await env.DB.prepare('UPDATE push_subs SET last_test = ? WHERE endpoint = ?').bind(now, ep).run();
      const r = await sendTo(env, ep);
      return json({ ok: r === 'ok', error: r === 'ok' ? undefined : r }, r === 'ok' ? 200 : 502);
    }
    return json({ ok: false, error: 'not_found' }, 404);
  } catch (e) {
    console.log('push error', e && e.message);
    return json({ ok: false, error: 'server' }, 500);
  }
}
