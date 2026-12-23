import {test} from 'node:test';
import assert from 'node:assert/strict';
import {notify,services} from '../channels.mjs';
test('outbound adapters use only approved destinations and respect ad opt-in', async()=>{
 Object.assign(process.env,{KAR_EMAIL_ENABLED:'yes',KAR_FROM:'team@example.test',KAR_RESEND_KEY:'mock',KAR_WA_ENABLED:'yes',KAR_WA_PHONE:'123',KAR_WA_TOKEN:'mock',KAR_WA_TEMPLATE:'receipt',KAR_WA_TO:'000',KAR_PIXEL:'12345678',KAR_CAPI_TOKEN:'mock'});
 assert.equal(services().WhatsApp,false);
 process.env.KAR_WA_TO='917010580406';
 const db={},calls=[];
 const simulate=async consent=>notify({email:'buyer@example.test',message:'Private notes'},'KAR-PRJ-00000000','demo',consent,fn=>fn(db),async(url,o)=>{calls.push(JSON.parse(o.body));return {ok:true}});
 await simulate(false);assert.equal(calls.length,2);
 assert.equal(calls[1].to,'917010580406');
 assert.ok(!JSON.stringify(calls[1]).includes('buyer'));
 await simulate(true);assert.equal(calls.length,5);
 assert.equal(calls[4].data[0].event_id,'demo');
 assert.ok(!JSON.stringify(calls[4]).includes('buyer'));
 assert.ok(!JSON.stringify(calls).includes('Private notes'));
 assert.equal(db.delivery.length,5);
});

test('hosting receipt is fixed text and rejects additional recipients and header injection',async()=>{
 const {hostReceipt}=await import('../channels.mjs');
 const {EventEmitter}=await import('node:events');
 let calls=0;
 function mailer(path,args,options){
  calls++;assert.equal(options.shell,false);
  const proc=new EventEmitter();proc.stdin=new EventEmitter();
  proc.stdin.end=text=>{assert.match(text,/sales@karinternationalinfotech.com/);assert.match(text,/KAR-PRJ-ABCD0000/);proc.emit('close',0)};
  return proc;
 }
 for(const address of ['x@example.test\nBcc:a@example.test','a,b@example.test','a@example.test,b@example.test'])assert.equal(await hostReceipt(address,'KAR-PRJ-ABCD0000',mailer),false);
 assert.ok(await hostReceipt('buyer+test@example.test','KAR-PRJ-ABCD0000',mailer));assert.equal(calls,1);
});
