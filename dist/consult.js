(() => {
  const form=document.querySelector('#enquiry-form');
  const toggle=form.elements.consult, date=form.elements.consultDate, time=form.elements.consultTime;
  const fields=document.querySelector('#consult-fields');
  const day=ms=>new Date(ms+19800000).toISOString().slice(0,10);
  function sync(){
    fields.hidden=fields.disabled=!toggle.checked;
    date.min=day(Date.now());
    date.max=day(Date.now()+30*86400000);
    const sunday=date.value && new Date(date.value+'T00:00:00Z').getUTCDay()===0;
    date.setCustomValidity(sunday?'Choose Monday to Saturday.':'');
    const old=time.value;
    time.replaceChildren(new Option('Choose a time',''));
    if(!sunday && date.value && date.validity.valid){
      for(let i=20;i<36;i++){
        const value=Math.floor(i/2)+':'+(i%2?'30':'00');
        if(Date.parse(date.value+'T'+value+':00+05:30')>Date.now()) time.add(new Option(value+' IST',value));
      }
    }
    if([...time.options].some(o=>o.value===old))time.value=old;
    document.querySelector('#consult-note').textContent=sunday?'Closed on Sundays. Choose another date.':date.value&&time.options.length===1?'No times available. Choose another date.':'30 minutes · Mon–Sat, 10 am to 6 pm IST. Our team will confirm your time separately.';
  }
  function open(){
    window.karForms.openEnquiry();
    toggle.checked=true;sync();date.focus();
  }
  document.querySelectorAll('[data-consult]').forEach(el=>el.addEventListener('click',open));
  date.addEventListener('input',sync);
  toggle.addEventListener('change',sync);
  form.addEventListener('reset',()=>{fields.hidden=fields.disabled=true;setTimeout(sync,0)});
  form.addEventListener('submit',e=>{
    if(!toggle.checked)return;
    sync();
    if(!form.reportValidity()){e.preventDefault();e.stopImmediatePropagation()}
  },true);
  sync();
  if(new URLSearchParams(location.search).get('consult')==='1')open();
})();
