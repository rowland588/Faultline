"""Generate fictional manufacturing deliveries. All quantities, names and IDs are synthetic."""
import argparse
from datetime import datetime, timedelta
from pathlib import Path
import random
import tempfile
import xlsxwriter


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('out', type=Path)
    ap.add_argument('--seed', type=int, required=True)
    ap.add_argument('--days', type=int, default=240)
    ap.add_argument('--start-day',type=int,default=0,help='Operating day offset for a subsequent delivery')
    ap.add_argument('--dense',action='store_true',help='96 traceable short postings per order; exercises the device-only size boundary')
    args = ap.parse_args()
    if not 1 <= args.days <= 366:
        ap.error('--days must be 1..366')
    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    rng = random.Random(args.seed)
    physical = random.Random(args.seed + 101)
    columns = {}
    books = []
    sheets = {}

    def delivery(filename, tabs):
        book = xlsxwriter.Workbook(out / filename, {'constant_memory': True, 'tmpdir': tempfile.gettempdir()})
        books.append(book)
        date = book.add_format({'num_format': 'yyyy-mm-dd'})
        for name, fields in tabs:
            sheet = book.add_worksheet(name)
            sheet.freeze_panes(1, 3)
            sheet.set_column(0, len(fields)-1, 17)
            layout=list(range(len(fields)))
            if args.seed % 2 == 0:
                physical.shuffle(layout)
            columns[name]=layout
            sheet.write_row(0, 0, [fields[i] for i in layout])
            sheets[name] = [sheet, 1, date]

    def add(tab, *values):
        sheet, row, date = sheets[tab]
        for col, index in enumerate(columns[tab]):
            value=values[index]
            if isinstance(value, datetime):
                sheet.write_datetime(row, col, value, date)
            elif value is not None:
                sheet.write(row, col, value)
        sheets[tab][1] += 1

    trace_fields=['Scanner event ID','Pallet SSCC'] if args.dense else []
    common = ['Site', 'Day', 'Line', 'Shift', 'Order']
    delivery('Factory ledger.xlsx', [
        ('Production postings', common + ['Transaction', 'State', 'SKU', 'Good units', 'Reject units', 'Lot']+trace_fields),
        ('Material issues', common + ['Posting', 'Input kg', 'Return kg']),
        ('Item master', ['SKU','Nominal grams','Standard seconds per unit']),
        ('Instructions', ['Field','Meaning']),
        ('Old summary', ['Export','Archived count'])])
    delivery('MRP release.xlsx', [('Order releases', common + ['Revision','State','SKU','Planned units'])])
    delivery('OEE historian.xlsx', [
        ('Shift clock', common + ['Scheduled min','Planned shutdown min','Running min','Ideal seconds','Total units','Good units']),
        ('Event detail', common + ['Event','Parent event','Duration','Lost time','Category'])])
    delivery('QA checkweigher.xlsx', [('Sample readings',common + ['Sample','SKU','Nominal grams','Measured grams','Inspection'])])
    delivery('Waste movements.xlsx', [('Waste tickets',common + ['Ticket','Reason','Weight','UOM','State'])])
    for i in range(29):
        add('Item master', f'SKU-{i:03}', 250+(i%5)*100, 2+(i%7)/10)
    for row in [('State','Production postings marked Posted contribute signed quantities. Void entries are retained for audit.'),
                ('Revision','Use the Current release once per order. Older releases are historical.'),
                ('OEE','Use planned operating time = scheduled less planned shutdown. Ideal seconds describes one unit.'),
                ('Event detail','Duration is elapsed clock minutes. Lost time is charged minutes. Child events overlap their parent.'),
                ('Waste','Physically weighed material; approved tickets only. UOM is on each ticket.'),
                ('Giveaway','Positive overfill in accepted samples. The sample file supplies no population weights.'),
                ('Day','Operating day. Lines are local to a site. Night belongs to the operating day.'),
                ('Old summary','Retired illustration; not current transactional data.')]:
        add('Instructions', *row)
    add('Old summary','Prior year - obsolete',99999999)
    sheets['Old summary'][0].hide()
    for d in range(args.start_day,args.start_day+args.days):
        day=datetime(2025,1,1)+timedelta(days=d)
        for site in ['Alder','Birch']:
            for line_index in range(1,7):
                line=f'Line {line_index:02}'
                for shift in ('Early','Late','Night'):
                    order=f'{site[0]}-{d:03}-{line_index}-{shift[0]}'
                    common_values=[site,day,line,shift,order]
                    sku_no=rng.randrange(29)
                    sku=f'SKU-{sku_no:03}'
                    nominal=250+(sku_no%5)*100
                    plan=rng.randint(7000,9600)
                    if rng.randrange(5)==0:
                        add('Order releases',*common_values,1,'Superseded',sku,plan+rng.randint(50,300))
                    add('Order releases',*common_values,2,'Current',sku,plan)
                    total_good=total_reject=0
                    postings=96 if args.dense else 18
                    for post in range(postings):
                        good=rng.randint(350,550)*18//postings; reject=rng.randrange(18)*18//postings
                        trace=[f'{physical.getrandbits(128):032x}',f'00981{physical.randrange(10**13):013}'] if args.dense else []
                        key=order+f'-P{post:02}'
                        add('Production postings',*common_values,key,'Posted',sku,good,reject,order+'-L',*trace)
                        if post==6 and rng.randrange(11)==0:
                            add('Production postings',*common_values,key+'-VOID','Void',sku,good,reject,order+'-L',*trace)
                        if post==10 and rng.randrange(15)==0:
                            add('Production postings',*common_values,key+'-REV','Posted',sku,-good,-reject,order+'-L',*trace)
                        else:
                            total_good+=good; total_reject+=reject
                    for issue in range(3):
                        add('Material issues',*common_values,order+f'-I{issue}',rng.randint(900,1400),rng.randint(0,35))
                    shutdown=rng.choice([0,15,30]); run=480-shutdown-rng.randint(35,95)
                    add('Shift clock',*common_values,480,shutdown,run,2+(sku_no%7)/10,total_good+total_reject,total_good)
                    for ev in range(rng.randrange(3,9)):
                        eid=order+f'-E{ev}'
                        charged=rng.randrange(1,15); elapsed=charged+rng.randrange(6)
                        add('Event detail',*common_values,eid,'',elapsed,charged,rng.choice(['Seal','Feed','Film','Changeover']))
                        if ev==1:
                            add('Event detail',*common_values,eid+'a',eid,elapsed//2,0,'Inspection')
                    for sample in range(24):
                        measured=nominal+rng.randint(-6,17)
                        valid='Test' if sample==0 and d%9==0 else 'Accepted'
                        if sample==7 and d%13==0:
                            measured=None
                        add('Sample readings',*common_values,order+f'-Q{sample:02}',sku,nominal,measured,valid)
                    for ticket in range(4):
                        unit=rng.choice(['g','kg']); weight=rng.randint(20,9000)
                        add('Waste tickets',*common_values,order+f'-W{ticket}',rng.choice(['Film','Trim','Spill']),
                            weight if unit=='g' else weight/1000,unit,'Voided' if ticket==1 and d%7==0 else 'Approved')
    # A broken cached formula exists in the obsolete report; it does not invalidate the raw data.
    sheets['Old summary'][0].write_formula(2,1,'=1/0',None,'#DIV/0!')
    for book in books:
        book.close()
    print('seed',args.seed,'rows', {k:v[1]-1 for k,v in sheets.items()},flush=True)


if __name__ == '__main__':
    main()
