import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApplication} from '../server.mjs';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('Legacy links preserve campaign parameters and point to real sections',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'kar-links-'));
 const server=createServer(await createApplication({dataDirectory:dir}));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{server.close();await rm(dir,{recursive:true,force:true})});
 const base='http://127.0.0.1:'+server.address().port;
 const html=await (await fetch(base)).text();
 const {redirects}=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
 assert.equal(redirects.length,8);
 assert.match(html,/id="opening-count"/);
 assert.doesNotMatch(html,/id="job-list"/);
 for(const path of ['/careers?utm_source=test','/careers/']){
  const response=await fetch(base+path,{redirect:'manual'});
  assert.equal(response.status,200);
  const page=await response.text();
  assert.match(page,/Freelancers are paid per project/);
  assert.match(page,/id="freelance"/);
  assert.match(page,/id="positions"/);
 }
 for(const {source,destination} of redirects){
  const r=await fetch(base+source+'?utm_source=test',{redirect:'manual'});
  assert.equal(r.status,307);
  assert.equal(r.headers.get('location'),'/?utm_source=test'+destination.slice(1));
  assert.ok(html.includes('id="'+destination.slice(2)+'"'));
 }
 assert.equal((html.match(/class="text-link product-action"/g)||[]).length,12);
 assert.equal((html.match(/class="text-link service-action"/g)||[]).length,12);
 assert.equal(new Set([...html.matchAll(/data-product="([^"]+)"/g)].map(m=>m[1])).size,24);
 assert.equal((await fetch(base+'/cards.js')).status,200);
 assert.ok(html.includes('value="Custom software"'));
 assert.equal((await fetch(base+'/business.css')).status,200);
});
