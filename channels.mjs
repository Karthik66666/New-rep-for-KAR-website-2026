import {spawn} from 'node:child_process';
import {existsSync,accessSync,constants} from 'node:fs';
const sales='sales@karinternationalinfotech.com';
const mailer='/usr/sbin/sendmail';
const localMail=(()=>{
 if(process.platform!=='linux'||!existsSync(new URL('./sales-mail.enabled',import.meta.url)))return false;
 try{accessSync(mailer,constants.X_OK);return true}catch{return false}
})();
export function hostReceipt(to,reference,run=spawn){
 if(typeof to!=='string'||to.length>200||!/^[a-z0-9_+][a-z0-9._+-]*@[a-z0-9.-]+\.[a-z]{2,63}$/i.test(to)||!/^KAR-PRJ-[A-F0-9]{8}$/.test(reference))return Promise.resolve(false);
 const message=['From: KAR International Infotech <'+sales+'>','Reply-To: '+sales,'To: '+to,
 'Subject: KAR International Infotech | Enquiry '+reference,'Auto-Submitted: auto-replied',
 'X-Auto-Response-Suppress: All','Content-Type: text/plain; charset=UTF-8','',
 'Thank you for contacting KAR International Infotech.','We received your enquiry. Your reference is '+reference+'.',
 'Any consultation time requires separate confirmation.','If you did not submit this enquiry, please ignore this message.',''].join('\n');
 return new Promise(resolve=>{
  const proc=run(mailer,['-i','-f',sales,'-t'],{shell:false,stdio:['pipe','ignore','ignore'],timeout:10000});
  proc.once('error',()=>resolve(false));proc.once('close',code=>resolve(code===0));
  proc.stdin.once('error',()=>resolve(false));proc.stdin.end(message);
 });
}
import {createHash} from 'node:crypto';
const env=process.env;
const useKarContainer=existsSync(new URL('./kar-analytics.enabled',import.meta.url))&&!env.KAR_GTM&&!env.KAR_GA4;
const valid=(key,re)=>re.test(env[key]||'')?env[key]:'';
export function config(){
 return {ga:useKarContainer?'G-17VY7BJ0BM':valid('KAR_GA4',/^G-[A-Z0-9]+$/),gtm:useKarContainer?'GTM-M4NMG3H6':valid('KAR_GTM',/^GTM-[A-Z0-9]+$/),pixel:valid('KAR_PIXEL',/^\d{6,25}$/),ads:valid('KAR_ADS',/^AW-\d+\/[\w-]+$/),profile:valid('KAR_PROFILE',/^https:\/\/(maps\.app\.goo\.gl|g\.page|www\.google\.com\/maps|maps\.google\.com|share\.google)\/[^\s]+$/)};
}
export function services(){
 const c=config();
 return {Email:localMail||!!(env.KAR_EMAIL_ENABLED==='yes'&&env.KAR_RESEND_KEY&&env.KAR_FROM),WhatsApp:!!(env.KAR_WA_ENABLED==='yes'&&env.KAR_WA_TOKEN&&env.KAR_WA_PHONE&&env.KAR_WA_TEMPLATE&&env.KAR_WA_TO==='917010580406'),GA4:!!c.ga,GTM:!!c.gtm,Pixel:!!c.pixel,CAPI:!!(c.pixel&&env.KAR_CAPI_TOKEN),Ads:!!c.ads,'Google Business Profile':!!c.profile};
}
export async function notify(record,reference,id,consent,transact,send=fetch){
 const active=services(),graph='https://graph.facebook.com/v27.0/';
 const jobs=[];
 const dispatch=(channel,url,token,body,headers={})=>jobs.push((async()=>{
  let status='Failed';
  try{
   const response=await send(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(6500),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
   if(response.ok)status='Accepted by provider';
  }catch{}
  return {channel,status,reference,at:new Date().toISOString()};
 })());
 if(localMail)jobs.push(hostReceipt(record.email,reference).catch(()=>false).then(ok=>({channel:'Email',status:ok?'Accepted by hosting mail server':'Failed',reference,at:new Date().toISOString()})));
 else if(active.Email)dispatch('Email','https://api.resend.com/emails',env.KAR_RESEND_KEY,{from:env.KAR_FROM,to:[record.email],subject:'KAR International Infotech | Enquiry '+reference,text:'Thank you for contacting KAR International Infotech. We received your enquiry. Your reference is '+reference+'. Our team will review your request. Any consultation time is subject to separate confirmation. If you did not submit this request, please ignore this email.'},{'Idempotency-Key':id});
 if(active.WhatsApp)dispatch('WhatsApp',graph+env.KAR_WA_PHONE+'/messages',env.KAR_WA_TOKEN,{messaging_product:'whatsapp',to:env.KAR_WA_TO,type:'template',template:{name:env.KAR_WA_TEMPLATE,language:{code:env.KAR_WA_LANG||'en'},components:[{type:'body',parameters:[{type:'text',text:reference}]}]}});
 if(active.CAPI&&consent===true)dispatch('CAPI',graph+config().pixel+'/events',env.KAR_CAPI_TOKEN,{data:[{event_name:'Lead',event_id:id,event_time:Math.floor(Date.now()/1000),event_source_url:'https://karinternationalinfotech.com/',action_source:'website',user_data:{em:[createHash('sha256').update(record.email.trim().toLowerCase()).digest('hex')]}}]});
 if(jobs.length){const results=await Promise.all(jobs);await transact(db=>{db.delivery=[...results,...(db.delivery||[])].slice(0,200)})}
}
