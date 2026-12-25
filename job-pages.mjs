import {readFile} from 'node:fs/promises';
const base='https://karinternationalinfotech.com/';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const pathFor=job=>'jobs/'+encodeURIComponent(job.id);
export async function careerPage(req,res,path,jobs){
  const active=jobs.filter(j=>j.status==='published' && !j.archived);
  const send=(status,type,body)=>{
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-cache'});
    res.end(req.method==='HEAD'?undefined:body);
    return true;
  };
  if(path==='/sitemap.xml'){
    const sitemap=await readFile(new URL('./dist/sitemap.xml',import.meta.url),'utf8');
    const entries=active.map(j=>'<url><loc>'+esc(base+pathFor(j))+'</loc></url>').join('\n');
    return send(200,'application/xml',sitemap.replace('</urlset>',entries+'\n</urlset>'));
  }
  const j=active.find(job=>'/'+pathFor(job)===path);
  if(!j)return send(404,'text/plain','This position is unavailable.');
  const home=await readFile(new URL('./dist/index.html',import.meta.url),'utf8');
  const dialog=home.match(/<dialog id="application-dialog"[\s\S]*?<\/dialog>/)?.[0] || '';
  const url=base+pathFor(j);
  const cities=['Kovilpatti','Coimbatore','Chennai'].filter(city=>(j.location+' '+j.description).toLowerCase().includes(city.toLowerCase()));
  const schema={'@context':'https://schema.org','@type':'JobPosting',title:j.title,
    datePosted:j.createdAt,description:'<p>'+esc(j.description).replaceAll('\n','<br>')+'</p>',
    hiringOrganization:{'@type':'Organization',name:'KAR International Infotech',sameAs:base,logo:base+'kar-logo.png'},url};
  if(j.nature==='Remote' && /tamil nadu/i.test(j.location)){
    schema.jobLocationType='TELECOMMUTE';
    schema.applicantLocationRequirements={'@type':'State',name:'Tamil Nadu',containedInPlace:{'@type':'Country',name:'India'}};
  }else if(j.nature!=='Remote' && cities.length){
    schema.jobLocation=cities.map(city=>({'@type':'Place',address:{'@type':'PostalAddress',addressLocality:city,addressRegion:'Tamil Nadu',addressCountry:'IN'}}));
  }
  if(/^full[ -]?time$/i.test(j.type))schema.employmentType='FULL_TIME';
  if(/^internship/i.test(j.type))schema.employmentType='INTERN';
  const data=j.createdAt && (schema.jobLocation||schema.jobLocationType)?'<script type="application/ld+json">'+JSON.stringify(schema).replaceAll('<','\\u003c')+'</script>':'';
  return send(200,'text/html',`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(j.title)} | KAR International Infotech</title>
<link rel="canonical" href="${esc(url)}"><link rel="icon" href="/kar-favicon.png"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/appearance.css"><link rel="stylesheet" href="/content.css"><link rel="stylesheet" href="/directory.css"><link rel="stylesheet" href="/join.css"><script src="/preferences.js"></script><script defer src="/cards.js"></script>
<meta name="description" content="${esc([j.title,j.nature,j.location,'Apply at KAR International Infotech'].filter(Boolean).join(' · '))}">${data}<script defer src="/forms.js"></script><script defer src="/join.js"></script></head>
<body class="join"><header class="join-head"><a href="/" aria-label="KAR home"><img src="/kar-logo-264.png" alt="KAR International Infotech" width="74" height="74"></a><a href="/careers">All openings</a><a href="/careers#freelance">Freelance programme</a><button data-theme-toggle>Theme</button><button data-effects-toggle>Effects</button></header>
<main data-role="${esc(j.id)}"><section class="join-intro"><small>Careers / ${esc(j.nature)}</small><h1>${esc(j.title)}</h1><p>${esc([j.location,j.type].filter(Boolean).join(' · '))}</p>
<a class="join-action" data-apply href="/?apply=${encodeURIComponent(j.id)}#careers">Apply for this role ↗</a></section>
<section class="role"><h2>About the role</h2><p>${esc(j.description)}</p><a class="join-action" data-apply href="/?apply=${encodeURIComponent(j.id)}#careers">Apply for this role ↗</a></section></main>${dialog}<footer class="kar-base"><nav class="kar-directory" aria-label="Footer navigation"><div><h2>Company</h2><a href="/">Home</a><a href="/#about">About KAR</a><a href="/#approach">Our approach</a><a href="/#works">Our work</a><a href="/careers">Careers</a><a href="/#contact">Contact us</a></div>
<div><h2>Services</h2><a href="/#services">All services</a><a href="/website-development.html">Website development</a><a href="/custom-software.html">Custom software</a><a href="/mobile-apps.html">Mobile apps</a><a href="/digital-marketing.html">Digital marketing</a><a href="/#products">Products</a></div>
<div><h2>Resources</h2><a href="/offers.html">Website packages</a><a href="/plan.html">Cost calculator</a><a href="/?consult=1#contact">Request a consultation</a><a href="/demos.html">Try our demos</a><a href="/guides.html">Knowledge centre</a><a href="/KAR-Buyers-Guide.pdf" download>Buyer’s guide (PDF)</a><a href="/KAR-Company-Profile.pdf" download>Company profile (PDF)</a></div>
<div><h2>Policies</h2><a href="/policies.html">All policies</a><a href="/policies.html#terms">Terms and conditions</a><a href="/policies.html#privacy">Privacy policy</a><a href="/policies.html#refunds">Refund and cancellation policy</a><a href="/policies.html#maintenance">Website maintenance policy</a><a href="/policies.html#changes">Change request and additional billing policy</a><a href="/policies.html#delivery">Project delivery and payment policy</a></div>
</nav><div class="kar-access"><a href="/portal.html">Client login</a><a href="/admin">Team login</a><a href="#">Back to top ↑</a></div></footer></body></html>`);
}
