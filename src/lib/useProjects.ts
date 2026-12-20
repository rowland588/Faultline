/* The projects list — every improvement initiative this person can open.
 *
 * There may be none. The app used to mint one called Project Pace on every
 * device, seeded with one factory's lines and undeletable; a person's first
 * project is now the one they start, or the one they are invited to.
 *
 * Like the lines, this re-reads on any data change, so a project created on the
 * laptop shows up on the phone without a reload. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { heldReading } from './heldReading';
import type { MethodKey } from './methods';
import {
  ensureProjects, createProject, patchProject, deleteProject, onDataChange,
  archiveProject, restoreProject, purgeProject, projectContents, releaseInstallationToLine,
  type ProjectStart, type ReleaseInstallationResult,
} from '../db';
import type { Project } from '../types';
import type { PlanModel } from './planModel';

export interface ProjectsState {
  loading: boolean;
  /** The live list — what the screen shows. Archived projects are not in it. */
  projects: Project[];
  /** Put away, and gettable back. Kept separate so no screen has to remember
   *  to filter: forgetting the filter is how an archive stops being one. */
  archived: Project[];
  create: (name: string, lead?: string, model?: PlanModel, method?: MethodKey, programKey?: Project['programKey'], start?: ProjectStart) => Promise<Project>;
  rename: (p: Project, patch: Partial<Project>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  archive: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  /** Gone for good, with everything the project owns. Only ever offered from
   *  the archive, so nothing can be destroyed in one step from the main list. */
  purge: (id: string) => Promise<void>;
  /** What a purge would take, counted so the confirm can say it out loud. */
  contents: (id: string) => Promise<{ store: string; count: number }[]>;
  /** Programs, tests and machines → production line; installation project archived. */
  releaseToLine: (id: string, workspaceId?: string) => Promise<ReleaseInstallationResult>;
}

/** The palette new projects take their accent from, in order — so two projects
 *  made in a row never look the same, and nobody has to pick a colour. */
export const COLORS = ['#2b87d4', '#1f8a4c', '#b4632a', '#7a4fd0', '#0f766e', '#c0392b'];

/* The last reading, so a screen opened next draws at once while nothing has
   been written since, and reads again underneath (lib/heldReading). */
const lastRead = heldReading<Project[]>();

// Pickers redraw together after a write. Share the read only while it is
// running. A write can start a replacement before this one settles.
let pending: { at: number; rows: Promise<Project[]> } | undefined;
function readProjects(at: number) {
  if (pending?.at === at) return pending.rows;
  const rows = ensureProjects().finally(() => {
    if (pending?.rows === rows) pending = undefined;
  });
  pending = { at, rows };
  return rows;
}

export function useProjects(): ProjectsState {
  const [all, setAll] = useState<Project[]>(() => lastRead.get('all') ?? []);
  const [loading, setLoading] = useState(() => !lastRead.get('all'));

  const refresh = useCallback(async () => {
    const at = lastRead.started();
    const rows = await readProjects(at);
    if (lastRead.started() !== at) return;
    lastRead.keep('all', rows, at);
    setAll(rows);
    setLoading(false);
  }, []);

  useEffect(() => {
    let timer: number | undefined;
    const off = onDataChange(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { void refresh(); }, 300);
    });
    void refresh();
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, [refresh]);

  /* Split once, here, rather than filtered at each call site. A screen that
     forgets the filter shows archived projects in the live list, which makes
     the archive pointless in the quietest possible way. */
  const projects = useMemo(() => all.filter(p => !p.archivedAt), [all]);
  const archived = useMemo(() => all.filter(p => p.archivedAt)
    .sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0)), [all]);

  return {
    loading, projects, archived,
    create: async (name: string, lead?: string, model?: PlanModel, method?: MethodKey, programKey?: Project['programKey'], start?: ProjectStart) => {
      const p = await createProject(name, COLORS[all.length % COLORS.length], lead, undefined, model, method, programKey, start);
      setAll(rows => [...rows.filter(row => row.id !== p.id), p].sort((a, b) => a.name.localeCompare(b.name)));
      return p;
    },
    rename: async (p: Project, patch: Partial<Project>) => {
      await patchProject(p.id, patch);
      await refresh();
    },
    /* EVERY project can be archived and deleted, including the one the app used
       to ship with. It was exempted from all three of these, which meant the one
       project nobody chose was the one project nobody could get rid of. */
    remove: async (id: string) => { await deleteProject(id); await refresh(); },
    archive: async (id: string) => { await archiveProject(id); await refresh(); },
    restore: async (id: string) => { await restoreProject(id); await refresh(); },
    purge: async (id: string) => { await purgeProject(id); await refresh(); },
    contents: (id: string) => projectContents(id),
    releaseToLine: async (id: string, workspaceId?: string) => {
      const r = await releaseInstallationToLine(id, workspaceId);
      await refresh();
      return r;
    },
  };
}

/** One project by id, from the same live list — so a rename anywhere redraws
 *  everywhere. `null` while loading, `undefined` when there is no such project
 *  (a stale bookmark), which the caller shows as a way back rather than a crash. */
export function useProject(id: string): { loading: boolean; project: Project | undefined } {
  const { loading, projects } = useProjects();
  return { loading, project: projects.find(p => p.id === id) };
}
