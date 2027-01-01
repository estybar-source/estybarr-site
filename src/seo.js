// כתובת ייעודית לכל מתכון: /r/<מזהה>
// הדף עצמו הוא אותו דף של האתר, אבל עם כותרת, תיאור, תמונת שיתוף ונתוני Recipe
// שגוגל, וואטסאפ ואינסטגרם קוראים. הקישורים הישנים (#r-...) ממשיכים לעבוד כמו קודם.
import { getRecipes } from './site.js';

const ID_OK = /^[A-Za-z0-9_-]{1,80}$/;
const SITE = 'אסתי בר מתכונים';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
// JSON בתוך <script>: בלי </ שיכול לסגור את התגית
const ld = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

function recipeLd(r, url, origin) {
  const img = r.img ? new URL(r.img.replace(/^\//, ''), origin + '/').href : undefined;
  const steps = (r.steps || []).filter((s) => typeof s === 'string').map((t) => ({ '@type': 'HowToStep', text: t }));
  const o = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: r.title,
    url,
    author: { '@type': 'Person', name: 'אסתי בר' },
    inLanguage: 'he',
    recipeCategory: r.cat || undefined,
    keywords: [r.kosher, ...(r.tags || [])].filter(Boolean).join(', ') || undefined,
    description: clip(r.intro, 300) || undefined,
    image: img ? [img] : undefined,
    datePublished: /^\d{4}-\d{2}-\d{2}/.test(r.date || '') ? r.date.slice(0, 10) : undefined,
    recipeYield: r.yield || undefined,
    recipeIngredient: (r.groups || []).flatMap((g) => g.items || []),
    recipeInstructions: steps.length ? steps : undefined,
  };
  const m = /^https:\/\/iframe\.mediadelivery\.net\/embed\/(\d+)\/([\w-]+)$/.exec(r.embed || '');
  if (m && img && o.datePublished) {
    o.video = { '@type': 'VideoObject', name: r.title, description: o.description || r.title, thumbnailUrl: [img], uploadDate: o.datePublished, embedUrl: r.embed };
  }
  return o;
}

export async function handleSeo(req, env) {
  const u = new URL(req.url);
  if (req.method !== 'GET' && req.method !== 'HEAD') return null;
  if (u.pathname === '/sitemap.xml') {
    const list = await getRecipes(env, u.origin);
    const rows = [`<url><loc>${u.origin}/</loc></url>`].concat(list.filter((r) => ID_OK.test(r.id)).map((r) =>
      `<url><loc>${u.origin}/r/${encodeURIComponent(r.id)}</loc>${/^\d{4}-\d{2}-\d{2}/.test(r.date || '') ? `<lastmod>${r.date.slice(0, 10)}</lastmod>` : ''}</url>`));
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${rows.join('')}</urlset>`,
      { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  }
  const m = /^\/r\/([^/]+)\/?$/.exec(u.pathname);
  if (!m) return null;
  let id = m[1];
  try { id = decodeURIComponent(id); } catch (e) { return null; }
  if (!ID_OK.test(id)) return null;
  const list = await getRecipes(env, u.origin);
  const r = list.find((x) => x.id === id);
  const page = await env.ASSETS.fetch(new Request(u.origin + '/'));
  if (!r) return new Response(page.body, { status: 404, headers: page.headers });
  let html = await page.text();
  const url = `${u.origin}/r/${encodeURIComponent(r.id)}`;
  const title = `${r.title} · ${SITE}`;
  const desc = clip(r.intro || `המתכון של אסתי בר: ${r.title}`, 160);
  const img = r.img ? new URL(r.img.replace(/^\//, ''), u.origin + '/').href : '';
  const head = [
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:type" content="article">`,
    `<meta property="og:site_name" content="${esc(SITE)}">`,
    `<meta property="og:title" content="${esc(r.title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:locale" content="he_IL">`,
    img ? `<meta property="og:image" content="${esc(img)}">` : '',
    `<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}">`,
    `<script type="application/ld+json">${ld(recipeLd(r, url, u.origin))}</script>`,
  ].filter(Boolean).join('\n');
  html = html.replace(/<link rel="canonical"[^>]*>\n?/, '').replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`).replace('</head>', head + '\n</head>');
  const h = new Headers(page.headers);
  h.set('content-type', 'text/html; charset=utf-8');
  h.delete('content-length');
  h.set('cache-control', 'public, max-age=0, must-revalidate');
  return new Response(req.method === 'HEAD' ? null : html, { status: 200, headers: h });
}
