# Luna / Jarvis agentic control panel — system build plan

**29 November 2026 · Build plan only.** **Product decisions locked 30 Nov** — [locked decisions](locked-decisions-30-nov-2026.md). No code, no PR, no merge until Rowland says go per slice. This document synthesises Context vision (28–29 Nov), live repo law (`docs/LUNA-PRODUCT.md`, `docs/LUNA-AGENT.md`, `docs/STATE.md` HANDOFF), and a code sketch audit (`lunaFolder`, `#/ai`, `start_project`, `project_state`, work pane).

**Authority order:** Rowland’s 29 Nov words (Context) → `docs/LUNA-PRODUCT.md` for shipped Luna shell → `docs/DIRECTION.md` for two-product law until Rowland updates it → this plan for sequencing only.

**Rowland (30 Nov): Jarvis is not a conflicting rebuild.** It **enhances** the Luna already on `main` — colleague, folders, Artifacts, acts, voice, keep-up, gateway, client-office, loss attach path, G1–G7 machinery. Slices are **additive**: extend `facts`, drawer, capabilities, work pane and readers; **do not** rip out or fork a second Luna product. Where today’s behaviour stays correct for ad-hoc chats, **leave it** and only add the engagement layer (workspace → projects, tool set, standing project dashboard).

---

## 1. Executive summary

### What we build (when go’d, slice by slice)

Luna becomes the **agentic control panel** (Jarvis): the person **talks**; she **manages** client **workspaces**, **projects** inside them, **tool sets**, **standing project dashboards**, and **overview reports** — while **every figure stays code-worked** and **manual tools stay manual** on the line. Faultline remains the **deck underneath**: catalogue tools, method projects, lines, registers, papers. Luna **governs and orchestrates**; she does not replace the factory or invent numbers.

The spine is a **hierarchy** Rowland fixed 29 Nov:

- **Independent Luna:** ad-hoc chats, global **Artifacts** (HTML from side work), Library — unchanged in role.
- **Workspace** = **client name** (folder under customer guard); holds **multiple projects** for that client only.
- **Project** (Luna UI) = engagement unit: project-scoped chats and files, **tool set**, **auto project dashboard** (not Artifacts), binding to a **Faultline project** on line(s) when saved.
- **Voice founding:** new project → tool cards compose with motion → confirm → start → person runs tools on the floor → Luna **infers dashboard from tools actually used** + existing per-tool reports → **overview report** from dashboard.

Presentation adds **futuristic film / Jarvis** motion (summon library, cards travel, planes slide, dashboard breathes) with `prefers-reduced-motion` parity — **presentation only** unless a slice explicitly extends capabilities.

### What we explicitly do NOT do yet

| Out of scope until Rowland go | Why |
|---|---|
| Any slice 1+ code on `main` | Repo law: nothing new without go |
| Renaming DB `workspaces` or calling a **line** “workspace” on Luna’s screen | Half-merge breaks factory |
| Replacing `#/project` method UI with chat-only config | Manual Mode must stay complete |
| Model figures on project dashboard or overview | No AI in a figure |
| Silent auto-writes (project create, photos, archive) | Confirm cards mandatory |
| Merging Artifacts with project dashboard | Two planes — ad-hoc vs engagement |
| Second Loss Engine / recovery **project system** | T-75: adapt **line recovery** pack only (`loss-engine-via-line-recovery-scope.md`) |
| Full product rebrand in `src/lib/product.ts` to “Luna only” | Vision doc; separate decision |
| Unattended dashboard monitoring while app closed | Already marked future in `LUNA-PRODUCT.md` |
| Phrase detectors / keyword classifiers for Jarvis flows | Preferences + client-office bar |
| Retiring Factory menu as primary for all jobs | Jarvis is primary for **engagement**; Factory stays for factory truth |
| **Replacing** live Luna flows (folders-only model, Artifacts, schedules, reminds, workbook attach) | **Enhance** only — extend metadata and UI; existing acceptance must keep passing |

### Enhancement invariant (every slice)

Before merge: (1) `#/ai` without a Luna project behaves as today; (2) Artifacts drawer still serves ad-hoc HTML; (3) `luna-projects.mjs` / `lunar-environment.mjs` still pass unless the slice **extends** them; (4) no duplicate gateway, colleague, or folder isolation path.

