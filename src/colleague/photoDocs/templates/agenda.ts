import type { DocTemplate } from '../shape';

const agenda: DocTemplate = {
  id: 'agenda',
  title: 'Meeting agenda',
  also: ['agenda', 'meeting agenda'],
  summary: 'What the meeting will go through, in order.',
  reads: ['tier-meeting'],
  sections: [
    { id: 'meeting', heading: 'Meeting', kind: 'prose', hints: ['tier', 'meeting'] },
    { id: 'items', heading: 'Agenda', kind: 'list', hints: [] },
    { id: 'inputs', heading: 'Bring', kind: 'list', hints: ['bring', 'input'] },
    { id: 'close', heading: 'Close', kind: 'prose', hints: ['escalat', 'action', 'next'] },
  ],
};

export default agenda;
