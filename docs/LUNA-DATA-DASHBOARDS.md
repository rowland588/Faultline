# Luna dashboards from the business’s own files

## Reporting dates on weekly uploads · 22 December 2026

When the saved sheet contains multiple date columns, ask for a complete, uniquely named reporting column per source and sheet on update. Check both editions against the choice, even when replacing all history. Never assume the first date wins. The saved choice determines which days are checked for coverage. It does not edit any original query or change a chart's grouping.

## Shift coverage · 22 December 2026

For manual corrections and cumulative replacements, compare distinct production groups on each recorded date. Compare each combination of distinct complete Shift, Shift Code, Shift ID, Shift Name and Shift Number columns by heading. A Shift column can coexist with an independent roster ID. For example, if East recorded N with ID 2, a correction containing only N with ID 1 on that line and day needs checking even if another line still reports ID 2. This checks recorded coverage without deciding which column defines a shift for analysis. Duration fields such as Shift minutes do not identify shifts. Totals and row counts alone cannot show that every line reported both shifts.

## Previously complete weekly sums · 22 December 2026

For Correct a week, compare the physical columns used in sums with the edition being corrected. Where every row had a numeric posting, new blanks stop the batch. A numeric zero, including a cached formula result of zero, counts as a posting. A blank can produce the same total with one fewer observation. Existing sparse columns, standalone counts, appended periods and cumulative replacements keep their own coverage rules. The guard cannot establish why an entry was left blank.

## Partial totals from Excel · 22 December 2026

For each physical column being summed, compare Excel error counts and counts of formulas with no result saved in the workbook against the existing numeric source. An increase in either stops the manual batch before publication. A valid cached result is read as saved. Luna does not evaluate the formula. Counts and other columns remain separate. Equal error counts do not prove equal coverage or correct formulas. A cached zero is a result.

## Weekly numbers · 22 December 2026

Manual Excel updates check the sum columns used on the selected source and sheet, including mixed Excel percentage styles below the normal column threshold. The first appearance of unconverted text in a numeric sum also stops the batch. Check the named export. Counts, separate sources and unrelated columns are independent. This does not establish that two identically formatted numbers share a business definition. Older profiles lack the mixed format flag.

## Reporting dates · 22 December 2026

When adding weeks or correcting a dated delivery, keep the date heading on each dashboard sheet. Reordering sheets and columns or changing case and spacing is fine. A different heading can change the meaning of the measure even if the same days and lines are present. Check the export before proceeding. The heading check cannot detect a change of definition behind an unchanged label.

## Coverage under production headings · 22 December 2026

A correction can retain every date and still omit a line on one day. Use the same site and line headings as the operations review when checking complete recorded combinations. Prefer a literal site column when present. Each distinct line heading with data on every row is a separate key. If a production line feeds two packing lines, check both pairings for each recorded day. This check requires one complete date column and cannot prove completeness for ambiguous headings, unrecorded events or omitted individual rows in a retained group.

## Linked changes while the response is pending · 20 December 2026

Keep the original workbook identity across the request and the new register write. A moved, unavailable or replaced source invalidates that response even if another file uses the same URL. Each quiet reading has its own workbook storage key so a rejected file cannot overwrite a same-name edition of the same size and timestamp. An explicit retry after access returns may record the new reading. Keep the customer’s original baseline.

## Source access during a correction · 20 December 2026

The original workbook remains part of the access check through the final write, even when all its periods are replaced. Recheck retained spreadsheet registrations and the chat's existing weekly attachments. A change of scope or loss of access stops the update. Reopen the dashboard and retry once the original source is available. Previously approved customer copies remain fixed.

## Weekly corrections as one batch · 20 December 2026

Check each proposed workbook against the current conversation, calculate the complete dashboard and any pinned view, then commit all the workbook notes and the edition together. A missing measure in the second file must leave the selected source, prior files, figures and edition history unchanged. The weekly dashboard test compares the saved records as well as the displayed totals.

## Fixed customer copies · 14 December 2026

Prepare meeting uses the displayed slice. The customer preview states coverage limits without showing filter values. Approval to present is separate from approval to keep a copy. Each saved copy has its own artifact and report ID, source IDs and parent dashboard revision timestamp. A copy carries neither live query bindings nor private text. It never refreshes in place. New corrections change the dashboard and need another approval for another copy. Rehearse with scripts/acceptance/luna-operations-review.mjs. A downloaded file is independent of the workspace and cannot be recalled remotely.

