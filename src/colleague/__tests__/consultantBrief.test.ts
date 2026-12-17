import {expect,it} from 'vitest';
import {briefDiscussion} from '../work/workspaceDraft';
import {manufacturingBrief} from '../manufacturing';

it('carries the consultant’s correction into a requested brief only',()=>{
  const facts=['You · 18 kg at the divider','You · Correction, 12 kg at the wrapper.'];
  const history=['You · Unrelated work','You · Close draft.',facts[0],'Luna · Likely the supplier',facts[1]];
  expect(briefDiscussion('Turn that into a client brief',history)).toEqual(facts);
  expect(briefDiscussion('Write a report from our discussion',history)).toEqual(facts);
  expect(briefDiscussion('Make a standalone training document',history)).toEqual([]);
  expect(briefDiscussion('Design a study for this line',history)).toEqual([]);
  expect(briefDiscussion('Use that to prepare a client brief',[...history,'You · Private reminder.'])).toEqual([]);
  expect(briefDiscussion('Turn that into a report',[...history,'You · Open document Coating'])).toEqual([]);
});

it('focuses strategy, diagnosis and client reporting on a decision',()=>{
  expect(manufacturingBrief('Help design the strategy')).toContain('what to defer');
  expect(manufacturingBrief('Design a check sheet to investigate rejects')).toContain('one row per observation');
  expect(manufacturingBrief('Report back to the client')).toContain('corrected finding');
  expect(manufacturingBrief('Which shifts have a bottleneck?')).toContain('starvation');
  expect(manufacturingBrief('How are you?')).not.toContain('what to defer');
});
