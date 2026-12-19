import {supabase} from '../../cloud/client';

export type Channel='work'|'chat';
export type Snapshot={thread:string;token:string;payload:unknown;updated_at:string};
export type Relay={
  read:()=>Promise<Snapshot[]>;
  put:(thread:string,token:string,payload:unknown,parent?:string)=>Promise<string|undefined>;
};

// Database policies enforce ownership. Explicit filters also keep reads in
// the active customer and avoid retrieving other chats or work products.
export function returnCloud(owner:string,customer:string,channel:Channel,chat?:string):Relay{
  const table='luna_return_points';
  const scope={owner_id:owner,customer,channel};
  const client=()=>{
    if(!supabase||!owner||!customer||(channel==='chat'&&!chat))throw Error('Unavailable');
    return supabase;
  };
  return {
    async read(){
      const query=client().from(table).select('thread,token,payload,updated_at').match(scope);
      if(chat)query.eq('thread',chat);
      const {data,error}=await query.order('updated_at',{ascending:false}).abortSignal(AbortSignal.timeout(4500));
      if(error||!data)throw Error('Cannot check other devices.');
      return data;
    },
    async put(thread,token,payload,parent){
      const api=client().from(table);
      const edit=parent?api.update({token,payload}).match({...scope,thread,token:parent})
        :api.insert({...scope,thread,token,payload});
      const {data,error}=await edit.select('updated_at').abortSignal(AbortSignal.timeout(8500)).maybeSingle();
      if(error?.code==='23505')return;
      if(error)throw Error('Upload pending.');
      return data?.updated_at;
    }
  };
}
