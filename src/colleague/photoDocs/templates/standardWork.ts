import type { DocTemplate } from '../shape';

const standardWork: DocTemplate = {
  id: 'standard-work',
  title: 'Standard work / SOP',
  also: ['standard work', 'sop', 'standard operating procedure', 'work instruction'],
  summary: 'The agreed way to do the job: before, the steps, what good looks like, and what to do when it is missed.',
  reads: [],
  sections: [
    { id: 'purpose', heading: 'Purpose', kind: 'prose', hints: ['purpose', 'why'] },
    { id: 'before', heading: 'Before you start', kind: 'list', hints: ['before', 'ppe', 'tool', 'prepare'] },
    { id: 'steps', heading: 'Steps', kind: 'list', hints: ['step', 'then', 'do'] },
    { id: 'acceptance', heading: 'Acceptance', kind: 'prose', hints: ['accept', 'good', 'standard', 'check'] },
    { id: 'missed', heading: 'When the standard is missed', kind: 'prose', hints: ['miss', 'stop', 'escalate', 'wrong'] },
    { id: 'who', heading: 'Who does it', kind: 'prose', hints: ['operator', 'who', 'role'] },
  ],
};

export default standardWork;
