"""Loopback-only demonstration. Each tenant is a separate fictional project."""
import argparse, datetime as dt, json, shutil, sqlite3, subprocess, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('--state', type=Path, required=True)
parser.add_argument('--port', type=int, default=4327)
args = parser.parse_args()
state = args.state.resolve()
state.mkdir(parents=True, exist_ok=True)
clockfile = state/'clock.txt'
if not clockfile.exists(): clockfile.write_text('2026-12-13T17:00:00+00:00')
def now(): return dt.datetime.fromisoformat(clockfile.read_text().strip())
def period(at):
    day = at.astimezone(ZoneInfo('Europe/London')).date()
    monday = day - dt.timedelta(days=day.weekday())
    return {'start':str(monday-dt.timedelta(days=7)), 'end':str(monday-dt.timedelta(days=1))}
def engine(**inputs):
    run = subprocess.run(['node',str(ROOT/'engine.mjs')],input=json.dumps(inputs),capture_output=True,text=True,timeout=25,check=True)
    return json.loads(run.stdout)
db = sqlite3.connect(state/'projects.db', check_same_thread=False)
lock = threading.RLock()
db.execute('create table if not exists projects (id text primary key, data text not null)')
def load(site):
    record = db.execute('select data from projects where id=?',(site,)).fetchone()
    return json.loads(record[0]) if record else {'site':site,'source':None,'reply':'','result':None,'report':None,'guide':None,'dashboard':None,'schedule':None,'pending':False,'view':None,'runs':0}
def save(p):
    db.execute('insert or replace into projects values (?,?)',(p['site'],json.dumps(p)))
    db.commit()
def source(site): return state/(site+'.xlsx')
for site,filename in [('Juniper','connected'),('Alder','other-site')]:
    if not source(site).exists(): shutil.copyfile(ROOT/'fixtures'/(filename+'.xlsx'), source(site))
def dashboard(p,result,at):
    p['dashboard']={'id':p['site']+'-weekly','result':result,'checked':at.isoformat()}
def turn(p, data, at):
    words = str(data.get('words','')).strip().lower()
    cmd = data.get('cmd')
    if cmd in ('connect','local'):
        kind = 'connected' if cmd=='connect' else 'device'
        if p['source'] and p['source']!=kind:
            raise ValueError('Use a fresh project for the other source in this prototype.')
        if kind=='device':
            fingerprint=data.get('fingerprint','')
            if len(fingerprint)!=64 or any(c not in '0123456789abcdef' for c in fingerprint):
                raise ValueError('Missing fingerprint')
            if p.get('fingerprint') not in (None,fingerprint): raise ValueError('Wrong original workbook')
            p['fingerprint']=fingerprint
            p['name']=str(data.get('name','Shift log.xlsx'))[:255]
        p['source']=kind
        p['reply']=p.get('name','Shift log.xlsx')+' is ready'+(' on this device' if kind=='device' else '')+'. What would you like to do with it?'
        p['view']=None
    elif not p['source']: p['reply']='Choose the sample connection or open the sample workbook first.'
    elif words in ('yes','confirm','yes, track it'):
        if p['pending']:
            p['schedule']={'schedule':'weekly','weekday':1,'hour':8,'minute':0,'last_period_key':None}
            dashboard(p,p['result'],dt.datetime.fromisoformat(p['analysed']))
            p.update(pending=False,view='dashboard',reply='I’ll refresh this dashboard every Monday at 08:00 London time.')
        elif p['schedule']: p['reply']='The Monday refresh is already scheduled.'
        else: p['reply']='There is no change waiting for confirmation.'
    elif words in ('no','cancel','not now'):
        p.update(pending=False,reply='No schedule change.')
    elif p['source']=='device' and words in ('save this dashboard','make a dashboard','refresh this dashboard'):
        result=data.get('localResult') if words.startswith('refresh') else p['result']
        if not result:
            p['reply']='Open the original workbook to refresh.' if words.startswith('refresh') else 'Which calculation should I save as a dashboard?'
        else:
            checked=at if words.startswith('refresh') else dt.datetime.fromisoformat(p['analysed'])
            dashboard(p,result,checked)
            p['dashboard']['mode']='snapshot'
            p.update(view='dashboard',reply='Dashboard saved from this local workbook. You can refresh it on a device with the original.')
    elif any(word in words for word in ['track','monday','schedule','weekly']) and not any(word in words for word in ['teach','training','guide','lost','downtime','shift split']):
        if p['source']=='device': p['reply']='Your saved figures are here. To refresh while this device is closed, connect the original workbook.'
        elif not p['result']: p['reply']='Which measure should the dashboard track?'
        elif p['schedule']: p.update(view='dashboard',reply='The Monday refresh is already scheduled.')
        else: p.update(pending=True,reply='Refresh downtime for the previous week every Monday at 08:00 London time?')
    elif p['source']=='device' and ('purpose' in words or ('what' in words and ('workbook' in words or 'file' in words) and ('for' in words or 'about' in words))):
        found=data.get('localResult') or p.get('purpose')
        if found:
            p.update(purpose=found,view=None,reply=found['summary'])
        else: p['reply']='Open the original workbook so I can check what it contains.'
    elif any(word in words for word in ['guide','teach','training']):
        if p['source']=='device' and not data.get('localResult'):
            p['reply']='Open the original workbook on this device so I can read its example.'
        else:
            guide = engine(task='guide',path=str(source(p['site']))) if p['source']=='connected' else data['localResult']
            p.update(guide=guide,view='guide',reply='Here’s a supervisor guide using a real row from the stop log.')
    elif 'report' in words and not any(word in words for word in ['lost','downtime','shift split']):
        if p['result']:
            p.update(report={'id':p['site']+'-report','result':p['result']},view='report',reply='Your customer report is saved in this project.')
        else: p['reply']='Which finding should the report cover?'
    elif any(word in words for word in ['downtime','lost','shift split','stop time']):
        if p['source']=='device' and not data.get('localResult'):
            p['reply']='I can show the saved figures. Reopen the original workbook to calculate a new answer.'
        else:
            result = engine(task='analysis',path=str(source(p['site'])),**period(at)) if p['source']=='connected' else data['localResult']
            p.update(result=result,analysed=at.isoformat(),view='analysis',reply='Here is the previous week’s recorded downtime by line and shift.')
            if 'report' in words:
                p.update(report={'id':p['site']+'-report','result':result},view='report',reply='The report is saved with its shift breakdown.')
            if any(word in words for word in ['monday','track','weekly']):
                if p['source']=='connected' and not p['schedule']:
                    p.update(pending=True,reply=p['reply']+' Refresh this dashboard every Monday at 08:00 London time?')
                elif p['source']=='device':
                    p['reply']+=' Connect the original workbook for unattended refresh.'
    else: p['reply']='This prototype can analyse downtime, teach the stop log, prepare a report or track the weekly result.'
    return p
