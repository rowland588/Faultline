# Standing KPI tracking — “Are we improving?” (30 Nov 2026)

**Rowland’s reiteration:** Information keeps arriving. He uses tools and goes back out. At **any time** he can say: *Are we improving?* or *Make sure this HTML tracks these KPIs as the data comes in.* Luna **connects, sets it up, monitors** — not a one-off static page.

**Status:** product law in Context. Build slices J5–J7 + standing/keep-up. No code until **go**.

---

## 1. What he means (one behaviour)

| Person says | Luna does (vision) |
|---|---|
| *Are we improving?* | Answers from **tracked KPIs** on the project: baseline vs **latest** code-read, trend direction, what changed since last look |
| *Make sure this is in tracking* / *Track these KPIs* | Binds named metrics to **sources** (files, line studies, workbook columns, tool records); adds them to **project standing watch** |
| (nothing — data updates) | **Keep-up** on linked files; **regenerates or refreshes** dashboard/overview tiles when material changes; may speak in project chat |
| *Build this HTML* then later *keep tracking* | HTML is **generated from readers**, not frozen chat text; KPI list drives what the reader pulls each time |

**Simple as that:** connect → track → monitor → answer on demand.

---

## 2. What a “KPI” is here

Not a model guess. Each tracked KPI is:

1. **Name** the person cares about (e.g. cost per pack, labour £/unit, bottleneck utilisation).
2. **Definition in code** — which reader, which rows/columns, which study, which formula.
3. **Baseline** captured when tracking starts (or project start).
4. **Latest** recomputed when sources change.
5. **Evidence** — file version, study id, line id — for audit and client pack.

Missing input → **named**, not invented (Faultline rule).

---

## 3. Architecture (additive on live Luna)

```
PROJECT
  ├── goal (e.g. lower cost per pack)
  ├── linked sources (files, line, studies)     ← G2 keep-up today
  ├── tracked_kpis[]                             ← NEW standing config
  │     ├── id, label, reader key, baseline snapshot
  │     └── last snapshot + changed_at
  ├── dashboard (tiles from KPIs + tools used)   ← auto refresh
  └── overview HTML/PDF (reader-driven regen)    ← not stale paste
```

**Today (partial):** file headlines, keep-up news, `project_state`, figure check, workbook looks.  
**Jarvis slice:** explicit **“track this”** from conversation → `tracked_kpis`; “improving?” → `compare_kpi` / standing briefing sentence on project home.

---

## 4. Rules (locked with enhancement invariant)

- Tracking **never** removes manual tools; new data can arrive via upload, link refresh, or tool run.
- Person can **add/remove** KPIs by voice; removing does not delete source data.
- **Improving** must say: which KPIs, baseline date/value, current value, direction, and **what data it rested on**.
- HTML built for client is either **regenerated** on open/export or shows **as-of** timestamp — never silently stale.
- Global Artifacts stay ad-hoc; **client engagement KPIs live on the project**.

---

## 5. Acceptance-shaped (when built)

1. Person: attach workbook + “track cost per pack from this sheet.”
2. KPI appears on project dashboard with baseline.
3. Upload new month / refresh link → keep-up fires → tile updates without “consolidate everything.”
4. Person: *Are we improving?* → answer matches dashboard figures.
5. Overview HTML export after update → same figures as dashboard.

Reference scenario: [cost per pack](scenario-cost-per-pack-30-nov-2026.md).

---

## 6. Build placement

| Slice | Delivers |
|---|---|
| J2 | Project home shows goal + file freshness |
| J5–J6 | Dashboard tiles from tools + KPI config |
| J7 | Overview regen from readers |
| G2/G4 (Luna ladder) | Keep-up + standing compare — extend with project KPI watch |

---

## Related

- [Competency & deliverables](competency-and-deliverables-30-nov-2026.md)
- [Locked decisions](locked-decisions-30-nov-2026.md)