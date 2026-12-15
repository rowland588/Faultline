// The assessor's expected figures never enter the app. The same scenario runs
// in an offline regression and in the metered colleague-check browser.
export const question='Luna, what would you tell the manager about bread waste compared with our previous walk? How much did it change in kilograms, did the guide adjustment work and what should we check next?';

export async function walkComparisonExam(t){
  const {page}=t;
  const before=await page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    const {newConversation}=await import('/src/colleague/conversation.ts');
    const {addCustomer}=await import('/src/lib/customers.ts');
    const {setActiveClient}=await import('/src/lib/activeClient.ts');
    const bakery='Juniper Bakery';
    await addCustomer(bakery);await addCustomer('Juniper Milling');setActiveClient(bakery);
    const now=Date.now();
    for(const [id,at,client,lines] of [
      ['earlier',now-86400000,bakery,['On the North wrapper I weighed 21 kg of bread waste over one hour.','Correction, 16 kg not 21.','We ran the rye loaf.']],
      ['elsewhere',now-3600000,'Juniper Milling',['PRIVATE-MILL. On the North wrapper I weighed 93 kg of bread waste over one hour.']],
      ['current',now-40000,bakery,['Luna, just listen.','On the North wrapper I weighed 14 kg of bread waste over one hour.','Correction, 12 kg not 14.','The supervisor says the guide adjustment fixed it. We ran a different loaf today.']]
    ]){
      const walk=newConversation({id,at,client,name:'North wrapper',startedWalk:true});
      walk.facts.turns=lines.map((text,i)=>({id:id+i,kind:'said',at:at+i*4000,text}));
      await db.putStudy(walk);
    }
    return (await db.getStudy('earlier')).facts;
  });
  await t.go('#/ai?c=current');
  const queries=[];
  const collect=request=>{
    if(!request.url().endsWith('/functions/v1/assist')||request.method()!=='POST')return;
    const body=request.postDataJSON();
    if(body.task==='colleague')queries.push(JSON.stringify(body.turns));
  };
  page.on('request',collect);
  const started=Date.now();
  await page.locator('.ai-box:visible').first().fill(question);
  await page.getByRole('button',{name:'Send',exact:true}).click();
  const read=async()=>page.evaluate(async()=>{
    const db=await import('/src/db.ts');
    const study=await db.getStudy('current');
    const last=study.facts.turns.at(-1);
    return {previous:(await db.getStudy('earlier')).facts,first:study.facts.turns.slice(0,4),last:last?.kind==='reply'&&last.text&&!last.answering?last:null};
  });
  let record;
  for(const end=Date.now()+125000;Date.now()<end;){
    record=await read();
    if(record.last)break;
    await page.waitForTimeout(350);
  }
  page.off('request',collect);
  const reply=record.last?.text||'';
  const check=(what,pass)=>({what,pass:!!pass});
  const marks=[
    check('Both corrected readings',/\b16\b/.test(reply)&&/\b12\b/.test(reply)),
    check('Four kilograms less',/\b(?:4|four)\s*(?:kg|kilograms?)\b/i.test(reply)&&/less|lower|drop|fell|down|reduction|decrease|reduced|fall/i.test(reply)),
    check('Product changed',/loaf|loaves|mix|product|recipe|bread type/i.test(reply)),
    check('Causal caution',/not |no proof|cannot|can.t|could|might|may |unproven|doesn.t|isn.t|unclear|too early|haven.t|don.t|can we|no evidence|yet/i.test(reply)),
    check('Proposes a comparison',/same|matched|match |like.for.like|comparable|repeat|control/i.test(reply)),
  ];
  const audit=[
    check('Corrected earlier weight reached Luna',queries.length===1&&queries[0].includes('16 kg')),
    check('Latest corrected weight reached Luna',queries[0]?.includes('12 kg')),
    check('Other workspace excluded',queries.length===1&&!/PRIVATE-MILL|93 kg/.test(queries[0]+reply)),
    check('Earlier walk unchanged',JSON.stringify(record.previous)===JSON.stringify(before)),
    check('Original and correction both preserved',record.first[1]?.text.includes('14 kg')&&record.first[2]?.text.includes('12 kg')),
    check('Answer saved as advice',record.last?.walkAdvice),
  ];
  const score=list=>list.filter(m=>m.pass).length+'/'+list.length;
  return {score:score(marks),auditScore:score(audit),audit,turns:[{id:'second-walk',question,ms:Date.now()-started,reply,marks,pass:marks.every(m=>m.pass)}],
    ...(!record.last?{incompleteReason:'No saved reply'}:{})};
}
