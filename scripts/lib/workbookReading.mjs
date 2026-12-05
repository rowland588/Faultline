/** Read the analysis persisted by the real attachment flow while the conversation shows a short receipt. */
export function savedWorkbookReading(page, name) {
  return page.evaluate(async name => {
    const { listAllStudies } = await import('/src/db.ts');
    const looks = (await listAllStudies()).filter(s => !s.deletedAt).flatMap(s => s.facts.looks ?? []);
    const reading = looks.filter(l => l.name === name).sort((a, b) => b.at - a.at)[0];
    if (!reading) throw new Error('Missing saved reading for ' + name);
    return reading.parts.map(p => p.text).join('\n');
  }, name);
}
