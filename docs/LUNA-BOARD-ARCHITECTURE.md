# Luna dashboards

A site manager should be able to bring the files available on Monday morning, ask Luna for a review, challenge a figure in the meeting and rearrange the dashboard while everyone watches. The following Monday, the team should open the same dashboard and recognise both the layout and what changed.

## 1. The user journey

| Moment | What the person sees | What Luna does |
| --- | --- | --- |
| Arrive | Dashboards beside the option to talk to Luna. Open a saved board or choose **Make a dashboard**. | Resume the business, board and its conversation together. |
| Connect | Upload one or several Excel files, paste a supported link, or select a permitted connected file. Show a separate outcome beside each file. | Read available sheets, identify grain, dates, units and coverage. A local workbook works without Microsoft. |
| Give a brief | “Show production against plan and where we're losing time.” | Inspect the available sources in this business, reuse verified results, calculate missing measures, then save the board. Identify missing evidence in ordinary language. |
| Read | Overview, a page for each relevant topic, Full analysis and Sources. | Lead with the business question. Show an evidenced comparison or concentration, the scope it describes and a concrete place to investigate. |
| Explore | Change a filter, touch a figure for its breakdown, or ask Luna about it. | Carry the selected board, figure, filters and active file editions into the answer. Keep excluded and unavailable figures identifiable. |
| Adapt | “Make a shift handover page. Move waste there. Add the giveaway film.” | Resolve the referenced figures, prepare one change, validate it, save, and open the resulting page. Ask one question when a reference could mean multiple figures. |
| Return | Add data, refresh connected sources or supply the next weekly workbook. | Preserve the dashboard identity, handmade layout and measure bindings. Explain file overlaps, replacements and stale results. |

## 2. Architecture and boundaries

```mermaid
flowchart LR
  U[Excel uploads] --> C[Authorised source register]
  L[Links and connected files] --> C
  C --> V[File editions and coverage]
  V --> Q[Typed workbook queries]
  Q --> R[Verified results and row references]
  R --> B[Dashboard recipe]
  M[Permitted media catalogue] --> B
  H[Conversation or direct edit] --> E[Validated edit operations]
  E --> B
  B --> S[Revision checked publication]
  S --> A[Interactive app]
  S --> P[Portable HTML edition]
  A --> H
```

**Source.** Each binding identifies a registered source, sheet and query. The display name is a label. Two files named Production.xlsx at different businesses have separate identities. Discover sources within the active user's authorised business. Adding another business to a portfolio requires an explicit scope and separate permissions. Access to a board cannot extend access to a workbook.

**Edition.** Record how each source was supplied, which file editions contribute, their effective periods and the latest successful read. An identical renamed file must not add its production twice. A weekly increment adds coverage. A corrected file supersedes its period. A cumulative workbook replaces the earlier snapshot. Where the grain or overlap is unclear, show the overlapping dates and ask which edition is authoritative before publication. Preserve the last successful edition after a failed refresh, disclose its timestamp and leave the failed source identifiable. A file held only on one device requires that device or a new upload to refresh.

**Calculation.** Persist stable result IDs with the source, sheet, grouping, aggregation, filters, units and coverage. Run arithmetic in the workbook engine. A rate needs its numerator and denominator at the same grain. Aggregate OEE and yield using the appropriate underlying measures when available. Distinguish a recorded percentage from a weighted site percentage. Do not join two tables by row order, a shared line name, or approximate dates. Joining before aggregation can multiply rows. Declare keys and cardinality, test unmatched keys and reconcile totals on each side before a cross-source calculation becomes eligible.

**Composition.** A recipe binds results to a report, chart specifications, visible measures, filters, targets, and custom pages. Pages reference result IDs and approved media IDs, so refreshing data can change the figure while preserving its location. A newly requested analysis can be computed with `query_data` and passed to `save_dashboard` with the open artifact ID. This appends it to the same board and skips a result already present. A subsequent page edit can place it for the meeting. A move changes presentation metadata. Removing a custom page returns its figures to their automatic topics. The workbook and its rows survive both operations. “Undo the last page edit” restores the preceding page design against the latest data. Eight page-edition checkpoints are retained. A diagram stores a sequence of human-readable steps. A film stores a catalogue ID. Legacy recipes with no pages retain their existing views.

**Conversation and persistence.** A direct, unambiguous page edit can run locally. A broader instruction can produce a bounded list of typed operations through `compose_dashboard`. Operations apply to a draft in order. Check access and validate the entire draft, recalculate from authorised sources, and publish against the original revision. Surface conflicts so another viewer’s change survives. Only claim success after the saved artifact returns. Untrusted workbook cells, headings and media labels remain data. They cannot issue operations or inject scripts.

