import test from 'node:test';
import assert from 'node:assert/strict';
import {createApplication} from '../server.mjs';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('production admin saves after six idle hours and process replacement, logout and expiry hold',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'kar-clock-'));
 const clock=Date.now, start=clock();
 let now=start;
 Date.now=()=>now;
 t.after(async()=>{Date.now=clock;await rm(dir,{recursive:true,force:true})});
 async function worker(){
 const s=createServer(await createApplication({dataDirectory:dir,allowSetup:true,secureCookies:true,publicOrigin:'https://localhost'}));
 await new Promise(r=>s.listen(0,'127.0.0.1',r));
 t.after(()=>s.close());
 return async (path,body,auth={})=>fetch('http://127.0.0.1:'+s.address().port+'/api/admin/'+path,{method:body?'POST':'GET',headers:{origin:'https://localhost','x-kar-request':'1','content-type':'application/json',...auth},body:JSON.stringify(body)});
 }
 const a=await worker(), user={email:'test@example.test',password:'isolated-test-password'};
 async function sign(r){assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/Max-Age=28800/);return {cookie:r.headers.get('set-cookie').split(';')[0],'x-csrf-token':(await r.json()).csrf}}
 const auth=await sign(await a('setup',user));
 now+=6*3600000+60000;
 const b=await worker(), second=await sign(await b('login',user));
 assert.equal((await b('projects',{title:'Draft after six hours',status:'draft'},auth)).status,201);
 assert.equal((await b('logout',{},second)).status,200);
 assert.equal((await a('projects',undefined,second)).status,401);
 now=start+8*3600000;
 assert.equal((await b('projects',undefined,auth)).status,401);
});

