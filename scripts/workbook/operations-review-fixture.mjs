// Synthetic only. Two workbooks with different row grains and an independently
// worked answer. Reuse in browser, workbook and real-model commissioning checks.
import XLSX from 'xlsx';

const mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function workbook(name, sheet, rows) {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), sheet);
  return {name, mimeType, buffer:XLSX.write(book,{type:'buffer',bookType:'xlsx'})};
}

export function operationsReviewFiles(firstLineAOutput=80) {
  const day = new Date(Date.UTC(2026,11,7,12));
  return [
    workbook('Packing plan.xlsx','Daily',[
      ['Day','Line','Good units','Planned units'],
      [day,'Line A',firstLineAOutput,100], [day,'Line B',180,200], [day,'Line A',10,20], [day,'Line C',55,50],
    ]),
    workbook('Stop events.xlsx','Events',[
      ['Day','Line','Reason','Minutes'],
      [day,'Line A','Film',11], [day,'Line A','Feed',9], [day,'Line B','Seal',35],
    ]),
  ];
}

export const operationsReviewRequest =
  'Which lines missed plan in December 2026, where did we lose the most time, and what should I investigate first? Show me on this dashboard.';

export const expectedOperationsReview = {
  goodUnits:325, plannedUnits:370, netShortfall:45, totalBelowPlanOnMissingLines:50,
  attainmentPctToTwoDecimals:87.84, recordedStopMinutes:55,
  lines:[
    {line:'Line A',goodUnits:90,plannedUnits:120,attainmentPct:75,shortfall:30,recordedStopMinutes:20},
    {line:'Line B',goodUnits:180,plannedUnits:200,attainmentPct:90,shortfall:20,recordedStopMinutes:35},
    {line:'Line C',goodUnits:55,plannedUnits:50,attainmentPct:110,shortfall:-5,recordedStopMinutes:null},
  ],
};
