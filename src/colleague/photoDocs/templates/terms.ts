import type { DocTemplate } from '../shape';

const terms: DocTemplate = {
  id: 'terms',
  title: 'Terms of reference',
  also: ['terms of reference', 'tor'],
  summary: 'Why the group exists, who is on it, and what it may decide.',
  reads: ['tier-meeting'],
  sections: [
    { id: 'purpose', heading: 'Purpose', kind: 'prose', hints: ['purpose', 'why', 'aim'] },
    { id: 'scope', heading: 'Scope', kind: 'prose', hints: ['scope', 'covers', 'does not'] },
    { id: 'membership', heading: 'Membership', kind: 'list', hints: ['attend', 'member', 'chair', 'team leader', 'supervisor'] },
    { id: 'authority', heading: 'Authority', kind: 'prose', hints: ['decide', 'authority', 'escalat'] },
    { id: 'rhythm', heading: 'Rhythm', kind: 'prose', hints: ['daily', 'weekly', 'min', 'frequency'] },
  ],
};

export default terms;
