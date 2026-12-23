import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../dist/admin/admin.js',import.meta.url),'utf8');
const {matchesLead,salesSummary}=runInNewContext(source.slice(source.indexOf('  function matchesLead'),source.indexOf('  function salesReport'))+';({matchesLead,salesSummary})');
const lead={name:'Test',source:'website',campaignLabels:{source:'Search',campaign:'January'},nextFollowUp:'2026-12-21',stage:'New'};
test('sales queues separate open work from closed deals and applicants',()=>{
 const show=(r,q)=>matchesLead(r,'janUary',q,'2026-12-21');
 assert.ok(show(lead,'Due today'));
 assert.ok(show(lead,'Unassigned'));
 assert.ok(!show({...lead,leadOwner:'Sales'},'Unassigned'));
 assert.ok(show({...lead,nextFollowUp:''},'No follow-up date'));
 assert.ok(show({...lead,nextFollowUp:'2026-12-20'},'Overdue'));
 for(const r of [{stage:'Lost'},{stage:'Won'},{source:'job_application'}])assert.ok(!show({...lead,...r},'Due today'));
});
test('campaign report totals and losses exclude archived records and applicants',()=>{
 const {groups,losses}=salesSummary([lead,{...lead,archived:true},{...lead,source:'job_application'},{...lead,stage:'Won',dealValue:'70000'},{...lead,stage:'Lost',lostReason:'Timing'}]);
 assert.equal(groups.size,1);
 assert.deepEqual({...groups.get('Search / January')},{total:3,won:1,lost:1,value:70000,review:0});
 assert.equal(salesSummary([{...lead,stage:'Won'}]).groups.get('Search / January').review,1);
 assert.equal(losses.get('Timing'),1);
});
