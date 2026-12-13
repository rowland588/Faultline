import { expect, it } from 'vitest';
import { startsNote as meetingNotesRequest, recordsRoom } from '../note';
import { creationPlan } from '../creationPlan';
import { fitDocumentSections } from '../documentDesign';
import { libraryDocument } from '../knowledgeDocuments';
import { draftLabels, instrumentGap } from '../manufacturingDesign';
import { comparisonTable } from '../../lib/data/guideFigures';
import { paperPlots } from '../../lib/data/paperPlots';

function local(request: string) {
  const plan = creationPlan(request);
  if (!plan.writing) throw new Error('No writing plan: ' + request);
  const document = libraryDocument(plan.writing);
  if (!document) throw new Error('Expected a local document: ' + request);
  return document;
}
it('distinguishes recording, the work of a meeting and the work on the line', () => {
  expect(meetingNotesRequest('Luna, take notes for this meeting')).toBe(true);
  expect(recordsRoom('Record a meeting')).toBe(true);
  expect(recordsRoom('Take meeting notes')).toBe(false);
  expect(meetingNotesRequest('Should I record this meeting?')).toBe(false);
  expect(meetingNotesRequest('Make a process confirmation document for a meeting')).toBe(false);
  const room = local('Make a process confirmation document for a meeting');
  const floor = local('Make a process confirmation sheet for a production line');
  expect(comparisonTable(room.sections[1].text)?.headings).toContain('Due date');
  expect(comparisonTable(floor.sections[1].text)?.headings).toContain('Actual observation');
  expect(floor.sections[0].text).toContain('operator');
  expect(room.sections[0].text).not.toContain('operator');
  const custom = creationPlan(
    'Create a process confirmation form for a shift meeting including hygiene sign-off',
  );
  expect(custom.writing && libraryDocument(custom.writing)).toBeUndefined();
  expect(custom.instructions).toMatch(/meeting routine/);
});
it('keeps evidence, format and permissions independent', () => {
  const wi = creationPlan('Turn this uploaded document into a work instruction');
  expect(wi.site).toBeTruthy();
  expect(wi.conversion).toMatchObject({kind:'from-upload',format:'instruction'});
  expect(creationPlan('Turn this into a work instruction').convertedFormat).toBe('instruction');
  expect(creationPlan('Record the meeting').output).toBeUndefined();
  expect(wi.writing?.kind).toMatch(/work instruction/i);
  expect(wi.instructions).toMatch(/selected source/);
  expect(wi.study).toBeUndefined();
  expect(creationPlan('Make a training video on OEE').output).toBe('video');
  expect(creationPlan('Make a presentation on changeover').output).toBe('presentation');
  expect(creationPlan('Write an HTML guide to SMED').output).toBe('html');
  expect(creationPlan('Make an SPC training document for operators').design?.capture).toBeFalsy();
  expect(
    creationPlan('Make a recording sheet using the uploaded workbook to compare speed and waste').study,
  ).toBeUndefined();
  const digital = creationPlan('Create an online process confirmation form for a meeting');
  expect(digital.output).toBe('form');
  expect(digital.instructions).toContain('create_sheet');
  const design = digital.design?.design;
  if (!design) throw Error('Missing design');
  expect(instrumentGap(design, ['Activity'])).toContain('owner');
  expect(
    instrumentGap(
      design,
      draftLabels({
        sections: [
          {
            fields: [
              {
                columns: ['Standard', 'Observed', 'Decision', 'Owner', 'Review', 'Due date'].map((label) => ({
                  label,
                })),
              },
            ],
          },
        ],
      }),
    ),
  ).toBe('');
});
it('selects the sampling method rather than a specific product', () => {
  for (const label of ['fill weight in g', 'coating thickness in mm', 'seal strength in N']) {
    const sheet = local('Make an SPC sheet for ' + label);
    const grid = comparisonTable(sheet.sections[1].text);
    expect(grid?.headings[1]).toBe(label);
    expect(paperPlots(sheet.sections[1].heading, grid).map((p) => p.y)).toEqual([label, 'Moving range']);
  }
  const request = 'Make a control chart for defective packs';
  expect(
    fitDocumentSections(request, 'control chart', [{ text: '| Time | Defective |\n|---|---|\n| | |' }]).gap,
  ).toMatch(/inspected/);
  const fitted = fitDocumentSections(request, 'control chart', [
    { text: '| Time | Inspected | Defective | Fraction |\n|---|---|---|---|\n| | | | |' },
  ]);
  expect(fitted.gap).toBe('');
  expect(paperPlots(fitted.sections[0].heading ?? '', comparisonTable(fitted.sections[0].text))[0].y).toMatch(
    /nonconforming/,
  );
  expect(creationPlan('Make a control chart for defects per unit').design?.design.plot).toBe(
    'Defects per unit',
  );
  expect(creationPlan('Make a control chart for samples of 5 bearings').design?.design.plot).toBe(
    'Average and range',
  );
  expect(creationPlan('Make a control chart for samples of 15 bearings').design?.design.plot).toBe(
    'Average and standard deviation',
  );
  expect(
    creationPlan('Create a recording sheet for SPC correlation of pressure and mass').design?.design.plot,
  ).toBe('Matched observations');
});

it('keeps a line manual on its procedure and confirmation path without stealing a named chat source', () => {
  const words = 'Make me an SOP for changing the film reel from the manual.';
  const onLine = creationPlan(words, [], 'packing-4');
  expect(onLine.output).toBe('procedure');
  expect(onLine.writing).toBeUndefined();
  expect(onLine.instructions).toContain('list_procedures');
  expect(creationPlan(words).site?.subject).toBe('document');
  expect(creationPlan('Make a work instruction from the manual', [], 'packing-4').output).toBe('procedure');
  expect(creationPlan('Make a work instruction from the manual Packing-check.pdf', [], 'packing-4').site).toBeTruthy();
  expect(creationPlan('Turn this uploaded document into a work instruction', [], 'packing-4').output).toBe('document');
});
