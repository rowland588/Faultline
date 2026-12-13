// Select the job and medium independently. This describes what a useful
// instrument has to preserve. The author still chooses the process and content.
export function manufacturingDesign(words: string, kind: string) {
  const brief = words.replace(/\s+/g, ' ');
  const teaching =
    /training|guide|lesson|presentation|slide|course|letter|memo|sop|instruction|procedure|proposal|business case|briefing|handout/i.test(
      kind,
    ) ||
    /\b(?:training|teach|explain|how to|overview of|explanation|summari[sz]e|completed|findings|analysis of|results from|minutes of)\b/i.test(
      brief,
    );
  const confirmation =
    /\b(?:process confirmation|standard checks?|confirm (?:the )?process|layered process audit)\b/i.test(
      brief,
    );
  const meeting = /\b(?:meetings?|huddle|tier review|daily review|stand[ -]?up)\b/i.test(brief);
  const chart = /\b(?:spc|statistical process control|control charts?|i[- ]?mr|xmr|x[- ]?bar)\b/i.test(brief);
  const pairing = /\b(?:correlat\w*|relationship between|scatter plot)\b/i.test(brief);
  const active =
    !teaching &&
    !/\b(?:using|from|based on) (?:the |this |my )?(?:uploaded|attached|file|workbook|data|results|existing)\b/i.test(
      brief,
    );
  const capture =
    active &&
    (confirmation ||
      chart ||
      /\b(?:recording|tally|observation|capture|check|study|data collection|inspection|log) (?:sheet|form|log|card)\b|\b(?:form|logbook|checksheet)\b/i.test(
        brief,
      ) ||
      (/\b(?:record|measure|monitor|collect|log|sample|track|fill in|write down)\b/i.test(brief) &&
        /sheet|worksheet|form|field study|document|register/i.test(kind)));
  const digital =
    capture &&
    /\b(?:interactive|fillable in luna|digital|online (?:process confirmation |data collection )?(?:form|sheet|checklist)|fill (?:it |this |in )?(?:in |on )(?:luna|my phone|a tablet))\b/i.test(
      brief,
    ) &&
    !/\b(?:print\w*|pdf|paper|html|word|email|offline|excel|both|not (?:an? )?(?:online|digital|interactive))\b/i.test(
      brief,
    );
  const checks = confirmation && capture ? (meeting ? 'meeting' : 'process') : undefined;
  const plot =
    !capture || /\b(?:no|without) (?:any )?(?:plots?|charts?|graphs?)\b/i.test(brief)
      ? undefined
      : pairing
        ? 'Matched observations'
        : !chart
          ? undefined
          : /\b(?:defective|nonconforming|rejected units|pass[ /-]fail|reject rate|proportion rejected)\b/i.test(
                brief,
              )
            ? 'Fraction nonconforming'
            : /\b(?:defects?|nonconformities|defects per unit)\b/i.test(brief)
              ? 'Defects per unit'
              : /\b(?:subgroups?|samples? of \d+|x[- ]?bar)\b/i.test(brief)
                ? /\b(?:standard deviation|x[- ]?bar[ -]?s|(?:subgroups?|samples?) of (?:1[1-9]|[2-9]\d))\b/i.test(
                    brief,
                  )
                  ? 'Average and standard deviation'
                  : 'Average and range'
                : 'Individuals and moving range';
  const method = [
    'Design for the person actually doing the work. Decide what they must observe, decide or change, where the document is used, what evidence they need and how they will check the outcome. Make a usable instrument. Ground named standards, targets, limits and safety procedures in supplied evidence. Leave unknown settings blank. Ask one specific question only when an unknown changes the method. Use method_knowledge for unfamiliar manufacturing methods.',
    checks === 'meeting'
      ? 'Compare the agreed meeting routine with what actually happens. Include a table of check or standard, observed evidence, decision or gap, owner, due date and follow-up verification. Distinguish example checks from the agreed agenda. Do not invent attendees or decisions.'
      : checks === 'process'
        ? 'Observe work at the point of use. Include a table with step or check, expected standard, actual observation, deviation or response, owner and recheck. Identify product, shift and time. Leave site settings open. Refer deviations to the approved reaction plan.'
        : '',
    chart && !teaching
      ? 'Use time-ordered samples under comparable conditions. Distinguish measured values, defect counts and defective units. Capture the denominator for proportions or rates. Control limits require an approved stable baseline. Specification limits and targets are separate. Record signals and rechecks. Never invent plotted values.'
      : '',
    plot
      ? 'The app draws blank plotting grids from your table for ' +
        plot +
        '. Put sample or time first, then ' +
        (plot === 'Matched observations'
          ? 'the measured factor with unit, then the matched response with unit. Keep the actual reading distinct from any setpoint'
          : plot === 'Individuals and moving range'
            ? 'one actual measurement with unit and then moving range'
            : plot === 'Fraction nonconforming'
              ? 'number inspected, number nonconforming, then fraction nonconforming'
              : plot === 'Defects per unit'
                ? 'units inspected, defect count, then defects per unit'
                : 'individual readings or linked subgroup reference, subgroup size, mean and ' +
                  (plot.endsWith('range') ? 'range' : 'standard deviation')) +
        '. Put notes last. Explain how to derive each calculated column.'
      : '',
    /\b(?:capacity|bottleneck|cycle time|takt)\b/i.test(brief)
      ? 'Distinguish running from effective output. Compare assets on the same time and product basis. Separate blocked, starved and own losses and verify the constraint on the floor.'
      : '',
    /\b(?:oee|availability|performance efficiency)\b/i.test(brief)
      ? 'Use planned production time, runtime, ideal cycle, total output and good output. Keep time, speed and quality losses separate. Reconcile denominators before combining periods.'
      : '',
    /\b(?:changeover|smed)\b/i.test(brief)
      ? 'Use last good to first good under the agreed definition. Capture step times, overlap, internal and external tasks and the quality restart check.'
      : '',
    /\b(?:experiment|trial|countermeasure)\b/i.test(brief)
      ? 'Distinguish baseline, planned change, actual conditions, expected result, observations and repeat verification. Keep failed attempts.'
      : '',
    /\b(?:root cause|five whys|5 whys|fishbone)\b/i.test(brief)
      ? 'Separate observed effect from candidate causes. Require evidence for and against each and a way to test it.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');
  return { capture, digital, checks, plot, method };
}

