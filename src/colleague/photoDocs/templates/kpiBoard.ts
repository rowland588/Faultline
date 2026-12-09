import type { DocTemplate } from '../shape';

const kpiBoard: DocTemplate = {
  id: 'kpi-board',
  title: 'KPI/visual management board spec',
  also: ['kpi board', 'visual management', 'visual board', 'board spec'],
  summary: 'What the board shows, who updates it, and how often. A target is written only if the board shows one.',
  reads: ['tier-meeting'],
  sections: [
    { id: 'shows', heading: 'What it shows', kind: 'list', hints: ['kpi', 'safety', 'quality', 'delivery', 'oee', 'shows'] },
    { id: 'who', heading: 'Who updates it', kind: 'prose', hints: ['update', 'owner', 'who'] },
    { id: 'when', heading: 'How often', kind: 'prose', hints: ['daily', 'weekly', 'shift', 'before'] },
    { id: 'target', heading: 'Targets written on the board', kind: 'list', hints: ['target', 'limit', 'goal'] },
  ],
};

export default kpiBoard;
