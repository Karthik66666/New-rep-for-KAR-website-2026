import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { createApplication } from '../server.mjs';

const password = 'a-private-test-password';
async function fixture({legacy}={}) {
  const directory = await mkdtemp(join(tmpdir(),'kar-workflows-test-'));
  if (legacy) await writeFile(join(directory,'database.json'),JSON.stringify(legacy));
  const server = createServer(await createApplication({dataDirectory:directory,allowSetup:true,secureCookies:false}));
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  async function request(path,{method='GET',body,session,originHeader=origin,csrfHeader=session?.csrf}={}) {
    const response = await fetch(origin+path,{method,headers:{'Content-Type':'application/json','X-KAR-Request':'1',Origin:originHeader,...(session ? {Cookie:session.cookie,'X-CSRF-Token':csrfHeader} : {})},...(body ? {body:JSON.stringify(body)} : {})});
    let data; try { data = await response.json(); } catch { data = null; }
    return {response,data};
  }
  function sessionFrom(result) {
    assert.equal(result.response.status,200,JSON.stringify(result.data));
    return {cookie:result.response.headers.get('set-cookie').split(';')[0],csrf:result.data.csrf,user:result.data.user};
  }
  async function login(email='owner@example.test') { return sessionFrom(await request('/api/admin/login',{method:'POST',body:{email,password}})); }
  const owner = legacy ? await login(legacy.admin.email) : sessionFrom(await request('/api/admin/setup',{method:'POST',body:{email:'owner@example.test',name:'Owner',password}}));
  return {request,login,owner,directory,origin,close:async () => { await new Promise(resolve => server.close(resolve)); await rm(directory,{recursive:true,force:true}); }};
}
function assertPrivateUser(user) {
  for (const field of ['hash','salt','password','authVersion']) assert.equal(user[field],undefined,field);
}
const baseApplicant = {name:'Integration Applicant',email:'applicant@example.test',countryCode:'+91',phone:'9000000000',address:'Test address',degree:'B.E.',experienceType:'fresher',consent:true,robotCheck:true,website:''};
const enquiry = {...baseApplicant,service:'Web development',message:'Please discuss this test project.',company:'Integration tests'};

