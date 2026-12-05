# Luna Jarvis build plan — audit execution log

## Execution record · 1 December 2026

Rowland authorised the complete J0–J12 build. Luna owns the project and its operational methods. Every Line Recovery starts with Loss Engine. Deleting a project by request archives it reversibly.

| Slices | Implemented path | Verification |
| --- | --- | --- |
| J0–J2, J5 | One project identity, drawer navigation, optional customer, project library and independently saved HTML | Project and drawer browser fixtures, desk and phone. Legacy projects remain addressable. |
| J3–J4 | Conversation can establish a project, add a confirmed method and compose its tools. Selected tools open the real page with method and phase. | Project fixture reads back the IDs and exercises a tool launch. |
| J6–J8 | Method findings, OEE and linked workbook baselines, current readings, overview PDF and full recovery paper | Downloaded PDFs compared with saved fixture shifts. Excel fixture updates its source and checks baseline retention. |
| J9–J11 | Confirm photo evidence on a named problem, record a project visit observation, archive and restore the project | Fixture browser checks writes, duplicate photo requests, refusal for a read-only member and both archive transitions. Physical microphone and camera hardware require device evidence. |
| J12 | Found project → add method → import shift → inspect performance → download PDFs → archive/restore | Integrated in the existing loss-engine-import acceptance story. GitHub release verification and deployed versions determine release status. |

The gate exercises the rest of the app too. Keep imported data, observations and results distinct in all reports. The project overview includes dated site observations and the latest readings with their baseline. The full recovery report carries line findings, actions and measured shift evidence.


**29 November 2026 · Four execution rounds with evidence.** Audited plan: [luna-jarvis-system-build-plan.md](system-build-plan.md). No application code changed.

---

## Round 1 — Live substrate

### Sources read

| Path | What was used |
|---|---|
| `/workspace/docs/STATE.md` | HANDOFF: flat `lunaFolder`, Artifacts SHAs, #92 branch, client-office, workspace drawer live copy |
| `/workspace/src/colleague/lunaFolder.ts` | `facts.lunaFolder`, `folderId`, `fileInScope`, no `projectId` |
| `/workspace/src/colleague/LunaDrawer.tsx` | Workspaces UI, `newLunaFolder`, artifact `folderId` filter, `data-luna-new-project` |
| `/workspace/src/capabilities/data.ts` | `sourcesForChat`, `chatScopeOf`, `fileInScope` |
| `/workspace/src/capabilities/reads.ts` | `project_state` → `loadMethodReport`, `dash.findings` |
| `/workspace/src/project/method/reportData.ts` | `loadMethodReport` data shape |
| `/workspace/src/colleague/htmlArtifacts.ts` | `facts.lunaArtifact`, `folderId` on standing artifacts |
| `/workspace/src/capabilities/lunaWorkspace.ts` | `move_into_workspace` kind `local` |
| `/workspace/src/capabilities/writes.ts` | `start_project` write + confirm |
| `/workspace/src/colleague/turnRules.ts` | `presentAsk`, `sourcesForChat` in turn assembly |
| `/workspace/docs/STATE.md` (client-office) | `presentAsk` / hello guards — no new phrase detectors |

### Findings

1. **Multi-SHA live state:** HANDOFF cites different production commits per Luna slice (`10652f7c` Loss Engine, `ace59119` Artifacts, `e208f67e` client-office, `79ae326e` folders). Plan matrix treating one SHA as “live baseline” was misleading for Jarvis gate design.
2. **Drawer test-id debt:** Screen copy is **New workspace** (`data-luna-new-workspace` pattern in form) but list rows use `data-luna-project` and new-folder flow uses `data-luna-new-project` / `newProject` state — J2 must migrate attributes, not only headings.
3. **Folder-scoped Artifacts already live:** `standingArtifacts` include `folderId`; drawer filters artifacts when `viewFolder` is open. Engagement dashboard must **not** reuse `lunaArtifact` HTML storage.
4. **`project_state` is Faultline-bound only:** Capability requires `projectId` of DB `projects` — no Luna engagement id. J6 meaningful tiles require **J3** `faultlineProjectId` bind; `loadMethodReport` alone is insufficient pre-bind.
5. **Confirm pattern split:** `start_project` is `write` (confirm card). `move_into_workspace` is **`local`** — founding flow must not double-confirm folder filing or omit confirm on project create.
6. **`facts.client` optional on folder:** `newLunaFolder` stamps client only when customer in hand is known — workspace title can differ from customer name until Rowland answers Q3.
7. **Reuse path for method Q&A:** `lunaAnswersOf` already collects `answer_method` writes by Faultline `projectId` from conversations — future project-scoped chats should feed dashboard narrative, not a new store.
8. **No `facts.projectId` in colleague scope:** Grep shows no chat/source `projectId` in `lunaFolder` / `sourcesForChat` — J5 is greenfield facts work (plan was directionally right; sharpened in slice table).

