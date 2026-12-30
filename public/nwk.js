/* חדש השבוע במובייל: הכרטיס שבמרכז גדל בגלילה.
   הרוחב של כל כרטיס קבוע, ורק קנה המידה משתנה, כדי שהרצועה לא תזוז ולא תקפוץ. */
(function(){
  var mq=window.matchMedia('(max-width:767px)'), MIN=0.8, raf=0, target=null;
  function paint(rail){
    var cards=rail.children, n=cards.length; if(n<2) return;
    var r=rail.getBoundingClientRect(), sl=rail.scrollLeft, max=rail.scrollWidth-rail.clientWidth;
    var rtl=getComputedStyle(rail).direction==='rtl', p=max>0?(rtl?-sl:sl)/max:0, xs=[], w=cards[0].offsetWidth;
    p=Math.max(0,Math.min(1,p)); /* בלי קפיצה כשהאייפון נמתח בקצוות */
    for(var i=0;i<n;i++){var b=cards[i].getBoundingClientRect();xs.push(b.left+b.width/2-r.left+sl);}
    var step=Math.abs(xs[1]-xs[0])||w, focus=xs[0]+p*(xs[n-1]-xs[0]);
    for(var j=0;j<n;j++){
      var t=Math.min(1,Math.abs(xs[j]-focus)/step), s=1-(1-MIN)*t;
      cards[j].style.transform='scale('+s.toFixed(3)+')';
    }
    rail.setAttribute('data-live','');
  }
  function tick(){raf=0;if(target)paint(target);}
  document.addEventListener('scroll',function(e){
    var t=e.target;
    if(!mq.matches||!t||!t.classList||!t.classList.contains('rail')||!t.closest('.home .nwk')) return;
    target=t; if(!raf) raf=requestAnimationFrame(tick);
  },true);
})();
