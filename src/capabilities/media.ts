/* MEDIA — one ability. A film or an animation is a piece she makes and keeps in Artifacts.
 * A lesson she teaches, the calculated OEE example, or the chart already in the conversation.
 * Not the prepared demo clip, and not one film reused for every ask. */
import { anyone } from './access';
import { checkObject } from './check';
import type { Capability } from './types';

export const makeMedia: Capability = {
  name: 'make_media',
  title: 'Make a film or an animation',
  kind: 'local',
  validate: raw => checkObject(raw, {
    report: { kind:'string',label:'the exact document edition in this conversation',max:160 },
    subject: { kind: 'string', label: 'what it is about', max: 120 },
    turnId: { kind: 'string', label: 'the reply showing the charts', max: 120 },
    chartId: { kind: 'string', label: 'the selected chart and version', max: 120 },
    of: { kind: 'enum', label: 'of the chart already here', values: ['this', 'chart'] },
  }),
  allowed: anyone,
  async run(ctx, input: { report?:string; subject?: string; of?: 'this' | 'chart'; turnId?: string; chartId?: string }) {
    if (!ctx.conversationId) return { ok: false, why: 'A film is made in a conversation.' };
    // The lesson builder also creates documents through the capability registry. Load it once the registry is ready.
    const { makeLessonFilm } = await import('../colleague/lessonFilm');
    const made = await makeLessonFilm(ctx.conversationId, {
      document:!!input.report, report:input.report,
      subject: input.subject?.trim() ?? '', ofThis: !!(input.of || input.turnId || input.chartId),
      oneChart: input.of === 'chart', turnId: input.turnId, chartId: input.chartId,
    });
    if (made.kept) return { ok: true, says: made.words, refs: [], data: made.kept };
    if (made.film) return { ok: true, says: made.words, refs: [], data: made.film };
    if (!made.artifact) return { ok: false, why: made.words };
    const show = { kind: 'artifact' as const, id: made.artifact.id, label: made.artifact.title, href: `/ai?work=artifact:${encodeURIComponent(made.artifact.id)}` };
    return { ok: true, says: made.words, refs: [show], show, data: { artifactId: made.artifact.id } };
  },
};
