import type { DocTemplate } from '../shape';

const a3: DocTemplate = {
  id: 'a3',
  title: 'A3',
  also: ['a3', 'a3 report'],
  summary: 'The problem on one sheet: background, current, target, cause, countermeasure, plan, follow-up.',
  reads: [],
  sections: [
    { id: 'background', heading: 'Background', kind: 'prose', hints: ['background', 'context'] },
    { id: 'current', heading: 'Current condition', kind: 'prose', hints: ['current', 'today', 'now', 'actual'] },
    { id: 'target', heading: 'Target', kind: 'prose', hints: ['target', 'goal', 'aim'] },
    { id: 'cause', heading: 'Cause', kind: 'list', hints: ['cause', 'because', 'why'] },
    { id: 'countermeasure', heading: 'Countermeasures', kind: 'list', hints: ['countermeasure', 'fix', 'action', 'change'] },
    { id: 'plan', heading: 'Plan', kind: 'list', hints: ['plan', 'who', 'when', 'by'] },
    { id: 'follow', heading: 'Follow-up', kind: 'prose', hints: ['follow', 'check', 'review'] },
  ],
};

export default a3;
