import type { ActionSource } from '../lib/actionSources';
/* THE ROW SHAPES THIS DATABASE STORES.
 *
 * Separated from core.ts because the schema in core needs every one of them and
 * the feature modules need them too — keeping them here is what stops that being
 * a cycle. Types only: nothing in this file runs.
 */
import type { ID, MediaRef } from '../types';
import type { WinProof } from '../lib/measureProof';
import type { TrackerBind } from '../lib/treeBind';
import type { Capacity } from '../tools/linebalance/capacity';

export interface PaceTodoRow {
  sources?: ActionSource[];
  ownerId?: string;
  /** Explicit personal/line action; legacy rows without a project still belong to the old default project. */
  standalone?: boolean;
  workspaceId?: string;
  clientName?: string;
  id: string;
  /** Which project's list this is on. Absent on rows written before projects
   *  became plural — those read as the default project's. */
  projectId?: string;
  /** Which LINE it belongs to, when it belongs to one. Absent means it is the
   *  project's own — something spanning every line, or something logged before
   *  lines had their own packs. The project sees both; a line sees only its. */
  lineId?: string;
  what: string; where: string; why: string; who: string; when: string;
  state: 'todo' | 'waiting' | 'done';
  /** People, Plant or Process — the column it sits in on the 3P board. A next
   *  step IS a 3P action now: the board used to be read off an uploaded
   *  workbook, and Rowland: "there will be no Excel that needs to be uploaded
   *  ... this is about now fully using the app." Absent means not sorted yet,
   *  which the board says rather than dropping the row. */
  pillar?: 'people' | 'plant' | 'process' | 'machine' | 'method' | 'material' | 'measurement' | 'environment';
  /** The cause on the fishbone this action is the countermeasure for —
   *  "<caseId>:<causeId>" (docs/SIXM.md). Absent: a just-do-it action. */
  causeRef?: string;
  /** What it should change, said before it is done — the prediction it is
   *  checked against ("changeover 48 → 30 min"). */
  expect?: string;
  /** How much of its problem this countermeasure should remove, 0–100 — said before it is done, the
   *  A3's expected effect (SIXM_MONEY.sql; lib/sixmMoney says it in money by the problem's £ a week). */
  expectPct?: number;
  /** The day it is due, YYYY-MM-DD — what makes it late. `when` stays the free
   *  words ("before the Tesco launch"); this is the date the board counts. */
  due?: string;
  /** The Case (the A3) it was raised for, when it was raised from one — so the
   *  Case lists it as a countermeasure and the board says where it came from. */
  caseId?: string;
  /** The day it was marked done, YYYY-MM-DD. Set by the store when the state
   *  becomes done and cleared when it is reopened — never typed. It is what
   *  lets the control room compare the loss before it closed with the loss
   *  after. */
  doneOn?: string;
  /** THE TOOL IT PLANS TO USE (docs/JOURNEY.md, J1 — Rowland, 23 October:
   *  "tick the tools we are going to use, to highlight what we are going to
   *  use them for"). The catalogue key of an app tool (src/catalogue/registry
   *  AppTool.key — 'capacity', 'changeover' …): this action is the plan to use
   *  that tool, `what` saying what for, `due` the day planned. A tool plan is
   *  an action like any other — owed, late, done — so it is on the Actions
   *  page and the journey with the rest. Absent on every other action. */
  tool?: string;
  /** What happened. What/Where/Why/Who/When are all set BEFORE the thing is
   *  done; this is the write-up afterwards — the run, the numbers, the verdict.
   *  It is what makes a Next step able to hold a trial rather than only name
   *  one, so trials live here rather than in a tab of their own. */
  notes?: string;
  /** The verdict, written when the line is marked Done — did the trial work,
   *  did the quote land, what did we conclude. Separate from `notes`, which is
   *  the running write-up: this is the one line you read out in the meeting. */
  outcome?: string;
  /** Pictures and video of the thing being discussed — opened full screen.
   *  Same MediaRef shape observations use, so the thumbnail, the viewer and the
   *  blob sync are all the existing ones. */
  media?: MediaRef[];
  createdAt: number; updatedAt: number;
}

/** One win worth showing the team. `title` is what worked, `story` the
 *  commentary of what was actually done, `impact` the number that proves it
 *  ("44 → 49 ppm"), `who` the credit — a named person, because morale is the
 *  point. All free text; a win is a story, not a form. */
export interface PaceWinRow {
  id: string;
  title: string; story: string; where: string; who: string; impact: string;
  /** The measured claim, frozen at the moment somebody called it: which line's
   *  weeks, both means, both counts, and the significance. A win without one is
   *  a story — which is allowed, and is what `impact` is for — but a win WITH
   *  one is a receipt, and the report prints the receipt over the story. */
  proof?: WinProof;
  /** Which project's success log this is in — see PaceTodoRow. */
  projectId?: string;
  /** Which line's win it is — see PaceTodoRow.lineId. */
  lineId?: string;
  createdAt: number; updatedAt: number;
}