The [dashboard system architecture](LUNA-BOARD-ARCHITECTURE.md) covers the end-to-end journey, custom pages, multimedia, decision quality and release gates.

## How a dashboard grows

A weekly operations review opens on its decision. The overview shows a reconciled shortfall when the production and planning measures match, representative KPIs and the leading chart. Select a topic for its charts, measures and contributing cells. Full analysis exposes every panel. Sources records where the results came from. The same navigation works in downloaded HTML on a phone, with a keyboard or offline.

New weekly editions update the existing measures. A new source contributes views according to the measures actually bound to the dashboard. Two files describing good units and planned units can share Production. A specific downtime measure adds Downtime. An unfamiliar measure keeps its source sheet label. Grouping is presentation only. It never joins facts, changes denominators or establishes causes.

While the dashboard is open, say “Add a filter for Shift”, “Filter Shift to Nights”, “Filter Pressure between 2 and 5”, or “Remove the Shift filter”. Open a KPI card and say “Filter Shift to Nights on this chart” to change just its bound result. Luna checks a dashboard-wide field on every bound source before saving. An incompatible sheet leaves the previous dashboard available and is named in the reply. The filter applies on refresh, on later deliveries and when asking from a dashboard-bound result. For other layouts or wording, verify before claiming support. A downloaded HTML snapshot supports exploration of the saved figures. Refreshing workbooks and changing query filters use the saved dashboard in Luna.


**Architecture and delivery plan · 11 December 2026.** This is the target design. The baseline below describes the code inspected at `ee11aedf`. Each release must earn its own acceptance evidence.

## The experience to build

Rowland walks into a factory with no SharePoint. The production manager gives him three workbooks and says, “I need to know where we missed plan and what to look at on Monday.” Rowland drops the files into Luna and asks that question. Luna inspects them, does the arithmetic, and opens a dashboard in the conversation. A line manager can follow the largest shortfall to the shifts and source entries behind it. Next Friday, Rowland can drop the next delivery onto that same dashboard. Its address and the manager’s saved view survive the update.

The same files can answer a different brief. “Give finance a view of labour cost against output” calls for cost, volume, rate, variance and comparability of periods where the files support them. With only a skills matrix, a useful dashboard might instead map training coverage by role and highlight gaps against an explicit requirement. If there is no requirement recorded, show the distribution of recorded skills and say what would be needed to identify a gap. A dashboard can begin with a single useful relationship. There is no mandatory manufacturing column or universal KPI list.

The first screen answers the decision in the user’s words. The user can speak a follow-up, select a mark, change a range or inspect the calculation. Sources and update controls live inside the artifact. Preserve the single Luna entry point and avoid a data-modelling setup wizard.

## Current foundations and gaps

| Path inspected | Existing capability | Engineering implication |
| --- | --- | --- |
| `src/lib/workbook/`, `src/capabilities/data.ts` | Browser workbook reader, layout and purpose analysis, typed queries and access-scoped source resolution | Keep large manual uploads on-device when required. Reuse the same calculation implementation for preview, follow-up and refresh. |
| `src/colleague/visualWork.ts`, `src/lib/data/reportHtml.ts` | Builds a saved artifact from conversation results, reports and charts. HTML snapshots contain their own visuals. | Preserve user-requested content and include scalar and table evidence from every relevant file. Separate a portable snapshot from the authenticated interactive dashboard. |
| `src/colleague/dashboardTracking.ts`, `dashboardView.ts` | Stores several source/query bindings, tracks linked revisions and can recalculate a filtered view. Period and line eligibility is inferred largely from how queries are grouped. | A period or line supported by one panel can be misleading on another. Bind filter meaning per metric and show its actual coverage. |
| `src/colleague/htmlArtifacts.ts`, `projectDashboardWatch.ts` | Stable artifact, saved metrics and project comparisons. At baseline the preview selects from the first result. | Give metrics durable IDs independent of label, file name and display order. Read every referenced source. |
| `scripts/acceptance/luna-live-dashboard.mjs` | Synthetic browser journey exercises tracking and linked-file revisions. | Add separate proofs for independent manual batches, cross-file grain, corrections, interrupted publication and business-specific briefs. |

