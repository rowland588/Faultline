import { handScope } from '../capabilities/hand';
import { customerKey } from '../lib/customers';
import type { CapCtx } from '../capabilities/types';
import { loadMethodReport } from '../project/method/reportData';
import { pdfFileName } from '../lib/fileName';
import { heading, text } from '../lib/report/blocks';
import { chooseDensity, pour, type Block } from '../lib/report/flow';
import { deliverPdf, loadPdfLib, titlePdf } from '../lib/savePdf';
import { todayISO } from '../lib/weeks';
import { accessibleProject, readProjectDashboard } from './projectDashboardWatch';
import { shiftComparison } from './projectShiftWatch';
import { customerOfFolder, folderTitle, type LunaFolderFacts } from './lunaFolder';
import { filesInHand } from './filesInHand';
import { saysOf } from './knows';

export async function saveProjectOverview(folderId: string, ctx: CapCtx) {
  const folder = await accessibleProject(folderId);
  if (!folder) throw new Error('Open an active project to download its overview.');
  const facts = folder.facts as LunaFolderFacts;
  const title = folderTitle(folder);
  const date = todayISO();
  const blocks: Block[] = [heading(title, 'Project overview · ' + date)];
  if (facts.goal) blocks.push(heading('Goal'), text({ text: facts.goal }));
  const scope = await handScope();
  const methodId = facts.faultlineProjectId;
  if (methodId) {
    const clients = scope.projectClients(methodId);
    const customer = customerKey(customerOfFolder(folder));
    if (!scope.project(methodId) || (customer && (!clients.length || clients.some(c => customerKey(c) !== customer)))) {
      throw new Error('The method is outside this project’s customer scope.');
    }
  }
  const method = methodId ? await loadMethodReport(methodId) : undefined;
  if (method) {
    blocks.push(heading(method.method.name), text({ text: method.report.dash.says }));
    for (const finding of method.report.dash.findings) blocks.push(heading(finding.title, finding.section), text({ text: finding.says }));
    const measured = method.report.sections.find(s => s.id === 'measured-action-outcomes');
    if (measured) {
      blocks.push(heading(measured.title));
      for (const item of measured.items) if (item.kind === 'facts') {
        for (const [label, value] of item.rows) blocks.push(text({ text: label + ' · ' + value }));
      }
    }
    if (facts.shiftWatch) {
      const comparison = shiftComparison(method.paper.studies, facts.shiftWatch);
      blocks.push(heading('Shift OEE'));
      if (comparison) for (const [label, row] of [['Baseline', comparison.baseline], ['Latest', comparison.latest]] as const) {
        blocks.push(text({ text: `${label}: ${row.value.toFixed(2)}% · ${row.source}` }));
      }
      else blocks.push(text({ text: 'The saved shift is unavailable.' }));
    }
  }
  const files = (await filesInHand()).filter(f => (f.facts.projectId ?? f.facts.folderId) === folderId);
  for (const watch of facts.dashboardWatches ?? []) {
    blocks.push(heading(watch.title, 'Baseline saved ' + new Date(watch.at).toLocaleDateString('en-GB')));
    try {
      const reading = await readProjectDashboard(ctx, folderId, watch);
      for (const m of reading.metrics) blocks.push(text({ text: `${m.label} · Baseline ${m.baseline} · Latest ${m.latest}` }));
    } catch {
      for (const m of watch.metrics) blocks.push(text({ text: `${m.label} · Baseline ${m.value} · Latest unavailable` }));
    }
  }
  if (files.length) {
    blocks.push(heading('What the files show'));
    for (const f of files) blocks.push(text({ text: [f.facts.fileName, saysOf(f)].filter(Boolean).join(' · ') }));
  }
  if (facts.visitNotes?.length) {
    blocks.push(heading('Visit observations', 'Reported on site'));
    for (const n of facts.visitNotes) blocks.push(text({ text: `${new Date(n.at).toLocaleDateString('en-GB')} · ${n.text}` }));
  }
  if (blocks.length === 1) blocks.push(text({ text: 'This project has no saved findings yet.' }));
  const { jsPDF } = await loadPdfLib();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  titlePdf(doc, title + ' — project overview');
  const frame = { doc, x: 36, w: 523, top: 36, bottom: 788 };
  const density = await chooseDensity(frame, () => blocks);
  await pour({ ...frame, density, dry: false }, blocks, () => doc.addPage('a4', 'portrait'));
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page); doc.setFontSize(8);
    doc.text(`Luna · Project overview · ${date} · ${page} / ${pages}`, 36, 820);
  }
  await deliverPdf(doc, pdfFileName(title, 'project overview', date));
}
