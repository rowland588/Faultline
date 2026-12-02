/** Each chapter names the request, then shows the view that request opens. */
export const roomLessons = [
  {
    id: 'video',
    title: 'OEE in motion',
    shows: 'The film view. She can keep the conversation going while it plays.',
    match: /video|film|movie/i,
    example: 'Make me a short training video on OEE',
    voice:
      'Hi everyone, I’m Luna. The missing 129 packs. Watch this prepared packing-line lesson and decide which loss you would investigate first.',
  },
  {
    id: 'sop',
    title: 'From uploaded document to SOP',
    shows: 'The document view. The wording stays. Each step still points at its page.',
    match: /sop|procedure|standard work|work instructions/i,
    example: 'Turn this document into an SOP',
    voice:
      'Give me a procedure and say “turn this into an SOP”. Watch this sample document open. I’m extracting its numbered steps now, preserving the original wording and linking each step to its page. This draft is ready for review.',
  },
  {
    id: 'tracker',
    title: 'A dashboard that changes with the numbers',
    shows: 'The dashboard view. Change a reading and the chart changes with it.',
    match: /kpi|html tracker|live html|interactive dashboard/i,
    example: 'Build an HTML tracker for my weekly KPIs',
    voice:
      'Ask me for an HTML tracker for a measure that matters to you. Here is a working one. I’ll add a week and the chart will update. You can switch measures, enter your own demo reading, or ask me to save the tracker to Artifacts.',
  },
  {
    id: 'sources',
    title: 'Bring your data to Luna',
    shows: 'The data view. Five fictional stops. Day, machine, loss and minutes.',
    match: /connect|source files?|upload|sharepoint|onedrive/i,
    example: 'Read this packing stop log',
    voice:
      'Hi everyone. I’m Luna. I can read a workbook you upload or a source you connect, such as SharePoint. Say “read this packing stop log”. Here are the records I’ll use today. This is demo data. You can interrupt me or say next.',
  },
  {
    id: 'losses',
    title: 'Find and chart the losses',
    shows: 'The chart view. The longest bar is where the time sits, not why it was lost.',
    match: /charts?|graphs?|analyse|analyze|analysis|losses/i,
    example: 'Where did we lose time?',
    voice:
      'Ask “where did we lose time?” I group the recorded stops by reason, add the minutes and rank them. Pick a bar by saying its name. You can also ask your own question about this log.',
  },
  {
    id: 'evidence',
    title: 'Trace a finding to its evidence',
    shows: 'The evidence view. These rows add up to the bar. They do not say the cause.',
    match: /evidence|original|stop log|source record/i,
    example: 'Show the records behind jams',
    voice:
      'Say “show the records behind jams”. I open the entries that make up the total, so you can challenge the finding. The timestamps tell us when. To establish why, I would ask for an observation from the floor.',
  },
  {
    id: 'projects',
    title: 'Turn a loss into a recovery project',
    shows: 'The project view. The finding, the action and the check stay together.',
    match: /project|recovery|dmaic|actions?/i,
    example: 'Start a Line Recovery project',
    voice:
      'Say “start a Line Recovery project”. Every recovery starts with Loss Engine. Keep the finding, the action and the follow-up check together in the project. Here is how that would look for the bagger.',
  },
  {
    id: 'tools',
    title: 'Choose a tool for the question',
    shows: 'The capacity view. The slowest theoretical rate is a candidate, not a proof.',
    match: /tools?|capacity|bottleneck/i,
    example: 'Show me how to find the bottleneck',
    voice:
      'Ask “show me how to find the bottleneck”. I can bring capacity analysis into the project step where you need it. With the same pack on each machine, the bagger has the lowest theoretical rate. That gives us a candidate. On the floor, I would look for a queue before it and check whether it waits for material or for the next machine. Then test whether relieving it raises good output from the whole line.',
  },
  {
    id: 'training',
    title: 'Create a lesson people can use',
    shows: 'The lesson view. A general subject. It is not a finding about this line.',
    match: /training|teach|lesson|instructions?|sop/i,
    example: 'Make a presentation explaining the Theory of Constraints',
    voice:
      'Ask me to teach a subject, or give me an approved procedure and ask for work instructions. Here is the opening of a Theory of Constraints lesson. A general lesson can start with a topic. Instructions for your machine need your source material.',
  },
  {
    id: 'handover',
    title: 'Give the next shift a useful handover',
    shows: 'The handover view. The same minutes, a chart, and one check for the next shift.',
    match: /hand.?over|report|presentation|artifact/i,
    example: 'Make a shift handover',
    voice:
      'Say “make a shift handover”. I turn the finding into a readable report with a chart, the stop records and a next check. For slides from the same figures, say “present this to the shift leaders”. I’ll save the briefing in Artifacts.',
  },
  {
    id: 'followup',
    title: 'Track what changes',
    shows: 'The follow-up view. A rule for the next reading, not a new conclusion.',
    match: /monitor|track|dashboard|schedule|email|follow.?up/i,
    example: 'Show me how to track this loss',
    voice:
      'A snapshot records what you know today. For an ongoing source, ask me to track the same measure in a live HTML dashboard. With a schedule and a verified recipient you can also request an email update. This example shows the rule you would set.',
  },
] as const;
export type LessonId = (typeof roomLessons)[number]['id'];
export const lessonAt = (index: number) => roomLessons[Math.max(0, Math.min(index, roomLessons.length - 1))];