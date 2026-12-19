import type {Material} from './workAdvice';

// Keep paragraphs together where possible. Never truncate a result or split
// an identifier. Publication decides how many sections fit on an A3 sheet.
export function briefPages(title:string,body:string):Material['pages']{
  const parts:string[]=[];
  let rest=body.trim();
  while(rest.length>400){
    const head=rest.slice(0,401);
    let cut=head.lastIndexOf('\n');
    if(cut<1){
      for(const end of head.matchAll(/[.!?](?=\s)/g))cut=end.index+1;
    }
    if(cut<1)cut=head.search(/\s\S*$/);
    if(cut<1||parts.length>=9)return [];
    parts.push(rest.slice(0,cut).trimEnd());
    rest=rest.slice(cut).trimStart();
  }
  if(rest)parts.push(rest);
  return parts.map((text,i)=>({heading:i?'Continued · '+(i+1)+' of '+parts.length:title.trim(),
    body:text,question:'',answer:''}));
}

// Only replace an intact, unique calculation. Rowland may have added his own
// handover around it, or rewritten the decision in his own words.
export function updatedBrief(body:string,original:string,current:string){
  const at=body.indexOf(original);
  if(!original||at<0||body.lastIndexOf(original)!==at)return;
  return body.slice(0,at)+current+body.slice(at+original.length);
}