test('role access is enforced by the API and account changes revoke sessions',async t => {
  const f = await fixture();
  const {request,owner,login} = f;
  try {
    let sales, admin, employee, salesSession, adminSession, employeeSession;
    await t.test('initial administrator is a super administrator; user responses never expose credentials',async () => {
      assert.equal(owner.user.role,'super_admin');
      assert.deepEqual(owner.user.permissions,['cms','crm','hr']);
      assertPrivateUser(owner.user);
      const session = await request('/api/admin/session',{session:owner});
      assertPrivateUser(session.data.user);
      for (const [role,name] of [['sales','Sales'],['admin','CMS Admin'],['employee','Employee']]) {
        const created = await request('/api/admin/users',{method:'POST',session:owner,body:{name,email:`${role}@example.test`,role,password}});
        assert.equal(created.response.status,201,JSON.stringify(created.data)); assertPrivateUser(created.data.item);
        if (role === 'sales') sales = created.data.item;
        if (role === 'admin') admin = created.data.item;
        if (role === 'employee') employee = created.data.item;
      }
      const accounts = await request('/api/admin/users',{session:owner});
      accounts.data.items.forEach(assertPrivateUser);
      salesSession = await login(sales.email); adminSession = await login(admin.email); employeeSession = await login(employee.email);
    });
    await t.test('sales defaults to CRM and cannot access CMS, HR, users, uploads or private media',async () => {
      assert.deepEqual(salesSession.user.permissions,['crm']);
      assert.equal((await request('/api/admin/contacts',{session:salesSession})).response.status,200);
      const contact = await request('/api/admin/contacts',{method:'POST',session:salesSession,body:{name:'Sales contact',stage:'New'}});
      assert.equal(contact.response.status,201);
      for (const resource of ['jobs','clients','projects','employees','applications','users']) {
        assert.equal((await request(`/api/admin/${resource}`,{session:salesSession})).response.status,403,resource);
        assert.equal((await request(`/api/admin/${resource}`,{session:salesSession,method:'POST',body:{name:'Blocked',title:'Blocked'}})).response.status,403,resource);
      }
      assert.equal((await request('/api/admin/uploads',{method:'POST',session:salesSession,body:{data:'invalid'}})).response.status,403);
      assert.equal((await request('/api/admin/media/00000000-0000-0000-0000-000000000000.png',{session:salesSession})).response.status,403);
    });
    await t.test('admin can manage CMS and HR; employees have no data access until assigned',async () => {
      for (const resource of ['jobs','clients','projects','employees','applications']) assert.equal((await request(`/api/admin/${resource}`,{session:adminSession})).response.status,200,resource);
      for (const resource of ['contacts','users']) assert.equal((await request(`/api/admin/${resource}`,{session:adminSession})).response.status,403,resource);
      for (const resource of ['jobs','contacts','employees','applications','users']) assert.equal((await request(`/api/admin/${resource}`,{session:employeeSession})).response.status,403,resource);
      const saved = await request('/api/admin/employees',{method:'POST',session:adminSession,body:{name:'Test Employee',email:'person@example.test',department:'Engineering',jobTitle:'Developer',status:'Active',joiningDate:'2026-10-21'}});
      assert.equal(saved.response.status,201,JSON.stringify(saved.data));
      assert.equal((await request(`/api/admin/employees/${saved.data.item.id}`,{method:'PUT',session:adminSession,body:{status:'On leave'}})).data.item.status,'On leave');
      const publicData = (await request('/api/content')).data;
      assert.equal(publicData.employees,undefined); assert.ok(!JSON.stringify(publicData).includes('person@example.test'));
    });
    await t.test('staff cannot grant themselves permissions through any account mutation route',async () => {
      for (const method of ['PUT','PATCH','DELETE']) assert.equal((await request(`/api/admin/users/${sales.id}`,{method,session:salesSession,body:{role:'super_admin',permissions:['cms','crm','hr'],archived:false}})).response.status,403,method);
    });
    await t.test('permission changes invalidate old sessions, and a new login gets assigned access',async () => {
      const updated = await request(`/api/admin/users/${employee.id}`,{method:'PUT',session:owner,body:{permissions:['hr']}});
      assert.equal(updated.response.status,200,JSON.stringify(updated.data)); assertPrivateUser(updated.data.item);
      assert.equal((await request('/api/admin/employees',{session:employeeSession})).response.status,401);
      employeeSession = await login(employee.email);
      assert.equal((await request('/api/admin/employees',{session:employeeSession})).response.status,200);
      assert.equal((await request('/api/admin/contacts',{session:employeeSession})).response.status,403);
    });
    await t.test('deactivation invalidates existing sessions and blocks new logins',async () => {
      assert.equal((await request(`/api/admin/users/${sales.id}`,{method:'PUT',session:owner,body:{active:false}})).response.status,200);
      assert.equal((await request('/api/admin/contacts',{session:salesSession})).response.status,401);
      assert.equal((await request('/api/admin/login',{method:'POST',body:{email:sales.email,password}})).response.status,401);
      assert.equal((await request('/api/admin/session',{session:salesSession})).data.user,null);
    });
    await t.test('super administrator cannot disable or demote their own account',async () => {
      for (const [method,body] of [['DELETE',{}],['PATCH',{archived:true}],['PUT',{active:false}],['PUT',{role:'admin',permissions:['cms']}]] ) {
        assert.equal((await request(`/api/admin/users/${owner.user.id}`,{method,body,session:owner})).response.status,400);
      }
      assert.equal((await request('/api/admin/users',{session:owner})).response.status,200);
    });
    await t.test('super administrator can reset a worker password without exposing it or keeping old sessions',async () => {
      const changed = await request(`/api/admin/users/${employee.id}`,{method:'PUT',session:owner,body:{password:'a-new-worker-password'}});
      assert.equal(changed.response.status,200); assertPrivateUser(changed.data.item);
      assert.equal((await request('/api/admin/employees',{session:employeeSession})).response.status,401);
      assert.equal((await request('/api/admin/login',{method:'POST',body:{email:employee.email,password}})).response.status,401);
      const signedIn = await request('/api/admin/login',{method:'POST',body:{email:employee.email,password:'a-new-worker-password'}});
      assert.equal(signedIn.response.status,200); assertPrivateUser(signedIn.data.user);
    });
  } finally { await f.close(); }
});

