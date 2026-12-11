"""Assemble three seeded Luna synthetic logs into one Excel-valid, multi-sheet book and independently total the active log."""
from collections import defaultdict
from datetime import date
from decimal import Decimal
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZIP_DEFLATED
import json, shutil, sys, re

out, *inputs = map(Path, sys.argv[1:])
if len(inputs)!=3: raise SystemExit('Pass the output and three XLSX files from scripts/workbook/make-workbook.mjs.')
with ZipFile(inputs[0]) as book, ZipFile(out,'w',ZIP_DEFLATED,compresslevel=1) as dest:
    shared=book.read('xl/sharedStrings.xml')
    for name in book.namelist():
        if name not in ('xl/workbook.xml','xl/_rels/workbook.xml.rels','[Content_Types].xml'):
            with book.open(name) as src, dest.open(name,'w') as dst: shutil.copyfileobj(src,dst)
            continue
        content=book.read(name)
        for i in (4,5):
            if name=='xl/workbook.xml':
                end=b'</sheets>'; line=f'<sheet name="Archive {i-3}" sheetId="{i}" state="hidden" r:id="rId{i+4}"/>'
            elif name.endswith('.rels'):
                end=b'</Relationships>'; line=f'<Relationship Id="rId{i+4}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>'
            else:
                end=b'</Types>';line=f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            content=content.replace(end,line.encode()+end)
        dest.writestr(name,content)
    for i,path in enumerate(inputs[1:],4):
        with ZipFile(path) as other,other.open('xl/worksheets/sheet1.xml') as src,dest.open(f'xl/worksheets/sheet{i}.xml','w') as dst:
            assert other.read('xl/sharedStrings.xml')==shared
            shutil.copyfileobj(src,dst)
ns='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
strings=[''.join(si.itertext()) for si in ET.fromstring(shared)]
epoch=date(1899,12,30)
start,end=[(d-epoch).days for d in (date(2026,11,30),date(2026,12,6))]
lines=defaultdict(Decimal); shifts=defaultdict(Decimal); matched=skipped=rows=formulas=errors=0
with ZipFile(out) as book,book.open('xl/worksheets/sheet1.xml') as src:
    for _,r in ET.iterparse(src,events=('end',)):
        if r.tag!=ns+'row':continue
        if int(r.attrib['r'])<=3:r.clear();continue
        rows+=1
        cells={re.sub(r'[0-9]+','',c.attrib['r']):c for c in r}
        formulas+=sum(c.find(ns+'f') is not None for c in r)
        errors+=sum(c.get('t')=='e' for c in r)
        if start<=int(cells['A'].findtext(ns+'v'))<=end:
            matched+=1;c=cells.get('F')
            if c is None or c.get('t','n')!='n' or c.findtext(ns+'v') is None:skipped+=1
            else:
                line,shift=[strings[int(cells[k].findtext(ns+'v'))] for k in ('C','B')]
                value=Decimal(c.findtext(ns+'v'));lines[line]+=value;shifts[line+'|'+shift]+=value
        r.clear()
expected=dict(bytes=out.stat().st_size,rows=rows,formulas=formulas,errors=errors,matched=matched,skipped=skipped,total=float(sum(lines.values())),lines={k:float(v) for k,v in lines.items()},shifts={k:float(v) for k,v in shifts.items()})
out.with_suffix('.json').write_text(json.dumps(expected));print(json.dumps(expected),flush=True)
