import type { jsPDF } from 'jspdf';
import type { ConvReport } from './outputs';
import { font } from '../report/blocks';
import { san } from '../reportKit';
import { drawSheet } from '../../colleague/work/Sheet';
import { strategyPage } from './strategy';

const W = 1190.55, H = 841.89;

// Render the same proposal as the preview, with selectable text.
function parts(report: ConvReport) {
  const page = strategyPage(report);
  if (!page) throw Error('The complete proposal is unavailable.');
  const svg = drawSheet(document, 'Strategy proposal', page);
  const box = svg.viewBox.baseVal;
  const k = Math.min(W / box.width, H / box.height);
  const left = (W - box.width * k) / 2;
  const top = (H - box.height * k) / 2;
  const pen = document.createElement('canvas').getContext('2d');
  return Array.from(svg.children, el => {
    const kind = el.localName;
    const n = (key: string) => Number(el.getAttribute(key)) * k;
    const x = left + n(kind === 'line' ? 'x1' : 'x');
    const y = top + n(kind === 'line' ? 'y1' : 'y');
    const raw = el.getAttribute(kind === 'line' ? 'stroke' : 'fill') ?? '';
    const color = raw === 'white' ? '#FFFFFF' : raw;
    if (kind === 'rect') return { kind, x, y, color, w:n('width'), h:n('height') } as const;
    if (kind === 'line') return { kind, x, y, color, x2:left + n('x2'), y2:top + n('y2'), stroke:n('stroke-width') } as const;
    if (kind !== 'text' || !el.textContent) return;
    const text = el.textContent, size = n('font-size');
    const bold = Number(el.getAttribute('font-weight')) >= 600;
    if (pen) pen.font = (bold ? 'bold ' : '') + size + 'px Arial, "Liberation Sans", sans-serif';
    const width = pen?.measureText(text).width ?? text.length * size * .55;
    return { kind, x, y, color, text, size, bold, w:Math.min(W-x, width+2*k) } as const;
  });
}

export function strategyPdf(report: ConvReport, doc: jsPDF) {
  for (const e of parts(report)) {
    if (!e) continue;
    if (e.kind === 'rect') {
      doc.setFillColor(e.color);
      doc.rect(e.x, e.y, e.w, e.h, 'F');
    } else if (e.kind === 'line') {
      doc.setDrawColor(e.color);
      doc.setLineWidth(e.stroke);
      doc.line(e.x, e.y, e.x2, e.y2);
    } else {
      const words = san(e.text);
      font(doc, e.size, e.bold ? 'bold' : 'normal', e.color);
      const width = doc.getTextWidth(words);
      if (width > e.w) doc.setFontSize(e.size * e.w / width);
      doc.text(words,e.x,e.y);
    }
  }
  return doc.output('blob');
}

export async function strategySlides(report: ConvReport) {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.defineLayout({name:'A3', width:W/72, height:H/72});
  pptx.layout = 'A3';
  pptx.title = report.title;
  pptx.revision = String(report.version);
  const slide = pptx.addSlide();
  for (const e of parts(report)) {
    if (!e) continue;
    const color = e.color.slice(1), x = e.x / 72, y = e.y / 72;
    if (e.kind === 'rect') {
      slide.addShape(pptx.ShapeType.rect, {
        x,y,w:e.w/72,h:e.h/72, fill:{color}, line:{transparency:100},
      });
    } else if (e.kind === 'line') {
      if (e.x === e.x2 && e.y === e.y2) continue;
      slide.addShape(pptx.ShapeType.line, {
        x,y,w:(e.x2-e.x)/72,h:(e.y2-e.y)/72,line:{color,width:e.stroke},
      });
    } else {
      slide.addText(e.text, {
        x, y:(e.y-e.size*.96)/72, w:e.w/72, h:e.size*1.25/72,
        fontFace:'Arial', fontSize:e.size, bold:e.bold, color,
        margin:0, paraSpaceAfter:0, paraSpaceBefore:0, valign:'middle', wrap:false, fit:'shrink',
      });
    }
  }
  return await pptx.write({outputType:'blob'}) as Blob;
}