test('published jobs collect conditional applications and project enquiries reach the private CRM',async t => {
  const f = await fixture();
  const {request,owner} = f;
  const challenge = async () => (await request('/api/forms/challenge')).data.token;
  const submit = async (path,body) => request(path,{method:'POST',body:{...body,formToken:await challenge()}});
  try {
    let job, experienced, application;
    await t.test('only published CMS records appear, without application URLs or private fields',async () => {
      const draft = await request('/api/admin/jobs',{method:'POST',session:owner,body:{title:'Draft role',description:'Draft description',applyUrl:'https://example.test/old-link',status:'draft'}});
      assert.equal(draft.response.status,201);
      const published = await request('/api/admin/jobs',{method:'POST',session:owner,body:{title:'Junior developer',titleTa:'Legacy translation',description:'Build accessible applications.',status:'published',candidateLevel:'fresher',nature:'Remote',questions:[{id:'motivation',label:'Why this role?',type:'textarea',required:true},{id:'availability',label:'Preferred schedule',type:'select',required:true,options:['Full time','Part time']},{id:'remote',label:'Can you work remotely?',type:'checkbox',required:true}]}});
      assert.equal(published.response.status,201,JSON.stringify(published.data)); job = published.data.item;
      const content = (await request('/api/content')).data;
      assert.equal(content.jobs.length,1); assert.equal(content.jobs[0].id,job.id); assert.equal(content.jobs[0].applyUrl,undefined);
      assert.equal(content.jobs[0].publicApproved,undefined); assert.equal(content.jobs[0].createdAt,undefined);
      const update = await request(`/api/admin/jobs/${job.id}`,{method:'PUT',session:owner,body:{title:'Junior web developer'}});
      assert.equal(update.data.item.titleTa,'Legacy translation'); job = update.data.item;
      const role = await request('/api/admin/jobs',{method:'POST',session:owner,body:{title:'Experienced developer',description:'Build software.',status:'published',candidateLevel:'experienced',experienceMin:'2',nature:'Hybrid'}});
      assert.equal(role.response.status,201); experienced = role.data.item;
      const unpublishedSubmission = await submit('/api/applications',{...baseApplicant,jobId:draft.data.item.id});
      assert.equal(unpublishedSubmission.response.status,400);
    });
    await t.test('enquiry requires country code, phone, consent, robot check and same-origin request',async () => {
      for (const override of [{countryCode:''},{countryCode:'91'},{phone:'bad'},{email:'bad'},{consent:false},{robotCheck:false},{website:'spam.example'},{message:''}]) {
        assert.equal((await submit('/api/enquiries',{...enquiry,...override})).response.status,400,JSON.stringify(override));
      }
      assert.equal((await request('/api/enquiries',{method:'POST',originHeader:'https://example.test',body:{...enquiry,formToken:await challenge()}})).response.status,403);
    });
    await t.test('enquiry creates one CRM record and a token replay cannot duplicate it',async () => {
      const formToken = await challenge();
      const results = await Promise.all([1,2].map(() => request('/api/enquiries',{method:'POST',body:{...enquiry,formToken}})));
      assert.deepEqual(results.map(result => result.response.status).sort(),[201,400]);
      const saved = results.find(result => result.response.status === 201).data;
      assert.match(saved.reference,/^KAR-PRJ-/);
      const contacts = (await request('/api/admin/contacts',{session:owner})).data.items;
      assert.equal(contacts.length,1); assert.equal(contacts[0].source,'website'); assert.equal(contacts[0].notes,enquiry.message); assert.equal(contacts[0].countryCode,'+91');
      const content = (await request('/api/content')).data;
      assert.equal(content.contacts,undefined); assert.ok(!JSON.stringify(content).includes(enquiry.email));
    });
    await t.test('applications enforce candidate level and administrator-defined questions',async () => {
      for (const override of [
        {address:''},{degree:''},{answers:{}},{answers:{motivation:'Interested',availability:'Invalid',remote:true}},
        {answers:{motivation:'Interested',availability:'Full time',remote:false}},
        {experienceType:'experienced',yearsExperience:'3',latestCompany:'Previous firm',noticePeriod:'30 days'}
      ]) assert.equal((await submit('/api/applications',{...baseApplicant,jobId:job.id,...override})).response.status,400);
      const saved = await submit('/api/applications',{...baseApplicant,jobId:job.id,answers:{motivation:'I enjoy building websites.',availability:'Full time',remote:true}});
      assert.equal(saved.response.status,201,JSON.stringify(saved.data));
      assert.match(saved.data.reference,/^KAR-JOB-/);
      application = (await request('/api/admin/applications',{session:owner})).data.items[0];
      assert.equal(application.id,saved.data.id); assert.equal(application.experienceType,'fresher'); assert.equal(application.latestCompany,'');
      assert.deepEqual(application.questions,job.questions); assert.equal(application.answers.motivation,'I enjoy building websites.');
      const contacts = (await request('/api/admin/contacts',{session:owner})).data.items;
      const linked = contacts.find(item => item.applicationId === application.id);
      assert.equal(linked.source,'job_application'); assert.equal(linked.jobId,job.id);
      assert.equal(linked.degree,undefined); assert.equal(linked.answers,undefined); assert.equal(linked.yearsExperience,undefined);
      const publicData = (await request('/api/content')).data;
      assert.equal(publicData.applications,undefined); assert.ok(!JSON.stringify(publicData).includes('applicant@example.test'));
    });
    await t.test('experienced roles require company and notice period; freshers do not',async () => {
      const input = {...baseApplicant,jobId:experienced.id,experienceType:'experienced',yearsExperience:3,latestCompany:'Test company',noticePeriod:'30 days'};
      for (const override of [{experienceType:'fresher'},{yearsExperience:1},{yearsExperience:''},{latestCompany:''},{noticePeriod:''}]) assert.equal((await submit('/api/applications',{...input,...override})).response.status,400,JSON.stringify(override));
      assert.equal((await submit('/api/applications',input)).response.status,201);
    });
    await t.test('application review preserves applicant answers and original questions after job edits',async () => {
      assert.equal((await request(`/api/admin/jobs/${job.id}`,{method:'PUT',session:owner,body:{questions:[]}})).response.status,200);
      const updated = await request(`/api/admin/applications/${application.id}`,{method:'PUT',session:owner,body:{stage:'Interview',notes:'Contact next week.',name:'Attempted overwrite',answers:{}}});
      assert.equal(updated.response.status,200); assert.equal(updated.data.item.stage,'Interview'); assert.equal(updated.data.item.name,baseApplicant.name);
      assert.equal(updated.data.item.answers.motivation,'I enjoy building websites.'); assert.deepEqual(updated.data.item.questions,application.questions);
      assert.equal((await request(`/api/admin/applications/${application.id}`,{method:'PUT',session:owner,body:{stage:'Published'}})).response.status,400);
      assert.equal((await request('/api/admin/applications',{method:'POST',session:owner,body:baseApplicant})).response.status,405);
    });
    await t.test('archived jobs disappear and reject later applications; invalid question schemas are rejected',async () => {
      assert.equal((await request(`/api/admin/jobs/${job.id}`,{method:'DELETE',session:owner})).response.status,200);
      assert.equal((await submit('/api/applications',{...baseApplicant,jobId:job.id})).response.status,400);
      assert.ok(!(await request('/api/content')).data.jobs.some(item => item.id === job.id));
      for (const questions of [[{id:'duplicate',label:'A',type:'text'},{id:'duplicate',label:'B',type:'text'}],[{id:'__proto__',label:'Unsafe ID',type:'text'}],[{label:'Choice',type:'select',options:[]}],Array.from({length:31},(_,index) => ({id:`q${index}`,label:'Too many',type:'text'}))]) {
        assert.equal((await request('/api/admin/jobs',{method:'POST',session:owner,body:{title:'Invalid questions',questions}})).response.status,400);
      }
    });
  } finally { await f.close(); }
});

