/* Named destinations and the everyday words used to find them in the directory. */
import type { IconName } from './Icon';

export interface Place {
  key: string; label: string; icon: IconName; says: string;
  /** The page it opens — or `account`, the Account sheet (ui/AccountMenu). */
  to: string;
  /** Other words it is found by; never shown. */
  words: string;
}

export const PLACES: Place[] = [
  { key: 'machines', label: 'Machines', to: '/machines', icon: 'machine', says: 'Every machine, line by line', words: 'machine equipment asset kit manual' },
  { key: 'projects', label: 'Projects', to: '/projects', icon: 'board', says: 'The improvement work under way', words: 'project start new improvement pdca dmaic a3 8d kaizen kata method' },
  { key: 'problems', label: 'Problems', to: '/snags', icon: 'warning', says: 'Every problem, by line and priority', words: 'problem issue fault snag raise report critical' },
  { key: 'actions', label: 'Actions', to: '/actions', icon: 'check', says: 'Who owes what, by when', words: 'action task todo owes owed late overdue due tracker gantt' },
  { key: 'tools', label: 'Tools', to: '/tools', icon: 'chart', says: 'Every tool, study and calculator', words: 'tool capability pareto smed changeover balance capacity value stream sampling reliability control chart analysis 6m fishbone' },
  { key: 'library', label: 'Library', to: '/library', icon: 'document', says: 'Every report and paper made', words: 'reports pdf papers download saved copies print' },
  /* the customers themselves (21 November — Rowland: "Can't find archive client?") */
  { key: 'customers', label: 'Customers', to: '/factory?customer=manage', icon: 'people', says: 'Add, archive or continue a customer (client)', words: 'customers clients business company new unarchive restore bring back reinstate put away finished' },
  /* the business's own systems Luna reads (docs/DATA-CONNECTIONS.md) — a place of its own since 20 November (Rowland: "Where is the connector … for Luna") */
  { key: 'connections', label: 'Data connections', to: '/factory/data', icon: 'cloud', says: 'The business’s own systems Luna reads', words: 'connect connector connectors connection link file sharepoint onedrive microsoft excel workbook spreadsheet csv mes erp import data send email outlook mail' },
];

export const FINDS: Place[] = [
  { key: 'site-reports', label: 'Site reports', to: '/room?view=reports', icon: 'document', says: 'Create or download a report for this site', words: 'reports control room monday pack lines projects' },
  { key: 'add-line', label: 'Add a line', to: '/factory?add=1', icon: 'pencil', says: 'Create a production line', words: 'setup settings new line' },
  { key: 'add-area', label: 'Add an area', to: '/factory?add=area', icon: 'pencil', says: 'Create an area at a site', words: 'setup settings new area' },
  { key: 'line-recovery', label: 'Line recovery', to: '/projects?new=1&program=line-recovery', icon: 'board', says: 'Start a recovery project for an underperforming line', words: 'underperforming line improve performance recovery pack bottleneck losses problems capacity' },
  { key: 'luna', label: 'Luna', to: '/ai', icon: 'spark', says: 'Ask Luna — make a report, send it, remind you tomorrow, schedules, artifacts', words: 'luna ask colleague remind reminder tomorrow make report send conversation voice schedules schedule every morning daily briefing artifacts dashboard html' },
  { key: 'people', label: 'People', to: '/business', icon: 'people', says: 'Who is in the business and what each may do — invite someone', words: 'invite team member user roles permission access staff colleague' },
  { key: 'templates', label: 'My templates', to: '/templates', icon: 'document', says: 'Your own sheets and frameworks, at any customer', words: 'template framework checklist reuse' },
  { key: 'standing-jobs', label: 'Standing briefings', to: '/factory?standing=1', icon: 'document', says: 'Briefings on a schedule — every Monday, what moved', words: 'standing job weekly briefing monday digest what moved schedule automated' },
  { key: 'account', label: 'Your account', to: 'account', icon: 'pencil', says: 'Update the app, your brand, how you work, backup, sign out', words: 'update version upgrade install brand logo sign out log logout backup sync profile preferences luna on off' },
];

/** Everything a place is found by: its name, what it is for, and its other words. */
export const placeWords = (p: Place): string => `${p.label} ${p.says} ${p.words}`;

/** The Account sheet asked to open from anywhere (ui/AccountMenu listens). */
export const ACCOUNT_EVENT = 'faultline-account';
export const openAccount = (): void => { window.dispatchEvent(new Event(ACCOUNT_EVENT)); };
