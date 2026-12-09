import type { DocTemplate } from '../shape';

const training: DocTemplate = {
  id: 'training',
  title: 'Training plan',
  also: ['training plan', 'training'],
  summary: 'Who needs to learn what, from the board. A duration is kept only if it was written.',
  reads: ['standard-work'],
  sections: [
    { id: 'who', heading: 'Who', kind: 'list', hints: ['who', 'operator', 'new', 'team'] },
    { id: 'what', heading: 'What they learn', kind: 'list', hints: ['learn', 'train', 'skill', 'standard'] },
    { id: 'how', heading: 'How', kind: 'prose', hints: ['show', 'practice', 'sign off', 'buddy'] },
    { id: 'when', heading: 'When', kind: 'prose', hints: ['when', 'by', 'week', 'day'] },
  ],
};

export default training;