---

## 2. Current state matrix — live vs vision

Production anchors (HANDOFF 27 Nov — **subsystem SHAs**, not one commit): Loss Engine manual path **`10652f7c`**; Luna Artifacts independence **`ace59119`**; client-office bar **`e208f67e`**; flat `lunaFolder` workspaces **`79ae326e`** lineage; Luna Loss attach pipeline **PR #92 on branch, not live**. **No** workspace→project parent, **no** `facts.lunaProject`, **no** auto engagement dashboard.

| Area | Live today (`main` / STATE) | Jarvis vision (29 Nov Context) | Gap |
|---|---|---|---|
| **Product face** | Faultline product; Luna `#/ai` colleague (`docs/LUNA-PRODUCT.md`) | Luna = one product face; Faultline = deck underneath | Branding / entry routing undecided |
| **Luna workspace** | Flat `lunaFolder`: chats + library (`facts.lunaFolder`, `folderId` on chat) | Workspace = **client name**; **contains projects** | No child `lunaProject`; drawer lists folders only |
| **Luna project** | Not a first-class Luna record; “project” = Faultline `#/projects` | Project inside workspace: locked chats/files/tool set/dashboard | No binding metadata |
| **Artifacts** | Independent HTML (`facts.lunaArtifact`); drawer lists global + **folder-scoped** (`folderId` on standing artifacts) | Same for **ad-hoc** only; **not** engagement dashboard | Must not store engagement dashboard as `lunaArtifact`; folder filter already exists |
| **Chats** | In/out folder; isolation via `sourcesForChat` / `filesInScope` | + project-scoped chats; workspace-only vs independent | Scope model is folder-only |
| **`start_project`** | Creates Faultline project (method, lines) on confirm | Same engine, but from **founding conversation** + tool set + Luna project bind | Capability exists; no Luna wrapper |
| **`project_state`** | Method dashboard: journey, findings, actions (`loadMethodReport`) | **Input** to standing **Luna project dashboard** + overview reader | Reuse readers; new Luna surface |
| **Work pane** | `show_work` opens real pages (`AI-OPERATING`) | Card → dock animation; same URLs | Motion layer only |
| **Tool set UI** | Catalogue via capabilities; no composed “deck” motion | Summon + travel into project stack | New UI + metadata |
| **Standing consolidate** | G2 keep-up, G3 filesKnown/picture; push in project chat **not built** | Auto dashboard refresh; observation vs data layers | Standing intelligence slice |
| **Voice founding** | `start_project` capable; client-office hello bar live | Full script: tool cards, dashboard at save | End-to-end acceptance missing |
| **Line recovery / Loss Engine** | Recovery DMAIC live; Loss Engine on line Performance; Luna pipeline #92 branch | Bind into **project** via recovery steps (T-75), not parallel system | Adapt `recovery/plan.ts` — separate track |
| **G1–G7 agent ladder** | G1–G6 largely built; G7 schedules live; rung 4 partial | Jarvis = rung 4 behaviour on **engagements** | Measure jobs finished alone on new flows |
| **Repo law** | `LUNA-PRODUCT.md`: workspace ≠ Faultline project | Vision: workspace → projects hierarchy | **Law update required** before UI promises |

### Capabilities sketch (relevant today)

| Capability | Role in Jarvis |
|---|---|
| `start_project` | Creates Faultline project after confirm — must link to Luna engagement record |
| `project_state` | Feeds dashboard tiles from method report / findings |
| `show_work` | Tool handover to manual surface |
| `open_page` | Factory escape hatches |
| `move_into_workspace` | Files/chats into client folder — parent of future `move_into_project` |
| `plan_investigation` / `plan_job` | Optional for complex engagements; not the default founding path |
| `make_report` | Overview report must use dashboard readers, not model prose for figures |
| Loss Engine caps (`map_dataset`, `run_loss_engine`, …) | Inside recovery/Luna attach — not duplicate programme |

---

## 3. Target architecture

### 3.1 Conceptual diagram

