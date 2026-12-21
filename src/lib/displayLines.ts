import { listWorkspaces } from '../db/workspaces';
import { allPaceLines } from '../db/pace';
import { displayRead } from './displayStudies';

// Only simultaneous screen projections share these rows. A chat request,
// customer check or write must read its own current scope.
export const displayWorkspaces = displayRead(() => listWorkspaces());
export const displayPaceLines = displayRead(() => allPaceLines());
