"""Build KAR's public guide from the project root with ReportLab."""
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from reportlab.lib.colors import HexColor
c=Canvas("dist/KAR-Buyers-Guide.pdf",pagesize=(420,612))
c.setTitle("Choosing a digital solution | KAR International Infotech")
c.setAuthor("KAR International Infotech")
ink='#151e2c'; muted='#415069'; rust='#a93b09'; orange='#ff965e'; white='#ffffff'; paper='#fffaf3'
home='https://karinternationalinfotech.com/'
def box(x,y,w,h,col):
 c.setFillColor(HexColor(col));c.rect(x,y,w,h,stroke=0,fill=1)
def txt(x,y,s,size=13,col=ink,b=True):
 font='Helvetica-Bold' if b else 'Helvetica'
 assert x+c.stringWidth(s,font,size)<=403,s
 c.setFillColor(HexColor(col));c.setFont(font,size);c.drawString(x,y,s)
def para(y,s,x=30,w=358,size=13,col=muted):
 for line in simpleSplit(s,'Helvetica',size,w):
  txt(x,y,line,size,col,False);y-=size*1.32
 return y
def start(n,topic,heading):
 c.bookmarkPage(str(n));c.addOutlineEntry(topic,str(n))
 box(0,0,420,612,paper)
 box(30,572,18,4,rust);txt(56,570,'KAR INTERNATIONAL INFOTECH',10)
 txt(351,570,'0%d / 05'%n,10,rust)
 txt(30,529,topic.upper(),11,rust);txt(30,491,heading,25)
def link(x,y,w,s,path):
 box(x,y,w,38,ink);txt(x+12,y+14,s,12,white)
 c.linkURL(home+path if ':' not in path else path,(x,y,x+w,y+38),relative=0)
def rows(data,y=449,step=89):
 for i,(title,detail) in enumerate(data):
  box(30,y+17,360,1,'#ded9d0');txt(30,y,'0%d'%(i+1),11,rust);txt(60,y,title,15)
  end=para(y-20,detail,60,326,12.5)
  assert end>y-step+3,(title,end)
  y-=step
def finish(label,path):
 link(30,24,360,label,path);c.showPage()
box(0,0,420,612,ink);box(30,515,66,66,white);c.drawImage('dist/kar-logo-264.png',31,516,64,64,mask='auto')
txt(111,552,'KAR INTERNATIONAL',15,white);txt(111,532,'INFOTECH',15,white)
txt(30,469,'A BUYER’S GUIDE   /   TAMIL NADU, INDIA',11,orange)
txt(30,411,'What should you',36,white);txt(30,370,'build first?',36,white)
para(324,'A website can bring in enquiries. A sales tool can help your team act on them. Which problem is costing you more today?',size=16,col=white)
box(30,219,360,2,orange)
para(192,'KAR International Infotech builds websites, apps and business software. We also help teams reach customers through digital marketing.',size=14,col=white)
txt(30,101,'Founded in 2023 by Revathi T.',13,orange)
txt(30,80,'Managing Director and CEO   /   Karthikeyan T.',12,white,False)
txt(30,59,'Kovilpatti   /   Coimbatore   /   Chennai',12,white)
txt(30,32,'karinternationalinfotech.com',12,orange)
c.linkURL(home,(30,25,389,61));c.showPage()
start(2,'Services','Start with one goal')
rows([
('Help customers find you','A service website can answer common questions and collect enquiries. Add local search or paid campaigns when you can track which leads become sales.'),
('Take orders online','Start with a catalogue if buyers need a quote. For fixed prices, consider a store with checkout, payment integration and order updates.'),
('Make repeat tasks easier','A mobile app may suit field staff who update orders daily. For occasional bookings, try a mobile-friendly web form first.'),
('Connect or train your team','Custom software can link approvals, reports and existing tools. For colleges, ask about hands-on technology training and learning platforms.')])
finish('Compare our services   /   Open website','#services')
start(3,'Products and modules','Choose by the bottleneck')
rows([
('Leads go cold   /   CRM','Give each enquiry an owner, a quotation stage and a follow-up date. Ask to see the list of leads due today.'),
('Stock errors   /   Billing and inventory','Record sales and payments, update stock by outlet and flag items for reorder. Test a return as well as a sale.'),
('Slow approvals   /   HRMS and ERP','HRMS brings attendance, leave and payroll together. ERP connects work across departments, such as purchasing and accounts.'),
('Specialist needs   /   Banking software','Discuss permissions, transaction records and audit reports. Security and regulatory requirements need a separate review before scope is agreed.')],step=85)
para(105,'Modules depend on your agreed scope. Our six demos use fictional business data.',size=12)
finish('Try six business demos','demos.html')
start(4,'Project workflow','Know what to expect')
rows([
('Discuss the problem','Tell us who does the work and where it slows down. Use a fictional example. Leave out passwords, customer records and payment details.'),
('Agree on a written scope','Compare deliverables, exclusions, taxes, recurring costs, dates and payment milestones. Name the person who can approve changes.'),
('Review a working example','Check one real task with sample data. For example, sell two units from twelve. Does stock fall to ten? What happens if a user tries to sell thirteen?'),
('Test, launch and hand over','Check the agreed features together. Confirm who holds each account, what files you receive, when support ends and how to request changes.')])
finish('Read our six website and project policies','policies.html')
start(5,'Before you buy','Ask for a clear quote')
rows([
('What will the first version cost?','Ask for the smallest useful version and a fuller option. Compare the first-year total, including hosting, subscriptions, support and any ad spend.'),
('How will we know it works?','Agree on a test for each essential feature. Ask which issues count as corrections and what a new request would cost.'),
('Who has access after launch?','Confirm domain access, data export, source files, licences and renewal responsibilities in writing.')],step=89)
box(0,0,420,212,ink);txt(30,181,'Plan a 30-minute conversation',20,white)
para(154,'Monday to Saturday, 10 am to 6 pm IST. Choose a time online and wait for our team to confirm.',size=13,col=white)
box(30,69,173,38,orange);txt(42,83,'Request a consultation',12)
c.linkURL(home+'?consult=1#contact',(30,69,203,107))
txt(223,83,'Estimate my project',13,white);c.linkURL(home+'plan.html',(213,69,390,107))
for y,s,u in [(44,'+91 70105 80406','tel:+917010580406'),(23,'karinternationalinfotech@gmail.com','mailto:karinternationalinfotech@gmail.com')]:
 txt(30,y,s,13,white,False);c.linkURL(u,(30,y-4,378,y+14))
c.showPage();c.save()
