import type { jsPDF } from 'jspdf';

export type Pair = { at: number; seen: number; speed: number; input: number; waste: number };
export const illustration: Pair[] = [110, 120, 135, 150, 155, 145, 125, 115].map((speed, i) => ({
  at: 490 + i * 10,
  seen: 495 + i * 10,
  speed,
  input: 200,
  waste: [2.2, 2.8, 3.8, 5.8, 6.4, 5.2, 3.2, 2.6][i],
}));
const clock = (time: number) =>
  [Math.floor(time / 60) % 24, time % 60].map((x) => String(x).padStart(2, '0')).join(':');
const rate = (p: Pair) => 100 * (p.waste / p.input);
const ink = '#112C46',
  quiet = '#446078',
  blue = '#1563CD',
  teal = '#007569',
  purple = '#6545BD';
const axis = (xs: number[], time = false) => {
  const lo = Math.min(...xs),
    hi = Math.max(...xs);
  const raw = Math.max(1e-10, (hi - lo || Math.max(Math.abs(hi) * 0.2, 1)) / 4);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = time
    ? Math.max(1, Math.ceil(raw / 5) * 5)
    : ([1, 2, 2.5, 5, 10].find((n) => n * mag >= raw) ?? 10) * mag;
  const min = Math.floor(lo / step) * step;
  const max = Math.max(min + step * 2, Math.ceil(hi / step) * step);
  return {
    pos: (v: number) => (v - min) / (max - min),
    ticks: Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step),
  };
};
export function studyPlots(rows: Pair[]) {
  const time = axis(
      rows.flatMap((p) => [p.at, p.seen]),
      true,
    ),
    speed = axis(rows.map((p) => p.speed)),
    waste = axis(rows.map(rate));
  return [
    {
      title: 'Running speed',
      colour: blue,
      x: time,
      y: speed,
      values: rows.map((p) => [p.at, p.speed]),
      label: 'Window end',
    },
    {
      title: 'Waste rate (%)',
      colour: teal,
      x: time,
      y: waste,
      values: rows.map((p) => [p.seen, rate(p)]),
      label: 'Waste collected',
    },
    {
      title: 'Waste (%) by speed',
      colour: purple,
      x: speed,
      y: waste,
      values: rows.map((p) => [p.speed, rate(p)]),
      label: 'Running speed',
    },
  ].map((plot, i) => ({
    ...plot,
    points: (i === 2 ? plot.values : [...plot.values].sort((a, b) => a[0] - b[0])).map(([x, y]) => [
      plot.x.pos(x),
      1 - plot.y.pos(y),
    ]),
    xLabels: plot.x.ticks.map((x) => ({
      pos: plot.x.pos(x),
      value: i < 2 ? clock(x) : String(+x.toPrecision(7)),
    })),
    yLabels: plot.y.ticks.map((y) => ({ pos: 1 - plot.y.pos(y), value: String(+y.toPrecision(7)) })),
  }));
}

export function chartMarkup(rows: Pair[]) {
  if (!rows.length) return '<p>Enter a matched run to draw your charts.</p>';
  return studyPlots(rows)
    .map((p, i) => {
      const points = p.values.map(([x, y]) => [43 + 277 * p.x.pos(x), 37 + 117 * (1 - p.y.pos(y))]);
      const text = (x: number, y: number, s: string, anchor = 'middle') =>
        '<text x="' +
        x +
        '" y="' +
        y +
        '" text-anchor="' +
        anchor +
        '" fill="' +
        quiet +
        '" font-size="11">' +
        s +
        '</text>';
      return (
        '<svg data-study-plot="' +
        i +
        '" role="img" aria-label="' +
        p.title +
        '" viewBox="0 0 350 204" style="display:block;width:100%;background:white;border-radius:12px"><text x="16" y="21" font-size="14" font-weight="bold" fill="' +
        p.colour +
        '">' +
        p.title +
        '</text>' +
        p.yLabels
          .map(
            (l) =>
              '<path d="M43 ' +
              (37 + 117 * l.pos) +
              ' h277" stroke="#dbe4ed"/>' +
              text(35, 41 + 117 * l.pos, l.value, 'end'),
          )
          .join('') +
        p.xLabels.map((l) => text(43 + 277 * l.pos, 172, l.value)).join('') +
        text(182, 194, p.label) +
        (i === 2
          ? ''
          : '<polyline fill="none" stroke="' +
            p.colour +
            '" stroke-width="2.6" points="' +
            [...points]
              .sort((a, b) => a[0] - b[0])
              .map((q) => q.join(','))
              .join(' ') +
            '"/>') +
        points
          .map(
            ([x, y], n) =>
              '<circle cx="' +
              x +
              '" cy="' +
              y +
              '" r="5" fill="' +
              p.colour +
              '" stroke="white" stroke-width="1.4"><title>Run ' +
              (n + 1) +
              ' · ' +
              (i === 2 ? String(p.values[n][0]) : clock(p.values[n][0])) +
              ' · ' +
              Number(p.values[n][1].toFixed(3)) +
              '</title></circle>',
          )
          .join('') +
        '</svg>'
      );
    })
    .join('');
}