test('public submission rate limiting stops repeated requests before any CRM data is created',async () => {
  const f = await fixture();
  try {
    const formToken = (await f.request('/api/forms/challenge')).data.token;
    for (let index=0; index<30; index++) assert.equal((await f.request('/api/enquiries',{method:'POST',body:{...enquiry,formToken,robotCheck:false}})).response.status,400);
    assert.equal((await f.request('/api/enquiries',{method:'POST',body:{...enquiry,formToken}})).response.status,429);
    assert.equal((await f.request('/api/admin/contacts',{session:f.owner})).data.items.length,0);
  } finally { await f.close(); }
});

test('legacy administrator migration preserves credentials, content and a stable super administrator ID',async () => {
  const salt = 'fixed-salt-for-legacy-test';
  const hash = (await promisify(scrypt)(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})).toString('hex');
  const legacy = {version:1,admin:{email:'legacy@example.test',salt,hash},jobs:[{id:'legacy-job',title:'Saved role',description:'Saved description',status:'published',applyUrl:'https://example.test/old-link',archived:false}],clients:[],projects:[{id:'legacy-project',title:'Saved project',summary:'Saved summary',status:'published',archived:false}],contacts:[{id:'legacy-contact',name:'Private saved contact',stage:'New',notes:'Preserve this'}]};
  const f = await fixture({legacy});
  try {
    assert.equal(f.owner.user.role,'super_admin'); assertPrivateUser(f.owner.user);
    const persisted = JSON.parse(await readFile(join(f.directory,'database.json'),'utf8'));
    assert.equal(persisted.version,2); assert.equal(persisted.users.length,1); assert.equal(persisted.users[0].hash,hash); assert.equal(persisted.users[0].salt,salt);
    assert.equal(persisted.contacts[0].notes,'Preserve this'); assert.equal(persisted.users[0].id,f.owner.user.id);
    const content = (await f.request('/api/content')).data;
    assert.equal(content.jobs[0].id,'legacy-job'); assert.equal(content.jobs[0].applyUrl,undefined); assert.equal(content.projects[0].id,'legacy-project');
    const restarted = createServer(await createApplication({dataDirectory:f.directory,allowSetup:false,secureCookies:false}));
    await new Promise(resolve => restarted.listen(0,'127.0.0.1',resolve));
    try {
      const origin = `http://127.0.0.1:${restarted.address().port}`;
      const result = await fetch(origin+'/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json','X-KAR-Request':'1',Origin:origin},body:JSON.stringify({email:legacy.admin.email,password})});
      assert.equal(result.status,200); assert.equal((await result.json()).user.id,f.owner.user.id);
    } finally { await new Promise(resolve => restarted.close(resolve)); }
  } finally { await f.close(); }
});
test('public service pages, job lifecycle, quote approval and package enquiry',async t=>{
  const {origin,owner,request,close}=await fixture();
  try{
    const text=async path=>{
      const res=await fetch(origin+path); assert.equal(res.status,200,path);return res.text();
    };
    const create=async (key,body)=>request('/api/admin/'+key,{session:owner,method:'POST',body});
    const job={title:'QA <Developer>',description:'Write tests and document changes.',nature:'Remote',location:'Tamil Nadu',status:'published'};
    const role=(await create('jobs',job)).data.item;
    const draft=(await create('jobs',{...job,status:'draft'})).data.item;
    const map=await text('/sitemap.xml');
    assert.ok(map.includes(role.id)&&!map.includes(draft.id));
    assert.equal((await fetch(origin+'/jobs/'+draft.id)).status,404);
    const detail=await text('/jobs/'+role.id);
    assert.ok(detail.includes('QA &lt;Developer&gt;'));
    assert.ok(detail.includes('?apply='+role.id));
    assert.equal(JSON.parse(detail.split('application/ld+json">')[1].split('</script>')[0])['@type'],'JobPosting');
    await request('/api/admin/jobs/'+role.id,{session:owner,method:'PUT',body:{status:'draft'}});
    assert.ok(!(await text('/sitemap.xml')).includes(role.id));
    const project={title:'Example',summary:'Test project',status:'published',publicApproved:true,testimonial:'Sample test quote'};
    assert.equal((await create('projects',project)).response.status,400);
    assert.equal((await create('projects',{...project,attribution:'Test team'})).response.status,201);
    assert.equal((await request('/api/content')).data.projects[0].attribution,'Test team');
    for(const path of ['website-development','custom-software','mobile-apps','digital-marketing','offers']){
      const html=await text('/'+path+'.html');
      assert.ok(html.includes('rel="canonical"')&&html.includes('brief=')&&map.includes(path+'.html'));
    }
    assert.match(await text('/robots.txt'),/Sitemap: https:/);
    const token=(await request('/api/forms/challenge')).data.token;
    const message='Please send me a quote for the Editable website package.';
    const lead=await request('/api/enquiries',{method:'POST',body:{...enquiry,message,service:'Website development',adConsent:true,campaignLabels:{source:'instagram',campaign:'Year End',medium:'<invalid>',term:'1234567890',extra:'ignore'},formToken:token}});
    assert.equal(lead.response.status,201);
    const saved=(await request('/api/admin/contacts',{session:owner})).data.items[0];
    assert.equal(saved.notes,message);
    assert.deepEqual(saved.campaignLabels,{source:'instagram',campaign:'Year End'});
    const other=await request('/api/enquiries',{method:'POST',body:{...enquiry,message:'Another project without tracking',campaignLabels:{source:'ignore'},formToken:(await request('/api/forms/challenge')).data.token}});
    assert.equal(other.response.status,201);
    assert.equal((await request('/api/admin/contacts',{session:owner})).data.items[0].campaignLabels,undefined);
  }finally{await close();}
});
test('IST consultation hours and exclusive manual confirmation',async()=>{
  const {request,owner,close}=await fixture();
  try{
    const day=n=>new Date(Date.now()+86400000*n).toISOString().slice(0,10);
    const sunday=7-new Date().getUTCDay();
    const submit=async(date,time,name=enquiry.name)=>request('/api/enquiries',{method:'POST',body:{...enquiry,name,consult:'yes',consultDate:date,consultTime:time,formToken:(await request('/api/forms/challenge')).data.token}});
    assert.equal((await submit(day(sunday),'10:00')).response.status,400);
    assert.equal((await submit(day(sunday+1),'18:00')).response.status,400);
    for(let i=0;i<2;i++)assert.ok((await submit(day(sunday+1),'10:00','Applicant '+i)).response.ok);
    const items=(await request('/api/admin/contacts',{session:owner})).data.items;
    assert.equal(items.length,2);
    for(const [i,item] of items.entries()){
      assert.equal(item.consultStatus,'Requested');
      assert.ok(item.nextFollowUp);
      const result=await request('/api/admin/contacts/'+item.id,{session:owner,method:'PUT',body:{consultStatus:'Confirmed'}});
      assert.equal(result.response.status,i?409:200,JSON.stringify(result.data));
    }
  }finally{await close()}
});
test('operations controls access, balances, invitations and client isolation',async()=>{
 const {request,owner,close}=await fixture();
 try{
 const post=async(path,body,session=owner,status=200)=>{
  const r=await request('/api/'+path,{session,body,method:'POST'});
  assert.equal(r.response.status,status,JSON.stringify(r.data));return r;
 };
 const save=async(type,props,status=200)=>(await post('admin/operations',{type,...props},owner,status)).data.item;
 const account=async name=>{
  const email=name+'@example.test';
  const {id}=await save('Clients',{name,email,enabled:'Active'});
  const {data:{code}}=await post('admin/operations',{action:'invite',id});
  const body={email,password,code};
  const activation=await post('portal/activate',body,null);
  await post('portal/activate',body,null,401);
  return {id,email,session:{cookie:activation.response.headers.get('set-cookie').split(';')[0]}};
 };
 const a=await account('one'),b=await account('two');
 const view=async x=>(await request('/api/portal/workspace',{session:x.session})).data;
 assert.equal((await request('/api/admin/operations',{session:a.session})).response.status,401);
 const client=a.id;
 const project=await save('Projects',{client,name:'Private',progress:'20',due:'2027-02-12',details:'Private',shared:'Private'});
 await save('Tasks',{project:project.id,name:'Build',owner:'Sales',due:'2027-02-11',status:'Open'});
 const design=await save('Designs',{client,name:'Screen',url:'https://example.test/demo',details:'Review',shared:'Portal'});
 assert.equal((await view(a)).rows.length,1);assert.equal((await view(b)).rows.length,0);
 const decision={id:design.id,rev:1,decision:'Approved'};
 await post('portal/review',decision,b.session,409);
 await post('portal/review',decision,a.session);
 await post('portal/review',decision,a.session,409);
 await post('portal/request',{client:b.id,kind:'Modification',details:'More fields'},a.session);
 assert.equal((await view(b)).rows.length,0);
 const scope={client,date:'2026-12-21',due:'2027-01-05',amount:'1000',rate:'18',shared:'Portal'};
 const invoice=await save('Invoices',{...scope,buyer:'Sample',service:'Software',place:'TN',tax:'CGST + SGST'});
 const payment={invoice:invoice.id,reference:'P1',date:'2026-12-23',amount:'200'};
 await save('Payments',payment);await save('Payments',payment,400);
 await save('Payments',{...payment,amount:'981',reference:'P2'},400);
 await save('Quotes',{...scope,terms:'Sample',details:'Scope'});
 const v=await view(a);
 assert.equal(v.rows.find(x=>x.type==='Invoices').balance,980);
 assert.equal(v.rows.find(x=>x.type==='Quotes').total,1180);
 assert.ok(!JSON.stringify(v).includes('actor'));
 await save('Campaigns',{month:'2026-12',name:'Demo',channel:'Organic',spend:'100',leads:'5',won:'1',revenue:'500'});
 await save('Targets',{month:'2026-12',amount:'1000000'});
 await save('Targets',{month:'2026-12',amount:'5'},400);
 await post('signals',{event:'whatsapp'},null);
 const info=(await request('/api/admin/operations',{session:owner})).data;
 assert.equal(info.metrics[info.month].whatsapp,1);
 assert.ok(!JSON.stringify(info).includes('invite'));
 await post('portal/logout',{},a.session);
 assert.equal((await request('/api/portal/workspace',{session:a.session})).response.status,401);
 await post('portal/login',{email:a.email,password},null);
 await post('admin/operations',{action:'invite',id:b.id});
 assert.equal((await request('/api/portal/workspace',{session:b.session})).response.status,401);
 }finally{await close()}
});
test('CMS keeps sample testimonials private and supports role-only feedback',async()=>{
 const {request,owner,close}=await fixture();
 try{
  const path='/api/admin/testimonials';
  const list=async page=>(await request('/api/testimonials?page='+page)).data.items;
  assert.equal((await list('home')).length,1);
  assert.equal((await list('offers'))[0].company,'SK Predictions');
  const rows=(await request(path,{session:owner})).data.items;
  assert.equal(rows.filter(x=>x.sample&&x.status==='draft').length,3);
  const entry=rows.find(x=>x.name==='Doctor');
  const edit=body=>request(path+'/'+entry.id,{method:'PUT',session:owner,body});
  assert.equal((await edit({status:'published'})).response.status,400);
  assert.equal((await edit({status:'published',publicApproved:true,quote:'[Suggested wording for review] Sample'})).response.status,400);
  assert.equal((await edit({status:'published',publicApproved:true,quote:'Example for tests'})).response.status,200);
  assert.equal((await list('home')).length,2);
  assert.equal((await list('offers')).length,1);
  assert.equal((await edit({quote:'changed'})).response.status,400);
  await request(path+'/'+entry.id,{method:'DELETE',session:owner});
  assert.equal((await list('home')).length,1);
  assert.equal((await request(path,{method:'POST',session:owner,body:{name:'Owner',quote:'Test only',placement:'Both',publicApproved:true,status:'published'}})).response.status,201);
  assert.equal((await list('offers')).length,2);
 }finally{await close()}
});

