/** The room story. A partner, then the work, in the tools Luna already uses. */
export const roomLessons = [
  {
    id: 'partner',
    title: 'Your partner on the site',
    shows: 'Not a report you run. A partner who stays with the work.',
    match: /partner|colleague|work with (?:me|us)/i,
    example: 'Introduce yourself',
    voice:
      'Hold on. Here we go. I’m Luna. I am your partner on the site, not a report you run. I take the data, I open the project, I build the HTML, and I write what the next shift needs. I will show you each one. And I will tell you when the figures stop.',
  },
  {
    id: 'sources',
    title: 'Bring your data to Luna',
    shows: 'The records land in the result table.',
    match: /connect|source files?|upload|sharepoint|onedrive/i,
    example: 'Read this packing stop log',
    voice:
      'Hand me a workbook and I’ll tell you what it records straight away. If two headings could mean time lost, I’ll ask which you use. You can just say its name. This demo workbook is a downtime log. The five stops show where time was lost, so we can decide what to investigate first.',
  },
  {
    id: 'losses',
    title: 'Find and chart the losses',
    shows: 'The chart draws itself from those minutes.',
    match: /charts?|graphs?|analyse|analyze|analysis|losses/i,
    example: 'Where did we lose time?',
    voice:
      'I work it. I group the stops, add the minutes, and rank them. This is my chart. The longest bar is where the time sits. It does not yet say why. I keep that distinction.',
  },
  {
    id: 'projects',
    title: 'Turn a loss into a recovery project',
    shows: 'A proposed action tied to the timed stop log.',
    match: /project|recovery|dmaic|actions?/i,
    example: 'Start a Line Recovery project',
    voice:
      'I open the project. This is Line Recovery. I do not hand you a chart and leave. The finding stays with the action and the check. Tell me who owns the next step. I show you the action, the line and the evidence, then save it when you confirm. When you come back, ask “Who owns the open actions on this line?” I read the current tracker, including the owner and any agreed due date. Open a fresh chat in the same project and ask me to finish its charter. I can pick up the original draft with your corrections.',
  },
  {
    id: 'tracker',
    title: 'A dashboard that changes with the numbers',
    shows: 'Change a reading to see its effect. With your workbooks open, ask Luna about a figure.',
    match: /kpi|html tracker|live html|interactive dashboard/i,
    example: 'Build an HTML tracker for my weekly KPIs',
    voice:
      'I build HTML you can keep. Here is a working one, already organised. Change a number and the chart moves. Save it to Artifacts and it still works on its own. Open Dashboards on my home screen. Choose a saved dashboard to talk about its figures, or choose Make a dashboard to bring your files together. Add data brings in another source. In Data sources, update an uploaded file with next week’s copy. Ask me to save your workbook KPIs as a dashboard. Overview shows the headlines. Open a subject for its charts, or choose Full analysis. Tell me to add a filter for a shared workbook column. Green means on target, red flags a missed target, and you can set an amber warning. With actual and planned units by line, I can show which line missed plan. When two sites use the same line name, the site heading keeps them separate. A separate stop log can show where the most time was recorded. Ask me how we are doing against plan. In a workbook dashboard, open a figure to see the contributing records, or talk to me about the view.',
  },
  {
    id: 'sop',
    title: 'From uploaded document to SOP',
    shows: 'The steps arrive, wording kept, each one still pointing at its page.',
    match: /sop|procedure|standard work|work instructions/i,
    example: 'Turn this document into an SOP',
    voice:
      'I write the training. Give me a procedure and I turn it into steps your team can use. Watch them come in. The wording stays. Each step still points at its page.',
  },
  {
    id: 'handover',
    title: 'Give the next shift a useful handover',
    shows: 'The briefing takes the screen. Same minutes, the chart, one check.',
    match: /hand.?over|report|presentation|artifact/i,
    example: 'Make a shift handover',
    voice:
      'I brief the room. The same minutes, the chart, and one check for the next shift. For slides from the same figures, say present this to the shift leaders. I will save the briefing in Artifacts. For a customer investigation, ask for the PDF or the editable Word report. I keep the figures, their sources and the comparisons together.',
  },
  {
    id: 'evidence',
    title: 'Trace a finding to its evidence',
    shows: 'The rows behind the bar. They do not say the cause.',
    match: /evidence|original|stop log|source record/i,
    example: 'Show the records behind jams',
    voice:
      'I open the records behind the bar, so you can challenge me. The timestamps say when. They do not say why. For why, I would ask someone to stand at the machine.',
  },
  {
    id: 'tools',
    title: 'Choose a tool for the question',
    shows: 'Theoretical rate. The slowest is a candidate, not a proof.',
    match: /tools?|capacity|bottleneck/i,
    example: 'Show me how to find the bottleneck',
    voice:
      'You can open Tools and start measuring on its own, even before you have a project or connected data. Same pack on each machine: the bagger has the lowest theoretical rate. That is a candidate, not a proof. On the floor I would look for a queue in front of it, then test whether relieving it raises good output from the whole line. When the team works on paper, ask me to make a recording sheet. The example compares speed with waste. Ask me to add temperature and make room for twenty observations. I update the same study. Bring back a photo of the filled sheet and tell me these are your trial results. Check what I read before I calculate the relationship.',
  },
  {
    id: 'training',
    title: 'Create a lesson people can use',
    shows: 'A lesson. A general subject, not a finding about this line.',
    match: /training|teach|lesson|theory of constraints/i,
    example: 'Make a presentation explaining the Theory of Constraints',
    voice:
      'I teach when you ask. Here is the opening of a Theory of Constraints lesson. A general subject can start from the topic. Instructions for your own machine need your source. With a written guide open, ask me to rewrite a section for the next shift.',
  },
  {
    id: 'followup',
    title: 'Track what changes',
    shows: 'Carton guide trial · fictional shift records',
    match: /monitor|schedule|email|follow.?up|track this loss|action outcome|measured outcome/i,
    example: 'Did the action work?',
    voice:
      'Did the action work? Let’s compare the carton packer shifts.',
  },
] as const;
export type LessonId = (typeof roomLessons)[number]['id'];
export const lessonAt = (index: number) => roomLessons[Math.max(0, Math.min(index, roomLessons.length - 1))];