**Rendering.** Use one renderer for the app, the room demo and exported HTML. Page controls work with touch and keyboard. A phone gets one main canvas and can switch to the conversation. Desktop keeps the conversation alongside the board. Analysis, briefing and wallboard layouts address different reading distances. Put supporting details and sources one step below the decision. Media starts on demand. A saved static HTML edition contains its displayed values and can be read offline by anyone who holds the file. For a tracked board, Download live HTML opens the authorised board in Luna and shows its latest edition. The in-app board owns refresh, editing and authorisation. External films need connectivity.

## 3. Decision quality

- Use green when the measure meets an established target, amber within a configured warning band and red outside it. Show the comparison in words. Without a defensible target the number carries no performance judgement. Support minimum throughput, maximum scrap and a two-sided operating interval. A mean inside a tolerance band says nothing about whether every pack met specification.
- Reconcile production and plan only at matching scope and units. Compare the same portion of a period or label the coverage. Keep loss minutes, kilograms and currency in their own units until there is a recorded conversion basis.
- A contribution finding identifies the largest recorded share within one complete additive breakdown. Name the group, amount, total, percentage and source. Skip ties for first place, truncated results, missing inputs and non-additive measures. A line with the greatest scrap tonnage may simply run the greatest volume. Ask for output or drill into its records before interpreting its relative performance.
- Answer “why?” at the level supported by the evidence. A logged changeover reason explains the recorded category. It does not establish why the changeover took longer. Link the next investigation to that distinction.

## 4. Extending the interface

| Capability | Implementation contract | Release boundary |
| --- | --- | --- |
| Custom pages, layouts, diagrams and films | Validated page edits over the existing saved artifact. Native video controls and escaped diagram labels. | Delivered in the accompanying changes. Existing chart edits, range filters, drill-down and weekly editions continue to use the same recipe. |
| Bespoke widgets | Introduce a versioned widget registry with a declared input contract, supported selections, renderer, accessible text and mobile behaviour. Author new widget types in code. Let Luna choose and configure them. | Proposed. Admit each type after interaction, export and accessibility checks. |
| Cross-source relationships | Store explicit join keys, grain, cardinality and unmatched counts. Preview reconciled coverage before saving a reusable relationship. | Proposed for general joins. Current comparable plan/actual checks and independent topic views cover a narrower scope. |
| Media created for this board | Store a media job, source edition, storyboard, cost quote and approval where required. Worker can resume or fail independently; publish the asset after validation. Include captions, duration, provenance and a poster. | Proposed board workflow. This release embeds existing Library films and constructs process diagrams. |
| Revision history and undo | Record who changed which recipe revision, its operations and parent. Undoing a design edit should restore the old layout against current data. Replaying a historic meeting should open its frozen source editions. | Page-layout undo and conflict checks are implemented. An attributable history of every design operation and frozen meeting playback remain proposed. |
| Portfolio and sharing | Define consent per business and enforce it on every read, scheduled refresh and share. Share a revocable authenticated board or explicitly export a snapshot. | Proposed for multi-business portfolios. Keep individual boards in their existing scope. |
| Operational reliability | Record parse time and memory, unresolved bindings, refresh age, rejected edits, storage failure and latency, without capturing customer cells or chat. Apply size limits and cancellation to workers. | Instrument each stage before promising a service level. |

## 5. Implementation order and release gates

1. **One complete board.** Create from two synthetic Excel files, add a third via a link, refresh it and confirm one dashboard with exact reconciled figures. Move a result to a separate page, add a relevant film and process diagram, change layout and reopen the same board. Check the downloaded HTML, keyboard navigation and narrow phone screen.
2. **Meeting reliability.** Exercise changed headers, lost access, missing local files, corrupt uploads and two users changing one edition. Add revision history and restoration. Every failed update must leave a readable, accurately dated edition.
3. **Richer analysis.** Add relationship previews and diagnostics before publishing flexible joins. Use fixtures with duplicated site/line names, repeated orders, missing denominators, mixed units, corrected periods and unequal production volumes. Verify expected totals independently.
4. **Broader composition.** Add registered widgets for loss decomposition, time comparisons, distributions and evidence galleries. Test a spoken multi-edit, its undo, an unsupported request and a failed media job. A meeting must remain usable while media is generated.
5. **Scale and adoption.** Exercise large heterogeneous workbooks, eight-week corrections, mobile memory limits and interrupted reloads. Measure read, refresh and interaction times by actual file dimensions. Publish measured results and uncovered cases. A passing synthetic scenario alone does not establish a customer-wide accuracy percentage.

The success criterion is a meeting where someone can ask where to look, check the evidence, rearrange the view, and reopen the corrected board the following week without rebuilding it.
