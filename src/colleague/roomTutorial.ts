/** The room story. Prepared material, told in order, in the tools Luna already uses. */
export const roomLessons = [
  {
    id: 'sources',
    title: 'Bring your data to Luna',
    shows: 'The records land in the result table.',
    match: /connect|source files?|upload|sharepoint|onedrive/i,
    example: 'Read this packing stop log',
    voice:
      'Hold on. Here we go. I’m Luna. I take the data. A workbook you hand me, or a source you connect. These five stops are in. Ready to work.',
  },
  {
    id: 'losses',
    title: 'Find and chart the losses',
    shows: 'The chart draws itself from those minutes.',
    match: /charts?|graphs?|analyse|analyze|analysis|losses/i,
    example: 'Where did we lose time?',
    voice:
      'I work it. I group the stops, add the minutes, and rank them. This is my chart. The longest bar is where the time sits. It is not yet why.',
  },
  {
    id: 'sop',
    title: 'From uploaded document to SOP',
    shows: 'The steps arrive, wording kept, each one still pointing at its page.',
    match: /sop|procedure|standard work|work instructions/i,
    example: 'Turn this document into an SOP',
    voice:
      'I write the training. Give me a procedure and I turn it into steps. Watch them come in. The wording stays. Each step still points at its page.',
  },
  {
    id: 'handover',
    title: 'Give the next shift a useful handover',
    shows: 'The briefing takes the screen. Same minutes, the chart, one check.',
    match: /hand.?over|report|presentation|artifact/i,
    example: 'Make a shift handover',
    voice:
      'I brief the next shift. The same minutes, the chart, and one check. It comes up on the screen. For slides from the same figures, say present this to the shift leaders. I will save the briefing in Artifacts.',
  },
  {
    id: 'tracker',
    title: 'A dashboard that changes with the numbers',
    shows: 'The dashboard. Change a reading and the chart changes with it.',
    match: /kpi|html tracker|live html|interactive dashboard/i,
    example: 'Build an HTML tracker for my weekly KPIs',
    voice:
      'Ask me for an HTML tracker for a measure that matters. Here is a working one, already organised. I will add a week and the chart will update. You can enter a reading, or ask me to save the tracker to Artifacts.',
  },
  {
    id: 'evidence',
    title: 'Trace a finding to its evidence',
    shows: 'The rows behind the bar. They do not say the cause.',
    match: /evidence|original|stop log|source record/i,
    example: 'Show the records behind jams',
    voice:
      'I open the records behind the bar, so you can challenge the finding. The timestamps say when. To establish why, I would ask for an observation from the floor.',
  },
  {
    id: 'projects',
    title: 'Turn a loss into a recovery project',
    shows: 'The finding, the action and the check, held together.',
    match: /project|recovery|dmaic|actions?/i,
    example: 'Start a Line Recovery project',
    voice:
      'I hold the recovery in one place. The finding, the action and the check. Every recovery starts with Loss Engine. Here is how that looks for the bagger.',
  },
  {
    id: 'tools',
    title: 'Choose a tool for the question',
    shows: 'Theoretical rate. The slowest is a candidate, not a proof.',
    match: /tools?|capacity|bottleneck/i,
    example: 'Show me how to find the bottleneck',
    voice:
      'I bring the tool the question needs. With the same pack on each machine, the bagger has the lowest theoretical rate. That is a candidate. On the floor I would look for a queue in front of it, then test whether relieving it raises good output from the whole line.',
  },
  {
    id: 'training',
    title: 'Create a lesson people can use',
    shows: 'A lesson. A general subject, not a finding about this line.',
    match: /training|teach|lesson|theory of constraints/i,
    example: 'Make a presentation explaining the Theory of Constraints',
    voice:
      'I teach a subject when you ask. Here is the opening of a Theory of Constraints lesson. A general lesson can start with a topic. Instructions for your machine need your source material.',
  },
  {
    id: 'followup',
    title: 'Track what changes',
    shows: 'The rule for the next reading. Not a new conclusion.',
    match: /monitor|track|dashboard|schedule|email|follow.?up/i,
    example: 'Show me how to track this loss',
    voice:
      'I can watch the same measure again. A snapshot is what you know today. The next reading is compared with it. A movement is not yet a cause.',
  },
] as const;
export type LessonId = (typeof roomLessons)[number]['id'];
export const lessonAt = (index: number) => roomLessons[Math.max(0, Math.min(index, roomLessons.length - 1))];