export function workedPlots() {
  return (
    '<section data-plot-example style="background:#eaf1f7;padding:16px;border-radius:16px;margin:15px 0"><div style="font-weight:700;color:#415d78;letter-spacing:1px;font-size:12px">WORKED EXAMPLE · FICTIONAL READINGS</div><h2 style="color:#112c46;margin:9px 0;font-size:21px">Does waste rise when the line speeds up?</h2><p data-plot-summary>In this example, waste peaks at 3.2% five minutes after the fastest run. The two time plots share a clock. Each purple dot pairs a speed with the waste from the same material.</p><div data-study-charts style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(265px,100%),1fr));gap:10px">' +
    chartMarkup(illustration) +
    '</div><p>Speed in packs/min. Each example run uses 200 kg. At 155 packs/min, 6.4 kg was discarded. Compare similar runs and check other changes before drawing a conclusion.</p></section>'
  );
}

export function workedPage(pdf: jsPDF) {
  const label = (
    s: string,
    x: number,
    y: number,
    size = 10,
    colour = ink,
    bold = false,
    align: 'left' | 'center' | 'right' = 'left',
  ) => {
    pdf.setTextColor(colour);
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.text(s, x, y, { align });
  };
  pdf.setFillColor(ink);
  pdf.rect(0, 0, 297, 36, 'F');
  label(
    'LUNA    /    WORKED EXAMPLE                                     FICTIONAL DATA    /    KEEP SEPARATE FROM THE TRIAL',
    12,
    11,
    10,
    '#96F2DC',
    true,
  );
  label('Does waste rise when the line speeds up?', 12, 26, 21, '#FFFFFF', true);
  const plots = studyPlots(illustration);
  plots.forEach((plot, i) => {
    const x = i < 2 ? 24 : 177,
      y = i === 1 ? 117 : 57,
      w = i < 2 ? 116 : 103,
      h = i < 2 ? 31 : 71;
    label(
      [
        '01   Running speed  (packs/min)',
        '02   Waste rate  (% of input)',
        '03   Waste rate (%) by running speed',
      ][i],
      x - 10,
      y - 9,
      12,
      plot.colour,
      true,
    );
    pdf.setLineWidth(0.18);
    pdf.setDrawColor('#CFDDE8');
    for (const p of plot.yLabels) {
      pdf.line(x, y + h * p.pos, x + w, y + h * p.pos);
      label(p.value, x - 3, y + h * p.pos + 1, 9, quiet, false, 'right');
    }
    for (const p of plot.xLabels) {
      pdf.line(x + w * p.pos, y, x + w * p.pos, y + h);
      label(p.value, x + w * p.pos, y + h + 6, 9, quiet, false, 'center');
    }
    label(
      ['Window end', 'Waste collected', 'Speed (packs/min)'][i],
      x + w / 2,
      y + h + 12,
      9,
      quiet,
      false,
      'center',
    );
    pdf.setDrawColor(plot.colour);
    pdf.setFillColor(plot.colour);
    pdf.setLineWidth(0.8);
    plot.points.forEach(([px, py], j) => {
      const a = x + px * w,
        b = y + py * h;
      if (i < 2 && j) {
        const prev = plot.points[j - 1];
        pdf.line(x + prev[0] * w, y + prev[1] * h, a, b);
      }
      pdf.circle(a, b, i < 2 ? 1.45 : 2, 'F');
    });
  });
  label('Each dot pairs one run with its downstream waste.', 167, 151, 10, quiet);
  label('At 155 packs/min, 6.4 kg out of 200 kg was waste.', 167, 158, 10, ink, true);
  pdf.setFillColor('#E3F5F1');
  pdf.roundedRect(11, 167, 275, 34, 3, 3, 'F');
  label('08:50   /   155 packs/min', 17, 178, 12, blue, true);
  label('08:55   /   3.2% waste', 112, 178, 12, teal, true);
  label('What to check on the line', 196, 178, 12, ink, true);
  label('Speed peaks in the fifth window.', 17, 187, 10);
  label('Track the material to the waste point.', 17, 193, 10);
  label('Here the delay is five minutes.', 112, 187, 10);
  label('Measure it for your own process.', 112, 193, 10);
  label('Check stops, settings and product mix.', 196, 187, 10);
  label('This pattern alone cannot prove cause.', 196, 193, 10);
}

