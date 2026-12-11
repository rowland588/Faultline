import { useEffect, useState } from 'react';
import { dashboardsInHand } from '../capabilities/data';
import { dashboardShelfHref, dashboardWorkHref } from '../colleague/dashboardNavigation';
import { useAccess } from '../cloud/access';
import { onDataChange } from '../db';
import { useStoredClient } from '../lib/activeClient';
import { nav } from '../state/useRoute';
import { Icon } from '../ui/Icon';
import { PageHeader } from '../ui/parts';
import './lunaDashboards.css';

export function LunaDashboardsScreen({folder}:{folder?:string}) {
  const customer = useStoredClient();
  return <DashboardList key={JSON.stringify([customer,folder])} folder={folder}/>;
}

function DashboardList({folder}:{folder?:string}) {
  const [shelf,setShelf] = useState<Awaited<ReturnType<typeof dashboardsInHand>>>();
  const [failed,setFailed] = useState(false);
  const [retry,setRetry] = useState(0);
  const access = useAccess(folder ?? '');
  useEffect(()=>{
    let latest = 0;
    const load = async()=>{
      const request = ++latest;
      try {
        const found = await dashboardsInHand(folder);
        if (request === latest) {setShelf(found);setFailed(false);}
      } catch { if(request === latest) {setShelf(undefined);setFailed(true);} }
    };
    void load();
    const off = onDataChange(()=>void load());
    return ()=>{latest++;off();};
  },[folder,retry]);

  return <section aria-label="Dashboards" className="page luna-dashboards" data-dashboard-shelf>
    <PageHeader title="Dashboards" back={{label:'Luna',to:folder ? '/ai?folder=' + encodeURIComponent(folder) : '/ai'}}/>
    {shelf?.available && (!folder || access.edit) && <button className="btn btn-primary" type="button" onClick={()=>nav(dashboardWorkHref(undefined,folder))}><Icon name="plus" size={18}/>Make a dashboard</button>}
    {failed ? <p role="alert">Your dashboards couldn’t be loaded. <button className="linkish" onClick={()=>setRetry(n=>n+1)}>Try again</button></p>
      : !shelf ? <p role="status">Loading dashboards…</p>
      : !shelf.available ? <p>This project is unavailable here. <a href={'#'+dashboardShelfHref()}>Open your dashboards</a></p>
      : !shelf.items.length ? <p className="sub">Bring your Excel files together in a dashboard, then ask Luna about the figures.</p>
      : <ul className="luna-dashboard-list">{shelf.items.map(({artifact,project,chat})=>{
        const sources = new Set(artifact.recipe?.queries.map(q=>q.source.sourceId ?? q.source.id));
        return <li key={artifact.id}><a href={'#'+dashboardWorkHref({id:artifact.id,conversationId:chat,folderId:artifact.folderId},folder)}>
          <Icon name="board" size={24}/><span><strong>{artifact.title}</strong><small>{[artifact.client,project,sources.size + (sources.size===1 ? ' source':' sources')].filter(Boolean).join(' · ')}</small></span><Icon name="chevron" size={18}/>
        </a></li>;
      })}</ul>}
  </section>;
}
