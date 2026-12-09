import { ACTION_SOURCE_TAG, actionSourcesOfTags, actionSourcesToTags, actionSourcesOfJSON, actionSourcesToJSON } from '../lib/actionSources';
/* Local (camelCase, epoch-ms) <-> cloud row (snake_case, bigint) translation for
 * every synced entity, plus which media blob keys each one references. The sync
 * engine iterates MAPS; nothing here touches the network. */
import type { SyncKind } from '../db';
import type { Workspace, Observation, Case, Project, Known, KnownFact } from '../types';
import type { PaceLineRow, PaceTodoRow, PaceWinRow, TreeNodeRow, KeptPaperRow, DataConnectionRow, ProductionRecordRow, KnowledgeRow } from '../db';
import type { Asset, Test, TestItem } from '../lib/testing';
import type { Reading, Target } from '../lib/measures';
import type { Material } from '../lib/materials';
import type { Criterion, Program, ProgramState, SignOff } from '../lib/programs';
import { statusFromRow } from '../lib/programStatus';
import type { Standard, StandardMark } from '../tools/linestandard/standard';
import { factsOf, listById, type StudyUse, type ToolStudy } from '../lib/study';
import { libraryMediaKeys } from '../colleague/mediaLibrary';
import { footageKeys, forTheCloud } from '../tools/video/footage';
import { stampWalkFacts } from '../lib/walk';
import type { Segment, SnagAsset, Snag } from '../snag/types';
import { isWaste } from '../tools/waste/waste';
import { talkMediaKeys } from '../tools/talk/talk';
import { docMediaKeys } from '../tools/doc/doc';
import { attachMediaKeys } from '../lib/attachments';
import { AFTER_TAG, afterOfTags, afterToTags } from '../line/actions/depends';
import { isToolTag, toolLinksOfTags, toolLinksToTags } from '../snag/toolLink';
import { isOrgRole, type Organisation, type OrgMember } from '../org/organisation';

type Row = Record<string, unknown>;

/** The waste class of a problem (FC-005) rides in the row's existing `linked_obs_ids` list as one tagged entry (`waste:<kind>`), so the
 *  waste walk needs no column and nothing waits on the database; the mapper adds it going up and takes it out coming down. */
const WASTE_TAG = 'waste:';
/* THE FINDING A PROBLEM ACTS ON (docs/LUNAR-KNOWLEDGE.md §1) rides in linked_obs_ids as finding:<entry id>, as the waste does — no column. */
const FINDING_TAG = 'finding:';
const findingOfTags = (ids: unknown): { fromFinding?: string } => {
  const t = Array.isArray(ids) ? (ids as unknown[]).find((x): x is string => typeof x === 'string' && x.startsWith(FINDING_TAG)) : undefined;
  return t ? { fromFinding: t.slice(FINDING_TAG.length) } : {};
};
const wasteOfRow = (ids: unknown): { waste?: Snag['waste'] } => {
  const tag = Array.isArray(ids) ? (ids as unknown[]).find((x): x is string => typeof x === 'string' && x.startsWith(WASTE_TAG)) : undefined;
  const v = tag?.slice(WASTE_TAG.length);
  return v === 'none' || isWaste(v) ? { waste: v as Snag['waste'] } : {};
};

/** A blob this record points at. `mime` is a fallback used only when the bytes
 *  aren't self-identifying — storage doesn't reliably preserve content types,
 *  and an untyped blob won't play (see lib/mime). `owner` is the capturer's
 *  auth id — the legacy per-user storage folder to try when the shared flat
 *  path misses (media uploaded before workspaces became shared lives there). */
export interface MediaKey { key: string; mime?: string; owner?: string }

export interface EntityMap {
  /** `fallbackOwner` is used only for rows created on THIS device — editing a
   *  teammate's row must never steal its ownership. */
  toRow(local: unknown, fallbackOwner: string): Row;
  fromRow(row: Row): Row;
  mediaKeys(local: unknown): MediaKey[];
  /** The LWW clock for this local record. */
  clock(local: unknown): number;
  /** Object columns whose keys are merged one by one when two devices both
   *  changed them — each key as a column is, and an id-keyed list inside
   *  entry by entry. A study's facts: readings typed on two phones at once
   *  both stay (docs/BUILD.md, 2b). Any other object column, both changed,
   *  still goes whole to the newer. */
  nested?: readonly string[];
}

const k = (key: string | undefined, mime?: string, owner?: string): MediaKey[] => (key ? [{ key, mime, owner }] : []);

const n = (v: unknown): number | undefined => (v == null ? undefined : Number(v));

/* A program's criteria and sign-off from the cloud, each kept only when it is
   the shape this build reads — a row written by a later build never crashes a
   screen, it reads as no criteria picked / not signed off. */
const criteriaFromRow = (v: unknown): { criteria?: Criterion[] } => {
  if (!Array.isArray(v)) return {};
  const list = v.filter((c): c is Criterion => !!c && typeof c === 'object'
    && ((c as Criterion).kind === 'study' || (c as Criterion).kind === 'run' || (c as Criterion).kind === 'capacity') && typeof (c as Criterion).id === 'string');
  return list.length ? { criteria: list.map(c => ({ kind: c.kind, id: c.id })) } : {};
};
const signedOffFromRow = (v: unknown): { signedOff?: SignOff } => {
  const o = v as SignOff | null;
  if (!o || typeof o !== 'object' || !Array.isArray(o.by) || typeof o.on !== 'string') return {};
  const by = o.by.filter((x): x is string => typeof x === 'string' && !!x.trim());
  return by.length ? { signedOff: { by, on: o.on, at: Number(o.at) || 0 } } : {};
};

/* HOW EACH THING IS KNOWN (MACHINE_KNOWLEDGE.sql, docs/FACTORY-KNOWLEDGE.md) — a field's entry kept only when it is the
   shape this build reads; an empty map is null in the cloud and nothing here. */
const KNOWN_HOW = ['confirmed', 'reported', 'document', 'inferred'];
const knownFromRow = (v: unknown): { known?: Known } => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Known = {};
  for (const [field, f] of Object.entries(v as Record<string, unknown>)) {
    const o = f as Partial<KnownFact> | null;
    if (o && typeof o === 'object' && KNOWN_HOW.includes(o.how as string) && typeof o.at === 'number') out[field] = o as KnownFact;
  }
  return Object.keys(out).length ? { known: out } : {};
};
const knownToRow = (k: Known | undefined): Known | null => (k && Object.keys(k).length ? k : null);

