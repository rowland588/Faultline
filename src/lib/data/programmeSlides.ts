import type { ConvReport } from './outputs';
import { schedule } from './programme';

export async function programmeSlides(report: ConvReport) {
  const plan = report.programme;
  if(!plan)throw new Error('Open a saved programme first.');
  const rows = schedule(plan);
  const { default: PptxGenJS } = await import('pptxgenjs');
  const deck = new PptxGenJS();
  deck.layout = 'LAYOUT_WIDE';
  deck.title = report.title;
  deck.revision = String(report.version);
  const teal = '006D68', ink = '183544', slate = '496473', pale = 'E6F4F1';

  const page = (kicker: string, title: string) => {
    const slide = deck.addSlide();
    function box(text: string, x: number, y: number, w: number, h: number,
      fontSize: number, color = ink, bold = false, fill?: string) {
      slide.addText(text, {
        x, y, w, h, fontSize, color, bold, fontFace: 'Arial',
        margin: [0, 8, 0, 8], valign: 'middle', fit: 'shrink',
        paraSpaceBefore: 0, paraSpaceAfter: 0,
        ...(fill ? { fill: { color: fill } } : {}),
      });
    }
    box(kicker, .45, .22, 12.43, .34, 13, teal, true);
    box(title, .45, .61, 12.43, .7, 28, ink, true);
    box('Luna  /  Private draft  ·  '+report.id+'  ·  Version '+report.version+
      (plan.from?'  ·  Based on '+plan.from.id+' v'+plan.from.version:''), .45, 7, 7.2, .32, 11, slate);
    box('For discussion  ·  The team decides what to adopt', 7.65, 7, 5.23, .32, 11, teal, true);
    return box;
  }

  const map = page('PROPOSED ROADMAP    /    One consultant working with one department at a time', report.title);
  map(plan.purpose, .45, 1.38, 12.43, .66, 18, teal, true);
  map('Question to explore', .45, 2.1, 2.5, .6, 14, slate, true);
  map(plan.diagnosis, 2.95, 2.1, 9.93, .6, 15);
  const width = 12.43 / rows.length;
  rows.forEach((m, i) => {
    const x = .45 + i * width, w = width - .06;
    const start = 2.94 + i * .15;
    map(m.span, x, start, w, .43, 14, teal, true, 'C6E8E2');
    map(m.name, x, start + .43, w, .64, 17, ink, true, pale);
    map(m.objective, x, start + 1.07, w, 1.25, 14, ink, false, pale);
  });
  map('Conditions for success', .45, 5.97, 12.43, .32, 13, teal, true);
  plan.conditions.forEach((s, i) => map(s, .45 + i * 2.486, 6.32, 2.43, .59, 12, ink, true, 'F1F5F7'));

  for (const m of rows) {
    const box = page(m.span+'    /    Proposed module    /    '+m.condition, m.name);
    const items = [
      ['Team objective', m.objective], ['Individual habit to try', m.habit],
      ['Department handover', m.interface], ['Week '+m.start+'  /  Workshop',m.workshop],
      ['Between sessions', m.practice], ['Evidence to bring', m.evidence],
      ['Week '+m.end+'  /  Review and adapt', m.review], ['Confirm and sustain', m.sustain],
    ];
    items.forEach(([label, text], i) => {
      const x = .45 + (i % 2) * 6.28, y = 1.46 + Math.floor(i / 2) * 1.36;
      box(label, x, y, 6.15, .37, 14, teal, true, pale);
      box(text, x, y + .37, 6.15, .85, 16, ink, false, 'F5F8F9');
    });
  }
  return await deck.write({outputType:'blob'}) as Blob;
}
