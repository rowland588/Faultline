import type { DocTemplate } from '../shape';

const charter: DocTemplate = {
  id: 'charter',
  title: 'Project charter (DMAIC/PDCA)',
  also: ['project charter', 'dmaic charter', 'pdca charter', 'charter'],
  summary: 'The improvement: the problem, the measure, the boundary, and the team. A method is named only if he named it.',
  reads: [],
  sections: [
    { id: 'problem', heading: 'Problem', kind: 'prose', hints: ['problem', 'issue'] },
    { id: 'measure', heading: 'Measure', kind: 'prose', hints: ['measure', 'kpi', 'metric', 'target'] },
    { id: 'boundary', heading: 'Boundary', kind: 'prose', hints: ['scope', 'line', 'in', 'out'] },
    { id: 'team', heading: 'Team', kind: 'list', hints: ['sponsor', 'lead', 'team', 'attend'] },
    { id: 'method', heading: 'Method, if he named one', kind: 'prose', hints: ['dmaic', 'pdca', '8d', 'a3'] },
  ],
};

export default charter;