```mermaid
flowchart TB
  subgraph LUNA["Luna control panel (#/ai)"]
    IND["Independent chats"]
    ART["Artifacts (ad-hoc HTML)"]
    subgraph WS["Workspace = client name"]
      P1["Project A"]
      P2["Project B"]
      WSC["Workspace-only chats"]
    end
  end

  subgraph PENG["Luna project (engagement)"]
    PC["Project chats + files"]
    TS["Tool set metadata"]
    PD["Project dashboard (code readers)"]
    OR["Overview report ← dashboard"]
  end

  subgraph FL["Faultline deck"]
    FP["Faultline project #/project/:id"]
    LINE["Line tools + studies"]
    PAPERS["Per-tool papers"]
  end

  IND --> ART
  P1 --> PENG
  P2 --> PENG
  TS --> LINE
  PD --> PAPERS
  PD --> project_state
  PENG -->|bind on save| FP
  LINE --> FP
```

### 3.2 Word table (non-negotiable)

| Word on Luna UI | Meaning | Storage sketch (future) | Never |
|---|---|---|---|
| **Workspace** | Client-named folder; multiple projects | `lunaFolder` + `facts.client` aligned to name | Factory **line** |
| **Project** | Engagement: tool set, dashboard, scoped chat/files | New: `facts.lunaProject` talk study or child of folder | Faultline method name on drawer |
| **Faultline project** | DMAIC/6M/PDCA engine on line(s) | Existing `projects` table | Called “workspace” |
| **Artifacts** | Ad-hoc saved HTML | `facts.lunaArtifact` | Project dashboard home |
| **Factory line** | Production line | DB `workspaces` | Labelled workspace |

### 3.3 Data binding (additive)

```
lunaFolder (workspace)
  ├── facts.lunaFolder, facts.named ≈ client display name, facts.client (customer guard)
  └── children: lunaProject[] (new)
        ├── facts.lunaProject, facts.folderId, facts.faultlineProjectId?
        ├── facts.toolSet: { catalogue keys, optional programme e.g. line-recovery }
        ├── chats: conversation.facts.folderId + facts.projectId (new)
        └── dashboard: derived snapshot ids / reader refs only (no model figures)
```

Customer guard: every read/write checks workspace client ⊂ customer in hand; archived excluded (`standingOfNamed`, `capabilities.test` patterns).

---

## 4. Build slices — ordered phases

Each slice: **branch → spec in Project store or `knowledge/specs` if touching tools → gate acceptance → merge → STATE/PAGES**. Risk: L/M/H.

| Slice | Name | Depends on | Deliverable | Gate / acceptance | Risk |
|---|---|---|---|---|---|
| **J0** | **Rowland go + law** | — | Written go per slice; `LUNA-PRODUCT.md` §3 hierarchy (workspace **contains** projects); `DIRECTION` two-product wording | N/A (decision); **`inventory.mjs` after law text** | L |
| **J1** | **Engagement metadata** | J0 | `facts.lunaProject`; optional `facts.client` **on project only** (Q3 decided); optional `faultlineProjectId`; free project title | `lunaFolder.test.ts` + new `lunaProject.test.ts`; extend `luna-projects.mjs` | M |
| **J2** | **Claude drawer parity** | J1 | ☰ top: Chats · **Projects** · Artifacts (no Code); **Projects** section + Recents + New chat; **New project** not “workspace”; strip all workspace copy (`LunaDrawer.tsx`); spec: [Claude drawer parity](claude-drawer-parity-30-nov-2026.md) | `docs/PAGES.md`, `LUNA-PRODUCT.md` §3; `lunar-environment.mjs`, `luna-projects.mjs`, `inventory.mjs` | M |
| **J5** | **Project scope isolation** | J1 | `facts.projectId` on chat/source; `sourcesForChat` + `fileInScope` extended; workspace-only vs project chats | `data.test.ts`, `luna-projects.mjs` cross-customer | H |
| **J3** | **Founding capabilities** | J1, J5 | `start_luna_project` (local) + **write confirm** → `start_project` + bind; `move_into_workspace` stays **local** (no second confirm); tool set persisted | `ai-build.mjs` pattern + new `luna-jarvis-found.mjs` | H |
| **J4** | **Tool set composition UI** | J3 | Motion spec (Star Trek doc); catalogue cards; work-pane dock; reduced-motion | Visual + `luna-jarvis-ui.mjs` (stills/video in gate) | M |
| **J6** | **Dashboard v0** | **J3** (bound `faultlineProjectId`), J5 | Project home in work pane: sparse → partial; compose from `loadMethodReport` / `project_state` `dash.findings`; **tool-run detection** via studies linked to Faultline project (not model inference) | Figure parity vs tool pages (`line-evidence` pattern); **blocked** until bind exists | H |
| **J7** | **Standing refresh** | J6 | On record change / Luna open: refresh dashboard; optional project-chat note | Unit hooks + acceptance stub | M |
| **J8** | **Overview report** | J6 | Reader aggregates dashboard sections → paper/PDF; no new maths | Report reconciliation script | M |
| **J9** | **Camera → evidence** | J3 | Chat attach or utterance → name use → **confirm card** → `add_photo_to_problem` (problem id required or `raise_problem` first) → `show_work` | Extend `ai-operate.mjs`; device camera unchanged (`tool_intel`) | M |
| **J10** | **Observation vs data** | J6 | **Project-scoped UI only** — visit note vs G3 file headline (`knows` / `filesKnown`); not a second analysis engine | Capability + acceptance; no new maths | M |
| **J11** | **Voice lifecycle** | J3 | save/archive/delete **Luna engagement** metadata on **confirm cards** (not `window.confirm` alone); **no** delete/archive capabilities — metadata + `open_page` for Faultline project archive rules | `capabilities.test` must stay clean; extend `luna-jarvis-found.mjs` | M |
| **J12** | **Jarvis E2E** | J4–J8 | Full script: voice founding → manual tool run → dashboard fills → overview | `luna-jarvis-system.mjs` (new gate line in CLAUDE.md when live) | H |

