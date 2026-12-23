import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {notify} from '../channels.mjs';
test('KAR contact and deduplicated lead payloads with synthetic inputs',async()=>{
 const cfg={ads:'',gtm:'GTM-M4NMG3H6',ga:'G-17VY7BJ0BM',pixel:'1687349449756941'};
 const handlers={},posts=[],window={addEventListener:(n,h)=>handlers[n]=h};
 const document={body:{append(){}},head:{append(){}},createElement:()=>({style:{},append(){}}),querySelector:()=>null,addEventListener:window.addEventListener};
 let consent='yes',i=0;
 await runInNewContext(readFileSync('dist/signals.js','utf8').replaceAll('.catch(()=>{});','.catch(e=>{throw e});'),{window,document,fetch:async(u,o)=>{if(o)posts.push(JSON.parse(o.body));return {ok:true,json:()=>cfg}},location:{search:''},URLSearchParams,localStorage:{getItem:()=>consent},crypto:{randomUUID:()=>String(++i)}});
 const click=url=>handlers.click({target:{closest:()=>new URL(url)}});
 click('tel:+917010580406');click('https://wa.me/917010580406');click('https://example.org/');
 handlers['kar-lead']({detail:'test-42'});
 consent='no';click('tel:+917010580406');handlers['kar-lead']({detail:'no'});
 assert.deepEqual(posts,[{event:'phone'},{event:'whatsapp'}]);
 assert.deepEqual(Array.from(window.dataLayer).filter(x=>x[0]==='event').map(x=>x[1]),['phone_click','whatsapp_click','generate_lead']);
 const events=Array.from(window.fbq.queue).filter(x=>x[0]==='track');
 assert.deepEqual(events.map(x=>x[1]),['PageView','Contact','Contact','Lead']);
 assert.deepEqual(events.slice(1,3).map(x=>x[2].content_name),['phone_click','whatsapp_click']);
 Object.assign(process.env,{KAR_PIXEL:cfg.pixel,KAR_CAPI_TOKEN:'mock',KAR_WA_ENABLED:'no',KAR_EMAIL_ENABLED:'no'});
 let sent;
 await notify({email:'test@example.invalid'},'KAR-PRJ-TEST','test-42',true,fn=>fn({}),async(u,o)=>{if(u.includes('/'+cfg.pixel+'/events'))sent=JSON.parse(o.body).data[0];return {ok:true}});
 assert.equal(sent.event_name,events[3][1]);assert.equal(sent.event_id,events[3][3].eventID);assert.equal(sent.event_id,'test-42');
});


