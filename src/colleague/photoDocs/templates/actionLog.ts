import type { DocTemplate } from '../shape';

const actionLog: DocTemplate = {
  id: 'action-log',
  title: 'Action log',
  also: ['action log', 'actions', 'action list'],
  summary: 'What was agreed, who has it, and by when — only where the board or his words say so.',
  reads: ['agenda', 'minutes'],
  sections: [
    {
      id: 'table',
      heading: 'Actions',
      kind: 'table',
      hints: ['action', 'will', 'by', 'owner'],
      columns: ['Action', 'Who', 'By when', 'Source'],
    },
  ],
};

export default actionLog;
