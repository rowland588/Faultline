import type { DocTemplate } from '../shape';

const fishbone: DocTemplate = {
  id: 'fishbone',
  title: 'Fishbone (Ishikawa)',
  also: ['fishbone', 'ishikawa', 'cause and effect'],
  summary: 'Causes on the six bones. A cause the board did not place stays off the bones.',
  reads: [],
  sections: [
    { id: 'effect', heading: 'Effect', kind: 'prose', hints: ['problem', 'effect', 'issue'] },
    { id: 'people', heading: 'People', kind: 'list', hints: ['people', 'operator', 'training', 'skill'] },
    { id: 'machine', heading: 'Machine', kind: 'list', hints: ['machine', 'equipment', 'tooling'] },
    { id: 'method', heading: 'Method', kind: 'list', hints: ['method', 'process', 'procedure'] },
    { id: 'material', heading: 'Material', kind: 'list', hints: ['material', 'component', 'ingredient'] },
    { id: 'measurement', heading: 'Measurement', kind: 'list', hints: ['measure', 'gauge', 'data', 'check'] },
    { id: 'environment', heading: 'Environment', kind: 'list', hints: ['environment', 'temperature', 'layout', 'housekeeping'] },
  ],
};

export default fishbone;
