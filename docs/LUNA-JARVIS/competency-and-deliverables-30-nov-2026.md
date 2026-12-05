# Luna Jarvis — competency bar, deliverables, and client week (30 Nov 2026)

**Rowland’s ask:** Confirm the target is **Claude / ChatGPT / Gemini agent level** — speak across days, populate from what was learned, build HTML and the rest without re-explaining. Broaden the picture; he is not the vocabulary designer — we are.

**Status:** product architecture in Context only. No code until written **go** per slice.

---

## 1. What you are asking for (in one sentence)

Luna should be a **standing colleague on a real manufacturing desk**: you give her information once, you **talk** to steer (“do this, do that”), she **remembers** the thread and the files, she **uses the app’s tools** when numbers must be true, and she **ships client-ready outputs** (HTML, reports, graphs, emails) that still match the source data when you open her **the next day**.

That is **rung 3–4** on our ladder (`docs/LUNA-AGENT.md`): agent plus pieces of Jarvis — not rung 2 “answer when asked, person does every step.”

---

## 2. How that differs from “just ChatGPT”

| Generic chat agent | Luna Jarvis (Faultline) |
|---|---|
| Builds HTML in the thread | Builds HTML **in the project**, tied to `projectId`, refreshes when records change |
| Figures may be invented | **Every number** from app code or named missing input |
| No factory truth | **Line, machines, studies, problems, papers** are the system of record |
| Forgets or re-uploads | **Linked files, keep-up, standing headlines**, conversation memory |
| One blob of context | **Two planes**: loose Luna work vs **project world** (goal, tools, dashboard) |
| Writes customer DB freely | **Confirm cards** on writes; never delete/archive without rules |

So: **same conversational freedom**, **stricter truth** — that is the moat and the acceptance bar.

---

## 3. Vocabulary — what “whatever” actually is

You do not need to name these on the floor. This is the **deliverable menu** the architect designs against.

### A. Intake (next week: “give me your information”)

| You say (examples) | What Luna holds | Where it lives |
|---|---|---|
| *Here’s their labour file* | Linked workbook / upload | Project **files** + keep-up |
| *Connect SharePoint / OneDrive* | Scheduled or on-device read | Data connections (X1+) |
| *This is the line / site* | Factory + line scope | Deck: areas, lines, machines |
| *Our goal is lower cost per pack* | Standing goal text | **Project** metadata + dashboard |
| Optional: *client is X* | Guard inside that project only | Optional customer on project |

### B. Work in the middle (you speak; she orchestrates)

| Class | Examples | Deck underneath |
|---|---|---|
| **Look** | “What does this file say about overtime?” | Workbook look, query, derive |
| **Tool run** | “Start capacity on Line 3” | Line capacity, VSM, loss count, SMED, 6M, … |
| **Capture** | “Time this stop” / photo on problem | Stops timed, problems, Line Talk |
| **Plan** | “What should we do first?” | `plan_job`, method sections, actions |
| **Compare** | “Does the walk match the spreadsheet?” | Observation vs linked data (standing) |
| **Act** (with confirm) | “Raise that as a problem” / “Attach this” | Write capabilities |

### C. Outputs (what you present to client and wider team)

| Output | Best for | Rules |
|---|---|---|
| **Project dashboard** | Living “where we are on the goal” | Auto from **tools actually used**; code-backed tiles |
| **Overview HTML** | Browser readout, intranet, quick send | Project-scoped; figures traceable |
| **PDF report** | Formal pack, attachment | Same readers as tool papers |
| **Slides (.pptx)** | Story, steering group | Factory Story pattern; check figures |
| **Charts** | Trend, Pareto, capacity, loss | Drawn by app from study data — never pasted from model |
| **Email draft** | Forward to team / client | Words from Luna; **numbers only if cited from a record** |
| **Meeting brief** | “What changed since Tuesday” | Keep-up + project chat summary |
| **Action list** | Who owes what by when | Problems / project Actions |
| **Combined line / package report** | Full factory evidence | Existing line package readers |

**Global Artifacts** stay for **ad-hoc** chat HTML only. **Client engagement** = **project outputs** (locked 30 Nov).

### D. Continuity (“I speak again tomorrow”)

| Expectation | Design response |
|---|---|
| Remembers the project and files | Project + folder + linked sources |
| Picks up mid-job | Job legs, `project_state`, conversation subjects |
| New file version | Keep-up news + “what changed” |
| “Build the HTML again” | Regenerate from **current** records, not stale chat |
| Voice | Same capabilities; device speech → send |

---

## 4. The client week story (archetype)

**Monday — intake**

- Create **Project** (title free; optional client).
- Connect or upload: labour, throughput, capacity sheet, loss log, org chart if useful.
- Luna **first look** in code (workbook reader): headlines, gaps named.

**Tuesday–Thursday — walk and prove**

- You and Luna agree **baseline cost per pack** (tools + files).
- She suggests **tool set**; you run on line or desk.
- Dashboard **fills itself** as tools complete.
- Mid-week voice: “Add SMED”, “Open the bottleneck chart”, “Put that in the pack”.

**Friday — present**

- One **overview HTML or PDF**: goal, baseline, interventions, figures, tools used, **verified or not yet**.
- Optional email draft for wider team.
- Everything **in the project** for next week’s “carry on”.

Acceptance for Jarvis slices should eventually **script this arc** with mocked gateway where needed — your cost-per-pack scenario is the first reference story.

---

## 5. Competency levels — how we will **prove** it (not claim it)

Aligned with `docs/LUNA-AGENT.md` and locked enhancement invariant:

| Level | What Rowland should feel | How we measure |
|---|---|---|
| **L0 Conversation** | Natural back-and-forth, voice | Existing colleague + real-model evals |
| **L1 Populate** | Attach file → sensible first look, no re-upload | Workbook acceptance scripts (no extra AI for figures) |
| **L2 Orchestrate** | One goal → multiple tools opened, person confirms writes | `luna-job.mjs` style jobs finished alone |
| **L3 Project ship** | “Build HTML from what we know” → project output matches data | New acceptance: project overview regen vs records |
| **L4 Standing** | File changes; she speaks first in project | G2 keep-up + project push (partial today) |

**Target for “go into business next week”:** solid **L1–L2** on real files + **L3** for one overview format once project shell exists — not full rung-4 overnight.

---

## 6. What we build (slices — reminder)

| Slice | Unlocks for client week |
|---|---|
| **J0** | Law in repo: two planes, project outputs, competency wording |
| **J1** | Drawer: Projects, New project, optional customer |
| **J2+** | Project home: files, goal, tool set |
| **J5–J7** | Dashboard auto-build, overview HTML/PDF |
| **Parallel** | Data connections, workbook keep-up (much live already) |

Loss Engine / T-75 is **adjacent** (pack cost from line recovery) — not required for first HTML overview but feeds the same goal.

---

## 7. Architect’s commitment

- **You:** goals, client relationship, floor truth, approvals.
- **Luna:** orchestration, memory, intake, consolidation, drafts, opening the right deck pages.
- **Faultline:** figures, records, papers, audit.
- **Us (build):** vocabulary above → slices, acceptance scripts, no half-merge that breaks live Luna.

Rowland does **not** need to enumerate every output type. New client-facing format = one reader + one acceptance + project scope.

---

## Related

- [Cost per pack scenario](scenario-cost-per-pack-30-nov-2026.md)
- [Locked decisions](locked-decisions-30-nov-2026.md)
- [Jarvis build plan](system-build-plan.md)