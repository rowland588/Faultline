import type { Chart, DataResult, ReportSection } from './outputs';
import { chartNow } from './outputs';

interface Topic { key:string; label:string; metrics:Set<string>; results:Set<string> }

const subjects:ReadonlyArray<[string,RegExp]> = [
  ['Downtime',/\b(?:downtime|lost time|charged (?:stop )?minutes|stoppages?|stop minutes)\b/i],
  ['Giveaway',/\b(?:giveaway|overfill|excess grams)\b/i],
  ['Waste',/\b(?:waste|scrap|disposal)\b/i],
  ['Yield',/\byield\b/i],
  ['Production',/\b(?:good units|actual units|planned units|planned packs|produced|throughput|production|output|order releases)\b/i],
  ['OEE',/\b(?:OEE|overall equipment effectiveness)\b/i],
  ['Quality',/\b(?:defects?|rejects?|rejections?|inspection|quality)\b/i],
  ['Cost',/\b(?:cost|spend|margin|variance £)\b/i],
];

export function dashboardViews(results:readonly DataResult[]) {
  const groups=new Map<string,Topic>();
  for(const r of results) {
    const sheet=r.source.sheet || r.result.sheet;
    for(const [index,measure] of r.result.measures.entries()) {
      const match=subjects.find(([,pattern])=>pattern.test(measure)) ?? subjects.find(([,pattern])=>pattern.test(sheet))
        ?? (/^(?:sum of )?(?:minutes|duration)$/i.test(measure) && /\b(?:stop|stops|downtime)\b/i.test(r.source.name+' '+sheet) ? subjects[0] : undefined);
      const label=match?.[0] ?? (sheet && !/^sheet\s*\d+$/i.test(sheet) ? sheet : r.source.name);
      const key=match ? 'topic:'+label : JSON.stringify([r.source.sourceId ?? r.source.id,sheet]);
      const topic=groups.get(key) ?? {key,label,metrics:new Set<string>(),results:new Set<string>()};
      topic.metrics.add(r.id+'/'+index);
      topic.results.add(r.id);
      groups.set(key,topic);
    }
  }
  const topics=[...groups.values()];
  return topics.map((t,index)=>({...t,id:'topic-'+(index+1),
    label:topics.some(other=>other!==t && other.label===t.label) ? t.label+' · '+results.find(r=>t.results.has(r.id))?.source.name : t.label}));
}

export function dashboardSectionResults(section:ReportSection,charts:ReadonlyMap<string,Chart>) {
  const chart=section.chartId ? charts.get(section.chartId) : undefined;
  const spec=chart && chartNow(chart);
  return [section.resultId,spec?.resultId,spec?.compareResultId,...(section.evidence ?? [])].filter((id):id is string=>!!id);
}