// The parent owns input handling. The document iframe retains its script-free sandbox.
export function bindStudyPlot(doc: Document) {
  const example = doc.querySelector<HTMLElement>('[data-plot-example]');
  if (!example || doc.querySelector('[data-plot-try]')) return;
  const panel = doc.createElement('details');
  panel.dataset.plotTry = 'true';
  panel.innerHTML =
    '<summary style="cursor:pointer;font-weight:700;color:#1557ab;padding:12px 0">Plot your own readings</summary><p>Quick check only. Use the workbook to keep your readings. Use one shift and the same speed unit for every run.</p><div data-my-plots style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(265px,100%),1fr));gap:10px"></div><p data-pair-info role="status"></p><div class="scroll"><table style="min-width:640px"><thead><tr><th>Run</th><th>Window end</th><th>Waste seen</th><th>Speed</th><th>Input kg</th><th>Waste kg</th><th>Waste %</th></tr></thead><tbody></tbody></table></div><button type="button" style="font:inherit;margin:8px 0;padding:10px">Add a run</button>';
  const body = panel.querySelector('tbody');
  const plots = panel.querySelector<HTMLElement>('[data-my-plots]');
  const status = panel.querySelector('[data-pair-info]');
  if (!body || !plots || !status) return;
  const add = () => {
    const tr = body.insertRow();
    const n = body.rows.length;
    tr.insertCell().textContent = String(n);
    for (const [i, label] of ['Window end', 'Waste seen', 'Speed', 'Input kg', 'Waste kg'].entries()) {
      const input = doc.createElement('input');
      input.setAttribute('aria-label', label + ' run ' + n);
      input.type = i < 2 ? 'time' : 'number';
      if (i >= 2) {
        input.step = 'any';
        input.min = '0';
        input.inputMode = 'decimal';
      }
      input.style.cssText =
        'font-size:16px;width:100%;min-width:72px;padding:8px 3px;box-sizing:border-box;border:1px solid #adc1d0;border-radius:5px';
      tr.insertCell().append(input);
    }
    tr.insertCell();
  };
  const update = () => {
    const rows: Pair[] = [];
    let incomplete = 0;
    for (const row of Array.from(body.rows)) {
      const cells = Array.from(row.querySelectorAll('input'));
      const [end, collection, speed, input, waste] = cells.map((el) => el.valueAsNumber);
      row.cells[6].textContent = '';
      if (cells.every((c) => !c.value && !c.validity.badInput)) continue;
      const at = end / 60000,
        seen = collection / 60000;
      if (
        ![at, seen, speed, input, waste].every(Number.isFinite) ||
        seen < at ||
        speed < 0 ||
        speed > 1e9 ||
        input <= 0 ||
        waste < 0 ||
        waste > input
      ) {
        row.cells[6].textContent = 'Check';
        incomplete++;
        continue;
      }
      const pair = { at, seen, speed, input, waste };
      row.cells[6].textContent = rate(pair).toFixed(2) + '%';
      rows.push(pair);
    }
    plots.innerHTML = chartMarkup(rows);
    status.textContent =
      rows.length +
      ' matched runs plotted.' +
      (incomplete
        ? ' Check ' +
          incomplete +
          ' incomplete or invalid runs. Use times on the same day and waste no greater than input.'
        : '');
  };
  add();
  add();
  add();
  update();
  panel.addEventListener('input', update);
  panel.addEventListener('toggle', () => {
    example.hidden = panel.open;
  });
  panel.querySelector('button')?.addEventListener('click', add);
  example.before(panel);
}
