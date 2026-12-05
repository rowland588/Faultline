# Luna Jarvis — release handoff (1 December 2026)

For current product intent and the demonstration rule, read [Luna’s product direction](DIRECTION.md). Earlier shell and provider decisions record the design at the time. Use the release handoff to check implementation status.

Rowland has authorised J0–J12. Every Line Recovery starts with Loss Engine. Follow PR #94 and its release verification for shipping status.

When someone says “delete this project”, Luna offers to archive the whole project. Confirming archives it. Restoring brings back the same project and its records.


**1 December 2026 · current product decision.** Luna is the product. Faultline is its integrated operational toolset. A project has one identity across its chats, sources, methods, tool runs, actions and reports. Choosing a method adds it to the current project. Keep record ownership and shared-line dependencies explicit when managing a project.


**Rowland:** continue Jarvis / Projects work from here. **Read this page first**, then the locked decisions.

## Pickup order

1. **`AGENTS.md`** — ten mistakes, git, gate.
2. **`CLAUDE.md`** — repo law (read whole before code).
3. **`docs/STATE.md`** — current release status at the top.
4. **`docs/LUNA-PRODUCT.md`** — **live** Luna shell today (still says **Workspaces**).
5. **`docs/LUNA-AGENT.md`** — ladder G1–G7; measure jobs finished alone.
6. **This folder:** `docs/LUNA-JARVIS/` — vision **locked**, **not shipped**.

## Production baseline and design decision on 30 November

| | On `main` on 30 November | Authorised target |
|---|---|---|
| Luna folders | Flat **`lunaFolder`**, drawer **Workspaces** / New workspace | **Projects** (Claude parity), optional customer **on project only** |
| Engagement | Faultline `#/projects` methods; no Luna project record | **Project = own world**: chats, files, tool set, dashboard, KPI watch |
| Outputs | **Artifacts** (global HTML) + live dashboard tracking | **Project-scoped** HTML/PDF; global Artifacts only for ad-hoc |
| Intelligence | Rung 2–3: capabilities, keep-up, jobs, workbook looks | Jarvis loop, standing **“Are we improving?”**, auto dashboard from tools used |

**Enhancement invariant:** Jarvis **extends** live Luna. No rip-out. Existing acceptance must pass unless a slice explicitly extends it.

## Locked product law (Rowland 30 Nov)

Full text: [`LUNA-JARVIS/locked-decisions-30-nov-2026.md`](LUNA-JARVIS/locked-decisions-30-nov-2026.md).

Summary:

- Luna = agentic control panel; Faultline = deck (tools, lines, papers).
- Drawer: **Chats · Projects · Artifacts** (no Code); drop “workspace” on screen.
- Luna free without a customer; optional customer only on a project.
- Voice founding loop; figures from code only; confirms on writes.
- **Standing KPI watch:** *track these KPIs* / *are we improving?* — baseline, monitor, refresh dashboard/HTML as data arrives.

## Reference stories (Rowland’s words)

| Doc | Use |
|---|---|
| [`scenario-cost-per-pack-30-nov-2026.md`](LUNA-JARVIS/scenario-cost-per-pack-30-nov-2026.md) | Client week: goal → data → tools → proof pack |
| [`competency-and-deliverables-30-nov-2026.md`](LUNA-JARVIS/competency-and-deliverables-30-nov-2026.md) | Claude-agent bar + deliverable menu |
| [`standing-kpi-tracking-30-nov-2026.md`](LUNA-JARVIS/standing-kpi-tracking-30-nov-2026.md) | Monitor while information keeps landing |

## Build plan and audit

| Doc | Use |
|---|---|
| [`system-build-plan.md`](LUNA-JARVIS/system-build-plan.md) | Slices **J0–J12**; open questions Q1–Q12 |
| [`plan-audit-execution-log.md`](LUNA-JARVIS/plan-audit-execution-log.md) | Four audit rounds, 32 findings |
| [`claude-drawer-parity-30-nov-2026.md`](LUNA-JARVIS/claude-drawer-parity-30-nov-2026.md) | Drawer UX law |
| [`project-loop-29-nov-2026.md`](LUNA-JARVIS/project-loop-29-nov-2026.md) | Voice founding script |
| [`control-panel-architecture-29-nov-2026.md`](LUNA-JARVIS/control-panel-architecture-29-nov-2026.md) | Two planes (partially superseded by locked Projects law) |
| [`ui-star-trek-moments-29-nov-2026.md`](LUNA-JARVIS/ui-star-trek-moments-29-nov-2026.md) | Motion — presentation only |

## Go rule

The 1 December authorisation covers all slices. Release after the acceptance flows pass and verify the deployed revision.

## Open decisions (need Rowland)

From build plan: **Q1** first slice scope, **Q2** branding, **Q4–Q5** default method / T-75, **Q6–Q7** dashboard surface, **Q9–Q12** archive, routing. Do not guess.

## Adjacent live work (not Jarvis)

- **Loss Engine v3** on line Performance (`10652f7c`); Luna attach **PR #92** branch.
- **T-75** — adapt line recovery for Loss Engine pack (queued in Project tracker; scope in Context `loss-engine-via-line-recovery-scope.md`).

## Done means live

Gate green → merge `main` → Vercel READY. Say **on a branch, not live** when true.

*Copied from Cursor Project Context 30 Nov 2026. Same content also lives in agent store for this Project.*