/* WHAT IS ON THE SCREEN, IN WORDS (10 December — Rowland's three lenses: "the 3 connected to data — UI showing what the user has
 * requested"). Beside a page Luna was told only its address ("the page at #/lines/abc?view=machines"); she now hears what the page IS
 * — "the line's Machines tab", "a SMED changeover study", "the Actions list" — so "this", "these" and "what am I looking at" are
 * answered about the page in front of the person. Words only: no figure is read or made here. Pure. */
import type { Route } from '../state/useRoute';

const STUDY_VIEWS: Record<string, string> = {
  capability: 'a capability study', map: 'a value stream map', changeover: 'a SMED changeover study', sampling: 'a work sampling study',
  losses: 'a losses study', reliability: 'a reliability study', chart: 'a chart study', analysis: 'an analysis', calc: 'a calculation',
  doc: 'a document', scored: 'a scored assessment', board: 'a maintenance board', log: 'a check log', 'saved-study': 'a saved video study',
};
const LINE_VIEWS: Record<string, string> = {
  machines: 'Machines', actions: 'Actions', tools: 'Tools', reports: 'Reports', projects: 'Projects', setup: 'Set up', logs: 'Logs', performance: 'Performance',
};
const PROJECT_PAGES: Partial<Record<Route['name'], string>> = {
  actions: 'Actions', journey: 'Journey', plan: 'Plan', materials: 'Materials', notes: 'Meeting points', clientReport: 'Customer report', methodReport: 'Method report',
  projectMachines: 'Machines', projectTools: 'Tools', fishbone: 'Fishbone', board: 'Board', pareto: 'Pareto', leverTree: 'Lever tree', fixes: 'Fixes',
  install: 'Installation', handover: 'Handover', gateSetup: 'Set up', now: 'Now', programs: 'Programs', machine: 'a machine', projectLine: 'a line in the project',
  standard: 'the line standard', recovery: 'the recovery program', projectMethod: 'the method', testing: 'Testing', test: 'a test',
};
const PAGES: Partial<Record<Route['name'], string>> = {
  home: 'Luna home', ai: 'Luna', today: 'Today', projects: 'the Projects list', quickSnags: 'the Problems list', allActions: 'the Actions list',
  factory: 'the Factory (lines and set up)', factoryMachines: 'every machine in the factory', dataConnections: 'Data connections', tools: 'the Tools directory',
  library: 'the Library of papers and photos', business: 'Business and people', templates: 'My templates', aiContacts: 'email Contacts', aiDashboards: 'your dashboards', aiWalks: 'Walk notes', aiReports: 'Reports', aiUsage: 'AI usage',
  story: 'the Story (client update)', overview: 'the Factory overview', clients: 'the customers home', area: 'an area of the factory', areaReport: 'an area report',
  linePrograms: 'line Programs', lineTools: 'line tools', sixmList: '6M problems', sixmTool: 'a 6M problem', methodPage: 'a method page', toolPage: 'a tool page',
  toolWorld: 'a tool family', videos: 'video studies', talks: 'Line Talks', paceReport: 'the customer report',
};

/** The page in a few words, for Luna's "screen" context — or undefined for a page with no name of its own. */
export function describePage(route: Pick<Route, 'name' | 'view' | 'key' | 'query'>): string | undefined {
  const q = route.query;
  if (route.name === 'lineHome') { const v = LINE_VIEWS[q.get('view') ?? '']; return v ? `the line's ${v} tab` : "the line's overview"; }
  if (route.name === 'lineReport') return 'the line report';
  if (route.name === 'lineMachine') return 'a machine on the line';
  if (route.name === 'lineProgramsReport' || route.name === 'lineProgramReport') return "the line's programs report";
  if (route.name === 'study' || route.name === 'studies') {
    const what = STUDY_VIEWS[route.view ?? 'capability'] ?? 'a study';
    const kind = route.key ? ` (${route.key.replace(/[-_]+/g, ' ')})` : '';
    if (route.view === 'logs') return 'the check Logs';
    return route.name === 'study' ? `${what}${kind}` : `the list of ${what.replace(/^an? /, '')}s${kind}`;
  }
  const project = PROJECT_PAGES[route.name];
  if (project) return /^(?:a|an|the) /.test(project) ? `${project} (in a project)` : `the project's ${project}`;
  if (route.name === 'projectDashboard' || route.name === 'projectSetup') return "the project's front page";
  return PAGES[route.name];
}