/** One production line inside a project: who runs it, who sponsors it, and where
 *  its own work is kept.
 *
 *  IT HOLDS NO NUMBERS. It used to carry `q1..q4` and a weekly array of packs per
 *  minute, which described one factory's spreadsheet and nobody else's. The
 *  numbers live in `targets` and `readings` now, against measures the business
 *  names itself — see lib/measures.ts.
 *
 *  This started as Project Pace's four fixed lines and grew into the general
 *  case — any project, any number of lines, each with people against it. The
 *  store is still called pace_ppm because the rows in it are the same rows: a
 *  rename would have meant a migration for no gain. */
export interface PaceLineRow {
  /** Sync identity. `key` ('2A') stays the human one. */
  id: string;
  key: string; name: string; variant?: string;

  /** The project this line belongs to. Absent on rows written before projects
   *  became plural — those are adopted by the default project on first load. */
  projectId?: string;

  /** The people. Names are what gets printed; the emails are what lets the same
   *  person be invited into the project and see it on their own device. */
  owner?: string; ownerEmail?: string;       // runs the line day to day
  sponsor?: string; sponsorEmail?: string;   // carries it at the top table

  /** This line's own workspace — its snag walk, its captures, its reports.
   *  Created on first use, never on first view. */
  workspaceId?: string;

  /** WHERE THIS LINE IS LIMITED — its stations in order, each with a unit and a
   *  speed (lib/capacity). One document on the line; empty until filled in. */
  capacity?: Capacity;

  /** Display order within the project. Lines are added and reordered by hand,
   *  so the order is data, not the order they happened to be created in. */
  sort?: number;
  updatedAt: number;
  deletedAt?: number;
}

/** A parsed tracker upload, stored whole. RETIRED (BLUEPRINT §5.1): nothing is uploaded;
 *  kept only as the shape of the empty local store until the cloud table is dropped. */
export interface PaceSnapshotRow {
  id: string; takenAt: number; fileName: string;
  /** Which project this tracker was uploaded against — see PaceTodoRow. */
  projectId?: string;
  actions: unknown[];
  roster?: unknown;
  /** The Pareto sheet as this upload had it — see PaceParetoSheet. Optional
   *  because most trackers carry no Pareto, and because snapshots taken before
   *  the app read one simply have not got it. */
  pareto?: unknown;
}

/** kind:id of a hard-deleted row, so a delete reaches the cloud on next sync. */
export interface Tombstone { id: string; kind: SyncKind; deletedAt: number }
/* RETIRED 13 October (docs/BLUEPRINT.md §5.1-5.2): project_targets, project_actuals and
   pace_snapshots — read by no screen, 0 rows in the cloud — are no longer synced. Their
   local stores stay defined, empty, until the cloud tables are dropped. The same since
   20 October for methods, flow_records and activity_log: the method builder was deleted
   (docs/DIRECTION.md), with 0 rows of any of them in the cloud. */
export type SyncKind = 'workspaces' | 'observations' | 'segments' | 'snag_assets' | 'snags' | 'cases' | 'projects'
  | 'pace_ppm' | 'pace_todos' | 'pace_wins' | 'tree_nodes'
  | 'commission_assets' | 'tests' | 'test_items' | 'targets' | 'readings' | 'materials' | 'programs' | 'standards' | 'studies'
  | 'kept_papers' | 'organisations' | 'organisation_members' | 'data_connections' | 'production_records' | 'knowledge'
  | 'standing_jobs' | 'standing_job_runs' | 'mail_contacts';

export type { StandingJobRow, StandingJobRunRow, StandingJobScope, StandingSchedule, StandingJobKind } from '../lib/standingJob/types';

/* PRODUCTION DATA FROM THE BUSINESS'S OWN SYSTEMS (11 November, docs/DATA-CONNECTIONS.md; supabase/PRODUCTION_DATA.sql).
   A connection: its kind, its line, its mapping, its schedule, its pull address and the header its key goes in — never a key or a
   token (those live in the cloud's private table and Vault); `tokenHint` is the last four characters, to recognise it by. Its health
   is written by the ingest function. A production record is the ingest core's own shape (lib/production/ingestCore). */