### Plan sections amended

- §2 matrix: subsystem SHAs; Artifacts row (folder-scoped HTML).
- §4 slices: J6 depends on J3; J3 notes local vs write confirm; J5 before J3 in dependency order.

### Remaining risk

- PR **#92** Luna Loss attach still branch-only — T-75 tiles may lack attach path on `main` until merged.
- `presentAsk` remains for hello/data separation — Jarvis founding must stay capability-driven, not new phrase lists.

---

## Round 2 — Vision and words

### Sources read

| Path | What was used |
|---|---|
| `project-loop-29-nov-2026.md` | Voice lifecycle, dashboard inference, tool-set loop |
| `control-panel-architecture-29-nov-2026.md` | Two planes, project library, camera handover |
| `ui-star-trek-moments-29-nov-2026.md` | Testable motion moments |
| `one-product-vision-28-nov-2026.md` | Luna governs deck; not merged to DIRECTION |
| `/cursor/stores/bc-040509a1-bab0-4f84-95d4-90df412143f2/preferences.md` | 23 Nov separation vs 29 Nov workspace=client / Jarvis voice |
| `/workspace/docs/LUNA-PRODUCT.md` | §3 flat workspace law; Artifacts live tracking rules |
| `/workspace/docs/LUNA-AGENT.md` | G1–G7; G5 batch confirm; G7 schedules |
| Store `docs/luna-saas-tenants.md` (listed in plan refs) | personal Luna vs workspace word |

### Findings

1. **Repo law lags vision:** `LUNA-PRODUCT.md` §3 still describes **flat** workspace only — J0 doc commit is a **hard prerequisite** before drawer shows nested engagement projects (not optional polish).
2. **Project-local Library missing from slices:** Architecture §2 requires project files/chats **not** in global Artifacts drawer — J2 deliverable expanded to **project Library** surface.
3. **Dashboard inference needs code hook:** Jarvis loop step 6 (“tools actually used”) maps to **studies linked to Faultline project** (`loadMethodReport` studies / `project_state` findings), not model layout inference — J6 acceptance must name record linkage.
4. **Live dashboard ≠ engagement dashboard:** `LUNA-PRODUCT.md` tracking/regeneration rules apply to Artifacts HTML — engagement dashboard must **not** offer live-tracking recipe (different product object).
5. **Camera path needs problem id gate:** Architecture camera flow requires confirm + real Problems UI — J9 must allow attach-then-`raise_problem` path when no problem named yet.
6. **Voice lifecycle undefined capabilities:** Loop promises save/archive/delete engagement — no `delete_*` capabilities allowed; J11 must be metadata + confirm cards, possibly `open_page` to Manual archive.
7. **G5 batch confirm scope:** Job write batching (G5) must **not** become default Jarvis founding — only `start_project` (+ explicit writes) on confirm cards per preferences “intelligence not triggers”.
8. **One-product vision vs NAV:** Factory menu remains primary for line work (`luna-one-product-vision` honest section) — Jarvis primary for **engagement**, not replacing `#/room` factory truth.

### Plan sections amended

- J0: `inventory.mjs` after law text.
- J2: project Library; test-id rename.
- J6: tool-run detection via project-linked studies.
- J10: project-scoped UI only (not second G3 engine).
- Checklist: no live-tracking on engagement dashboard.

### Remaining risk

- `docs/DIRECTION.md` not updated with “Luna governs deck” — marketing vs code two-mode law still tense (Q10).

---

## Round 3 — Break the app

### Sources read

| Path | What was used |
|---|---|
| `/workspace/docs/NAV.md` | Factory · Tools · Testing · Projects · Luna; workspace separation |
| `/workspace/docs/PAGES.md` | Luna drawer Workspaces / Artifacts / Schedules inventory text |
| `/workspace/docs/WORKSPACES.md` | (implicit via NAV) Tools/Factory/Luna separation |
| `/workspace/docs/LINE-RECOVERY.md` | (referenced via STATE) DMAIC recovery programme live |
| `/cursor/stores/bc-040509a1-bab0-4f84-95d4-90df412143f2/docs/loss-engine-via-line-recovery-scope.md` | T-75 L1–L3, no second programme |
| `/workspace/docs/AI-MODE.md` | Write confirm cards mandatory |
| `/workspace/src/capabilities/__tests__/capabilities.test.ts` | No delete/archive capabilities; `archive_customer` exception; Artifacts customer isolation |
| `/workspace/src/colleague/LunaDrawer.tsx` | `window.confirm` on chat/artifact delete |

