import { it, expect } from 'vitest';
import { creationPlan } from '../creationPlan';
import { readObservationSheet, observationHtml, studyChange } from '../observationSheet';
import { studyRequirements } from '../studyRequirements';

const brief = 'Make a sheet for Unit 2 to compare speed and waste. ';
const cases = [
  'Start at 1000. Waste types are bread and dough, both in kg.',
  'Initial setpoint 1000. Record bread waste and dough waste in kg.',
  'Start at one thousand. Record bread waste and dough waste in kg.',
  'Start at 1000. Include bread waste and dough waste in kg.',
].map(text => brief + text);
cases.push('On Unit Two we need to measure speed against bread and dough waste in kilograms, starting at a thousand. Can you draw up the paperwork?');

it.each(cases)('retains the brief through the creation route and reopening for %s', text => {
  const sheet = creationPlan(text).study;
  expect(sheet?.wasteStudy).toEqual({start: 1000, streams: ['Bread','Dough']});
  expect(sheet && readObservationSheet(observationHtml(sheet))).toEqual(sheet);
});
it('distinguishes instructions, readings and separate edits', () => {
  const text = brief + 'Start at 1000. Record bread waste and dough waste in lb. Actually use 1,200 instead. Use 15-minute sampling intervals. Excel only.';
  const sheet = creationPlan(text).study;
  expect(sheet?.wasteStudy).toEqual({start:1200, unit:'lb', intervalMinutes:15, streams:['Bread','Dough']});
  expect(sheet?.output).toBe('excel');
  const html = sheet && observationHtml(sheet);
  expect(html).not.toMatch(/\bkg\b|>1000</);
  expect(html && readObservationSheet(html)).toEqual(sheet);
  expect(studyChange('Actually use 1200 instead.')).toMatchObject({setpoint:{value:1200}});
  expect(studyChange('Change the starting speed to one thousand two hundred.')).toMatchObject({setpoint:{value:1200}});
  expect(studyChange('Actually use 15 minutes instead.')).toBeUndefined();
  expect(studyRequirements('Start at 1000. Actually use 15 rows instead.')).toEqual({start:1000});
});
it.each(['Start at 1,5','Start at -5','Start at 1000 or 1200','Start at 1000 to 1100','Start at 10:30','Start at 2000. Initial setpoint 1000','Weigh in kg and lb','Measure in oz','Sample every two hours','Do not make it yet'])('avoids an inaccurate automatic study for %s', text=>{
  expect(creationPlan(brief + 'Record bread waste and dough waste. ' + text).study).toBeUndefined();
});

it.each([
  ['Set the speed to 1,000 rpm.',1000],
  ['First setting 1000.',1000],
  ['Start at 1000. Sorry, I meant 1200.',1200],
  ['Start at 1 000.',1000],
  ['Start at one thousand and twenty five.',1025],
  ['Start at one thousand five hundred and thirty-six.',1536],
  ['Starting speed of 1000. No, 1200.',1200],
])('keeps the complete numerical setting in %s',(text,value)=>{
  expect(studyRequirements(text)?.start).toBe(value);
});
it('keeps Line G distinct from the weight unit',()=>{
  expect(studyRequirements('Line G. Start at 1000 rpm.')).toEqual({start:1000,speedUnit:'rpm'});
  expect(studyRequirements('Line G. Weigh in g.')).toEqual({unit:'g'});
});

it('avoids silently collapsing an unfamiliar three-stream study into one waste rate',()=>{
  expect(creationPlan(brief + 'Record rind waste, peel waste and pulp waste in kg.').study).toBeUndefined();
});
