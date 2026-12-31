/* PREVIEW ONLY: מריץ axe על כל התבניות, בשני המצבים */
(function(){
  var out=document.getElementById('__axeOut');
  var sleep=function(ms){return new Promise(function(r){setTimeout(r,ms)})};
  var de=document.documentElement;
  var R='mini-upside-down-cheesecake-lotus';
  var steps=[
    ['home','#home',null],['recipes','#recipes',null],['coupons','#coupons',null],['me','#me',null],
    ['recipe','#r-tiramisu-sufganiyot',null],
    ['signin','#me',function(){var b=[].slice.call(document.querySelectorAll('#view button')).filter(function(x){return /התחברי לאתר/.test(x.textContent)})[0];if(b)b.click();}],
    ['ai','#r-tiramisu-sufganiyot',function(){var b=document.querySelector('[data-ai="ask"]');if(b&&!b.closest('[hidden]'))b.click();}],
    ['cook','#r-tiramisu-sufganiyot',function(){var b=document.getElementById('ckGo');if(b)b.click();}],
    ['axmenu','#home',function(){var b=document.getElementById('axFab');if(b)b.click();}],
    ['search','#recipes',function(){var i=document.querySelector('#view input[type=search],#view [role=combobox]');if(i){i.focus();i.value='שוקולד';i.dispatchEvent(new Event('input',{bubbles:true}));}}]
  ];
  function closeAll(){[].slice.call(document.querySelectorAll('dialog[open]')).forEach(function(d){try{d.close()}catch(e){}});}
  async function one(name,hash,act,mode){
    closeAll();
    if(location.hash!==hash){location.hash=hash;await sleep(1500);}else await sleep(300);
    if(act){act();await sleep(1200);}
    var r=await axe.run({exclude:[['#__axe']]},{runOnly:{type:'tag',values:['wcag2a','wcag2aa','best-practice']},resultTypes:['violations','incomplete']});
    var s='['+mode+'] '+name+': '+r.violations.length+' viol';
    r.violations.forEach(function(v){s+='\n  - '+v.id+' x'+v.nodes.length+': '+v.nodes.slice(0,4).map(function(n){var m=(n.any.concat(n.all,n.none)[0]||{}).message||'';var cr=/contrast of ([\d.]+)/.exec(m);return n.target.join(' ')+(cr?' ('+cr[1]+')':'')}).join(' | ');});
    var cc=r.incomplete.filter(function(i){return i.id==='color-contrast'})[0];
    s+='\n  incomplete-contrast x'+(cc?cc.nodes.length:0)+'; other-incomplete: '+r.incomplete.filter(function(i){return i.id!=='color-contrast'}).map(function(i){return i.id+' x'+i.nodes.length+' ['+i.nodes.slice(0,3).map(function(n){return n.target.join(' ')}).join(' | ')+']'}).join(',');
    return s;
  }
  window.__axeAll=async function(modes){
    var res=[];
    for(var m=0;m<modes.length;m++){
      var mode=modes[m];
      de.classList.toggle('ax-hc',mode==='hc');de.classList.toggle('ax-on',mode==='hc');
      for(var i=0;i<steps.length;i++){out.textContent='running '+mode+' '+steps[i][0]+'…\n'+res.join('\n');
        try{res.push(await one(steps[i][0],steps[i][1],steps[i][2],mode));}catch(e){res.push('['+mode+'] '+steps[i][0]+' ERR '+e);}
      }
    }
    closeAll();
    out.textContent='ALLDONE w='+innerWidth+'\n'+res.join('\n');
  };
})();