def tick():
    at=now()
    for site in ('Juniper','Alder'):
        with lock:
            p=load(site)
            if p['source']!='connected' or not p['schedule']: continue
            # For the fixture clock, skip repeated evaluations of an unchanged instant.
            if p.get('evaluated')==at.isoformat(): continue
            timing=engine(task='due',schedule=p['schedule'],now=int(at.timestamp()*1000))
            if timing['due']:
                snapshot=engine(task='analysis',path=str(source(site)),**period(at))
                dashboard(p,snapshot,at)
                p['runs']+=1
                if p['view']=='dashboard':
                    p['reply']='Your weekly dashboard has been refreshed from the connected shift log.'
                p['schedule']['last_period_key']=timing['period']
            p['evaluated']=at.isoformat()
            save(p)
def loop():
    while True:
        try: tick()
        except Exception as error: print('Refresh deferred:',str(error),flush=True)
        time.sleep(.35)
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def send(self,code,body,mime='application/json'):
        self.send_response(code); self.send_header('Content-type',mime); self.send_header('Cache-Control','no-store'); self.end_headers(); self.wfile.write(body)
    def handle_api(self,write):
        path=urlsplit(self.path).path
        if path not in ('/project/Juniper','/project/Alder'): self.send(404,b'{}'); return
        site=path.rsplit('/',1)[-1]
        with lock:
            at=now()
            p=load(site)
            if write:
                if self.headers.get('Origin') != 'http://'+self.headers.get('Host','') or self.headers.get('Content-type','').split(';')[0]!='application/json':
                    self.send(403,b'{}'); return
                size=int(self.headers.get('Content-Length',0))
                if size>20000: self.send(413,b'{}');return
                try: turn(p,json.loads(self.rfile.read(size)),at);save(p)
                except (ValueError,KeyError,subprocess.SubprocessError): self.send(422,b'{"error":"Could not read this source."}');return
            self.send(200,json.dumps({**p,'period':period(at)}).encode())
    def do_GET(self):
        path=urlsplit(self.path).path
        if path.startswith('/project/'): self.handle_api(False); return
        files={'/':('index.html','text/html; charset=utf-8'),'/device.js':('device.js','text/javascript'),'/sample.xlsx':('fixtures/connected.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
        if path not in files: self.send(404,b'{}');return
        file,mime=files[path];self.send(200,(ROOT/file).read_bytes(),mime)
    def do_POST(self): self.handle_api(True)
threading.Thread(target=loop,daemon=True).start()
httpd=ThreadingHTTPServer(('127.0.0.1',args.port),Handler)
(state/'port.txt').write_text(str(httpd.server_port))
httpd.serve_forever()