export const MAPS: Record<SyncKind, EntityMap> = {
  workspaces: {
    clock: l => (l as Workspace).updatedAt ?? (l as Workspace).createdAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const w = l as Workspace;
      return {
        id: w.id, owner_id: w.ownerId ?? fallbackOwner, name: w.name, color: w.color ?? null,
        categories: w.categories, subcategories: w.subcategories, assets: w.assets, shifts: w.shifts,
        crew: w.crew ?? null, labour_rate_per_hour: w.labourRatePerHour ?? null, labour_burden: w.labourBurden ?? null,
        packs_per_min: w.packsPerMin ?? null, margin_per_pack: w.marginPerPack ?? null, materials_per_pack: w.materialsPerPack ?? null,
        last_category: w.lastCategory ?? null, last_asset: w.lastAsset ?? null,
        line_type: w.lineType ?? null, floor_order: w.floorOrder ?? null, made_of: w.madeOf?.length ? w.madeOf : null,
        client_name: w.clientName ?? null, site_name: w.siteName ?? null, area_name: w.areaName ?? null,
        /* the business it belongs to (ORGANISATIONS.sql) — sent only once the line carries one, and never this device's own unsent
           business (org/organisation LOCAL_ORG, not a uuid): a line of nobody's business goes as it always went */
        ...(w.orgId && UUID.test(w.orgId) ? { org_id: w.orgId } : {}),
        /* sent only once the line carries it (MACHINE_KNOWLEDGE.sql): a cloud without the column takes every other line as before */
        ...(w.known !== undefined ? { known: knownToRow(w.known) } : {}),
        archived: !!w.archived, created_at: w.createdAt, updated_at: w.updatedAt ?? w.createdAt, deleted_at: null,
      };
    },
    // NB: device-only fields (activeTimer, lastRoute, schemaVersion) are NOT in
    // the row and are preserved by the sync merge, not reconstructed here.
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined, name: r.name as string, color: (r.color as string) ?? undefined,
      categories: (r.categories as string[]) ?? [], subcategories: (r.subcategories as Record<string, string[]>) ?? {},
      assets: (r.assets as string[]) ?? [], shifts: (r.shifts as Workspace['shifts']) ?? [],
      crew: n(r.crew), labourRatePerHour: n(r.labour_rate_per_hour), labourBurden: n(r.labour_burden),
      packsPerMin: n(r.packs_per_min), marginPerPack: n(r.margin_per_pack), materialsPerPack: n(r.materials_per_pack),
      lastCategory: (r.last_category as string) ?? undefined, lastAsset: (r.last_asset as string) ?? undefined,
      lineType: (r.line_type as string) ?? undefined, floorOrder: n(r.floor_order),
      ...(r.client_name ? { clientName: String(r.client_name) } : {}), ...(r.site_name ? { siteName: String(r.site_name) } : {}), ...(r.area_name ? { areaName: String(r.area_name) } : {}),
      ...(Array.isArray(r.made_of) && r.made_of.length ? { madeOf: (r.made_of as unknown[]).map(String) } : {}),
      ...knownFromRow(r.known),
      ...(r.org_id ? { orgId: String(r.org_id) } : {}),
      archived: !!r.archived, createdAt: Number(r.created_at), updatedAt: Number(r.updated_at),
    }),
  },

  observations: {
    clock: l => (l as Observation).updatedAt ?? (l as Observation).createdAt,
    mediaKeys: l => { const o = l as Observation; return o.media.flatMap(m => [...k(m.blobKey, m.mime, o.ownerId), ...k(m.thumbKey, 'image/jpeg', o.ownerId)]); },
    toRow: (l, fallbackOwner) => {
      const o = l as Observation;
      return {
        id: o.id, owner_id: o.ownerId ?? fallbackOwner, workspace_id: o.workspaceId, category: o.category, subcategory: o.subcategory ?? null,
        asset: o.asset, shift: o.shift ?? null, started_at: o.startedAt, ended_at: o.endedAt ?? null,
        duration_ms: o.durationMs, timing: o.timing, count: o.count, value_num: o.valueNum ?? null, cost_per: o.costPer ?? null,
        note: o.note ?? null, media: o.media, cause_m: o.causeM ?? null, created_at: o.createdAt, updated_at: o.updatedAt, deleted_at: o.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined, workspaceId: r.workspace_id as string, category: r.category as string,
      subcategory: (r.subcategory as string) ?? undefined, asset: r.asset as string, shift: (r.shift as string) ?? undefined,
      startedAt: Number(r.started_at), endedAt: n(r.ended_at), durationMs: Number(r.duration_ms), timing: r.timing as Observation['timing'],
      count: Number(r.count) || 1, valueNum: n(r.value_num), costPer: n(r.cost_per), note: (r.note as string) ?? undefined,
      media: (r.media as Observation['media']) ?? [], causeM: (r.cause_m as Observation['causeM']) ?? undefined,
      createdAt: Number(r.created_at), updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    }),
  },

  segments: {
    clock: l => (l as Segment).updatedAt ?? (l as Segment).createdAt,
    mediaKeys: l => { const s = l as Segment; return [...k(s.videoKey, 'video/mp4', s.ownerId), ...k(s.posterKey, 'image/jpeg', s.ownerId)]; },
    toRow: (l, fallbackOwner) => {
      const s = l as Segment;
      return { id: s.id, owner_id: s.ownerId ?? fallbackOwner, workspace_id: s.workspaceId, sequence: s.sequence, name: s.name ?? null,
        video_key: s.videoKey, poster_key: s.posterKey ?? null, duration_s: s.durationS ?? null,
        created_at: s.createdAt, updated_at: s.updatedAt ?? s.createdAt, deleted_at: null };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined, workspaceId: r.workspace_id as string, sequence: Number(r.sequence) || 0,
      name: (r.name as string) ?? undefined, videoKey: r.video_key as string, posterKey: (r.poster_key as string) ?? undefined,
      durationS: n(r.duration_s), createdAt: Number(r.created_at), updatedAt: Number(r.updated_at),
    }),
  },

  snag_assets: {
    clock: l => (l as SnagAsset).updatedAt ?? (l as SnagAsset).createdAt,
    mediaKeys: l => { const a = l as SnagAsset; return k(a.stillKey, 'image/jpeg', a.ownerId); },
    toRow: (l, fallbackOwner) => {
      const a = l as SnagAsset;
      // segment_id is null once the clip is gone — an explicit null, not an
      // absent key, or the upsert would leave the old link standing on the server
      return { id: a.id, owner_id: a.ownerId ?? fallbackOwner, workspace_id: a.workspaceId, segment_id: a.segmentId ?? null, timestamp_s: a.timestampS,
        name: a.name, code: a.code ?? null, still_key: a.stillKey,
        created_at: a.createdAt, updated_at: a.updatedAt ?? a.createdAt, deleted_at: null };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined, workspaceId: r.workspace_id as string,
      // null once the clip is deleted — the frame stays, the link to the video goes
      segmentId: (r.segment_id as string) ?? undefined,
      timestampS: Number(r.timestamp_s) || 0, name: r.name as string, code: (r.code as string) ?? undefined,
      stillKey: r.still_key as string, createdAt: Number(r.created_at), updatedAt: Number(r.updated_at),
    }),
  },

  snags: {
    clock: l => (l as Snag).updatedAt ?? (l as Snag).raisedAt,
    mediaKeys: l => { const s = l as Snag; return [...k(s.detailPhotoKey, 'image/jpeg', s.ownerId), ...k(s.fixedPhotoKey, 'image/jpeg', s.ownerId),
      ...(s.media ?? []).flatMap(m => [...k(m.blobKey, m.mime, s.ownerId), ...k(m.thumbKey, 'image/jpeg', s.ownerId)])]; },
    toRow: (l, fallbackOwner) => {
      const s = l as Snag;
      return { id: s.id, owner_id: s.ownerId ?? fallbackOwner, workspace_id: s.workspaceId,
        asset_id: s.assetId ?? null, x_pct: s.xPct ?? null, y_pct: s.yPct ?? null,
        target_category: s.targetCategory ?? null, target_subcategory: s.targetSubcategory ?? null, target_asset: s.targetAsset ?? null,
        case_id: s.caseId ?? null,
        problem: s.problem, priority: s.priority ?? null, journey: s.journey?.length ? s.journey : null, archived_at: s.archivedAt ?? null, minutes_per_day: s.minutesPerDay ?? null, rejects_per_day: s.rejectsPerDay ?? null, held_packs: s.heldPacks ?? null, program_id: s.programId ?? null, products: s.products?.length ? s.products : null, proposed_solution: s.proposedSolution ?? null, status: s.status, owner: s.owner ?? null,
        raised_at: s.raisedAt, due_at: s.dueAt ?? null,
        latest_update: s.latestUpdate ?? null, latest_update_at: s.latestUpdateAt ?? null,
        closed_at: s.closedAt ?? null, close_note: s.closeNote ?? null,
        detail_photo_key: s.detailPhotoKey ?? null, fixed_photo_key: s.fixedPhotoKey ?? null, linked_obs_ids: [...(s.linkedObsIds ?? []), ...(s.waste ? [WASTE_TAG + s.waste] : []), ...afterToTags(s.after), ...toolLinksToTags(s.tools), ...actionSourcesToTags(s.sources), ...(s.fromFinding ? [FINDING_TAG + s.fromFinding] : [])],
        media: s.media ?? null, project_id: s.projectId ?? null, sent: s.sent ?? null,
        updated_at: s.updatedAt ?? s.raisedAt, deleted_at: s.deletedAt ?? null };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined, workspaceId: r.workspace_id as string,
      assetId: (r.asset_id as string) ?? undefined,
      xPct: r.x_pct == null ? undefined : Number(r.x_pct), yPct: r.y_pct == null ? undefined : Number(r.y_pct),
      targetCategory: (r.target_category as string) ?? undefined, targetSubcategory: (r.target_subcategory as string) ?? undefined,
      targetAsset: (r.target_asset as string) ?? undefined, caseId: (r.case_id as string) ?? undefined, problem: r.problem as string,
      ...(r.priority === 'critical' || r.priority === 'high' || r.priority === 'low' ? { priority: r.priority as Snag['priority'] } : {}),
      ...(Array.isArray(r.journey) && r.journey.length ? { journey: r.journey as Snag['journey'] } : {}),
      ...(r.archived_at != null ? { archivedAt: Number(r.archived_at) } : {}),
      ...(r.minutes_per_day != null && Number(r.minutes_per_day) >= 0 ? { minutesPerDay: Number(r.minutes_per_day) } : {}),
      ...(r.rejects_per_day != null && Number(r.rejects_per_day) >= 0 ? { rejectsPerDay: Number(r.rejects_per_day) } : {}),
      ...(r.held_packs != null && Number(r.held_packs) >= 0 ? { heldPacks: Number(r.held_packs) } : {}),
      ...(r.program_id ? { programId: r.program_id as string } : {}),
      ...(Array.isArray(r.products) && r.products.length ? { products: r.products as string[] } : {}),
      ...wasteOfRow(r.linked_obs_ids),
      ...afterOfTags(r.linked_obs_ids),
      ...toolLinksOfTags(r.linked_obs_ids),
      ...findingOfTags(r.linked_obs_ids),
      ...actionSourcesOfTags(r.linked_obs_ids),
      proposedSolution: (r.proposed_solution as string) ?? undefined, status: r.status as Snag['status'],
      owner: (r.owner as string) ?? undefined, raisedAt: Number(r.raised_at), dueAt: n(r.due_at),
      latestUpdate: (r.latest_update as string) ?? undefined, latestUpdateAt: n(r.latest_update_at),
      closedAt: n(r.closed_at),
      closeNote: (r.close_note as string) ?? undefined, detailPhotoKey: (r.detail_photo_key as string) ?? undefined,
      fixedPhotoKey: (r.fixed_photo_key as string) ?? undefined,
      linkedObsIds: ((r.linked_obs_ids as string[]) ?? undefined)?.filter(x => !x.startsWith(WASTE_TAG) && !x.startsWith(AFTER_TAG) && !x.startsWith(FINDING_TAG) && !x.startsWith(ACTION_SOURCE_TAG) && !isToolTag(x)),
      ...(Array.isArray(r.media) ? { media: r.media as Snag['media'] } : {}),
      ...(r.project_id ? { projectId: r.project_id as string } : {}),
      ...(Array.isArray(r.sent) ? { sent: r.sent as Snag['sent'] } : {}),
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    }),
  },

  cases: {
    clock: l => (l as Case).updatedAt ?? (l as Case).openedAt,
    /* A cause on the fishbone can carry a photo ("I saw…", docs/SIXM.md) —
       those files go up with the problem, like a test's do. With none, the
       photo stayed on the phone and the laptop never saw it. */
    mediaKeys: l => { const c = l as Case; return (c.causes ?? []).flatMap(x => (x.media ?? []).flatMap(m => [...k(m.blobKey, m.mime, c.ownerId), ...k(m.thumbKey, 'image/jpeg', c.ownerId)])); },
    toRow: (l, fallbackOwner) => {
      const c = l as Case;
      return { id: c.id, owner_id: c.ownerId ?? fallbackOwner, workspace_id: c.workspaceId,
        title: c.title, path: c.path, note: c.note ?? null, whys: c.whys ?? null, study: c.study ?? null,
        baseline_ms_week: c.baselineMsWeek, target_ms_week: c.targetMsWeek ?? null,
        status: c.status, opened_at: c.openedAt, closed_at: c.closedAt ?? null,
        updated_at: c.updatedAt ?? c.openedAt, deleted_at: c.deletedAt ?? null,
        project_id: c.projectId ?? null, line_id: c.lineId ?? null, source: c.source ?? null, causes: c.causes ?? [], hold: c.hold ?? null };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined, workspaceId: r.workspace_id as string,
      title: r.title as string, path: (r.path as Case['path']) ?? [], note: (r.note as string) ?? undefined,
      whys: (r.whys as string[]) ?? undefined, study: (r.study as Case['study']) ?? undefined,
      baselineMsWeek: Number(r.baseline_ms_week) || 0, targetMsWeek: n(r.target_ms_week),
      status: (r.status as Case['status']) ?? 'open', openedAt: Number(r.opened_at), closedAt: n(r.closed_at),
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
      projectId: (r.project_id as string) ?? undefined, lineId: (r.line_id as string) ?? undefined,
      source: (r.source as Case['source']) ?? undefined, causes: (r.causes as Case['causes']) ?? undefined, hold: (r.hold as Case['hold']) ?? undefined,
    }),
  },
  // Projects — the initiative itself: its name, who leads it, and nothing more.
  // Its lines live in pace_ppm and its people in project_members.
  projects: {
    clock: (l) => (l as Project).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const p = l as Project;
      return {
        id: p.id, owner_id: p.ownerId ?? fallbackOwner,
        name: p.name, description: p.description ?? null, color: p.color,
        workspace_ids: p.workspaceIds,
        walk_workspace_id: p.walkWorkspaceId ?? null,
        lead: p.lead ?? null, lead_email: p.leadEmail ?? null,
        lever_tree: p.leverTree ?? false,
        day_hours: p.dayHours ?? null,
        pareto: p.pareto ?? false,
        commissioning: p.commissioning ?? false,
        method: p.method ?? null,
        program_key: p.programKey ?? null,
        planned_at: p.plannedAt ?? null, expected_at: p.expectedAt ?? null,
        measures: p.measures ?? null, periods: p.periods ?? null,
        install_stages: p.installStages ?? null,
        gate_stages: p.gateStages ?? null,
        archived_at: p.archivedAt ?? null,
        report_note: p.reportNote ?? null, report_note_at: p.reportNoteAt ?? null,
        created_at: p.createdAt, updated_at: p.updatedAt, deleted_at: p.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined,
      name: r.name as string, description: (r.description as string) ?? undefined,
      color: r.color as string,
      workspaceIds: (r.workspace_ids as string[]) ?? [],
      walkWorkspaceId: (r.walk_workspace_id as string) ?? undefined,
      lead: (r.lead as string) ?? undefined, leadEmail: (r.lead_email as string) ?? undefined,
      leverTree: r.lever_tree === true || undefined,
      dayHours: Number(r.day_hours) > 0 ? Number(r.day_hours) : undefined,
      pareto: r.pareto === true || undefined,
      commissioning: r.commissioning === true || undefined,
      method: (r.method as Project['method']) ?? undefined,
      programKey: (r.program_key as Project['programKey']) ?? undefined,
      plannedAt: (r.planned_at as string) ?? undefined,
      expectedAt: (r.expected_at as string) ?? undefined,
      measures: (r.measures as Project['measures']) ?? undefined,
      periods: (r.periods as Project['periods']) ?? undefined,
      installStages: (r.install_stages as string[]) ?? undefined,
      gateStages: (r.gate_stages as Project['gateStages']) ?? undefined,
      archivedAt: n(r.archived_at),
      reportNote: (r.report_note as string) ?? undefined,
      reportNoteAt: n(r.report_note_at),
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    }),
  },

  /* ---- Project Pace ----
   * Per-USER rows, not workspace children: this is one person's management
   * surface, so the cloud scopes them by owner_id rather than by membership.
   * JSON columns hold the arrays whole (a snapshot's actions, a line's weekly
   * readings) — they are read and written as one document, never queried into,
   * so splitting them into rows would buy nothing and cost a join. */
  pace_ppm: {
    clock: l => (l as PaceLineRow).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const p = l as PaceLineRow;
      return {
        id: p.id, owner_id: fallbackOwner, project_id: p.projectId ?? null,
        line_key: p.key, name: p.name, variant: p.variant ?? null,
        line_owner: p.owner ?? null, line_owner_email: p.ownerEmail ?? null,
        sponsor: p.sponsor ?? null, sponsor_email: p.sponsorEmail ?? null,
        workspace_id: p.workspaceId ?? null, sort: p.sort ?? 0,
        capacity: p.capacity ?? null,
        /* q1..q4 and weekly are still columns on this table and are no longer
           written: the numbers moved to `targets` and `readings`. They default
           to 0 and [] in the cloud, so an insert without them is accepted —
           which is why removing them needed no migration. */
        updated_at: p.updatedAt, deleted_at: p.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, key: r.line_key as string, name: r.name as string,
      variant: (r.variant as string) ?? undefined,
      projectId: (r.project_id as string) ?? undefined,
      owner: (r.line_owner as string) ?? undefined, ownerEmail: (r.line_owner_email as string) ?? undefined,
      sponsor: (r.sponsor as string) ?? undefined, sponsorEmail: (r.sponsor_email as string) ?? undefined,
      workspaceId: (r.workspace_id as string) ?? undefined, sort: Number(r.sort) || 0,
      capacity: (r.capacity as PaceLineRow['capacity']) ?? undefined,
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    }),
  },

  pace_todos: {
    clock: l => (l as PaceTodoRow).updatedAt,
    // the attached pictures travel with the row, same as an observation's
    mediaKeys: l => ((l as PaceTodoRow).media ?? [])
      .flatMap(m => [...k(m.blobKey, m.mime), ...k(m.thumbKey, 'image/jpeg')]),
    toRow: (l, fallbackOwner) => {
      const t = l as PaceTodoRow;
      return {
        id: t.id, owner_id: t.ownerId ?? fallbackOwner, standalone: t.standalone ?? false, workspace_id: t.workspaceId ?? null, client_name: t.clientName ?? null, project_id: t.projectId ?? null, line_id: t.lineId ?? null,
        sources: actionSourcesToJSON(t.sources), what: t.what, where_at: t.where, why: t.why, who: t.who, when_at: t.when,
        state: t.state, media: t.media ?? [], notes: t.notes ?? '', outcome: t.outcome ?? '',
        pillar: t.pillar ?? null, due: t.due ?? null, case_id: t.caseId ?? null, done_on: t.doneOn ?? null,
        cause_ref: t.causeRef ?? null, expect: t.expect ?? null, expect_pct: t.expectPct ?? null, tool: t.tool ?? null,
        created_at: t.createdAt, updated_at: t.updatedAt, deleted_at: null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined, standalone: r.standalone === true, workspaceId: (r.workspace_id as string) ?? undefined, clientName: (r.client_name as string) ?? undefined, sources: actionSourcesOfJSON(r.sources), projectId: (r.project_id as string) ?? undefined,
      lineId: (r.line_id as string) ?? undefined,
      what: (r.what as string) ?? '', where: (r.where_at as string) ?? '', why: (r.why as string) ?? '',
      who: (r.who as string) ?? '', when: (r.when_at as string) ?? '',
      state: (r.state as PaceTodoRow['state']) ?? 'todo',
      media: (r.media as PaceTodoRow['media']) ?? [],
      notes: (r.notes as string) ?? '',
      outcome: (r.outcome as string) ?? '',
      pillar: (r.pillar as PaceTodoRow['pillar']) ?? undefined,
      due: (r.due as string) ?? undefined,
      caseId: (r.case_id as string) ?? undefined,
      doneOn: (r.done_on as string) ?? undefined,
      causeRef: (r.cause_ref as string) ?? undefined,
      expect: (r.expect as string) ?? undefined,
      ...(r.expect_pct != null && Number(r.expect_pct) >= 0 ? { expectPct: Number(r.expect_pct) } : {}),
      tool: (r.tool as string) ?? undefined,
      createdAt: Number(r.created_at), updatedAt: Number(r.updated_at),
    }),
  },

  pace_wins: {
    clock: l => (l as PaceWinRow).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const w = l as PaceWinRow;
      return {
        id: w.id, owner_id: fallbackOwner, project_id: w.projectId ?? null, line_id: w.lineId ?? null,
        title: w.title, story: w.story, where_at: w.where, who: w.who, impact: w.impact,
        proof: w.proof ?? null,
        created_at: w.createdAt, updated_at: w.updatedAt, deleted_at: null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, projectId: (r.project_id as string) ?? undefined,
      lineId: (r.line_id as string) ?? undefined,
      title: (r.title as string) ?? '', story: (r.story as string) ?? '',
      where: (r.where_at as string) ?? '', who: (r.who as string) ?? '', impact: (r.impact as string) ?? '',
      proof: (r.proof as PaceWinRow['proof']) ?? undefined,
      createdAt: Number(r.created_at), updatedAt: Number(r.updated_at),
    }),
  },

  tree_nodes: {
    clock: l => (l as TreeNodeRow).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const n = l as TreeNodeRow;
      return {
        id: n.id, owner_id: fallbackOwner, project_id: n.projectId,
        // null, not undefined: the root has no parent, and an absent key would
        // leave whatever the row said before standing on the server
        parent_id: n.parentId ?? null,
        text: n.text, rag: n.rag, sort: n.sort, bind: n.bind ?? null,
        created_at: n.createdAt, updated_at: n.updatedAt, deleted_at: null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, projectId: r.project_id as string,
      parentId: (r.parent_id as string) ?? undefined,
      text: (r.text as string) ?? '', rag: ((r.rag as string) ?? 'n') as TreeNodeRow['rag'],
      sort: Number(r.sort) || 0, bind: (r.bind as TreeNodeRow['bind']) ?? undefined,
      createdAt: Number(r.created_at), updatedAt: Number(r.updated_at),
    }),
  },

  /* THE MACHINES. One row per machine on the line, carrying its state, who
     supplied it and the paperwork they sent. `docs` is jsonb metadata; the BYTES
     ride the media pipeline exactly like a snag photo, which is what makes an
     OEM report openable on a factory floor with no signal. */
  commission_assets: {
    clock: l => (l as Asset).updatedAt,
    mediaKeys: l => ((l as Asset).docs ?? []).flatMap(d => k(d.blobKey, d.mime)),
    toRow: (l, fallbackOwner) => {
      const a = l as Asset;
      return {
        id: a.id, owner_id: fallbackOwner, project_id: a.projectId || null,
        workspace_id: a.workspaceId ?? null,
        name: a.name, oem: a.oem ?? null, state: a.state,
        due_on: a.dueOn ?? null, on_site_on: a.onSiteOn ?? null,
        installed_on: a.installedOn ?? null, running_on: a.runningOn ?? null,
        docs: a.docs ?? null, note: a.note ?? null, sort: a.sort,
        merged_into: a.mergedInto ?? null,
        /* WHAT IT IS (MACHINE_KNOWLEDGE.sql) — each sent only once the record carries it ('' cleared here is null there), so a
           cloud without the columns takes every machine nobody has described, exactly as before */
        ...(a.kind !== undefined ? { kind: a.kind.trim() || null } : {}),
        ...(a.model !== undefined ? { model: a.model.trim() || null } : {}),
        ...(a.serial !== undefined ? { serial: a.serial.trim() || null } : {}),
        ...(a.known !== undefined ? { known: knownToRow(a.known) } : {}),
        ...(a.replacedBy !== undefined ? { replaced_by: a.replacedBy || null } : {}),
        updated_at: a.updatedAt, deleted_at: a.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, projectId: (r.project_id as string) ?? '',
      ...(r.workspace_id ? { workspaceId: r.workspace_id as string } : {}),
      name: (r.name as string) ?? '', oem: (r.oem as string) ?? undefined,
      state: ((r.state as Asset['state']) ?? 'onSite'),
      dueOn: (r.due_on as string) ?? undefined,
      onSiteOn: (r.on_site_on as string) ?? undefined,
      installedOn: (r.installed_on as string) ?? undefined,
      runningOn: (r.running_on as string) ?? undefined,
      docs: (r.docs as Asset['docs']) ?? undefined,
      note: (r.note as string) ?? undefined,
      ...(r.merged_into ? { mergedInto: r.merged_into as string } : {}),
      ...(typeof r.kind === 'string' && r.kind.trim() ? { kind: r.kind.trim() } : {}),
      ...(typeof r.model === 'string' && r.model.trim() ? { model: r.model.trim() } : {}),
      ...(typeof r.serial === 'string' && r.serial.trim() ? { serial: r.serial.trim() } : {}),
      ...knownFromRow(r.known),
      ...(r.replaced_by ? { replacedBy: r.replaced_by as string } : {}),
      sort: Number(r.sort) || 0,
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies Asset),
  },

  /* A TEST. The plan and the day are separate columns on purpose — planned_for
     against ran_on, planned against product — because the day is fluid and the
     difference between what you meant to do and what you did is usually the
     story. One column that followed the result around would always report that
     everything went to plan. */
  tests: {
    clock: l => (l as Test).updatedAt,
    mediaKeys: l => ((l as Test).media ?? []).flatMap(m => [...k(m.blobKey, m.mime), ...k(m.thumbKey, 'image/jpeg')])
      .concat(((l as Test).docs ?? []).flatMap(d => k(d.blobKey, d.mime))),
    toRow: (l, fallbackOwner) => {
      const t = l as Test;
      return {
        id: t.id, owner_id: fallbackOwner, project_id: t.projectId,
        kind: t.kind ?? 'test',
        sources: actionSourcesToJSON(t.sources), title: t.title, asset_id: t.assetId ?? null, program_id: t.programId ?? null,
        planned_for: t.plannedFor ?? null, planned_to: t.plannedTo ?? null,
        passes_if: t.passesIf ?? null,
        overlap_ok: t.overlapOk ?? null,
        with_whom: t.withWhom ?? null, planned: t.planned ?? null,
        ran_on: t.ranOn ?? null, ran_to: t.ranTo ?? null,
        product: t.product ?? null, result: t.result ?? null,
        run_agreed: t.runAgreed ?? null, run: t.run ?? null,
        /* The product runs (lib/run): an array, merged by id on sync, so a
           product planned on the laptop and numbers put in on the phone both
           land. An emptied list is sent as [] — null would bring an older
           test's one run back as its first product. */
        runs: t.runs ?? null,
        outcome: t.outcome,
        media: t.media ?? null, docs: t.docs ?? null,
        from_test_id: t.fromTestId ?? null,
        gate: t.gate ?? null,
        pin: t.pin ?? null,
        sort: t.sort, created_at: t.createdAt,
        updated_at: t.updatedAt, deleted_at: t.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, sources: actionSourcesOfJSON(r.sources), projectId: r.project_id as string,
      /* A row written before fixes existed has no kind and is a test. */
      kind: ((r.kind as Test['kind']) ?? 'test'),
      title: (r.title as string) ?? '',
      assetId: (r.asset_id as string) ?? undefined,
      programId: (r.program_id as string) ?? undefined,
      plannedFor: (r.planned_for as string) ?? undefined,
      plannedTo: (r.planned_to as string) ?? undefined,
      passesIf: (r.passes_if as string) ?? undefined,
      overlapOk: r.overlap_ok === true ? true : r.overlap_ok === false ? false : undefined,
      withWhom: (r.with_whom as string) ?? undefined,
      planned: (r.planned as string) ?? undefined,
      ranOn: (r.ran_on as string) ?? undefined,
      ranTo: (r.ran_to as string) ?? undefined,
      product: (r.product as string) ?? undefined,
      result: (r.result as string) ?? undefined,
      runAgreed: (r.run_agreed as Test['runAgreed']) ?? undefined,
      run: (r.run as Test['run']) ?? undefined,
      runs: productRunsOf(r.runs),
      outcome: ((r.outcome as Test['outcome']) ?? 'planned'),
      media: (r.media as Test['media']) ?? undefined,
      docs: (r.docs as Test['docs']) ?? undefined,
      fromTestId: (r.from_test_id as string) ?? undefined,
      gate: (r.gate === 'setup' || r.gate === 'handover') ? r.gate : undefined,
      pin: pinOf(r.pin),
      sort: Number(r.sort) || 0, createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies Test),
  },

  /* WHAT WE FOUND, and WHAT WE DO NEXT. One table for both: they are the same
     shape — a line of words, somebody's name, a date and whatever was filmed —
     and `kind` is the only thing that differs. */
  test_items: {
    clock: l => (l as TestItem).updatedAt,
    mediaKeys: l => ((l as TestItem).media ?? []).flatMap(m => [...k(m.blobKey, m.mime), ...k(m.thumbKey, 'image/jpeg')]),
    toRow: (l, fallbackOwner) => {
      const i = l as TestItem;
      return {
        id: i.id, owner_id: fallbackOwner, project_id: i.projectId,
        test_id: i.testId, kind: i.kind, what: i.what, note: i.note ?? null,
        owner: i.owner ?? null, due: i.due ?? null, on_plan: i.onPlan ?? null, moved_from: i.movedFrom ?? null, moved_to: i.movedTo ?? null, done_at: i.doneAt ?? null,
        media: i.media ?? null, pin: i.pin ?? null, became_test_id: i.becameTestId ?? null,
        became_item_id: i.becameItemId ?? null, from_item_id: i.fromItemId ?? null,
        hours_lost: i.hoursLost ?? null,
        critical: i.critical ?? null, impact: i.impact ?? null, ways: i.ways?.length ? i.ways : null,
        results: i.results?.length ? i.results : null,
        risk: i.risk ?? null, could_lose: i.couldLose ?? null,
        sort: i.sort, created_at: i.createdAt,
        updated_at: i.updatedAt, deleted_at: i.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, projectId: r.project_id as string,
      testId: (r.test_id as string) ?? '',
      kind: ((r.kind as TestItem['kind']) ?? 'found'),
      what: (r.what as string) ?? '',
      note: (r.note as string) ?? undefined,
      owner: (r.owner as string) ?? undefined,
      due: (r.due as string) ?? undefined,
      ...(r.on_plan ? { onPlan: true } : {}),
      ...(r.moved_from ? { movedFrom: r.moved_from as string } : {}),
      ...(r.moved_to ? { movedTo: r.moved_to as string } : {}),
      doneAt: n(r.done_at),
      media: (r.media as TestItem['media']) ?? undefined,
      pin: pinOf(r.pin),
      becameTestId: (r.became_test_id as string) ?? undefined,
      becameItemId: (r.became_item_id as string) ?? undefined,
      fromItemId: (r.from_item_id as string) ?? undefined,
      hoursLost: Number(r.hours_lost) > 0 ? Number(r.hours_lost) : undefined,
      ...(r.critical ? { critical: true } : {}),
      ...(r.impact ? { impact: r.impact as string } : {}),
      ...(Array.isArray(r.ways) && r.ways.length ? { ways: r.ways as TestItem['ways'] } : {}),
      ...(Array.isArray(r.results) && r.results.length ? { results: r.results as TestItem['results'] } : {}),
      ...(r.risk ? { risk: true } : {}),
      ...(Number(r.could_lose) > 0 ? { couldLose: Number(r.could_lose) } : {}),
      sort: Number(r.sort) || 0, createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies TestItem),
  },

  /* WHAT A LINE IS AIMING AT. One row per line x measure x period. The measures
     and the periods themselves ride on the project row, because they are small
     lists owned entirely by it and are always read with it. */
  targets: {
    clock: l => (l as Target).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const t = l as Target;
      return {
        id: t.id, owner_id: fallbackOwner, project_id: t.projectId,
        line_id: t.lineId, measure_id: t.measureId, period_id: t.periodId,
        value: t.value, updated_at: t.updatedAt, deleted_at: t.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, projectId: r.project_id as string,
      lineId: (r.line_id as string) ?? '', measureId: (r.measure_id as string) ?? '',
      periodId: (r.period_id as string) ?? '', value: Number(r.value) || 0,
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies Target),
  },

  /* WHAT IT ACTUALLY DID. One row per line x measure x date. `at` is an ISO
     date rather than a timestamp: a reading is taken on a DAY, and a midnight
     in some zone shows in Manchester as the day before. */
  readings: {
    clock: l => (l as Reading).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const r = l as Reading;
      return {
        id: r.id, owner_id: fallbackOwner, project_id: r.projectId,
        line_id: r.lineId, measure_id: r.measureId, at: r.at, value: r.value,
        note: r.note ?? null, created_at: r.createdAt,
        updated_at: r.updatedAt, deleted_at: r.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, projectId: r.project_id as string,
      lineId: (r.line_id as string) ?? '', measureId: (r.measure_id as string) ?? '',
      at: (r.at as string) ?? '', value: Number(r.value) || 0,
      note: (r.note as string) ?? undefined,
      createdAt: Number(r.created_at), updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies Reading),
  },

  programs: {
    clock: l => (l as Program).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const p = l as Program;
      return {
        id: p.id, owner_id: fallbackOwner, project_id: p.projectId || null,
        workspace_id: p.workspaceId ?? null,
        what: p.what, runs: p.runs ?? null,
        asset_id: p.assetId ?? null, line_id: p.lineId ?? null,
        state: p.state,
        test_on: p.testOn ?? null, proved_on: p.provedOn ?? null, test_id: p.testId ?? null,
        supplier: p.from ?? null, note: p.note ?? null,
        criteria: p.criteria?.length ? p.criteria : null,
        signed_off: p.signedOff ?? null,
        run_status: p.status ?? null,
        sort: p.sort, created_at: p.createdAt,
        updated_at: p.updatedAt, deleted_at: p.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, projectId: (r.project_id as string) ?? '',
      ...(r.workspace_id ? { workspaceId: r.workspace_id as string } : {}),
      what: (r.what as string) ?? '',
      runs: (r.runs as string) ?? undefined,
      assetId: (r.asset_id as string) ?? undefined,
      lineId: (r.line_id as string) ?? undefined,
      // A cloud row written by a build that knows a state this one does not
      // reads as needed rather than as undefined, which would crash a screen.
      state: (['needed', 'onMachine', 'proved'].includes(r.state as string)
        ? r.state as ProgramState : 'needed'),
      testOn: (r.test_on as string) ?? undefined,
      provedOn: (r.proved_on as string) ?? undefined,
      testId: (r.test_id as string) ?? undefined,
      from: (r.supplier as string) ?? undefined,
      note: (r.note as string) ?? undefined,
      ...criteriaFromRow(r.criteria),
      ...signedOffFromRow(r.signed_off),
      ...statusFromRow(r.run_status),
      sort: Number(r.sort) || 0, createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies Program),
  },

  /* THE LINE STANDARD — one map per product. The marks ride as one jsonb
     list on the row: they are only ever read and written with their map, and
     a table of them would be a join for nothing. */
  standards: {
    clock: l => (l as Standard).updatedAt,
    mediaKeys: l => k((l as Standard).photoKey, 'image/jpeg'),
    toRow: (l, fallbackOwner) => {
      const s = l as Standard;
      return {
        id: s.id, owner_id: fallbackOwner, project_id: s.projectId || null,
        workspace_id: s.workspaceId ?? null, capacity: s.capacity ?? null,
        product: s.product, program_id: s.programId ?? null,
        photo_key: s.photoKey ?? null, board: s.board ?? null, marks: s.marks ?? [], note: s.note ?? null,
        sort: s.sort, created_at: s.createdAt,
        updated_at: s.updatedAt, deleted_at: s.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, projectId: (r.project_id as string) ?? '',
      ...(r.workspace_id ? { workspaceId: r.workspace_id as string } : {}),
      ...(r.capacity ? { capacity: r.capacity as Standard['capacity'] } : {}),
      product: (r.product as string) ?? '',
      programId: (r.program_id as string) ?? undefined,
      photoKey: (r.photo_key as string) ?? undefined,
      ...(r.board ? { board: r.board as Standard['board'] } : {}),
      marks: Array.isArray(r.marks) ? (r.marks as StandardMark[]) : [],
      note: (r.note as string) ?? undefined,
      sort: Number(r.sort) || 0, createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies Standard),
  },

  /* A STUDY — one use of a tool (lib/study.ts, supabase/STUDIES.sql). Its
     maker is kept, as a line's rows keep theirs: "not filed" means its
     maker's alone, so the push must not hand it to whoever saved it last.
     The facts and the uses are id-keyed lists (an entry with no id is
     dropped). A tool or a fact list this build does not know is kept as it
     came, so an older phone saving the row back never rewrites a newer one's. */
  studies: {
    clock: l => (l as ToolStudy).updatedAt,
    /* A video study's footage and its poster, while it has them
       (supabase/VIDEO_MEDIA.sql: the cloud takes a file a study names). */
    /* a video study's footage, and a Line Talk's recordings and photos (lib/talk) */
    mediaKeys: l => { const s = l as ToolStudy; return [...footageKeys(s.facts ?? {}), ...talkMediaKeys(s.facts ?? {}), ...docMediaKeys(s.facts ?? {}), ...attachMediaKeys(s.facts ?? {}), ...libraryMediaKeys(s.facts ?? {})].flatMap(f => k(f.key, f.mime, s.ownerId)); },
    nested: ['facts'],
    toRow: (l, fallbackOwner) => {
      const s = l as ToolStudy;
      return {
        id: s.id, owner_id: s.ownerId ?? fallbackOwner, tool: s.tool, name: s.name ?? '',
        workspace_id: s.workspaceId ?? null, project_id: s.projectId || null,
        machine: s.machine ?? null, asset_id: s.assetId ?? null,
        product: s.product ?? null, program_id: s.programId ?? null, standard_id: s.standardId ?? null,
        agreed: s.agreed ?? null, facts: stampWalkFacts(forTheCloud(s.facts ?? {})), uses: s.uses ?? [],
        started_at: s.startedAt, closed_at: s.closedAt ?? null,
        receipt: s.receipt ?? null, overrule: s.overrule ?? null,
        created_at: s.createdAt, updated_at: s.updatedAt, deleted_at: s.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined,
      tool: r.tool as ToolStudy['tool'], name: (r.name as string) ?? '',
      workspaceId: (r.workspace_id as string) ?? undefined, projectId: (r.project_id as string) ?? undefined,
      machine: (r.machine as string) ?? undefined, assetId: (r.asset_id as string) ?? undefined,
      product: (r.product as string) ?? undefined, programId: (r.program_id as string) ?? undefined,
      standardId: (r.standard_id as string) ?? undefined,
      agreed: r.agreed && typeof r.agreed === 'object' ? r.agreed as ToolStudy['agreed'] : undefined,
      facts: factsOf(r.facts), uses: listById<StudyUse>(r.uses),
      startedAt: Number(r.started_at), closedAt: n(r.closed_at),
      receipt: r.receipt && typeof r.receipt === 'object' ? r.receipt as ToolStudy['receipt'] : undefined,
      overrule: r.overrule && typeof r.overrule === 'object' ? r.overrule as ToolStudy['overrule'] : undefined,
      createdAt: Number(r.created_at), updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies ToolStudy),
  },

  materials: {
    clock: l => (l as Material).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const m = l as Material;
      return {
        id: m.id, owner_id: fallbackOwner, project_id: m.projectId,
        what: m.what, how_much: m.howMuch ?? null, line_id: m.lineId ?? null,
        supplier: m.from ?? null, due: m.due ?? null,
        here: !!m.here, in_on: m.inOn ?? null, note: m.note ?? null,
        sort: m.sort, created_at: m.createdAt,
        updated_at: m.updatedAt, deleted_at: m.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, projectId: r.project_id as string,
      what: (r.what as string) ?? '',
      howMuch: (r.how_much as string) ?? undefined,
      lineId: (r.line_id as string) ?? undefined,
      from: (r.supplier as string) ?? undefined,
      due: (r.due as string) ?? undefined,
      here: r.here === true || undefined,
      inOn: (r.in_on as string) ?? undefined,
      note: (r.note as string) ?? undefined,
      sort: Number(r.sort) || 0, createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies Material),
  },

  /* A PAPER KEPT IN THE LIBRARY (supabase/KEPT_PAPERS.sql, lib/keptPdfs; docs/CONSULTANT-WORKSPACE.md C4). Its PDF is the one file
     it names (media_key), sent once the row is taken. Its maker is kept, as a study's is: renaming a teammate's copy never takes it
     over. A line id that is not a uuid (an old seed's) goes as no line rather than refusing the row. */
  kept_papers: {
    clock: l => (l as KeptPaperRow).updatedAt,
    mediaKeys: l => { const p = l as KeptPaperRow; return k(p.key, 'application/pdf', p.ownerId); },
    toRow: (l, fallbackOwner) => {
      const p = l as KeptPaperRow;
      return {
        id: p.id, owner_id: p.ownerId ?? fallbackOwner,
        workspace_id: p.workspaceId && UUID.test(p.workspaceId) ? p.workspaceId : null,
        project_id: p.projectId || null, study_id: p.studyId || null,
        client: p.client || null, page: p.page ?? '', ids: p.ids ?? [], name: p.name ?? '',
        kind: p.kind || 'other', audience: p.audience === 'client' ? 'client' : 'internal',
        size: p.size || 0, media_key: p.key, made_at: p.at,
        updated_at: p.updatedAt, deleted_at: p.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined,
      key: (r.media_key as string) ?? '', name: (r.name as string) ?? '',
      at: Number(r.made_at) || 0, size: Number(r.size) || 0, page: (r.page as string) ?? '',
      ids: Array.isArray(r.ids) ? (r.ids as unknown[]).filter((x): x is string => typeof x === 'string') : [],
      ...(r.workspace_id ? { workspaceId: r.workspace_id as string } : {}),
      ...(r.project_id ? { projectId: r.project_id as string } : {}),
      ...(r.study_id ? { studyId: r.study_id as string } : {}),
      ...(r.client ? { client: r.client as string } : {}),
      kind: (r.kind as string) || 'other',
      /* a word this build does not know reads as a working paper — never shown to a client by mistake */
      audience: r.audience === 'client' ? 'client' : 'internal',
      updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies KeptPaperRow),
  },

  /* THE BUSINESS (supabase/ORGANISATIONS.sql; src/org; docs/ORGANISATION.md O1). Its maker is kept as created_by — renaming it never
     takes it over. The entitlement is the administrator's, set in the cloud (O5); this build neither reads nor sends it. */
  organisations: {
    clock: l => (l as Organisation).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const o = l as Organisation;
      return { id: o.id, name: o.name, created_by: o.createdBy ?? fallbackOwner, created_at: o.createdAt, updated_at: o.updatedAt, deleted_at: o.deletedAt ?? null };
    },
    fromRow: (r) => ({
      id: r.id as string, name: (r.name as string) ?? '', ...(r.created_by ? { createdBy: r.created_by as string } : {}),
      createdAt: Number(r.created_at) || 0, updatedAt: Number(r.updated_at) || 0, deletedAt: n(r.deleted_at),
    } satisfies Organisation),
  },

  /* A PERSON IN A BUSINESS (ORGANISATIONS.sql, ORG_PEOPLE.sql — the invite is this row; a trigger puts the address on the front door
     with scope 'org'). The id is `${org}:${email}`, so an invite after a removal is the same row brought back. A role word this build
     does not know reads as a viewer — never more than the person was given. */
  organisation_members: {
    clock: l => (l as OrgMember).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const m = l as OrgMember;
      return {
        id: m.id, org_id: m.orgId, email: m.email, role: m.role, sites: m.sites ?? [], areas: m.areas ?? [],
        invited_by: m.invitedBy ?? fallbackOwner, created_at: m.createdAt, updated_at: m.updatedAt, deleted_at: m.deletedAt ?? null,
      };
    },
    fromRow: (r) => {
      const words = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).filter((x): x is string => typeof x === 'string') : []);
      return {
        id: r.id as string, orgId: r.org_id as string, email: String(r.email ?? '').toLowerCase(),
        role: isOrgRole(r.role) ? r.role : 'viewer', sites: words(r.sites), areas: words(r.areas),
        ...(r.invited_by ? { invitedBy: r.invited_by as string } : {}),
        createdAt: Number(r.created_at) || 0, updatedAt: Number(r.updated_at) || 0, deletedAt: n(r.deleted_at),
      } satisfies OrgMember;
    },
  },

  /* A CONNECTION TO ONE OF THE BUSINESS'S SYSTEMS (supabase/PRODUCTION_DATA.sql; docs/DATA-CONNECTIONS.md). Never a token or a key —
     those are in the cloud's private table and Vault, set by functions. Its health (last_*) is written by the ingest function and read
     here; sent back as this device last saw it, merged field by field like every row. A line id that is not a uuid goes as none. */
  data_connections: {
    clock: l => (l as DataConnectionRow).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const c = l as DataConnectionRow;
      return {
        id: c.id, owner_id: c.ownerId ?? fallbackOwner,
        workspace_id: c.workspaceId && UUID.test(c.workspaceId) ? c.workspaceId : null,
        name: c.name ?? '', kind: c.kind || 'push', status: c.status === 'paused' ? 'paused' : 'active', system: c.system || null,
        mapping: c.mapping ?? {}, line_map: c.lineMap ?? {}, schedule_minutes: Math.max(15, Math.round(c.scheduleMinutes || 60)),
        pull_url: c.pullUrl || null, pull_auth_header: c.pullAuthHeader || null, pull_auth_prefix: c.pullAuthPrefix || null,
        token_hint: c.tokenHint || null, token_set_at: c.tokenSetAt ?? null, secret_set_at: c.secretSetAt ?? null,
        last_run_at: c.lastRunAt ?? null, last_success_at: c.lastSuccessAt ?? null, last_error: c.lastError ?? null,
        last_rows: c.lastRows ?? null, last_refused: c.lastRefused ?? null, rows_total: c.rowsTotal || 0,
        created_at: c.createdAt, updated_at: c.updatedAt, deleted_at: c.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined,
      ...(r.workspace_id ? { workspaceId: r.workspace_id as string } : {}),
      name: (r.name as string) ?? '', kind: (r.kind as string) || 'push', status: r.status === 'paused' ? 'paused' : 'active',
      ...(r.system ? { system: r.system as string } : {}),
      mapping: (r.mapping && typeof r.mapping === 'object' ? r.mapping : {}) as DataConnectionRow['mapping'],
      lineMap: (r.line_map && typeof r.line_map === 'object' ? r.line_map : {}) as Record<string, string>,
      scheduleMinutes: Number(r.schedule_minutes) || 60,
      ...(r.pull_url ? { pullUrl: r.pull_url as string } : {}),
      ...(r.pull_auth_header ? { pullAuthHeader: r.pull_auth_header as string } : {}),
      ...(r.pull_auth_prefix ? { pullAuthPrefix: r.pull_auth_prefix as string } : {}),
      ...(r.token_hint ? { tokenHint: r.token_hint as string } : {}),
      tokenSetAt: n(r.token_set_at), secretSetAt: n(r.secret_set_at),
      lastRunAt: n(r.last_run_at), lastSuccessAt: n(r.last_success_at),
      ...(r.last_error ? { lastError: r.last_error as string } : {}),
      lastRows: n(r.last_rows), lastRefused: n(r.last_refused), rowsTotal: Number(r.rows_total) || 0,
      createdAt: Number(r.created_at), updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies DataConnectionRow),
  },

  /* A ROW A BUSINESS'S SYSTEM SENT (supabase/PRODUCTION_DATA.sql; lib/production/ingestCore). Its id is connection : the system's id, so
     the same row from the cloud's ingest and from this device's own import is one row. A blank stays not recorded (null), never 0. */
  production_records: {
    clock: l => (l as ProductionRecordRow).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const p = l as ProductionRecordRow;
      return {
        id: p.id, owner_id: p.ownerId ?? fallbackOwner,
        workspace_id: p.workspaceId && UUID.test(p.workspaceId) ? p.workspaceId : null,
        connection_id: p.connectionId, source_id: p.sourceId, day: p.day, shift: p.shift ?? null, product: p.product ?? null,
        planned_minutes: p.plannedMinutes ?? null, run_minutes: p.runMinutes ?? null, output: p.output ?? null, target: p.target ?? null,
        good: p.good ?? null, rejects: p.rejects ?? null, downtime_minutes: p.downtimeMinutes ?? null, downtime_reason: p.downtimeReason ?? null,
        imported_at: p.importedAt, updated_at: p.updatedAt, deleted_at: p.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined,
      workspaceId: (r.workspace_id as string) ?? '', connectionId: r.connection_id as string, sourceId: r.source_id as string,
      day: r.day as string,
      ...(r.shift ? { shift: r.shift as string } : {}), ...(r.product ? { product: r.product as string } : {}),
      plannedMinutes: n(r.planned_minutes), runMinutes: n(r.run_minutes), output: n(r.output), target: n(r.target),
      good: n(r.good), rejects: n(r.rejects), downtimeMinutes: n(r.downtime_minutes),
      ...(r.downtime_reason ? { downtimeReason: r.downtime_reason as string } : {}),
      /* how_known is the column's default ('system') and never sent from a device: every row here came from a business's system */
      howKnown: 'system',
      importedAt: Number(r.imported_at) || 0, updatedAt: Number(r.updated_at), deletedAt: n(r.deleted_at),
    } satisfies ProductionRecordRow),
  },

  /* AN ENTRY OF Faultline'S KNOWLEDGE (supabase/KNOWLEDGE.sql, src/lib/knowledge; docs/LUNAR-KNOWLEDGE.md). Append-only: the cloud keeps an
     entry as first written, so a second write of the same id (two devices doing the same homework) changes nothing. Its clock is its
     updatedAt, which never moves after it is made — an entry goes up once. */
  knowledge: {
    clock: l => (l as KnowledgeRow).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const e = l as KnowledgeRow;
      return {
        id: e.id, owner_id: e.ownerId ?? fallbackOwner,
        workspace_id: e.workspaceId, project_id: e.projectId || null, client: e.client || null,
        kind: e.kind, known: e.known, subject: e.subject || 'line', claim: e.claim ?? null,
        supersedes: e.supersedes ?? null, about: e.about ?? null, stance: e.stance ?? null,
        says: e.says ?? '', body: e.body ?? {}, by_name: e.by ?? null, role: e.role ?? null, source: e.source || 'person',
        at: e.at, updated_at: e.updatedAt, deleted_at: null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined,
      workspaceId: (r.workspace_id as string) ?? '',
      ...(r.project_id ? { projectId: r.project_id as string } : {}),
      ...(r.client ? { client: r.client as string } : {}),
      kind: (r.kind as string) ?? 'account', known: (r.known as string) ?? 'reported', subject: (r.subject as string) || 'line',
      ...(r.claim ? { claim: r.claim as string } : {}),
      ...(r.supersedes ? { supersedes: r.supersedes as string } : {}),
      ...(r.about ? { about: r.about as string } : {}),
      ...(r.stance === 'supports' || r.stance === 'contradicts' || r.stance === 'neutral' ? { stance: r.stance } : {}),
      says: (r.says as string) ?? '',
      body: r.body && typeof r.body === 'object' && !Array.isArray(r.body) ? r.body as Record<string, unknown> : {},
      ...(r.by_name ? { by: r.by_name as string } : {}),
      ...(r.role ? { role: r.role as string } : {}),
      source: (r.source as string) || 'person',
      at: Number(r.at) || 0, updatedAt: Number(r.updated_at) || 0,
    } satisfies KnowledgeRow),
  },

  standing_jobs: {
    clock: l => (l as import('../lib/standingJob/types').StandingJobRow).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const j = l as import('../lib/standingJob/types').StandingJobRow;
      return {
        id: j.id, owner_id: j.ownerId ?? fallbackOwner, client: j.client, kind: j.kind, schedule: j.schedule,
        ...(j.hour != null ? { hour: j.hour } : {}), ...(j.minute != null ? { minute: j.minute } : {}),
        weekday: j.weekday, enabled: j.enabled, template_prompt: j.templatePrompt ?? null,
        ...(j.name ? { name: j.name } : {}), ...(j.lastStatus ? { last_status: j.lastStatus } : {}),
        scope: j.scope ?? {}, last_run_at: j.lastRunAt ?? null, last_period_key: j.lastPeriodKey ?? null,
        created_at: j.createdAt, updated_at: j.updatedAt, deleted_at: j.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined, client: (r.client as string) ?? '',
      kind: (r.kind as string) === 'weekly_digest' ? 'weekly_digest' : 'weekly_digest',
      schedule: (r.schedule as string) === 'daily' ? 'daily' : 'weekly',
      weekday: Number(r.weekday) || 1, enabled: r.enabled !== false,
      ...(r.hour != null ? { hour: Number(r.hour) } : {}), ...(r.minute != null ? { minute: Number(r.minute) } : {}),
      ...(r.template_prompt ? { templatePrompt: r.template_prompt as string } : {}),
      ...(r.name ? { name: r.name as string } : {}), ...(r.last_status ? { lastStatus: r.last_status as string } : {}),
      scope: (r.scope && typeof r.scope === 'object' && !Array.isArray(r.scope) ? r.scope : {}) as import('../lib/standingJob/types').StandingJobScope,
      ...(r.last_run_at != null ? { lastRunAt: Number(r.last_run_at) } : {}),
      ...(r.last_period_key ? { lastPeriodKey: r.last_period_key as string } : {}),
      createdAt: Number(r.created_at) || 0, updatedAt: Number(r.updated_at) || 0,
      deletedAt: n(r.deleted_at),
    }),
  },

  standing_job_runs: {
    clock: l => (l as import('../lib/standingJob/types').StandingJobRunRow).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const x = l as import('../lib/standingJob/types').StandingJobRunRow;
      return {
        id: x.id, owner_id: x.ownerId ?? fallbackOwner, job_id: x.jobId, client: x.client,
        period_key: x.periodKey, at: x.at, title: x.title, digest: x.digest, sections: x.sections,
        created_at: x.createdAt, updated_at: x.updatedAt, deleted_at: x.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, ownerId: (r.owner_id as string) ?? undefined, jobId: (r.job_id as string) ?? '',
      client: (r.client as string) ?? '', periodKey: (r.period_key as string) ?? '', at: Number(r.at) || 0,
      title: (r.title as string) ?? '', digest: (r.digest as string) ?? '',
      sections: Array.isArray(r.sections) ? (r.sections as { title: string; lines: string[] }[]) : [],
      createdAt: Number(r.created_at) || 0, updatedAt: Number(r.updated_at) || 0, deletedAt: n(r.deleted_at),
    }),
  },

  mail_contacts: {
    clock: l => (l as import('../lib/mail/contacts').MailContact).updatedAt,
    mediaKeys: () => [],
    toRow: (l, fallbackOwner) => {
      const c = l as import('../lib/mail/contacts').MailContact;
      return {
        id: c.id, owner_id: fallbackOwner, name: c.name, email: c.email,
        role: c.role ?? null, team: c.team ?? null,
        created_at: c.createdAt, updated_at: c.updatedAt, deleted_at: c.deletedAt ?? null,
      };
    },
    fromRow: (r) => ({
      id: r.id as string, name: (r.name as string) ?? '', email: (r.email as string) ?? '',
      ...(r.role ? { role: r.role as string } : {}), ...(r.team ? { team: r.team as string } : {}),
      createdAt: Number(r.created_at) || 0, updatedAt: Number(r.updated_at) || 0, deletedAt: n(r.deleted_at),
    }),
  },

};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// cases push before snags so a snag's case_id never points at a case the cloud
// hasn't met (no hard FK, but no reason to arrive out of order either).
// A project must reach the cloud BEFORE the lines that name it, so somebody
// invited into it never receives a line pointing at a project they can't see.
/** A pin off the wire, or nothing — a half-written one is no pin at all. */
function pinOf(v: unknown): Test['pin'] {
  const p = v as { frameId?: unknown; x?: unknown; y?: unknown } | null;
  return p && typeof p.frameId === 'string' && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))
    ? { frameId: p.frameId, x: Number(p.x), y: Number(p.y) } : undefined;
}

