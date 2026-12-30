/* חדש השבוע במובייל: הכרטיס שבמרכז המסך גדל בגלילה */
(function(){
  var mq=window.matchMedia('(max-width:767px)');
  var raf=0;
  function pick(rail){
    var cards=rail.children; if(!cards.length) return;
    var max=rail.scrollWidth-rail.clientWidth, pos=Math.abs(rail.scrollLeft), best=null;
    if(pos<=6) best=cards[0];
    else if(pos>=max-6) best=cards[cards.length-1];
    else{
      var r=rail.getBoundingClientRect(), mid=r.left+r.width/2, cur=rail.querySelector('.cw.big'), bd=1e9, cd=1e9;
      for(var i=0;i<cards.length;i++){
        var b=cards[i].getBoundingClientRect(), d=Math.abs(b.left+b.width/2-mid);
        if(d<bd){bd=d;best=cards[i];}
        if(cards[i]===cur) cd=d;
      }
      if(cur&&best!==cur&&cd-bd<14) best=cur;
    }
    if(best&&!best.classList.contains('big')){
      for(var j=0;j<cards.length;j++) cards[j].classList.toggle('big',cards[j]===best);
    }
    rail.setAttribute('data-live','');
  }
  document.addEventListener('scroll',function(e){
    var t=e.target;
    if(!mq.matches||!t||!t.classList||!t.classList.contains('rail')||!t.closest('.home .nwk')) return;
    if(raf) return;
    raf=requestAnimationFrame(function(){raf=0;pick(t);});
  },true);
})();
