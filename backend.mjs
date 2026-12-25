import { createHash,publicEncrypt,createCipheriv } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import {operations} from './operations.mjs';
import {notify} from './channels.mjs';
const lifetimeSeconds = 8 * 3600;
import { readFile, writeFile, mkdir, rename, readdir, rm, link, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const passwordHash = (password,salt) => derive(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});
const fail = (status,message) => Object.assign(new Error(message),{status});
const roles = ['super_admin','admin','sales','employee'];
const permissions = ['cms','crm','hr'];
const defaults = {super_admin:permissions,admin:['cms','hr'],sales:['crm'],employee:[]};
const resourcePermission = {jobs:'cms',clients:'cms',testimonials:'cms',projects:'cms',contacts:'crm',employees:'hr',applications:'hr'};
const definitions = {
  jobs:{title:180,titleTa:250,description:10000,descriptionTa:15000,location:160,locationTa:200,type:80,typeTa:100,experienceMin:40},
  clients:{name:160,logo:500},
  testimonials:{name:160,company:180,quote:1200,quoteTa:1800},
  projects:{title:180,titleTa:250,summary:8000,summaryTa:12000,clientName:160,url:500,image:500,testimonial:1200,attribution:180},
  contacts:{name:160,email:200,company:180,phone:60,countryCode:5,address:2000,stage:40,notes:15000,nextFollowUp:10,leadOwner:120,dealValue:12,lostReason:500,service:180,message:15000},
  employees:{name:160,email:200,phone:60,department:160,jobTitle:180,employmentType:100,status:30,joiningDate:10,manager:160,notes:15000}
};
const publicFields = {
  jobs:['id','title','titleTa','description','descriptionTa','location','locationTa','type','typeTa','nature','candidateLevel','experienceMin','questions'],
  clients:['id','name','logo'],
  projects:['id','title','titleTa','summary','summaryTa','clientName','url','image','testimonial','attribution']
};
const contactStages = ['New','Contacted','Proposal','Won','Lost'];
const applicationStages = ['New','Reviewing','Interview','Offered','Hired','Rejected'];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function clean(value,key,length,{required=false}={}) {
  if (value != null && typeof value !== 'string') throw fail(400,`Invalid ${key}.`);
  const text = (value ?? '').trim();
  if (text.length > length) throw fail(400,`${key} is too long.`);
  if (required && !text) throw fail(400,`${key} is required.`);
  return text;
}
function email(value,required=false) {
  const result = clean(value,'email',200,{required}).toLowerCase();
  if (result && !emailPattern.test(result)) throw fail(400,'Enter a valid email address.');
  return result;
}
function date(value,label) {
  if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value)) throw fail(400,`Invalid ${label}.`);
  return value;
}
function safeURL(value,{image=false}={}) {
  if (!value) return '';
  if (image && /^\/media\/[\da-f-]+\.(png|jpg|webp)$/.test(value)) return value;
  try { const url = new URL(value); if (url.protocol === 'https:' && !url.username && !url.password) return url.href; } catch { /* Reject other protocols. */ }
  throw fail(400,'Use an HTTPS URL or an uploaded image.');
}
function questions(input=[]) {
  if (!Array.isArray(input) || input.length > 30) throw fail(400,'Use up to 30 application questions.');
  const ids = new Set();
  return input.map(question => {
    if (!question || typeof question !== 'object' || Array.isArray(question)) throw fail(400,'Invalid application question.');
    const id = clean(question.id || randomUUID(),'question ID',80,{required:true});
    if (!/^[\w-]+$/.test(id) || ['__proto__','constructor','prototype'].includes(id) || ids.has(id)) throw fail(400,'Question IDs must be unique letters, numbers, hyphens or underscores.');
    ids.add(id);
    const label = clean(question.label,'question label',500,{required:true});
    if (!['text','textarea','select','checkbox'].includes(question.type)) throw fail(400,'Choose a supported question type.');
    const item = {id,label,type:question.type,required:question.required === true};
    if (question.type === 'select') {
      if (!Array.isArray(question.options) || question.options.length < 1 || question.options.length > 30) throw fail(400,'Select questions need 1–30 choices.');
      item.options = question.options.map(option => clean(option,'question choice',250,{required:true}));
      if (new Set(item.options).size !== item.options.length) throw fail(400,'Question choices must be unique.');
    }
    return item;
  });
}
function checkSlot(day,time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^1[0-7]:(00|30)$/.test(time)) throw fail(400,'Choose a half-hour slot from 10:00 to 17:30 IST.');
  const date=new Date(day+'T00:00:00Z');
  const when=Date.parse(day+'T'+time+':00+05:30');
  const max=new Date(Date.now()+19800000+30*86400000).toISOString().slice(0,10);
  if (!Number.isFinite(when) || date.toISOString().slice(0,10)!==day || !date.getUTCDay() || when<=Date.now() || day>max) throw fail(400,'Select a future Monday to Saturday within 30 days, in India time.');
}
function available(contacts,record){
  if (contacts.some(other=>!other.archived && other.id!==record.id && other.consultStatus==='Confirmed' && other.consultDate===record.consultDate && other.consultTime===record.consultTime)) throw fail(409,'This time is already confirmed. Please choose another time.');
}
function validate(resource,input) {
  const record = {};
  for (const [key,length] of Object.entries(definitions[resource])) record[key] = clean(key === 'experienceMin' && typeof input[key] === 'number' ? String(input[key]) : input[key],key,length);
  if (!(record.title || record.name)) throw fail(400,'A title or name is required.');
  if (resource === 'contacts') {
    record.email = email(record.email);
    record.stage ||= 'New';
    if (!contactStages.includes(record.stage)) throw fail(400,'Choose a valid contact stage.');
    date(record.nextFollowUp,'follow-up date');
    if (record.dealValue && !/^\d{1,10}$/.test(record.dealValue)) throw fail(400,'Use a non-negative whole rupee amount for deal value.');
  } else if (resource === 'employees') {
    record.email = email(record.email);
    record.status ||= 'Active';
    if (!['Active','On leave','Exited'].includes(record.status)) throw fail(400,'Choose a valid employee status.');
    date(record.joiningDate,'joining date');
  } else {
    record.status = input.status ?? 'draft';
    if (!['draft','published'].includes(record.status)) throw fail(400,'Choose draft or published.');
    record.publicApproved = input.publicApproved === true;
    if (resource === 'projects' && record.status === 'published' && !!record.testimonial !== !!record.attribution) {
      throw fail(400,'Add both the approved quote and attribution, or leave both blank.');
    }
    if(resource==='testimonials'){
      record.placement=input.placement??'Homepage';
      if(!['Homepage','Offers','Both'].includes(record.placement))throw fail(400,'Choose a display page.');
      if(record.status==='published'&&[record.quote,record.quoteTa].some(text=>text?.includes('[Suggested wording for review]')))throw fail(400,'Replace the suggested text with client-approved feedback before publishing.');
      if(record.status==='published'&&(!record.quote||!record.publicApproved))throw fail(400,'Add a quote and confirm approval for the text and attribution.');
    }
    if (record.status === 'published' && ['clients','projects'].includes(resource) && !record.publicApproved) throw fail(400,'Confirm permission to publish this client or project.');
    if (record.status === 'published' && !['clients','testimonials'].includes(resource) && !(record.description || record.summary)) throw fail(400,'Add a description before publishing.');
    if (resource === 'jobs') {
      record.nature = input.nature ?? 'Remote';
      if (!['Remote','Hybrid','On-site'].includes(record.nature)) throw fail(400,'Choose Remote, Hybrid or On-site.');
      record.candidateLevel = input.candidateLevel ?? 'any';
      if (!['fresher','experienced','any'].includes(record.candidateLevel)) throw fail(400,'Choose a candidate experience level.');
      if (record.experienceMin && (!/^\d+(\.\d{1,2})?$/.test(record.experienceMin) || Number(record.experienceMin) > 70)) throw fail(400,'Minimum experience must be a number between 0 and 70.');
      record.questions = questions(input.questions);
    }
  }
  for (const key of ['url','logo','image']) if (key in record) record[key] = safeURL(record[key],{image:['logo','image'].includes(key)});
  if (resource === 'clients' && record.status === 'published' && !record.logo) throw fail(400,'Upload a client logo before publishing.');
  return record;
}
function safeUser(user) {
  return {id:user.id,name:user.name,email:user.email,role:user.role,permissions:user.role === 'super_admin' ? [...permissions] : [...user.permissions],active:user.active !== false,archived:user.archived === true,createdAt:user.createdAt,updatedAt:user.updatedAt};
}
async function validateUser(input,existing) {
  const result = {
    name:clean(input.name,'name',160,{required:true}),email:email(input.email,true),
    role:input.role ?? existing?.role ?? 'employee',active:input.active !== false
  };
  if (!roles.includes(result.role)) throw fail(400,'Choose a valid account role.');
  const assigned = input.permissions ?? defaults[result.role];
  if (!Array.isArray(assigned) || assigned.some(item => !permissions.includes(item))) throw fail(400,'Choose valid account permissions.');
  result.permissions = result.role === 'super_admin' ? [...permissions] : [...new Set(assigned)];
  if (!existing || (input.password != null && input.password !== '')) {
    if (typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 200) throw fail(400,'Use a password between 12 and 200 characters.');
    result.salt = randomBytes(32).toString('hex');
    result.hash = (await passwordHash(input.password,result.salt)).toString('hex');
  }
  return result;
}
function sameBrief(a,b){
  const normalize=(x,k)=>k==='phone'?String(x[k]).replace(/\D/g,''):String(x[k]??'').trim().replace(/\s+/g,' ').toLowerCase();
  return ['email','phone','countryCode','name','company','address','service','message','consultDate','consultTime'].every(k=>normalize(a,k)===normalize(b,k));
}
function applicantBasics(input) {
  const record = {
    name:clean(input.name,'name',160,{required:true}),email:email(input.email,true),
    countryCode:clean(input.countryCode,'country code',5,{required:true}),phone:clean(input.phone,'phone number',30,{required:true}),
    address:clean(input.address,'address',2000),
  };
  if (!/^\+[1-9]\d{0,3}$/.test(record.countryCode)) throw fail(400,'Enter a country code such as +91.');
  if (!/^[\d ()-]{5,30}$/.test(record.phone) || record.phone.replace(/\D/g,'').length < 5 || record.phone.replace(/\D/g,'').length > 15) throw fail(400,'Enter a valid phone number.');
  return record;
}
function applicationInput(input,job) {
  const record = {...applicantBasics(input),jobId:job.id,jobTitle:job.title};
  record.address = clean(input.address,'address',2000,{required:true});
  record.degree = clean(input.degree,'degree or qualification',250,{required:true});
  record.experienceType = input.experienceType;
  if (!['fresher','experienced'].includes(record.experienceType)) throw fail(400,'Choose fresher or experienced.');
  if (job.candidateLevel !== 'any' && job.candidateLevel !== record.experienceType) throw fail(400,`This role is for ${job.candidateLevel} candidates.`);
  record.yearsExperience = '';
  record.latestCompany = '';
  record.noticePeriod = '';
  if (record.experienceType === 'experienced') {
    record.yearsExperience = clean(typeof input.yearsExperience === 'number' ? String(input.yearsExperience) : input.yearsExperience,'years of experience',20,{required:true});
    if (!/^\d+(\.\d{1,2})?$/.test(record.yearsExperience) || Number(record.yearsExperience) > 70) throw fail(400,'Enter years of experience between 0 and 70.');
    if (job.experienceMin && Number(record.yearsExperience) < Number(job.experienceMin)) throw fail(400,`This role requires at least ${job.experienceMin} years of experience.`);
    record.latestCompany = clean(input.latestCompany,'latest company',250,{required:true});
    record.noticePeriod = clean(input.noticePeriod,'notice period',160,{required:true});
  }
  record.portfolioUrl = safeURL(clean(input.portfolioUrl,'portfolio URL',500));
  if (input.answers != null && (!input.answers || typeof input.answers !== 'object' || Array.isArray(input.answers))) throw fail(400,'Invalid application answers.');
  record.answers = {};
  for (const question of job.questions ?? []) {
    const answer = input.answers?.[question.id];
    if (question.type === 'checkbox') {
      if (answer != null && typeof answer !== 'boolean') throw fail(400,`Invalid answer for ${question.label}.`);
      if (question.required && answer !== true) throw fail(400,`Please confirm: ${question.label}`);
      record.answers[question.id] = answer === true;
    } else {
      const value = clean(answer,question.label,question.type === 'textarea' ? 8000 : 1000,{required:question.required});
      if (question.type === 'select' && value && !question.options.includes(value)) throw fail(400,`Choose a valid answer for ${question.label}.`);
      record.answers[question.id] = value;
    }
  }
  // Snapshot the questions so HR can understand answers after a job is edited.
  record.questions = structuredClone(job.questions ?? []);
  return record;
}
async function jsonBody(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw fail(415,'Send JSON data.');
  let size = 0; const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 3*1024*1024) throw fail(413,'Request is too large.');
    chunks.push(chunk);
  }
  try { const data = JSON.parse(Buffer.concat(chunks).toString()); if (!data || Array.isArray(data) || typeof data !== 'object') throw new Error(); return data; }
  catch { throw fail(400,'Invalid JSON data.'); }
}
export async function createBackend({careerPage,directory=resolve('.kar-data'),state,mediaStore,allowSetup=process.env.NODE_ENV !== 'production',secureCookies=process.env.NODE_ENV === 'production',publicOrigin=process.env.PUBLIC_ORIGIN}={}) {
  const shared = state !== undefined;
  const media = resolve(directory,'media'), file = resolve(directory,'database.json');
  let database;
  if (shared) {
    if (!state || !state.database || typeof state.database !== 'object' || Array.isArray(state.database) || !mediaStore?.read || !mediaStore?.write) throw new Error('Shared database and private media storage are required.');
    database = state.database;
  } else {
    await mkdir(media,{recursive:true,mode:0o700});
    try { database = JSON.parse(await readFile(file,'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; database = {version:2,admin:null,users:[],jobs:[],clients:[],projects:[],contacts:[],employees:[],applications:[]}; }
  }
  // Import the existing public quote once. An empty list must stay empty.
  const firstVoices = database.testimonials===undefined;
  if(firstVoices)database.testimonials=[
  {
    "name": "Doctor",
    "company": "",
    "quote": "Patients often ask about consultation hours and how to request an appointment. KAR helped us put those details together so patients could find them easily on a phone.",
    "quoteTa": "",
    "status": "draft",
    "placement": "Homepage",
    "sample": true,
    "publicApproved": false,
    "archived": false,
    "id": "62bcef35-add4-41db-a95f-e05c3e480e63",
    "createdAt": "2026-12-21T00:00:00Z",
    "updatedAt": "2026-12-21T00:00:00Z"
  },
  {
    "name": "Managing Director",
    "company": "",
    "quote": "We walked through our enquiry process with KAR, from the first call to the quotation. Seeing who would handle each follow-up helped us decide what to build first.",
    "quoteTa": "",
    "status": "draft",
    "placement": "Homepage",
    "sample": true,
    "publicApproved": false,
    "archived": false,
    "id": "705e443c-5dd4-486b-8a72-64a4ff3d4418",
    "createdAt": "2026-12-21T00:00:00Z",
    "updatedAt": "2026-12-21T00:00:00Z"
  },
  {
    "name": "Owner",
    "company": "",
    "quote": "I wanted customers to see what we offer and reach us without searching for a phone number. KAR showed me how the enquiry process would work on a customer’s phone.",
    "quoteTa": "",
    "status": "draft",
    "placement": "Homepage",
    "sample": true,
    "publicApproved": false,
    "archived": false,
    "id": "480557e1-10af-4108-8f07-58f17a7e3915",
    "createdAt": "2026-12-21T00:00:00Z",
    "updatedAt": "2026-12-21T00:00:00Z"
  },
  {
    "name": "Saravana Kumar Arunachalam",
    "company": "SK Predictions",
    "quote": "The team at KAR International Infotech understands client needs perfectly. Their innovative approach and technical skills helped us establish a strong digital presence!",
    "quoteTa": "KAR International Infotech குழு வாடிக்கையாளர்களின் தேவைகளைச் சரியாகப் புரிந்துகொள்கிறது. அவர்களின் புதுமையான அணுகுமுறையும் தொழில்நுட்பத் திறனும் இணையத்தில் எங்கள் அடையாளத்தை வலுப்படுத்த உதவின!",
    "status": "published",
    "publicApproved": true,
    "archived": false,
    "placement": "Both",
    "id": "ed9b63ae-666a-46d7-8582-a413ce9128ed",
    "createdAt": "2026-12-20T00:00:00Z",
    "updatedAt": "2026-12-20T00:00:00Z"
  }
];
  // Migrate the original single administrator without changing their credentials or content.
  let migrated = database.version !== 2 || (firstVoices && !shared);
  for (const resource of ['users','jobs','clients','projects','contacts','employees','applications']) {
    if (!Array.isArray(database[resource])) { database[resource] = []; migrated = true; }
  }
  if (!database.users.length && database.admin?.hash && database.admin?.salt) {
    const now = new Date().toISOString();
    database.users.push({...database.admin,id:randomUUID(),name:database.admin.name || 'KAR Administrator',role:'super_admin',permissions:[...permissions],active:true,archived:false,authVersion:1,createdAt:now,updatedAt:now});
    database.admin = {id:database.users[0].id,email:database.users[0].email};
    migrated = true;
  }
  for (const job of database.jobs) {
    job.nature ??= 'Remote'; job.candidateLevel ??= 'any'; job.questions ??= []; job.experienceMin ??= '';
  }
  database.version = 2;
  const saved = shared ? state.runtime ?? {} : {};
  const sessions = new Map(saved.sessions), attempts = new Map(saved.attempts), submissions = new Map(saved.submissions), challengeAttempts = new Map(saved.challengeAttempts), challenges = new Map(saved.challenges);
  // Passenger workers can restart during a long edit. Keep each production
  // session separate so logout cannot be undone by a stale worker.
  const persistent = !shared && secureCookies;
  const sessionDir = resolve(directory, 'sessions');
  if (persistent) await mkdir(sessionDir,{recursive:true,mode:0o700});
  const sessionFile = token => resolve(sessionDir,createHash('sha256').update(token).digest('hex'));
  function readSession(token) {
    if (!token) return;
    if (!persistent) return sessions.get(token);
    try { return JSON.parse(readFileSync(sessionFile(token),'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  function removeSession(token) {
    if (!persistent) return sessions.delete(token);
    try { unlinkSync(sessionFile(token)); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  function saveSession(token,record) {
    if (!persistent) return sessions.set(token,record);
    const active = [];
    for (const name of readdirSync(sessionDir)) {
      if (!/^[a-f0-9]{64}$/.test(name)) continue;
      const path = resolve(sessionDir,name);
      try {
        const {expires} = JSON.parse(readFileSync(path,'utf8'));
        if (expires <= Date.now()) unlinkSync(path);
        else active.push({path,expires});
      } catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; }
    }
    if (active.length >= 100) {
      const oldest = active.sort((a,b)=>a.expires-b.expires)[0];
      try { unlinkSync(oldest.path); } catch (error) { if(error.code !== 'ENOENT') throw error; }
    }
    writeFileSync(sessionFile(token),JSON.stringify(record),{flag:'wx',mode:0o600});
  }
  let writes = Promise.resolve();
  const sections=['jobs','clients','projects','testimonials'];
  const historyDir=resolve(directory,'cms-history');
  const history=()=>readdirSync(historyDir).filter(n=>/^\d{13}-[a-f0-9-]{36}\.json$/.test(n)).sort().reverse();
  if(!shared)await mkdir(historyDir,{recursive:true,mode:0o700});
  async function snapshot(db){
    const name=Date.now()+'-'+randomUUID()+'.json';
    const snapshot=Object.fromEntries(sections.map(key=>[key,db[key]||[]]));
    const path=resolve(historyDir,name);
    await writeFile(path+'.tmp',JSON.stringify(snapshot),{mode:0o600,flag:'wx'});
    await rename(path+'.tmp',path);
    for(const old of history().slice(20))unlinkSync(resolve(historyDir,old));
    return name;
  }
  const recoveryRoot=resolve(directory,'private-recovery');
  const recoveryNames=async()=>{
    await mkdir(recoveryRoot,{recursive:true,mode:0o700});
    return (await readdir(recoveryRoot)).filter(n=>/^\d{13}-[a-f0-9-]{36}$/.test(n)).sort().reverse();
  };
  const indiaDay=ms=>new Date(Number(ms)+19800000).toISOString().slice(0,10);
  let lastBackupDay='',backupFailed=false;
  async function recoveryCopy(db,manual=false){
    const today=indiaDay(Date.now());
    if(!manual&&lastBackupDay===today)return;
    const names=await recoveryNames();
    if(!manual&&names.length&&indiaDay(names[0].slice(0,13))===today){lastBackupDay=today;return}
    const id=Date.now()+'-'+randomUUID(),tmp=resolve(recoveryRoot,'.pending-'+id);
    await mkdir(tmp,{mode:0o700});
    try{
      const dir=resolve(tmp,'media');
      await mkdir(dir,{mode:0o700});
      const digest=buf=>createHash('sha256').update(buf).digest('hex');
      const manifest={};
      const raw=JSON.stringify(db);
      await writeFile(resolve(tmp,'database.json'),raw,{mode:0o600,flag:'wx'});
      manifest['database.json']=digest(raw);
      for(const entry of await readdir(media,{withFileTypes:true})){
        if(!entry.isFile())continue;
        const name=entry.name,source=resolve(media,name),dest=resolve(dir,name);
        const hash=digest(await readFile(source));
        // Only link immutable, previously copied files. Never link live media.
        const prior=names.length&&resolve(recoveryRoot,names[0],'media',name);
        let linked=false;
        if(prior)try{if(digest(await readFile(prior))===hash){await link(prior,dest);linked=true}}catch{}
        if(!linked)await copyFile(source,dest);
        manifest['media/'+name]=hash;
      }
      for(const [name,hash] of Object.entries(manifest)){
        if(digest(await readFile(resolve(tmp,name)))!==hash)throw Error('Backup verification failed');
      }
      await writeFile(resolve(tmp,'manifest.json'),JSON.stringify(manifest),{flag:'wx',mode:0o600});
      await rename(tmp,resolve(recoveryRoot,id));
      lastBackupDay=today;backupFailed=false;
      for(const old of names.slice(6))await rm(resolve(recoveryRoot,old),{recursive:true,force:true});
    }catch(e){backupFailed=true;await rm(tmp,{recursive:true,force:true});throw e}
  }
  function transact(change) {
    const work = writes.then(async () => {
      const next = structuredClone(database);
      const result = await change(next);
      if (!shared) {
        if(sections.some(k=>JSON.stringify(next[k])!==JSON.stringify(database[k])))await snapshot(database);
        const temporary = `${file}.${randomUUID()}.tmp`;
        await writeFile(temporary,JSON.stringify(next,null,2),{mode:0o600});
        await rename(temporary,file);
        if(next.users.length)try{await recoveryCopy(next)}catch{backupFailed=true;console.error('Private recovery backup failed')}
      }
      database = next;
      if (shared) state.database = next;
      return result;
    });
    writes = work.catch(() => {});
    return work;
  }
  if (migrated) await transact(() => {});
  const reply = (res,status,data,headers={}) => {
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});
    res.end(JSON.stringify(data));
  };
  function originCheck(req) {
    const expected = publicOrigin ?? `${secureCookies ? 'https' : 'http'}://${req.headers.host}`;
    if (req.headers.origin !== expected || req.headers['x-kar-request'] !== '1') throw fail(403,'Request origin is not allowed.');
  }
  const cookie = (token,age=lifetimeSeconds) => `kar_session=${token}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${age}${secureCookies ? '; Secure' : ''}`;
  function authenticate(req) {
    const token = /(?:^|;\s*)kar_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
    const session = readSession(token);
    const user = session && database.users.find(item => item.id === session.userId);
    if (!session || !user || user.active === false || user.archived || (user.authVersion ?? 1) !== session.authVersion || !Number.isFinite(session.expires) || session.expires <= Date.now()) {
      if (token) removeSession(token);
      throw fail(401,'Please sign in.');
    }
    session.touched = Date.now();
    return {token,session,user};
  }
  function authorize(user,permission) {
    if (user.role !== 'super_admin' && (permission === 'users' || !user.permissions.includes(permission))) throw fail(403,'Your account does not have access to this area.');
  }
  function authorizeWrite(next,user,session,permission) {
    const current = next.users.find(item => item.id === user.id);
    if (!current || current.active === false || current.archived || (current.authVersion ?? 1) !== session.authVersion) throw fail(401,'Your account changed. Please sign in again.');
    if (permission) authorize(current,permission);
  }
  function limit(req,map=attempts,{max=8,window=15*60*1000}={}) {
    const now = Date.now(), key = req.socket.remoteAddress;
    for (const [ip,record] of map) if (record.until < now) map.delete(ip);
    const entry = map.get(key) ?? {count:0,until:now+window};
    if (++entry.count > max) throw fail(429,'Too many attempts. Try again in 15 minutes.');
    map.set(key,entry);
  }
  function startSession(res,user) {
    const now = Date.now();
    for (const [key,value] of sessions) if (value.expires <= now) sessions.delete(key);
    if (sessions.size > 100) sessions.delete(sessions.keys().next().value);
    const token = randomBytes(32).toString('hex'), csrf = randomBytes(32).toString('hex');
    saveSession(token,{userId:user.id,authVersion:user.authVersion ?? 1,csrf,expires:now+lifetimeSeconds*1000,touched:now});
    reply(res,200,{user:safeUser(user),csrf,expires:now+lifetimeSeconds*1000},{'Set-Cookie':cookie(token)});
  }
  function verifyForm(req,input) {
    if (input.website != null && input.website !== '') throw fail(400,'The form could not be accepted.');
    if (input.robotCheck !== true) throw fail(400,'Confirm the “I’m not a robot” checkbox.');
    if (input.consent !== true) throw fail(400,'Consent is required to submit this form.');
    const challenge = typeof input.formToken === 'string' && challenges.get(input.formToken);
    if (!challenge || challenge.until < Date.now() || challenge.ip !== req.socket.remoteAddress) throw fail(400,'This form expired or was already submitted. Please refresh the form and try again.');
  }
  const manage=operations({get:()=>database,transact,jsonBody,reply,authorizeWrite,originCheck,secureCookies,passwordHash,limit});
  async function serveImage(req,res,name,{privateImage=false}={}) {
    if (!/^[\da-f-]+\.(png|jpg|webp)$/.test(name)) { reply(res,404,{error:'Image not found.'}); return; }
    try {
      const body = shared ? await mediaStore.read(name) : await readFile(resolve(media,name));
      res.writeHead(200,{'Content-Type':name.endsWith('.png')?'image/png':name.endsWith('.webp')?'image/webp':'image/jpeg','Cache-Control':privateImage ? 'no-store' : 'no-cache','X-Content-Type-Options':'nosniff'});
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (error) {
      if (shared && error.code !== 'ENOENT' && error.status !== 404) throw error;
      reply(res,404,{error:'Image not found.'});
    }
  }
  function protectUserChange(next,existing,record,actorId) {
    const losesAccess = record.active === false || record.archived === true || record.role !== 'super_admin';
    if (existing.id === actorId && losesAccess) throw fail(400,'You cannot disable, archive or demote your own super administrator account.');
    if (existing.role === 'super_admin' && losesAccess && !next.users.some(user => user.id !== existing.id && user.role === 'super_admin' && user.active !== false && !user.archived)) throw fail(400,'Keep at least one active super administrator.');
  }
  async function handle(req,res,url) {
    if (careerPage && ['GET','HEAD'].includes(req.method) && (url.pathname==='/sitemap.xml' || url.pathname.startsWith('/jobs/'))) {
      return careerPage(req,res,url.pathname,database.jobs);
    }
    if (url.pathname.startsWith('/media/')) {
      if (!['GET','HEAD'].includes(req.method) || !/^\/media\/[\da-f-]+\.(png|jpg|webp)$/.test(url.pathname)) { reply(res,404,{error:'Not found.'}); return true; }
      const published = [...database.clients,...database.projects].some(item => item.status === 'published' && !item.archived && (item.logo === url.pathname || item.image === url.pathname));
      if (!published) reply(res,404,{error:'Image not found.'});
      else await serveImage(req,res,url.pathname.slice('/media/'.length));
      return true;
    }
    if (!url.pathname.startsWith('/api/')) return false;
    try {
      if ((url.pathname.startsWith('/api/portal/')||url.pathname==='/api/signals')&&await manage(req,res,url.pathname)) return true;
      if(req.method==='GET'&&url.pathname==='/api/testimonials'){
        const page=url.searchParams.get('page')==='offers'?'Offers':'Homepage';
        const items=database.testimonials.filter(x=>x.status==='published'&&x.publicApproved===true&&!x.archived&&[page,'Both'].includes(x.placement))
          .map(({name,company,quote,quoteTa})=>({name,company,quote,quoteTa}));
        reply(res,200,{items});return true;
      }
      if (req.method === 'GET' && url.pathname === '/api/content') {
        const content = Object.fromEntries(Object.entries(publicFields).map(([resource,fields]) => [resource,database[resource].filter(item => item.status === 'published' && !item.archived).map(item => Object.fromEntries(fields.filter(key => item[key] !== undefined).map(key => [key,item[key]])))]));
        reply(res,200,content); return true;
      }
      if (req.method === 'GET' && url.pathname === '/api/forms/challenge') {
        limit(req,challengeAttempts,{max:120});
        const now = Date.now();
        for (const [token,item] of challenges) if (item.until < now) challenges.delete(token);
        if (challenges.size > 10000) throw fail(429,'Forms are busy. Please try again later.');
        const token = randomBytes(32).toString('hex');
        challenges.set(token,{ip:req.socket.remoteAddress,until:now+30*60*1000});
        reply(res,200,{token}); return true;
      }
      if (['/api/enquiries','/api/applications'].includes(url.pathname) && req.method === 'POST') {
        originCheck(req);
        limit(req,submissions,{max:30});
        const input = await jsonBody(req);
        verifyForm(req,input);
        const now = new Date().toISOString(), id = randomUUID();
        const reference = `KAR-${url.pathname.endsWith('applications') ? 'JOB' : 'PRJ'}-${id.slice(0,8).toUpperCase()}`;
        let record;
        if (url.pathname === '/api/enquiries') {
          record = {...applicantBasics(input),service:clean(input.service,'service',180,{required:true}),message:clean(input.message,'project details',15000,{required:true})};
          record.company = clean(input.company,'company',180);
          if (input.consult==='yes') {
            record.consultDate=clean(input.consultDate,'date',10);
            record.consultTime=clean(input.consultTime,'time',5);
            checkSlot(record.consultDate,record.consultTime);
            record.consultStatus='Requested';
          }
        } else {
          const job = database.jobs.find(item => item.id === input.jobId && item.status === 'published' && !item.archived);
          if (!job) throw fail(400,'This job is no longer accepting applications.');
          record = applicationInput(input,job);
        }
        // Delete before awaiting the write queue so concurrent retries cannot submit twice.
        challenges.delete(input.formToken);
        const duplicate=await transact(next => {
          if (url.pathname === '/api/enquiries') {
            const recent=next.contacts.filter(c=>c.source==='website'&&!c.archived&&Date.parse(c.createdAt)>Date.now()-600000);
            const match=recent.find(c=>sameBrief(c,record));
            if(match)return match.reference;
            if(recent.filter(c=>c.email===record.email&&c.countryCode===record.countryCode&&c.phone.replace(/\D/g,'')===record.phone.replace(/\D/g,'')).length>=5)
              throw fail(429,'Several enquiries received. Please wait ten minutes before sending another.');
            if((record.message.match(/https?:\/\//gi)||[]).length>10)throw fail(400,'Please include at most ten links in your project brief.');
            if (record.consultStatus) available(next.contacts,record);
            const nextFollowUp=new Date(Date.now()+19800000).toISOString().slice(0,10);
            const campaignLabels={};
            if(input.adConsent===true){
              for(const field of ['source','medium','campaign','content','term','id']){
                const value=input.campaignLabels?.[field];
                if(typeof value==='string' && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _.-]{0,79}$/u.test(value) && !/[0-9]{10}/.test(value)) campaignLabels[field]=value;
              }
            }
            next.contacts.unshift({...record,...(Object.keys(campaignLabels).length?{campaignLabels}:{}),id,reference,source:'website',stage:'New',notes:record.message,nextFollowUp,consentAt:now,archived:false,createdAt:now,updatedAt:now});
          } else {
            const job = next.jobs.find(item => item.id === record.jobId && item.status === 'published' && !item.archived);
            if (!job) throw fail(400,'This job is no longer accepting applications.');
            record = applicationInput(input,job);
            const contactId = randomUUID();
            next.applications.unshift({...record,id,reference,contactId,stage:'New',notes:'',consentAt:now,archived:false,createdAt:now,updatedAt:now});
            next.contacts.unshift({id:contactId,name:record.name,email:record.email,phone:record.phone,countryCode:record.countryCode,address:record.address,company:'',source:'job_application',applicationId:id,jobId:record.jobId,jobTitle:record.jobTitle,reference,stage:'New',service:'Careers',message:`Application for ${record.jobTitle}`,notes:`Application for ${record.jobTitle} (${reference})`,nextFollowUp:'',consentAt:now,archived:false,createdAt:now,updatedAt:now});
          }
        });
        if(duplicate){reply(res,200,{ok:true,duplicate:true,reference:duplicate});return true}
        if(url.pathname==='/api/enquiries'&&!shared)void notify(record,reference,id,input.adConsent,transact).catch(()=>console.error('KAR enquiry notification failed'));
        reply(res,201,{ok:true,id,reference}); return true;
      }
      if (!url.pathname.startsWith('/api/admin/')) throw fail(404,'Not found.');
      const route = url.pathname.slice('/api/admin/'.length);
      if (route === 'session' && req.method === 'GET') {
        let current; try { current = authenticate(req); } catch { /* Initial sign-in screen. */ }
        reply(res,200,{initialized:database.users.length > 0,setupAllowed:allowSetup,user:current ? safeUser(current.user) : null,csrf:current?.session.csrf ?? null,expires:current?.session.expires ?? null}); return true;
      }
      if (!['GET','HEAD'].includes(req.method)) originCheck(req);
      if (['setup','login'].includes(route) && req.method === 'POST') {
        limit(req);
        const input = await jsonBody(req);
        let user;
        if (route === 'setup') {
          if (!allowSetup || database.users.length) throw fail(403,'Account setup is unavailable.');
          const record = await validateUser({...input,name:input.name || 'KAR Administrator',role:'super_admin'});
          const now = new Date().toISOString();
          user = {...record,id:randomUUID(),active:true,archived:false,authVersion:1,createdAt:now,updatedAt:now};
          await transact(next => { if (next.users.length) throw fail(409,'An administrator already exists.'); next.users.push(user); next.admin = {id:user.id,email:user.email}; });
        } else {
          user = database.users.find(item => item.email === String(input.email).trim().toLowerCase() && item.active !== false && !item.archived);
          if (!user || typeof input.password !== 'string' || input.password.length > 200) throw fail(401,'Email or password is incorrect.');
          const hash = await passwordHash(input.password,user.salt);
          if (!timingSafeEqual(hash,Buffer.from(user.hash,'hex'))) throw fail(401,'Email or password is incorrect.');
        }
        attempts.delete(req.socket.remoteAddress);
        startSession(res,user); return true;
      }
      const {token,session,user} = authenticate(req);
      if (route.startsWith('media/') && ['GET','HEAD'].includes(req.method)) {
        authorize(user,'cms');
        await serveImage(req,res,route.slice('media/'.length),{privateImage:true}); return true;
      }
      if (!['GET','HEAD'].includes(req.method) && req.headers['x-csrf-token'] !== session.csrf) throw fail(403,'Your session changed. Refresh and try again.');
      if(route==='end-others'&&req.method==='POST'){
        const updated=await transact(next=>{
          authorizeWrite(next,user,session);
          const account=next.users.find(x=>x.id===user.id);
          account.authVersion=(account.authVersion??1)+1;
          return account;
        });
        removeSession(token);startSession(res,updated);return true;
      }
      if(route==='encrypted-recovery'&&!shared&&req.method==='GET'){
        authorize(user,'users');
        const [name]=await recoveryNames();
        if(!name)throw fail(404,'Create a recovery copy first.');
        const dir=resolve(recoveryRoot,name);
        const manifest=JSON.parse(await readFile(resolve(dir,'manifest.json'),'utf8'));
        const key=randomBytes(32),iv=randomBytes(12);
        const wrapped=publicEncrypt({key:await readFile(new URL('./recovery-public.pem',import.meta.url)),oaepHash:'sha256'},key);
        const cipher=createCipheriv('aes-256-gcm',key,iv);
        const header=Buffer.concat([Buffer.from('KAR1'),wrapped,iv]);
        cipher.setAAD(header);
        res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="KAR-'+name.slice(0,13)+'.karenc"','Cache-Control':'private, no-store'});
        try{
          res.write(header);
          for(const [path,hash] of Object.entries(manifest)){
            if(path!=='database.json'&&!/^media\/[a-zA-Z0-9_.-]+\.(png|webp|jpeg|jpg)$/i.test(path))throw Error('Invalid filename');
            const bytes=await readFile(resolve(dir,path));
            if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('Snapshot integrity');
            const prefix=Buffer.from(JSON.stringify([path,bytes.length,hash])+'\n');
            res.write(cipher.update(prefix));
            if(!res.write(cipher.update(bytes)))await new Promise((ok,bad)=>{
              const ended=()=>{res.off('drain',drained);bad(Error('Closed'))};
              const drained=()=>{res.off('close',ended);ok()};
              res.once('drain',drained);res.once('close',ended);
            });
          }
          res.end(Buffer.concat([cipher.final(),cipher.getAuthTag()]));
        }catch{res.destroy()}finally{key.fill(0)}
        return true;
      }
      if(route==='cms-history'&&!shared){
        authorize(user,'users');
        if(req.method==='GET'){
          const copies=await recoveryNames();
          reply(res,200,{items:history(),recovery:{count:copies.length,last:copies.length?Number(copies[0].slice(0,13)):null,failed:backupFailed}});return true
        }
        if(req.method!=='POST')throw fail(405,'Invalid method.');
        const input=await jsonBody(req);
        if(input.action==='recovery'){
          const work=writes.then(async()=>{authorizeWrite(database,user,session,'users');await recoveryCopy(database,true)});
          writes=work.catch(()=>{});await work;
        }else if(input.action==='backup'){
          await transact(async next=>{authorizeWrite(next,user,session,'users');await snapshot(next)});
        }else{
          limit(req);
          if(input.action!=='restore'||!sections.includes(input.section)||typeof input.password!=='string'||input.password.length>200)throw fail(400,'Select a section and confirm your password.');
          if(!timingSafeEqual(await passwordHash(input.password,user.salt),Buffer.from(user.hash,'hex')))throw fail(403,'Password incorrect.');
          await transact(async next=>{
            authorizeWrite(next,user,session,'users');
            if(!history().includes(input.name))throw fail(404,'Snapshot unavailable.');
            const rows=JSON.parse(await readFile(resolve(historyDir,input.name),'utf8'))[input.section];
            if(!Array.isArray(rows))throw fail(400,'Invalid snapshot.');
            // Never automatically republish earlier client permissions or reopen vacancies.
            const live=next[input.section];
            for(const row of rows){
              if(!live.some(x=>x.id===row.id&&JSON.stringify(x)===JSON.stringify(row))){
                row.status='draft';row.publicApproved=false;
              }
            }
            next[input.section]=rows;
          });
        }
        reply(res,200,{ok:true});return true;
      }
      if(route==='operations')return await manage(req,res,route,{user,session});
      if (route === 'logout' && req.method === 'POST') {
        removeSession(token); reply(res,200,{ok:true},{'Set-Cookie':cookie('',0)}); return true;
      }
      if (route === 'password' && req.method === 'POST') {
        const input = await jsonBody(req);
        if (typeof input.currentPassword !== 'string' || input.currentPassword.length > 200 || typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 200) throw fail(400,'Use a new password between 12 and 200 characters.');
        limit(req);
        const check = await passwordHash(input.currentPassword,user.salt);
        if (!timingSafeEqual(check,Buffer.from(user.hash,'hex'))) throw fail(401,'Current password is incorrect.');
        const salt = randomBytes(32).toString('hex'), hash = (await passwordHash(input.password,salt)).toString('hex');
        const updated = await transact(next => {
          authorizeWrite(next,user,session);
          const current = next.users.find(item => item.id === user.id);
          Object.assign(current,{salt,hash,authVersion:(current.authVersion ?? 1)+1,updatedAt:new Date().toISOString()});
          return current;
        });
        attempts.delete(req.socket.remoteAddress); startSession(res,updated); return true;
      }
      if (route === 'uploads' && req.method === 'POST') {
        authorize(user,'cms');
        const {data} = await jsonBody(req);
        const match = typeof data === 'string' && /^data:image\/(png|jpeg|webp);base64,([\w+/=]+)$/.exec(data);
        if (!match) throw fail(400,'Upload a PNG, JPEG or WebP image.');
        const buffer = Buffer.from(match[2],'base64');
        if (buffer.length > 2*1024*1024 || buffer.length < 12) throw fail(400,'Upload an image smaller than 2 MB.');
        const valid = match[1] === 'png' ? buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) : match[1] === 'jpeg' ? buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255 : buffer.toString('ascii',0,4) === 'RIFF' && buffer.toString('ascii',8,12) === 'WEBP';
        if (!valid) throw fail(400,'The file is not a supported image.');
        const filename = `${randomUUID()}.${match[1] === 'jpeg' ? 'jpg' : match[1]}`;
        if (shared) await mediaStore.write(filename,buffer);
        else await writeFile(resolve(media,filename),buffer,{flag:'wx',mode:0o600});
        reply(res,201,{url:`/media/${filename}`}); return true;
      }
      const [resource,id,...extra] = route.split('/');
      if (!(Object.hasOwn(definitions,resource) || ['users','applications'].includes(resource)) || extra.length) throw fail(404,'Not found.');
      authorize(user,resource === 'users' ? 'users' : resourcePermission[resource]);
      if (req.method === 'GET' && !id) { reply(res,200,{items:resource === 'users' ? database.users.map(safeUser) : database[resource]}); return true; }
      if (req.method === 'POST' && !id) {
        if (resource === 'applications') throw fail(405,'Applications must be submitted through a published job.');
        const input = await jsonBody(req);
        const record = resource === 'users' ? await validateUser(input) : validate(resource,input);
        const now = new Date().toISOString();
        const item = {...record,...(resource==='contacts'&&record.stage==='Won'?{wonAt:now}:{}),id:randomUUID(),archived:false,createdAt:now,updatedAt:now,...(resource === 'users' ? {authVersion:1} : {})};
        await transact(next => {
          authorizeWrite(next,user,session,resource === 'users' ? 'users' : resourcePermission[resource]);
          if (resource === 'users' && next.users.some(existing => existing.email === item.email)) throw fail(409,'An account with this email already exists.');
          next[resource].unshift(item);
        });
        reply(res,201,{item:resource === 'users' ? safeUser(item) : item}); return true;
      }
      if (id && ['PUT','DELETE','PATCH'].includes(req.method)) {
        const input = req.method !== 'DELETE' ? await jsonBody(req) : {};
        const previous = database[resource].find(item => item.id === id);
        if (!previous) throw fail(404,'Record not found.');
        const userRecord = resource === 'users' && req.method === 'PUT' ? await validateUser({...previous,...input},previous) : null;
        const result = await transact(next => {
          authorizeWrite(next,user,session,resource === 'users' ? 'users' : resourcePermission[resource]);
          const index = next[resource].findIndex(item => item.id === id);
          if (index < 0) throw fail(404,'Record not found.');
          const existing = next[resource][index];
          let updated;
          if (req.method === 'PUT') {
            if (resource === 'users') {
              if (next.users.some(item => item.id !== id && item.email === userRecord.email)) throw fail(409,'An account with this email already exists.');
              const accessChanged = userRecord.hash || userRecord.email !== existing.email ||
                userRecord.role !== existing.role || userRecord.active !== existing.active ||
                JSON.stringify([...userRecord.permissions].sort()) !== JSON.stringify([...existing.permissions].sort());
              updated = {...existing,...userRecord,archived:existing.archived && !userRecord.active,authVersion:(existing.authVersion ?? 1)+(accessChanged ? 1 : 0)};
              protectUserChange(next,existing,updated,user.id);
            } else if (resource === 'applications') {
              const stage = input.stage ?? existing.stage;
              if (!applicationStages.includes(stage)) throw fail(400,'Choose a valid application stage.');
              updated = {...existing,stage,notes:clean(input.notes ?? existing.notes,'notes',15000)};
            } else {
              const values={...existing,...input};
              if(resource==='testimonials'&&values.status==='published')values.publicApproved=input.publicApproved===true;
              updated = {...existing,...validate(resource,values)};
              if(resource==='testimonials'&&updated.status==='published')updated.sample=false;
            }
          } else {
            updated = {...existing,archived:req.method === 'DELETE' ? true : input.archived === true};
            if (resource === 'users') {
              updated.active = !updated.archived;
              updated.authVersion = (existing.authVersion ?? 1)+1;
              protectUserChange(next,existing,updated,user.id);
            }
          }
          if(resource==='contacts' && existing.consultStatus){
            if(req.method==='PUT'){
              updated.consultStatus=input.consultStatus ?? existing.consultStatus;
              if(!['Requested','Confirmed','Completed','Cancelled'].includes(updated.consultStatus)) throw fail(400,'Invalid consultation status.');
              if(updated.consultStatus==='Confirmed' && existing.consultStatus!=='Confirmed') checkSlot(existing.consultDate,existing.consultTime);
            }
            if(updated.consultStatus==='Confirmed' && !updated.archived) available(next.contacts,updated);
          }
          if(resource==='contacts')updated.wonAt=updated.stage==='Won'?(existing.stage==='Won'?existing.wonAt:new Date().toISOString()):null;
          updated.updatedAt = new Date().toISOString();
          next[resource][index] = updated;
          return updated;
        });
        reply(res,200,{item:resource === 'users' ? safeUser(result) : result}); return true;
      }
      throw fail(405,'Method not allowed.');
    } catch (error) {
      if(url.pathname==='/api/enquiries'&&(!error.status||error.status>=500||error.status===429))
        console.error(JSON.stringify({at:new Date().toISOString(),event:'enquiry_failed',status:error.status||500}));
      reply(res,error.status ?? 500,{error:error.status ? error.message : 'The request could not be saved. Please try again.'});
    }
    return true;
  }
  return async (req,res,url) => {
    try { return await handle(req,res,url); }
    finally {
      if (shared) {
        state.database = database;
        state.runtime = Object.fromEntries(Object.entries({sessions,attempts,submissions,challengeAttempts,challenges}).map(([name,entries]) => [name,[...entries]]));
      }
    }
  };
}
