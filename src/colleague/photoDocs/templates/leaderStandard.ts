import type { DocTemplate } from '../shape';

const leaderStandard: DocTemplate = {
  id: 'leader-standard-work',
  title: 'Leader standard work',
  also: ['leader standard work', 'leader standard', 'lsw'],
  summary: 'What the leader checks, how often, and what they do when it is off.',
  reads: ['tier-meeting'],
  sections: [
    { id: 'who', heading: 'Who', kind: 'prose', hints: ['leader', 'supervisor', 'manager', 'team leader'] },
    { id: 'checks', heading: 'Checks', kind: 'list', hints: ['check', 'look', 'gemba', 'board'] },
    { id: 'rhythm', heading: 'Rhythm', kind: 'prose', hints: ['daily', 'weekly', 'shift', 'min'] },
    { id: 'off', heading: 'When it is off', kind: 'prose', hints: ['escalat', 'off', 'miss', 'action'] },
  ],
};

export default leaderStandard;
