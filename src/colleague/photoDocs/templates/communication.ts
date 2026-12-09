import type { DocTemplate } from '../shape';

const communication: DocTemplate = {
  id: 'communication',
  title: 'Communication plan',
  also: ['communication plan', 'comms plan', 'comms'],
  summary: 'Who is told what, by whom, and when the board says so.',
  reads: ['tier-meeting', 'agenda'],
  sections: [
    { id: 'audience', heading: 'Who is told', kind: 'list', hints: ['tell', 'team', 'shift', 'manager', 'customer'] },
    { id: 'message', heading: 'What they are told', kind: 'list', hints: ['message', 'update', 'said', 'share'] },
    { id: 'channel', heading: 'How', kind: 'prose', hints: ['board', 'meeting', 'email', 'brief'] },
    { id: 'when', heading: 'When', kind: 'prose', hints: ['daily', 'weekly', 'when', 'after'] },
  ],
};

export default communication;
