import type { DocTemplate } from '../shape';

const fiveWhys: DocTemplate = {
  id: 'five-whys',
  title: '5 Whys',
  also: ['5 whys', 'five whys', '5 why', 'five why'],
  summary: 'The problem and the whys that were written down. Empty whys are not filled in.',
  reads: [],
  sections: [
    { id: 'problem', heading: 'Problem', kind: 'prose', hints: ['problem', 'issue'] },
    { id: 'whys', heading: 'Whys', kind: 'list', hints: ['why', 'because'] },
    { id: 'root', heading: 'Root, if the board names one', kind: 'prose', hints: ['root'] },
    { id: 'countermeasure', heading: 'Countermeasure, if one was written', kind: 'prose', hints: ['countermeasure', 'fix', 'action'] },
  ],
};

export default fiveWhys;
