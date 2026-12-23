import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { VisualKey } from '../work/VisualKey';
import { describe, expect, it, vi } from 'vitest';
import { demoAnswer, demoStart, demoVoiceChoice, startDemo } from '../roomDemo';
import { roomOutcome } from '../roomOutcome';
import { saveRoomArtifact } from '../htmlArtifacts';
import { invokeColleague } from '../colleagueAsk';

vi.mock('../htmlArtifacts', () => ({ saveRoomArtifact: vi.fn() }));
vi.mock('../colleagueAsk', () => ({ invokeColleague: vi.fn() }));

describe('Luna audience demonstration', () => {
  it('revises the rollout when coaching capacity changes without writing a plan',async()=>{
    const start = 'Show a strategy discussion';
    expect(demoVoiceChoice(start)).toBe(true);
    const options = await demoAnswer(startDemo(),start);
    expect(options?.analysis?.rows.map(r=>r.label)).toEqual(['Decision','Parallel pilots','One pilot']);
    const correction = 'We only have one consultant';
    expect(demoVoiceChoice(correction)).toBe(true);
    const revised = await demoAnswer(options!,correction);
    expect(options?.analysis?.question).toBe('Wye Sample · Operations handover');
    expect(revised?.analysis?.question).toBe(options?.analysis?.question);
    expect(revised?.words).toContain('bring Engineering into the design now');
    expect(revised?.analysis?.rows[2].value).toContain('trace each decision');
    const question = 'What did we decide about the pilot?';
    expect(demoVoiceChoice(question)).toBe(true);
    expect((await demoAnswer(options!,question))?.words).toContain('who can coach');
    expect((await demoAnswer(revised!,question))?.words).toContain('my proposal');
    expect(demoVoiceChoice('Show the strategy A3')).toBe(true);
    const sheet = await demoAnswer(revised!, 'Show the strategy A3');
    expect(sheet?.analysis?.rows[1].value).toContain('One coach supports Production');
    expect(sheet?.words).toContain('editable PowerPoint');
    expect(sheet?.analysis?.rows[2].value).toContain('Friday');
    expect(sheet?.words).toContain('together');
    expect(demoVoiceChoice('Show the handover guide')).toBe(true);
    const guide = await demoAnswer(sheet!, 'Show the handover guide');
    expect(guide?.analysis?.rows.map(r=>r.value)).toEqual([
      'Match each batch ticket with its tub.',
      'Place unmatched tickets in the amber tray.',
      'Ask the incoming lead to check the pairing.',
    ]);
    expect(guide?.words).toContain('Word');
    expect(demoVoiceChoice('Show the transformation programme')).toBe(true);
    const programme=await demoAnswer(guide!, 'Show the transformation programme');
    expect(programme?.analysis?.rows.map(r=>r.label)).toEqual(['Weeks 1–2 · Planning','Weeks 3–4 · Cutting','Weeks 5–6 · Assembly']);
    expect(programme?.words).toContain('team chooses');
    expect(demoVoiceChoice('Swap Cutting and Assembly')).toBe(true);
    const reordered=await demoAnswer(programme!, 'Swap Cutting and Assembly');
    expect(reordered?.analysis?.rows.map(r=>r.label)).toEqual(['Weeks 1–2 · Planning','Weeks 3–4 · Assembly','Weeks 5–6 · Cutting']);
    expect(reordered?.words).toContain('proposal');
    const reviewQuestion='What should Assembly bring to the review?';
    expect(demoVoiceChoice(reviewQuestion)).toBe(true);
    const review=await demoAnswer(reordered!,reviewQuestion);
    expect(review?.words).toContain('week 4 review');
    expect(review?.analysis).toEqual(reordered?.analysis);
    expect(demoVoiceChoice('What happened on nights?')).toBe(true);
    const trialReview=await demoAnswer(review!,'What happened on nights?');
    expect(trialReview?.analysis?.rows[1].value).toContain('different kits');
    expect(trialReview?.analysis?.rows[2].value).toContain('cause remains open');
    expect(demoVoiceChoice('Is it holding across shifts?')).toBe(true);
    const repeatTrial=await demoAnswer(trialReview!,'Is it holding across shifts?');
    expect(repeatTrial?.analysis?.rows[1].value).toContain('no paired result from nights');
    expect(repeatTrial?.words).toContain('repeated checks');
    const timing='What if we move to three-week modules?';
    expect(demoVoiceChoice(timing)).toBe(true);
    const retimed=await demoAnswer(repeatTrial!,timing);
    expect(retimed?.analysis?.question).toContain('weeks 4–6');
    expect(retimed?.words).toContain('missing night result');
    expect(programme?.analysis?.rows[1].label).toContain('Cutting');
    const handover='What is still open at handover?';
    expect(demoVoiceChoice(handover)).toBe(true);
    const raised=await demoAnswer(retimed!,handover);
    const offerChange='Actually it was Maya who offered.';
    expect(demoVoiceChoice(offerChange)).toBe(true);
    const correctedOffer=await demoAnswer(raised!,offerChange);
    expect(raised?.analysis?.rows[1].value).toContain('Jo offered');
    expect(correctedOffer?.analysis?.rows[1].value).toContain('Maya offered');
    expect(correctedOffer?.analysis?.rows[2]).toEqual(raised?.analysis?.rows[2]);
    expect(correctedOffer?.words).toContain('No task has been assigned');
    const resultQuestion='What came back from Cutting?';
    expect(demoVoiceChoice(resultQuestion)).toBe(true);
    const returnedAnswer=await demoAnswer(correctedOffer!,resultQuestion);
    expect(returnedAnswer?.analysis?.rows[0].value).toContain('marked rack');
    expect(returnedAnswer?.analysis?.rows[1].value).toContain('empty space');
    expect(correctedOffer?.analysis?.rows[1].value).toContain('still open');
    const exercise='Try a receipt check';
    expect(demoVoiceChoice(exercise)).toBe(true);
    const changedCheck=await demoAnswer(returnedAnswer!,exercise);
    expect(changedCheck?.analysis?.rows[0].value).toContain('missed handover');
    expect(changedCheck?.analysis?.rows[2].value).toContain('Pair the times');
    expect(changedCheck?.analysis?.rows[3].value).toContain('No follow-up yet');
    expect(returnedAnswer?.analysis?.rows[1].value).toContain('empty space');
    const compare = 'Compare the slide versions';
    expect(demoVoiceChoice(compare)).toBe(true);
    expect((await demoAnswer(sheet!,compare))?.words).toContain('View earlier slides');
    const versions = await demoAnswer(revised!,compare);
    expect(versions?.analysis?.rows[2].value).toContain('Production first');
    expect(versions?.words).toContain('View earlier slides');
    const chart = 'Show the corrected chart';
    expect(demoVoiceChoice(chart)).toBe(true);
    const corrected = await demoAnswer(versions!, chart);
    expect(corrected?.analysis?.rows[0].value).toBe('East 210 min · West 140 min');
    expect(corrected?.analysis?.rows[2].value).toBe('East 70 min · West 140 min');
    expect(corrected?.words).toContain('before choosing');
    expect(corrected?.words).toContain('Edit Data in PowerPoint');
    expect(saveRoomArtifact).not.toHaveBeenCalled();
    expect(invokeColleague).not.toHaveBeenCalled();
  });
  it('recalculates the trial decision in the room',async()=>{
    const words='Check trial impact';
    expect(demoVoiceChoice(words)).toBe(true);
    const answer=await demoAnswer(startDemo(),words);
    expect(answer?.analysis?.rows.map(r=>r.value)).toContain('6 → 4 min per hour · Improved');
    expect(answer?.analysis?.rows.map(r=>r.value)).toContain('3 → 4 min per hour · Worse');
    expect(answer?.analysis?.rows[2].value).toContain('Comparison withdrawn');
    expect(answer?.analysis?.rows[3].value).toContain('downstream blockage');
    expect(answer?.analysis?.rows[4].value).toContain('Verify the stop minutes');
  });
  it('puts plan beside good parts on the busy press shop board and keeps the supporting measures', async () => {
    const request = 'Simplify the busy press shop whiteboard';
    expect(demoVoiceChoice(request)).toBe(true);
    const demo = await demoAnswer(startDemo(), request);
    if (!demo?.analysis?.page) throw new Error('Expected a press shop board');
    expect(demo.words).toContain('decide which press needs help first');
    expect(demo.analysis.page.board).toEqual({
      lines: ['Press 4', 'Press 5'],
      kpis: ['Plan (parts)', 'Good (parts)', 'Downtime (min)', 'Setup (min)', 'Rejects (parts)', 'Scrap (kg)'],
    });
    const html = renderToStaticMarkup(createElement(VisualKey, { page: demo.analysis.page }));
    expect(html.match(/role="cell"><\/span>/g)).toHaveLength(16);
    expect(invokeColleague).not.toHaveBeenCalled();
  });
  it('shows a blank two-line Tier 1 board and returns to the shift pack', async () => {
    const words = 'Build a Tier 1 whiteboard';
    expect(demoVoiceChoice('Show me a tier one white board.')).toBe(true);
    expect(demoVoiceChoice(words)).toBe(true);
    expect(demoVoiceChoice('Draw a whiteboard for branch 1.1')).toBe(true);
    const demo = await demoAnswer(startDemo(), words);
    if (!demo?.analysis?.page) throw new Error('Expected a board in the room');
    expect(demo.playing).toBe(false);
    expect(demo.words).toContain(
      'type “On Line 1 and Line 2 we track Output (units), Waste (kg) and Downtime (min).” ' +
      'Then ask “Turn that into a whiteboard for branch 1.1”',
    );
    expect(demo.words).toContain(
      '“Revise the saved whiteboard on branch 1.1 of the Shift basics Lever Tree. ' +
      'Change Mixing to Blending and Waste (kg) to Waste (g).” If several boards match, choose the title and revision in chat. ' +
      'Check the preview and approve the save. ' +
      'Tomorrow, reopen the same chat on your laptop and ask “Add a Downtime (min) column to that board.”',
    );
    expect(demo.words).toContain(
      'Or ask “What do you think of that board?” In the open workspace, say “Make those changes”. ' +
      'I’ll draft the revision and wait for your approval before saving.',
    );
    expect(demo.analysis.page.board).toEqual({
      lines: ['Line 1', 'Line 2'], kpis: ['Output (units)', 'Waste (kg)', 'Downtime (min)'],
    });
    const html = renderToStaticMarkup(createElement(VisualKey, { page: demo.analysis.page }));
    expect(html).toMatch(/Line 1.*Line 2/);
    expect(html).toMatch(/Issue.*Action.*Owner.*Check time/);
    expect(html.match(/role="cell"><\/span>/g)).toHaveLength(10);
    const pack = await demoAnswer(demo, 'Build a shift pack');
    expect(pack?.analysis?.page).toBeUndefined();
    expect(pack?.analysis?.rows[1].value).toContain('13:45');
  });
  it('follows one issue from board to escalation and back to the line',async()=>{
    const words='Build a shift pack';
    expect(demoVoiceChoice(words)).toBe(true);
    const answer=await demoAnswer(startDemo(),words);
    expect(answer?.analysis?.rows.map(row=>row.value)).toEqual([
      expect.stringMatching(/S17.*Three stops/),expect.stringMatching(/S17.*13:45/),expect.stringMatching(/S17.*14:30/)
    ]);
    expect(answer?.words).toContain('kept the board and handover');
    expect(answer?.words).toContain('Choose which pages');
  });
  it('shows the proposal boundary for an existing tree',async()=>{
    const words='Edit a saved tree';
    expect(demoVoiceChoice(words)).toBe(true);
    const answer=await demoAnswer(startDemo(),words);
    expect(answer?.analysis?.rows[0].value).toContain('Critical spares are available when needed');
    expect(answer?.words).toContain('Tree options');
    expect(answer?.words).toContain('Deleted Lever Trees');
    expect(answer?.words).toContain('before saving');
  });
  it('calculates the decision thresholds in the room',async()=>{
    const words='Show order economics';
    expect(demoVoiceChoice(words)).toBe(true);
    const answer=await demoAnswer(startDemo(),words);
    expect(answer?.words).toContain('45 accepted crates');
    expect(answer?.words).toContain('£1.60');
    expect(answer?.words).toContain('£360.00');
    expect(answer?.words).toContain('What selling price per accepted unit is confirmed?');
  });
  it('keeps batch coverage distinct from the separate site measure',async()=>{
    const q='Show the kiln dashboard';
    expect(demoVoiceChoice(q)).toBeTruthy();
    const result=await demoAnswer(startDemo(),q);
    expect(result?.words).toContain('check the sheet names under Data sources');
    expect(result?.words).toContain('while your question is waiting');
    expect(result?.words).toContain('production and packing line pairing');
    expect(result?.words).toContain('a shift code on that line');
    expect(result?.words).toContain('both Shift Code and Shift ID');
    expect(result?.words).toContain('missing roster pairing');
    expect(result?.words).toContain('choose the reporting date for each sheet');
    expect(result?.words).toContain('Keep the same date heading');
    expect(result?.words).toContain('changes to percentages or text');
    expect(result?.words).toContain('Fix Excel errors and save recalculated formulas');
    expect(result?.words).toContain('Only enter zero if the shift recorded zero');
    expect(result?.words).toContain('leaves out a production line');
    expect(result?.analysis?.rows.map(row=>row.value)).toEqual([
      '96,000 kWh recorded · 3,200 missing readings','3 distinct batches · separate register',
      '12,800 numeric readings across 9,600 batch codes, including codes with missing readings',
      '96,043 kWh before correction · 96,020 kWh after correction'
    ]);
  });
  it('reviews a returned waste sheet using checked entries',async()=>{
    const words='Show the returned waste sheet';
    expect(demoVoiceChoice(words)).toBe(true);
    const answer=await demoAnswer(startDemo(),words);
    expect(answer?.words).toContain('Packing recorded 2.4 kg of 3.5 kg (68.6%)');
    expect(answer?.analysis?.rows[1].value).toContain('transferred');
    expect(answer?.analysis?.rows[2].value).toContain('per tonne');
    expect(answer?.analysis?.rows[3].value).toContain('without a recorded handover');
    expect(answer?.analysis?.rows[3].value).toContain('Continue with Luna');
    expect(answer?.analysis?.rows[3].value).toContain('Draft synced');
    expect(answer?.analysis?.rows[4].value).toContain('Make a line study for branch 1.2');
    expect(answer?.words).toContain('alone cannot show improvement');
  });
  it('turns the demo log into a decision and a test for the client',async()=>{
    const words='Prepare a client brief';
    expect(demoVoiceChoice(words)).toBe(true);
    const answer=await demoAnswer(startDemo(),words);
    expect(answer?.words).toContain('2 bagger jams cost 33 logged minutes');
    expect(answer?.analysis?.rows[2].value).toContain('first alarm');
    expect(answer?.analysis?.rows[3].value).toContain('downstream');
    expect(answer?.analysis?.rows[4].value).toContain('check sheet');
  });
  it('offers a short sound check without claiming the speaker works',async()=>{
    const words='Run a sound check';
    expect(demoVoiceChoice(words)).toBe(true);
    const answer=await demoAnswer(startDemo(),words);
    expect(answer?.words).toContain('Line two stopped for three minutes.');
    expect(answer?.analysis?.rows[1].value).toContain('speaker');
    expect(answer?.analysis?.rows[2].value).toContain('glow to interrupt');
    expect(invokeColleague).not.toHaveBeenCalled();
  });

  it('shows only the selected client material in the room',async()=>{
    const words='Show the client copy';
    expect(demoVoiceChoice(words)).toBe(true);
    const answer=await demoAnswer(startDemo(),words);
    expect(answer?.analysis?.rows[0].value).toBe('9 of 180 panels');
    expect(JSON.stringify(answer?.analysis)).not.toMatch(/Private notes|Trainer key/);
  });

  it('keeps a scheduled check separate from a later incomplete file read', async () => {
    const answer = await demoAnswer(startDemo(), 'Show the scheduled briefing');
    expect(answer?.words).toContain('two synced lines');
    expect(answer?.words).toContain('interrupted');
    expect(answer?.words).toContain('check the shift dates');
  });

  it('previews a field assignment without reading or saving customer work', async () => {
    const words='Show me an investigation pack';
    expect(demoVoiceChoice(words)).toBe(true);
    const result=await demoAnswer(startDemo(),words);
    expect(result?.analysis?.rows.map(r=>r.label)).toEqual(['Assignment','Observation record','3C review']);
    expect(result?.words).toContain('preview');
  });
  it('uses only the example lesson in the room film',async()=>{
    expect(demoVoiceChoice('Turn this training document into a video')).toBe(true);
    const result=await demoAnswer(startDemo(),'Turn this training document into a video');
    expect(result?.view).toBe('film');
    expect(result?.artifact).toContain('An unmatched ticket');
    expect(result?.artifact).toContain('data-question');
  });
  it('compares two losses without offsetting them',async()=>{
    const state=await demoAnswer(startDemo(),'Compare our two walks for bread and dough waste');
    expect(state?.analysis?.rows.map(r=>r.value)).toEqual(['16 → 12 kg · 4 kg lower','9 → 14 kg · 5 kg higher']);
    expect(state?.words).toMatch(/opposite directions.*product mix/);
  });
  it('shows a meeting tree with example department decisions',async()=>{
    const state=await demoAnswer(startDemo(),'Show me the meeting system');
    expect(state?.words).toContain('Create with Luna');
    expect(state?.words).toContain('Improve with Luna');
    expect(state?.words).toContain('Make that lever tree');
    expect(state?.words).toContain('save it');
    expect(state?.words).toContain('different pages of the same edition');
    expect(state?.words).toContain('Trace one issue ID');
    expect(state?.analysis?.rows.map(r=>r.label)).toEqual(['Engineering','Dispatch','Feedback']);
  });
  it('explains the private workspace with a fictional example',async()=>{
    const state=await demoAnswer(startDemo(),'Show the workspace briefing');
    expect(state?.words).toContain('preview a new briefing order');
    expect(state?.analysis?.rows[1].value).toContain('contents unchecked');
  });
  it('offers the discussed trees for review and keeps a merge separate from a link', async () => {
    vi.mocked(saveRoomArtifact).mockClear();
    vi.mocked(invokeColleague).mockClear();
    const compare = 'Compare the Engineering and Packaging reliability Lever Trees';
    const join = 'Join those two';
    expect(demoVoiceChoice(compare)).toBe(true);
    expect(demoVoiceChoice(join)).toBe(true);
    expect((await demoAnswer(startDemo(), join))?.words).toContain('Which two Lever Trees?');
    const discussion = await demoAnswer(startDemo(), compare);
    if (!discussion) throw new Error('Expected the two example trees');
    expect(discussion.words).toContain('Join those two');
    const review = await demoAnswer(discussion, join);
    expect(review?.analysis?.rows).toEqual([
      { label: 'Link below', value: 'Engineering' },
      { label: 'Supporting tree', value: 'Packaging reliability' },
      { label: 'Open on', value: 'Goal · Prevent repeat stops on the wrapper' },
    ]);
    expect(review?.words).toMatch(/Nothing has been saved.*Review connection.*Connect trees to save the link/);
    expect(review?.words).toContain('A merge creates a separate draft and leaves both originals intact');
    if (!review) throw new Error('Expected a proposed connection');
    const reverse = 'Actually, the other way round';
    const cancel = 'Cancel that connection';
    const move = 'Actually use branch 1.2 instead';
    for (const words of [reverse, move, cancel]) {
      expect(demoVoiceChoice(words)).toBe(true);
      expect((await demoAnswer(discussion, words))?.words).toContain('no proposed connection');
    }
    const swapped = await demoAnswer(review, reverse);
    if (!swapped) throw new Error('Expected the reversed proposal');
    expect(swapped.analysis?.rows).toEqual([
      { label: 'Link below', value: 'Packaging reliability' },
      { label: 'Supporting tree', value: 'Engineering' },
      { label: 'Open on', value: 'Goal · Keep critical equipment available' },
    ]);
    expect(swapped.words).toMatch(/Nothing has been saved.*Review connection.*Connect trees to save the link/);
    expect((await demoAnswer(swapped, reverse))?.analysis).toEqual(review.analysis);
    const moved = await demoAnswer(swapped, move);
    if (!moved) throw new Error('Expected a revised branch');
    expect(moved.analysis?.rows).toEqual([
      { label: 'Link below', value: 'Packaging reliability' },
      { label: 'Branch', value: '1.2 · Check the wrapper after the next film change' },
      { label: 'Supporting tree', value: 'Engineering' },
      { label: 'Open on', value: 'Goal · Keep critical equipment available' },
    ]);
    expect(moved.words).toMatch(/Nothing has been saved.*Review connection.*Connect trees to save the link/);
    expect(moved.words).toContain('Refresh workspace. Your draft stays. Check what 1.2 means now');
    const missing = await demoAnswer(moved, 'Use branch 9.7 instead');
    expect(missing?.analysis).toEqual(moved.analysis);
    expect(missing?.words).toContain('proposal is unchanged');
    expect((await demoAnswer(moved, reverse))?.analysis?.rows[2]).toEqual({
      label: 'Open on', value: '1.2 · Check the wrapper after the next film change',
    });
    expect((await demoAnswer(moved, cancel))?.words).toContain('cancelled the proposed connection');
    const cancelled = await demoAnswer(swapped, cancel);
    if (!cancelled) throw new Error('Expected the cancellation');
    expect(cancelled.words).toContain('cancelled the proposed connection. Nothing has been saved.');
    expect((await demoAnswer(cancelled, move))?.words).toContain('no proposed connection');
    expect((await demoAnswer(cancelled, reverse))?.words).toContain('no proposed connection');
    expect(saveRoomArtifact).not.toHaveBeenCalled();
    expect(invokeColleague).not.toHaveBeenCalled();
  });
  it('shows how to bring an existing tree into My objectives and start a discussion', async () => {
    const request = 'Show my objectives';
    expect(demoVoiceChoice(request)).toBe(true);
    const demo = await demoAnswer(startDemo(), request);
    expect(demo?.playing).toBe(false);
    expect(demo?.analysis?.rows).toEqual([
      { label: 'My work', value: '+ Add objective' },
      { label: 'Use an existing tree', value: 'Tier meeting design' },
      { label: 'Work with Luna', value: 'Who tells the line what we decided?' },
    ]);
    expect(demo?.words).toContain('Select Work with Luna and ask');
    expect(demo?.words).toContain('Choose Edit tree');
    expect(demo?.words).toContain('Evidence by branch');
    expect(demo?.words).toContain('Retry upload, then Save tree');
    expect(demo?.words).toContain('unfold the branch');
    expect(demo?.words).toContain('checks the previous file');
    expect(demo?.words).toContain('choose another condition and press Move');
    expect(demo?.words).toContain('Link existing evidence');
    expect(demo?.words).toContain('Link this file');
    expect(demo?.words).toContain('close and reopen Evidence');
    expect(demo?.words).toContain('Review my wording');
    expect(demo?.words).toContain('Other wording stays in this tab');
    expect(demo?.words).toContain('current step number and condition');
    expect(demo?.words).toContain('Undo a link and the file stays in Evidence');
    expect(demo?.words).toContain('If the branch moved during upload');
    expect(demo?.words).toContain('review the new name and choose Save tree again');
    expect(demo?.words).toContain('Start manually');
    expect(invokeColleague).not.toHaveBeenCalled();
  });
  it('separates a completed action from established practice in the planner example',async()=>{
    const state=await demoAnswer(startDemo(),'Show my work on a Gantt chart');
    expect(state?.analysis?.rows[1].value).toContain('10%');
    expect(state?.words).toContain('scale check is complete');
    expect(state?.words).toContain('expand Workstreams and dates, then choose Calendar or Gantt');
  });
  it('uses a fictional director update with a finding and its next check',async()=>{
    const state=await demoAnswer(startDemo(),'Director review');
    expect((await demoAnswer(startDemo(),'Show the client pack'))?.words).toContain('present or download');
    expect(state?.analysis?.rows.map(row=>row.label)).toEqual(['Need','Finding','Next step']);
  });
  it('shows a calculated example without using private walk records',async()=>{
    const state=await demoAnswer(startDemo(),'Compare our two walks');
    expect(state?.analysis?.rows.map(row=>row.value)).toEqual(['16 kg','12 kg','4 kg lower']);
    expect(state?.words).toContain('same loaf');
    const moved=await demoAnswer(startDemo(),'Compare our two walks on different lines');
    expect(moved?.analysis?.rows[2].value).toBe('Not established');
    expect(moved?.words).toContain('same line');
    const revised=await demoAnswer(startDemo(),'Compare our two walks after a correction');
    expect(revised?.analysis?.rows.map(r=>r.value)).toEqual(['16 kg','12 kg','19 kg','3 kg higher']);
    expect(revised?.words).toMatch(/3 kg higher.*persists.*disappears/);
  });
  it('distinguishes a saved line review from a workbook on the phone',async()=>{
    const state=await demoAnswer(startDemo(),'What happens when my phone is off?');
    expect(state?.analysis?.rows[1].value).toBe('Wrapper seal drift');
    expect(state?.words).toContain('device view');
    expect(invokeColleague).not.toHaveBeenCalled();
  });
  it('keeps the private morning review illustrative in the room',async()=>{
    const state=await demoAnswer(startDemo(),'Show the morning briefing');
    expect(state?.analysis?.rows[1].value).toBe('340 of 370 units');
    expect(state?.words).toContain('still need to test');
    expect(invokeColleague).not.toHaveBeenCalled();
  });
  it('demonstrates dependencies without reading private work',async()=>{
    const state=await demoAnswer(startDemo(),'Show me the lever tree dependencies');
    expect(state?.analysis?.rows.map(r=>r.label)).toEqual(['Condition','Complete','Waiting']);
    expect(state?.words).toContain('Link to Lever Tree');
    expect(state?.words).toContain('action, owner and dates');
    expect(state?.words).toContain('You choose');
    expect(invokeColleague).not.toHaveBeenCalled();
  });
  it('shows selected evidence in a client review',async()=>{
    const state=await demoAnswer(startDemo(),'Show me the client workspace');
    expect(state?.words).toContain('return to the same customer');
    expect(state?.analysis?.rows.map(r=>r.label)).toEqual(['Line walks','Evidence','Client review']);
    expect(state?.words).toContain('Attach to Lever Tree');
    expect(state?.words).toContain('finding, owner and next check');
    expect(state?.words).toContain('open Evidence on the tree');
    expect(state?.words).toContain('Open source for the readings');
    expect(state?.words).toContain('Back to return to the same branch');
    expect(state?.words).toContain('insert Tier 2 before Tier 3');
    expect(state?.words).toContain('Zoom out to resume the parent condition');
    expect(state?.words).toContain('In My work, choose Resume');
    expect(state?.words).toContain('Check Where we are now before you present');
    expect(state?.words).toContain('Copy agreement before ending the review');
    expect(state?.words).toContain('Choose Edit tree and tap text');
    expect(state?.words).toContain('Back returns to your list, map or form');
    expect(state?.words).toContain('New blank form');
    expect(state?.words).toContain('Revise form keeps the filed edition intact');
  });
  it('shows the floor measurements and the selected line in a sample export separately', async () => {
    const show = await demoAnswer(startDemo(), 'Compare a workbook with our timed stops');
    expect(show?.analysis?.rows.map(row => row.value)).toEqual(['71 min across 16 stops', '70 min across 5 stops']);
  });
  it('shows how an unfinished project charter is continued in the next meeting', async () => {
    const state = await demoAnswer(startDemo(), 'Show us an unfinished charter');
    expect(state?.analysis?.rows.map(r => r.label)).toEqual(['First meeting', 'Next meeting', 'Save']);
    expect(state?.words).toContain('confirm the save');
  });
  it('separates a correction from action effectiveness in the fictional review', async () => {
    const show=await demoAnswer(startDemo(),'Has the corrected workbook proved the trial worked?');
    expect(show?.words).toMatch(/45 units below.*30 units below.*15 units.*matched shifts/);
    expect(show?.analysis?.rows[2].value).toContain('No follow-up');
  });
  it('selects the corrected walk in an isolated two-site room example', async () => {
    const show = await demoAnswer(startDemo(), 'What did we say about downtime on our last walk?');
    expect(show?.words).toContain('from 18 to 12 minutes');
    expect(show?.analysis?.rows[2].value).toContain('12 minutes not 18');
    expect(JSON.stringify(show)).not.toMatch(/93 minutes|Other site/);
    const later=await demoAnswer(startDemo(),'What did we say about downtime on yesterday’s walk?');
    expect(later?.analysis?.rows[2]).toEqual({label:'00:00:05 · Correction',value:'Correction, 12 minutes not 18.'});
  });
  it('shows the original machine definition in the long-chat demonstration', async () => {
    const state = await demoAnswer(startDemo(), 'Show us a long chat');
    expect(state?.analysis?.rows[0].value).toBe('Monarch is our carton sealer.');
    expect(state?.analysis?.rows[1].value).toBe('Sorry, Line B.');
    expect(state?.analysis?.rows[2].value).toBe('Final correction: Line C.');
    expect(state?.analysis?.rows[4].value).toBe('Monarch stopped for 12 minutes.');
    expect(state?.words).toMatch(/downtime.*stopped for 12 minutes.*Line C/);
  });
  it('opens for an invitation without taking ordinary customer requests', () => {
    expect(demoStart('Luna, show them.')).toBe(true);
    expect(demoStart('Luna, play the demo')).toBe(true);
    expect(demoStart('Luna, show them the real project dashboard')).toBe(false);
  });
  it('grounds an unspecified loss graph in the measure the demo records', async () => {
    expect((await demoAnswer(startDemo(), 'Show our top losses as graphs'))?.words).toContain('lost time in minutes');
  });
  it('retains the selected loss for evidence, rates and percentages', async () => {
    const state = await demoAnswer(startDemo(), 'The second one');
    expect(state?.selected).toBe('Film');
    if (!state) throw Error('Demo ended');
    expect((await demoAnswer(state, 'Show the original record'))?.words).toContain('D02 records 20 minutes');
    expect((await demoAnswer(state, 'At 60 pounds per hour'))?.words).toContain('£25.00');
    expect((await demoAnswer(state, 'What percentage is that?'))?.words).toContain('36 percent');
    expect(await demoAnswer(state, 'Finish demo')).toBeNull();
  });
  it('teaches the full sequence and hands the room over to questions', async () => {
    let state = startDemo();
    const seen: number[] = [];
    while (state.view === 'tutorial' && seen.length < 20) {
      seen.push(state.lesson);
      const next = await demoAnswer(state, 'next');
      if (!next) throw Error('Tour ended early');
      state = next;
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, 4, 5, 6, 7, 8, 9, 10, 10]);
    expect(state.view).toBe('overview');
    expect(state.playing).toBe(false);
    expect(state.words).toContain('What would you like to ask me?');
    expect((await demoAnswer(state, 'How do you connect to SharePoint?'))?.lesson).toBe(1);
  });
  it('shows how to test a suspected constraint when the audience asks about bottlenecks', async () => {
    const state = await demoAnswer(startDemo(), 'Show me how to find the bottleneck');
    expect(state?.words).toContain('lowest theoretical rate');
    expect(state?.words).toContain('good output from the whole line');
  });
  it('starts the same showcase for a customer introduction and carries audience follow-ups', async () => {
    const invitation = 'Luna, introduce yourself to the team';
    expect(demoStart(invitation)).toBe(true);
    const meeting = startDemo();
    expect(meeting.playing).toBe(true);
    expect(meeting.words).toContain('I’m Luna');
    vi.mocked(invokeColleague).mockResolvedValue({ ok: true, reply: 'Which changeover takes longest?' });
    const reply = await demoAnswer(meeting, 'How would you help us reduce changeover cost?');
    expect(reply?.words).toContain('Which changeover');
    await demoAnswer(reply!, 'Usually the label change. Where would we start?');
    expect(vi.mocked(invokeColleague).mock.lastCall?.[0].turns.some(t => t.text.includes('reduce changeover cost'))).toBe(true);
  });
  it('demonstrates transferable method feedback in an isolated room example', async () => {
    const state = await demoAnswer(startDemo(), 'How do you learn?');
    expect(state?.analysis?.rows[1].value).toBe('SMED');
  });
  it('adds a shift to a real action comparison and retains that comparison in both visual formats', async () => {
    const initial = await demoAnswer(startDemo(), 'Did the action work?');
    if (!initial) throw Error('Did not open action outcome');
    expect(initial.words).toContain('6 jam minutes per scheduled hour');
    expect(roomOutcome(false).outcome.status).toBe('missing');
    expect(initial.words).not.toContain('2.1');
    expect(demoVoiceChoice('Add the follow-up shift')).toBe(true);
    const compared = await demoAnswer(initial, 'Add the follow-up shift');
    if (!compared) throw Error('Lost follow-up shift');
    expect(compared.words).toContain('2.1 after');
    expect(compared.words).toContain('Mixed results. 1 of 2');
    expect(compared.words).toContain('No gain on 2026-11-13');
    expect(roomOutcome(true).readings.map(r => r.value)).toEqual([6, 7.8, 2.1]);
    expect(roomOutcome(true).outcome).toMatchObject({ status: 'compared', delta: -3.9 });
    expect(demoVoiceChoice('Animate this')).toBe(true);
    const missing = await demoAnswer(compared, 'Animate the customer margin chart');
    expect(missing?.words).toContain('could not find a chart');
    expect(missing?.artifact).toBeUndefined();
    const film = await demoAnswer(compared, 'Animate this');
    if (!film) throw Error('Lost action outcome film');
    expect(film.view).toBe('film');
    expect(film.artifact).toContain('Carton guide jam minutes per scheduled hour');
    expect(film.artifact).toContain('demo-carton-2026-11-10.csv');
    expect(film.artifact).toContain('cannot establish cause');
    expect(film.artifact).not.toContain('Recorded downtime by loss');
    const slides = await demoAnswer(film, 'Present this to the team');
    expect(slides?.artifact).toContain('demo-carton-2026-11-14.csv');
    expect(slides?.artifact).toContain('3.90 min/scheduled h');
    expect(saveRoomArtifact).toHaveBeenCalledWith(expect.objectContaining({ title: film.artifactTitle }), film.artifact, 'lesson-film');
  });
  it('asks for a chart when the room is showing text', async () => {
    const empty = await demoAnswer(startDemo(), 'Animate this');
    expect(empty?.words).toContain('Choose the downtime');
    expect(empty?.artifact).toBeUndefined();
  });
  it('declines model calls that target another source or change records', async () => {
    for (const [name, source] of [
      ['query_data', 'stops:customer'],
      ['raise_problem', 'stops:room-demo'],
    ]) {
      vi.mocked(invokeColleague).mockResolvedValueOnce({
        ok: true,
        reply: 'Invented answer.',
        calls: [{ id: 'x', name, input: { source, measures: [{ op: 'count' }] } }],
      });
      const answer = await demoAnswer(startDemo(), 'What about Tuesday?');
      expect(answer?.view).toBe('tutorial');
      expect(answer?.words).not.toContain('Invented');
    }
  });
});

it('uses the same inspection calculation in the room and after a correction',async()=>{
  const state=await demoAnswer(startDemo(),'Compare our two walks for the reject rate');
  expect(state?.words).toMatch(/3%.*higher.*corrected.*1%.*lower/);
});
