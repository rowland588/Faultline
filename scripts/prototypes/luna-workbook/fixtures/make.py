from openpyxl import Workbook
from datetime import date
from pathlib import Path
root = Path(__file__).parent
first = [
    (1,'A','Days','Label change',42),(2,'A','Nights','Film splice',28),
    (3,'B','Days','Feed jam',20),(4,'B','Nights','Changeover',15),
]
next_week = [(8,'A','Days','Label change',22),(8,'A','Nights','Film splice',13),
             (9,'B','Days','Feed jam',32),(10,'B','Nights','Changeover',18)]
for name,rows in [('connected',first+next_week),('revised',first+next_week+[(11,'B','Nights','Conveyor stop',45)]),('other-site',[(1,'Z','Days','Test stop',900)])]:
    book=Workbook()
    sheet=book.active
    sheet.title='Stop log'
    sheet.append(['Date','Line','Shift','Reason','Minutes'])
    for day,line,shift,reason,minutes in rows:
        sheet.append([date(2026,12,day),'Line '+line,shift,reason,minutes])
    book.save(root/(name+'.xlsx'))
