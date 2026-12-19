import {tierOne} from '../eval/tier-one.mjs';
import {openApp} from '../lib/tocBrowser.mjs';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

// An independently authored example, never a measure of model quality.
const t=await openApp({width:Number(process.env.WIDTH)||1440,height:900});
try{
  await t.seed();
  const out=mkdtempSync(join(tmpdir(),'tier-system-'));
  console.log('Paper and saved records',out);
  const material={
    "title": "Tier 1 · Start the shift in control",
    "pages": [
      {
        "at": "1.1",
        "heading": "Start at the line board on every shift",
        "body": "Proposed pilot · 8 minutes at handover. The outgoing lead posts the last good count and open risks. The incoming lead chairs with operators and assigns a recorder. Leave with a safe first-hour plan and a named owner for every exception.",
        "steps": [
          "0–1 min · Check holds",
          "1–3 · Review last shift",
          "3–5 · Set first-hour plan",
          "5–7 · Route exceptions",
          "7–8 · Read back"
        ],
        "question": "Can every operator name the first-hour priority and the next check?"
      },
      {
        "at": "2.1",
        "heading": "Show the gap, then decide what to do",
        "body": "Before the huddle, post safety and quality holds, cover, good output and waste. Use the shift record and scale log. Compare the same product and period. Mark missing values unknown. Write the variance in words and units. Confirm the first-hour target with the shift lead.",
        "columns": [
          "Issue ID",
          "Measure / unit",
          "Plan or standard",
          "Actual",
          "Gap / status",
          "Immediate action",
          "Owner",
          "Check time"
        ],
        "question": "Which exception puts the first hour at risk?"
      },
      {
        "at": "3.1",
        "heading": "Act at Tier 1 or ask for help",
        "body": "For suspected safety or food safety risks follow site stop, hold and escalation rules immediately. Never wait for a meeting. The lead can reallocate trained cover within approved rules. For a constraint beyond that authority, call the duty manager now. Carry unresolved requests to Tier 2.",
        "steps": [
          "Contain safely",
          "State impact",
          "Ask for a decision",
          "Confirm receiver",
          "Agree reply time"
        ],
        "question": "If the receiver misses the agreed time, escalate to the duty manager’s deputy under site rules."
      },
      {
        "at": "4.1",
        "heading": "Return the answer to the shift",
        "body": "Record one exception per row. The named owner reads back the commitment. The shift lead checks at the agreed time, posts the response and tells the team. Carry open items to the incoming lead. Close only after the team verifies the result.",
        "columns": [
          "Issue ID",
          "Containment",
          "Decision needed",
          "Owner",
          "Escalate to",
          "Reply due",
          "Answer / time",
          "Proof of closure"
        ],
        "question": "Who is waiting for a decision and when will they hear back?"
      },
      {
        "at": "5.1",
        "heading": "Test the routine before extending it",
        "body": "Propose a five-shift pilot on one line. At each handover sample one escalation from the board. Verify the time, the reply and whether the operator heard it. Compare the first-hour result with the plan. If the same gap recurs, reopen the issue with the team before rolling out.",
        "columns": [
          "Shift reference",
          "Issue ID",
          "Reply on time?",
          "Team informed?",
          "First-hour result",
          "Keep / change",
          "Next check"
        ],
        "question": "Did the routine resolve an issue, or did the team just update a board?"
      }
    ]
  };
  let n=0;
  await t.page.route('**/functions/v1/assist',async r=>{
    const body=r.request().postDataJSON();
    assert.equal(body.workspace,'objective');
    const context=JSON.parse(body.turns[0].text.split('\n').at(-1));
    assert.equal(context.objective,'Operational business control');
    assert.match(body.turns[0].text,/Issue ID column/);
    if(++n===2){
      assert.deepEqual(context.prior.map(p=>p.at),['1.1','2.1','3.1','4.1','5.1']);
      for(const p of material.pages)delete p.at;
    }
    if(n===2){material.pages[0].body='Six minutes at shift start. Read back the next decision.';material.pages[0].steps=['0–1 · Safety','1–3 · Plan','3–5 · Exceptions','5–6 · Read back'];}
    return r.fulfill({json:{ok:true,reply:JSON.stringify({reply:'Proposed shift start pack.',material})}});
  });
  await tierOne(t,out,true,async assistant=>{
    const branch=assistant.getByLabel('Page 2 · Branch');
    assert.equal(await branch.inputValue(),'s1');
    await branch.selectOption('purpose');
    await assistant.getByRole('button',{name:'Save it',exact:true}).click();
    await assistant.getByText(/Choose a branch for each page/).last().waitFor({timeout:6000});
    await branch.selectOption('s1');
  });
  assert.equal(n,2);
}finally{await t.browser.close();}
