/* WHAT EACH PAGE MUST SHOW — the app's memory of itself (docs/PAGES.md).
 *
 * Rowland, 15 October, after the V-curve went missing from Line capacity for
 * several lines and nothing noticed: "how do we stop ourselves from making such
 * errors, removing graphics, etc., that were once there without being told?"
 * — and, told the builder keeps no memory between sessions, "Yes, of course, I
 * want the memory written in."
 *
 * Each page: where it is (from the seeds), and the things a person sees on it
 * that must be there — each a selector that has to be on the screen with a
 * size, at desk and at phone width. `scripts/inventory.mjs` checks every one in
 * the gate. Taking something off a page means taking it off this list in the
 * same commit, with the reason beside it — so a removal is always a decision
 * someone wrote down, never an accident.
 *
 * `n` — at least this many of it (one a line, one a station …). `desk` / `phone`
 * — only at that width. (The pages of the method builder — Methods, the
 * studio, a method, a project on one — were taken off on 20 October with
 * the builder itself: docs/DIRECTION.md.) */
export const PAGES = (sd, cap) => [
  /* THE ONE HOME IS THE STORY (8 November, docs/STORY.md S5): #/ the Story (#/story an alias), the board of lines the Factory's
     Lines tab at #/room; the tabs Story · Lines · Set up, the menu's Factory landing on the Story. The home row here checks the
     frame only — the Story's own things are The Story's row below, so nothing heavy is opened twice. */
  /* THE Faultline ENVIRONMENT (11 November, docs/LUNAR-ENVIRONMENT.md): with AI Mode on, #/ is Luna at the centre — no menu, the bar Faultline's
     with Everything; the Story moved to #/story and the consultant's home to #/clients */
  { name: 'The Faultline environment — Luna at the centre', path: '#/', must: [
    { what: 'Luna product shell — no factory menu or scope tabs', sel: '.nv.is-env', n: 1 },
    { what: 'Sunrise product look on the document', sel: 'html[data-luna-product="on"]', n: 1, desk: true },
    { what: '☰ in one click — ChatGPT hamburger', sel: '.nv-top [data-ai-chats]', n: 1 },
    { what: 'the way out — Open factory workspace in the drawer foot (desk rail; on a phone, ☰ first)', sel: '[data-env-lines]', text: /^Open factory workspace$/, desk: true },
    { what: 'conversations sidebar (desk — ChatGPT left rail, 24 November)', sel: '.ai.is-list .ai-list', desk: true },
    { what: 'Workspaces — Luna data folders, not Faultline projects', sel: '[data-luna-projects]', text: /Workspaces/, desk: true },
    { what: 'New workspace — start a Luna data folder from Luna', sel: '[data-luna-new-project]', text: /New workspace/, desk: true },
    { what: 'Library — this chat’s files, or a project’s', sel: '[data-luna-library]', desk: true },
    { what: 'Chats — existing conversations', sel: '[data-luna-chats]', desk: true },
    { what: 'New chat at the drawer foot', sel: '[data-ai-new]', text: /^New chat$/, desk: true },
    { what: 'Settings — a short menu, never the capability dump', sel: '.nv-top [data-luna-menu] .part-menu-b', n: 1 },
    { what: 'Luna’s conversation is the page', sel: '[data-ai-slot="page"]', n: 1 },
    { what: 'her box', sel: '.ai-compose', n: 1 },
  ] },
  { name: 'The Story — the Factory’s first page', path: '#/story', must: [
    { what: 'the menu, the same on every page — Factory lit', sel: '.nv-rail .nv-ri.is-on', text: /^Factory$/, desk: true },
    { what: 'the phone’s bar, the same on every page — Factory · Projects · ＋ · Today · More', sel: '.nv-bar .nv-bi', n: 5, phone: true },
    /* 14 November — one front page: the Factory has two tabs, the board and Set up; the Story is reached from the board's Report ▾ and lights the board's tab */
    /* since 16 November (docs/NAV.md N2) the Factory's tabs are Lines · Tools · Reports · Set up and the Story, one of its papers, lights Reports */
    { what: 'the Factory\'s own tabs — Lines · Reports · Set up; Tools has its own workspace', sel: '.nv-tabs .nv-tab', n: 3 },
    { what: 'the Reports tab on — the Story is one of the Factory\'s papers', sel: '.nv-tabs .nv-tab.is-on', text: /^Reports$/ },
    { what: 'the Story\'s header — Run an update the one primary', sel: '.part-head .btn-primary', text: /Run an update/ },
  ] },
  /* THE FACTORY OVERVIEW (13 November, docs/OVERVIEW.md): the customer's factory read from its records — nothing typed on it */
  { name: 'The factory overview', path: '#/overview', must: [
    { what: 'the Reports tab on — the Overview is the Factory\'s Summary (16 November, docs/NAV.md N2)', sel: '.nv-tabs .nv-tab.is-on', text: /^Reports$/ },
    { what: 'Present the one primary', sel: '.part-head .btn-primary', text: /^Present$/ },
    { what: 'the four tiles — lines looked at · open problems · costing · fixes proved', sel: '[data-overview] .ln-tile', n: 4 },
    { what: 'what is costing the most', sel: '[data-ov="losses"]', n: 1 },
    { what: 'what holds each line', sel: '[data-ov="constraints"]', n: 1 },
    { what: 'what needs attention', sel: '[data-ov="risks"]', n: 1 },
    { what: 'what has improved', sel: '[data-ov="improved"]', n: 1 },
    { what: 'since the baseline', sel: '[data-ov="progress"]', n: 1 },
    { what: 'where we have looked, in a fold', sel: '[data-overview] .fold', n: 1 },
  ] },
  /* TODAY (10 November, docs/LUNA-WORKSPACE.md W7 — the person's day; the menu's first line): the briefing worked out by code, Luna's
     box (AI Mode on), the lines in words, the projects by method */
  /* THE LIBRARY (11 November, docs/CONSULTANT-WORKSPACE.md C4 — "Where is my overall library of work?"): every paper made, the active
     customer's or every customer's; Papers · Photos · Working records; reached from the Factory's Reports tab and a Saved copies sheet */
  /* THE BUSINESS'S PEOPLE (11 November, docs/ORGANISATION.md O2 — "according to their role, responsibilities and permissions"): who is
     here, as what, seeing which part of the business; the administrator invites, changes and removes */
  { name: 'People — the business', path: '#/business', must: [
    { what: 'its title and its one sentence', sel: '[data-people] .part-head h1', text: /^People$/ },
    { what: 'the context bar — Factory › People', sel: '.nv-crumb.nv-page', text: /^People$/ },
    { what: 'the sentence counting the people', sel: '[data-people-says]' },
    { what: 'what each role can do — a fold', sel: '[data-fold="people-roles"]' },
  ] },
  { name: 'Library', path: '#/library', must: [
    { what: 'its title and its one sentence', sel: '[data-library] .part-head h1', text: /^Library$/ },
    { what: 'the context bar — Factory › Library', sel: '.nv-crumb.nv-page', text: /^Library$/ },
    { what: 'its three views — Papers · Photos · Working records', sel: '[data-library] .part-view', n: 3 },
    { what: 'find a paper by its name', sel: '[data-lib-q]' },
    { what: 'who it is for and what paper — a fold', sel: '[data-fold="library-filters"]' },
  ] },
  /* SET UP › DATA CONNECTIONS (11 November, docs/DATA-CONNECTIONS.md — "Production data connectivity is a core platform capability"):
     the business's own systems, each with its health in words; one opened says where to send and its latest rows */
  { name: 'Data connections', path: '#/factory/data', must: [
    { what: 'Microsoft 365 — SharePoint and OneDrive, its stage in a word and its one button (Set up · Connect · Manage) opening its steps (20 November, docs/CONNECTED-LUNA.md C2)', sel: '[data-ms-card] [data-ms-connect]', text: /^(Set up|Connect|Manage)$/ },
    { what: 'Outlook — Connect Outlook (or set up Microsoft first) so Luna can send on a confirm card (24 November, docs/LUNA-MAIL.md)', sel: '[data-ms-outlook-card] [data-ms-outlook]', text: /^(Connect Outlook|Set up Microsoft first)$/ },
    { what: 'A link — Ready, nothing to set up: Connect opens this page’s own form (24 November — never a sheet over Luna)', sel: '[data-link-card] [data-link-card-open]', text: /^Connect$/ },
    { what: 'its title and its one sentence', sel: '[data-page="data-connections"] .part-head h1', text: /^Data connections$/ },
    { what: 'the Factory\'s Set up tab lit', sel: '.nv-tabs .nv-tab.is-on', text: /^Set up$/ },
    /* ON since 15 November (lib/production/switch; held 12–15 November): how the connections stand, and Add a connection */
    { what: 'how the connections stand, in one sentence', sel: '[data-dc-says]', text: /connections? to your own systems|^None yet\. Connect your MES/ },
    { what: 'a connection a row, its health in words', sel: '[data-connection] [data-dc-health]', n: 1 },
  ] },
  { name: 'Connect to Microsoft', path: '#/factory/data?ms=1', must: [
    { what: 'its title — a factory product page, never a drawer (24 November)', sel: '[data-page="data-connections"] .part-head h1', text: /^Connect to Microsoft$/ },
    { what: 'the way back to Data connections', sel: '.part-back', text: /Data connections/ },
    { what: 'the work or school account needed to connect', sel: '[data-ms-hero-says]', text: /work or school account/ },
    { what: 'where to get an account', sel: '[data-ms-sheet] .ms-help summary', text: /Need a Microsoft work or school account/ },
    { what: 'use an existing device ID supplied by Faultline', sel: '[data-ms-device] > summary', text: /supplied by Faultline/ },
    { what: 'customer IT approval', sel: '[data-ms-approval] > summary', text: /Get IT approval/ },
    { what: 'where it stands in a word', sel: '[data-ms-sheet] [data-ms-stage]', text: /Not set up|Ready|Connected/ },
  ] },
  { name: 'Open a file URL', path: '#/factory/data?link=1', must: [
    { what: 'its title — a factory product page, never a drawer (24 November)', sel: '[data-page="data-connections"] .part-head h1', text: /^Open a file URL$/ },
    { what: 'the way back to Data connections', sel: '.part-back', text: /Data connections/ },
    { what: 'the link form on this page, never a sheet over Luna', sel: '[data-link-page] [data-link-sheet]' },
  ] },
  { name: 'A data connection', path: '#/factory/data?c=seed-conn-mes', must: [
    { what: 'its health, its word beside it', sel: '[data-dc-health-one]', text: /Healthy\s+2 rows/ },
    { what: 'where the system sends, and the token by its last four only', sel: '[data-dc-give] [data-dc-hint]', text: /Ab3d/ },
    { what: 'the latest rows from the system', sel: '[data-dc-row]', n: 2 },
    { what: 'how its fields are read — a fold', sel: '[data-fold^="dc-map-"]' },
  ] },
  { name: 'Set up — the door to data connections', path: '#/factory', must: [
    { what: 'Data connections, one line saying how they stand', sel: '[data-dc-door]', text: /Data connections\s*(\d+ connections? to your own systems|Connect your MES)/ },
  ] },
  { name: 'Today', path: '#/today', must: [
    { what: 'Luna product shell when AI Mode is on — no factory rail', sel: '.nv.is-env', n: 1, desk: true },
    { what: 'the greeting', sel: '[data-today] .pace-title', text: /^Good (morning|afternoon|evening)$/ },
    { what: 'the briefing — one to three things that want you, each a door', sel: '[data-brief]', n: 1 },
    { what: 'Luna\'s box (AI Mode on) — first, before the briefing (11 November, F1)', sel: '[data-today-luna] [data-today-ask]' },
    { what: 'voice beside the box', sel: '[data-today-luna] [data-today-voice]' },
    { what: 'two or three suggestions from the real state (lib/today suggestionsFor)', sel: '[data-today-sugg]', n: 2 },
    { what: 'the lines, each in words', sel: '[data-today-line]', n: 1 },
    { what: 'the projects under way by method', sel: '[data-today-projects] .today-method-h', n: 1 },
  ] },
  /* THE BOARD OF LINES (23 October: "What's the point of home? ... The control room, is it required?"; one home, a fixed menu —
     and since 8 November the Factory's Lines tab at #/room, moved whole from #/): what was the control room, with where you were,
     Line Talk, and the menu and its own tabs that say where you are */
  { name: 'Factory › Lines — the board', path: '#/room', must: [
    { what: 'its heading', sel: '.home h1', text: /^Factory$/ },
    { what: 'the menu, the same on every page — Factory lit', sel: '.nv-rail .nv-ri.is-on', text: /^Factory$/, desk: true },
    { what: 'the phone’s bar, the same on every page — Factory · Projects · ＋ · Today · More', sel: '.nv-bar .nv-bi', n: 5, phone: true },
    { what: 'its own tabs — Lines · Tools · Reports · Set up, Lines on (16 November, docs/NAV.md N2)', sel: '.nv-tabs .nv-tab.is-on', text: /^Lines$/ },
    { what: 'Line Talk — start one, or carry on the latest', sel: '.home-talk .fd-talk-start', text: /Start a Line Talk/ },
    { what: 'carry on the latest Line Talk', sel: '.home-talk .fd-talk-on', text: /^Carry on: / },
    /* its papers are the Factory's Reports tab since 16 November (docs/NAV.md N2) — no Report ▾ on the board */
    /* one name, Factory (27 October — Rowland: "Where is factory? ... I didn't pick a line"): the lines headed Lines, each card saying Open */
    { what: 'Lines — every line', sel: '.fac-home .home-sec-title', text: /^Lines$/ },
    /* THE BOARD (27 October — "which line needs me?") IS A CARD AN AREA since 14 November, where the factory names its areas, as this
       seed does (Rowland: "It's a card, it's a location … Beautiful cards, real simple"; "looks good continue"): each line is a chip on
       its area's card, with its own state. Each line's full row — Open <line> ›, where it stands, its machines, when anyone last
       looked at it, its projects — left this page for the area's own page, one tap down (An area — its page, below), which already
       drew them; a factory that names no area keeps the rows here, as gemba.mjs, lines.mjs and control-room.mjs still prove */
    { what: 'every line, a chip on its area\'s card — its name with its own state, the door to the line', sel: '.fac-acards .fac-achip .fac-achip-name', text: /\S/ },
    { what: 'each area where its problems stand, in words', sel: '.fac-acards .fac-acard-state', text: /\S/ },
    { what: 'Factory setup is a single tab destination', sel: '.nv-tabs', text: /Set up/ },
    /* EVERY PROJECT, ONE FOLD (10 November — Rowland: "these dashboards are going to be cleaner. Too busy … Everything is too busy"):
       the control-room band, who owes what, no date agreed, this week and the timeline are inside "Every project — the control
       room" (ui/Fold, shut until opened); the inventory opens every shut .fold first, as on every page — the closing line stays outside */
    { what: 'every project in one fold — Every project — the control room, its one line the band\'s sentence', sel: '[data-fold="control-room"] .fold-t', text: /^Every project — the control room$/ },
    { what: 'this week, across every line and project (inside the fold)', sel: '.jb-week' },
    { what: 'the projects on one timeline (inside the fold)', sel: '.jb-gantt', desk: true },
    /* the lean page (17 October, slice 5; lib/roomLean): each number in the band says what it is of, the money is the slips' cost, and the board closes on one line */
    { what: 'what each number in the band is of (inside the fold)', sel: '.jb-hero .jb-of', n: 3 },
    { what: 'what the slips cost (inside the fold)', sel: '.jb-stat.is-money' },
    { what: 'the closing line, last, outside the fold', sel: '.jb > .ln-close' },
  ] },
  /* AREAS (9 November — Rowland: "on factory page we need area.. then each area will have lines in them we need area reports show
     everything happening in the area"; lib/areas): the Lines tab an area a section; the area's own page and its report */
  { name: 'Factory › Lines — its areas', path: '#/room', must: [
    /* a card an area since 14 November (lib/areas areaCard — "It's a card, it's a location … Beautiful cards, real simple"): each line's full
       row and the Area report left for the area's own page, one tap down, which already draws them */
    { what: 'each area a card, named site › area — its name the door to the area', sel: '.fac-area .fac-area-open .fac-acard-name', text: /^Hull › /, n: 2 },
    { what: 'how each area\'s problems stand, in words with a dot', sel: '.fac-area .fac-acard-state', text: /^(Nothing open|\d+ problems? open)/, n: 2 },
    { what: 'each area\'s lines as chips on its card, each the door to its line', sel: '.fac-area .fac-achip .fac-achip-name', n: 3 },
    { what: 'Add area opens the one Factory Set up flow', sel: '[data-dept-add] .cw-link', text: /^Add area in Set up/ },
  ] },
  /* AN AREA'S TOOLS AND REPORTS TABS (16 November, docs/NAV.md N2 — "I couldn't even get onto tools properly … multiple doors") */
  { name: 'An area — its tools', path: '#/area?site=Hull&area=Packing%20hall&view=tools', must: [
    { what: 'Tools lit among the area\'s tabs', sel: '.nv-tabs .nv-tab.is-on', text: /^Tools$/ },
    { what: 'All tools — the library, one press', sel: '[data-area-tools] [data-all-tools]', text: /^All tools$/ },
    { what: 'a heading a line, opening its tools', sel: '[data-area-tools] [data-area-tools-line] .ar-line-h' },
  ] },
  { name: 'An area — its reports', path: '#/area?site=Hull&area=Packing%20hall&view=reports', must: [
    { what: 'Reports lit among the area\'s tabs', sel: '.nv-tabs .nv-tab.is-on', text: /^Reports$/ },
    { what: 'Everything — the area report, Download and Choose what goes in', sel: '[data-place-report="everything"] .btn', n: 2 },
  ] },
  /* THE FACTORY'S REPORTS TAB (16 November, docs/NAV.md N2): two reports — Summary (the Factory overview) and Everything — then Other papers */
  { name: 'Factory › Reports', path: '#/room?view=reports', must: [
    { what: 'Reports lit among the Factory\'s tabs', sel: '.nv-tabs .nv-tab.is-on', text: /^Reports$/ },
    { what: 'exactly two reports — Summary and Everything', sel: '[data-place-report]', n: 2 },
    { what: 'the Summary — the Factory overview, Download and Open it', sel: '[data-place-report="summary"] .btn', n: 2 },
    { what: 'Other papers, one fold — the control room report, the client update, the library', sel: '[data-fold="factory-other-papers"] .fold-toggle' },
  ] },
  { name: 'An area — its page', path: '#/area?site=Hull&area=Packing%20hall', must: [
    { what: 'the area\'s name as the title', sel: '.ar-page .part-head h1', text: /^Hull › Packing hall/ },
    { what: 'the area names its two lines and directs you to their machines, programs and work', sel: '.ar-page .part-head .ar-says', text: /^2 lines — open a line for its machines, programs and work\.$/ },
    /* its own tabs since 16 November (docs/NAV.md N2): Overview · Tools · Reports — the Area report on its Reports tab, no Report ▾ */
    { what: 'its own tabs — Overview · Tools · Reports', sel: '.nv-tabs .nv-tab', n: 3 },
    { what: 'Overview lit', sel: '.nv-tabs .nv-tab.is-on', text: /^Overview$/ },
    { what: 'the context bar naming the area (desk — the phone\'s bar names the scope only)', sel: '.nv-ctx .nv-page', text: /Hull › Packing hall/, desk: true },
    /* THE FOUR ANSWERS FOR THE AREA (15 November — agreed 14 November): the Factory's cards counted from the area's lines alone
       (lib/useScopeQuestions); they replaced the five tiles, whose counts the sentence above says (lines, programs, projects, tools) */
    /* since 19 November each answer says its own count in its heading and the four cards over them are off the page (they said the
       same counts a second time, as the line's did until 18 November) */
    { what: 'each answer counted in its heading — the problems open, the actions open and what is late', sel: '.ar-page .fq-answers [data-answer-count]', n: 2 },
    { what: 'the answers — the problems by what they cost, every action open with who and by when (Did it work drawn once a fix is proved)', sel: '.ar-page .fq-answers #fq-wrong, .ar-page .fq-answers #fq-doing', n: 2 },
    { what: 'its lines as the board\'s cards, only its own', sel: '.ar-page .fac-card-name', n: 2 },
    /* what each line's row says — here since 14 November, when the front page became a card an area (they were on the board) */
    { what: 'each line, its row saying Open <line> ›', sel: '.ar-page .fac-floor .fac-card-go', text: /^Open .* ›$/ },
    { what: 'each line where it stands, in a word and its colour', sel: '.ar-page .fac-floor .fac-card-state', text: /\S/ },
    { what: 'each line\'s machines named on its row', sel: '.ar-page .fac-floor .fac-card-machines', text: /\S/ },
    { what: 'each line: when anyone last looked at it', sel: '.ar-page .fac-floor .fac-card-looked', text: /^(Looked at|Last looked at|Not looked at|Nothing recorded)/ },
    { what: 'what needs doing, each row with who and by when (the owed checks under it when there are any)', sel: '.ar-page #fq-doing .fq-row' },
    { what: 'the programs to prove', sel: '.ar-prove .ar-row' },
    { what: 'the projects on its lines', sel: '.ar-projects .ar-row' },
    { what: 'under each line a card a tool in use — the door to its record (14 November; it replaces the folded list of the same records)', sel: '.ar-page .ar-cards .ar-card[data-card]' },
    /* A3 (15 November, docs/AREAS.md): a line's own cards first — its open problems (and its tests that did not pass, when there are any) */
    { what: 'a line\'s open problems as its first card, the door to its Problems', sel: '.ar-page .ar-cards [data-line-card="problems"]' },
    /* A4 (15 November, docs/AREAS.md): what is held in the area itself, on no line — a fold on an area with lines */
    { what: 'In <area> itself — work held in the area on no line, raise a problem or start a tool there', sel: '.ar-page [data-fold="area-itself"] .fold-t', text: /^In Packing hall itself$/ },
    { what: 'its machines, line by line', sel: '.ar-machines .chip' },
  ] },
  { name: 'An area — its report', path: '#/area/report?site=Hull&area=Packing%20hall', must: [
    { what: 'the page header — Download the one primary', sel: '.ar-report .part-head .btn-primary', text: /^Download/ },
    { what: 'the band naming the area', sel: '.ar-report .ln-band', text: /Packing hall/ },
    { what: 'a part a line', sel: '.ar-report .ar-rep-line .lr-part', n: 2 },
    { what: 'what goes in — a tick a tool record', sel: '.ar-report .lr-tick input[type=checkbox]' },
    { what: 'the area together', sel: '.ar-together h2', text: /^The area together$/ },
    { what: 'the closing line', sel: '.ar-report .ln-close' },
  ] },
  { name: 'Set up — the factory\'s lines', path: '#/factory', must: [{ what: 'the lines in floor order', sel: '.fac-lines' },
    { what: 'each line\'s machines named in flow order', sel: '.fac-machines' },
    { what: 'titled Set up (27 October — "put the lines in the setup because it\'s factory setup")', sel: '.fac .part-head h1', text: /^Set up$/ },
    /* the page header since B3: its paper in Report ▾ */
    { what: 'the page header — Report ▾ with the factory report', sel: '.fac .part-head .part-menu-b', text: /^Report/ },
    /* the lean page (17 October, slice 5b; lib/factoryLean): the tiles — lines, problems open, late, a day of the factory in margin — and the closing line */
    { what: 'each line opens its focused editor', sel: '.fac .fac-line .fac-edit-button', text: /Edit line/ },
    /* the customers, first and in sight (21 November — Rowland: "Can't find archive client? Was in Set up"): added, archived and continued here */
    { what: 'Customers first on the page, above the areas and lines — each customer with Archive beside it, the archived one tap under', sel: '.fac > [data-customers] h2', text: /^Customers$/ },
    { what: 'optional business details have their own section', sel: '[data-fold="setup-business"]' },
    /* the brief, with the customer (14 November — "the business brief can go to setup"; ui/CustomerBrief): written, uploaded and changed here */
    { what: 'the brief of the customer you are in — one line in Your business and the brief, opening to write or upload it', sel: '.fac [data-customer-brief] .fold-toggle', text: /The brief/ },
    { what: 'optional production integrations have their own section', sel: '[data-fold="setup-connections"]' }] },
  { name: 'A line — all saved tool uses', path: `#/lines/${sd.line7WsId}?view=tools`, must: [
    { what: 'each saved use is its own door', sel: '[data-line-uses] [data-use] .line-use-open' },
    { what: 'each use names its place', sel: '[data-line-uses] .line-use-meta' },
    { what: 'search by name, machine or tool', sel: '[aria-label="Find a saved use"]' },
    { what: 'a new use starts on this line', sel: '.part-head .btn-primary', text: /^Start a tool$/ },
    { what: 'batch start and report options remain available', sel: '[data-fold="line-tool-library"]' },
  ] },
  /* THE LINE REPORT — EVERYTHING ON THE LINE (23 October, lib/lineBundle, screens/LineReportScreen) */
  { name: 'A line — its report, everything on the line', path: `#/lines/${sd.line7WsId}/report`, must: [
    { what: 'the page header — Download the one primary', sel: '.lr .part-head .btn-primary', text: /^Download/ },
    { what: 'a part — the line', sel: '.lr-part' },
    { what: 'the one-page report\'s tiles on it', sel: '.lr-part .ln-tile', n: 4 },
    { what: 'what goes in — a tick a tool record', sel: '.lr-tick input[type=checkbox]' },
    { what: 'Tick all and Tick none beside what goes in (25 October)', sel: '.lr-all .cw-link', n: 2 },
    { what: 'who owes what by when', sel: '.lr-h', text: /^Who owes what by when/ },
    { what: 'the closing line', sel: '.lr .ln-close' },
  ] },
  /* A LINE'S MACHINES — a tab of their own (27 October — Rowland: "I don't see your machine page"), each name opening its page */
  /* THE LINE'S ACTION TRACKER (7 November, src/line/actions): every problem on the line a row, its Gantt drawn from the rows */
  { name: 'A line — Performance', path: `#/lines/${sd.line7WsId}?view=performance`, must: [
    { what: 'Performance — import door', sel: '[data-line-performance]', n: 1 },
    { what: 'line economics status in words', sel: '[data-le-economics-check]' },
    { what: 'Import shift file', sel: '[data-le-import] [data-le-file]' },
  ] },
  { name: 'A line — Line economics', path: `#/lines/${sd.line7WsId}?view=setup`, must: [
    { what: 'Line economics guide', sel: '[data-line-economics]', n: 1 },
    { what: 'economics status in words', sel: '[data-le-status]' },
    { what: 'Save line economics version', sel: '[data-le-save]' },
  ] },
  { name: 'A line — its action tracker', path: `#/lines/${sd.wsId}?view=actions`, must: [
    /* Actions is its own line tab; the legacy problem tracker is honestly labelled inside it. */
    { what: 'Actions lit among the line\u2019s tabs', sel: '.nv-tabs .nv-tab[aria-current="page"] .nv-tab-l', text: /^Actions$/ },
    { what: 'the tracker\u2019s sentence', sel: '[data-la-says]', text: /open on|Nothing open/ },
    { what: 'the five tiles', sel: '.lat-tiles .ln-tile', n: 5 },
    { what: 'Add a problem to the original problem tracker', sel: 'input[aria-label="Add a problem"]' },
    { what: 'Create an actual follow-up action', sel: '.part-head button', text: /^Create action$/ },
    { what: 'a row each problem on the line, with who, due, status and priority', sel: '[data-la-row] select[aria-label^="Status"]', n: 1 },
    { what: 'the Gantt on the row — a bar or a point, and today\u2019s line', sel: '[data-la-row] .lat-today', n: 1 },
  ] },
  { name: 'A line — its machines', path: `#/lines/${sd.wsId}?view=machines`, must: [
    { what: 'Machines on, among the line\'s tabs', sel: '.nv-tabs .nv-tab.is-on', text: /^Machines/ },
    { what: 'the machines in flow order, each with who made it and its programs', sel: '.pl-machines > li', n: 2 },
    { what: 'each name opening the machine\'s page', sel: '.pl-machine-name', text: /›$/ },
    { what: 'a machine named on the line', sel: '.pl-new input' },
  ] },
  /* A MACHINE — ITS ONE PAGE, ON ITS LINE (27 October: Rowland walked into two pages of Pick and place, "I then end up on a
     different machine 2A pick and place"; one machine, one page — line/LineMachineScreen, the project's part
     project/machines/MachineInProject; the project's address for it opens this page) */
  { name: 'A machine — its one page, on its line', path: `#/project/${sd.projectId}/machine/${sd.machineId}`, must: [
    { what: 'its name, the page header', sel: '.lmc .part-head h1', text: /\S/ },
    /* reached from a project it stays in the project (27 October — "I can't actually go back"): ‹ Machines back to the
       project's machines, its line named and one tap to the line's own page of it */
    { what: '‹ Machines — back to the project’s machines', sel: '.lmc .part-back', text: /^Machines$/ },
    { what: 'its line named, one tap to the line’s page of it', sel: '.lmc .pl-eyebrow-a', text: /^on / },
    /* its paper (27 October — Rowland: "still no report abilities"; "all you've done is headlines") */
    { what: 'Report ▾ with its machine report', sel: '.lmc .part-head .part-menu-b', text: /^Report/ },
    { what: 'what it is in a sentence — whose, projects, programs, problems, stops', sel: '.lmc-says', text: /With .* · worked on by/ },
    /* WHAT IT IS (8 November, docs/FACTORY-KNOWLEDGE.md F1): kind, model and serial, each saying how it is known */
    { what: 'what it is — kind, model and serial, each saying how it is known', sel: '.lmc-ident .lmc-ident-row .lmc-ident-how', n: 3 },
    /* THE PROJECT'S PART, FIRST — "it's going through a stage gate process and it's up to these things. It has these tests ... these programs" */
    { what: 'its status in plain words', sel: '.mpg-in-project .cw-handover .mpg-at', text: /^(Not here yet|On site|Installed|Running|Handed over)$/ },
    /* "an installation project" since 29 October (docs/FAULTLINE-FAULT-MODEL.md — the stage gate's user-facing name) */
    { what: 'the project it is going through, and where it is up to', sel: '.mpg-in', text: /^Going through .* — an installation project — / },
    { what: 'its four gates in a row', sel: '.mpg-steps .mpg-step', n: 4 },
    { what: 'the five tiles — the project’s money last', sel: '.mpg-in-project > .sg-tiles .ln-tile', n: 5 },
    { what: 'what is open on it, most pressing first', sel: '.mpg-open h2' },
    { what: 'its tests', sel: '.mpg-tests h2' },
    { what: 'its programs', sel: '.mpg-side .pp-m' },
    /* then the line's — every project that worked on it, each opening the project itself; no second page of the machine */
    { what: 'the projects on it, each opening the project', sel: '.lmc-projects .lmc-proj .cw-link', text: /^Open / },
    { what: 'the line’s own programs on it', sel: '.lmc-programs h2' },
    { what: 'its problems', sel: '.lmc-problems h2' },
    { what: 'studies of it', sel: '.lmc-studies h2' },
    { what: 'its stops', sel: '.lmc-stops h2' },
    /* last — itself and the closing line after every line section (STAGEGATE-AESTHETIC C3) */
    { what: 'the machine itself — its label, its details; Remove in More ▾', sel: '.mpg-itself .mp-label' },
    /* after every line section since C3 (docs/STAGEGATE-AESTHETIC-REVIEW.md) — the machine itself and the closing line last */
    { what: 'the closing line', sel: '.lmc .mpg-project-tail > .ln-close' },
  ] },
  { name: 'A line — its own page', path: `#/lines/${sd.line7WsId}`, must: [
    /* WHERE AM I (27 October — Rowland: "Where am I? Overview? ... I do not see a machine page"): the menu names the line under
       Factory and lights it; the bar is Factory › the line, a crumb, beside Go to ▾; the line's tabs have Machines */
    { what: 'the menu names the line under Factory, lit', sel: '.nv-rail .nv-ri.is-place.is-on', desk: true },
    { what: 'the bar — the line a crumb, and Go to ▾ the picker', sel: '.nv-top .nv-goto', text: /^Go to/ },
    { what: 'its tabs — Overview · Machines · Problems · Programs · Tools · Performance · Set up', sel: '.nv-tabs .nv-tab', n: 7 },
    /* SIMPLER (10 November — Rowland: "Too busy … Tools obvious. Continue obvious"): Carry on under the tiles, every record in use one tap
       into itself; everything after the machines in one fold, More about this line, shut by default — the inventory opens every shut .fold
       first, so the parts inside it (Time a stop beside Stops timed, the stopwatch among the tools, Eyes on the line) are still checked here */
    /* EVIDENCE (13 November, the line-page brief — "each card already showing its tool's own result, the headline figure and the graph
       the tool produced"): Carry on's thin rows are cards now, the same records in the same order — the tool's own figures and picture
       on each, opened in place, a button to the full tool; All tools on this line a button, no longer a corner link */
    { what: 'individual saved uses open directly from the overview', sel: '.pl [data-found] [data-use] .line-use-open' },
    { what: 'chart review remains available in its own section', sel: '[data-fold="line-evidence"] [data-ev]' },
    { what: 'a card showing its tool’s own figures', sel: '.pl [data-found] [data-ev] .ev-tile' },
    { what: 'What we found — All tools on this line ›', sel: '.pl [data-found] [data-all-tools]', text: /^All saved uses/ },
    /* What we produced is shown only when the line holds a document, a PM list or a manual; the seeded Line 7 holds none, so it is held by line-evidence.mjs 5, not listed here */
    { what: 'More about this line — one fold for the rest', sel: '.pl [data-fold="line-more"] .fold-t', text: /^More about this line$/ },
    { what: 'the line, machine by machine — the tour', sel: '.tour-says' },
    /* its machines and only them (27 October — Line 2a's two read as six, Line capacity's stations counted as machines). This
       line names none, so the strip says so and where they are named; a line with machines is walked by line-is-home.mjs H1 */
    { what: 'a card a machine — none named here, so said, with the way to name them', sel: '.tour .tour-says', text: /no machines named yet/ },
    { what: 'Name its machines ›', sel: '.tour button', text: /^Name its machines/ },
    /* the floor's two acts first, and the stopwatch among the tools (16 October, docs/UPGRADE-AUDIT.md F1) */
    { what: 'Time a stop, beside Stops timed (off the header, 27 October) — in More about this line since 10 November', sel: '.pl-stops-li .pl-time' },
    /* the filmed walk from the line, no job needed (20 October, docs/DIRECTION.md) — in More ▾ since B3 (one primary on the page header,
       docs/STRUCTURE.md §5.4: seven buttons squeezed the line's name into a column 50 px wide), beside Edit the line */
    { what: 'More ▾ — Film the line and Edit the line', sel: '.pl .part-head .part-menu-b', text: /^More/ },
    { what: 'the stopwatch and its Pareto, among the tools — in More about this line since 10 November', sel: '.pl-tool.is-stops' },
    /* the line is the hub (17 October, BLUEPRINT Stage 3; lib/lineLean). Its products, ready or not, came off on
       23 October — Rowland: "You've invented products ... The program is the product"; a program says its products */
    { what: 'the four tiles — problems, programs, stops, a day of the line (The line in figures, one row under the doors since 19 November, minimal v2)', sel: '.pl-figures .pl-tiles .ln-tile', n: 4 },
    /* THE FOUR ANSWERS FOR THE LINE (15 November — agreed 14 November): the Factory's cards counted from this line alone, and what
       needs doing on it with who and by when (lib/useScopeQuestions) */
    { what: 'short action preview on the line', sel: '.pl .pl-action-row' },
    { what: 'the full line action list is one tap away', sel: '.pl .pl-work .pl-sec-h button', text: /All actions/ },
    /* HOW FRESH THE LOOKING IS (31 October, FC-199 tools/gemba): days since anyone looked at the line, its level in words, what the looking found */
    { what: 'Eyes on the line — when anyone last looked, in words (in More about this line since 10 November)', sel: '.pl-looked .lk-says', text: /(looked at|not looked at|nothing recorded)/i },
    { what: 'what the looking found, and that only what is recorded counts', sel: '.pl-looked .lk-foot', text: /recorded in the app/ },
    { what: 'See it on the line — Walk the line, Film the work, Talk it', sel: '.pl-see .pl-see-door b', n: 3 },
    /* its papers moved to the line's Reports tab, 16 November (docs/NAV.md N1) — no Report ▾ on the line's page */
  ] },
  { name: 'Programs', path: '#/programs', must: [{ what: 'machine by machine', sel: '.mt-list' }, { what: 'a row a program (16 October: one row, its boxes a tap away)', sel: '.mt-list .pgr' },
    /* the page header since B3: the programs report in Report ▾ */
    { what: 'the page header — Report ▾ with the programs report', sel: '.lp .part-head .part-menu-b', text: /^Report/ },
    /* 23 October: a project's programs on its line; since 27 October in place under their machine — the project's own
       rows, tested there ("clicking a program lands on a different page") — never a list of their own to leave by */
    { what: 'a project\'s programs on its line, in place — Being proved in …', sel: '.lp-m-job .pp-mh h2', text: /^Being proved in / }] },
  { name: 'Problems', path: '#/snags', must: [{ what: 'the register, a line at a time', sel: '.qsl-rows' },
    /* the page header since B3 (docs/STRUCTURE.md §5.4): Problem the one primary, its two papers in Report ▾ */
    { what: 'the page header — Problem, and Report ▾', sel: '.qsl .part-head .part-menu-b', text: /^Report/ },
    /* the lean page (17 October, slice 4; lib/problemsLean): its chips are its tiles, each a filter; the closing line names the worst open problem */
    { what: 'the closing line', sel: '.ln-close' }] },
  { name: 'Problems — one open, its editor', path: `#/snags?open=${sd.snagId}`, must: [
    { what: 'the box — minutes a day it costs the line (24 October, FC-154)', sel: '[aria-label="Minutes a day it costs the line"]' },
    { what: 'the boxes — rejects a day because of it, packs on hold because of it (FC-154 part 2)', sel: '[aria-label="Rejects a day because of it"], [aria-label="Packs on hold because of it"]', n: 2 },
    { what: 'what that is in money, or the ask', sel: '.pe-cost' },
    /* 11 November, docs/TOOL-PROBLEMS.md: the tool records it was raised from or is linked to — and the way to link one */
    { what: 'its tool records — Link to a tool record…', sel: '[data-tool-links] .tp-link-rec', text: /^Link to a tool record/ },
  ] },
  /* a stage-gate project's front page is Now since 26 October (docs/STAGEGATE-RESEARCH.md §4 — Rowland: "9 are still to many
     tabs"): Needs you, where each machine is and the week line were here; Now says them — What you owe and Blocking handover
     the owed rows, The machines each machine and its page, Today and the next two weeks the week */
  { name: 'A stage-gate project — its front page, Now', path: `#/project/${sd.projectId}`, must: [
    /* B3: the status report and the client report in the header's Report ▾ (the verdict's link moved here) */
    { what: 'the page header — Report ▾ with the status report and the client report', sel: '.part-head .part-menu-b', text: /^Report/ },
    { what: 'its tabs — Now · Machines · Problems · Reports · More', sel: '.nv-tabs .nv-tab', n: 5 },
    { what: 'doors to Programs, Timeline, Commission and Machines', sel: '.now-doors .now-door', n: 4 },
    { what: 'its own pages as tabs — Now on', sel: '.nv-tabs .nv-tab.is-on', text: /^Now/ },
    /* the second row of views that was here — Now · the gates · Timeline · Programs — is taken off (27 October, Rowland:
       "None of that should be there ... it's a mess"): the gates, the timeline and Programs are the Plan tab's, their row
       on Plan's own pages (Commission, Install … below) */
    { what: 'Now’s sentence — the machines, what blocks handover, what is late', sel: '.now .now-says', text: /machine/ },
    { what: 'the verdict', sel: '.vd' },
    /* the band's five tiles — the same the one-page status and the full report count (17 October, docs/LEAN-PAGE.md) */
    { what: 'the band’s tiles — handover, late, critical, fixes open (money when it counts; no “give line…” placeholder)', sel: '.vd .vd-tile', n: 4, desk: true },
    { what: 'Blocking handover — the critical problems', sel: '.now-block .now-crit' },
    { what: 'The machines — a row each with its gate, each opening its page', sel: '.now-machines .now-m .part-tag', n: 3 },
    { what: 'Today and the next two weeks — the days, the day and any dates one tap away', sel: '.now-ahead .now-day .jn-li' },
    { what: 'the day — today’s update, a door from Now', sel: '.now-ahead .now-today' },
    { what: 'What you owe — late first, All actions ›', sel: '.now-owe .act-li' },
    { what: 'the closing line', sel: '.now .ln-close' },
  ] },
  /* A PROJECT'S MACHINES, SIMPLY (27 October — Rowland: "I don't understand why I don't see machines, simply enough") */
  { name: 'A stage-gate project — its machines', path: `#/project/${sd.projectId}/machines`, must: [
    { what: 'Machines on, among the project’s tabs', sel: '.nv-tabs .nv-tab.is-on', text: /^Machines/ },
    { what: 'a row a machine, its status in plain words', sel: '.pms .now-m .pms-status', n: 3 },
    { what: 'where each is up to in the project, what it owes, what is next', sel: '.pms .now-m .lt-says', n: 3, text: /^In .*: (at |due on site|handed over)/ },
    /* its paper (27 October — Rowland: "still no report abilities"): the Machines report and the commissioning report */
    { what: 'the page header — Report ▾ with the Machines report', sel: '.pms .part-head .part-menu-b', text: /^Report/ },
  ] },
  /* EVERY MACHINE IN THE FACTORY (27 October — Rowland: "Why don't I see machines?") */
  { name: 'The factory’s machines', path: '#/machines', must: [
    /* off the Factory's tabs since 27 October — the address kept for old links and the Every report sheet, the Factory lit */
    { what: 'the Factory lit — its address kept', sel: '.nv-rail .nv-ri.is-on', text: /^Factory$/, desk: true },
    { what: 'every machine in a sentence', sel: '.fmc-says', text: /machines? on/ },
    { what: 'each line in floor order, its machines in flow order', sel: '.fmc-line .fmc-m', n: 4 },
    /* 27 October — "factory machines tells you nothing": a project's machine says what its project says of it */
    { what: 'a machine a project is working on — its status, where it is up to there', sel: '.fmc-m .pms-status' },
    { what: 'each machine’s words and what is next', sel: '.fmc-m .lt-says', n: 4 },
    { what: 'the page header — Report ▾ with the factory’s machines', sel: '.part-head .part-menu-b', text: /^Report/ },
  ] },
  /* one row a program, its test on the row, one form (16 October: "too many views and doors") */
  { name: 'Programs — a stage-gate project', path: `#/project/${sd.projectId}/programs`, must: [
    { what: 'Programs lights Machines among the project’s tabs', sel: '.nv-tabs .nv-tab.is-on', text: /^Machines/ },
    { what: 'the programs in a sentence', sel: '.pp-says' },
    { what: 'Add a program — the one primary', sel: '.part-head .btn-primary', text: /^Add a program$/ },
    /* the page header since B3: the programs report in Report ▾ (it was "Programs report — PDF") */
    { what: 'the page header — Report ▾ with the programs report', sel: '.part-head .part-menu-b', text: /^Report/ },
    { what: 'Needs you first — then the states worth showing, each a filter', sel: '.pp-chip', text: /Needs you/ },
    { what: 'Prove — test and criteria in one fold on each row', sel: '.pgr-prove-h', n: 1 },
    { what: 'a row a program, machine by machine — the job’s own, not the line’s', sel: '.pgr-list .pgr:not(:has(.pp-line-tag))', n: 3 },
    { what: 'how its test went, on its row', sel: '.pgr .ptx-go' },
    { what: 'a program added to a machine — the link or the box', sel: '.pgr-add-open, .pgr-add' },
    /* 28 October, docs/PROGRAM-GOAL.md: the criteria picked for it and its sign-off — with none, one door on each row */
    { what: 'its criteria on its row — + Pick its criteria', sel: '.pgr .pgc-add', text: /Pick its criteria/ },
    /* the lean page (17 October, docs/LEAN-PAGE.md): its counted figures are the chips, its closing line the programs in a sentence */
    { what: 'the closing line', sel: '.ln-close' },
  ] },
  { name: 'Commission', path: `#/project/${sd.projectId}/testing`, must: [
    /* the four gates and the timeline are one Plan, its tabs (16 October, docs/STAGEGATE-UX.md) */
    { what: 'the plan’s tabs, Commission on', sel: '.plt .plt-t.on', text: /^Commission/ },
    { what: 'Needs you', sel: '.nd-list' }, { what: 'the board, machine by machine', sel: '.ig-grid', desk: true },
    { what: 'the board as a card a machine', sel: '.igm-card', phone: true },
    /* the lean page (17 October, docs/LEAN-PAGE.md; lib/stageGatePages): the header's counts as tiles, and the money */
    { what: 'the tiles — passed, didn’t pass, didn’t run, still to run, the money when it counts', sel: '.sg-tiles .ln-tile', n: 4 },
    /* the page header since B3: the commissioning report and the test cards in Report ▾ */
    { what: 'the page header — Report ▾ with the commissioning report and the test cards', sel: '.part-head .part-menu-b', text: /^Report/ },
    { what: 'the closing line', sel: '.ln-close' },
  ] },
  { name: 'Install', path: `#/project/${sd.projectId}/install`, must: [
    { what: 'the plan’s tabs, Install on', sel: '.plt .plt-t.on', text: /^Install/ },
    { what: 'the tiles — done, late, problems, not added yet, the money when it counts', sel: '.sg-tiles .ln-tile', n: 4 },
    { what: 'Needs you', sel: '.cg-needs' },
    /* the page header since B3: the step cards in Report ▾ */
    { what: 'the page header — Report ▾ with the step cards', sel: '.part-head .part-menu-b', text: /^Report/ },
    { what: 'the closing line', sel: '.ln-close' },
  ] },
  { name: 'Problems — a stage-gate project', path: `#/project/${sd.projectId}/fixes`, must: [
    { what: 'the tiles — open, critical, late, no fix yet, the money', sel: '.sg-tiles .ln-tile', n: 5 },
    { what: 'the closing line', sel: '.ln-close' },
    /* the page header since B3: the problems report and the cards in Report ▾ */
    { what: 'the page header — Report ▾ with its two papers', sel: '.part-head .part-menu-b', text: /^Report/ },
  ] },
  { name: 'Materials', path: `#/project/${sd.pacedProjectId}/materials`, must: [
    { what: 'the tiles — here, late, waiting, no date, the money', sel: '.sg-tiles .ln-tile', n: 5 },
    { what: 'what we are waiting on, a row a material', sel: '.mt-list .mt-row', n: 2 },
    { what: 'the closing line', sel: '.ln-close' },
    /* the page header since B3: the materials report in Report ▾ */
    { what: 'the page header — Report ▾ with the materials report', sel: '.part-head .part-menu-b', text: /^Report/ },
  ] },
  /* the day (17 October, the lean page slice 5c; lib/dayLean): its update to send, the story counted in tiles, the job's money last, the closing line */
  /* folded into the Journey on 27 October (Rowland: "fold it"): the old address opens the Journey on today */
  { name: 'Today — the Journey on one day', path: `#/project/${sd.projectId}/day`, must: [
    { what: 'the Journey, Today picked', sel: '.jn-range .chip.on', text: /^Today$/ },
    /* the update to send, at the top — beside the day's verdict, named for what it is */
    { what: 'the update to send, at the top', sel: '.dy-jn-head .btn-primary', text: /update/ },
    { what: 'the tiles — done, late, went wrong, found, the project’s money', sel: '.dy-in-jn > .sg-tiles .ln-tile', n: 4 },
    { what: 'the closing line', sel: '.dy-in-jn > .ln-close' }] },
  { name: 'Timeline — the Gantt', path: `#/project/${sd.projectId}/plan`, must: [
    { what: 'Timeline lights Machines among the project’s tabs', sel: '.nv-tabs .nv-tab.is-on', text: /^Machines/ },
    { what: 'the Gantt', sel: '.gt-body' },
    /* B3: the Gantt's own PDF is the page header's Report ▾ */
    { what: 'the page header — Report ▾ with the plan on one page', sel: '.part-head .part-menu-b', text: /^Report/ },
    /* the lean page (17 October; lib/stageGatePages planTiles): the header's count line moved into the tiles, the job's money last; the closing line */
    { what: 'the tiles — done of the dates, late, still ahead, the project’s money', sel: '.cm-screen > .sg-tiles .ln-tile', n: 4 },
    { what: 'the closing line', sel: '.cm-screen > .ln-close' }] },
  { name: 'The client report — a stage-gate project', path: `#/project/${sd.projectId}/report`, must: [
    /* B3: the paper's page header — Download the one primary, where it said PDF */
    { what: 'the page header — Download', sel: '.part-head .btn-primary', text: /^Download/ },
    /* five since M4 (1 November, docs/METHODS.md §15): the commissioning report and the handover report are the stage-gate method's own
       papers again (src/lib/productStory.ts commissioningNarrativePapersInMenus — they were three from 29 October to 1 November) */
    { what: 'its five papers to choose — status, full, programs, commissioning, handover', sel: '.cr-which .chip', n: 5 }] },
  { name: 'The client report — a 6M project', path: `#/pace-report?project=${sd.pacedProjectId}`, must: [
    { what: 'the page header — Download', sel: '.part-head .btn-primary', text: /^Download/ },
    { what: 'its two papers to choose', sel: '.cr-which .chip', n: 2 }] },
  /* a problem read through (24 October, FC-146): its hours a week in money by the line's cost model on its card — or which input the line is missing */
  { name: 'A 6M project — a problem read through', path: `#/project/${sd.pacedProjectId}/fishbone?line=${sd.pacedLineId}&problem=${sd.problemId}&view=read`, must: [
    { what: 'the problem card — its number in money (or the missing input named)', sel: '.pc-money', text: /labour|wage|speed|margin/ },
  ] },
  { name: 'A 6M project — its front page', path: `#/project/${sd.pacedProjectId}`, must: [
    /* this week and next (23 October, docs/JOURNEY.md): done · still to do · planned, opening the journey */
    { what: 'This week and next — opening the journey', sel: '.jn-week button', text: /^Open the journey/ },
    { what: 'the page header — Report ▾ with the status report and the client report', sel: '.part-head .part-menu-b', text: /^Report/ },
    { what: 'the verdict', sel: '.vd' }, { what: 'the fishbone, drawn', sel: 'svg.fb-svg' },
    /* the lean page (17 October, docs/LEAN-PAGE.md slice 4; lib/sixmLean): the 6M report's five tiles on the band — the desk's, as the stage gate's */
    { what: 'the band’s tiles — the gap, problems, roots found, countermeasures, holding', sel: '.vd .vd-tile', n: 5, desk: true },
  ] },
  { name: 'The 6M board', path: `#/project/${sd.pacedProjectId}/board`, must: [{ what: 'the six bones', sel: '.bd6-lanes' }] },
  { name: 'The Pareto', path: `#/project/${sd.pacedProjectId}/pareto`, must: [{ what: 'the ranked losses', sel: '.pr-table' }] },
  { name: 'The lever tree', path: `#/project/${sd.treeProjectId}/tree`, must: [{ what: 'the tree, drawn', sel: '.lt-root' }] },
  { name: 'Line capacity — one line', path: `#/w/${sd.wsId}/standards/${sd.lineStandardId}?at=balance`, must: [
    { what: 'the tool shell — More ▾ and Report ▾', sel: '.ls-head .part-menu-b', n: 2 }, { what: 'the product’s views as tabs — Line capacity on', sel: '.part-views .part-view.on', text: /^Line capacity$/ },
    { what: 'what the sums say', sel: '.cap-says' },
    { what: 'the V-curve, drawn', sel: 'svg.vc-svg', desk: true },
    { what: 'the V on its side', sel: '.vc-rows', phone: true },
    { what: 'the capacity sheet', sel: '.cap-sheet' },
    { what: 'what a unit costs in labour', sel: '.cap-cost' },
    { what: 'what the bottleneck costs a pack, under the sums (or what it needs)', sel: '.cap-money' },
    /* the lean page (17 October, docs/LEAN-PAGE.md): the band, the tiles, the closing line */
    { what: 'the band — the product, where it is, what limits the line', sel: '.ls-head.is-band .ln-verdict' },
    { what: 'the tiles — what it makes, the target, against it, labour a pack, the people', sel: '.cap-tiles .ln-tile', n: 5 },
    { what: 'the closing line', sel: '.ln-close' },
    { what: 'the stations, in order', sel: '.cap-grp' },
    /* set up on the left, seen on the right (16 October) */
    { what: 'the line, drawn beside the stations', sel: '.capx-live svg.cxf-svg' },
    { what: 'what each station can do, in units a minute', sel: '.capx-live .cxb-row', n: 2 },
  ] },
  ...(cap ? [{ name: 'Line capacity — two lines into one wrapper', path: `#/w/${cap.wsId}/standards/${cap.lanesId}?at=balance`, must: [
    { what: 'what the sums say', sel: '.cap-says' },
    { what: 'how many lines feed in', sel: '.cap-shape', },
    /* the chip map gave way to the drawing (16 October: "being able to see what
       you're doing makes no sense") — the same stations, speeds and merge, drawn */
    { what: 'how many lines feed in — step 1, above the stations', sel: '.capx-in .cap-shape' },
    { what: 'the lines drawn meeting, beside the stations', sel: '.capx-live .cxf-merge' },
    { what: 'a column a line in the drawing', sel: '.capx-live .cxf-lane', n: 2 },
    { what: 'the way to the target', sel: '.cap-plan' },
    { what: 'a V for each line and where they merge — on the page, not only the paper', sel: 'svg.vc-svg', n: 3, desk: true },
    { what: 'a V on its side for each line and where they merge', sel: '.vc-rows', n: 3, phone: true },
    { what: 'a sheet for each line and where they merge', sel: '.cap-sheet', n: 3 },
  ] }] : []),
  { name: 'Line capacity — what a line can make', path: `#/balances?line=${sd.line7WsId}`, must: [
    /* Carry on first (10 November): the records under the line's name, the newest with its button; the analysis below in
       "The line as a whole" (ui/Fold — shut until opened; the inventory opens every shut fold, as on any page) */
    { what: 'Carry on — the records first', sel: '.lt-carry-h', text: /^Carry on$/ },
    { what: 'the one worked on last, opened through its named row', sel: '.lt-carry .lt-li.is-last-worked .lt-row .lt-open-hint', text: /^Carry on →$/ },
    { what: 'the line-wide analysis folded under “The line as a whole”', sel: '[data-fold="line-whole"] .fold-t', text: /^The line as a whole$/ },
    { what: 'the answer first', sel: '.lch-hero' },
    { what: 'theoretical · demonstrated · plannable, each opening why', sel: '.lch-mx .mx', n: 3 },
    { what: 'where and when it stops — a machine × day grid', sel: '.lch-hm-row', n: 2 },
    { what: 'the week, to send', sel: '.lch-brief' },
    { what: 'ask about the line', sel: '.lch-ask' },
    { what: 'where the time went, band by band', sel: '.lch-bands .lch-band', n: 3 },
    { what: 'will next week’s orders fit', sel: '.lch-dem' },
    { what: 'which first when the line is full — throughput per constraint minute (31 October, FC-042)', sel: '.lch-mix' },
  ] },
  /* THE LINE BALANCE, its own tool (17 October) — at the old People tab's address too, which still opens it */
  { name: 'Line balance — one product', path: `#/w/${sd.wsId}/standards/${sd.lineStandardId}?at=balance&view=work`, must: [
    { what: 'the product’s views as tabs — Line balance on', sel: '.part-views .part-view.on', text: /^Line balance$/ },
    { what: 'each person’s work, stacked against takt', sel: 'svg.wb-svg' },
    { what: 'each person, where they work and their bar against takt', sel: '.wb-person .wb-bar', n: 3 },
    { what: 'what the bottleneck costs, or what it needs', sel: '.wb-cost' },
    { what: 'time each person', sel: '.wb-time', n: 3 },
    /* the lean page (17 October): the band, the tiles in the strip's place, the closing line */
    { what: 'the band', sel: '.ls-head.is-band' }, { what: 'the tiles — people, takt, the bottleneck person, labour a pack, lost a minute', sel: '.wb-strip .ln-tile', n: 5 },
    { what: 'the closing line', sel: '.wb .ln-close' },
  ] },
  /* THE LINE BALANCE'S LENSES (25 October — knowledge/specs/FC-032-line-balance.md): the one record seen as the time study,
     the combination table and person–machine chart, the order the work must follow, and the five questions asked of each step */
  { name: 'Line balance — Times', path: `#/w/${sd.wsId}/standards/${sd.lineStandardId}?at=balance&view=work&lens=times`, must: [
    { what: 'its five lenses as tabs, Times on', sel: '.wb .part-views .part-view.on', text: /^Times$/ },
    { what: 'each step: its cycles, observed, pace, basic, standard and how sure', sel: '.wb-times .wb-tr', n: 3 },
    { what: 'each person’s task and its planned rate', sel: '.wb-times .wb-task', n: 3 },
    { what: 'the allowance and what it is in money, or what it needs', sel: '.wb-allow' },
    { what: 'standard data — steps timed on other products', sel: '.wb-lib' },
  ] },
  { name: 'Line balance — Person and machine', path: `#/w/${sd.wsId}/standards/${sd.lineStandardId}?at=balance&view=work&lens=machine`, must: [
    { what: 'its five lenses as tabs, Person and machine on', sel: '.wb .part-views .part-view.on', text: /^Person and machine$/ },
    { what: 'the combination table, or how to add a machine step', sel: '.wb-machine .wb-cs-p, .wb-machine .wb-empty' },
  ] },
  { name: 'Line balance — Order of work', path: `#/w/${sd.wsId}/standards/${sd.lineStandardId}?at=balance&view=work&lens=order`, must: [
    { what: 'its five lenses as tabs, Order of work on', sel: '.wb .part-views .part-view.on', text: /^Order of work$/ },
    { what: 'each step with what it must follow', sel: '.wb-order .wb-ord-r', n: 3 },
    { what: 'the balance that keeps the order', sel: '.wb-prop' },
  ] },
  { name: 'Line balance — Improve', path: `#/w/${sd.wsId}/standards/${sd.lineStandardId}?at=balance&view=work&lens=improve`, must: [
    { what: 'its five lenses as tabs, Improve on', sel: '.wb .part-views .part-view.on', text: /^Improve$/ },
    { what: 'the five questions to ask of each step', sel: '.wb-improve .wb-q' },
    { what: 'each step with its four decisions', sel: '.wb-improve .wb-im-r', n: 3 },
    { what: 'what the decisions say, expected until timed again', sel: '.wb-im-says' },
  ] },
  { name: 'Line balance — every product', path: `#/linebalance?line=${sd.wsId}`, must: [{ what: 'each product with its balance said', sel: '.lt-row .lt-says' }] },
  { name: 'All together — one product', path: `#/w/${sd.wsId}/standards/${sd.lineStandardId}?at=all`, must: [
    { what: 'the tool shell — Report ▾', sel: '.ls-head .part-menu-b', text: /^Report/ }, { what: 'the product’s views as tabs — All together on', sel: '.part-views .part-view.on', text: /^All together$/ },
    { what: 'each tool’s sentence', sel: '.tg-strip .tg-cell', n: 3 },
    { what: 'the line station by station', sel: '.tg-st', n: 3 },
    { what: 'each person against takt', sel: '.tg-bars .wb-bar', n: 3 },
    /* the lean page (17 October): the band, each tool's figure as a tile, the closing line */
    { what: 'the band', sel: '.tg .ls-head.is-band' }, { what: 'the tiles — each tool’s own figure', sel: '.tg .ln-tiles .ln-tile', n: 5 },
    { what: 'the closing line', sel: '.tg .ln-close' },
  ] },
  { name: 'Line standard — a map', path: `#/w/${sd.wsId}/standards/${sd.lineStandardId}`, must: [
    { what: 'the tool shell — More ▾ and Report ▾', sel: '.ls-head .part-menu-b', n: 2 },
    { what: 'the board', sel: '.ls-board' }, { what: 'who does what', sel: '.ls-side' },
    { what: 'what the people placed cost — one sentence under the count (24 October, FC-006)', sel: '.ls-money', text: /placed|as Line capacity has them/ },
  ] },
  ...(cap ? [{ name: 'Line standard — long notes, tall shapes', path: `#/w/${cap.wsId}/standards/${cap.lanesId}`, must: [
    { what: 'the board', sel: '.ls-board' },
    { what: 'the bottleneck said first', sel: '.ls-bn-sum' },
    { what: 'words up a tall, narrow shape', sel: '.ls-shape-t.is-up' },
  ] }] : []),
  { name: 'A value stream map', path: `#/value-stream/${sd.lineMapId}`, must: [{ what: 'the tool shell — More ▾ and Report ▾ in its band', sel: '.ln-band .part-menu-b', n: 2 }, { what: 'Belongs to — its line and project, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ }, { what: 'the grid', sel: '.vs-grid' },
    /* 30 October — Rowland: "too complex, many different buttons ... simplify": one primary, one row on the grid, the letters one button a step, the rest behind More ▾ */
    { what: 'the one primary — Time the steps', sel: '.ln-band-acts .btn-primary', text: /^Time the steps/ }, { what: 'the grid’s one row — Lanes by Who · Where, + Add a step', sel: '.vs-bar .vs-add', text: /^\+ Add a step/ },
    { what: 'a letter chip a step — its value, VA · NE · NV, and the way in to the step’s panel', sel: 'button.vs-cls', n: 16 },
    { what: 'the band', sel: '.ln-band' }, { what: 'its seven cards', sel: '.vs-cards .vs-card2' }, { what: 'the action plan', sel: '.ln-plan-p' }, { what: 'the closing line', sel: '.ln-close' },
    /* IN MONEY (knowledge/specs/FC-001-value-stream-money.md, 24 October): the waste work's labour a day and the product waiting, among the cards; the sentence with what is missing named */
    { what: 'the money cards — Waste work a day, Waiting product tied up (FC-001)', sel: '.vs-cards .vs-card2.is-money', n: 2 }, { what: 'the money sentence — the labour said, or the line’s wage named as missing', sel: '.ie-say.ie-money', text: /^Waste work/ }] },
  { name: 'A SMED', path: `#/smed/${sd.changeoverId}`, must: [{ what: 'the tool shell — More ▾ and Report ▾ in its band', sel: '.ln-band .part-menu-b', n: 2 }, { what: 'Belongs to — its line and project, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ }, { what: 'the grid', sel: '.vs-grid' }, { what: 'what it says', sel: '.ie-says' },
    /* the lean page (17 October, slice 6; lib/ie/changeoverLean): the band, five tiles in the strip's place, the action plan, the closing line */
    { what: 'the band', sel: '.ln-band' }, { what: 'the five tiles — now, inside the stop, planned to, stopped in packs and £, bought back', sel: '.ie-strip .ln-tile', n: 5 },
    { what: 'the action plan', sel: '.ln-plan-p' }, { what: 'the closing line', sel: '.ln-close' }] },
  /* A TOOL INSIDE A PROJECT (21 October, docs/PROJECTS.md P2): opened from the
     project's rail, the page keeps the project's rail and lists its own first */
  /* A PROJECT'S ACTIONS (21 October, docs/PROJECTS.md P3): every thing it owes, who, why, where, by when */
  { name: 'Actions — a stage-gate project', path: `#/project/${sd.projectId}/actions`, must: [
    { what: 'the six tiles — open, late, this week, nobody yet, no date, done this week', sel: '.act-tiles .ln-tile', n: 6 },
    /* the page header since B3: the action list in Report ▾ (it was a button saying PDF) */
    { what: 'the page header — Report ▾ with the action list', sel: '.act .part-head .part-menu-b', text: /^Report/ },
    { what: 'group by who, when, where or board in one control', sel: 'select[aria-label="Group actions by"]:has(option[value=person]):has(option[value=date]):has(option[value=where]):has(option[value=board])' },
    { what: 'show everything, late, critical/high or nobody yet in one control', sel: 'select[aria-label="Show actions"]:has(option[value=all]):has(option[value=late]):has(option[value=priority]):has(option[value=nobody])' },
    { what: 'a group a person, each with its actions — folded by who', sel: '.fold .act-li' },
    { what: 'the closing line', sel: '.ln-close' }] },
  { name: 'Actions — a 6M project', path: `#/project/${sd.pacedProjectId}/actions`, must: [
    { what: 'the tiles', sel: '.act-tiles .ln-tile', n: 6 }, { what: 'its actions', sel: '.act-li' }, { what: 'the closing line', sel: '.ln-close' }] },
  /* THE JOURNEY (23 October, docs/JOURNEY.md J2): the project between two dates, day by day */
  { name: 'Journey — a stage-gate project', path: `#/project/${sd.projectId}/journey`, must: [
    { what: 'the page header — Plan something the primary', sel: '.jn .part-head .btn-primary', text: /^Plan something$/ },
    { what: 'the page header — Report ▾ with the journey report for the range', sel: '.jn .part-head .part-menu-b', text: /^Report/ },
    { what: 'the range — its five picks', sel: '[aria-label="Range"] .chip', n: 5 }, { what: 'the range said', sel: '.jn-range-t' },
    { what: 'the four tiles — done, still to do, late, planned', sel: '.jn-tiles .ln-tile', n: 4 },
    /* every tool at a desk; on a phone the list folds to the ticked, Every tool under it */
    { what: 'the tools we will use — a tick a tool', sel: '.jn-tool-list .jn-tool', n: 19, desk: true },
    { what: 'the tools we will use, folded — Every tool', sel: '.fold[data-fold="jn-tools"] .jn-every', text: /^Every tool/, phone: true },
    { what: 'the days in order', sel: '.jn-day' }, { what: 'a day’s lines, each a record’s own', sel: '.jn-day .jn-li' },
    { what: 'today marked', sel: '.jn-day.is-today' }, { what: 'the closing line', sel: '.ln-close' }] },
  /* THE PROJECT REPORT of a method project (1 November, docs/METHODS.md §17) */
  { name: 'The project report — a method project', path: `#/project/${sd.methodProjectId}/method-report`, must: [
    { what: 'the page header — Download PDF the primary', sel: '.mrep .part-head .btn-primary', text: /^Download PDF$/ },
    { what: 'the page header — Report ▾ with the Project report', sel: '.mrep .part-head .part-menu-b', text: /^Report/ },
    { what: 'the band', sel: '.mrep .ln-band' }, { what: 'the four tiles', sel: '.mrep .ln-tile', n: 4 },
    { what: 'the sections — the journey, what everything is telling us, attention, what we wrote', sel: '.mrep .mrep-sec', n: 4 },
    { what: 'a tool in its own sentence', sel: '.mrep-tool .mrep-tool-says' }, { what: 'the journey table', sel: '.mrep-table' },
    { what: 'the closing line', sel: '.ln-close' }] },
  { name: 'Journey — a 6M project', path: `#/project/${sd.pacedProjectId}/journey`, must: [
    { what: 'the range', sel: '[aria-label="Range"] .chip', n: 5 }, { what: 'the four tiles', sel: '.jn-tiles .ln-tile', n: 4 },
    { what: 'the tools we will use', sel: '.jn-tool-list .jn-tool', n: 19, desk: true }, { what: 'the days', sel: '.jn-day .jn-li' }, { what: 'the closing line', sel: '.ln-close' }] },
  /* the parts every page is built from (docs/STRUCTURE.md §7, B1, 23 October) — in development, photographed so a change to a part is seen before it ships */
  { name: 'The parts', path: '#/parts', must: [
    { what: 'the page header — one title, its state', sel: '.part-head h1 .part-tag' },
    { what: 'Report ▾ and More ▾', sel: '.part-head .part-menu-b', n: 2 },
    { what: 'the primary action', sel: '.part-head .btn-primary' },
    { what: 'where it belongs', sel: '.part-belongs' },
    { what: 'the tiles', sel: '.parts .ln-tile', n: 4 },
    { what: 'the views', sel: '.part-views [role=tab]', n: 5 },
    { what: 'the filters that are the counts', sel: '.part-filters .chip', n: 4 },
    { what: 'a state in each of the five colours, with its word', sel: '.parts p .part-tag', n: 5 },
    { what: 'the app\'s eleven tools, from the catalogue', sel: '.parts .part-row', n: 14 },
  ] },
  { name: 'AI Mode — Luna', path: '#/ai', must: [
    /* 8 November, docs/AI-MODE.md: the colleague — the conversation, its context and its door */
    /* a desk only since 20 November: on a phone her name is in the top bar (Luna ▾ — the phone line below), and the row that said only "Luna" under it is gone; a conversation's own title still has its row there (lunar-environment.mjs, tiny-navigation.mjs).
       24 November empty env: the calm header hides the title row — the hero's name stands for it until the first turn. */
    { what: 'the empty conversation names Luna', sel: '.ai-empty-g', text: /^Luna$/ },
    { what: 'the box with Send', sel: '.ai-type' },
    /* 9 November, the box as a chat's: ＋ for a photo taken, photos or a factory document, and the round Send */
    { what: '＋ — a photo taken, photos or a factory document', sel: '.ai-type .ai-plus' }, { what: 'the round Send', sel: '.ai-type .ai-send' },
    { what: 'Luna product shell — not the factory rail', sel: '.nv.is-env', desk: true },
    { what: '☰ in one click (24 November — ChatGPT hamburger, not buried in ⋯)', sel: '.nv-top [data-ai-chats]', n: 1 },
    { what: 'conversations sidebar on a desk', sel: '.ai.is-list .ai-list', desk: true },
    { what: 'Workspaces, Library and Chats in the desk rail', sel: '[data-luna-drawer]', desk: true },
    { what: 'New workspace — a Luna data folder from Luna', sel: '[data-luna-new-project]', text: /New workspace/, desk: true },
    { what: 'Artifacts home for saved charts and reports', sel: '[data-luna-artifacts]', desk: true },
    { what: 'Schedules — first-class jobs (what, when, who, last, next)', sel: '[data-luna-schedules]', desk: true },
    { what: 'Settings in the thin bar', sel: '.nv-top [data-luna-menu] .part-menu-b', n: 1 },
    /* 24 November — empty Luna env: Talk on the compose row, not in More */
    { what: 'Talk on the compose row', sel: '.ai-tools .ai-voice', text: /Talk/, desk: true },
  ] },
  { name: 'How AI Mode is used', path: '#/ai/usage', must: [
    { what: 'Luna product shell — thin bar, no factory menu', sel: '.nv.is-env', n: 1, desk: true },
    /* 8 November, docs/AI-MODE.md §9 (phase 5b): what it costs, what the colleague did, candidates for code — the seed has no
       cloud, so the page says it is not signed in and reads what the device holds */
    { what: 'the AI MODE eyebrow', sel: '.part-head .pace-eyebrow', text: /AI MODE/ },
    { what: 'its title', sel: '.part-head .pace-title', text: /How AI Mode is used/ },
    { what: 'no cloud here, said in a line (not signed in, offline, not reached or not read)', sel: '.aiu-line', text: /Not signed in|could not be reached|could not be read|No signal/ },
    { what: 'its three parts — cost, what the colleague did, candidates for code', sel: '.aiu-sec .ln-h', n: 3 },
    { what: 'the money said in dollars, no rate guessed', sel: '[data-aiu-cost] .sub', text: /US dollars|In pounds/ },
    { what: 'candidates are proposals only', sel: '[data-aiu-candidates] .sub', text: /Proposals only/ },
  ] },
  { name: 'The Story', path: '#/story', must: [
    /* 8 November, docs/STORY.md: the client's continuous journey — the brief, the four figures, since the last update, the chapters;
       at #/ since S5 (#/story an alias) */
    { what: 'the Reports tab on — the Story is one of the Factory\'s papers (16 November, docs/NAV.md N2)', sel: '.nv-tabs .nv-tab.is-on', text: /^Reports$/ },
    { what: 'the brief and the chapters said', sel: '.pace-lede', text: /Why is Line 7 losing output\?/ },
    { what: 'the four figures — found so far · biggest loss · being fixed · proved', sel: '.st-tiles .ln-tile', n: 4 },
    { what: 'since the last update', sel: '[data-story-since]' },
    { what: 'the chapters, the seeded one among them', sel: '.st-ch', n: 1 },
    { what: 'Run an update', sel: '.part-head .btn-primary', text: /Run an update/ },
  ] },
  { name: 'Tools — saved work', path: '#/tools?view=saved', must: [{ what: 'saved work is selected', sel: '.part-view.on', text: /^Saved work$/ }, { what: 'individual saved uses', sel: '[data-line-uses] [data-use]', n: 1 }] },
  { name: 'Programs — compatible all-lines verification link', path: '#/programs?workspace=testing', must: [{ what: 'its Programs heading', sel: 'h1', text: /^Programs$/ }, { what: 'verification plans', sel: '.lp' }] },
  { name: 'Tools — the library', path: '#/tools', must: [
    { what: 'the problem, asked first', sel: '.et-search input' },
    /* 7 November (Rowland: "you've split down every single functionality within its tool and then called each functionality a
       tool"): the status chips and the discipline box are off — they counted catalogue entries as tools. The doors, what each card
       holds, and What we have and what we need to build — tool by tool — are on. */
    /* 13 November: the 6M door is taken off this page — 6M is a card in the list like every other tool (src/tools/sixm) */
    { what: 'Line Talk is directly available', sel: '.et-now .tc-card[data-tool="talk"]' },
    { what: '6M among the tools, a card of its own', sel: '.et-now .tc-card[data-tool="sixm"]' },
    { what: 'the AI toolbox\'s way to how AI Mode is used', sel: '[data-ai-usage-link]', text: /How AI Mode is used/ },
    { what: 'start from the problem — every route', sel: '.et-route-b', n: 20 },
    { what: 'what we have and what we need to build — a row for every tool', sel: '.hd-tools .hd-tool', n: 28 },
    { what: 'the new tools planned and not started, the parts that are not tools, research and left out — each folded with its count', sel: '.hd-group .hd-n', n: 4 },
    /* the eleven a person can open, one tap each — the factory's tools since the rail stopped listing them (23 October, docs/STRUCTURE.md B2) */
    /* since 30 October (docs/TOOLS-SHOWCASE.md, TG1) the rows are the gallery: a card each, with its picture, its one line and use, opening its page; Open › its list */
    { what: 'the first eight working tools, with the whole catalogue one tap away', sel: '.et-now .tc-card', n: 8 },
    { what: 'each working row with its picture or its drawn tile', sel: '.et-now .tc-card .tc-pic', n: 8 },
    { what: 'the one way to show the entire catalogue', sel: '.et-now .et-show-all', text: /All .* tools/ },
    /* THE WORLDS (31 October, docs/TOOLS-WORLDS.md W0): a doorway for each way of working, read from the catalogue's disciplines */
    { what: 'five working-tool categories; Improvement is distinct from the Projects workspace', sel: '.wd-card', n: 5 },
    { what: 'actual working-tool counts', sel: '.wd-card .wd-nums', n: 5 },
  ] },
  /* MY TEMPLATES (11 November, docs/CONSULTANT-WORKSPACE.md C5 — the consultant's own documents, check lists and sheets, at any customer;
     scripts/acceptance/templates.mjs walks the saving, the starting and the separation) */
  { name: 'My templates', path: '#/templates', must: [
    { what: 'its name', sel: '.pace-head h1', text: /^My templates$/ },
    { what: 'what it holds, or how to save one, in one sentence', sel: '[data-templates-says]', text: /template|Save as my template/ },
    { what: 'the Tools workspace selected', sel: '.nv-rail .nv-ri.is-on .nv-ri-l, .nv-bar .nv-bi.is-on .nv-bi-l', text: /^Tools$/ },
  ] },
  /* A WORLD'S HOME (31 October, docs/TOOLS-WORLDS.md W0 — Rowland: "stay on tools and make the statistical world") */
  { name: 'Tools — a world\u2019s home (Statistics)', path: '#/tools/world/statistics', must: [
    { what: 'its name', sel: '.pace-head h1', text: /^Statistics$/ },
    { what: 'its count, as the catalogue counts it', sel: '[data-counts]', text: /tools to open in this world/ },
    { what: 'its tools, each a card with a picture', sel: '.wd-sec[aria-label="The tools of this world"] .tc-card', n: 3 },
    { what: 'method coverage is optional behind its heading', sel: '[data-fold="world-coverage"] .fold-toggle', text: /Methods and coverage/ },
    { what: 'what it holds — every entry with its status in words', sel: '.wd-item .et-st', n: 40 },
    { what: 'other working-tool categories, one tap away', sel: '.wd-others .chip', n: 4 },
  ] },
  /* A TOOL'S OWN PAGE (30 October, docs/TOOLS-SHOWCASE.md, TG2 — Rowland: "view it on a full page, tells me what the tool can be used for") */
  { name: 'Tools — a tool\u2019s own page', path: '#/tools/capability', must: [
    { what: 'its name', sel: '.pace-head h1', text: /^Capability$/ },
    { what: 'its picture', sel: '.tp-hero .tc-pic' },
    { what: 'what you can use it for, in its questions', sel: '.tp-sec[aria-label="What you can use it for"] .tp-qs li', n: 3 },
    { what: 'what you give it and what you get', sel: '.tp-io h2', n: 2 },
    { what: 'what is inside it — its modes, each with its status in words', sel: '.tp-modes .et-st', n: 5 },
    { what: 'where it stands and what it does not do yet', sel: '.tp-sec[aria-label="Where it stands"]' },
    { what: 'the other tools — previous and next', sel: '.tp-pn button', n: 2 },
  ] },
  /* A PROJECT'S TOOLS (23 October, docs/STRUCTURE.md §5.1, B2): the eleven tools left the foot of the project's rail for one page — each tool, how often it is used here, its latest; New on its row */
  /* RESULTS (docs/STRUCTURE.md D9, B5): Numbers and Wins one page, two views */
  { name: 'Results — a 6M project', path: `#/project/${sd.pacedProjectId}?view=data`, must: [
    { what: 'its heading', sel: '.pace-head h1', text: /^Results$/ },
    { what: 'its two views, Numbers and Wins', sel: '.pace-head .part-views .part-view', n: 2 },
    { what: 'Numbers shown, lit', sel: '.pace-head .part-view.on', text: /^Numbers$/ },
  ] },
  { name: 'Tools — a 6M project', path: `#/project/${sd.pacedProjectId}/tools`, must: [
    { what: 'its heading', sel: '.ptools h1', text: /^Tools$/ },
    { what: 'every tool, how often it is used here', sel: '.ptools .lt-row', n: 11 },
    { what: 'New on a tool’s row', sel: '.ptools .lt-li .btn', n: 10 },
    /* the project's Evidence since B5 (docs/STRUCTURE.md D9) */
    { what: 'the line, filmed — the project’s evidence', sel: '.ptools .ptools-film h2', text: /^The line, filmed$/ },
    { what: 'the project’s tabs, Tools on', sel: '.nv-tabs .nv-tab.is-on', text: /^Tools/ }] },
  /* A LINE'S TOOLS — the line's own page narrowed to its tools, with New ▾ (B2) */
  { name: 'A line — its tools', path: `#/lines/${sd.line7WsId}?view=tools`, must: [
    { what: 'the tools on this line', sel: '.pl-tools .pl-tool', n: 4 },
    { what: 'Start a tool — a new use on this line', sel: '.pl .part-head .btn-primary', text: /^Start a tool$/ },
    { what: 'a tick beside each tool — to read them together or start several here (25 October)', sel: '.pl-tick input[type=checkbox]', n: 9 },
    { what: 'what ticking does, said until a tool is ticked', sel: '.pl-pick-hint', text: /Tick tools to read them together in one line report/ },
    { what: 'the line’s tabs, Tools on', sel: '.nv-tabs .nv-tab.is-on', text: /^Tools/ }] },
  /* STOPS TIMED — the line study, the line's first log (docs/STRUCTURE.md D8, B6): named, its four views
     tabs on its page at a desk as on a phone; no screen of it on the rail */
  { name: 'Stops timed — Capture', path: `#/w/${sd.wsId}/capture`, must: [
    { what: 'its name, Stops timed, and the line', sel: '.study-log b', text: /^Stops timed$/ },
    { what: 'its four views as tabs, Capture lit', sel: '.study-views [role=tab]', n: 4 },
    { what: 'Capture the view shown', sel: '.study-views [role=tab][aria-selected=true]', text: /^Capture$/ },
    /* the line study lives under the line's Logs tab (docs/STRUCTURE.md B6) */
    { what: 'where it sits — Tools lit on the line (Stops timed lives under Logs, which lights Tools)', sel: '.nv-tabs .nv-tab.is-on', text: /^Tools$/ }] },
  { name: 'Actions — the factory', path: '#/actions', must: [
    { what: 'the six tiles', sel: '.act-tiles .ln-tile', n: 6 }, { what: 'group by who, when, where, project or board in one control', sel: 'select[aria-label="Group actions by"]:has(option[value=person]):has(option[value=date]):has(option[value=where]):has(option[value=project]):has(option[value=board])' },
    { what: 'every project’s actions and every line’s own problems', sel: '.act-li' }, { what: 'the closing line', sel: '.ln-close' }] },
  { name: 'SMED inside a project', path: `#/smed?project=${sd.pacedProjectId}`, must: [
    { what: 'the project’s tabs — its fishbone among its pages', sel: '.nv-tabs .nv-tab', text: /^Fishbone/ },
    { what: 'whose — the project’s own, everything on its lines, every line', sel: '.ip-scope .chip', n: 3 },
    { what: 'the project’s own SMED', sel: '.lt-li[data-study]' }] },
  { name: 'A loss count', path: `#/losses/${sd.lossId}`, must: [
    { what: 'the tool shell — More ▾ and Report ▾ in its band', sel: '.ln-band .part-menu-b', n: 2 }, { what: 'Belongs to — its line and project, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ },
    { what: 'the waterfall, drawn', sel: 'svg.lf-fall' }, { what: 'what it says', sel: '.ie-says' },
    /* the lean page (17 October, docs/LEAN-PAGE.md): the band, the tiles, the causes, the action plan, the closing line */
    { what: 'the band — what, where, the day and the shift', sel: '.ln-band' }, { what: 'the tiles — good packs, lost, stops, rejects, what it cost', sel: '.ln-tiles .ln-tile', n: 5 },
    { what: 'the top causes', sel: '.lf-tab .lf-row' }, { what: 'the action plan — the countermeasure raised from its biggest bar', sel: '.ln-plan .ln-row' },
    { what: 'the closing line', sel: '.ln-close' },
  ] },
  /* the lean page (17 October, slice 6): the band, the tiles in the strip's place, the action plan, the closing line */
  { name: 'Work sampling', path: `#/sampling/${sd.samplingId}`, must: [{ what: 'the tool shell — More ▾ and Report ▾ in its band', sel: '.ln-band .part-menu-b', n: 2 }, { what: 'Belongs to — its line and project, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ }, { what: 'the round', sel: '.ws-round' },
    { what: 'the band', sel: '.ln-band' }, { what: 'the five tiles — what it costs among them', sel: '.ie-strip .ln-tile', n: 5 }, { what: 'the action plan', sel: '.ln-plan-p' }, { what: 'the closing line', sel: '.ln-close' }] },
  /* A RELIABILITY STUDY (21 October, docs/TOOLKIT.md tool 13): the watch and the event button, the lean tiles (MTBF first), what it means, the graphs — events against watched hours, the gaps, the MTBF day by day — what the stops were, the days, the commentary, the closing line */
  /* A CONTROL CHART (24 October, W2, knowledge/specs/FC-086-charts.md): the tiles, the sentence and its signals in words, the limits set, the chart and the moving range with the CUSUM under it, the pad, the readings, the action plan, the closing line */
  { name: 'Control chart', path: `#/chart/${sd.chartId}`, must: [
    { what: 'the tool shell — More ▾ and Report ▾ in its band', sel: '.ln-band .part-menu-b', n: 2 }, { what: 'Belongs to — its line and project, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ },
    { what: 'the band', sel: '.ln-band' },
    { what: 'the six tiles — readings, centre, limits, signals, since, level (the verdict is the band’s)', sel: '.ie-strip .ln-tile', n: 6 },
    { what: 'the sentence', sel: '.ie-say', text: /^Fill weight — 40 readings against limits .* set from readings 1–20: 2 beyond \(35, 38\)/ },
    { what: 'each signal in words, with what it usually means', sel: '[data-signal]', n: 7 },
    { what: 'the limits set, and Set them again', sel: '.ie-limits-act', text: /Limits set .* from readings 1–20/ },
    { what: 'the chart, the moving range and the CUSUM', sel: '.ie-ch-pic svg', n: 3 },
    { what: 'a point for each reading', sel: '.ie-ch [data-point]', n: 40 },
    { what: 'the pad', sel: '.ie-pad .ie-key', n: 13 },
    { what: 'a note on a reading — New reel', sel: '.ie-notes .chip', n: 3 },
    { what: 'every reading, in order', sel: '.ie-rows li', n: 40 },
    { what: 'Create action directly without a project-only empty plan', sel: '.action-follow-up button', text: /^Create action$/ },
    { what: 'the closing line', sel: '.ln-close' },
  ] },
  /* AN ANALYSIS (24 October, W3a, knowledge/specs/FC-105-analysis.md): twelve fill times before and after — the band's verdict, five tiles, the sentence in "we can be 95% confident", what it does not say, the picture's lanes, the entry (Before / After, the pad, a pasted column), the checks, every reading, Agreed, the action plan, the closing line */
  { name: 'Analysis', path: `#/analysis/${sd.analysisId}`, must: [
    { what: 'the tool shell — More ▾ and Report ▾ in its band', sel: '.ln-band .part-menu-b', n: 2 }, { what: 'Belongs to — its line and project, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ },
    { what: 'the band with its verdict', sel: '.ln-band', text: /Moved the right way/ },
    { what: 'the five tiles — before, after, the change, p, the test', sel: '.ie-strip .ln-tile', n: 5 },
    { what: 'the sentence, in the floor’s words', sel: '.ie-say', text: /^Before 12\.81 s, after 12\.31 s: it fell by 0\.50 s — we can be 95% confident it fell by between 0\.24 and 0\.76 s \(p = 0\.0006\)/ },
    { what: 'what it does not say', sel: '.ie-notclaimed', text: /^What this does not say/ },
    { what: 'the picture’s three lanes — before, after, the change on a zero line', sel: '.ie-an-pic g', n: 3 },
    { what: 'Before and After, the sides of the entry', sel: '.chip-row .chip', n: 2 }, { what: 'the pad', sel: '.ie-pad .ie-key', n: 13 },
    { what: 'a pasted column', sel: '.ie-paste textarea' },
    { what: 'the checks on the readings', sel: '.ie-checks .ie-check' },
    { what: 'every reading, in order', sel: '.ie-readings summary', text: /\(24\)/ },
    { what: 'what was agreed, and Change what was agreed', sel: '.ie-agreed b', text: /did it change, measured · lower is better · 95% confidence/ },
    { what: 'Create action directly without a project-only empty plan', sel: '.action-follow-up button', text: /^Create action$/ },
    { what: 'the closing line', sel: '.ln-close' },
  ] },
  /* SCORED REGISTERS (W5b, FC-064, knowledge/specs/FC-064-criticality.md): hub and one register's list */
  { name: 'Scored registers — the hub', path: '#/scored', must: [
    { what: 'the page named Scored registers', sel: '.part-head .pace-title', text: /^Scored registers$/ },
    { what: 'equipment criticality as a card', sel: '.pl-tool-card', text: /Equipment criticality/ },
    { what: 'the Pugh matrix as a card (FC-143)', sel: '.pl-tool-card', text: /Pugh matrix/ },
    { what: 'the process FMEA as a card (FC-132)', sel: '.pl-tool-card', text: /Process FMEA/ },
    { what: 'the control plan as a card (FC-133)', sel: '.pl-tool-card', text: /Control plan/ },
    { what: 'the fault tree as a card (FC-152)', sel: '.pl-tool-card', text: /Fault tree/ },
    { what: 'optimising settings as a card (FC-112)', sel: '.pl-tool-card', text: /Optimising settings/ },
  ] },
  { name: 'Process FMEA — its list (FC-132)', path: '#/scored/fmea', must: [
    { what: 'the page named Process FMEA, with New FMEA', sel: '.part-head .pace-title', text: /^Process FMEA$/ },
    { what: 'New FMEA', sel: '.pace-head-actions .btn-primary', text: /^New FMEA$/ },
  ] },
  { name: 'Control plan — its list (FC-133)', path: '#/scored/control-plan', must: [
    { what: 'the page named Control plan, with New control plan', sel: '.part-head .pace-title', text: /^Control plan$/ },
    { what: 'New control plan', sel: '.pace-head-actions .btn-primary', text: /^New control plan$/ },
  ] },
  { name: 'Fault tree — its list (FC-152)', path: '#/scored/fault-tree', must: [
    { what: 'the page named Fault tree, with New fault tree', sel: '.part-head .pace-title', text: /^Fault tree$/ },
    { what: 'New fault tree', sel: '.pace-head-actions .btn-primary', text: /^New fault tree$/ },
  ] },
  { name: 'Optimising settings — its list (FC-112)', path: '#/scored/rsm', must: [
    { what: 'the page named Optimising settings, with New optimisation', sel: '.part-head .pace-title', text: /^Optimising settings$/ },
    { what: 'New optimisation', sel: '.pace-head-actions .btn-primary', text: /^New optimisation$/ },
  ] },
  { name: 'Pugh matrix — its list (FC-143)', path: '#/scored/pugh', must: [
    { what: 'the page named Pugh matrix, with New ranking', sel: '.part-head .pace-title', text: /^Pugh matrix$/ },
    { what: 'New ranking', sel: '.pace-head-actions .btn-primary', text: /^New ranking$/ },
  ] },
  /* PRODUCT ON HOLD (m6-registers, FC-135, knowledge/specs/FC-135-product-on-hold.md): the registers, one a line */
  { name: 'Product on hold — its registers (FC-135)', path: '#/holds', must: [
    { what: 'the page named Product on hold, with New register', sel: '.part-head .pace-title', text: /^Product on hold$/ },
    { what: 'New register', sel: '.pace-head-actions .btn-primary', text: /^New register$/ },
    { what: 'what to do first, when no register is started', sel: '.qsl-empty', text: /A register is a line’s/ },
  ] },
  { name: 'Equipment criticality — its list', path: '#/scored/criticality', must: [
    { what: 'the page named Equipment criticality, with New ranking', sel: '.part-head .pace-title', text: /^Equipment criticality$/ },
    { what: 'New ranking', sel: '.pace-head-actions .btn-primary', text: /^New ranking$/ },
  ] },
  /* THE CALCULATORS (25 October, FC-235, knowledge/specs/FC-235-calculators.md): the hub with every calculator as a card and the saved ones; one calculator's list; a saved calculation — figures left, the answer right, the saved before, the what-if */
  { name: 'Calculators — the hub', path: '#/calc', must: [
    { what: 'the page named Calculators with Report ▾', sel: '.part-head .pace-title', text: /^Calculators$/ }, { what: 'a card each calculator, with what it is for', sel: '.calc-card', n: 4 },
    { what: 'the kanban card counting its saved one', sel: '[data-calc-card=kanban] .calc-card-n', text: /1 saved/i },
    { what: 'the saved calculations, a row each with its calculator and verdict', sel: '.lt-rows .lt-li', n: 3 },
  ] },
  { name: 'One calculator — Kanban sizing', path: '#/calc/kanban', must: [
    { what: 'the page named for the calculator, with New calculation', sel: '.part-head .pace-title', text: /^Kanban sizing$/ }, { what: 'New calculation', sel: '.pace-head-actions .btn-primary', text: /^New calculation$/ },
    { what: 'its saved ones, a row each with Rename and Delete', sel: '.lt-li .lt-acts', n: 1 },
    { what: 'the calculators that carry on from it', sel: '.calc-see .linkish', n: 2 },
  ] },
  { name: 'A calculation — kanbans for trays, with its saved before', path: `#/calc/kanban/${sd.calcKanbanId}`, must: [
    { what: 'the tool shell — More ▾ and Report ▾ in its band', sel: '.ln-band .part-menu-b', n: 2 }, { what: 'Belongs to — its line, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ },
    { what: 'the band with its verdict', sel: '.ln-band', text: /8 kanbans/ },
    { what: 'the figures, each with its box', sel: '.calc-field input', n: 7 }, { what: 'the safety factor saying it is a choice', sel: '[data-chosen=safety]', text: /^A choice, not a measurement\./ },
    { what: 'the money figures folded under In money — all optional', sel: '.calc-money > summary', text: /^In money — all optional$/ },
    { what: 'the five tiles, each with what moved since the saved before', sel: '.calc-tiles .ln-tile', n: 5 }, { what: 'a change since the saved before', sel: '.calc-tiles .ln-ch', text: /fewer than the saved before/ },
    { what: 'the sentence, in the floor’s words', sel: '[data-calc=sentence]', text: /^8 kanbans of 60 trays — a supermarket of at most 480 trays\. The loop carries 400 trays before safety because a refill takes 2 hours; halve that and it carries 200\./ },
    { what: 'how it is worked out', sel: '.calc-working-t tr', n: 6 }, { what: 'the money, said with its because', sel: '[data-calc=money]', text: /^A full shelf is £408\.00 of trays/ },
    { what: 'what this does not say', sel: '.calc-caveats li', n: 4 },
    { what: 'Before → after, the before’s own sentence', sel: '[data-calc=before]', text: /^Before: 16 kanbans of 60 trays/ },
    { what: 'What if…', sel: '.calc-whatif h2', text: /^What if/ },
    { what: 'the action plan', sel: '.ln-plan-p' }, { what: 'the closing line', sel: '.ln-close' },
  ] },
  { name: 'A calculation — what a sampling plan protects, with its curve', path: `#/calc/oc-curve/${sd.calcOcId}`, must: [
    { what: 'the band with both risks', sel: '.ln-band', text: /Risks 3\.7% and 5\.4%/ },
    { what: 'the curve drawn, with its guides and dots', sel: '.calc-pic-svg polyline', n: 1 }, { what: 'the guides’ words — AQL, LQ, 95 in 100, 10 in 100', sel: '.calc-pic-lab', n: 4 },
    { what: 'what it does not say — the licence caveat', sel: '.calc-caveats li', text: /does not hold the tables of ISO 2859-1/ },
    { what: 'the line’s wage offered or typed', sel: '[data-field=rate] input', n: 1 },
  ] },
  /* THE DOCUMENTS (1 November, FC-240, knowledge/specs/FC-240-documents.md): the hub with every kind as a card and the saved ones; one kind's list; a saved charter ready to agree; a saved 8D report */
  { name: 'Documents — the hub', path: '#/doc', must: [
    { what: 'the page named Documents with Report ▾', sel: '.part-head .pace-title', text: /^Documents$/ }, { what: 'a card each kind of document, with what it is for', sel: '.calc-card', n: 5 },
    { what: 'the charter card counting its saved one', sel: '[data-doc-card=charter] .calc-card-n', text: /1 saved/i },
    { what: 'the saved documents, a row each with its kind and status', sel: '.lt-rows .lt-li', n: 3 },
  ] },
  { name: 'One kind of document — Project charter', path: '#/doc/charter', must: [
    { what: 'the page named for the kind, with New charter', sel: '.part-head .pace-title', text: /^Project charter$/ }, { what: 'New charter', sel: '.pace-head-actions .btn-primary', text: /^New charter$/ },
    { what: 'its saved ones, a row each with Rename and Delete', sel: '.lt-li .lt-acts', n: 1 },
    { what: 'the documents that carry on from it', sel: '.calc-see .linkish', n: 2 },
  ] },
  { name: 'A document — a charter ready to agree', path: `#/doc/charter/${sd.docCharterId}`, must: [
    { what: 'the tool shell — More ▾ and Report ▾ in its band', sel: '.ln-band .part-menu-b', n: 2 }, { what: 'Belongs to — its line, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ },
    { what: 'the band with its status', sel: '.ln-band', text: /Ready to agree/ },
    { what: 'the agreement box with its one button', sel: '[data-doc=sign] [data-doc-sign]', text: /^Agree the charter$/ },
    { what: 'the sections of the charter', sel: '.doc-sec', n: 6 }, { what: 'the boxes, each saying needed or optional', sel: '.doc-field .field-label', n: 19 },
    { what: 'the six tiles — filled in first', sel: '.doc-tiles .ln-tile', n: 6 }, { what: 'filled in', sel: '.doc-tiles .ln-tile', text: /Filled in\s*11 of 11/ },
    { what: 'the sentence, in the floor’s words', sel: '[data-doc=sentence]', text: /^Reduce give-away on Line 3 from 4\.1 g a pack to 2 g a pack by 31 Mar 2027, worth £89,107 a year\./ },
    { what: 'the team table', sel: '[data-doc-table="The team"] tbody tr', n: 5 },
    { what: 'the money, said with its because', sel: '[data-doc=money]', text: /^Closing the gap is worth £89,107 a year because/ },
    { what: 'what this does not say', sel: '.doc-caveats li', n: 4 }, { what: 'the action plan', sel: '.ln-plan-p' }, { what: 'the closing line', sel: '.ln-close' },
  ] },
  { name: 'A document — an 8D report with its photos', path: `#/doc/eight-d/${sd.docEightDId}`, must: [
    { what: 'the band with its status', sel: '.ln-band', text: /Ready to close/ }, { what: 'the nine disciplines and what it costs', sel: '.doc-sec', n: 10 },
    { what: 'the page saying nothing is read when it is not on a project', sel: '.doc-reads', text: /not on a project/ },
    { what: 'the days from D0 to each discipline', sel: '[data-doc-table="How long each discipline took"] tbody tr', n: 7 },
    { what: 'the photos box', sel: '[data-photos=problemPhotos] [data-add-photo]', text: /^Add photos$/ },
    { what: 'the containment in money, apart', sel: '[data-doc=money]', text: /£7,056 tied up \(not lost\)/ },
  ] },
  /* THE ANALYSIS, PART TWO (24 October, W3b, knowledge/specs/FC-107-groups-tables-relations.md): three shifts, a table of counts, a relation — each page says its answer in "we can be 95% confident" and draws what it is about */
  { name: 'Analysis — do groups differ', path: `#/analysis/${sd.analysisGroupsId}`, must: [
    { what: 'the band’s verdict — the worst shift, amber', sel: '.ln-band', text: /B is the worst/ },
    { what: 'five tiles — shifts, readings, the widest gap, p, the share between', sel: '.ie-strip .ln-tile', n: 5 },
    { what: 'the sentence, with each pair’s interval', sel: '.ie-say', text: /B is above A by 0\.59 g \(between 0\.34 and 0\.84 g\).*A and C are not shown to differ/ },
    { what: 'a lane a shift with its interval', sel: '.ie-an-pic g', n: 3 }, { what: 'a chip a shift', sel: '.chip-row .chip', n: 3 },
    { what: 'a new shift by name, and the pad', sel: '.ie-pad .ie-key', n: 13 }, { what: 'Levene’s check on the spreads', sel: '.ie-check', text: /Levene/ },
  ] },
  { name: 'Analysis — counts in a table', path: `#/analysis/${sd.analysisTableId}`, must: [
    { what: 'the band’s verdict', sel: '.ln-band', text: /Linked/ },
    { what: 'five tiles — counted, χ², p, Cramér’s V, how sure', sel: '.ie-strip .ln-tile', n: 5 },
    { what: 'the sentence, naming the cell beyond ±2', sel: '.ie-say', text: /Lane 3 has more Misprint than chance would give \(12 against 6\.0\)/ },
    { what: 'the table drawn — nine cells, one marked more', sel: '.ie-tbl td.is-more', n: 1 }, { what: 'a row chip and a column chip for each name', sel: '.chip-row .chip', n: 6 },
    { what: 'the whole table pasted', sel: '.ie-paste textarea' },
  ] },
  { name: 'Analysis — what moves with what', path: `#/analysis/${sd.analysisRelateId}`, must: [
    { what: 'the band’s verdict — linked, not straight, amber', sel: '.ln-band', text: /Linked, not straight/ },
    { what: 'five tiles — pairs, the link, per unit, explained, the shape', sel: '.ie-strip .ln-tile', n: 5 },
    { what: 'the sentence, in the floor’s units', sel: '.ie-say', text: /Seal strength rises 0\.145 N for every extra 1 °C of jaw temperature/ },
    { what: 'the scatter — twelve points, the line and its band', sel: '.ie-an-scatter .ie-an-dot', n: 12 }, { what: 'the prediction box', sel: '.ie-predict input' },
    { what: 'a box a driver and one for the result, and rows pasted', sel: '.ie-relrow input', n: 2 }, { what: 'the shape check', sel: '.ie-check', text: /too straight/ },
  ] },
  /* A RELIABILITY STUDY WITH THE W5 PARTS (25 October — FC-059 repair times, FC-055 short stops, FC-061 growth, FC-060 Weibull, FC-015 calls): the stops timed — their repair time and availability tiles, the sentence, a bar for each stop, the reasons, a fitter's time — the growth with its picture and what was not run, the count's own chips; the calls and the part that wears a chip away */
  { name: 'Reliability study — repairs, growth, calls and a part that wears', path: `#/reliability/${sd.reliabilityFamilyId}`, must: [
    { what: 'the tool shell — More ▾ and Report ▾ in its band', sel: '.ln-band .part-menu-b', n: 2 },
    { what: 'a count a chip — stops, calls, the part that wears', sel: '.rl-seen .chip', n: 3 },
    { what: 'the Repair time and Available tiles beside the study’s own', sel: '.ie-strip .ln-tile .ln-k', text: /^Repair time$/ },
    { what: 'the MTBF now tile — the growth', sel: '.ie-strip .ln-tile .ln-k', text: /^MTBF now$/ },
    { what: 'the repair sentence — typically how long, availability, halving it', sel: '[data-repair]', text: /timed: typically .+ to clear .+Available \d+%/ },
    { what: 'a bar for each stop — waiting and fixing', sel: '.rl-stopbars rect.rl-bar-fix', n: 6 },
    { what: 'what the stops were — the reasons', sel: '.rl-reasons li', n: 2 },
    { what: 'a fitter’s time in money', sel: '[data-fitter]', text: /a repair/ },
    { what: 'the growth — its sentence, the picture, what was not run', sel: '.rl-growth-p [data-growth]' },
    { what: 'the growth picture — the fitted curve', sel: '.rl-growthfig path.rl-fit' },
    { what: 'what the growth did not run', sel: '.rl-caveats li', text: /fit test is not run here/ },
    { what: 'the closing line', sel: '.ln-close' },
  ] },
  /* IS THE GAUGE FIT, AND WHICH SHAPE FITS (25 October, W3c, knowledge/specs/FC-119-gauge.md and FC-114-fitting.md) */
  { name: 'Analysis — is the gauge fit (Type 1)', path: `#/analysis/${sd.analysisGaugeId}`, must: [
    { what: 'the band’s verdict — fit', sel: '.ln-band', text: /Fit/ },
    { what: 'six tiles — readings, bias, Cg, Cgk, the share of the tolerance, money', sel: '.ie-strip .ln-tile', n: 6 },
    { what: 'the sentence, with Cg and Cgk against the need and the share of the tolerance', sel: '.ie-say', text: /Cg 4\.54 and Cgk 4\.03 against 1\.33 — fit for a 10 g tolerance.*uses 4\.4% of it.*reads 0\.112 g high/ },
    { what: 'three lanes — each reading from the reference, its 6s, the slice it may use', sel: '.ie-an-pic g', n: 3 }, { what: 'the least count against the tolerance', sel: '.ie-check', text: /Least count: 0\.01 g/ },
    { what: 'the pad and a pasted column', sel: '.ie-pad .ie-key', n: 13 }, { what: 'where the constants come from', sel: '.ie-more', text: /automotive practice/ },
  ] },
  { name: 'Analysis — is the gauge fit (bias and linearity)', path: `#/analysis/${sd.analysisRangeId}`, must: [
    { what: 'the band’s verdict — the bias changes with size, amber', sel: '.ln-band', text: /The bias changes with size/ },
    { what: 'five tiles — references, worst bias, real at, changes with size, at the limit', sel: '.ie-strip .ln-tile', n: 5 },
    { what: 'the sentence, with the true value at the limit that matters', sel: '.ie-say', text: /reads 0\.159 °C low at 0 and 0\.156 °C high at 80.*a reading of 75 means product at 74\.865 °C/ },
    { what: 'a table row for each reference', sel: '.ie-grid tbody tr', n: 5 }, { what: 'the scatter — fifty readings, the line and its band', sel: '.ie-an-scatter .ie-an-dot', n: 50 },
    { what: 'a chip a reference', sel: '.chip-row .chip', n: 5 }, { what: 'a new reference by its value', sel: 'input[aria-label="New reference"]' },
  ] },
  { name: 'Analysis — is the gauge fit (stability)', path: `#/analysis/${sd.analysisDriftId}`, must: [
    { what: 'the band’s verdict — drifted, red', sel: '.ln-band', text: /Drifted from check 19/ },
    { what: 'five tiles — checks, limits, centre, signals from, trend', sel: '.ie-strip .ln-tile', n: 5 },
    { what: 'the sentence, with the limits from the baseline and the first check that signals', sel: '.ie-say', text: /drifted up.*first 18 checks put the limits at 59\.905 to 60\.268 g.*From check 19/ },
    { what: 'the chart — twenty-five checks, the centre and the limits as a band', sel: '.ie-an-scatter .ie-an-dot', n: 25 }, { what: 'the trend', sel: '.ie-more', text: /Sen’s slope/ },
  ] },
  { name: 'Analysis — which shape fits', path: `#/analysis/${sd.analysisShapeId}`, must: [
    { what: 'the band’s verdict — follows a Weibull', sel: '.ln-band', text: /Follows a Weibull/ },
    { what: 'five tiles — readings, shape, fit, the 99.865th point, beyond the limit', sel: '.ie-strip .ln-tile', n: 5 },
    { what: 'the sentence, with each shape judged and the share beyond the limit beside the count', sel: '.ie-say', text: /a Weibull fits \(Anderson–Darling p = 0\.15.*normal.*lognormal.*exponential.*do not.*3 of 40/ },
    { what: 'a table row for each shape tried, the leader marked', sel: '.ie-grid tbody tr', n: 4 }, { what: 'the probability plot — forty readings on a line of equal values', sel: '.ie-an-scatter .ie-an-dot', n: 40 },
    { what: 'the percentile Ppk beside the bell’s', sel: '.ie-more', text: /Percentile Ppk 0\.69/ }, { what: 'the size said', sel: '.ie-check', text: /Size: 40 readings/ },
  ] },
  { name: 'Reliability study — a line watch (every machine on one clock)', path: `#/reliability/${(sd.reliabilityLineIds ?? [])[0]}`, must: [
    { what: 'the strip of every machine on the line — a row each, the open one marked, what each has counted', sel: '[data-line-watch] .rl-line-row', n: 2 },
    { what: 'the line is said in words — how many machines on one clock', sel: '[data-line-watch]', text: /2 machines on one clock — the watch is stopped/ },
    { what: 'the one watch, the line’s — Start the line’s watch', sel: '.rl-watch .rl-go', text: /^Start the line.s watch again$/ },
    { what: 'a button for each thing counted at this machine', sel: '.rl-buttons .rl-event', n: 1 },
  ] },
  { name: 'Reliability study', path: `#/reliability/${sd.reliabilityId}`, must: [
    { what: 'the tool shell — More ▾ and Report ▾ in its band', sel: '.ln-band .part-menu-b', n: 2 }, { what: 'Belongs to — its line and project, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ },
    { what: 'the band', sel: '.ln-band' },
    { what: 'the watch, running, with its stop', sel: '.rl-watch.is-on .rl-go', text: /^Stop the watch$/ },
    { what: 'a button for each thing counted, all on the one watch (22 October: "three buttons ... three data sets")', sel: '.rl-buttons .rl-event', n: 2 },
    { what: 'the stop button — a tap each one seen', sel: '.rl-event', text: /^Stop/ },
    { what: 'counted side by side — a row each, with its MTBF', sel: '.rl-together tbody tr', n: 2 },
    { what: 'each thing counted a chip away', sel: '.rl-seen .chip', n: 2 },
    { what: 'the five tiles — MTBF, failure rate, watched, stops, what it costs', sel: '.ie-strip .ln-tile', n: 5 },
    { what: 'MTBF first, with its bounds', sel: '.ie-strip .ln-tile:first-child .ln-of', text: /mean time between stops · 90% sure/ },
    { what: 'what it means', sel: '.ln-ins li' },
    { what: 'the stops against watched hours, drawn — the failures beside them', sel: '.rl-fig .rl-step' },
    { what: 'the other thing counted drawn on the same watch', sel: '.rl-fig .rl-other' },
    { what: 'the gaps between stops, drawn — a bar a stretch of running', sel: 'svg.rl-gaps rect.ln-bar', n: 3 },
    { what: 'what it costs in money', sel: '.rl-cost', text: /^What it costs: .+min stood an hour of running/ },
    { what: 'the days', sel: '.rl-days tbody tr' },
    { what: 'the commentary — each remark kept', sel: '.rl-rem li[data-remark]', n: 2 },
    { what: 'the closing line', sel: '.ln-close' },
  ] },
  /* CHECK LOGS (25 October, knowledge/specs/FC-236-check-logs.md — the shape; FC-170, FC-177 with FC-013, FC-062 with FC-234 its first tools): the hub, a kind's list, a log's round, the line's Logs, the project's Logs */
  { name: 'Check logs — the hub', path: '#/logs', must: [
    { what: 'the page’s name and what it says — how many logs, how many overdue or failed', sel: '[data-hub-says]', text: /check logs here/ },
    { what: 'every kind of log as a row, grouped, each saying what it is for and its FC number', sel: '.lt-li .lt-what', n: 5 },
    { what: 'New on a row', sel: 'button[aria-label^="New — "]', n: 5 },
    { what: 'the kinds’ group headings', sel: '.part-sec-h h2', n: 3 },
  ] },
  { name: 'Check logs — one kind’s list', path: '#/log/metal-detection', must: [
    { what: 'the kind’s name and what it is for', sel: 'h1', text: /^Metal detection checks$/ },
    { what: 'New, named for the kind', sel: 'button', text: /^New metal detector check log$/ },
    { what: 'what the list rests on and what is still to confirm', sel: '.lg-rests summary' },
    { what: 'its logs, the most urgent first, each saying where it stands', sel: '.lt-li[data-study]', n: 1 },
  ] },
  { name: 'A check log — the round', path: `#/log/metal-detection/${sd.checkLogs?.['metal-detection']}`, must: [
    { what: 'the tool shell — More ▾ and Report ▾ in the band', sel: '.ln-band .part-menu-b', n: 2 },
    { what: 'Belongs to — its line and project, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ },
    { what: 'the band with its verdict', sel: '.ln-band' },
    { what: 'the tiles — done on time, missed, failed, product held — each of the plan and since the 7 days before', sel: '.lg-tiles .ln-tile', n: 4 },
    /* 30 October: the figures are one block, which follows the round on a phone (the round first) */
    { what: 'the figures in one block — the tiles inside it — that a phone puts after the round', sel: '.lg-figs .lg-tiles' },
    { what: 'the sentence — what is due, failed or overdue, and the compliance', sel: '[data-says]', text: /Metal detection checks:/ },
    { what: 'the Round, History and The checks as views of one log', sel: '[role="tab"]', n: 3 },
    { what: 'a card for each check, in the state it is in', sel: 'li.lg-card[data-state]', n: 3 },
    { what: 'a failed check stays red until it passes', sel: 'li.lg-card[data-state="failed"]' },
    { what: 'a pass and a fail a tap each, on the card', sel: 'li.lg-card .lg-pass', n: 1 },
    { what: 'the action plan — the problem the failure raised', sel: '.lg-plan' },
    { what: 'the closing line', sel: '.ln-close' },
  ] },
  { name: 'A check log — a scored audit', path: `#/log/five-s/${sd.checkLogs?.['five-s']}`, must: [
    { what: 'the latest score and the audit before it', sel: '.lg-tiles .ln-tile', text: /Latest score/ },
    { what: 'what it means — the weakest heading, the findings that came back', sel: '.lg-ins li', n: 1 },
    { what: 'Start the audit on the card', sel: 'li.lg-card button', text: /Start the audit/ },
  ] },
  { name: 'A check log — a value route', path: `#/log/condition-route/${sd.checkLogs?.['condition-route']}`, must: [
    { what: 'a reading to type on the card', sel: 'li.lg-card .lg-rec, li.lg-card input' },
    { what: 'what it means — how near the limit, which way it is going', sel: '.lg-ins li', text: /of the band from the upper limit/ },
  ] },
  { name: 'A check log — CILT checks', path: `#/log/cilt/${sd.checkLogs?.cilt}`, must: [
    { what: 'Tag an abnormality on a card — red or white', sel: 'li.lg-card button', text: /Tag an abnormality/ },
    { what: 'a card for each check', sel: 'li.lg-card[data-state]', n: 1 },
  ] },
  { name: 'A line — its logs', path: `#/lines/${sd.wsId}?view=logs`, must: [
    { what: 'Stops timed, the line’s first log', sel: '[data-section="logs"] .pl-tool.is-stops' },
    { what: 'what the line’s check logs say — how many, how many overdue or failed', sel: '[data-line-logs-says]', text: /check logs/ },
    { what: 'a row for each check log, saying where it stands', sel: '[data-log-row]', n: 5 },
  ] },
  { name: 'A project — its logs', path: `#/logs?project=${sd.projectId}`, must: [
    { what: 'what the project’s own check logs say', sel: '[data-hub-says]', text: /check log here/ },
    { what: 'the project’s, its lines’, all lines — whose', sel: '.ip-scope .chip', n: 2 },
  ] },
  /* PROJECTS LISTS THE PROJECTS (docs/STRUCTURE.md §5.6, B5) — the kinds as counts, a row a project */
  { name: 'Projects', path: '#/projects', must: [
    { what: 'one method selector with the counts — All first', sel: '.proj-list select.proj-kind-f', text: /All projects · \d+/ },
    { what: 'a row a project — its kind and who leads it, its lines and its handover', sel: '.proj-list li.part-row', n: 3 },
    { what: 'All lines, to narrow it to one', sel: '.proj-list select.proj-line-f' },
  ] },
  /* NEW JOB: Performance (6M) on the main screen; no install link since 30 Oct (was under an advanced link, 29 Oct, docs/FAULTLINE-FAULT-MODEL.md) */
  { name: 'New project', path: '#/projects?new=1', must: [
    /* the eight methods (31 October, docs/METHODS.md M3 — "the method equals the project"): a card each, its question and its sections, none picked */
    { what: 'a card for each of the eight methods', sel: '.proj-model-grid .proj-model-opt', n: 8 },
    { what: 'PDCA — how do we improve one number steadily', sel: '.proj-model-opt .proj-model-t', text: /^PDCA$/ },
    { what: 'the stage gate is one of them', sel: '.proj-model-opt .proj-model-t', text: /^Stage gate$/ },
    { what: 'a method’s sections on its card', sel: '.proj-model-opt .proj-model-s', text: /Plan · Do · Check · Act/ },
    /* a picture on each card and a way to the method's own page (1 November, docs/METHODS.md §15 — "just like tools I want pictures so user can see") */
    { what: 'a picture on each of the eight cards', sel: '.proj-model-opt .tc-pic', n: 8 },
    { what: 'How it works — a way to each method’s own page', sel: '.proj-model-card .proj-model-more', n: 8 },
    /* 'Need a formal install with gates?' taken off 30 October (Rowland: "remove it") — the stage-gate track is no longer offered on this page */
  ] },
  /* A METHOD'S OWN PAGE (1 November, docs/METHODS.md §15 — Rowland: "Projects .. just like tools I want pictures so user can see .. whats each step means") */
  { name: 'Methods — a method’s own page', path: '#/methods/dmaic', must: [
    { what: 'its name', sel: '.pace-head h1', text: /^DMAIC$/ },
    { what: 'its picture', sel: '.tp-hero .tc-pic' },
    { what: 'when to reach for it, when not, and an example on a food line', sel: '.tp-hero-side p', n: 3 },
    { what: 'each of its five steps, said as what it means · what to do · what you get', sel: '.mp-steps .sg-step .sg-three', n: 5 },
    { what: 'the tools that fit each step, each with its status in words', sel: '.mp-steps .mp-tools li', n: 20 },
    { what: 'where it comes from', sel: '.tp-sec[aria-label="Where it comes from"]' },
    { what: 'the other seven methods, one tap away', sel: '.mp-others .chip', n: 7 },
  ] },
  /* A PROJECT THAT RUNS A METHOD (31 October, docs/METHODS.md M3): its sections in order and the tools that fit each */
  { name: 'A method project — its sections', path: `#/project/${sd.methodProjectId}`, must: [
    { what: 'its heading — the method', sel: '.pmethod h1', text: /^DMAIC$/ },
    { what: 'its five sections in order', sel: '.pmethod .pace-sec-title', n: 5 },
    { what: 'a tool a row, said honestly (built, a mode, built into the app, not built yet)', sel: '.pmethod .lt-li', n: 20 },
    { what: 'New on a tool that exists', sel: '.pmethod .lt-li .btn', n: 5 },
    { what: 'Add a tool in each section', sel: '.pmethod .pmethod-add button', text: /^Add a tool$/ },
  ] },
  /* A VIDEO STUDY (18 October, docs/VIDEO.md): footage read for the work at each station, reviewed, worked out as a line balance */
  { name: 'Video studies', path: '#/video', must: [
    { what: 'a row a study — its standing, its kind, its footage and line', sel: '.lt-li[data-study]' },
    { what: 'New video study', sel: '.pace-head-actions button', text: /^New video study$/ },
    /* before a long study (19 October, docs/VIDEO-FEASIBILITY.md) */
    { what: 'Can this phone film a long study?', sel: '.vck-door button', text: /^Can this phone film a long study\?$/ },
  ] },
  /* New, from what is to be found out (19 October, docs/VIDEO-DESIGN.md D1, D5): the study chosen, how to film it before the footage */
  { name: 'New video study', path: '#/video?add=1', must: [
    { what: 'what do you want to find out', sel: '.vid-new textarea' },
    { what: 'the study — read from the words, or picked', sel: '.vid-new select[aria-label="The study"]' },
    { what: 'how to film it, before the footage', sel: '.vid-new .vfit-plan summary', text: /^How to film it — side-on, raised · Measured from footage today$/ },
    { what: 'the footage', sel: '.vid-new input[type=file]' },
  ] },
  /* the phone check (19 October, docs/VIDEO-FEASIBILITY.md): what the phone offers, then the test — what it found shows only after a run, which video-check.mjs drives */
  { name: 'Can this phone film a long study?', path: '#/video-check', must: [
    { what: 'its question', sel: 'h1', text: /^Can this phone film a long study\?$/ },
    { what: 'what this phone offers — what it films, the screen, room, the battery', sel: '.vck-offers .vck-line', n: 4 },
    { what: 'how long — two minutes to an hour', sel: '.vck-len [role=radio]', n: 4 },
    { what: 'Start the test', sel: '.vck-start .btn-primary', text: /^Start the test$/ },
  ] },
  { name: 'A video study', path: `#/video/${sd.videoStudyId}`, must: [
    { what: 'the tool shell — More ▾ and Report ▾ in its header', sel: '.part-head .part-menu-b', n: 2 }, { what: 'Belongs to — its line and project, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ },
    { what: 'where it stands — never verified while one is to review', sel: '[data-standing]', text: /to review · \d+ accepted/ },
    /* the facts, and where the footage is: said after them when it is here, or in the player when it is not (the seed's is not) */
    { what: 'the footage and its facts, and where the footage is (on this device only, waiting to go up, in the cloud, or over what the cloud takes)', sel: '.vid-panel', text: /^(?=[\s\S]*line4-morning\.webm — 0:32\.0 · 1280×720)(?=[\s\S]*(kept on this device only|on this device, waiting to go up to the cloud|in the cloud — your other devices play it|over the \d+ MB the cloud takes|sign in to send it to the cloud|not on this device yet))/ },
    /* is this footage fit for the study? (19 October, docs/VIDEO-DESIGN.md D6): the verdict, what is not fine, the rest folded, what it can tell, how to film it */
    { what: 'is this footage fit for the study — the verdict', sel: 'section.vid-fit [data-fit-headline]', text: /^This footage suits line balance, with 3 things to watch\.$/ },
    { what: 'the checks — what is not fine, the rest folded', sel: 'section.vid-fit .vfit-fine summary', text: /^Fine: .*the camera/ },
    { what: 'what this footage can tell you — measured, worked out, interpreted', sel: 'section.vid-fit .vfit-claims li', n: 7 },
    { what: 'how to film it', sel: 'section.vid-fit .vfit-plan summary', text: /^How to film it/ },
    /* calm (11 November, docs/DESIGN.md): where the reading stands and the one next step first; the secondary parts each a fold the inventory opens */
    { what: 'where the reading stands and the one next step — Review the n still to review', sel: '.vid-job .btn-primary', text: /^Review the \d+ still to review$/ },
    { what: 'the secondary parts each a fold — stations and reading, every event, the standard, what the footage can tell', sel: '.vid-study .fold[data-fold^="vid-"] .fold-t', n: 4 },
    { what: 'the stations in view', sel: '.vid-zone-rows li', n: 3 },
    { what: 'every event on its station’s lane', sel: '.vid-bar', n: 12 },
    { what: 'every event in the list, how it is known and what was decided — each end’s ±', sel: '.vid-ev .vid-ev-how', text: /each end ±0\.05 s/ },
    { what: 'an event the footage flags — the light jumped', sel: '.vid-ev .vid-ev-flag', text: /the light jumped here — check it on the footage/ },
    { what: 'each station’s work with its 95% interval, cycles of those needed, and no movement between', sel: '.vid-table tbody tr', n: 3 },
    { what: 'each station’s workload drawn — work and no movement', sel: 'svg.vid-load [data-station]', n: 3 },
    { what: 'the people’s work stacked against takt', sel: '.vid-stacks svg' },
    { what: 'what it says, each line said how it is known', sel: '.vid-findings li[data-kind]' },
    { what: 'asked in words', sel: '.vid-ask input' },
    { what: 'the report', sel: '.pace-head-actions button', text: /^Report$/ },
  ] },
  /* LINE TALK (20 October, docs/LINE-TALK.md): the AI tool — one person talks on the line; every talk on a line, newest first */
  { name: 'Line Talk', path: `#/talk?line=${sd.wsId}`, must: [
    { what: 'its name', sel: 'h1', text: /^Line Talk$/ },
    { what: 'start one on this line', sel: '.tk-new .tk-start', text: /^Start a Line Talk on / },
    { what: 'every talk on the line, what was said in a line', sel: '.lt-row', text: /Line 7 — morning walk[\s\S]*4 pieces said/ },
  ] },
  /* a talk: the conversation as it was left — pieces the phone wrote down, one corrected, a photo, a typed line, one not written down (recorded before 21 October), one written down with no recording; a report asked for and Line Talk's answer with the document it wrote (slice 2, 20 October) — and the box to carry on, as a chat's (21 October) */
  { name: 'A Line Talk', path: `#/talk/${sd.talkId}`, must: [
    { what: 'the tool shell — Rename and Delete in More ▾', sel: '.part-head .part-menu-b', text: /^More/ },
    // Page Back and the saved location replace the redundant Every Line Talk shortcut (18 November).
    { what: 'the tool heading without duplicate navigation', sel: '.pl-eyebrow', text: /^LINE TALK$/ },
    { what: 'its original saved line, directly reachable', sel: `[data-record-location] a[href="#/lines/${sd.wsId}"]`, text: /^Line · Line 7 — smoke test$/ },
    { what: 'change the saved area or line', sel: '[data-record-location] button', text: /^Change location$/ },
    { what: 'what was said, in a line — its answers and document counted', sel: '.tk-sum', text: /^4 pieces said, 2 min · 1 photo · 2 typed · 1 answer · 1 document — 1 not written down\.$/ },
    { what: 'what Line Talk knows — the line’s records, said in a line', sel: '.tk-knows summary', text: /^What Line Talk knows — .+: \d+ machines? · / },
    { what: 'every turn in the order it happened', sel: '.tk-turn', n: 8 },
    { what: 'a correction over what was heard, the heard kept beside it', sel: '.tk-turn .tk-heard', text: /^As heard: Starting at the bagger, it is running at about sixty a minute/ },
    { what: 'a piece not written down — why, the recording kept, and how to type the words over it', sel: '.tk-turn .tk-fail', text: /^Not written down — No signal while it was said, so the phone could not write it down\. The recording is kept — play it, and type what was said with Correct\.$/ },
    { what: 'a piece written down by a phone that does not record — the words, no recording', sel: '.tk-turn[data-kind=said]:not(:has(> span.sub)):not(:has(audio))', text: /Back at the bagger\. The jaws are clean now\./ },
    { what: 'a photo by its label', sel: '.tk-turn[data-kind=photo] .tk-label', text: /^P1$/ },
    { what: 'Line Talk’s answer, its words as written', sel: '.tk-turn.is-reply .tk-ans', text: /Here is the line-walk report/ },
    { what: 'the current document it wrote, to open as a report', sel: '.tk-turn.is-reply .tk-doc', text: /Line-walk report[\s\S]*Current[\s\S]*Line 7 — morning walk[\s\S]*2 sections · 1 photo[\s\S]*Open report/i },
    { what: 'a figure it was not given, said to check', sel: '.tk-turn.is-reply .tk-unsure', text: /^Check before you use it: 8 is not in what was said or in Faultline’s records\.$/ },
    { what: 'the microphone in the box — talk, and the words come up in it (21 October)', sel: '.tk-bar .tk-mic[aria-label="Talk into the box"]' },
    { what: 'a photo', sel: '.tk-bar .tk-photo[aria-label="Add a photo"]' },
    { what: 'the shortcuts to the usual documents', sel: '.tk-bar .tk-chip', n: 4 },
    { what: 'typing into it', sel: '.tk-bar .tk-type textarea' },
    { what: 'Send — nothing new to answer yet', sel: '.tk-bar .tk-send', text: /^Send$/ },
    { what: 'how: the microphone or typing', sel: '.tk-bar .tk-hint', text: /^Tap the microphone and talk, or type — add a photo whenever it helps\.$/ },
  ] },
  /* the document Line Talk wrote, opened (slice 2): what it is, each section with its points saying where they come from, its photo with its caption, the PDF */
  { name: 'A Line Talk document', path: `#/talk/${sd.talkId}?doc=seedt-8`, must: [
    { what: 'where it is — back to the talk', sel: '.tk-docv .pl-eyebrow', text: /^LINE TALK · DOCUMENT · ‹ Back to the talk$/ },
    { what: 'a figure it was not given, said to check', sel: '.tk-docv .tk-unsure', text: /^Check before you send it: 8 is not in what was said or in Faultline’s records\.$/ },
    { what: 'its sections', sel: '.tk-dsec', n: 2 },
    { what: 'each point with where it comes from', sel: '.tk-dpt .tk-dbasis-r', n: 4 },
    { what: 'its photo, labelled, with its caption to edit', sel: '.tk-dph[data-photo=P1]', text: /P1/ },
    { what: 'on paper', sel: '.tk-dacts button', text: /^Download PDF$/ },
  ] },
  { name: 'A capability study', path: `#/capability/${sd.studyId}`, must: [{ what: 'the tool shell — More ▾ and Report ▾ in its band', sel: '.ln-band .part-menu-b', n: 2 }, { what: 'Belongs to — its line and project, Change', sel: '.ie-place .part-belongs-c', text: /^Change$/ }, { what: 'the readings, drawn', sel: 'svg.ie-dots' },
    { what: 'before capability — the three checks', sel: '.ie-checks .ie-check' }, { what: 'the histogram', sel: 'svg.ie-hist rect.ie-bar' },
    { what: 'the band', sel: '.ln-band' }, { what: 'the tiles', sel: '.ie-strip .ln-tile' }, { what: 'Create action directly without a project-only empty plan', sel: '.action-follow-up button', text: /^Create action$/ }, { what: 'the closing line', sel: '.ln-close' },
    /* IN MONEY (knowledge/specs/FC-156-capability-money.md, 24 October): the give-away tile and the sentence with its because, from the packs a shift and £ a kg typed on the study */
    { what: 'the money — Give-away a pack, a shift and a week (FC-156)', sel: '.ie-strip .ln-tile', text: /^Give-away/ }, { what: 'the money sentence with its because', sel: '.ie-say.ie-money', text: /^Give-away .*because the mean/ }] },
  /* A VISIT (11 November, docs/CONSULTANT-WORKSPACE.md C3; screens/VisitScreen) — a day at a customer: what we were asked, what was found
     that day read from the customer's lines, the photos, the measurements, what we recommend; a problem held at the customer offering
     Place on a line. Made by its `prep` just before it is looked at, LAST on this list: a second customer turns #/ into the consultant's
     home, which no page before it expects. */
  { name: 'A visit', path: '#/visit/inventory-visit', prep: async () => {
    const db = await import('/src/db.ts');
    const v = await import('/src/lib/visits.ts');
    if ((v.visitsOf(await db.listAllStudies())).some(x => x.id === 'inventory-visit')) return;
    const t0 = Date.now();
    const sid = crypto.randomUUID();
    await db.putStudy({ id: sid, tool: 'story', name: 'Hartley Foods — the story', agreed: { story: { client: 'Hartley Foods', brief: '', startedAt: t0 } }, facts: { chapters: [], visits: [{ id: 'inventory-visit', day: v.dayOf(t0), startedAt: t0 - 60000, site: 'Leeds', brief: 'Look at packing performance — nights are worst' }] }, uses: [], startedAt: t0, createdAt: t0, updatedAt: t0 });
    const h = await db.createWorkspace(v.holdingName('Hartley Foods'));
    await db.updateWorkspace({ ...h, lineType: v.HOLDING_TYPE, clientName: 'Hartley Foods', siteName: 'Leeds' });
    const l = await db.createWorkspace('Hartley Packing 1');
    await db.updateWorkspace({ ...l, clientName: 'Hartley Foods', siteName: 'Leeds' });
    await db.addSnag({ id: crypto.randomUUID(), workspaceId: h.id, problem: 'Guard on the infeed is loose', status: 'open', priority: 'high', raisedAt: t0, updatedAt: t0, media: [] });
  }, must: [
    { what: 'what it is — a visit, in hand', sel: '.part-head .pace-eyebrow', text: /^VISIT · IN HAND$/ },
    { what: 'the customer and the day', sel: '.part-head .pace-title', text: /^Hartley Foods — / },
    { what: 'what it found, in a line', sel: '[data-visit-says]', text: /1 problem/ },
    { what: 'End the visit — the one primary while it is in hand', sel: '.part-head .btn-primary', text: /^End the visit$/ },
    { what: 'the visit report, in Report ▾', sel: '.part-head .part-menu-b', n: 2 },
    { what: 'what we were asked', sel: '[data-visit-brief]', text: /packing performance/ },
    { what: 'what was found — a row a problem, opening it', sel: '[data-visit-problem]' },
    { what: 'a problem held at the customer — Place on a line', sel: '[data-place-on-line] select' },
    { what: 'what we recommend next', sel: 'textarea[aria-label="What we recommend next"]' },
  ] },
];
