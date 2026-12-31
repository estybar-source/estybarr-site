// אסתי בר מתכונים: השרת של האתר.
// כל נתיב שמופיע ב־routes מטופל כאן, וכל השאר מוגש מהתיקייה public.
import { handleAi } from './ai.js';
import { handleSite, notifyPending, newsRun, cleanEvents, adminGate } from './site.js';
import { handlePush, sendDailyTip, sendNewRecipePush } from './push.js';
import { handleSeo } from './seo.js';

const routes = {
  '/api/ai': handleAi,
};

export default {
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    // one address for the site: http and www go to https://estybarr.com, so the sign-in
    // cookie (which only travels over https) is kept and works on every visit
    if (/^(www\.)?estybarr\.com$/.test(u.hostname) && (u.protocol === 'http:' || u.hostname.startsWith('www.'))) {
      const to = 'https://estybarr.com' + u.pathname + u.search;
      return Response.redirect(to, req.method === 'GET' || req.method === 'HEAD' ? 301 : 308);
    }
    const path = u.pathname;
    // the dashboard pages exist only for Esty; anyone else gets the same "no such page"
    // answer as any address that doesn't exist on the site
    let np = path;
    try { np = decodeURIComponent(path); } catch (e) {}
    np = np.replace(/[\\/]+/g, '/');
    // PREVIEW ONLY, never merged to main: the dashboard page with sample data on a branch preview
    const demoAdmin = /^[a-z0-9]+-estybarr-site\.stbeautyil\.workers\.dev$/.test(u.hostname) && u.hostname.startsWith('journeys-') && u.searchParams.get('demo') === '1';
    if (/^\/admin(\/|$)/i.test(np) && !demoAdmin && !(await adminGate(req, env))) {
      return env.ASSETS.fetch(new Request(new URL('/__no_such_page__', u), { method: 'GET' }));
    }
    const h = routes[path];
    if (h) return h(req, env, ctx);
    // התראת הטיפ היומי (src/push.js)
    const push = await handlePush(req, env);
    if (push) return push;
    // כתובת לכל מתכון (/r/...) ומפת האתר לגוגל (src/seo.js)
    const seo = await handleSeo(req, env).catch((e) => { console.log('seo failed', e && e.message); return null; });
    if (seo) return seo;
    // לוח הניהול, כניסה עם מייל, תגובות, קופונים ומונים (src/site.js)
    const site = await handleSite(req, env, ctx);
    if (site) return site;
    if (path.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'not_found' }), {
        status: 404, headers: { 'content-type': 'application/json; charset=utf-8' } });
    }
    return env.ASSETS.fetch(req);
  },
  // every hour: one summary email to Esty if new comments wait for approval
  async scheduled(event, env, ctx) {
    ctx.waitUntil(notifyPending(env).catch((e) => console.log('notify failed', e && e.message)));
    // email to readers who asked to hear about new recipes
    ctx.waitUntil(newsRun(env).catch((e) => console.log('news failed', e && e.message)));
    ctx.waitUntil(cleanEvents(env).catch((e) => console.log('clean failed', e && e.message)));
    // 08:00 Israel time: the daily tip notification
    ctx.waitUntil(sendDailyTip(env).catch((e) => console.log('push failed', e && e.message)));
    ctx.waitUntil(sendNewRecipePush(env).catch((e) => console.log('rec push failed', e && e.message)));
  },
};
