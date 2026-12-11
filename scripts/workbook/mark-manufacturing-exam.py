"""Independent answer key. Read the finished Excel files and aggregate in SQLite."""
import argparse
import json
import sqlite3
from pathlib import Path
from openpyxl import load_workbook


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('directory',type=Path)
    ap.add_argument('output',type=Path)
    args=ap.parse_args()
    db=sqlite3.connect(':memory:')
    specs=[
        ('production','Factory ledger.xlsx','Production postings',"State='Posted'",['sum("Good units")','sum("Reject units")']),
        ('materials','Factory ledger.xlsx','Material issues','1',['sum("Input kg")','sum("Return kg")']),
        ('plan','MRP release.xlsx','Order releases',"State='Current'",['sum("Planned units")']),
        ('clock','OEE historian.xlsx','Shift clock','1',['sum("Scheduled min")','sum("Planned shutdown min")','sum("Running min")','sum("Total units")','sum("Good units")','sum("Ideal seconds"*"Total units")']),
        ('events','OEE historian.xlsx','Event detail','1',['sum(Duration)','sum("Lost time")']),
        ('quality','QA checkweigher.xlsx','Sample readings',"""Inspection='Accepted' AND "Measured grams">"Nominal grams" """,['sum("Measured grams"-"Nominal grams")','count(*)']),
        ('waste','Waste movements.xlsx','Waste tickets',"State='Approved'",['sum(CASE WHEN UOM=\'kg\' THEN 1000*Weight ELSE Weight END)']),
    ]
    groups={}
    totals={}
    counts={}
    for tab,filename,sheet,where,metrics in specs:
        wb=load_workbook(args.directory/filename,read_only=True,data_only=True)
        rows=wb[sheet].values
        cols=list(next(rows))
        db.execute('CREATE TABLE '+tab+' ('+','.join('"'+c+'"' for c in cols)+')')
        db.executemany('INSERT INTO '+tab+' VALUES ('+','.join('?' for _ in cols)+')',(
            tuple(v.isoformat()[:10] if hasattr(v,'isoformat') else v for v in row) for row in rows))
        wb.close()
        select=','.join(metrics)
        counts[tab]=db.execute('SELECT count(*) FROM '+tab).fetchone()[0]
        base=' FROM '+tab+' WHERE '+where
        groups[tab]={'|'.join(row[:4]):row[4:] for row in db.execute("SELECT Site,Line,Shift,substr(Day,1,7),"+select+base+' GROUP BY 1,2,3,4')}
        totals[tab]=db.execute('SELECT '+select+base).fetchone()
    sql="""WITH p AS (SELECT "Order" ord,sum("Good units") good FROM production WHERE State='Posted' GROUP BY 1)
       SELECT r.Site,r.Line,sum(p.good),sum(r."Planned units") FROM plan r JOIN p ON r."Order"=p.ord
       WHERE r.State='Current' GROUP BY 1,2 ORDER BY sum(r."Planned units")-sum(p.good) DESC,1,2"""
    ranked=list(db.execute(sql))
    current,unique=db.execute("""SELECT count(*),count(DISTINCT "Order") FROM plan WHERE State='Current'""").fetchone()
    assert current==unique and sum(row[2] for row in ranked)==totals['production'][0] and sum(row[3] for row in ranked)==totals['plan'][0]
    wb=load_workbook(args.directory/'Factory ledger.xlsx',read_only=True,data_only=True)
    master=wb['Item master'].values
    headings=list(next(master))
    db.execute('CREATE TABLE item(sku TEXT PRIMARY KEY,nominal REAL NOT NULL)')
    db.executemany('INSERT INTO item VALUES (?,?)',((r[headings.index('SKU')],r[headings.index('Nominal grams')]) for r in master))
    wb.close()
    assert db.execute("SELECT count(*) FROM production p LEFT JOIN item i ON p.SKU=i.sku WHERE i.sku IS NULL").fetchone()[0]==0
    good_kg=db.execute("""SELECT sum(p."Good units"*i.nominal)/1000.0 FROM production p JOIN item i ON p.SKU=i.sku WHERE p.State='Posted'""").fetchone()[0]
    net_input=totals['materials'][0]-totals['materials'][1]
    clock=totals['clock']
    # Weight good units at the ideal cycle time of their own row. Faster and slower
    # products can have different reject rates, so a global count yield distorts OEE.
    good_seconds=db.execute('SELECT sum("Ideal seconds"*"Good units") FROM clock').fetchone()[0]
    planned_seconds=(clock[0]-clock[1])*60
    basis={'postedNominalKg':good_kg,'nominalMaterialYieldPct':100*good_kg/net_input,'sitePlan':sum(r[3] for r in ranked),'siteActual':sum(r[2] for r in ranked),
      'rankedLines':ranked,'weightedOee':good_seconds/planned_seconds,'goodIdealSeconds':good_seconds,'plannedOperatingSeconds':planned_seconds,
      'sampleGiveawayKg':totals['quality'][0]/1000, 'approvedWasteKg':totals['waste'][0]/1000,
      'netMaterialIssuedKg':totals['materials'][0]-totals['materials'][1],
      'chargedMinutes':totals['events'][1],'elapsedEventMinutes':totals['events'][0]}
    args.output.write_text(json.dumps({'rows':counts,'groups':groups,'totals':totals,'basis':basis},separators=(',',':')))
    print('Scored rows',sum(counts.values()),'groups',sum(map(len,groups.values())),flush=True)


if __name__=='__main__':
    main()