export function instrumentGap(design: ReturnType<typeof manufacturingDesign>, fields: string[]) {
  const labels = fields.join(' ');
  const missing: string[] = [];
  const need = (re: RegExp, name: string) => {
    if (!re.test(labels)) missing.push(name);
  };
  if (design.checks) {
    need(/standard|check|expect|step|routine|requirement|criterion/i, 'the standard or check');
    need(/actual|observ|evidence|seen|found/i, 'an observation');
    need(/gap|decision|action|response|deviation|countermeasure/i, 'a decision or response');
    need(/owner|who|responsible|assigned/i, 'an owner');
    need(/verif|review|re-?check|follow.up|confirm/i, 'a recheck');
    if (design.checks === 'meeting') need(/due|date|when|deadline/i, 'a due date');
  }
  if (design.plot) {
    if (
      !/time|run|sample|subgroup|order|part|sequence|date|window|period|batch|lot|interval/i.test(fields[0])
    )
      missing.push('time or run first');
    if (fields.length < 3) missing.push('the measurements');
    if (
      design.plot === 'Matched observations' &&
      fields.slice(1, 3).some((f) => /notes?|time|set ?point|target|operator|shift|comments?|^id$/i.test(f))
    )
      missing.push('actual paired measures in columns two and three');
    if (design.plot === 'Individuals and moving range') need(/moving range|\bmr\b/i, 'moving range');
    if (design.plot.startsWith('Average')) {
      need(/mean|average|x.?bar/i, 'subgroup mean');
      need(design.plot.endsWith('range') ? /range|\br\b/i : /st(?:andard|d)|\bsd?\b/i, 'subgroup spread');
      need(/size|sample count|\bn\b/i, 'subgroup size');
    }
    if (['Fraction nonconforming', 'Defects per unit'].includes(design.plot)) {
      need(/inspected|exposure|checked|sample size|\bn\b/i, 'the inspected quantity');
      need(
        design.plot === 'Defects per unit'
          ? /defects?\b|nonconformities/i
          : /rejected|nonconforming|defectives?|fail/i,
        'the counted outcome',
      );
    }
  }
  return missing.length ? 'The form needs ' + missing.join(', ') + '. Revise the fields before saving.' : '';
}

// Ignore descriptions, metadata and instructions when checking the draft fields.
export function draftLabels(input: unknown): string[] {
  const read = (value: unknown, key: string): unknown =>
    value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined;
  const list = (value: unknown, key: string): unknown[] => {
    const x = read(value, key);
    return Array.isArray(x) ? x : [];
  };
  return list(input, 'sections')
    .flatMap((s) => list(s, 'fields'))
    .flatMap((f) => {
      const cols = list(f, 'columns');
      return (cols.length ? cols : [f])
        .map((c) => read(c, 'label'))
        .filter((x): x is string => typeof x === 'string');
    });
}
