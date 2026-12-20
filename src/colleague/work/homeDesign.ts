// One Home Send can open the same private authoring conversation. This
// callback exists only on the mounted screen, never in a return point.
export type DesignRequest={boardChat?:import('./boardReference').BoardChat;text:string;brief?:string;spoken:boolean;valid?:()=>boolean;verify?:(signal:AbortSignal)=>Promise<boolean>;accept:()=>boolean};
export type DesignDoor={client:string;start:(request:DesignRequest)=>void};
