export function dashboardShelfHref(folder?: string) {
  return '/ai/dashboards' + (folder ? '?' + new URLSearchParams({folder}) : '');
}

/** Carry both the artifact's working context and the collection the person came from. */
export function dashboardWorkHref(item: {id:string; conversationId?:string; folderId?:string} | undefined, shelfFolder?:string) {
  const q = new URLSearchParams({from:'dashboards'});
  if (item) {
    q.set('work','artifact:' + item.id);
    if (item.conversationId) q.set('c',item.conversationId);
  } else q.set('dashboard','new');
  const folder = item?.folderId ?? shelfFolder;
  if (folder) q.set('folder',folder);
  if (shelfFolder) q.set('shelfFolder',shelfFolder);
  return '/ai?' + q;
}