### Parallel track — **T-75 Line recovery + Loss Engine** (do not duplicate Jarvis programme)

Position: **after J1** (binding exists) but **not blocking J4–J6 UI**. Adapts existing pack per `docs/loss-engine-via-line-recovery-scope.md`:

| LE slice | Content | Jarvis interaction |
|---|---|---|
| L1–L3 | Step wiring, variant, economics/import in recovery steps | Tool set may include `line-recovery`; Luna `start_project` + programme variant |
| Luna attach | #92 merge: attach → map → run loss | Project dashboard tile from `runLossEngine` output |
| Reports | Customer paper shows loss figures beside DMAIC | Overview report section — **same reader module as J6/J8** (no duplicate loss tile logic) |

**Rule:** one `program_key` / recovery screen; no second project system. Jarvis **starts** recovery through founding + `start_project`; dashboard reads the same records as `project_state` + loss run JSON. **T-75 Option A/B (Q5) must be decided before J3** defaults `line-recovery` in tool set.

### Agent ladder alignment

| G rung | Jarvis slice contribution |
|---|---|
| G3 knows | File headlines on workspace/project scope |
| G4 analysis | Observation vs data in project |
| G5 one yes | Founding batch confirm for tool set + project create |
| G7 schedules | Unchanged; not engagement dashboard |
| Rung 4 | J7 standing refresh + infer dashboard without “consolidate everything” ask |

---

## 5. Repo law touchpoints — separate commits

| When | Files | Commit discipline |
|---|---|---|
| Hierarchy go (workspace contains projects) | `docs/LUNA-PRODUCT.md` §3, §5; `docs/PAGES.md` drawer | Doc-only commit; `inventory.mjs` |
| Two-product / Luna-first positioning | `docs/DIRECTION.md` top; optionally `docs/WORKSPACES.md` | After Rowland approves wording |
| Jarvis product story | Context already has vision; mirror summary into `docs/LUNA-PRODUCT.md` “being built” | Not “live” until shipped |
| Screen promises | `docs/PAGES.md`, `docs/LUNAR-ENVIRONMENT.md` | Same commit as UI slice |
| New acceptance | `CLAUDE.md` gate list | With slice merge |
| Brand “one product Luna” | `src/lib/product.ts`, `docs/BRAND.md` | **Own commit**; Rowland-only |
| Half-merge guard | `capabilities.test.ts`, customer isolation | Any scope change |
| T-75 recovery | `docs/LINE-RECOVERY.md`, `src/project/recovery/plan.ts` | Separate from J-ui commits |

---

## 6. Prior checkbox audits (superseded)

Sections 6–9 recorded an earlier single-pass review (29 Nov). **Authoritative execution audit:** [plan audit execution log](plan-audit-execution-log.md) — four substrate-backed rounds (29 Nov 2026), each with sources, numbered findings, plan edits, and remaining risk.

