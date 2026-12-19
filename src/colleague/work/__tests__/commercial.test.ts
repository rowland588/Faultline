import {describe,it,expect} from 'vitest';
import {commercialChecks,figures,supersededThreshold} from '../commercial';
import {readDraft,treeHandoff,treeProgress,writePrompt} from '../treeDraft';
import {dayPrompt} from '../briefing';

const first='Discuss the lever tree. We want to promise 1,200 clean crates a week within 90 days.';
const update='Correction: 900 a week in total, not 1,200. The other 300 are an enquiry. The supplier says 60 crates an hour. We have 20 washing hours a week. We get £2 per accepted crate. I need at least 40p contribution per accepted crate. Costs are unknown.';
const history=['You · '+first,'Luna · Assume 500 a week.'];
const brief=treeHandoff('Make that lever tree.',[...history,'You · '+update])!.request!;
describe('Requirements from the current business brief',()=>{
  it('takes the correction and uses accepted output, time and a per-unit contribution target',()=>{
    for(const text of [figures(commercialChecks(update,history)),dayPrompt('{}',history,update),writePrompt(brief,[],undefined,'')]){
      expect(text).toContain('900 per week ÷ 20 hours = 45 accepted crates');
      expect(text).toContain('£1.60 maximum variable cost');
      expect(text).toContain('£360.00 contribution per week');
    }
    expect(commercialChecks(update,history).comparison).toBeUndefined();
  });
  it('applies comparable hours, rates and pence on a different product and shift',()=>{
    const result=commercialChecks('Demand is 1,500 bottles per shift. We have 7.5 operating hours per shift. We sell for £3.10 per bottle. We require 85p contribution per bottle. Variable cost is £2.35 per bottle.');
    expect(result.rate).toContain('200 accepted bottles');
    expect(result.ceiling).toContain('£2.25');
    expect(result.contribution).toContain('£1275.00');
    expect(result.comparison).toContain('£0.75 per accepted bottle, £0.10 below target');
    expect(commercialChecks('We sell 500 boxes a day. 8 production hours per day. We charge £3.80 per box. We need 95p contribution per box.').rate).toContain('62.5 accepted boxes');
  });
  it('does not turn duplicate claims or incompatible bases into thresholds',()=>{
    for(const problem of ['900 units per week. 20 hours per shift.','800 cases per week. 0 hours per week.',
      '100 cars per day or 200 cars per day. 10 hours per day.',
      'Demand is 800 items per week. 20 hours.','500 crates per day, 8 hours per day. We get £5 per pallet.']){
      expect(commercialChecks(problem)).toMatchObject({question:expect.any(String)});
      expect(commercialChecks(problem).rate).toBeUndefined();
    }
    expect(commercialChecks('Our price is £2 per bottle. We need £3 contribution per bottle.').ceiling).toBeUndefined();
    expect(commercialChecks('The supplier quotes 800 crates per day. We have 9 hours per day.').rate).toBeUndefined();
    expect(commercialChecks('3 hours per day',['Luna · 50 units per day'])).toEqual({});
    expect(commercialChecks('We have 8 hours per week.',['You · 48 units per week','You · Private note'])).toEqual({});
    expect(commercialChecks('Correction: 25 hours a week.',['You · '+update]).rate).toContain('36 accepted crates');
    expect(commercialChecks('Correction: 25 hours a week. Price unknown.',['You · '+update]).ceiling).toBeUndefined();
    expect(commercialChecks('Do not use these figures. '+update)).toEqual({});
  });
  it('shows the calculations in proposed steps even if the model omits them',()=>{
    const tree={title:'Decision',purpose:'Decide whether to commit',branches:[
      {condition:'Weekly output is sustainable',steps:['Measure on-time deliveries.']},
      {condition:'Contribution covers the target',steps:['Verify variable costs.']}]};
    const parse=(value:unknown)=>readDraft(JSON.stringify(value),[],brief);
    const next=parse(tree);
    expect(next.branches[0].steps[0]).toContain('45 accepted crates');
    expect(next.branches[1].steps[0]).toContain('£1.60');
    expect(parse(next)).toEqual(next);
    expect(readDraft(JSON.stringify(tree),[])).toEqual(tree);
  });
  it('progress never reveals incomplete draft content',()=>{
    expect(treeProgress('{"title":"Private notes","branches":[{"condition":"pending')).toBe('Drafting the Lever Tree…');
    expect(treeProgress('{"condition":"Check \\"release\\""}')).toBe('Drafting the Lever Tree · 1 condition');
  });
});


