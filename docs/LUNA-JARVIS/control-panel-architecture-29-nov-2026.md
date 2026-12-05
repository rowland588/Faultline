# Luna control panel — architecture notes (29 Nov 2026)

**Status:** product design only. **No repo law, no code, no go** until Rowland approves slices. Goal: capture Rowland’s vision without the **half‑merge** that would break Faultline.

## 1. One face, one deck (unchanged)

Luna is the **agentic LLM control panel**. Faultline is the **deck underneath** (tools, lines, method projects, registers, papers). Luna **governs**; she does not replace manual tools or code‑worked figures.

## 2. Two planes: independent Luna vs workspace → project

**Correction (29 Nov, Rowland):** Chat, files, and Artifacts run **independently** at the Luna level (like separate Claude conversations / side work). They are **not** the same bucket as engagement delivery.

```
LUNA (control panel) — independent lanes
  ├── Chats not in a workspace (only their own messages, uploads, threads)
  ├── Chats in a workspace but not in a project (workspace-scoped only)
  └── Artifacts — HTML saved from **ad-hoc** chats (dashboards, one-off reports)

WORKSPACE (named container under customer)
  └── PROJECT(S) — where the **new system** runs
        ├── project chats (scoped to this project only)
        ├── project files (stay here; not the global Artifacts drawer)
        ├── tool set + manual tool runs on the line (Faultline deck)
        ├── project dashboard (auto-built, code-backed — **not** Artifacts)
        └── link → Faultline method record on line(s) when saved
```

**Inside a project you do not use Artifacts** for the engagement story. Tools produce records and papers; Luna **consolidates into the project dashboard**. Files the person adds or Luna produces for that engagement **live in the project and its chats**.

**Three words still must not collapse in the database:**

| Word | Meaning |
|---|---|
| **Luna workspace** | Folder that **contains projects** (+ optional workspace-only chats) |
| **Project** (in Luna UI) | Engagement unit inside a workspace — tools, dashboard, project chats/files |
| **Faultline project** | Method engine on the line (`#/project/:id`) — bound when “save” creates the engagement |
| **Factory line** | DB `workspaces` — never labelled “workspace” on Luna’s screen |

**Today:** `lunaFolder` is flat (chats + library), Artifacts is global HTML, Faultline projects have no parent workspace. **Future slice:** workspace **contains** projects; bind Luna project ↔ Faultline project — **additive**.

**Factory line** (DB `workspaces`) remains the line; see table above.

### What is a workspace, compared to Claude?

**Claude Projects** are a **place**: their own chats, files, and context; nothing leaks from another project; casual chats can stay outside any project.

| Claude | Luna (vision) |
|---|---|
| Chat with no project | Luna chat (independent) |
| **Project** | **Project** — engagement place: chats, files, tool set, dashboard, Faultline method on the line |
| (no named parent folder in consumer Claude) | **Workspace** — named for the **client** (e.g. “Müller Baking”); holds **several projects** for that client only |

**Decided (29 Nov, Rowland):** **Workspace = client name.** You can have **multiple projects** in one workspace, all for the **same client**. Each **project** is the Claude-shaped place: everything **locked into that project** (chats, files, tool set, dashboard, line engagement). Nothing from another project or another client’s workspace leaks in. Customer guard = workspace boundary.

So: **Workspace** (client shelf) → **Project** (where you work) → tools + dashboard on the line underneath.

**Live app today** (`docs/LUNA-PRODUCT.md`): “workspace” is still a **flat data folder** (chats + library), not a parent of projects. The hierarchy above is **being built**, not shipped.

## 3. How Luna gets a tool (not “tools inside chat”)

Tools are **opened, not inlined**. Patterns already in code/docs:

