/* A study's own picture for a slide. The limits and the sentence stay in the tool. */
import { getStudy } from '../../db';
import { capabilityPictureSvg } from '../../tools/capability/capabilityPicture';
import { sample, sampleSays } from '../../tools/capability/sample';
import { chartFigures, chartSays } from '../../tools/chart/chart';
import { controlChartSvg } from '../../tools/chart/chartPicture';

export interface StudyPicture { svg: string; caption: string; source: string }
export interface StudySlide { svg: string; caption?: string; why?: string; source?: string }

export async function studyPictures(report: { sections: { kind: string; studyId?: string; picture?: string }[] }): Promise<Map<string, StudySlide>> {
  const out = new Map<string, StudySlide>();
  for (const s of report.sections) {
    if (s.kind !== 'chart' || !s.studyId || (s.picture !== 'control' && s.picture !== 'capability')) continue;
    const key = `${s.picture}:${s.studyId}`;
    if (out.has(key)) continue;
    const pic = await studyPicture(s.studyId, s.picture);
    out.set(key, 'why' in pic ? { svg: '', why: pic.why } : { svg: pic.svg, caption: pic.caption, source: pic.source });
  }
  return out;
}

export async function studyPicture(studyId: string, picture: 'control' | 'capability'): Promise<StudyPicture | { why: string }> {
  const study = await getStudy(studyId);
  if (!study) return { why: 'That study is not on this device.' };
  if (picture === 'control') {
    const agreed = study.agreed?.chart;
    if (!agreed) return { why: 'That study has no control chart. The slide does not draw a different graph in its place.' };
    const figures = chartFigures(agreed, study.facts.readings ?? []);
    const said = chartSays(figures, agreed);
    const svg = controlChartSvg(figures, agreed, said.text, true);
    if (!svg) return { why: 'That control chart has no readings to draw.' };
    return { svg, caption: said.text, source: study.name };
  }
  const agreed = study.agreed?.readings;
  if (!agreed) return { why: 'That study has no capability plot. The slide does not draw a different graph in its place.' };
  if (agreed.kind !== 'limits' && agreed.kind !== 'packers') return { why: 'That capability study is not the readings plot. The slide carries the dots and the histogram only.' };
  const readings = study.facts.readings ?? [];
  const figures = sample(agreed, readings);
  const said = sampleSays(figures, agreed);
  const svg = capabilityPictureSvg(figures, agreed, readings, said, true);
  if (!svg) return { why: 'That capability study has no readings to draw.' };
  return { svg, caption: said.text, source: study.name };
}