/** The product runs off the wire (lib/run ProductRun): only an entry with
 *  an id is one — the sync merges the list by it. */
function productRunsOf(v: unknown): Test['runs'] {
  if (!Array.isArray(v)) return undefined;
  return v.filter((x): x is NonNullable<Test['runs']>[number] => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string')
    .map(x => ({ ...x, product: typeof x.product === 'string' ? x.product : '' }));
}

export const SYNC_KINDS: SyncKind[] = [
  'workspaces', 'cases', 'observations', 'segments', 'snag_assets', 'snags',
  'projects',
  'pace_ppm', 'pace_todos', 'pace_wins',
  // after projects, because every node and every item names one
  // machines, then the tests that name them, then what hangs off a test
  'tree_nodes', 'commission_assets', 'tests', 'test_items',
  // after projects, because a target and a reading both name a measure that
  // lives on the project row
  'targets', 'readings',
  // after the lines, because a material can name the line it is for
  'materials',
  // after the machines and the tests, because a program names both
  'programs',
  // after the programs, because a map can name the one it is for
  'standards',
  // last, because a study can name a machine, a program, a standard, a test,
  // a problem or a fix — everything it is evidence for is already up
  'studies',
  // after everything a paper can be made of (its line, its project, its record); last, too, so a cloud that has not had
  // KEPT_PAPERS.sql yet refuses this kind alone, after every other kind has gone (supabase/KEPT_PAPERS.sql)
  'kept_papers',
  // the business and its people (supabase/ORGANISATIONS.sql): last, so a cloud without them refuses these kinds alone
  'organisations', 'organisation_members',
  // the business's systems and what they sent: a connection before its rows; last of all, so a cloud that has not had
  // PRODUCTION_DATA.sql yet refuses these alone (supabase/PRODUCTION_DATA.sql)
  'data_connections', 'production_records',
  // Faultline's knowledge (supabase/KNOWLEDGE.sql): last of all, after every record an entry can name, so a cloud without it refuses it alone
  'knowledge',
  'standing_jobs', 'standing_job_runs',
  // last, so a cloud that has not had MAIL_CONTACTS.sql yet skips this kind alone (supabase/MAIL_CONTACTS.sql)
  'mail_contacts',
];