The current linked-workbook refresh checks the remote file while the dashboard is in use. An unattended refresh schedule and an available device holding local data are different operating conditions. Teach the UI to say which condition applies.

## Architecture

```mermaid
flowchart TD
  A[Upload files or open an authorised connection] --> B[Identify source, version, availability and owner]
  B --> C[Inspect sheets, regions, entries and grain]
  D[Spoken or typed brief] --> E[Design a dashboard for this decision]
  C --> E
  E --> F[Validate measures, joins, filters and permissions]
  F --> G[Run exact queries against a set of source versions]
  G --> H[Publish an edition to the same artifact]
  H --> I[Overview, analysis and source drill-through]
  I --> D
  J[Weekly batch or changed remote file] --> B
```

**1. Source and revision ledger.** A source has a stable identity inside one customer/workspace. An edition records origin, content fingerprint, effective data coverage, arrival time, profile version and availability. Record whether bytes are on this device, retrievable from an authorised connector, or stored with permission. A workbook can contain multiple data regions with different dates and grains. A matching filename suggests a destination within that dashboard. It cannot establish ownership or equivalence. Source revocation applies on refresh and drill-through as well as initial read.

**2. Workbook interpretation.** Reuse the workbook engine to inspect sampling across sheets plus deterministic full-column checks where needed. Establish what a row or matrix cell represents, the actual header area, units, date system, shift boundaries, subtotal rows, formulas with missing cached results and available dimensions. Persist explicit user corrections with the source family. Preserve unknowns. Identify candidate relationships with evidence. A one-row-per-shift plan and thousands of event records can support separate figures even if the only common dimension is week. Dates in an August calendar can be headings; they need not be renamed into a standard column at upload.

**3. Dashboard design and execution.** The model interprets the brief and proposes a typed, versioned dashboard specification. It can choose different measures, comparisons, panels, layout, narrative and drill paths every time. The specification describes the requested view; each workbook retains its native structure. Code validates source and field references, filter coverage, units, aggregation rules, row grain and supported operations before executing queries. Insights carry result IDs and the editions used. Business data and workbook text are inputs, never instructions to issue commands or read another customer.

**4. Calculations and cross-file analysis.** For each metric store quantity, unit, numerator/denominator where applicable, aggregation, effective dates and grain. Recompute percentages from their components. Treat inventory snapshots, counts, distinct items, costs and rates according to their meaning. Aggregate each side to a proven common grain before a comparison. Verify uniqueness, unmatched keys and coverage; expose material exclusions. A line-level plan cannot become a shift target without an allocation rule. Different currency, fiscal periods, timezones or line aliases require a supported conversion or mapping. Until resolved, show the valid measures independently and ask one plain question only if needed for the requested comparison.

**5. Publish and retain history.** Build a candidate edition against one manifest of exact input versions. Recheck permission and the current edition before committing the manifest, calculated results and display together. Use a unique workspace/source fingerprint and an update ID to make retries idempotent. Concurrent updates rebase or ask the user to review the conflict. Keep the known-good edition on failure, with the specific source and reason. Support reopening or restoring an earlier edition subject to retention and access rules. Revoked access must not be bypassed by a cached artifact. An explicitly downloaded snapshot has the disclosure boundary of an exported document.

**6. Render and converse.** Use trusted responsive components with a constrained layout grammar. Available views include trends, ranked contributions, heatmaps, distributions, paired actual/target series, annotated comparisons and detail tables. Select based on the question and evidence. A mobile overview leads with the finding, unit, period and largest relevant change; a desktop view can compare panels side by side. Shared filters and the spoken conversation use the same state. “Only night shift” updates the supported analysis and names panels outside its scope. “Why?” opens supporting rows or gives a testable hypothesis. Colour has a text equivalent, exact values are keyboard-accessible and animation respects reduced motion.

## Stored contracts and boundaries

