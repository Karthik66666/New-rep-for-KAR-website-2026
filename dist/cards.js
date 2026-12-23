// Keep pointer effects local to the hovered card. Scroll motion is handled by reveals.js.
(() => {
 const fine=matchMedia('(hover:hover) and (pointer:fine)');
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 for(const grid of document.querySelectorAll('.catalogue')){
  let frame=0,card=null,x=0,y=0;
  function clear(){
   cancelAnimationFrame(frame);frame=0;
   if(card){card.style.removeProperty('--spot-x');card.style.removeProperty('--spot-y');card=null}
  }
  grid.addEventListener('pointermove',event=>{
   const target=event.target.closest('.offering article');
   if(target!==card)clear();
   if(!target||document.documentElement.dataset.effects==='off'||!fine.matches||reduced.matches||document.body.matches('.motion-reduced,.motion-paused'))return;
   card=target;x=event.clientX;y=event.clientY;
   if(frame)return;
   frame=requestAnimationFrame(()=>{
    frame=0;
    const box=card.getBoundingClientRect();
    card.style.setProperty('--spot-x',(x-box.left)+'px');
    card.style.setProperty('--spot-y',(y-box.top)+'px');
   });
  },{passive:true});
  grid.addEventListener('pointerleave',clear);
  grid.addEventListener('pointercancel',clear);
  document.addEventListener('kar:motionchange',clear);
 }
})();

// A single moving light for the public homepage. No idle animation loop.
(() => {
  const root=document.documentElement,body=document.body;
  const pointer=matchMedia('(hover:hover) and (pointer:fine)');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const light=document.createElement('div');
  light.className='kar-halo';
  light.setAttribute('aria-hidden','true');
  body.append(light);
  let frame=0,last=0,x=0,y=0,tx=0,ty=0;
  const enabled=()=>pointer.matches&&!reduced.matches&&!document.hidden&&root.dataset.effects!=='off'&&
    !body.matches('.motion-paused,.motion-reduced,.menu-open,.dialog-open');
  function stop(){
    cancelAnimationFrame(frame);frame=0;last=0;
    light.classList.remove('tracking','over-card');
  }
  function paint(time){
    frame=0;
    if(!enabled()){stop();return}
    const factor=last?1-Math.exp(-Math.min(64,time-last)/65):1;
    last=time;
    x+=(tx-x)*factor;y+=(ty-y)*factor;
    const settled=Math.abs(tx-x)+Math.abs(ty-y)<.5;
    if(settled){x=tx;y=ty}
    light.style.transform='translate3d('+x.toFixed(1)+'px,'+y.toFixed(1)+'px,0) translate(-50%,-50%)';
    light.classList.add('tracking');
    if(!settled)frame=requestAnimationFrame(paint);
  }
  function move(e){
    if(e.pointerType==='touch'||!enabled())return;
    tx=e.clientX;ty=e.clientY;
    light.classList.toggle('over-card',!!e.target.closest('.offering'));
    if(!frame)frame=requestAnimationFrame(paint);
  }
  document.addEventListener('pointermove',move,{passive:true});
  root.addEventListener('pointerleave',stop);
  document.addEventListener('pointercancel',stop);
  document.addEventListener('visibilitychange',stop);
  document.addEventListener('kar:motionchange',stop);
  window.addEventListener('blur',stop);
  pointer.addEventListener('change',stop);
  reduced.addEventListener('change',stop);
  new MutationObserver(()=>{if(!enabled())stop()}).observe(root,{attributes:true,attributeFilter:['data-effects']});
  new MutationObserver(()=>{if(!enabled())stop()}).observe(body,{attributes:true,attributeFilter:['class']});
})();
