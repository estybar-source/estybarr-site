// הפניות מהאתר הישן esty-blog.com לאתר החדש.
// כל כתובת ישנה עוברת (301) למתכון המקביל ב־estybarr.com, ואם אין מתכון מקביל: לדף הבית.
// הקוד פועל רק כשהבקשה מגיעה לכתובת esty-blog.com (אחרי שהדומיין מחובר ל־Worker הזה),
// ולכן הוא לא משנה שום דבר באתר עצמו.
// רשימת ההתאמות המלאה: recipes-site/redirects/esty-blog-map.csv בתיקיית הפרויקט.

const OLD_HOSTS = /^(www\.)?esty-blog\.com$/i;
const NEW = 'https://estybarr.com';

// נתיב ישן (בלי / בהתחלה ובסוף) -> מזהה המתכון באתר החדש
const MAP = {
  "recipes/סיגר-פילו-גבינות-בתנור": "crispy-cheese-cigars",
  "recipes/כדורי-שוקולד-ממכרים": "ig-C1E5uEUMfJ2",
  "recipes/פסטה-שמנת-פטריות-כמו-במסעדה": "ig-DMsakvQs_hr",
  "recipes/אוזני-המן": "ig-DU0fD6JCEBh",
  "recipes/עוגת-שוקולד-חמה-נימוחה-ללא-קמח": "ig-C0ZAKYhMJcT",
  "recipes/כנאפה-כמו-בשוק": "ig-C7gnbLnMCio",
  "recipes/לביבות": "ig-DEKlGYKs8yZ",
  "recipes/שקשוקה-פסטה": "ig-Cxuke55s4xy",
  "recipes/חלות-עננים": "ig-CtymnhVuONL",
  "recipes/עוגת-שמרים-נתלשת": "ig-Cv4kroqtnqt",
  "recipes/עוגת-תפוזים-גבוהה-מאד": "ig-Cy-23T1M9v3",
  "recipes/אסאדו-בתנור": "ig-DAGcfjEMO-H",
  "recipes/דובשניות-ביתיות-נדירות": "homemade-dubshaniyot",
  "recipes/חומוס-ביתי-מהיר-משימורים": "ig-Cy3AWFesgoe",
  "אסאדו-בתנור": "ig-DAGcfjEMO-H"
};

function target(pathname) {
  let p = pathname;
  try { p = decodeURIComponent(p); } catch (e) {}
  p = p.replace(/\/+/g, '/').replace(/^\/|\/$/g, '').normalize('NFC');
  const id = MAP[p];
  return id ? `${NEW}/r/${encodeURIComponent(id)}` : `${NEW}/`;
}

// מחזיר תשובת הפניה אם הבקשה שייכת לאתר הישן, אחרת null
export function oldSiteRedirect(req) {
  const u = new URL(req.url);
  if (OLD_HOSTS.test(u.hostname)) return Response.redirect(target(u.pathname), 301);
  // בדיקה בתצוגה המקדימה בלבד: /__old/esty-blog/<נתיב ישן>
  if (u.hostname.endsWith('.workers.dev') && u.pathname.startsWith('/__old/esty-blog/')) {
    return Response.redirect(target(u.pathname.slice('/__old/esty-blog'.length)), 302);
  }
  return null;
}
