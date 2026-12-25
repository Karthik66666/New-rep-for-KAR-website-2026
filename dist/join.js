(() => {
 const $=s=>document.querySelector(s);
 const role=$('main').dataset.role;
 const read=async()=>{
   const res=await fetch('/api/content',{cache:'no-store'});
   if(!res.ok)throw Error();
   const {jobs}=await res.json();
   if(!Array.isArray(jobs))throw Error();
   return jobs;
 };
 if(role){
   for(const link of document.querySelectorAll('[data-apply]')) link.addEventListener('click',async e=>{
     if(!window.karForms||!$('#application-dialog')||e.ctrlKey||e.metaKey)return;
     e.preventDefault();
     try{
       const job=(await read()).find(j=>j.id===role);
       if(job)window.karForms.openApplication(job);
       else location.assign('/careers#openings');
     }catch{location.assign(link.href)}
   });
   return;
 }
 const filters=['department','level','mode','kind'];
 const area=title=>/sales|business development|\bBDE\b/i.test(title)?'Sales':/developer|engineer|tester|software/i.test(title)?'Engineering':/design/i.test(title)?'Design':/marketing|SEO/i.test(title)?'Marketing':'Other';
 const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el};
 const extract=(s,key)=>s.match(new RegExp('(?:^|\\n)\\s*(?:'+key+')\\s*[:•-]\\s*([^\\n]+)','i'))?.[1]?.trim();
 let rows=[];
 function draw(){
   const shown=rows.filter(j=>filters.every(k=>{
     const val=$('#'+k).value;
     return !val||j[k]===val||(k==='level'&&j.level==='any');
   }));
   $('#results').textContent=shown.length?shown.length+(shown.length===1?' opening':' openings'):rows.length?'No matches. Try another filter.':'No open roles right now. You can still share a freelance portfolio.';
   $('#positions').replaceChildren(...shown.map(j=>{
     const item=node('article',''),link=node('a','View details →');
     link.href='/jobs/'+encodeURIComponent(j.id);
     link.setAttribute('aria-label','View details for '+j.title);
     const pay=extract(j.description,'Compensation|Salary|Stipend(?: and opportunities)?');
     const exp=extract(j.description,'Experience')?.split(/[.]\s/)[0]||(Number(j.experienceMin)>0?j.experienceMin+'+ years':j.level==='fresher'?'Freshers welcome':'');
     item.append(node('small',[j.mode,j.type||j.kind].filter(Boolean).join(' / ')),node('h3',j.title),node('p',[j.location,exp].filter(Boolean).join(' · ')));
     if(pay)item.append(node('p',pay));
     item.append(link);
     return item;
   }));
 }
 for(const k of filters)$('#'+k).addEventListener('change',draw);
 read().then(jobs=>{
   rows=jobs.map(j=>({...j,department:area(j.title),mode:j.nature,kind:/intern/i.test(j.title+' '+j.type)?'Internship':'Job',level:Number(j.experienceMin)>0?'experienced':j.candidateLevel||'any'}));
   for(const k of ['department','mode'])for(const val of new Set(rows.map(j=>j[k]).filter(Boolean)))$('#'+k).add(new Option(val,val));
   draw();
   if(location.hash==='#freelance')$('#freelance').scrollIntoView();
 }).catch(()=>{$('#results').textContent='Unable to load openings. Refresh the page to try again.'});
})();
