'use strict';
const portal=location.pathname==='/portal.html',app=document.querySelector('#app'),notice=document.querySelector('#notice');
let state,csrf='',tab='Overview';
const rupees=n=>Number(n).toLocaleString('en-IN',{style:'currency',currency:'INR'});
const action=fn=>async e=>{
 e?.preventDefault();const button=e?.submitter||e?.currentTarget;
 if(button)button.disabled=true;notice.textContent='';
 try{await fn()}catch(err){notice.textContent=err.message}
 finally{if(button)button.disabled=false}
};
async function api(path,body){
 const res=await fetch('/api/'+(portal?'portal/':'admin/')+path,{method:body?'POST':'GET',headers:{'X-KAR-Request':'1','X-CSRF-Token':csrf,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const data=await res.json();
 if(!res.ok){if(res.status===401){state=null;app.replaceChildren();if(portal)login();else location.replace('/admin/')}throw Error(data.error||'Could not save. Refresh and retry.')}
 return data;
}
function el(parent,tag,text,cls){
 const node=document.createElement(tag);if(cls)node.className=cls;if(text!=null)node.textContent=text;parent.append(node);return node;
}
function btn(parent,label,fn,cls){const b=el(parent,'button',label,cls);b.type='button';b.onclick=action(fn);return b}
function form(parent,title,fields,submit,fn,record={}){
 const f=el(parent,'form');el(f,'h2',title);
 for(const [k,spec] of Object.entries(fields)){
  const [name,type='text']=spec.split('|'),label=el(f,'label',name.replace('?',' (optional)'));
  let options=type.includes(',')?type.split(',').map(x=>[x,x]):null;
  if(['client','project','invoice'].includes(type)){
   options=state.rows.filter(x=>x.type.toLowerCase()===type+'s').map(x=>[x.id,x.name?x.name+' · '+(x.email||clientName(x.client)):x.number+' · '+clientName(x.client)+' · '+rupees(x.balance)]);
  }
  const field=el(label,options?'select':type==='area'?'textarea':'input');field.name=k;field.required=!name.endsWith('?');
  if(options){
   if(!type.includes(','))field.add(new Option(options.length?'Select…':'Create a '+type+' first',''));
   for(const [v,t] of options)field.add(new Option(t,v));
  }else if(['money','percent','count'].includes(type)){field.type='number';field.min='0';field.step=type==='count'?'1':'0.01';field.max=type==='percent'?'100':'999999999'}
  else if(type!=='area')field.type=type;
  if(type==='password')field.minLength=12;
  if(tab==='Requests'&&record.id&&['kind','details'].includes(k))field.disabled=true;
  if(record[k]!=null)field.value=record[k];
  else if(k==='amount'&&tab==='Targets')field.value='1000000';
  else if(type==='month')field.value=state.month;
 }
 const controls=el(f,'div',null,'actions');el(controls,'button',submit).type='submit';
 if(record.id)btn(controls,'Cancel',()=>render());
 f.onsubmit=action(()=>fn(Object.fromEntries(new FormData(f))));
 return f;
}
function login(activate=false){
 document.querySelector('dialog').close();document.querySelector('#paper').replaceChildren();
 app.replaceChildren();el(app,'p','Use the email registered with KAR. For first access, ask your project contact for a one-time invitation code.');
 form(app,activate?'Activate account':'Sign in',{email:'Email|email',...(activate?{code:'Invitation code'}:{}),password:activate?'New password (12+ characters)|password':'Password|password'},activate?'Set password':'Sign in',async data=>{await api(activate?'activate':'login',data);await load()});
 btn(app,activate?'Return to login':'Use invitation code',()=>login(!activate));
}
const clientName=id=>portal?state.client.name:state.rows.find(x=>x.id===id)?.name||'';
function describe(parent,r){
 const specs=state.fields?.[r.type]||{};
 for(const [key,val] of Object.entries(r)){
  if(!val&&val!==0||['id','type','rev','supplier','actor','client','number','updated','shared','total','gst','paid','balance'].includes(key))continue;
  if(key==='url'||key==='file'){const a=el(parent,'a',key==='url'?'Review design ↗':'Open issued invoice PDF ↗');a.href=val;a.target='_blank';a.rel='noopener noreferrer';continue}
  const label=(specs[key]?.split('|')[0]||key[0].toUpperCase()+key.slice(1)).replace('?','');
  const linked=['project','invoice'].includes(key)?state.rows.find(x=>x.id===val):null;
  el(parent,'p',label+' · '+(linked?linked.number||linked.name:['amount','revenue','spend'].includes(key)?rupees(val):val));
  if(key==='progress'){const bar=el(parent,'progress');bar.max=100;bar.value=val}
 }
 if(r.total!=null){
  const half=Math.round(r.gst*50)/100;
  el(parent,'p',r.tax==='CGST + SGST'?'CGST '+rupees(half)+' + SGST '+rupees(r.gst-half):(r.tax||'Estimated GST')+' '+rupees(r.gst));
  el(parent,'h3','Total '+rupees(r.total));
  if(r.type==='Invoices')el(parent,'p','Paid '+rupees(r.paid)+' · Outstanding '+rupees(r.balance));
 }
 if(r.type==='Targets')el(parent,'p','Won '+rupees(state.sales[r.month]||0)+' · '+(100*(state.sales[r.month]||0)/r.amount).toFixed(1)+'% achieved');
 if(r.type==='Campaigns')el(parent,'p','Cost per lead '+(+r.leads?rupees(r.spend/r.leads):'—')+' · Conversion '+(+r.leads?(100*r.won/r.leads).toFixed(1)+'%':'—'));
}
function documentView(r){
 const paper=document.querySelector('#paper');paper.replaceChildren();
 el(paper,'h2','KAR International Infotech');el(paper,'p','karinternationalinfotech@gmail.com  /  +91 70105 80406');
 el(paper,'h3',(r.type==='Quotes'?'Quotation ':'DRAFT · Not a tax invoice · ')+r.number+'  /  v'+r.rev);
 if(r.supplier)el(paper,'p',r.supplier.address+' · GSTIN '+r.supplier.gstin);
 el(paper,'h2',clientName(r.client));describe(paper,r);
 if(r.type==='Quotes')el(paper,'small','Subject to written acceptance of scope and terms. Please confirm ongoing costs and dependencies before proceeding.');
 document.querySelector('dialog').showModal();
}
document.querySelector('#close').onclick=()=>document.querySelector('dialog').close();
document.querySelector('#print').onclick=()=>window.print();
function editor(r={}){
 const panel=document.querySelector('#editor');panel.replaceChildren();
 const f=form(panel,(r.id?'Edit':'New')+' · '+tab,state.fields[tab],'Save',async values=>{
  await api('operations',{...r,...values,type:tab,id:r.id,rev:r.rev});await load();notice.textContent='Saved.';
 },r);
 if(r.id||r.client)f.scrollIntoView({block:'start'});
 if(tab==='Invoices'||tab==='Designs')el(f,'small','Only use a file link restricted to this client. The portal cannot control external file permissions.');
}
function card(grid,r){
 const section=el(grid,'article');el(section,'h3',[r.type,r.number,clientName(r.client),r.shared].filter(Boolean).join(' · '));
 if(r.type==='Invoices')el(section,'strong','DRAFT · Not a tax invoice');
 describe(section,r);
 const controls=el(section,'div',null,'actions');
 if(r.number)btn(controls,r.type==='Quotes'?'View / Save PDF':'View / Save draft PDF',()=>documentView(r));
 if(!portal){
  if(r.type==='Clients')btn(controls,'New quote',()=>{tab='Quotes';render();editor({client:r.id})});
  if(r.type!=='Payments'&&!r.decision)btn(controls,'Edit',()=>editor(r));
  if(r.type==='Clients'&&r.enabled==='Active')btn(controls,'Create / reset invite',async()=>{
   if(!confirm('This revokes this client’s existing sign-in and previous code. Continue?'))return;
   const {code}=await api('operations',{action:'invite',id:r.id});
   notice.textContent='Verify the recipient before sharing privately. Valid 24 hours, shown once.\n'+location.origin+'/portal.html\n'+code;
  });
 }else if(r.type==='Designs'&&!r.decision){
  for(const decision of ['Approved','Changes requested'])btn(controls,decision,async()=>{
   if(!confirm('Record “'+decision+'” for '+r.name+' version '+r.rev+'?'))return;
   await api('review',{decision,id:r.id,rev:r.rev});await load();
  });
 }
}
function render(){
 document.querySelector('#paper').replaceChildren();
 app.replaceChildren();
 const top=el(app,'div',null,'actions');btn(top,'Refresh',load);
 if(portal){
  btn(top,'Sign out',async()=>{await api('logout',{});state=null;document.querySelector('#paper').replaceChildren();login()});
  el(app,'h2',state.client.name);el(app,'p','Agreement · '+(state.client.agreement||'Pending')+'   |   Renewal · '+(state.client.renewal||'Check with KAR'));
  el(app,'p',state.client.maintenance);
  form(app,'Contact the team',{kind:'Type|Support,Modification',details:'Details (no passwords or private records)|area'},'Submit request',async values=>{await api('request',values);await load();notice.textContent='Request saved. Check this page for replies.'});
  el(app,'h2','Shared work and requests');
 }else{
  const nav=el(app,'nav');
  for(const name of ['Overview',...Object.keys(state.fields)])btn(nav,name,()=>{tab=name;render()},name===tab?'active':'');
  if(tab==='Overview'){
   const m=state.month,s=state.sales[m]||0,target=state.rows.find(x=>x.type==='Targets'&&x.month===m);
   el(app,'h2','Team sales · '+m);el(app,'h3',rupees(s)+' / '+(target?rupees(target.amount)+' · '+(100*s/target.amount).toFixed(1)+'%':'Set a target in Targets'));
   el(app,'p','Counts active CRM deals marked Won since tracking started, by win date in India. Earlier wins without dates are excluded.');
   const invoices=state.rows.filter(x=>x.type==='Invoices');
   el(app,'p','Draft ledger · Received '+rupees(invoices.reduce((a,x)=>a+x.paid,0))+' · Outstanding '+rupees(invoices.reduce((a,x)=>a+x.balance,0)));
   el(app,'p','Consented contact clicks this month · WhatsApp '+(state.metrics[m]?.whatsapp||0)+' · Phone '+(state.metrics[m]?.phone||0));
   el(app,'h2','Connections');for(const [key,on] of Object.entries(state.services))el(app,'p',key+' · '+(on?'Configured, verify delivery':'Off'));
   el(app,'p','Only public IDs, a sender address and a Google Maps link belong here. Never enter passwords or access tokens. Saving does not activate any service.');
   form(app,'Connection settings (draft)',{ga:'GA4 measurement ID?',gtm:'Tag Manager container ID?',pixel:'Meta pixel ID?',ads:'Google Ads AW-ID or AW-ID/label?',profile:'Google Business Profile link?|url',sender:'Enquiry sender?|email'},'Save draft',async values=>{
    await api('operations',{action:'connections',...values});await load();notice.textContent='Draft saved. Live connections are unchanged.';
   },state.connectionDraft);
   for(const d of state.delivery)el(app,'small',d.at+' · '+d.reference+' · '+d.channel+' · '+d.status+'  ');
   return;
  }
  if(tab==='Invoices')el(app,'p',state.supplier.address+' · GSTIN '+state.supplier.gstin+' · For planning only. Issue tax invoices separately through your verified billing system.');
  if(tab==='Clients')el(app,'p','Agreement reference, maintenance terms and renewal date are visible to this client. Resetting access invalidates their current login.');
  if(tab==='Requests')el(app,'p','Requests and replies are visible to the selected client.');
  el(app,'div').id='editor';editor();
 }
 const grid=el(app,'div',null,'grid');
 for(const r of state.rows.filter(x=>portal||x.type===tab))card(grid,r);
 if(!grid.children.length)el(grid,'p','No records yet.');
}
async function load(){
 if(!portal){const session=await api('session');if(!session.user){location.replace('/admin/');return}csrf=session.csrf}
 state=await api(portal?'workspace':'operations');render();
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
load().catch(e=>{if(!portal)app.textContent=e.message;else if(!app.querySelector('form'))app.textContent=e.message});
