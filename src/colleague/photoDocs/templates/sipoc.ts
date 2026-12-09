import type { DocTemplate } from '../shape';

const sipoc: DocTemplate = {
  id: 'sipoc',
  title: 'SIPOC',
  also: ['sipoc'],
  summary: 'Who supplies the meeting, what comes in, the steps, what it produces, and who receives it.',
  reads: ['agenda', 'tier-meeting'],
  sections: [
    {
      id: 'table',
      heading: 'SIPOC',
      kind: 'table',
      hints: [],
      columns: ['Suppliers', 'Inputs', 'Process', 'Outputs', 'Customers'],
    },
  ],
};

export default sipoc;
