import {readFileSync,writeFileSync} from 'node:fs';
const dir=new URL('../dist/',import.meta.url);
const read=name=>readFileSync(new URL(name,dir),'utf8');
const save=(name,text)=>writeFileSync(new URL(name,dir),text);
const home='https://karinternationalinfotech.com/';
const services=['website-development','custom-software','mobile-apps','digital-marketing'];
const links='<a href="/plan.html">Cost calculator</a><a href="/?consult=1#contact">Request a consultation</a><a href="/demos.html">Try our demos</a><a href="/guides.html">Knowledge centre</a><a href="/KAR-Buyers-Guide.pdf" download>Free buyer’s guide (PDF)</a><a href="/KAR-Company-Profile.pdf" download>Company profile (PDF)</a><a href="/policies.html">Policies</a>';
const quick='<nav class="quick-kar" aria-label="Quick contact"><a href="tel:+917010580406">Call KAR</a><a href="https://wa.me/917010580406">WhatsApp</a></nav>';
const footer='<footer><nav>'+links+'<a href="/">Home</a></nav></footer>'+quick;
function page(slug,title,desc,body,script=''){
 const url=home+slug+'.html';
 save(slug+'.html',`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | KAR International Infotech</title><link rel="canonical" href="${url}"><meta name="description" content="${desc}">
<link rel="icon" href="/kar-favicon.png"><link rel="stylesheet" href="/details.css"><link rel="stylesheet" href="/hub.css">${slug==='demos'?'<link rel="stylesheet" href="/demos.css">':''}${script?'<script defer src="/'+script+'.js"></script>':''}<script defer src="/signals.js"></script></head>
<body><header><a class="brand" href="/"><img src="/kar-logo-264.png" alt="KAR International Infotech" width="74" height="74"></a><a href="/offers.html">Packages</a><a href="/?consult=1#contact">Consultation ↗</a></header>
<main><section class="hub-head"><small>KAR International Infotech  /  Tamil Nadu</small><h1>${title}</h1><p>${desc}</p></section>${body}</main>${footer}</body></html>`);
}
import policies from './project-policies.mjs';
const toc=rows=>'<nav class="toc">'+rows.map(([id,name],i)=>`<a href="#${id}">0${i+1} / ${name}</a>`).join('')+'</nav>';
const articles=rows=>toc(rows)+rows.map(([id,title,sections],i)=>`<section id="${id}" class="reading"><small>0${i+1}</small><h2>${title}</h2>${sections.map(([q,a])=>'<h3>'+q+'</h3><p>'+a+'</p>').join('')}<a href="#top">Back to top ↑</a></section>`).join('');
page('policies','Website and project policies','Updated 21 December 2026. Your accepted project agreement governs project-specific commitments, subject to applicable law. These guidelines do not change existing contracts or limit mandatory rights.',`<p>For requests or grievances, email <a href="mailto:karinternationalinfotech@gmail.com">karinternationalinfotech@gmail.com</a> or call <a href="tel:+917010580406">+91 70105 80406</a>.</p>`+articles(policies));
const guides=[
 ['choose','Website, CMS or store?',[
 ['Start with the customer’s last step','If a visitor should call or ask for a quote, start with a business site. Give each key service a page with a relevant example, a price guide where possible and a clear way to reach you.'],
 ['Decide who will update it','If a staff member changes a catalogue or writes articles every week, plan an editable site. Ask for a demo of the exact edit they will make and agree on who maintains plugins and backups.'],
 ['Choose a store for transactions','If visitors pay online, list product variants, tax treatment, shipping areas and returns. Test a successful order, a failed payment and a cancellation before launch.']]],
 ['brief','How to brief a developer',[
 ['Describe one real workflow','Instead of asking for an ERP, write down what happens from a new order to dispatch. Note who approves a discount and what happens when stock is unavailable.'],
 ['Define a test for each feature','For a booking system, try this acceptance test. Two customers request the same slot. Only one confirmation should be possible and the team should see the outstanding request.'],
 ['Ask for comparable quotes','Separate essential launch features from later upgrades. Compare design revisions, migration, support, hosting, source code handover and third-party fees alongside the quoted price.']]],
 ['follow-up','What to do after sending a quotation',[
 ['Agree on the next conversation','Ask who approves the project and when they plan to decide. Record the date and the customer’s main concern with the quotation.'],
 ['Make the follow-up useful','Try asking whether a smaller first release would help meet their deadline. Show the cost and timing difference between the minimum useful version and the full scope.'],
 ['Review the pipeline weekly','Count qualified enquiries, proposals and wins separately. If you sent 12 proposals and won 3, the proposal win rate is 25%. Compare similar periods and record why the others paused.']]]
];
page('guides','Knowledge centre','Practical guides for teams buying technology, planning a launch and following up with customers.','<p><a class="cta" href="/KAR-Buyers-Guide.pdf" download>Download our free buyer’s guide (PDF)</a></p>'+articles(guides)+'<section><a class="cta" href="/plan.html">Estimate your project ↗</a></section>');
page('demos','Solve a business problem','Choose a situation and try the controls. All figures are fictional. Nothing is sent, charged or booked.',`
<div id="lab">
<nav id="situations" aria-label="Business problem"></nav>
<div id="example" hidden>
<div class="scenario"><div><small id="category"></small><h2 id="problem"></h2><p id="goal"></p></div><button id="restart">Start over ↻</button></div>
<div class="workspace"><div class="desk"><div id="numbers"></div><div id="controls"></div></div>
<aside><small>Decision log</small><div id="feedback" role="status"></div><ol id="history"></ol><div id="lesson"></div></aside></div>
<div class="next"><div><small>Make it yours</small><h3 id="custom"></h3></div><a class="cta" id="discuss" href="/?brief=custom-software#contact">Discuss this solution ↗</a></div>
</div><noscript>Enable JavaScript to try the interactive examples.</noscript></div>`,'demos');
page('plan','Project cost calculator','Choose your requirements to see the starting price before GST. You can request a written quotation without making a payment.',`
<section class="split"><form class="tool" id="plan">
<label>Project type<select id="kind"><option value="website-development">Business website</option><option value="store">Online store</option><option value="custom-software">Custom software</option><option value="mobile-apps">Mobile application</option><option value="digital-marketing">Digital marketing</option></select></label>
<label id="amount"><span id="unit-label">Number of pages</span><input id="qty" type="number" min="1" max="100000" step="1" required value="5"></label>
<label id="cms-field"><input id="cms" type="checkbox"> My team needs to edit pages</label>
<label id="extra-field"><input id="extra" type="checkbox"> Custom workflow or integration beyond the package</label>
<button type="reset">Reset choices</button></form>
<div class="estimate"><small>Your estimate</small><output id="price" aria-live="polite"></output><p id="scope"></p><a class="cta" id="request" href="/?brief=website-development#contact">Request a written quote ↗</a><p><a href="/offers.html">View inclusions and exclusions</a></p></div></section>
<section><h2>What changes the price?</h2><p>Content creation, third-party licences, domain, hosting, advanced integrations and applicable GST are separate. The final fee and schedule depend on written scope approval.</p><a href="/?consult=1#contact">Request a 30-minute consultation ↗</a></section>`,'plan');
const faqs=[
 [['Can I edit the site myself?','Choose the editable website package for a CMS and an online walkthrough.'],['Can I take online payments?','The store package includes one gateway integration. Merchant approval and transaction charges are separate.']],
 [['Can we start with just one process?','Yes. Start with one workflow such as enquiry follow-up, then plan the next module around the same records.'],['What do you need for a migration estimate?','Share the record count, field names and a sample with personal details removed.']],
 [['Should we launch on Android or iOS first?','Start with the devices your customers already use. If both matter, compare a shared codebase with separate platform builds.'],['What should I include in the brief?','List the core screens, login method, integrations and any offline requirements.']],
 [['Is advertising spend included?','We separate platform spend from management fees in the proposal.'],['How do we measure results?','Agree on a qualified enquiry, then compare the number of enquiries, proposals and closed deals by source.']]
];
for(const [i,slug] of [...services,'offers'].entries()){
 const name=slug+'.html';
 let html=read(name).replace('</head>','<link rel="stylesheet" href="/hub.css"><script defer src="/signals.js"></script></head>');
 const faq=i<4?'<section class="faq"><h2>Common questions</h2>'+faqs[i].map(([q,a])=>'<details><summary>'+q+'</summary><p>'+a+'</p></details>').join('')+'</section>':'';
 html=html.replace('<section class="contact">',faq+'<section class="contact">').replace('</nav></footer>',links+'</nav></footer>'+quick);
 save(name,html);
}
const sitemap=read('sitemap.xml').replace('</urlset>',['plan','guides','demos','policies'].map(slug=>'<url><loc>'+home+slug+'.html</loc></url>').join('\n')+'\n</urlset>');
save('sitemap.xml',sitemap);
