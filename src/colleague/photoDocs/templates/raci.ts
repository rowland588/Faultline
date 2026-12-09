import type { DocTemplate } from '../shape';

const raci: DocTemplate = {
  id: 'raci',
  title: 'RACI',
  also: ['raci', 'responsibility matrix'],
  summary: 'Who is responsible, accountable, consulted and informed.',
  reads: ['agenda', 'tier-meeting'],
  sections: [
    {
      id: 'table',
      heading: 'RACI',
      kind: 'table',
      hints: ['responsible', 'accountable', 'consulted', 'informed', 'raci'],
      columns: ['Task', 'Responsible', 'Accountable', 'Consulted', 'Informed'],
    },
  ],
};

export default raci;
