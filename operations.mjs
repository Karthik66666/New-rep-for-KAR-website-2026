import {randomBytes,randomUUID,createHash,timingSafeEqual} from 'node:crypto';
import {config,services} from './channels.mjs';
const supplier={name:'KAR International Infotech',address:'1/174A, Rajiv Nagar, East Street, Peddureddipatti, Virudhunagar District, Tamil Nadu 626205',gstin:'33DVMPR5019E1ZI'};
const fields={
 Clients:{name:'Client or company',email:'Login email|email',agreement:'Agreement reference?',maintenance:'Maintenance terms?',renewal:'Renewal date?|date',enabled:'Account|Active,Disabled'},
 Targets:{month:'Month|month',amount:'Team sales target ₹|money'},
 Projects:{client:'Client|client',name:'Project',progress:'Progress %|percent',due:'Deadline|date',details:'Client update|area',shared:'Visibility|Private,Portal'},
 Tasks:{project:'Project|project',name:'Task',owner:'Assigned to',due:'Deadline|date',status:'Status|Open,In progress,Blocked,Done'},
 Designs:{client:'Client|client',name:'Design and version',url:'Private review link|url',details:'Review instructions|area',shared:'Visibility|Private,Portal'},
 Quotes:{client:'Client|client',date:'Quotation date|date',due:'Valid until|date',details:'Scope and exclusions|area',amount:'Subtotal ₹|money',rate:'Estimated GST %|percent',terms:'Delivery and payment terms|area',shared:'Visibility|Private,Portal'},
 Invoices:{client:'Client|client',date:'Draft date|date',due:'Payment due|date',buyer:'Recipient name, address and GSTIN if applicable|area',place:'Place of supply and state code',service:'Service and SAC',amount:'Taxable amount ₹|money',tax:'Tax treatment|CGST + SGST,IGST',rate:'GST %|percent',reference:'Issued invoice reference (external)?',file:'Restricted link to issued PDF?|url',shared:'Draft visibility|Private,Portal'},
 Payments:{invoice:'Invoice|invoice',date:'Received on|date',amount:'Received ₹|money',reference:'Payment reference'},
 Campaigns:{name:'Campaign',channel:'Channel',month:'Month|month',spend:'Spend ₹|money',leads:'Enquiries|count',won:'Conversions|count',revenue:'Attributed sales ₹|money'},
 Requests:{client:'Client|client',kind:'Type|Support,Modification',details:'Request|area',reply:'Team response?|area',status:'Status|Open,In progress,Resolved'}
};
const check=(ok,msg='Check your entries.',status=400)=>{if(!ok)throw Object.assign(new Error(msg),{status})};
const digest=s=>createHash('sha256').update(s).digest('hex');
const secret=()=>randomBytes(32).toString('hex');
const now=()=>new Date().toISOString();
const ist=s=>new Date(Date.parse(s)+19800000).toISOString().slice(0,10);
const money=v=>Math.round(Number(v)*100);
function parse(spec,input,rows){
 const out={};
 for(const [key,label] of Object.entries(spec)){
  const [title,type]=label.split('|'), v=typeof input[key]==='string'?input[key].trim():'';
  if(!v&&title.endsWith('?')){out[key]='';continue}
  const msg='Check '+title;
  check(v.length>0&&v.length<=(type==='area'?4000:350),msg);
  if(type?.includes(','))check(type.split(',').includes(v),msg);
  if(type==='email')check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),msg);
  if(type==='url')check(/^https:\/\/[a-z0-9.-]+\//i.test(v),msg);
  if(type==='month')check(/^\d{4}-(0[1-9]|1[0-2])$/.test(v),msg);
  if(type==='date')check(/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v),msg);
  if(['money','percent','count'].includes(type))check(/^\d{1,9}(\.\d{1,2})?$/.test(v)&&(type!=='percent'||+v<=100)&&(type!=='count'||Number.isInteger(+v)),msg);
  if(['client','invoice','project'].includes(type))check(rows.some(x=>x.id===v&&x.type.toLowerCase()===type+'s'),msg);
  out[key]=key==='email'?v.toLowerCase():v;
 }
 return out;
}
function totals(r,rows){
 if(!['Quotes','Invoices'].includes(r.type))return r;
 const base=money(r.amount),gst=Math.round(base*Number(r.rate)/100);
 const paid=rows.filter(x=>x.type==='Payments'&&x.invoice===r.id).reduce((a,x)=>a+money(x.amount),0);
 return {...r,gst:gst/100,total:(base+gst)/100,paid:paid/100,balance:(base+gst-paid)/100};
}
function info(db){
 const rows=db.operations||[],sales={};
 for(const c of db.contacts)if(!c.archived&&c.source!=='job_application'&&c.stage==='Won'&&c.wonAt){
  const m=ist(c.wonAt).slice(0,7);sales[m]=(sales[m]||0)+(Number(c.dealValue)||0);
 }
 return {fields,supplier,rows:rows.map(x=>totals(x,rows)),sales,month:ist(now()).slice(0,7),connectionDraft:db.connectionDraft||{},services:services(),metrics:db.metrics||{},delivery:(db.delivery||[]).slice(0,30)};
}
function save(db,input,actor){
 const rows=db.operations??=[],type=input.type;
 check(Object.hasOwn(fields,type));
 const existing=rows.find(x=>x.id===input.id);
 if(input.id)check(existing&&existing.type===type&&existing.rev===input.rev,'Record changed. Refresh first.',409);
 const record=parse(fields[type],input,rows);
 const others=rows.filter(x=>x!==existing);
 if(type==='Requests'&&existing)check(existing.kind===record.kind&&existing.details===record.details,'Original request text is locked.');
 if(existing?.client)check(record.client===existing.client,'Client cannot be reassigned.');
 if(type==='Clients'){
  check(!others.some(x=>x.type===type&&x.email===record.email),'Email already registered.');
  if(existing&&(record.email!==existing.email||record.enabled==='Disabled'))delete db.access?.[existing.id];
 }
 if(type==='Targets')check(+record.amount>0&&!others.some(x=>x.type===type&&x.month===record.month),'Enter a positive target and use one target per month.');
 if(type==='Campaigns')check(+record.won<=+record.leads,'Conversions exceed leads.');
 if(type==='Designs')check(!existing?.decision,'Create a new version for a reviewed design.');
 if(type==='Invoices'||type==='Quotes'){
  check(+record.amount>0&&record.date<=record.due,'Check amount and dates.');
  if(type==='Invoices'){
   check(!record.file||record.reference,'Enter the issued reference for this PDF.');
   check(!record.reference||!others.some(x=>x.type===type&&x.reference===record.reference),'Duplicate invoice reference.');
   if(existing&&rows.some(x=>x.invoice===existing.id))check(['date','buyer','place','service','amount','rate','tax'].every(k=>record[k]===existing[k]),'Payment recorded. Billing details are locked.');
  }
 }
 if(type==='Payments'){
  const invoice=rows.find(x=>x.id===record.invoice);
  check(!existing&&+record.amount>0&&money(record.amount)<=money(totals(invoice,rows).balance)&&!others.some(x=>x.type===type&&x.reference===record.reference),'Check balance or duplicate payment.');
 }
 const item={...record,id:existing?.id||randomUUID(),type,rev:(existing?.rev||0)+1,updated:now(),actor};
 if(type==='Invoices')item.supplier=supplier;
 if(type==='Quotes'||type==='Invoices')item.number=existing?.number||((type==='Quotes'?'Q-':'DRAFT-')+String(rows.filter(x=>x.type===type).length+1).padStart(5,'0'));
 if(existing)rows[rows.indexOf(existing)]=item;else rows.unshift(item);
 return item;
}
function visible(db,id){
 const rows=db.operations||[],client=rows.find(x=>x.id===id);
 return {client:{name:client.name,agreement:client.agreement,maintenance:client.maintenance,renewal:client.renewal},rows:rows.filter(x=>x.client===id&&(x.shared==='Portal'||x.type==='Requests')).map(x=>{
  const {actor,client,shared,...safe}=totals(x,rows);return safe;
 })};
}
export function operations({get,transact,jsonBody,reply,authorizeWrite,originCheck,secureCookies,passwordHash,limit}){
 const tries=new Map(),clicks=new Map();
 const cookie=(v,age=21600)=>'kar_client='+v+'; Path=/api/portal; HttpOnly; SameSite=Strict; Max-Age='+age+(secureCookies?'; Secure':'');
 return async(req,res,path,staff)=>{
  const post=req.method==='POST';
  if(!staff&&path==='/api/signals'&&req.method==='GET'){reply(res,200,config());return true}
  if(!staff&&path==='/api/signals'&&post){
   originCheck(req);limit(req,clicks,{max:60});
   const {event}=await jsonBody(req);check(event==='whatsapp'||event==='phone');
   await transact(db=>{const m=(db.metrics??={})[ist(now()).slice(0,7)]??={};m[event]=(m[event]||0)+1});
   reply(res,200,{ok:true});return true;
  }
  if(!staff&&!path.startsWith('/api/portal/'))return false;
  if(post)originCheck(req);
  check(post||req.method==='GET','Invalid method.',405);
  if(staff){
   check(staff.user.role==='super_admin','Owner access required.',403);
   if(!post){reply(res,200,info(get()));return true}
   const input=await jsonBody(req);
   const result=await transact(db=>{
    authorizeWrite(db,staff.user,staff.session,'users');
    if(input.action==='connections'){
     const draft={};
     const formats={ga:/^G-[A-Z0-9]{4,24}$/,gtm:/^GTM-[A-Z0-9]{4,24}$/,pixel:/^\d{5,25}$/,ads:/^AW-\d{5,20}(\/[\w-]{1,80})?$/,sender:/^[\w.+-]{1,64}@[\w.-]{1,100}\.[a-z]{2,24}$/i,profile:/^https:\/\/(?:g\.page|maps\.app\.goo\.gl|share\.google|www\.google\.com\/maps)\/[^\s<>]{1,400}$/i};
     for(const [key,pattern] of Object.entries(formats)){
      const value=input[key]??'';
      check(typeof value==='string'&&(!value.trim()||pattern.test(value.trim())),'Check the '+key+' field.',400);
      if(value.trim())draft[key]=value.trim();
     }
     db.connectionDraft=draft;
     return {saved:true};
    }
    if(input.action==='invite'){
     const client=db.operations?.find(x=>x.id===input.id&&x.type==='Clients'&&x.enabled==='Active');
     check(client,'Select an active client.');
     const code=secret();
     (db.access??={})[client.id]={invite:digest(code),until:Date.now()+86400000};
     return {code};
    }
    return {item:save(db,input,staff.user.id)};
   });
   reply(res,200,result);return true;
  }
  const route=path.slice('/api/portal/'.length);
  const input=post?await jsonBody(req):{};
  if(post&&['activate','login'].includes(route)){
   limit(req,tries,{max:12});
   const client=get().operations?.find(x=>x.type==='Clients'&&x.enabled==='Active'&&x.email===String(input.email).trim().toLowerCase());
   const access=get().access?.[client?.id];
   const denied='Check login details or request a new invitation.';
   check(typeof input.password==='string'&&input.password.length>=12&&input.password.length<=200,'Use 12–200 characters.');
   const activate=route==='activate';
   if(activate)check(access?.invite===digest(String(input.code))&&access.until>Date.now(),denied,401);
   const salt=activate?secret():access?.salt||secret();
   const hash=await passwordHash(input.password,salt);
   if(!activate)check(access?.hash&&timingSafeEqual(hash,Buffer.from(access.hash,'hex')),denied,401);
   const token=secret();
   await transact(db=>{
    const a=db.access?.[client.id];
    check(a&&(activate?a.invite===access.invite&&a.until>Date.now():a.hash===access.hash),denied,401);
    db.access[client.id]={salt,hash:hash.toString('hex'),session:digest(token),expires:Date.now()+21600000};
   });
   reply(res,200,{ok:true},{'Set-Cookie':cookie(token)});return true;
  }
  const token=digest(/(?:^|;\s*)kar_client=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1]||'');
  function identify(db){
   const id=Object.keys(db.access||{}).find(k=>db.access[k].session===token&&db.access[k].expires>Date.now());
   check(id&&db.operations.some(x=>x.id===id&&x.enabled==='Active'),'Please sign in.',401);return id;
  }
  if(route==='workspace'&&!post){reply(res,200,visible(get(),identify(get())));return true}
  check(post);
  limit(req,clicks,{max:60});
  await transact(db=>{
   const id=identify(db);
   if(route==='logout'){delete db.access[id].session;return}
   if(route==='request'){save(db,{type:'Requests',client:id,details:input.details,kind:input.kind,status:'Open'},id);return}
   check(route==='review'&&['Approved','Changes requested'].includes(input.decision));
   const d=db.operations.find(x=>x.type==='Designs'&&x.shared==='Portal'&&x.id===input.id&&x.client===id);
   check(d&&!d.decision&&d.rev===input.rev,'Design unavailable or changed.',409);
   d.decision=input.decision;d.reviewed=now();d.rev++;
  });
  reply(res,200,{ok:true},route==='logout'?{'Set-Cookie':cookie('',0)}:{});return true;
 };
}
