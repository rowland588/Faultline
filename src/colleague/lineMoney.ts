function booksOf(study: ToolStudy | undefined): ColleagueWorkbook[] {
  const w = (study?.facts as { workbooks?: unknown } | undefined)?.workbooks;
  return Array.isArray(w) ? w as ColleagueWorkbook[] : [];
}

/** Work the named line from the attached workbook. Figures come only from query_data. */
export async function investigateLineMoney(ctx: CapCtx, ask: LineMoneyAsk): Promise<LineMoneyOut> {
  const used: Used[] = [];
  const study = await getStudy(ctx.conversationId ?? '');
  const usable = booksOf(study as ToolStudy | undefined).filter(w => w.status === 'ready' || w.status === 'partial');
  if (!usable.length) {
    return {
      ok: false, used, says: [],
      reply: `The source rows are not in this chat. Attach the workbook that has Line, Shift, Product and the variance in money, and ask again. I will not present other charts as the reason ${ask.line} is losing money.`,
    };
  }
  const { profileHere } = await import('../lib/workbook/carry');
  const found: { book: ColleagueWorkbook; p: WorkbookProfile; fit: Fit }[] = [];
  for (const book of usable) {
    let p: WorkbookProfile;
    try { p = await profileHere(book.id, book.name); } catch { continue; }
    const fit = fitSheet(p);
    if (fit) found.push({ book, p, fit });
  }
  if (found.length !== 1) {
    const names = usable.map(w => `"${w.name}"`).join(', ');
    return {
      ok: false, used, says: [],
      reply: found.length === 0
        ? `None of the workbooks in this chat (${names}) has Line, Shift, Product and a money variance column together. I will not present other charts as the reason ${ask.line} is losing money.`
        : `More than one workbook in this chat can answer this (${found.map(f => `"${f.book.name}"`).join(', ')}). Say which file. I have not chosen one.`,
    };
  }
  const { book, p, fit } = found[0];
  const unit = /£/.test(fit.money.name) ? '£' : undefined;
  const base = { source: book.id, sheet: fit.sheet.name, measures: [{ op: 'sum', column: fit.money.name }] };
  const byLine = await call(ctx, 'query_data', {
    ...base, title: `${fit.money.name} by line`, groupBy: [fit.line.name], order: { by: 0 }, limit: 50,
  }, used);
  const byShift = await call(ctx, 'query_data', {
    ...base, title: `${fit.money.name} on ${ask.line} by shift`,
    filters: [{ column: fit.line.name, op: 'eq', value: ask.line }],
    groupBy: [fit.shift.name], derive: [{ as: 'share of the line', op: 'share', a: 0 }], order: { by: 0 }, limit: 50,
  }, used);
  const byProduct = await call(ctx, 'query_data', {
    ...base, title: `${fit.money.name} on ${ask.line} by product`,
    filters: [{ column: fit.line.name, op: 'eq', value: ask.line }],
    groupBy: [fit.product.name], derive: [{ as: 'share of the line', op: 'share', a: 0 }], order: { by: 0 }, limit: 50,
  }, used);
  if (!byLine.ok || !byShift.ok || !byProduct.ok) {
    const why = [byLine, byShift, byProduct].filter(r => !r.ok).map(r => r.ok ? '' : r.why).join(' ');
    return { ok: false, used, says: [], reply: `I could not work ${ask.line} from "${book.name}". ${why}` };
  }
  const idOf = (r: CapResult) => r.ok ? (r.data as { resultId?: string } | undefined)?.resultId : undefined;
  const shiftId = idOf(byShift), productId = idOf(byProduct);
  const charts: string[] = [];
  if (shiftId) {
    const chart = await call(ctx, 'make_chart', { resultId: shiftId, type: 'bar', title: `${fit.money.name} by shift on ${ask.line}`, ...(unit ? { unit } : {}) }, used);
    const cid = chart.ok ? (chart.data as { chartId?: string }).chartId : undefined;
    if (cid) charts.push(cid);
  }
  if (productId) {
    const chart = await call(ctx, 'make_chart', { resultId: productId, type: 'bar', title: `${fit.money.name} by product on ${ask.line}`, ...(unit ? { unit } : {}) }, used);
    const cid = chart.ok ? (chart.data as { chartId?: string }).chartId : undefined;
    if (cid) charts.push(cid);
  }
  const says = [byLine.says, byShift.says, byProduct.says];
  const gap = gapWords(p.sheets.map(s => s.name), fit.sheet.name);
  const finding = says.join('\n\n');
  const evidence = [idOf(byLine), shiftId, productId].filter((x): x is string => !!x);
  if (charts.length) {
    await call(ctx, 'build_report', {
      title: `${ask.line} variance`,
      form: 'presentation',
      sections: [
        { kind: 'finding', heading: 'Where it sits', text: finding, evidence },
        ...charts.map((chartId, i) => ({ kind: 'chart', heading: i === 0 ? 'By shift' : 'By product', chartId })),
        { kind: 'text', heading: 'What is not established', text: gap },
      ],
    }, used);
  }
  const reply = [
    `${ask.line} — where the variance sits, worked by the app from "${book.name}" › ${fit.sheet.name}, column "${fit.money.name}". This is not a cause.`,
    `By line:\n${byLine.says}`,
    `On ${ask.line}, by shift:\n${byShift.says}`,
    `On ${ask.line}, by product:\n${byProduct.says}`,
    gap,
  ].join('\n\n');
  return { ok: true, used, says, reply };
}
