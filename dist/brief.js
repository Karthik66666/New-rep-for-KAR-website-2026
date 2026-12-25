(() => {
  const brief = new URLSearchParams(location.search).get('brief');
  const service = new Map([['website-development','Website development'],['custom-software','Custom software'],['mobile-apps','Mobile application'],['digital-marketing','Digital marketing']]);
  const plans = new Map([['plan-1','Business website'],['plan-2','Editable website'],['plan-3','Online store']]);
  if (!service.has(brief) && !plans.has(brief)) return;
  window.karForms.openEnquiry(service.get(brief) || 'Website development');
  const params=new URLSearchParams(location.search);
  const demo=new Map([['sales','lead assignment and follow-ups'],['stock','stock control and reordering'],['clinic','appointment scheduling'],['billing','billing and payment tracking'],['projects','project approvals and deadlines'],['ads','campaign profitability and lead tracking']]).get(params.get('demo'));
  if(demo&&service.has(brief)){
    const field=document.querySelector('#enquiry-form textarea[name=message]');
    if(!field.value){field.value='I tried the demo for '+demo+'. Please show me how it could work for my business. ';field.dataset.productPrompt=field.value;field.dataset.promptService=service.get(brief)}
    return;
  }
  const qty=Number(params.get('units'));
  const kind=params.get('kind');
  const valid=Number.isInteger(qty)&&qty>=1&&qty<=100000&&['pages','products'].includes(kind);
  if (plans.has(brief)||valid) {
    const field=document.querySelector('#enquiry-form textarea[name=message]');
    if (!field.value) {
      const label=plans.has(brief)?'the '+plans.get(brief)+' package':'a custom website';
      const details=valid?[qty+' '+kind,params.has('cms')?'CMS editing':'',params.has('extra')?'custom integration':''].filter(Boolean).join(', '):'';
      field.value='Please send me a quote for '+label+(details?' ('+details+')':'')+'. ';
      field.dataset.productPrompt=field.value;
      field.dataset.promptService='Website development';
    }
  }
})();
