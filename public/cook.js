/* מצב בישול צעד אחר צעד: צעד אחד במסך, טיימרים מתוך הטקסט, קפיצה לרגע בסרטון */
(()=>{
const E=window.EB;if(!E)return;const esc=E.esc,toast=E.toast,IC=E.IC;
const X='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const CL=IC&&IC.clock?IC.clock:'';
const PL=IC&&IC.play?IC.play:'';
const STOP=new Set('גרם מל מ״ל מ"ל ליטר כוס כוסות כף כפות כפית כפיות חבילה חבילת חבילות קורט חופן קילו ק״ג יחידות יחידה של עם או לפי הטעם טרי טרייה טריים קצוץ קצוצה קצוצים חתוך חתוכה חתוכים גדול גדולה גדולים קטן קטנה קטנים בטעם נוסף נוספת נוספים חצי רבע שליש מומס מומסת בערך במידת הצורך אבקת לפידור לקישוט להגשה מכל צד לשמירה כמה אפשר בנוסף שלם שלמה טרה פרוסות פרוסה קוביות קוביית ראש עלים מופרד מופרדים ללא הליבה רגילים רגיל מיני דקות דקה דק דקים רצועות מקולף קלוף איכותי איכותית'.split(' '));
const norm=t=>String(t||'').replace(/[^\u0590-\u05FFa-zA-Z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const strip=w=>w.length>4&&/^[והבלמשכ]/.test(w)?w.slice(1):w;
const words=t=>norm(t).split(' ').filter(w=>w.length>=3&&!/^\d/.test(w)&&!STOP.has(w));
const needs=(r,step)=>{const st=' '+norm(step)+' ';const out=[];const has=w=>st.includes(w);
 r.groups.forEach(g=>g.items.forEach(it=>{const ws=words(it).map(strip).filter(w=>w.length>=3&&!STOP.has(w)).slice(0,3);if(!ws.length)return;
  const ok=ws.length<=2?ws.some(has):(has(ws[0])&&(ws[0].length>=5||has(ws[1])||has(ws[2])));
  if(ok&&!out.includes(it))out.push(it);}));return out.slice(0,6);};
const W={'דקה':60,'דקות':60,"דק'":60,'דק׳':60,'שעה':3600,'שעות':3600,'שנייה':1,'שניות':1};
const times=t=>{t=String(t||'');const out=[];const add=(s,l)=>{if(s>0&&!out.some(x=>x.s===s))out.push({s,l});};
 const re=/(\d+(?:[.,]\d+)?)\s*(?:[-–]\s*(\d+(?:[.,]\d+)?)\s*)?(דקות|דקה|דק['׳]|שעות|שעה|שניות|שנייה)/g;let m;
 while((m=re.exec(t))){const a=parseFloat(m[1].replace(',','.'));add(Math.round(a*W[m[3]]),m[0].replace(/\s+/g,' '));}
 [[/שעה וחצי/,5400],[/שעתיים/,7200],[/חצי שעה/,1800],[/רבע שעה/,900],[/(?:^|\s)כחצי דקה/,30],[/(?:^|\s)(?:כ|ל)דקה(?![\u0590-\u05FF])|עוד דקה(?![\u0590-\u05FF])|דקה אחת/,60]].forEach(([r,s])=>{const x=t.match(r);if(x)add(s,x[0].replace(/^[^\u0590-\u05FF]+/,'').trim());});
 return out.slice(0,2);};
const fmt=s=>{s=Math.max(0,Math.ceil(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0');};
const dur=s=>s>=3600?(s%3600?Math.floor(s/3600)+' שע׳ '+Math.round(s%3600/60)+' דק׳':(s/3600===1?'שעה':s/3600+' שעות')):(s===60?'דקה':s>=60?Math.round(s/60)+' דקות':s+' שניות');

let cur=null,idx=0,vHome=null,vBox=null;
let ST={};fetch('step-times.json').then(r=>r.ok?r.json():{}).then(d=>{ST=d||{};}).catch(()=>{});
const stepAt=r=>Array.isArray(r.stepAt)?r.stepAt:(ST[r.id]||null);
const T=[];let tick=null,actx=null;
const dlg=document.createElement('dialog');dlg.id='ck';dlg.setAttribute('aria-label','מצב בישול צעד אחר צעד');document.body.appendChild(dlg);
const fl=document.createElement('div');fl.id='ckFloat';fl.className='cktm';document.body.appendChild(fl);

const beep=()=>{try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();[0,.35,.7].forEach(d=>{const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;o.connect(g);g.connect(actx.destination);g.gain.setValueAtTime(.0001,actx.currentTime+d);g.gain.exponentialRampToValueAtTime(.35,actx.currentTime+d+.02);g.gain.exponentialRampToValueAtTime(.0001,actx.currentTime+d+.28);o.start(actx.currentTime+d);o.stop(actx.currentTime+d+.3);});}catch(e){}
 try{navigator.vibrate&&navigator.vibrate([300,150,300]);}catch(e){}};
const tmHTML=()=>T.map((t,i)=>{const left=(t.end-Date.now())/1000;return `<button type="button" data-tm="${i}" class="${left<=0?'end':''}" aria-label="${left<=0?'הטיימר הסתיים, לחיצה תסגור אותו':'טיימר, לחיצה תבטל אותו'}">${CL}${left<=0?'הזמן נגמר!':fmt(left)}<span style="font-weight:400;opacity:.85">צעד ${t.n}</span></button>`;}).join('');
const drawT=()=>{const h=tmHTML();const a=dlg.querySelector('.cktm');if(a)a.innerHTML=h;fl.innerHTML=h;fl.classList.toggle('on',!!T.length&&!dlg.open);};
const run=()=>{if(tick)return;tick=setInterval(()=>{T.forEach(t=>{if(!t.rang&&t.end<=Date.now()){t.rang=1;beep();if(typeof toast==='function')toast('הטיימר של צעד '+t.n+' הסתיים');}});drawT();if(!T.length){clearInterval(tick);tick=null;}},500);};
const addT=(s,n)=>{T.push({end:Date.now()+s*1000,n,rang:0});try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();actx.resume&&actx.resume();}catch(e){}drawT();run();};
const onTm=e=>{const b=e.target.closest('[data-tm]');if(!b)return;const i=+b.dataset.tm;const t=T[i];
 if(t&&t.end>Date.now()&&!confirm('לבטל את הטיימר של צעד '+t.n+'?'))return;T.splice(i,1);drawT();};
dlg.addEventListener('click',onTm);fl.addEventListener('click',e=>{if(e.target.closest('[data-tm]')){if(cur&&location.hash==='#r-'+cur.id){open();}else onTm(e);}});

const list=r=>{const o=[];let sec='';(r.steps||[]).forEach((s,i)=>{if(s&&typeof s==='object'){sec=s.h||'';return;}o.push({t:String(s),i,sec});});return o;};
const vidEl=()=>dlg.querySelector('.ckvid video');
const draw=dir=>{const L=list(cur);const n=L.length;const done=idx>=n;
 const s=done?null:L[idx];const tms=s?times(s.t):[];const nd=s?needs(cur,s.t):[];
 const sa=s?stepAt(cur):null;const at=sa&&sa[s.i]!=null?sa[s.i]:null;
 dlg.querySelector('.ckh .t span').textContent=done?'סיימת את כל הצעדים':'צעד '+(idx+1)+' מתוך '+n;
 dlg.querySelector('.ckbar i').style.width=(done?100:Math.round(idx/n*100))+'%';
 const b=dlg.querySelector('.ckbody');
 b.innerHTML=done?`<div class="ckdone"><b>בתיאבון!</b><p style="margin:0">סיימת את כל הצעדים של ${typeof esc==='function'?esc(cur.title):''}.</p><button class="btn pri" type="button" data-ck="close" style="max-width:260px">חזרה למתכון</button></div>`
 :`<div class="ckstep ${dir<0?'back':'in'}">${s.sec?`<div class="cksec">${esc(s.sec)}</div>`:''}<div class="cknum" aria-hidden="true">${idx+1}</div><p class="cktx">${esc(s.t)}</p>
 ${tms.length||at!=null?`<div class="ckacts">${tms.map(t=>`<button class="ckchip go" type="button" data-sec="${t.s}">${CL}טיימר ${dur(t.s)}</button>`).join('')}${at!=null&&vidEl()?`<button class="ckchip" type="button" data-at="${+at}">${PL}לרגע הזה בסרטון</button>`:''}</div>`:''}
 ${nd.length?`<div class="ckneed"><h3>מה צריך לצעד הזה</h3><ul>${nd.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}</div>`;
 b.scrollTop=0;
 const pv=dlg.querySelector('[data-ck="prev"]'),nx=dlg.querySelector('[data-ck="next"]');
 pv.disabled=idx===0;nx.hidden=done;nx.textContent=idx===n-1?'סיימתי':'לצעד הבא';
 if(at!=null&&vidEl()&&dir!==0){/* לא מזיזים את הסרטון לבד, רק בלחיצה */}
 drawT();};
const go=d=>{const n=list(cur).length;const j=Math.min(Math.max(idx+d,0),n);if(j===idx)return;idx=j;draw(d);};

const open=()=>{const r=E.R.find(x=>'r-'+x.id===location.hash.slice(1));if(!r)return;
 if(!cur||cur.id!==r.id){idx=0;}cur=r;
 dlg.innerHTML=`<div class="ckh"><button class="circ" type="button" data-ck="close" aria-label="יציאה ממצב בישול">${X}</button><div class="t"><b>${esc(r.title)}</b><span></span></div></div>
 <div class="ckbar" aria-hidden="true"><i></i></div><div class="cktm" aria-live="polite"></div><div class="ckvid" hidden></div>
 <div class="ckbody" aria-live="polite"></div>
 <div class="ckf"><button class="btn sec" type="button" data-ck="prev">לצעד הקודם</button><button class="btn pri" type="button" data-ck="next">לצעד הבא</button></div>`;
 vBox=document.querySelector('#view .vid');
 if(vBox){vHome=document.createComment('vid');vBox.parentNode.insertBefore(vHome,vBox);const c=dlg.querySelector('.ckvid');c.hidden=false;c.appendChild(vBox);}
 if(!dlg.open)dlg.showModal();
 const sw=document.getElementById('cook');if(sw&&sw.getAttribute('aria-checked')!=='true')sw.click();
 draw(0);};
const close=()=>{if(vBox&&vHome){const v=vBox.querySelector('video');if(v&&!v.paused)v.pause();vHome.parentNode&&vHome.parentNode.replaceChild(vBox,vHome);}vBox=vHome=null;if(dlg.open)dlg.close();drawT();};
dlg.addEventListener('close',()=>{if(vBox)close();drawT();});
dlg.addEventListener('click',e=>{const a=e.target.closest('[data-ck]');
 if(a){const k=a.dataset.ck;if(k==='close')close();else if(k==='next')go(1);else if(k==='prev')go(-1);return;}
 const t=e.target.closest('[data-sec]');if(t){addT(+t.dataset.sec,idx+1);if(typeof toast==='function')toast('הטיימר התחיל');return;}
 const v=e.target.closest('[data-at]');if(v){const el=vidEl();if(el){try{el.currentTime=+v.dataset.at;el.play();}catch(err){}}}});
let sx=null,sy=null;
dlg.addEventListener('touchstart',e=>{if(e.target.closest('.ckvid'))return;sx=e.touches[0].clientX;sy=e.touches[0].clientY;},{passive:true});
dlg.addEventListener('touchend',e=>{if(sx==null)return;const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;sx=null;
 if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)go(dx>0?1:-1);},{passive:true});
dlg.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')go(1);else if(e.key==='ArrowRight')go(-1);});

const inject=()=>{const c=document.querySelector('#view .cook');if(!c||document.getElementById('ckGo'))return;
 const r=E.R.find(x=>'r-'+x.id===location.hash.slice(1));if(!r||!list(r).length)return;
 const b=document.createElement('button');b.type='button';b.id='ckGo';b.className='btn pri ckgo';
 b.innerHTML=`${PL}מצב בישול צעד אחר צעד`;b.addEventListener('click',open);c.after(b);};
new MutationObserver(inject).observe(document.getElementById('view'),{childList:true});
addEventListener('hashchange',()=>{if(dlg.open&&location.hash!=='#r-'+(cur&&cur.id))close();drawT();});
inject();
})();