test('independent challenges collapse retries and cap bursts without losing a retry',async()=>{
 const {request,owner,close}=await fixture();
 try{
  const send=async message=>request('/api/enquiries',{method:'POST',body:{...enquiry,message,formToken:(await request('/api/forms/challenge')).data.token}});
  const both=await Promise.all([send('A new website'),send('A  new website')]);
  assert.deepEqual(both.map(x=>x.response.status).sort(),[200,201]);
  assert.equal(both[0].data.reference,both[1].data.reference);
  assert.equal((await request('/api/admin/contacts',{session:owner})).data.items.length,1);
  assert.equal((await send('https://example.org '.repeat(11))).response.status,400);
  for(let i=0;i<4;i++)assert.equal((await send('Project '+i)).response.status,201);
  assert.equal((await send('Project 5')).response.status,429);
  assert.equal((await send('Project 1')).data.duplicate,true);
 }finally{await close()}
});
test('connection drafts are private and never activate public services',async()=>{
 const {request,owner,close}=await fixture();
 try{
  const post=ga=>request('/api/admin/operations',{method:'POST',session:owner,body:{action:'connections',ga}});
  const before=(await request('/api/signals')).data;
  assert.equal((await post('bad')).response.status,400);
  assert.equal((await post('G-TEST1234')).response.status,200);
  assert.equal((await request('/api/admin/operations',{session:owner})).data.connectionDraft.ga,'G-TEST1234');
  assert.deepEqual((await request('/api/signals')).data,before);
 }finally{await close()}
});

