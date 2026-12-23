(async()=>{
 const response=await fetch('/api/signals');if(!response.ok)return;
 const cfg=await response.json(),key='kar-contact-consent-v2-'+[cfg.gtm,cfg.ga,cfg.pixel,cfg.ads].join('.');
 const managed=cfg.gtm==='GTM-M4NMG3H6'&&cfg.ga==='G-17VY7BJ0BM';
 const host=document.querySelector('footer')||document.body;
 const choice=document.createElement('button');choice.type='button';choice.textContent='Tracking choices';
 const panel=document.createElement('dialog');
 panel.style.cssText='max-width:min(430px,90vw);padding:24px;background:#fff;color:#172033;border-radius:16px;border:1px solid #aaa;font:16px/1.5 system-ui';
 const external=cfg.ga||cfg.gtm||cfg.pixel||cfg.ads;
 const title=document.createElement('strong');title.textContent='Optional measurement';panel.append(title);
 const note=document.createElement('p');note.textContent='Allow KAR to count WhatsApp and phone clicks and attach campaign labels to enquiries for 30 minutes in this tab? '+(managed&&!cfg.pixel&&!cfg.ads?'Google Analytics and Tag Manager will measure page views, contact clicks and successful enquiries. Google may use cookies and device information. Advertising storage is disabled. ':external?'This also enables configured Google or Meta analytics and ads tags. They may use cookies, device information and page activity. If Meta server tracking is enabled, a hashed email is shared for successful enquiries. ':'')+'You can change your choice here at any time. Services work either way.';panel.append(note);
 for(const [name,v] of [['Decline','no'],['Allow','yes']]){
  const button=document.createElement('button');button.textContent=name;button.style.cssText='padding:10px 16px;margin:8px;border-radius:8px;background:#152033;color:white;cursor:pointer';button.onclick=()=>{localStorage.setItem(key,v);location.reload()};panel.append(button);
 }
 const close=document.createElement('button');close.textContent='Close';close.onclick=()=>panel.close();panel.append(close);document.body.append(panel);
 choice.onclick=()=>panel.showModal();choice.style.cssText='color:inherit;cursor:pointer;text-decoration:underline;font:inherit;background:none;border:none;padding:6px';host.append(choice);
 if(cfg.profile){const link=document.createElement('a');link.href=cfg.profile;link.textContent='KAR on Google';host.append(link)}
 window.karConsent=()=>localStorage.getItem(key)==='yes';
 const slot='kar-campaign-v1';
 if(!window.karConsent()){
  try{sessionStorage.removeItem(slot)}catch{}
  return;
 }
 const query=new URLSearchParams(location.search);
 const labels={};
 let tagged=false;
 for(const field of ['source','medium','campaign','content','term','id']){
  const value=query.get('utm_'+field);
  if(value===null)continue;
  tagged=true;
  if(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.-]{0,79}$/u.test(value)&&!/[0-9]{10}/.test(value))labels[field]=value;
 }
 let visit={labels,until:Date.now()+1800000};
 try{
  if(tagged)sessionStorage.setItem(slot,JSON.stringify(visit));
  else visit=JSON.parse(sessionStorage.getItem(slot)||'null');
 }catch{}
 window.karCampaign=()=>window.karConsent()&&visit?.until>Date.now()?visit.labels:undefined;
 const script=src=>{const s=document.createElement('script');s.async=true;s.src=src;document.head.append(s)};
 const layer=window.dataLayer=window.dataLayer||[];
 function gtag(){layer.push(arguments)}
 // This published container already initialises the Google tag on all pages.
 if(managed){
  window.gtag=gtag;
  gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
  gtag('set',{allow_google_signals:false,allow_ad_personalization_signals:false});
 }
 if(cfg.gtm){layer.push({'gtm.start':Date.now(),event:'gtm.js'});script('https://www.googletagmanager.com/gtm.js?id='+cfg.gtm)}
 const ads=cfg.ads.split('/')[0];
 if((cfg.ga&&!managed)||ads){
  window.gtag=gtag;script('https://www.googletagmanager.com/gtag/js?id='+(managed?ads:cfg.ga||ads));gtag('js',new Date());
  for(const id of [managed?null:cfg.ga,ads].filter(Boolean))gtag('config',id);
 }
 if(cfg.pixel){
  const fb=window.fbq=function(){if(fb.callMethod)fb.callMethod.apply(fb,arguments);else fb.queue.push(arguments)};
  fb.queue=[];fb.loaded=true;fb.version='2.0';window._fbq=fb;
  script('https://connect.facebook.net/en_US/fbevents.js');fb('init',cfg.pixel);fb('track','PageView');
 }
 function track(name,id){
  if(!window.karConsent())return;
  if(cfg.gtm)layer.push({event:'kar_'+name,kar_event_id:id});
  if(cfg.ga)gtag('event',name,{send_to:cfg.ga,event_id:id});
  if(name==='generate_lead'&&ads)gtag('event','conversion',{send_to:cfg.ads,transaction_id:id});
  if(cfg.pixel)window.fbq('track',name==='generate_lead'?'Lead':'Contact',{content_name:name},{eventID:id});
 }
 window.addEventListener('kar-lead',e=>track('generate_lead',e.detail));
 document.addEventListener('click',e=>{
  const a=e.target.closest('a');if(!a||!window.karConsent())return;
  const event=a.protocol==='tel:'?'phone':['wa.me','api.whatsapp.com','web.whatsapp.com'].includes(a.hostname)?'whatsapp':'';
  if(event){fetch('/api/signals',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json','X-KAR-Request':'1'},body:JSON.stringify({event})}).catch(()=>{});track(event+'_click',crypto.randomUUID())}
 },true);
})().catch(()=>{});
