(() => {
  const region=document.getElementById('client-testimonials');
  const offers=document.getElementById('offer-testimonials');
  if(!region)return;
  let records=[],busy=false,signature='',index=0,start=null;
  const make=(tag,cls,text='')=>{
    const el=document.createElement(tag);
    el.className=cls;el.textContent=text;
    if(tag==='button')el.type='button';
    return el;
  };
  const top=make('div','voice-top'),heading=make('span','voice-heading');
  const controls=make('div','voice-controls'),prev=make('button','voice-prev','←'),next=make('button','voice-next','→'),count=make('span','voice-index');
  const figure=make('figure','client-voice'),quote=make('blockquote','folded'),credit=make('figcaption',''),more=make('button','voice-expand');
  quote.id='voice-quote';more.setAttribute('aria-controls',quote.id);
  region.dataset.noTranslate='';
  region.setAttribute('aria-roledescription','carousel');
  figure.setAttribute('aria-live','polite');figure.setAttribute('aria-atomic','true');
  controls.append(prev,count,next);top.append(heading,controls);figure.append(quote,more,credit);region.replaceChildren(top,figure);
  const ta=()=>window.karI18n?.language==='ta';
  function fold(collapsed){
    quote.classList.toggle('folded',collapsed);
    more.setAttribute('aria-expanded',String(!collapsed));
    more.textContent=collapsed?(ta()?'மேலும் படிக்க':'Read more'):(ta()?'சுருக்குக':'Show less');
    measure();
  }
  function measure(){
    more.hidden=quote.classList.contains('folded')&&quote.scrollHeight<=quote.clientHeight+1;
  }
  function render(){
    region.hidden=!records.length;
    if(offers)offers.hidden=region.hidden;
    if(!records.length)return;
    const item=records[index];
    heading.textContent=ta()?'வாடிக்கையாளர் கருத்துகள்':'Client feedback';
    prev.setAttribute('aria-label',ta()?'முந்தைய கருத்து':'Previous testimonial');
    next.setAttribute('aria-label',ta()?'அடுத்த கருத்து':'Next testimonial');
    controls.hidden=records.length<2;
    count.textContent=(index+1)+' / '+records.length;
    let text=(ta()&&item.quoteTa||item.quote).replace(/^[\s\u200B]+|[\s\u200B]+$/gu,'');
    let by=[item.name,item.company].filter(Boolean).join(' · ');
    // Some entries already contain a closing quotation mark and a signed credit.
    const signed=text.match(/^["“”]+([\s\S]+?)["”]\s*[—–-]\s*(.{2,180})$/u);
    if(signed){text=signed[1];by=signed[2]}
    quote.textContent='“'+text.replace(/^["“”]+|["“”]+$/gu,'').trim()+'”';
    credit.textContent=by;credit.hidden=!by;
    fold(true);
  }
  function step(delta){
    if(records.length<2)return;
    index=(index+delta+records.length)%records.length;
    figure.classList.remove('voice-enter');render();figure.classList.add('voice-enter');
  }
  more.onclick=()=>fold(!quote.classList.contains('folded'));
  prev.onclick=()=>step(-1);next.onclick=()=>step(1);
  region.addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
  });
  region.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true});
  region.addEventListener('touchend',e=>{
    if(!start)return;
    const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
    start=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5)step(dx<0?1:-1);
  },{passive:true});
  region.addEventListener('touchcancel',()=>{start=null});
  if('ResizeObserver' in window)new ResizeObserver(measure).observe(quote);
  else window.addEventListener('resize',measure);
  async function refresh(){
    if(busy||document.hidden)return;
    busy=true;
    try{
      const response=await fetch('/api/testimonials?page='+(offers?'offers':'home'),{cache:'no-store',signal:AbortSignal.timeout(10000)});
      if(!response.ok)return;
      const {items}=await response.json();
      if(!Array.isArray(items)||JSON.stringify(items)===signature)return;
      const current=records[index];
      index=Math.max(0,items.findIndex(i=>current&&i.quote===current.quote&&i.company===current.company));
      records=items;signature=JSON.stringify(items);render();
    }catch{/* Keep the last successful render. */}finally{busy=false}
  }
  document.addEventListener('kar:languagechange',render);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('focus',refresh);
  setInterval(refresh,45000);refresh();
})();
