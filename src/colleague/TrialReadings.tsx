import type { TrialReading } from './paperTrial';

function TrialPlot({ plot }: { plot: NonNullable<TrialReading['plot']> }) {
  const { points, xLabel, yLabel } = plot;
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const lowX = Math.min(...xs),
    highX = Math.max(...xs),
    lowY = Math.min(...ys),
    highY = Math.max(...ys);
  const x = (n: number) => (lowX === highX ? 192 : 56 + (270 * (n - lowX)) / (highX - lowX));
  const y = (n: number) => (lowY === highY ? 96 : 158 - (124 * (n - lowY)) / (highY - lowY));
  const value = (n: number) => String(Number(n.toPrecision(4)));
  return (
    <figure className="trial-plot">
      <figcaption>
        {yLabel} by {xLabel.toLowerCase()}
      </figcaption>
      <svg
        role="img"
        aria-label={
          points.length + ' matched runs. Horizontal axis, ' + xLabel + '. Vertical axis, ' + yLabel + '.'
        }
        viewBox="0 0 360 196"
        fontSize="12"
        fill="currentColor"
      >
        {[...new Set([lowY, (lowY + highY) / 2, highY])].map((n) => (
          <g key={n}>
            <line x1="50" x2="336" y1={y(n)} y2={y(n)} stroke="currentColor" opacity=".2" />
            <text x="43" y={y(n) + 4} textAnchor="end">
              {value(n)}
            </text>
          </g>
        ))}
        {[...new Set([lowX, (lowX + highX) / 2, highX])].map((n) => (
          <text key={n} x={x(n)} y="181" textAnchor="middle">
            {value(n)}
          </text>
        ))}
        {points.map((p) => (
          <circle key={p.run} r="5" cx={x(p.x)} cy={y(p.y)} fill="#14837d" stroke="currentColor">
            <title>
              {'Run ' + p.run + ' · ' + xLabel + ' ' + value(p.x) + ' · ' + yLabel + ' ' + value(p.y)}
            </title>
          </circle>
        ))}
      </svg>
    </figure>
  );
}
export function TrialReadings({ trial }: { trial: TrialReading }) {
  return (
    <>
      {trial.confirmed && trial.plot && trial.plot.points.length > 1 && <TrialPlot plot={trial.plot} />}
      {trial.confirmed && trial.otherPlot && trial.otherPlot.points.length > 1 && <TrialPlot plot={trial.otherPlot} />}
      <details className="paper-readings" open={!trial.confirmed}>
        <summary>
          {trial.confirmed ? 'Checked readings' : 'Check the handwriting'} · {trial.rows.length}{' '}
          {trial.rows.length === 1 ? 'run' : 'runs'}
        </summary>
        {trial.brief && (
          <p>
            <strong>Original request</strong> · {trial.brief}
          </p>
        )}
        <p>{trial.units || 'Units not written on the page'}</p>
        <div tabIndex={0} role="region" aria-label="Readings from the trial photographs">
          <table>
            <thead>
              <tr>
                <th>Photo</th>
                {trial.columns.map((label, i) => (
                  <th key={i}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {trial.rows.map((row) => (
                <tr key={row.run}>
                  <td>
                    {row.photo}
                    {row.excluded ? ' · Excluded' : ''}
                  </td>
                  <th scope="row">{row.run}</th>
                  {row.cells.map((cell, i) => (
                    <td key={i}>
                      {trial.check?.run === row.run && trial.check.column === i + 1 ? (
                        <mark>{cell && cell !== '?' ? cell : 'Check'}</mark>
                      ) : cell === '?' ? (
                        <mark>Unclear</mark>
                      ) : (
                        cell || '—'
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
