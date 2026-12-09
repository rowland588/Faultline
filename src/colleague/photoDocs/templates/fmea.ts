import type { DocTemplate } from '../shape';

const fmea: DocTemplate = {
  id: 'fmea',
  title: 'FMEA outline',
  also: ['fmea', 'failure mode'],
  summary: 'The failure modes written on the board. Scores are left blank unless a number was written.',
  reads: [],
  sections: [
    {
      id: 'table',
      heading: 'Failure modes',
      kind: 'table',
      hints: ['failure', 'effect', 'cause', 'control'],
      columns: ['Item', 'Failure mode', 'Effect', 'Cause', 'Current control'],
    },
  ],
};

export default fmea;
