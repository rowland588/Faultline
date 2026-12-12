"""Build the field study workbook. Luna substitutes the approved labels at download."""
import sys
import xlsxwriter

book = xlsxwriter.Workbook(sys.argv[1])
review = book.add_worksheet('Analysis')
data = book.add_worksheet('Readings')
ink = '#153A43'
teal = '#00796B'
heading = book.add_format(dict(bold=True, bg_color='#E1F3F0', font_color=ink, text_wrap=True, valign='vcenter'))
banner = book.add_format(dict(bold=True, font_color=ink, font_size=18))
time_format = book.add_format(dict(num_format='dd mmm hh:mm', font_color=teal))
wrap = book.add_format(dict(text_wrap=True, valign='vcenter'))
for page in (review, data):
    page.hide_gridlines(2)
    page.set_landscape()
    page.fit_to_pages(1, 1)
review.set_column('A:H', 13)
review.merge_range('A1:H2', 'FIELD_TITLE', banner)
review.merge_range('A3:H4', 'FIELD_METHOD', wrap)
review.merge_range('A5:B5', 'Comparable pairs', heading)
review.write_formula('C5', '=COUNT(Readings!G5:G204)', None, 0)
review.merge_range('D5:E5', 'Pearson r', heading)
review.write_formula('F5', '=IF(C5<3,"",IFERROR(CORREL(Readings!G5:G204,Readings!H5:H204),""))', book.add_format({'num_format':'0.000'}), '')
review.merge_range('A6:H7', 'Only matched numeric pairs marked Include are compared. A blank r means fewer than three pairs or no variation. Check the pattern and changes in conditions before testing a cause.', wrap)
data.merge_range('A1:F2','FIELD_TITLE',banner)
data.merge_range('A3:F3','Enter Excel date and time values. Keep one unit per measure. Use the same row for the same material or observation.', wrap)
data.set_row(2, 32)
data.set_row(3, 54)
data.freeze_panes(4, 1)
data.set_column('A:B', 20, time_format)
data.set_column('C:D', 23)
data.set_column('E:E', 30)
data.set_column('F:F', 14)
data.set_column('G:N', None, None, {'hidden': True})
data.set_column('O:Q', 22)
for col, label in enumerate(['First reading at', 'Second reading at', 'FIELD_FACTOR', 'FIELD_RESPONSE', 'Conditions / exceptions', 'Use?']):
    data.write_string(3, col, label, heading)
for col in range(3):
    data.write_string(3, 14+col, 'FIELD_EXTRA'+str(col), heading)
data.data_validation('F5:F204', {'validate':'list','source':['Include','Exclude']})
for row in range(5,205):
    for i, (value, clock) in enumerate([('C','A'),('D','B')]):
        data.write_formula(row-1,6+i,f'=IF(AND(F{row}="Include",COUNT(C{row}:D{row})=2),{value}{row},"")',None,'')
        data.write_formula(row-1,8+i,f'=IF(ISNUMBER(G{row}),{value}{row},NA())',None,'#N/A')
        data.write_formula(row-1,10+i,f'=IF(AND(ISNUMBER(G{row}),ISNUMBER({clock}{row}),{clock}{row}>0),{clock}{row},NA())',None,'#N/A')
        data.write_formula(row-1,12+i,f'=IFERROR({chr(75+i)}{row},"")',None,'')
for row,fn in [(2,'MIN'),(3,'MAX')]:
    review.write_formula(f'J{row}',f'=IF(COUNT(Readings!M5:N204),{fn}(Readings!M5:N204),NA())',time_format,'#N/A')
    review.write_number(f'K{row}',0)
review.set_column('J:K',None,None,{'hidden':True})
for i,(title,x,y,label) in enumerate([('FIELD_FACTOR','K','I','Time'),('FIELD_RESPONSE','L','J','Time'),('FIELD_RELATION','I','J','FIELD_FACTOR')]):
    chart = book.add_chart({'type':'scatter'})
    color = teal if i != 1 else '#B25529'
    chart.add_series({'categories': f'=Readings!${x}$5:${x}$204','values':f'=Readings!${y}$5:${y}$204','line':{'none':True},'marker':{'type':'circle','size':5,'fill':{'color':color},'border':{'color':color}}})
    if i < 2:
        chart.add_series({'categories':'=Analysis!$J$2:$J$3','values':'=Analysis!$K$2:$K$3','marker':{'type':'none'},'line':{'none':True}})
    chart.set_x_axis({'name': label, **({'num_format':'dd mmm hh:mm'} if i < 2 else {})})
    chart.set_y_axis({'name': 'FIELD_RESPONSE'} if i == 2 else {})
    chart.set_title({'name':title,'name_font':{'size':12}})
    chart.set_plotarea({'layout':{'x':0.14,'y':0.18,'width':0.80,'height':0.51}})
    chart.show_hidden_data()
    chart.set_legend({'none':True})
    chart.set_size({'width':740,'height':270})
    review.insert_chart('A'+str(9+15*i),chart)
book.close()
