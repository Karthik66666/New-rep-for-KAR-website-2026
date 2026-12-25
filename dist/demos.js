(() => {
'use strict';
const $=id=>document.getElementById(id);
const cash=n=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2});
const desk=$('controls');
const demos={
 sales:['Sales CRM','Missed follow-ups','Who is calling the buyer back?','A bakery asked for a ₹24,000 quote yesterday. Assign the lead, schedule the callback and record the outcome.',['Add your sales stages and escalation rules.'],sales],
 stock:['Retail & inventory','Stock shortages','Can you fulfil an order for 15 lamps?','The shop has 12 lamps and the warehouse has 8. Try the sale, then move enough stock to fulfil it without buying more.',['Connect checkout, branch transfers and purchase orders.'],stock],
 clinic:['Appointments','Double bookings','Two requests. One appointment slot.','Another visitor already has the 10:00 slot. Try to reserve it, find an opening and move the new booking if plans change.',['Set up separate calendars for each practitioner.'],clinic],
 billing:['Billing','Unpaid invoices','How much is still due?','A ₹48,000 invoice is overdue. An advance of ₹12,000 was received. Record another payment and prepare a reminder for the exact balance.',['Bring invoices, receipts and outstanding amounts together.'],billing],
 projects:['Project delivery','Delayed approvals','Will an extra feature delay launch?','A ten-day website project has four days of design and six of development. Compare a new request with the original delivery date.',['Define approval steps, change costs and delivery dates.'],projects],
 ads:['Digital marketing','Ad spend','Which campaign deserves more budget?','Compare cheap enquiries with higher conversion rates. Adjust the budget and sales assumptions to see the effect on contribution.',['Track qualified leads, closed sales and campaign costs.'],ads]
};
let active,log=[];
function node(parent,tag,text,cls){
 const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;parent.append(e);return e;
}
function numbers(...items){
 $('numbers').replaceChildren();
 for(const [label,value] of items){const card=node($('numbers'),'div');node(card,'span',label);node(card,'b',value)}
}
function row(){return node(desk,'div',undefined,'control-row')}
function line(text){return node(desk,'p',text,'detail')}
function button(parent,text,fn,light=false){
 const e=node(parent,'button',text,light?'secondary':'primary');e.onclick=fn;return e
}
function field(parent,title,options,initial,max=999,min=1){
 const label=node(parent,'label',title),el=node(label,options?'select':'input');
 if(options)for(const item of options)el.add(new Option(item,item));
 else{el.type='number';el.min=min;el.max=max;el.step=1}
 el.value=initial;return el
}
function valid(...inputs){return inputs.every(input=>{input.required=true;return input.reportValidity()})}
function report(message,tip,update=true){
 $('feedback').textContent=message;$('lesson').textContent=tip;
 if(update){log.unshift(message);log=log.slice(0,3)}
 $('history').replaceChildren();for(const item of log.slice(1))node($('history'),'li',item);
}
function sales(){
 let amount=0,owner='',time='',stage='New';
 const info=line('Bakery · Website enquiry · Yesterday');
 const r=row(),rep=field(r,'Assign to',['Sales executive 1','Sales executive 2'],'Sales executive 1'),slot=field(r,'Callback',['Today at 11 am','Today at 3 pm','Tomorrow at 10 am'],'Today at 3 pm');
 const controls=row();
 function draw(){numbers(['Lead stage',stage],['Quoted',cash(24000)],['Won sales',cash(amount)]);info.textContent='Bakery · '+(owner?owner+' · '+time:'Unassigned · Waiting since yesterday')}
 const assign=button(controls,'Schedule callback',()=>{owner=rep.value;time=slot.value;stage='Scheduled';draw();report(owner+' · '+time,'After the call, record whether the buyer asked for a proposal.')});
 const proposal=button(controls,'Send sample quote',()=>{
 if(!owner)return report('No callback owner yet.','Choose a salesperson and schedule the callback.');
 stage='Proposal';assign.disabled=rep.disabled=slot.disabled=proposal.disabled=true;draw();report('₹24,000 proposal prepared in this demo.','Record the decision. A proposal alone does not count as a sale.')
 },true);
 const reason=field(row(),'If lost, select a reason',['Budget','Timing','Competitor'],'Budget');
 const end=row();
 for(const outcome of ['Won','Lost'])button(end,'Mark '+outcome.toLowerCase(),()=>{
 if(stage!=='Proposal')return report('A proposal is still needed.','Schedule the callback and prepare the quote first.');
 stage=outcome;amount=outcome==='Won'?24000:0;for(const b of end.children)b.disabled=true;reason.disabled=true;draw();
 report(amount?'Deal won · ₹24,000 added to sales.':'Lost · '+reason.value,amount?'Create a project and agree the first payment milestone.':'Review lost reasons before changing your pricing or follow-up schedule.')
 },outcome==='Lost');
 draw();report('One enquiry has no owner.','Give the buyer a specific callback time.',false);
}
function stock(){
 let shop=12,warehouse=8,sold=0;
 const info=line('Desk lamp · ₹850 per unit');
 const r=row(),qty=field(r,'Units to sell',null,15),move=field(r,'Units to transfer',null,3);
 function draw(){
 numbers(['Shop',shop+' units'],['Warehouse',warehouse+' units'],['Sales',cash(sold*850)]);
 info.textContent='Desk lamp · ₹850 each · '+(shop<=5?'Low stock · Reorder '+(12-shop)+' to reach 12':shop+warehouse+' total units');
 }
 const a=row();
 button(a,'Sell',()=>{
 if(!valid(qty))return;const n=+qty.value;
 if(n>shop){move.value=Math.min(warehouse,n-shop)||1;return report('Sale blocked · short by '+(n-shop)+' units.',n<=shop+warehouse?'Transfer '+(n-shop)+' from the warehouse, then retry the sale.':'Even a full transfer cannot cover this order. Reduce the quantity or reorder first.')}
 shop-=n;sold+=n;draw();report('Sold '+n+' lamps for '+cash(n*850)+'.',shop<=5?'The shop is below its reorder threshold. Replenish to 12 units or process a return.':'Stock and revenue now reflect the same sale.')
 });
 button(a,'Transfer to shop',()=>{
 if(!valid(move))return;const n=+move.value;
 if(n>warehouse)return report('Transfer blocked.','Only '+warehouse+' units remain in the warehouse.');
 shop+=n;warehouse-=n;draw();report('Moved '+n+' units to the shop.','Transfers do not increase sales. Try the order again.')
 },true);
 button(a,'Return one',()=>{
 if(!sold)return report('No previous sale to refund.','Complete a sale first.');
 sold--;shop++;draw();report('One lamp returned · ₹850 refunded.','The returned lamp is back in stock and sales are reduced.')
 },true);
 draw();report('The order exceeds shop stock.','Try selling 15 units. Follow the shortage warning to resolve it.',false);
}
function clinic(){
 const slots=['10:00','10:30','11:00','11:30','12:00','12:30'],busy=['10:00','11:00','12:00'];let booking='';
 const schedule=node(desk,'div',undefined,'slots');
 const select=field(row(),'Preferred time · IST',slots,'10:00');
 function draw(){
 numbers(['Booked',3+Number(!!booking)],['Open',3-Number(!!booking)],['Your slot',booking||'None']);
 schedule.replaceChildren();
 for(const s of slots){const taken=busy.includes(s);node(schedule,'div',s+' · '+(taken?'Taken':booking===s?'Yours':'Open'),taken?'taken':booking===s?'mine':'open')}
 }
 const r=row();
 button(r,'Book / reschedule',()=>{
 const t=select.value;
 if(busy.includes(t)){
 const next=slots.find(s=>s>t&&!busy.includes(s)&&s!==booking)||slots.find(s=>!busy.includes(s)&&s!==booking);
 select.value=next;return report(t+' is already booked.','We selected '+next+' instead. Confirm to reserve it. Your existing booking is unchanged.')}
 const was=booking;booking=t;draw();
 report('Reserved '+t+'–'+(t.endsWith('30')?(Number(t.slice(0,2))+1)+':00':t.slice(0,2)+':30')+' IST.',was&&was!==t?'Your previous slot at '+was+' is available again.':'Select a different time to reschedule, or cancel to release the slot.')
 });
 button(r,'Cancel booking',()=>{const t=booking;booking='';draw();report(t?t+' released.':'No booking to cancel.','Other visitors’ bookings are unchanged.')},true);
 draw();report('10:00 is already taken.','Try that time to see the next available appointment.',false);
}
function billing(){
 let paid=12000;
 const info=line('Invoice #104 · Seven days overdue');
 const payment=field(row(),'Payment received (₹)',null,20000,999999);
 const r=row(),preview=node(desk,'p','','preview');preview.hidden=true;
 function draw(){
 numbers(['Invoiced',cash(48000)],['Received',cash(paid)],['Balance',cash(48000-paid)]);
 info.textContent='Invoice #104 · '+(paid===48000?'Paid in full':'Seven days overdue');preview.hidden=true;payment.disabled=paid===48000;
 }
 const apply=button(r,'Record payment',()=>{
 if(!valid(payment))return;const n=+payment.value;
 if(n>48000-paid)return report('Payment exceeds the balance.','Check the receipt. The maximum is '+cash(48000-paid)+'.');
 paid+=n;draw();payment.value=48000-paid||'';apply.disabled=paid===48000;
 report('Receipt recorded · '+cash(n),paid===48000?'Balance cleared. Further reminders are suppressed.':'Preview an updated reminder, or record the remaining balance.')
 });
 button(r,'Preview reminder',()=>{preview.hidden=false;preview.textContent=paid===48000?'Paid in full. No reminder needed.':'Hello, we received '+cash(paid)+' toward invoice #104. The outstanding balance is '+cash(48000-paid)+'. Could you confirm the payment date?';report(paid===48000?'Reminder blocked.':'Reminder prepared.','Preview only. No message has been sent.')},true);
 draw();report('₹36,000 remains unpaid.','Try a partial payment and preview the updated reminder.',false);
}
function projects(){
 const r=row(),delay=field(r,'Days waiting for approval',null,2,30,0),extra=field(r,'Requested change',['No extra work','Add reports · 2 days','Add checkout · 4 days'],'Add reports · 2 days');
 const timeline=node(desk,'div',undefined,'timeline'),caption=line('');
 function calc(approve){
 if(!valid(delay))return;
 const wait=+delay.value,days=extra.selectedIndex*2,added=approve?days:0;
 numbers(['Original','10 days'],['Revised',10+wait+added+' days'],['Extra cost',cash(added*3500)]);
 timeline.replaceChildren();
 for(const [name,value] of [['Design',4],['Wait',wait],['Build',6],['Change',added]])if(value){const part=node(timeline,'div',name+' '+value+'d');part.style.flexGrow=value}
 caption.textContent='Sample rate · ₹3,500 per additional development day. Waiting affects dates only.';
 report('Delivery on working day '+(10+wait+added)+'.',approve&&days?'Record written approval for '+cash(days*3500)+' and the revised date before starting.':days?'Defer the change to keep '+days+' development days out of this release.':'Agree on an approval deadline to avoid delays.',false)
 }
 const a=row();button(a,'Include change',()=>calc(true));button(a,'Defer change',()=>calc(false),true);delay.onchange=extra.onchange=()=>calc(false);calc(false);
}
function ads(){
 const r=row(),budget=field(r,'Budget per channel (₹)',null,10000,1000000,500),margin=field(r,'Contribution per sale (₹)',null,3000,1000000);
 const r2=row(),a=field(r2,'Social · close rate (%)',null,2,100,0),b=field(r2,'Search · close rate (%)',null,10,100,0);
 const results=node(desk,'div',undefined,'comparison');
 function run(){
 if(!valid(budget,margin,a,b))return;
 const cost=+budget.value;results.replaceChildren();
 const nets=[a,b].map((field,i)=>{
 const leads=Math.floor(cost/(i?250:100)),wins=leads*Number(field.value)/100,net=wins*Number(margin.value)-cost;
 const box=node(results,'div');node(box,'b',(i?'Search · ₹250':'Social · ₹100')+' per enquiry');node(box,'div',leads+' leads · '+Number(wins.toFixed(2))+' expected sales');node(box,'b',cash(net)+' after ads');return net;
 });
 numbers(['Total spend',cash(cost*2)],['Break-even sales',Math.ceil(cost/+margin.value)+' each'],['Combined net',cash(nets[0]+nets[1])]);
 report(nets[0]===nets[1]?'Both channels tie.':(nets[0]>nets[1]?'Social':'Search')+' leads by '+cash(Math.abs(nets[0]-nets[1]))+'.',Math.max(...nets)<=0?'Neither channel covers ad spend with these assumptions. Test the offer before increasing spend.':'Compare contribution after ad spend, even when a lead costs more. Fractional expected sales are estimates.',false)
 }
 button(row(),'Compare campaigns',run);line('Illustration only. Contribution is the amount left per sale before advertising and fixed costs.');run();
}
function show(id){
 active=id;const [label,topic,title,goal,custom,build]=demos[id];
 log=[];desk.replaceChildren();$('history').replaceChildren();$('category').textContent=label;$('problem').textContent=title;$('goal').textContent=goal;$('custom').textContent=custom[0];
 $('discuss').href='/?brief='+(id==='ads'?'digital-marketing':'custom-software')+'&demo='+id+'#contact';
 for(const b of $('situations').children)b.setAttribute('aria-pressed',String(b.dataset.key===id));
 $('example').hidden=false;build()
}
for(const [id,[label,topic]] of Object.entries(demos)){
 const b=button($('situations'),topic,()=>{history.replaceState(null,'','#'+id);show(id)});b.dataset.key=id;
}
$('restart').onclick=()=>show(active);
function open(){const id=location.hash.slice(1);show(Object.hasOwn(demos,id)?id:'sales')}
window.addEventListener('hashchange',open);open();
})();