| Record | Essential fields and relationships | Storage decision |
| --- | --- | --- |
| Source family | Owner/workspace, durable source ID, display name, permitted access path | Extend the existing source register. Keep names editable and identities stable. An unfiled chat stays private to its existing scope. |
| Source edition | Family ID, edition ID, content digest, remote version if supplied, partitions covered, schema fingerprint, superseded edition, device availability | Use the existing workbook store for raw local data. Persist only permitted metadata for device-only workbooks. Cloud-backed sources use the existing authorised connector. |
| Dashboard specification | Artifact ID, spec version, user brief, audience, measure IDs, field bindings, join contracts, filters, sections and drill targets | Version the existing dashboard recipe. Adapt a legacy query binding into a single-source measure on read. Preserve the original recipe through migration. |
| Refresh run | Run ID, base artifact edition, exact input manifest, mode per source, status and error by source | Stage independently of the published view. Retry with the same idempotency key. Promote using a compare-and-swap on the base edition. |
| Published edition | Stable artifact ID, edition ID, input manifest, effective filters, computed results, coverage, findings with evidence, rendered snapshot | The artifact points at one complete edition. Old editions remain identifiable even when policy expires their data. Show unavailable evidence explicitly. |

The client handles file selection, workbook workers, device availability and conversational feedback. The existing authorised backend handles connector credentials, any future scheduled work and cloud-backed publication. Authentication and customer scoping happen before reading or sending any data to a model. The model receives the brief, permitted schema summaries and bounded result evidence needed for design or narration. It cannot write queries directly to customer databases or introduce arbitrary HTML or scripts. Large-file ingestion and aggregation run incrementally; an interrupted browser must leave the previous published edition readable. Never assume a closed browser can read a local Excel file on a schedule.

### What the user sees on Friday

1. Open the dashboard from chat or Artifacts and drop the files, or say “Update the Monday review” and choose them from the device picker.
2. Luna identifies the intended dashboard, scopes candidates to its sources and reads the batch. An immediate progress line names the file currently being read; the prior edition stays usable.
3. For an ambiguous delivery, ask in plain language, for example “Does Labour June replace the June figures you gave me, or contain additional shifts?” A single reply in chat or by voice resolves that file. The other files keep their provisional matches.
4. Publish to the existing dashboard, preserving the saved layout and filters. Give one result in everyday terms, for example “Week 24 is in. Attainment rose to 88.3%. Labour still runs through week 23.” Show that message only when its facts are supported.
5. A later request such as “Swap units for cost and keep this view for finance” creates an explicit view or revision as requested. Other weekly updates keep that design unless its inputs become unavailable.

## Weekly files without a connector

Give the dashboard one visible action, **Update files**, and accept the same delivery through chat. The user may select multiple files at once. Present a compact preview of meaningful changes, for example “Production adds week 24. Downtime corrects week 23. Labour already matches.” Ask about the one ambiguous file and commit the batch together after its scope is clear. A user may explicitly choose a partial release; that edition must show each source’s coverage.

| Delivery | Rule | Observable result |
| --- | --- | --- |
| Same content, including a renamed repeat | Match content within the authorised source family. | No new totals or duplicate edition. |
| New non-overlapping period | Append to the family only after checking effective coverage and grain. | Prior periods remain selectable. |
| Cumulative export or a corrected week | Replace the covered edition or partition after validating completeness and the scope of replacement. | Recalculate affected history. A corrected value appears once. |
| Overlap with ambiguous row identity | Compare stable event keys if the source supplies them. Otherwise ask whether the file replaces a period or represents different events. | Keep the previous edition available until resolved. Repeated legitimate events survive. |
| Partial or structurally changed file | Recheck required fields and retained user mappings. Reuse stable keys when verified. | A missing denominator makes the rate unavailable. No fabricated zero. |
| Local-only file from another device | Identify the missing edition and allow reattachment or an authorised durable connection. | Clarify what is cached and what can be recalculated. |

A delivery can mix manual and connected sources. Report data-through dates per source and a common comparison window. Last checked, last changed and latest business date are separate facts. Connector errors, expired permissions, throttling and offline devices must never convert old numbers into a “fresh” result.

## Dashboard pages and the analysis standard