### Findings

1. **PAGES gate coupling:** Drawer hierarchy is already specified in `PAGES.md` at length — J2 **must** ship doc + UI same commit or `inventory.mjs` fails.
2. **Capabilities guard blocks engagement delete:** AI cannot delete/archive records — voice “delete project” cannot call new write capabilities; J11 must use Luna-local metadata hide + Manual paths for Faultline project archive.
3. **LunaDrawer delete UX wrong class for J11:** Chat/artifact delete uses **`window.confirm`**, not AI Mode confirm cards — engagement lifecycle should align with `AI-MODE` write card pattern where AI proposes action.
4. **T-75 / J6 duplicate tile risk:** Loss Engine output could be wired separately in recovery paper and Luna dashboard — plan now mandates **shared reader module** for J6/J8/T-75.
5. **J3 / T-75 fork:** Tool set including `line-recovery` + `start_project` intersects T-75 Option A/B — **Q5 before J3** added to parallel track rule.
6. **Half-merge via work pane:** Jarvis must open tools with same URLs as `AI-OPERATING` / `show_work` — J4 must not introduce iframe routes; `WORKSPACES.md` separation preserved.
7. **No Jarvis acceptance on main yet:** `luna-jarvis-system.mjs` absent from `CLAUDE.md` gate list — J12 requires new gate line before “live” claims (already in slice; reinforced).
8. **Customer guard for new scope:** Extending `sourcesForChat` with `projectId` must extend `capabilities.test.ts` / `luna-projects.mjs` patterns (archived + other customer) — J5 gate list already names tests; execution audit adds **project scope** to Artifacts isolation story.

### Plan sections amended

- T-75 table: shared reader; Q5 blocks J3.
- J11: confirm cards; no new delete capabilities; risk raised L→M.
- J2: same-commit `PAGES.md`.

### Remaining risk

- `readOutOfHand` / `handScope` live in capabilities registry tests elsewhere — new read capabilities for `lunaProject` must register guards when added (not in Jarvis v0 scope).

---

## Round 4 — Plan eats itself (updated plan end-to-end)

### Sources read

| Path | What was used |
|---|---|
| `system-build-plan.md` | Full document after rounds 1–3 edits |

### Findings

1. **Slice table row order vs narrative:** Pre-audit table listed J3 before J5 while §9 dependency text said J5 before J3 — **reordered** slice rows to J2 → J5 → J3 → J4 → J6.
2. **J12 blocked on Q7:** Overview report shape (customer paper vs Luna HTML vs PDF-only) undefined — E2E cannot be final acceptance without answer; added to checklist blocker.
3. **J9–J11 coverage gap vs loop:** Round 4 confirms J9 (camera), J10 (observation/data), J11 (voice lifecycle) present; **missing** explicit slice for **workspace-only chats** (architecture plane 2) — covered under J5 scope text, not separate slice (accepted if J5 tests three tiers: independent / workspace-only / project).
4. **Branding vs J-slices:** §5 puts `product.ts` in separate commit but no slice owns `#/` entry — open **Q11** added (entry routing).
5. **Eval credit:** §10 mentioned cap generically — tied explicitly to `docs/LUNA-EVAL.md` §3 in consistency check.
6. **Superseded checkbox audits:** Old §6–§9 findings duplicated execution work — replaced with pointer to this log to avoid double-counting.
7. **G7 unchanged vs Jarvis refresh:** Confirmed J7 must not enqueue standing jobs for dashboard refresh (G7 = schedules/mail only) — no plan edit needed; noted as verified.
8. **J8/J10 overlap:** J10 limited to project-scoped UI — internal contradiction with “second G4 engine” removed in round 2 edit (verified clean).

### Plan sections amended

- §6 superseded note + link to this log.
- §7 open questions Q11–Q12; consistency check; checklist Q9–Q12, Q7 blocker.
- References: execution log path.

### Remaining risk (after round 4)

- **Q6 + Q7** still gate product shape of engagement home and overview — highest product risk before J12.
- **Q5 + Q4** gate default method and recovery variant — engineering fork risk for J3 founding script.
- Workspace=client enforcement (Q3) vs optional `facts.client` in code — legal copy may promise stricter rule than storage until J1 rules written.

---

## Summary

| Round | Findings counted |
|---|---|
| 1 | 8 |
| 2 | 8 |
| 3 | 8 |
| 4 | 8 |
| **Total** | **32** |

*Log completed 29 November 2026 (Europe/London).*