import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../dist/signals.js',import.meta.url),'utf8');
async function check(choice){
 const scripts=[],handlers={},window={addEventListener:(k,v)=>handlers[k]=v};
 const document={body:{append(){}},head:{append:s=>scripts.push(s.src)},createElement:()=>({style:{},append(){}}),querySelector:()=>null,addEventListener:window.addEventListener};
 const cfg={gtm:'GTM-M4NMG3H6',ga:'G-17VY7BJ0BM',ads:'',pixel:''};
 await runInNewContext(source.replaceAll(".catch(()=>{});",".catch(e=>{throw e});"),{window,document,fetch:async()=>({ok:true,json:async()=>cfg}),location:{search:''},URLSearchParams,localStorage:{getItem:()=>choice},crypto:{randomUUID:()=> 'click'}});
 return {scripts,window,handlers};
}
test('KAR container loads only after consent and delegates page views to the published tag',async()=>{
 for(const choice of [null,'no'])assert.deepEqual((await check(choice)).scripts,[]);
 const {scripts,window,handlers}=await check('yes');
 assert.deepEqual(scripts,['https://www.googletagmanager.com/gtm.js?id=GTM-M4NMG3H6']);
 handlers['kar-lead']({detail:'sample'});
 for(const link of [{protocol:'tel:'},{hostname:'wa.me'}])handlers.click({target:{closest:()=>link}});
 const commands=Array.from(window.dataLayer).filter(x=>x[0]);
 assert.equal(commands[0][2].ad_storage,'denied');
 assert.equal(commands.filter(x=>x[0]==='config').length,0);
 const events=commands.filter(x=>x[0]==='event');
 assert.deepEqual(events.map(x=>x[1]),['generate_lead','phone_click','whatsapp_click']);
 assert.ok(events.every(x=>x[2].send_to==='G-17VY7BJ0BM'));
});


