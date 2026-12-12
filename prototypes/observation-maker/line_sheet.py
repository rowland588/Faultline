from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.colors import HexColor,white
import xlsxwriter
import argparse
parser=argparse.ArgumentParser(description='Generate the Line X clipboard sheet and matching calculation workbook.')
parser.add_argument('output_directory', type=Path)
root=parser.parse_args().output_directory
root.mkdir(exist_ok=True, parents=True)
pdf=root/'Line-X-Speed-and-Waste.pdf';book=root/'Line-X-Speed-and-Waste.xlsx'
c=Canvas(str(pdf), pagesize=landscape(A4));W,H=landscape(A4)
c.setTitle('Line X | Speed and waste observation sheet')
ink='#163638';teal='#116B62';grey='#586965'
def txt(x,y,t,size=10,b=False,color=ink):
 c.setFillColor(HexColor(color));c.setFont('Helvetica-Bold' if b else 'Helvetica',size);c.drawString(x,y,t)
def line(x,y,x2,y2):
 c.setStrokeColor(HexColor('#9EADA7'));c.setLineWidth(.55);c.line(x,y,x2,y2)
txt(30,H-31,'LUNA   /   FLOOR STUDY',11,True,teal);txt(30,H-63,'Line X   |   Speed and waste',27,True)
txt(30,H-84,'Question: within the same product and pack size, is a higher running speed associated with a higher percentage of waste?',11)
for x,lab,w in [(30,'Date',110),(156,'Shift',84),(263,'Product / SKU and pack size',235),(521,'Observer',124),(668,'Sheet no.',115)]:
 txt(x,H-113,lab,9,True);line(x,H-136,x+w,H-136)
txt(30,H-159,'Waste stream included',9,True);line(157,H-160,360,H-160);txt(380,H-159,'Speed unit and source',9,True);line(507,H-160,810,H-160)
txt(30,H-182,'Use one row per steady run. Use the actual average speed while running. Weigh input and discarded material for the same material window.',9)
cols=[(31,['Run']),(76,['Speed window','from - to']),(67,['Waste seen','clock time']),(122,['Actual running speed','unit declared above']),(100,['Material input','kg']),(100,['Discarded waste','kg']),(80,['Waste rate','%']),(205,['Conditions / interruption','Record changes, start-up or rework'])]
y=H-198;x=30
c.setFillColor(HexColor(ink));c.rect(x,y-34,sum(a for a,_ in cols),34,fill=1,stroke=0)
for w,labels in cols:
 for j,t in enumerate(labels):txt(x+5,y-13-12*j,t,8,j==0,'#FFFFFF')
 x+=w
top=y-34;rows=8;rowh=30
for i in range(rows):
 y0=top-(i+1)*rowh
 if i%2==1:c.setFillColor(HexColor('#F2F5F0'));c.rect(30,y0,781,rowh,fill=1,stroke=0)
 txt(38,y0+10,str(i+1),10);line(30,y0,811,y0)
x=30
for w,_ in cols:line(x,top,x,top-rows*rowh);x+=w
line(x,top,x,top-rows*rowh)
y=top-rows*rowh-20
txt(30,y,'Waste rate = 100 x discarded kg / input kg. Example only: 1.8 kg out of 120 kg = 1.50%.',10,True)
txt(30,y-17,'Count material once. If it is reworked, only count the portion finally discarded. Mark runs with carryover or an unmatched material window.',9)
txt(30,y-33,'Use a new sheet when product, pack size or waste definition changes. Missing readings stay blank. A measured zero is valid.',9)
c.showPage()
txt(30,H-44,'Speed and waste | Plot your readings',23,True)
txt(30,H-69,'Use the same clock times and spacing for both time plots. Record when waste was collected and the material window it came from.',10)
def grid(x,y,w,h,label,axis):
 txt(x,y+h+8,label,11,True)
 for n in range(9):line(x+w*n/8,y,x+w*n/8,y+h)
 for n in range(5):line(x,y+h*n/4,x+w,y+h*n/4)
 txt(x,y-24,axis,9)
