# Jarvis / Luna Projects — locked decisions (30 Nov 2026)

For current product intent and the demonstration rule, read [Luna’s product direction](../DIRECTION.md). Earlier shell and provider decisions record the design at the time. Use the release handoff to check implementation status.

**1 December 2026.** When someone says “delete this project”, Luna offers to archive the whole project. Confirming archives it. Restoring brings back the same project and its records.


**1 December 2026 · current product decision.** Luna is the product. Faultline is its integrated operational toolset. A project has one identity across its chats, sources, methods, tool runs, actions and reports. Choosing a method adds it to the current project. Keep record ownership and shared-line dependencies explicit when managing a project.


**Rowland:** *“Lock it in.”* Product law for build slices until he changes it. Rowland approved the full build on 1 December. The release gate applies to deployment.

## Core product

1. **Jarvis enhances Luna** — additive on live colleague, folders, Artifacts, acts, voice, keep-up, gateway; no second product, no rip-out.
2. **Luna = agentic control panel; Faultline = deck underneath** (tools, lines, method projects, papers).
3. **Voice + motion** — Jarvis founding loop; futuristic UI; figures from code only; confirms on writes.

## Drawer (Claude parity)

4. **Chats · Projects · Artifacts** (no Claude **Code**).
5. **Remove “workspace”** on-screen copy → **Projects**, **New project**, any **project title**.
6. **Recents** + **New chat** at foot; reference [Claude drawer parity](claude-drawer-parity-30-nov-2026.md).

## Freedom and customer

7. **Luna free by default** — no customer required to use Luna or create a project.
8. **Optional customer on the project only** — if provided, guard applies **inside that project**; project title still free text.
9. **All projects visible** in drawer (personal + client); optional client chip/filter.

## Project = own world

10. **Inside a project:** scoped chats, files/library, tool set, standing **project dashboard**, overview from dashboard, Faultline bind when saved.
11. **Project-scoped outputs** — HTML/PDF/slides made **in the project** stay on the project (`projectId`), not global ad-hoc Artifacts.
12. **Outside a project:** loose chats + **global Artifacts** only.
13. **Engagement loop** — tool set + dashboard primary; manual tools on the line; Luna infers dashboard from **tools actually used** + existing tool reports.
14. **Standing KPI watch** — at any time the person can say *track these KPIs* / *are we improving?*; Luna binds metrics to sources, **monitors** as files and tools update (keep-up), refreshes dashboard/overview from code; baseline vs latest always traceable. See [standing KPI tracking](standing-kpi-tracking-30-nov-2026.md).

## Historical questions from 30 November

- Q1 resolved on 1 December: full J0–J12 track.
- Q2 resolved on 1 December: Luna is the product.
- Q4–Q5 resolved for Line Recovery: use DMAIC and begin with Loss Engine.
- Q6–Q7 dashboard surface / overview format
- Project deletion resolved on 1 December: reversible archive of the whole project.

## Plan documents

| Doc | Role |
|---|---|
| [Jarvis build plan](system-build-plan.md) | Slices J0–J12 |
| [Audit execution log](plan-audit-execution-log.md) | Four audit rounds |
| [Jarvis project loop](project-loop-29-nov-2026.md) | Voice script |
| [Control panel architecture](control-panel-architecture-29-nov-2026.md) | Structure |
| [Star Trek UI](ui-star-trek-moments-29-nov-2026.md) | Motion |

*On repo `main` in `docs/`. Merge product law into `docs/DIRECTION.md` / `LUNA-PRODUCT.md` on J0 when Rowland go’s.*