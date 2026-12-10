/* THE PDF, FROM THE SAME PAGES (browser only). The investigation's HTML (lib/investigation/html) is laid out in a hidden frame at A4
 * width, each page measured — a page whose body is taller than its box is a spill, said in the checks — and drawn page for page into an
 * A4 PDF (html2canvas, the picture library jsPDF itself uses), so the PDF is exactly the pages planned and nothing can flow over. */

export interface PageMeasure { kind: string; scrollHeight: number; clientHeight: number }
/** The pages that spill, in words. Pure. */
export function spills(pages: readonly PageMeasure[]): string[] {
  return pages.flatMap((p, i) => (p.scrollHeight > p.clientHeight + 2 ? ['Page ' + (i + 1) + ' (' + p.kind + ') runs ' + (p.scrollHeight - p.clientHeight) + ' px past its page — shorten it or move a photo to the appendix.'] : []));
}

const loaded = (doc: Document) => Promise.all([...doc.images].map(img => (img.complete ? Promise.resolve() : new Promise<void>(res => { img.onload = () => res(); img.onerror = () => res(); }))));

/** Measure the pages of an HTML report in this browser. */
export function measurePages(doc: Document): PageMeasure[] {
  return [...doc.querySelectorAll<HTMLElement>('section.page')].map(el => {
    const body = el.querySelector<HTMLElement>('.pb, .rest, .attack .body') ?? el;
    return { kind: el.dataset.kind ?? 'page', scrollHeight: body.scrollHeight, clientHeight: body.clientHeight };
  });
}

export async function investigationPdf(html: string, scale = 1.75): Promise<{ blob: Blob; overflow: string[] }> {
  const [{ jsPDF }, h2c] = await Promise.all([import('jspdf'), import('html2canvas')]);
  const html2canvas = h2c.default;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:-12000px;top:0;width:820px;height:1200px;border:0';
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument;
    if (!doc) throw new Error('the page could not be laid out');
    doc.open(); doc.write(html); doc.close();
    await loaded(doc);
    await doc.fonts?.ready;
    const overflow = spills(measurePages(doc));
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pages = [...doc.querySelectorAll<HTMLElement>('section.page')];
    for (const [i, el] of pages.entries()) {
      el.style.margin = '0';
      const canvas = await html2canvas(el, { scale, backgroundColor: '#ffffff', logging: false, useCORS: true });
      if (i) pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.86), 'JPEG', 0, 0, 595.28, 841.89, undefined, 'FAST');
    }
    return { blob: pdf.output('blob'), overflow };
  } finally { frame.remove(); }
}