| Person says (examples) | Luna does | Person still does |
|---|---|---|
| *“Take a picture”* / attaches photo | Keeps blob in conversation; may `raise_problem` or `add_photo_to_problem` on confirm | Camera is **the device** (`tool_intel`: camera is the person’s) |
| *“Open this on the problem”* | Confirm card → write capability | **Mark up** on problem sheet (`show_work` → real Problems UI) |
| *“Start loss count”* / *“Open 6M”* | `start_study` / `open_page` → **work pane** shows the real tool page | Floor capture, taps, timings |
| *“Add SMED to my set”* | Conversation composes tool set metadata; links records when saved | Runs SMED on the line later |
| *“Show me the line report”* | `make_report` / open with `?save=1` | Read PDF; figures from code |

**Design rule:** every tool route ends on the **same Manual surface** the gate already proves. Luna’s UI **animates the pull** (library → your tool set) and **opens the card**; chat never becomes the tool.

**Camera / evidence (Rowland 29 Nov):**

1. Utterance or attach → image in conversation scope.
2. Luna names what it can be used for (problem evidence, visit, brief read, etc.).
3. On confirm, capability attaches to the **right record** (problem media, journey step, etc.).
4. **Handover:** work pane opens **mark‑up / evidence** UI (Problems register pattern), not a fake canvas in chat.

## 4. Automatic consolidation (do not wait to be asked)

Rowland: Luna should **not** need *“consolidate and analyse everything”* — that is **standing** intelligence.

| Layer | Exists today (partial) | Engagement dashboard (vision) |
|---|---|---|
| Linked files | G2 keep‑up, G3 `filesKnown`, headlines | Workspace panel: file freshness + headlines |
| Customer / line picture | G3b `picture`, Today briefing lines | Engagement scope summary |
| Tool runs | `project_state`, line bundle readers, studies in project | **Auto project dashboard** (project home — **not** the Artifacts drawer) |
| Observation vs data | `derive`, workbook looks, narration cards | Standing compare: visit/stop narrative vs linked data (evidence apart) |
| Reports | Papers build on tool completion | Dashboard **regenerates** when records change (tracking optional) |

**Project dashboard** is its own surface inside the project (structured readers, no model figures). **Artifacts** stay for **independent** Luna output only. Luna **pushes** updates in **project chat** when material changes, without being asked to consolidate.

## 5. Founding conversation (UI behaviour)

When the person says *start a project / workspace*:

1. Name, client, audience, report intent — chat.
2. Tool pick — catalogue; **visible motion** into “Your tool set”.
3. Save — creates engagement binding (folder + faultline project when go’d).
4. **Dashboard appears immediately** (even if sparse): placeholders for tools not yet run, links to open each tool on the line.
5. Person leaves Luna for the line; dashboard **fills in** as code‑worked results land.

## 6. What a half job would break (do not do)

- Renaming DB `workspaces` or calling a line a “Luna workspace”.
- Replacing `#/project` method tabs with chat‑only configuration.
- Inventing figures on the dashboard or in consolidation copy.
- Skipping confirm cards on writes (photos, problems, project create).
- Merging Luna folder isolation with project scope without customer guard tests.
- Hiding Factory before work pane parity for every tool in the default set.

## 7. Suggested build order (when Rowland says go)

1. **Engagement binding** — metadata linking `lunaFolder` ↔ `project` + tool set (read‑only dashboard v0).
2. **Tool set UI** — founding conversation + animation; capabilities only persist on save.
3. **Camera → evidence** — one blessed path: utterance → attach → confirm → `show_work` markup.
4. **Standing project dashboard** — auto‑build from `project_state` + line readers inside the project; Artifacts unchanged for ad‑hoc Luna.
5. **Observation vs data** — scoped narration using existing look/workbook guards (Loss Engine / visit as first proofs).

Cross‑refs: [Luna product vision 28–29 Nov](one-product-vision-28-nov-2026.md), repo `docs/LUNA-PRODUCT.md` §3 and §5, `docs/WORKSPACES.md`, [line recovery + Loss Engine scope](/cursor/stores/bc-040509a1-bab0-4f84-95d4-90df412143f2/docs/loss-engine-via-line-recovery-scope.md).

*Coordinator capture for T‑76. Not in `docs/DIRECTION.md` until Rowland orders repo law update.*