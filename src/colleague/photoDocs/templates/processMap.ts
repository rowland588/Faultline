import type { DocTemplate } from '../shape';

const processMap: DocTemplate = {
  id: 'process-map',
  title: 'Process map / swim lane outline',
  also: ['process map', 'swim lane', 'swimlane', 'process outline'],
  summary: 'The steps in order, and who holds each one when the board names them.',
  reads: ['agenda'],
  sections: [
    { id: 'steps', heading: 'Steps', kind: 'list', hints: ['step', 'then', 'process'] },
    { id: 'lanes', heading: 'Lanes', kind: 'list', hints: ['lane', 'operator', 'supervisor', 'quality', 'maintenance'] },
    { id: 'hand', heading: 'Handoffs', kind: 'list', hints: ['hand', 'pass', 'to the'] },
  ],
};

export default processMap;
