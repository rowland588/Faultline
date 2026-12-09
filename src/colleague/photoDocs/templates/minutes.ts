import type { DocTemplate } from '../shape';

const minutes: DocTemplate = {
  id: 'minutes',
  title: 'Minutes',
  also: ['minutes', 'meeting minutes', 'notes of the meeting'],
  summary: 'Who was there, what was said, and what was agreed. The agenda is the order when one exists.',
  reads: ['agenda', 'tier-meeting'],
  sections: [
    { id: 'present', heading: 'Present', kind: 'list', hints: ['attend', 'present', 'team leader', 'supervisor'] },
    { id: 'said', heading: 'What was said', kind: 'list', hints: ['said', 'discussed', 'raised'] },
    { id: 'agreed', heading: 'Agreed', kind: 'list', hints: ['agreed', 'decision', 'will', 'action'] },
    { id: 'next', heading: 'Next meeting', kind: 'prose', hints: ['next', 'tomorrow', 'weekly'] },
  ],
};

export default minutes;
