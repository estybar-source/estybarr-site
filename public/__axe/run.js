/* בדיקת axe בתצוגה מקדימה בלבד (לא עולה לאתר החי). מופעל עם ?axe=1 */
(function(){
  var p=new URLSearchParams(location.search);
  if(p.get('ax')){try{var m={hc:{hc:true},t2:{t:2},z:{t:2,hc:true,still:true}};localStorage.setItem('eb_ax',JSON.stringify(m[p.get('ax')]||{}));}catch(e){}}
  if(p.get('ax')==='off'){try{localStorage.removeItem('eb_ax')}catch(e){}}
  var box=document.createElement('div');box.id='__axe';box.setAttribute('style','position:fixed;z-index:2147483647;left:0;right:0;top:0;max-height:45vh;overflow:auto;background:#000;color:#0f0;font:12px/1.35 monospace;direction:ltr;text-align:left;padding:6px');
  var b=document.createElement('button');b.id='__axeRun';b.textContent='RUN AXE';b.setAttribute('style','background:#0f0;color:#000;font:bold 12px monospace;padding:4px 8px');
  var out=document.createElement('pre');out.id='__axeOut';out.setAttribute('style','white-space:pre-wrap;margin:4px 0 0');
  box.appendChild(b);box.appendChild(out);
  function run(){out.textContent='running…';
    axe.run({exclude:[['#__axe']]},{runOnly:{type:'tag',values:['wcag2a','wcag2aa','best-practice']},resultTypes:['violations','incomplete']}).then(function(r){
      var s='URL '+location.pathname+location.search+location.hash+' | w='+innerWidth+' | cls='+document.documentElement.className+'\nVIOLATIONS '+r.violations.length+'\n';
      r.violations.forEach(function(v){s+='- '+v.id+' ['+v.impact+'] x'+v.nodes.length+' :: '+v.help+'\n';v.nodes.slice(0,6).forEach(function(n){s+='    '+n.target.join(' ')+' | '+(n.any.concat(n.all,n.none).map(function(c){return c.message}).join('; ')).slice(0,220)+'\n';});});
      var cc=r.incomplete.filter(function(i){return i.id==='color-contrast'})[0];
      s+='INCOMPLETE '+r.incomplete.map(function(i){return i.id+' x'+i.nodes.length}).join(', ')+'\n';
      out.textContent=s;
    }).catch(function(e){out.textContent='ERR '+e});}
  b.addEventListener('click',run);
  function go(){document.body.appendChild(box);var sc=document.createElement('script');sc.src='/__axe/axe.min.js';sc.onload=function(){if(p.get('all')){var s2=document.createElement('script');s2.src='/__axe/all.js';s2.onload=function(){setTimeout(function(){window.__axeAll(p.get('all')==='hc'?['hc']:p.get('all')==='def'?['default']:['default','hc'])},4000)};document.head.appendChild(s2);}else setTimeout(run,+(p.get('d')||3500));};document.head.appendChild(sc);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
