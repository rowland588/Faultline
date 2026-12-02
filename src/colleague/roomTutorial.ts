/** Each chapter names the request, then shows the view that request opens. */
export const roomLessons = [
  {
    id: 'video',
    title: 'OEE in motion',
    shows: 'A film prepared before we walked in. This is the player Luna uses.',
    match: /video|film|movie/i,
    example: 'Make me a short training video on OEE',
    voice:
      'Hold on. Here we go. I’m Luna. This film was prepared before we walked in. It is one thing I can deliver: an educational film for the team. The missing 129 packs. When it ends, I will keep going.',
  },
  {
    id: 'sop',
    title: 'From uploaded document to SOP',
    shows: 'A document, prepared and then filled in as steps. The wording stays. Each step still points at its page.',
    match: /sop|procedure|standard work|work instructions/i,
    example: 'Turn this document into an SOP',
    voice:
      'You can ask me for training. Give me a procedure and say turn this into an SOP. The sample was ready. Watch the steps appear, in the original wording, each one still pointing at its page.',
  },
  {
    id: 'tracker',
    title: 'A dashboard that changes with the numbers',
    shows: 'The dashboard view. Change a reading and the chart changes with it.',
    match: /kpi|html tracker|live html|interactive dashboard/i,
    example: 'Build an HTML tracker for my weekly KPIs',
    voice:
      'Ask me for an HTML tracker for a measure that matters. Here is a working one, already organised. I will add a week and the chart will update. You can enter a reading, or ask me to save the tracker to Artifacts.',
  },
  {
    id: 'sources',
    title: 'Bring your data to Luna',
    shows: 'The data view. These records were prepared. Luna reads them with the same result table as a conversation.',
    match: /connect|source files?|upload|sharepoint|onedrive/i,
    example: 'Read this packing stop log',
    voice:
      'I can take your data, or connect to a source you choose, such as SharePoint. Say read this packing stop log. These records were prepared for today. This is demo data. You can interrupt me or say next.',
  },
  {
    id: 'losses',
    title: 'Find and chart the losses',
    shows: 'The chart Luna draws in a conversation. The longest bar is where the time sits, not why it was lost.',
    match: /charts?|graphs?|analyse|analyze|analysis|losses/i,
    example: 'Where did we lose time?',
    voice:
      'Then I work the data. Ask where did we lose time. I group the recorded stops, add the minutes and rank them. This is the chart I draw in a conversation. Pick a bar by saying its name.',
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