---

## 7. Open questions for Rowland only (no guessing)

1. **Go boundary:** Is **J1 metadata** slice 1 code, or doc-only until full Jarvis script approved?
2. **Product branding:** Luna-only on `product.ts` / landing — now, with J2, or never hide Faultline?
3. **Customer on project:** **Decided 30 Nov** — optional `facts.client` on the Luna project only; not global Luna; project title free text.
4. **Faultline project default method** when founded from Luna: always chosen in conversation, or default **line-recovery** / DMAIC for client engagements?
5. **Programme variants (T-75 Option A vs B):** single loss-first recovery path or `program_variant` column?
6. **Project dashboard location:** work pane only, dedicated `#/ai` route, or both?
7. **Overview report format:** extend existing project customer paper, new Luna HTML in project (not Artifacts), or PDF-only?
8. **Multi-line engagements:** one Luna project → one Faultline project with many lines (current pattern) — confirm for Jarvis voice script.
9. **Archive/delete engagement:** Luna metadata only, or also archive Faultline project — and undo rules?
10. **Preferences reconciliation:** Does “Luna governs Faultline deck” **supersede** 23 Nov “stay separate” for **product marketing** while keeping two modes in code?
11. **Entry routing:** Does Luna-first branding change `#/` / menu primary, or only `#/ai` engagement flows (`product.ts` commit vs J-slices)?
12. **Engagement delete:** Luna metadata only vs also archiving the bound Faultline project — and undo (`capabilities.test` forbids AI delete capabilities).

### Consistency check (post execution audit round 4)

- Slice order **J0→J1→J2→J5→J3→J4→J6→J7→J8→J9–J11→J12** — metadata and scope before founding; **J6 blocked on J3 bind**.
- T-75 shares **one dashboard reader** with J6/J8; Q5 blocks J3 default programme.
- **J12 / Q7:** E2E acceptance cannot be final until overview report shape is chosen.
- Real-model eval: `docs/LUNA-EVAL.md` §3 budget — no Jarvis founding exam until J12 machinery exists.

---

## 8. Ready for Rowland — checklist before slice 1 code

- [ ] **Written go** for Jarvis build track (this document or a one-line “go J1”).
- [x] **Q3** — optional customer on project only (30 Nov).
- [ ] **Answer Q1–Q2** (go scope, branding).
- [ ] **Answer Q4–Q5** (default method, T-75 variant) so T-75 and J3 do not fork.
- [ ] **Answer Q6–Q7** (dashboard surface, overview report shape) — **Q7 blocks J12 sign-off**.
- [ ] **Answer Q9–Q12** (archive/delete engagement, entry routing).
- [ ] **Confirm** Artifacts stay ad-hoc only; project dashboard is **not** HTML Artifacts (no live-tracking recipe on engagement dashboard).
- [ ] **Confirm** manual floor work unchanged; motion is presentation-only for slice 1 UI.
- [ ] **Approve** `docs/LUNA-PRODUCT.md` hierarchy update text (can ship doc before code).
- [ ] **Credit / eval:** cap real-model Jarvis founding tests until J12 machinery exists.

---

## References

| Document | Path |
|---|---|
| Jarvis loop | `project-loop-29-nov-2026.md` |
| Control panel architecture | `control-panel-architecture-29-nov-2026.md` |
| Star Trek UI moments | `ui-star-trek-moments-29-nov-2026.md` |
| One product vision | `one-product-vision-28-nov-2026.md` |
| Preferences | `/cursor/stores/bc-040509a1-bab0-4f84-95d4-90df412143f2/preferences.md` |
| T-75 Loss Engine via recovery | `/cursor/stores/bc-040509a1-bab0-4f84-95d4-90df412143f2/docs/loss-engine-via-line-recovery-scope.md` |
| Live HANDOFF | `/workspace/docs/STATE.md` |
| Luna product law | `/workspace/docs/LUNA-PRODUCT.md` |
| Agent ladder | `/workspace/docs/LUNA-AGENT.md` |
| Code: luna folder | `/workspace/src/colleague/lunaFolder.ts` |
| Execution audit log | `plan-audit-execution-log.md` |

*Build plan authored 29 November 2026; execution audit 29 November 2026 (four rounds). No repository changes.*