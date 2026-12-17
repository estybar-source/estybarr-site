// אסתי בר מתכונים: השרת של האתר.
// כל נתיב שמופיע ב־routes מטופל כאן, וכל השאר מוגש מהתיקייה public.
import { handleAi } from './ai.js';
import { handleSite } from './site.js';

const routes = {
  '/api/ai': handleAi,
};

export default {
  async fetch(req, env, ctx) {
    const path = new URL(req.url).pathname;
    const h = routes[path];
    if (h) return h(req, env, ctx);
    // לוח הניהול, כניסה עם מייל, תגובות, קופונים ומונים (src/site.js)
    const site = await handleSite(req, env, ctx);
    if (site) return site;
    if (path.startsWith('/api/')) {
      return new Response(JSON.stringify({ error: 'not_found' }), {
        status: 404, headers: { 'content-type': 'application/json; charset=utf-8' } });
    }
    return env.ASSETS.fetch(req);
  },
};