describe('A change to the commercial basis before the team sees the tree',()=>{
  const offer='Discuss a lever tree. Orders are 900 crates a week. We have 20 hours a week. We charge £2 per crate and need 40p contribution per crate. Variable cost is £1.50 per crate.';
  const past=['You · '+offer,'Luna · Previously 45 accepted crates per hour at a £1.60 ceiling.'];
  const handoff=(change:string)=>treeHandoff('Make that lever tree.',[...past,'You · '+change])?.request;
  it('drops the affected figure and dependent calculations, retaining independent evidence',()=>{
    const checks=(change:string)=>commercialChecks(handoff(change)!);
    for(const change of ['The price has been withdrawn.','Ignore the selling price.','The price is no longer agreed.']){
      expect(checks(change).ceiling).toBeUndefined();
      expect(checks(change).comparison).toBeUndefined();
      expect(checks(change).rate).toContain('45 accepted crates');
      expect(commercialChecks(change,past).question).toMatch(/price/i);
    }
    expect(checks('Forget the contribution target.').ceiling).toBeUndefined();
    expect(checks('Variable costs are unconfirmed.').comparison).toBeUndefined();
    expect(checks('The order is now just an enquiry.').rate).toBeUndefined();
    expect(checks('The order was cancelled.').contribution).toBeUndefined();
    expect(checks('We may have 10 hours a week.').rate).toBeUndefined();
    expect(checks('Those hours are no longer available.').rate).toBeUndefined();
    expect(checks('We may have 10 hours a week.').ceiling).toContain('£1.60');
  });
  it('respects the last instruction, including one in the creation request',()=>{
    const last=treeHandoff('Make that lever tree. Correction, 600 crates a week.',past)!.request!;
    expect(commercialChecks(last).rate).toContain('30 accepted crates');
    for(const change of ['Ignore those numbers.','Do not include any figures.','Leave the numbers out.']){
      expect(figures(commercialChecks(handoff(change)||''))).toBe('');
    }
    const recovered=treeHandoff('Make that lever tree.',[...past,'You · The price is withdrawn.','You · Confirmed selling price is £1.90 per crate.'])!;
    expect(commercialChecks(recovered.request!).ceiling).toContain('£1.50 maximum');
  });
  it('does not bring the previous discussion across a change of customer',()=>{
    const switchTo='Different customer. We have 8 hours a week.';
    expect(handoff(switchTo)).toBeUndefined();
    expect(commercialChecks(switchTo,past)).toEqual({});
    expect(dayPrompt('{}',past,switchTo)).not.toContain('900 crates');
    expect(dayPrompt('{}',[...past,'You · '+switchTo,'Luna · Check the workspace.'],'What rate?')).not.toContain('900 crates');
    expect(handoff('Between us, this is confidential.')).toBeUndefined();
  });
  it('does not revive a withdrawn price when the proposal omits the financial check',()=>{
    const draft=readDraft(JSON.stringify({title:'Offer',purpose:'Check viability',branches:[
      {condition:'Capacity',steps:['Test output']},{condition:'Margin',steps:['Check costs']}]}),[],handoff('The price is withdrawn.'));
    expect(draft.branches[0].steps[0]).toContain('45 accepted crates');
    expect(draft.branches[1].steps).toEqual(['Check costs']);
  });
});

it('recognises a superseded threshold without treating a supplier quotation as a requirement',()=>{
  const request=treeHandoff('Make that lever tree. Correction, 600 crates a week. The price is withdrawn.',
    ['You · Discuss a lever tree. Demand is 900 crates a week. We have 20 hours per week. We get £2 per crate. We need 40p contribution per crate.'])!.request!;
  expect(supersededThreshold(request,'We need 45 accepted crates per available hour')).toBe('required output rate');
  expect(supersededThreshold(request,'Maximum variable cost is £1.60')).toBe('variable cost ceiling');
  expect(supersededThreshold(request,'Test at 30 accepted crates per available hour. Supplier quoted 45 per hour.')).toBeUndefined();
});