test('owner snapshots restore a single CMS section as drafts, preserving contacts and revoking other sessions',async()=>{
 const {request,owner,login,close}=await fixture();
 try{
 const post=(name,body,session=owner)=>request('/api/admin/'+name,{method:'POST',body,session});
 const other=await login();
 const jobs=()=>request('/api/admin/jobs',{session:owner});
 const history=()=>request('/api/admin/cms-history',{session:owner});
 assert.equal((await post('jobs',{title:'Sample',description:'Original',status:'published',candidateLevel:'fresher',nature:'Remote'})).response.status,201);
 assert.equal((await history()).data.items.length,1);
 assert.equal((await post('cms-history',{action:'backup'})).response.status,200);
 const name=(await history()).data.items[0];
 const id=(await jobs()).data.items[0].id;
 assert.equal((await request('/api/admin/jobs/'+id,{method:'PUT',session:owner,body:{title:'Updated'}})).response.status,200);
 await request('/api/enquiries',{method:'POST',body:{...enquiry,formToken:(await request('/api/forms/challenge')).data.token}});
 const body={action:'restore',name,section:'jobs',password};
 assert.equal((await post('cms-history',{...body,password:'incorrect'})).response.status,403);
 assert.equal((await post('cms-history',{...body,name:'invalid'})).response.status,404);
 assert.equal((await post('cms-history',body)).response.status,200);
 const job=(await jobs()).data.items[0];
 assert.equal(job.title,'Sample');assert.equal(job.status,'draft');
 assert.equal((await request('/api/admin/contacts',{session:owner})).data.items.length,1);
 const result=await post('end-others',{});
 assert.ok(result.data.expires>Date.now()+6*3600000);
 assert.equal((await request('/api/admin/jobs',{session:other})).response.status,401);
 }finally{await close()}
});
test('static pages negotiate compression and revalidate without resending',async()=>{
 const {origin,close}=await fixture();
 try{
 const page=await fetch(origin+'/',{headers:{'Accept-Encoding':'gzip'}});
 assert.equal(page.headers.get('content-encoding'),'gzip');assert.match(await page.text(),/<main/);
 assert.equal((await fetch(origin+'/',{headers:{'If-None-Match':page.headers.get('etag')}})).status,304);
 assert.equal((await fetch(origin+'/',{headers:{'Accept-Encoding':'gzip;q=0'}})).headers.get('content-encoding'),null);
 }finally{await close()}
});