grid(52,345,390,116,'Actual speed (unit __________)','Time of speed observation')
grid(52,142,390,116,'Discarded waste (% of input)','Time of waste observation (same scale)')
grid(494,250,294,211,'Waste (%) against actual speed','Actual speed (one point per matched material window)')
txt(35,70,'What changed first? __________________________   What else changed? _________________________',11)
txt(35,47,'Consider the travel time to waste collection. Compare like-for-like runs before testing a cause.',10)
c.showPage();c.save()
wb=xlsxwriter.Workbook(str(book));guide=wb.add_worksheet('Review');data=wb.add_worksheet('Runs')
def fmt(**kw):return wb.add_format(kw)
title=fmt(bold=True,font_size=20,font_color=ink);head=fmt(bold=True,font_color='#FFFFFF',bg_color=ink,text_wrap=True,valign='vcenter',border=1)
sub=fmt(bold=True,font_size=12,font_color=teal);wrap=fmt(text_wrap=True,valign='vcenter');inp=fmt(font_color=teal,bottom=1,bottom_color='#D1DED9')
num=fmt(num_format='0.00',font_color=teal);pct=fmt(num_format='0.00%');out=fmt(num_format='0.000',bold=True,font_size=15);green=fmt(bg_color='#F0F5ED');nb=fmt(num_format='0')
guide.set_column('A:A',27);guide.set_column('B:B',26);guide.set_column('C:H',11);guide.hide_gridlines(2)
guide.merge_range('A1:H2','Line study  |  Speed and waste',title);guide.merge_range('A4:H4','One analysis for one comparable group of runs',sub)
guide.merge_range('A5:H6','Enter the paper readings in Runs. Enter real Excel timestamps for the two Time plots. Use one copy per line, SKU, pack size and waste definition. Rows marked Exclude stay on record and are left out of the chart and correlation.',wrap)
guide.write('E8','Line',sub);guide.merge_range('F8:H8','',inp);guide.write('A8','Product / pack size',sub);guide.merge_range('B8:D8','',inp);guide.write('A9','Waste stream',sub);guide.merge_range('B9:D9','',inp)
guide.write('A10','Running speed unit',sub);guide.merge_range('B10:D10','',inp)
guide.write('A11','Comparable runs',sub);guide.write_formula('B11','=COUNT(Runs!K5:K204)',nb,0)
guide.write('A12','Overall waste rate',sub);guide.write_formula('B12','=IFERROR(SUMIF(Runs!J5:J204,"Used",Runs!G5:G204)/SUMIF(Runs!J5:J204,"Used",Runs!F5:F204),"")',pct,'')
guide.write('A13','Pearson correlation (r)',sub)
# Matched helpers use text for excluded observations so CORREL ignores the same rows in both columns.
guide.write_formula('B13','=IF(B11<3,"",IFERROR(CORREL(Runs!K5:K204,Runs!L5:L204),""))',out,'')
guide.merge_range('A15:H16','r is descriptive. A positive value means faster runs tended to have a higher waste percentage in these observations. A blank means fewer than three valid pairs or no variation. Several comparable runs at different speeds give a more useful test.',wrap)
guide.merge_range('A17:H18','Review the individual points, interruptions and changeovers before acting. A correlation alone cannot show that speed caused waste.',wrap)
data.hide_gridlines(2);data.freeze_panes(4,2);data.merge_range('A1:N2','Line study  |  Run observations',title)
headers=['Run','Speed window end (date/time)','Waste observed (date/time)','Matched material window / shift','Actual running speed (unit on Review)','Material input (kg)','Discarded waste (kg)','Conditions / reason','Use?','Row check','Paired speed','Paired waste %','Chart speed','Chart waste %']
for j,h in enumerate(headers):data.write(3,j,h,head)
for i,w in enumerate([8,24,24,28,23,16,16,42,12,27,15,15,11,11]):data.set_column(i,i,w)
data.set_row(3,36);data.autofilter('A4:J204')
stamp=fmt(num_format='dd mmm yyyy hh:mm',font_color=teal)
for r in range(5,205):
 data.write_number(r-1,0,r-4); data.write_blank(r-1,1,None,stamp);data.write_blank(r-1,2,None,stamp);data.write_blank(r-1,3,None,inp)
 for j in range(4,7):data.write_blank(r-1,j,None,num)
 data.write_blank(r-1,7,None,inp);data.write_blank(r-1,8,None,inp)
 status=f'=IF(COUNTA(B{r}:I{r})=0,"",IF(I{r}="Exclude","Excluded",IF(I{r}<>"Include","Choose Include / Exclude",IF(COUNT(E{r}:G{r})<>3,"Missing numeric reading",IF(OR(E{r}<=0,F{r}<=0,G{r}<0,G{r}>F{r}),"Check reading","Used")))))'
 data.write_formula(r-1,9,status,None,'')
 data.write_formula(r-1,10,f'=IF(J{r}="Used",E{r},"")',num,'');data.write_formula(r-1,11,f'=IF(J{r}="Used",G{r}/F{r},"")',pct,'')
 for j,source in [(12,'K'),(13,'L')]:data.write_formula(r-1,j,f'=IF(J{r}="Used",{source}{r},NA())',None,'#N/A')
 for j,clock in [(14,'B'),(15,'C')]:
  data.write_formula(r-1,j,f'=IF(AND(J{r}="Used",ISNUMBER({clock}{r}),{clock}{r}>0),{clock}{r},NA())',stamp,'#N/A')
  data.write_formula(r-1,j+2,f'=IF(ISNUMBER({chr(65+j)}{r}),{chr(65+j)}{r},"")',stamp,'')
