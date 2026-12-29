# יוצר תמונות קטנות (WebP, רוחב 600) לכרטיסי המתכונים, מתוך public/img/cNN.jpg
# הרצה מתיקיית הפרויקט: python3 scripts/make-thumbs.py
# תמונה בלי גרסה קטנה עדיין מוצגת: הדף חוזר לתמונה המקורית.
import os
from PIL import Image
src, out = 'public/img', 'public/img/t'
os.makedirs(out, exist_ok=True)
for f in sorted(os.listdir(src)):
    if not (f.startswith('c') and f.endswith('.jpg')):
        continue
    o = os.path.join(out, f[:-4] + '.webp')
    if os.path.exists(o) and os.path.getmtime(o) >= os.path.getmtime(os.path.join(src, f)):
        continue
    im = Image.open(os.path.join(src, f)).convert('RGB')
    if im.size[0] > 600:
        im = im.resize((600, round(im.size[1] * 600 / im.size[0])), Image.LANCZOS)
    im.save(o, 'WEBP', quality=72, method=6)
    print('made', o)