test('private backup covers CRM and media, verifies integrity and stages only into a new directory',async()=>{
 const {stageRecovery}=await import('../scripts/stage-recovery.mjs');
 const {request,owner,directory,close}=await fixture();
 try{
  const info=async()=> (await request('/api/admin/cms-history',{session:owner})).data.recovery;
  assert.equal((await info()).count,1);
  await writeFile(join(directory,'media','test.png'),'fixture');
  const lead=await request('/api/enquiries',{method:'POST',body:{...enquiry,formToken:(await request('/api/forms/challenge')).data.token}});
  const backup=async()=>request('/api/admin/cms-history',{session:owner,method:'POST',body:{action:'recovery'}});
  for(let i=0;i<8;i++)assert.equal((await backup()).response.status,200);
  assert.equal((await info()).count,7);
  const root=join(directory,'private-recovery');
  const names=(await (await import('node:fs/promises')).readdir(root)).sort();
  const src=join(root,names.at(-1)),dest=join(directory,'restore-test');
  await stageRecovery(src,dest);
  assert.equal(JSON.parse(await readFile(join(dest,'database.json'),'utf8')).contacts[0].reference,lead.data.reference);
  assert.equal(await readFile(join(dest,'media','test.png'),'utf8'),'fixture');
  await assert.rejects(stageRecovery(src,dest),/EEXIST/);
  await writeFile(join(src,'database.json'),'{}');
  await assert.rejects(stageRecovery(src,join(directory,'bad-copy')),/Checksum/);
  assert.equal((await request('/private-recovery/'+names.at(-1)+'/database.json')).response.status,404);
 }finally{await close()}
});

test('only owner receives encrypted private recovery bytes',async()=>{
 const {origin,owner,close}=await fixture();
 try{
 const url=origin+'/api/admin/encrypted-recovery';
 assert.equal((await fetch(url)).status,401);
 const response=await fetch(url,{headers:{Cookie:owner.cookie}});
 assert.equal(response.status,200);
 const bytes=Buffer.from(await response.arrayBuffer());
 assert.equal(bytes.subarray(0,4).toString(),'KAR1');
 assert.equal(bytes.includes('owner@example.test'),false);
 if(process.env.KAR_FIXTURE_PATH)await writeFile(process.env.KAR_FIXTURE_PATH,bytes);
 }finally{await close()}
});
