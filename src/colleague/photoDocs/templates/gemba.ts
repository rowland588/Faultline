import type { DocTemplate } from '../shape';

const gemba: DocTemplate = {
  id: 'gemba',
  title: 'Gemba / line walk report',
  also: ['gemba', 'line walk', 'walk report', 'go and see'],
  summary: 'What was seen on the walk. Nothing is added that was not on the board or in his words.',
  reads: [],
  sections: [
    { id: 'where', heading: 'Where', kind: 'prose', hints: ['line', 'area', 'cell', 'where'] },
    { id: 'seen', heading: 'What was seen', kind: 'list', hints: ['saw', 'seen', 'found', 'notice'] },
    { id: 'people', heading: 'Who was there', kind: 'list', hints: ['with', 'attend', 'operator', 'supervisor'] },
    { id: 'next', heading: 'What happens next', kind: 'list', hints: ['next', 'action', 'will'] },
  ],
};

export default gemba;
