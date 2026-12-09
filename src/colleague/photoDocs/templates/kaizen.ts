import type { DocTemplate } from '../shape';

const kaizen: DocTemplate = {
  id: 'kaizen',
  title: 'Kaizen event charter',
  also: ['kaizen', 'kaizen charter', 'kaizen event'],
  summary: 'The event: the problem, the boundary, who is in the room, and how it will be judged.',
  reads: [],
  sections: [
    { id: 'problem', heading: 'Problem', kind: 'prose', hints: ['problem', 'issue'] },
    { id: 'boundary', heading: 'Boundary', kind: 'prose', hints: ['scope', 'boundary', 'line', 'area'] },
    { id: 'team', heading: 'Team', kind: 'list', hints: ['team', 'attend', 'facilitator'] },
    { id: 'when', heading: 'When', kind: 'prose', hints: ['day', 'date', 'week'] },
    { id: 'success', heading: 'What success looks like', kind: 'prose', hints: ['success', 'target', 'done'] },
  ],
};

export default kaizen;