data.set_column('O:R',None,None,{'hidden':True})
data.set_column('M:N',None,None,{'hidden':True});data.data_validation('I5:I204',{'validate':'list','source':['Include','Exclude']})
c2=wb.add_chart({'type':'scatter','subtype':'straight_with_markers'});c2.add_series({'name':'Recorded runs','categories':'=Runs!$M$5:$M$204','values':'=Runs!$N$5:$N$204','line':{'none':True},'marker':{'type':'circle','size':6,'border':{'color':teal},'fill':{'color':teal}}})
c2.show_hidden_data();c2.set_title({'name':'Running speed vs waste percentage'});c2.set_x_axis({'name':'Actual running speed (unit on Review)'});c2.set_y_axis({'name':'Discarded waste (% of input)','num_format':'0.0%','min':0});c2.set_legend({'none':True});c2.set_size({'width':725,'height':365});guide.insert_chart('A20',c2)
timeline=wb.add_worksheet('Time plots');timeline.hide_gridlines(2);timeline.set_column('A:H',13)
timeline.merge_range('A1:H2','When did the change appear?',title)
timeline.merge_range('A3:H5','Use the actual speed-window end and waste collection date/time in Runs. Both charts share the clock scale. Match the waste to the material window before comparing speed with waste. A missing timestamp leaves that observation off its time plot.',wrap)
# Invisible series shares both x extents, so the two charts align even with a collection delay.
for idx,(name,clock,measure,axis,color) in enumerate([
 ('Running speed over time','O','M','Actual speed (declared unit)',teal),
 ('Waste percentage over time','P','N','Discarded waste (% of input)','#94582D')]):
 chart=wb.add_chart({'type':'scatter'})
 chart.add_series({'name':name,'categories':f'=Runs!${clock}$5:${clock}$204','values':f'=Runs!${measure}$5:${measure}$204','marker':{'type':'circle','size':5,'fill':{'color':color},'border':{'color':color}},'line':{'none':True}})
 chart.add_series({'categories':"='Time plots'!$J$2:$J$3",'values':"='Time plots'!$K$2:$K$3",'marker':{'type':'none'},'line':{'none':True}})
 chart.show_hidden_data();chart.set_title({'name':name});chart.set_legend({'none':True});chart.set_size({'width':760,'height':290})
 chart.set_x_axis({'name':'Observation time','num_format':'dd mmm hh:mm'})
 chart.set_y_axis({'name':axis,**({'num_format':'0.0%'} if idx else {})})
 chart.set_plotarea({'layout':{'x':0.13,'y':0.15,'width':0.79,'height':0.59}})
 timeline.insert_chart('A'+str(7+idx*16),chart)
for row,fn in [(2,'MIN'),(3,'MAX')]:
 timeline.write_formula(f'J{row}',f'=IF(COUNT(Runs!Q5:R204),{fn}(Runs!Q5:R204),NA())',stamp,'#N/A')
 timeline.write_number(f'K{row}',0)
timeline.set_column('J:K',None,None,{'hidden':True});timeline.set_landscape();timeline.fit_to_pages(1,1);timeline.print_area('A1:H38')
guide.set_landscape();guide.fit_to_pages(1,1);guide.print_area('A1:H39');guide.activate();wb.close()
print(pdf.name,book.name)
