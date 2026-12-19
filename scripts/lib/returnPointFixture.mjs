// Shared by otherwise independent browser contexts. Simulate only PostgREST
// revision matching here. RLS and database grants are a separate check.
export async function privateDrafts(page,rows=[]){
  await page.route('**/rest/v1/luna_return_points*',async r=>{
    const req=r.request(),method=req.method(),query=new URL(req.url()).searchParams;
    if(method==='OPTIONS')return r.fulfill({status:204});
    const keys=['owner_id','customer','channel','thread'];
    const match=(s,key)=>query.get(key)==='eq.'+s[key];
    let data=rows.filter(s=>keys.slice(0,3).every(key=>match(s,key))&&(!query.has('thread')||match(s,'thread')));
    if(method==='POST'){
      const item=req.postDataJSON();
      if(rows.some(s=>keys.every(k=>s[k]===item[k])))return r.fulfill({status:409,json:{code:'23505'}});
      rows.push(item);data=[item];
    }else if(method==='PATCH'){
      data=data.filter(s=>match(s,'token')&&match(s,'thread'));
      for(const s of data)Object.assign(s,req.postDataJSON());
    }
    if(method==='GET')return r.fulfill({json:data});
    const updated_at=new Date().toISOString();
    for(const s of data)s.updated_at=updated_at;
    await r.fulfill({json:data.length?{updated_at}:null});
  });
  return rows;
}