export type { ProductionRecord as ProductionRecordRow } from '../lib/production/ingestCore';
export interface DataConnectionRow {
  id: string;
  name: string;
  /** push · pull · database · files · historian — a word (docs/DATA-CONNECTIONS.md §2). */
  kind: string;
  status: 'active' | 'paused';
  /** The system, in the business's words ("SAP", "the MES"). */
  system?: string;
  workspaceId?: string;
  mapping: { rows?: string; fields?: Record<string, string> };
  lineMap: Record<string, string>;
  scheduleMinutes: number;
  pullUrl?: string;
  pullAuthHeader?: string;
  pullAuthPrefix?: string;
  tokenHint?: string;
  tokenSetAt?: number;
  secretSetAt?: number;
  lastRunAt?: number;
  lastSuccessAt?: number;
  lastError?: string;
  lastRows?: number;
  lastRefused?: number;
  rowsTotal: number;
  ownerId?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

/* ONE ENTRY OF Faultline'S KNOWLEDGE (12 November, docs/LUNAR-KNOWLEDGE.md; supabase/KNOWLEDGE.sql; src/lib/knowledge). Append-only: once
   written it is never changed or deleted — the database keeps it as written; a correction is a new entry naming what it answers (about,
   stance) or replaces (supersedes). A finding or an outcome is the brain's (counted or measured, by code); an account or a review is a
   person's (observed or reported), attributed to them. */
export type KnowledgeKind = 'finding' | 'outcome' | 'account' | 'review';
export type KnowledgeKnown = 'counted' | 'measured' | 'observed' | 'reported';
export type KnowledgeStance = 'supports' | 'contradicts' | 'neutral';
export interface KnowledgeRow {
  id: string;
  /** The line it belongs to — always. */
  workspaceId: string;
  projectId?: string;
  /** The customer named when it was written ('' none). */
  client?: string;
  kind: KnowledgeKind | string;
  known: KnowledgeKnown | string;
  /** What it is about: line · machine:<m> · stops:<m>|<reason> · fix:<id> · problem:<id>. */
  subject: string;
  /** A finding's or an outcome's identity, the same across its versions. */
  claim?: string;
  supersedes?: string;
  about?: string;
  stance?: KnowledgeStance;
  says: string;
  /** Its provenance: method, period, the records it rests on, sample size, sureness, limits, money, engine — as the kind needs. */
  body: Record<string, unknown>;
  by?: string;
  role?: string;
  /** The engine's version, 'person', or 'luna' (a card the person confirmed). */
  source: string;
  at: number;
  ownerId?: string;
  updatedAt: number;
  deletedAt?: number;
}

/* A PAPER KEPT IN THE LIBRARY (11 November, docs/CONSULTANT-WORKSPACE.md C4; supabase/KEPT_PAPERS.sql; lib/keptPdfs, lib/library).
   One row a PDF the app made: the bytes in the media store under `key`, the record synced so a paper made on the phone is in the
   library on the laptop. Kind and audience are read from the page it was made on and the audience is changeable; client is the
   customer it was made for, as named at the time. */
export type PaperAudience = 'client' | 'internal';
export interface KeptPaperRow {
  id: string;
  /** The media store key of the bytes. */
  key: string;
  name: string;
  /** When it was made. */
  at: number;
  size: number;
  /** The page it was made on: its address without the query ("#/lines/ab12/report"). */
  page: string;
  /** Every id in that address (a line, a project, a record) — so a line's page can show what was made for it elsewhere. */
  ids: string[];
  /** The line, the project and the record it was made for, when the address names them. */
  workspaceId?: string;
  projectId?: string;
  studyId?: string;
  /** The customer it was made for, as named when it was made ('' none). */
  client?: string;
  /** What paper it is (lib/library PaperKind) — a word, never checked against a list in the cloud. */
  kind: string;
  audience: PaperAudience;
  /** Who made it (the cloud's owner_id) — kept so editing a teammate's copy never takes it over. */
  ownerId?: string;
  updatedAt: number;
  deletedAt?: number;
}

/* WHERE A BOX HAS GOT TO. Five states, not four colours.
 *
 * It began as red/amber/green plus "no colour set", which is a traffic light,
 * not a status: four anonymous swatches told you a box was orange without ever
 * telling you whether that meant started, slipping, or stuck. A project is
 * steered on where something has GOT TO, so the states say that, and each one
 * carries its name on the box rather than only a tint — which is also the only
 * way it survives being printed or read by somebody who cannot separate red
 * from green.
 *
 * The stored letters stay as they were, so nothing already typed in is
 * disturbed: 'n' was "no colour" and is now "Not started", which is what an
 * uncoloured box always meant in practice. */
export type NodeStatus =
  | 'n'   // not started
  | 'w'   // in progress — working
  | 'a'   // at risk
  | 'r'   // blocked / off track
  | 'g';  // done

/** @deprecated the old traffic-light name — kept so nothing breaks mid-rename */
export type Rag = NodeStatus;

export interface TreeNodeRow {
  id: ID;
  projectId: string;
  /** Absent on the root — the desired outcome. Everything else hangs off one. */
  parentId?: ID;
  text: string;
  /** Column stays `rag` — renaming it would need a migration and buys nothing. */
  rag: NodeStatus;
  /** Order among siblings. Data, not insertion order: the tree gets rearranged. */
  sort: number;
  /** When set, the work under this box is DERIVED from the weekly tracker
   *  rather than typed: which line, which categories, optionally a word. The
   *  binding never shows on the tree — the box keeps the words its author
   *  wrote. See lib/treeBind.ts. */
  bind?: TrackerBind;
  createdAt: number; updatedAt: number; deletedAt?: number;
}