- **Overview.** Lead with the user’s decision, the material change and its reference period. Distinguish missed target from period-on-period movement. Show target only when the data or an authorised user supplied it.
- **Analysis.** Drill from a change to its contributing periods, lines, shifts or products when the data supports that decomposition. Show absolute impact alongside rate, denominator and coverage. State the highest-value next investigation as a question and indicate what evidence would answer it. A correlation across files does not establish cause.
- **Sources and updates.** Display contributing files, periods, connection or manual-update status, and any outstanding ambiguity. From a figure, open its exact calculation, filters, source edition, sheet and contributing records within the user’s permissions. This detail stays out of the opening conversation.
- **Sharing.** An authenticated live link follows the artifact identity and rechecks access. A dated HTML export freezes the selected view and exposes only the permitted information selected for export. Label each explicitly.

## Implementation sequence and release gates

| Increment | Build and integration point | Evidence required to release |
| --- | --- | --- |
| 1. Multi-source result coverage | Extend visual work, artifact metrics and HTML rendering. Retain every relevant result of the selected request including scalar-only outputs. Preserve the authored report title; trace figures to evidence. | Two unrelated workbooks in one request, scalar plus chart, limited result, empty selection, unrelated earlier chat result excluded, desktop and narrow screen. |
| 2. Weekly source management | Introduce a versioned source ledger, coverage partitions and batch manifest. Add Update files to the existing artifact and chat. Extend workbook queries across the selected partitions. | Append week two, reupload a renamed duplicate, replace a corrected first week, fail one batch member, retry and restore. Test replay and concurrent imports. |
| 3. Cross-file measures and filters | Extend query bindings with stable measure IDs, dimensions and grain; validate join cardinality and explicit filter applicability. Share calculations with chat. | Independent arithmetic oracle below, verified row lineage, per-panel filter scope, mixed granularity, unmatched aliases and no rows versus a genuine zero. |
| 4. Bespoke composition and analysis | Add the validated brief-to-specification planner and a responsive, accessible component renderer. Support revising the same dashboard by voice or text. | Produce substantively different finance, floor and skills-matrix views. Check exact values, chart suitability, evidence-backed direction, correction and drill-through on phone and desktop. |
| 5. Operational release | Add refresh checkpoints, reuse unchanged calculations, bound provider calls and separate local-only from durable refresh. Migrate older artifacts lazily with read compatibility. Update the room demo from the tested flow. | Test offline/reopen, lost access, concurrent changes, connector failures, 320px/390px, keyboard, reduced motion and constrained memory. Gate CI and verify the released production build and a synthetic customer journey. |

Start with vertical slices that go through the real chat, artifact and saved edition. Keep the existing artifact reader available during migration. Enable new write paths incrementally; rollback selects the last valid edition and the compatible reader. Keep source rows out of telemetry. Record parse/query duration, rows scanned, incremental refresh duration, stale/error counts, model calls and publication conflicts against synthetic benchmarks. Capture p50/p95 and peak memory by device and workbook size before setting production thresholds. Arithmetic, refresh and filter changes should work without a new model call once a specification is saved. Use cached source profiles and changed partitions to keep large local files practical on the free hosting tier.

## Acceptance example with an independent answer key

Use a fictional line P1. The production file records 90 good units against 100 planned in week one and 10 against 20 in week two. A separate event file records two stops of 10 and 20 minutes in week one and one of 5 minutes in week two.

| Request or update | Expected answer |
| --- | --- |
| “Show attainment and stops across both weeks.” | 100 good / 120 planned = 83.33%. Three stops, 35 minutes. Only compare measures on their common coverage. |
| “Just week two.” | 10 / 20 = 50%; one stop, 5 minutes. Going back restores all weeks. |
| “Which week had the larger shortfall?” | Both missed by 10 units. Week two had the larger percentage miss. Event minutes alone cannot explain the gap. |
| Drop the same two files again under new names. | Same editions and totals; no extra events. |
| Correct week two to 16 good units, keep 20 planned. | 106 / 120 = 88.33%; 35 stop minutes. The first edition is traceable. |
| Split a 100-unit plan across two downtime events by joining on line/week. | The query must not duplicate the plan. Aggregate event minutes first. |
| Add a monthly labour-cost file with no line field; ask for P1. | Keep monthly cost out of line-specific results; name the unavailable breakdown. |
| Give Luna a competency matrix instead. | Return a view grounded in the matrix’s own headings and status meanings. No invented production, targets or downtime. |

This answer key specifies future end-to-end checks. Passing a renderer test or model prompt test alone does not satisfy these gates.
