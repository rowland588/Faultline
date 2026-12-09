import type { DocTemplate } from '../shape';

const tierMeeting: DocTemplate = {
  id: 'tier-meeting',
  title: 'Tier meeting structure',
  also: ['tier meeting', 'tier board', 'tier structure', 'tiered meeting'],
  summary: 'The tiers, who attends, how often, and how a miss escalates.',
  reads: [],
  sections: [
    { id: 'tiers', heading: 'Tiers', kind: 'list', hints: [], lead: 'tier\\s*\\d' },
    { id: 'attendees', heading: 'Attendees', kind: 'list', hints: ['attend', 'team leader', 'supervisor', 'manager', 'operator'] },
    { id: 'frequency', heading: 'Frequency', kind: 'prose', hints: ['daily', 'weekly', 'each shift', 'frequency', 'every day', 'every week'] },
    { id: 'time', heading: 'Time', kind: 'prose', hints: ['start', "o'clock", 'am', 'pm'] },
    { id: 'duration', heading: 'Duration', kind: 'prose', hints: ['min', 'minute', 'duration'] },
    { id: 'inputs', heading: 'Inputs', kind: 'list', hints: ['input', 'bring', 'comes with'] },
    { id: 'escalation', heading: 'Escalation route', kind: 'list', hints: ['escalat', 'raises', 'raise to'] },
    { id: 'kpis', heading: 'KPIs', kind: 'list', hints: ['kpi', 'safety', 'quality', 'delivery', 'oee'] },
  ],
};

export default tierMeeting;
