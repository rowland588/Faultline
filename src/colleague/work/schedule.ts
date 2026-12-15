import {todayISO} from '../../lib/weeks';
import type {Stream,Task} from './tracker';

export type Item={row:Stream;action?:Task;from:string;to:string;title:string;key:string;done:boolean};
export function scheduled(rows:Stream[]):Item[]{
  const items:Item[]=[];
  for(const row of rows){
    if(row.plan.kind==='tree'||row.plan.collection||row.plan.deletedOn)continue;
    const review=row.plan.review;
    if(review)items.push({row,from:review,to:review,title:'Workstream review',key:row.id+'/review',done:row.plan.status==='Complete'});
    for(const action of row.plan.actions){
      items.push({row,action,from:action.start||action.due,to:action.due||action.start||'',title:action.what,
        key:row.id+'/task/'+action.id,done:action.done});
    }
  }
  return items.sort((a,b)=>(a.to||'9999-12-31').localeCompare(b.to||'9999-12-31')||a.row.title.localeCompare(b.row.title));
}
export function monthGrid(day:string,shift=0){
  const start=new Date(day+'T12:00:00');
  start.setDate(1);
  start.setMonth(start.getMonth()+shift);
  const first=todayISO(start);
  const offset=(start.getDay()+6)%7;
  start.setMonth(start.getMonth()+1,0);
  const last=todayISO(start);
  const days=Array.from({length:start.getDate()},(_,i)=>first.slice(0,8)+String(i+1).padStart(2,'0'));
  return {days,offset,first,last};
}
export const overlaps=(item:Item,first:string,last=first)=>!!item.from&&item.from<=last&&item.to>=first;
export function bar(item:Item,days:string[]){
  const left=days.findIndex(day=>day>=item.from);
  const right=days.findIndex(day=>day>item.to);
  return {left:left*100/days.length+'%',width:((right<0?days.length:right)-left)*100/days.length+'%'};
}
