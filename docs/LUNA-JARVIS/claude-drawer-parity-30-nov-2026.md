# Luna drawer — Claude Projects parity (30 Nov 2026)

**Rowland:** Love Claude’s sidebar — **simple**. Copy the **Projects** pattern; **remove “workspace”** copy from Luna’s drawer (“Workspaces”, “New workspace”, “Move to workspace”). **Do not** copy Claude’s **Code** row. Jarvis **enhances** live Luna; this is **presentation + words + hierarchy**, not a second product.

**Reference:** [Claude sidebar (photo)](/cursor/stores/bc-040509a1-bab0-4f84-95d4-90df412143f2/media/claude-sidebar-reference-30-nov-2026.jpg)

## Claude flow (what we copy)

| Claude | Behaviour |
|---|---|
| **Chats** | Top nav; global chat list entry |
| **Projects** | Top nav; opens project list / project home |
| **Code** | **Not copied** |
| **Artifacts** | Top nav; saved outputs (Claude); Luna keeps **ad-hoc HTML** only |
| **Projects** (section) | Named projects under heading “Projects” (e.g. “LinkedIn social media drive”) |
| **Recents** | Recent **chats** with titles; current chat highlighted |
| **+ New chat** | Primary at foot (Luna already has this shape) |
| **New project** | (Claude projects screen) name a project; scoped chats/files inside |

## Luna mapping (target drawer)

| Claude | Luna (on screen) | Notes |
|---|---|---|
| Chats | **Chats** | Unchanged |
| Projects | **Projects** | **Engagements** (tool set, dashboard, bind to Faultline when saved) — **not** Faultline `#/projects` menu |
| — | **Library** | Luna-specific; stays (files in scope) — optional fold under project, not top Clones |
| Artifacts | **Artifacts** | Ad-hoc only; **not** engagement dashboard |
| Schedules | **Schedules** | Luna act; thin row or fold — not in Claude |
| — | **Back to Faultline** | Escape to factory deck — not in Claude |
| Projects list | **Projects** section | Flat list for **customer in hand** (client guard); no “workspace” heading |
| Recents | **Recents** | Recent chats (in or out of a project) |
| New chat | **New chat** | Foot |
| New project | **New project** | Name the project — simple, like Claude |

## What we remove from UI copy

- “Workspaces”, “New workspace”, “Move to workspace”, “No workspace”, “‹ Workspaces”
- Replace with: **Project**, **New project**, **Move to project**, **No project**

## Freedom first — Luna not tied to customer (Rowland 30 Nov)

**Feeling to fix:** Luna must not feel like “you are always in a customer”. **Default = free Luna** (like Claude): chats, Artifacts, voice, your stuff.

**Customer in hand** is only for **Faultline factory truth** and **that client’s linked files** — a **guard**, not the whole Luna personality.

| Mode | Luna experience | Customer |
|---|---|---|
| **Free Luna** (default) | All **your** projects and chats visible; no customer required to open Luna | None, or ignored for listing |
| **Personal project** | **New project**, any name, **no client stamp** — training, sandbox, demos, internal | `facts.client` empty |
| **Client project** | Same shape; **optional customer name on the project** when you provide it | Client lives **inside the project**, not on Luna globally; guard applies only when a client is set |
| **Working on site** | You **choose** customer when you need factory/linked data — chip in bar, not a cage on empty Luna | Opt-in scope switch |

**Projects list (Claude-like):** **all your projects** (personal + every client), optional **client chip** on each row — **not** “list disappears when you switch customer”. Filter chip **by client** optional, never mandatory.

**Data safety (unchanged law):** Opening a **client-stamped** project or reading factory/linked data **still** refuses the wrong customer’s records — freedom is **UI and listing**, not leaking Acme into Brook Dairy.

**Decided (Rowland 30 Nov):** Customer is **optional on the project**. Provide a customer name when founding (or later) if you want client data, lines, and Faultline bind; leave blank for personal work. Not a global Luna tie-in.

Retired for UX: customer-in-hand **filters the whole drawer** or **blocks** New project.

## Project names (Rowland 30 Nov)

Like Claude: **any name the person chooses** — no template (“client name only”), no forced line name, no validator beyond length. Examples: *Line 7 loss week*, *Müller Q1 recovery*, *LinkedIn social media drive* (same pattern as Claude’s own Projects).

**Customer guard** still applies: a project **belongs to** the customer in hand when created; switching customer shows **that** customer’s project list. The **title** is free text.

Retired: “workspace = client name” as a **naming** rule. Client is **scope**, not the project title.

## Project = engagement (Jarvis)

Inside a **Project** (Claude-shaped) — **its own world**:

| Inside the project | Yes / role |
|---|---|
| **Chats** | Project-scoped only (record + Recents when project open) |
| **Files** | Project library (uploads, connectors moved in) |
| **Tool set** | Composed at founding; manual tools on the line |
| **Dashboard + overview** | Standing engagement home (code-backed, not model figures) |
| **Project outputs** | HTML/PDF/slides made **while in this project** live **here** — same machinery as Artifacts, scoped by `projectId`, **not** mixed into global ad-hoc Artifacts |
| **Optional customer** | On project only |
| Faultline bind | When saved / line work |

**Global (outside any project):** loose chats, **global Artifacts**, no tool-set dashboard loop.

Rowland 30 Nov: not “no artifacts in a project” — **no dependency on global Artifacts for the engagement story**; the project still has **its own** outputs surface (large world).

## Enhancement invariant

Ship J2 drawer words **without** breaking: Artifacts first, isolation, `luna-projects.mjs`, `data-luna-new-project` → migrate to `data-luna-new-project` = New project button id.

## Repo law before live

Update `docs/LUNA-PRODUCT.md` §3 (workspace → **Projects on screen**), `docs/PAGES.md`, `inventory.mjs` — **J0** commit, can precede code.

Cross-ref: [Jarvis build plan](system-build-plan.md) slice **J2**.

*Plan only until go.*