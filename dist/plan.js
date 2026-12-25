(() => {
  const $=id=>document.getElementById(id);
  function estimate(){
    const kind=$('kind').value, web=kind==='website-development',store=kind==='store',n=$('qty').valueAsNumber;
    $('amount').hidden=$('extra-field').hidden=!(web||store);
    $('qty').disabled=!(web||store);
    $('cms-field').hidden=!web;
    $('unit-label').textContent=store?'Number of simple products':'Number of pages';
    const invalid=(web||store)&&(!Number.isInteger(n)||n<1||n>100000);
    $('request').hidden=invalid;
    if(invalid){$('price').textContent='Check quantity';$('scope').textContent='Enter a whole number from 1 to 100,000.';return;}
    const active=Date.now()<Date.parse('2027-01-11T00:00:00+05:30');
    const plan=!active||$('extra').checked?0:store&&n<=20?3:web&&n<=8?($('cms').checked||n>5?2:1):0;
    $('price').textContent=plan?['','₹14,900','₹24,900','₹44,900'][plan]+' onwards':'Custom quote';
    $('scope').textContent=plan?['','Business website · up to five pages.','Editable website · up to eight pages with a CMS.','Online store · up to 20 simple products with one gateway.'][plan]+' Book by 10 January 2027, 11:59 pm IST.':'We’ll review your requirements and provide a written estimate.';
    const params=new URLSearchParams({brief:plan?'plan-'+plan:store?'website-development':kind});
    if(web||store){
      params.set('units',String(n));params.set('kind',store?'products':'pages');
      if(web&&$('cms').checked)params.set('cms','1');
      if($('extra').checked)params.set('extra','1');
    }
    $('request').href='/?'+params+'#contact';
  }
  $('plan').oninput=estimate;
  $('plan').onreset=()=>setTimeout(estimate,0);
  $('plan').onsubmit=e=>e.preventDefault();
  window.addEventListener('pageshow',estimate);
  estimate();
})();
