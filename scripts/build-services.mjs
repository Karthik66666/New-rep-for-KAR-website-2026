import {readFileSync, writeFileSync} from 'node:fs';
const dir=new URL('../dist/',import.meta.url);
const save=(name,text)=>writeFileSync(new URL(name,dir),text);
const base='https://karinternationalinfotech.com/';
const org={'@type':'Organization','@id':base+'#company',name:'KAR International Infotech',url:base,logo:base+'kar-logo.png',telephone:'+917010580406',email:'karinternationalinfotech@gmail.com',areaServed:'Tamil Nadu, India'};
const services=[
 ['website-development','Website development','Websites that turn interest into enquiries.',
 'Give visitors a clear path from the service they need to a call, a booking or a purchase. We build mobile-friendly business websites and online stores for teams across Tamil Nadu.',
 ['Business websites','Organise your services, locations and customer questions into pages people can navigate on a phone.'],
 ['Editable content','Choose a content management system when your team needs to update services, images or articles regularly.'],
 ['Online stores','Group products into collections, connect checkout and test order notifications before launch.'],
 'Share your page list, any current website and the action you want visitors to take.'],
 ['custom-software','Custom software','One place for the work your team repeats.',
 'We build software around how your team handles orders, stock, billing and customer follow-ups. Start with the process that costs you the most time.',
 ['Sales and CRM','Route incoming enquiries, assign the next action and see which quotations need a follow-up.'],
 ['Stock and billing','Track purchases and sales against available stock. Define who can adjust a quantity or approve a return.'],
 ['ERP and HRMS','Connect departments through shared records, permission levels and reports for daily decisions.'],
 'Describe one recent transaction from start to finish. Include who approved it and where delays occurred.'],
 ['mobile-apps','Mobile application','A shorter path from tap to task.',
 'We design Android and iOS apps around a specific customer or staff task, from booking an appointment to tracking a delivery.',
 ['Prototype','Map the shortest route through the main task and review the screens before committing to development.'],
 ['App and backend','Connect accounts, notifications, payments and the admin tools your team needs to run the service.'],
 ['Release planning','Test on different screen sizes and weak connections. Agree on store submission, support and future updates.'],
 'Tell us who will use the app, which devices they use and the three actions they need most.'],
 ['digital-marketing','Digital marketing','Find out which enquiries become customers.',
 'Connect local search, social content and paid campaigns to your sales follow-up. Measure what happens after someone clicks.',
 ['Local search','Review how your services and locations appear in search, then prioritise missing pages and business profile updates.'],
 ['Social content','Plan posts and short videos around real buying questions, product demonstrations and relevant offers.'],
 ['Campaign measurement','Track enquiries through to qualified conversations and closed projects. Keep ad spend separate from service fees.'],
 'Share your location, ideal customer, monthly budget and what makes an enquiry worth following up.']
];
const packages=[
 ['Business website','14,900','Up to 5 pages','Responsive layout','Enquiry form and WhatsApp link','Page titles and descriptions'],
 ['Editable website','24,900','Up to 8 pages','CMS for page and blog updates','Enquiry form and WhatsApp link','One online editor walkthrough'],
 ['Online store','44,900','Up to 20 simple products','Catalogue, cart and checkout','One payment gateway integration','One test order and store walkthrough']
];
const pages=services.map(s=>s[0]+'.html');
const menu=services.map(([slug,title])=>`<a href="/${slug}.html">${title}</a>`).join('');
const quote=(slug,text='Request a quote')=>`<a class="cta" href="/?brief=${slug}#contact">${text} ↗</a>`;
const home=readFileSync(new URL('index.html',dir),'utf8');
const voice='<div id="client-testimonials" aria-label="Client testimonials" role="region" hidden></div><script defer src="/voices.js"></script>';
const meta=(title,desc,url,schema)=>`<meta property="og:type" content="website">
<meta property="og:title" content="${title}"><meta property="og:description" content="${desc}">
<meta property="og:url" content="${url}"><meta property="og:image" content="${base}kar-logo.png">
<meta name="twitter:card" content="summary"><script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org',...schema})}</script>`;
function page(slug,title,desc,body,schema){
 const url=base+slug+'.html';
 save(slug+'.html',`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | KAR International Infotech</title>
<meta name="description" content="${desc}"><link rel="canonical" href="${url}">
<link rel="icon" href="/kar-favicon.png"><link rel="stylesheet" href="/details.css">
${meta(title,desc,url,schema)}</head><body>
<header><a class="brand" href="/"><img src="/kar-logo-264.png" alt="KAR International Infotech" width="74" height="74"></a><a href="/#works">Our work</a><a href="tel:+917010580406">Call KAR ↗</a></header>
<main>${body}
<section class="contact"><h2>Talk to our team.</h2><p>Serving Kovilpatti, Coimbatore, Chennai and businesses across Tamil Nadu.</p>
<div class="actions"><a href="https://wa.me/917010580406?text=${encodeURIComponent('Hello KAR, I would like to discuss '+title+'.')}">WhatsApp ↗</a><a href="tel:+917010580406">+91 70105 80406</a><a href="mailto:karinternationalinfotech@gmail.com">Email KAR</a></div></section></main>
<footer><nav>${menu}<a href="/offers.html">Website packages</a><a href="/">Home</a></nav></footer></body></html>`);
}
services.forEach(([slug,title,h1,desc,...rest],i)=>{
 const prep=rest.pop();
 page(slug,title+' in Tamil Nadu',desc,`<section class="intro"><small>0${i+1} / ${title}</small><h1>${h1}</h1><p>${desc}</p><div class="actions">${quote(slug)}<a href="/#works">Explore our work →</a></div></section>
 <section><h2>What we can build together</h2><div class="grid">${rest.map(([label,copy],j)=>`<article><small>0${j+1}</small><h3>${label}</h3><p>${copy}</p></article>`).join('')}</div></section>
 <section class="brief"><h2>What to send us</h2><p>${prep}</p>${quote(slug,'Start a conversation')}</section>`,{'@type':'Service',name:title,description:desc,provider:org,areaServed:'Tamil Nadu, India',url:base+slug+'.html'});
});
page('offers','Website packages for Tamil Nadu businesses','Compare a five-page business site, an editable CMS website and an online store. Ask KAR for a written project quote.',`
<section class="intro"><small>Website packages / Tamil Nadu</small><h1>What should your website do first?</h1><p>Bring in enquiries, let your team publish updates or take orders online. Choose a starting point and tell us what you need.</p><div class="actions"><a class="cta" href="#plans">Compare packages ↓</a><a href="https://wa.me/917010580406">Ask on WhatsApp ↗</a></div></section>
<section id="plans"><div id="season" hidden><h2>Year-end &amp; New Year offers</h2><p>Book by 10 January 2027, 11:59 pm IST. Each package includes one design revision and a mobile usability review. Your booking is confirmed after we agree on scope, timing and payment in writing.</p>
<div class="grid">${packages.map(([name,price,...items],i)=>`<article><h3>${name}</h3><small>Starting at</small><strong>₹${price}</strong><ul>${items.map(item=>'<li>'+item+'</li>').join('')}</ul>${quote('plan-'+(i+1),'Enquire')}</article>`).join('')}</div>
<p class="fine">One-time development fees in INR. Applicable GST, hosting, domain, paid tools and gateway charges are extra. You supply the final text, images and product details. Extra features and integrations are quoted separately.</p></div>
<div id="regular"><h2>Ask for current pricing</h2><p>Tell us which pages, products and integrations you need for a written estimate.</p>${quote('website-development')}</div></section>
<section id="offer-testimonials" hidden>${voice}</section><script defer src="/season.js"></script>`,{'@type':'WebPage',name:'Website packages',publisher:org});
const tags=meta('KAR International Infotech','Website development, business software, mobile apps and digital marketing in Tamil Nadu.',base,org);
const nav=`<nav class="service-directory" aria-label="Service pages">${menu}<a href="/plan.html">Cost calculator</a><a href="/offers.html">Website packages ↗</a></nav>`;
save('index.html',home.replace(/<!-- kar-meta -->[\s\S]*?<!-- end-meta -->/,'').replace('</head>','<!-- kar-meta -->'+tags+'<!-- end-meta --></head>').replace(/<nav class="service-directory".*?<\/nav>/,'').replace('<section class="business section-pad" id="products">',nav+'<section class="business section-pad" id="products">'));
save('robots.txt','User-agent: *\nAllow: /\nDisallow: /api/admin/\nSitemap: '+base+'sitemap.xml\n');
save('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+['',...pages,'offers.html'].map(path=>'<url><loc>'+base+path+'</loc></url>').join('\n')+'\n</urlset>\n');


await import('./build-hub.mjs');
