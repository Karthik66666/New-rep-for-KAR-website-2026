import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function setup(overrides={}) {
  const nodes = new Map();
  function node(key) {
    if (!nodes.has(key)) nodes.set(key,{
      dataset:{},value:'',listeners:{},classList:{add(){},toggle(){}},
      querySelector:node, showModal(){this.open=true;},getAttribute(){return null;},
      addEventListener(type,fn){this.listeners[type]=fn;}
    });
    return nodes.get(key);
  }
  const form = node('#enquiry-form'), message=node('message'), service=node('service');
  form.elements={service,message};
  form.reset=()=>{message.value=service.value='';};
  node('#application-form').elements={experienceType:node('experience'),portfolioUrl:node('portfolio')};
  const window={};
  runInNewContext(readFileSync(new URL('../dist/forms.js',import.meta.url),'utf8'),{
    window,...overrides,document:{querySelector:node,querySelectorAll:()=>[],body:node('body')}
  });
  return {open:window.karForms.openEnquiry,form,service,message,result:node('#enquiry-result')};
}

test('switching services clears only untouched product prompts',()=>{
  const {open,message,service}=setup();
  open('Custom software','ERP');
  assert.match(message.value,/ERP/);
  open('Website development');
  assert.equal(message.value,'');
  open('Custom software','CRM');
  service.value='Mobile application';
  service.listeners.change();
  assert.equal(message.value,'');
  open('Custom software','HRMS');
  message.value+='Please include payroll';
  const draft=message.value;
  open('Website development');
  assert.equal(message.value,draft);
});

test('reopening after success resets the previous result and selects the new service',()=>{
  const {open,message,service,form,result}=setup();
  form.hidden=true;result.hidden=false;message.value='Old enquiry';
  open('Digital marketing');
  assert.equal(form.hidden,false);
  assert.equal(result.hidden,true);
  assert.equal(service.value,'Digital marketing');
  assert.equal(message.value,'');
});

test('lost acknowledgement preserves text and retry recovers the existing reference',async()=>{
 let calls=0;
 const {form,message,result}=setup({setTimeout,clearTimeout,AbortController,TypeError,
  FormData:class extends Map{constructor(){super([['message',message.value]])}},
  fetch:async(url,options)=>{
   calls++;
   if(calls===2)throw new TypeError('Offline');
   return Response.json(calls===4?{ok:true,duplicate:true,reference:'KAR-PRJ-TEST'}:{token:'token'+calls});
  },Response});
 form.reportValidity=()=>true;form.setAttribute=()=>{};
 form.elements.consent=form.elements.robotCheck={checked:true};
 message.value='My project details';
 const submit=()=>form.listeners.submit({preventDefault(){}});
 await submit();
 assert.equal(message.value,'My project details');
 assert.equal(form.querySelector('.submit-label').textContent,'Retry enquiry');
 assert.equal(form.querySelector('[type=submit]').disabled,false);
 result.focus=()=>{};
 await submit();
 assert.equal(calls,4);
 assert.equal(result.hidden,false);
 assert.match(result.querySelector('.submission-reference').textContent,/KAR-PRJ-TEST/);
});
