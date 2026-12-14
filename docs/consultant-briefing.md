# Consultant workflow audit • 14 December 2026

The starting release was 7686c7d. The test for this change is whether the consultant can enter a customer, establish what is real, open the right record, and only show an approved plan in a meeting. A project is optional.

| Area | Finding in the starting release | Decision |
| --- | --- | --- |
| Home | AssociateHome read operational issues and one dashboard. It told the consultant to look elsewhere for private work. | Open My daily briefing or say “Morning Luna, where are we?” on the empty home screen. Show the active customer only. Load the tracker on demand. Keep operational totals separate to avoid double counting. |
| Plans | The visual tree and meeting agreements share a saved plan, but proposed steps have no implied owner or date. | Count proposals separately. Open the original map or use Client preview. Send only the selected purpose and branches to the existing review before presentation. |
| Private work | The tracker command resolver matched any same-named row. An update could append private history to a plan. | Limit tracker commands to personal rows. Use the saved ID to reopen a workstream. Show only explicit step links. Date order is a priority cue, never an estimate of impact. |
| Recall | Conversations, studies and dashboards have different stores. Workstream history persists separately from the temporary editor exchange. | The briefing uses saved records, the latest progress entry, recent customer item titles and recent turns in the open discussion. Closing the discussion view and reopening the briefing starts a new exchange. |
| Evidence | The customer file index has source and result names and routes. A name cannot establish a loss or root cause. | Link back to the source. No new embeddings or automatic ingestion. Questions about results still need the relevant analysis opened. |
| Privacy | Local history depends on consistent attribution. Owner access and selected customer are separate checks. | Keep owner and customer filters. Exclude private notes, IDs and navigation links from briefing prompts. Exclude conflicting dashboard ownership. Close on customer change. The private screen itself contains confidential information. |
| Voice | The normal home send route already handles recognised speech. Replies in the tracker use browser speech support. | Opening the summary requires no AI request. Discussion uses the existing assistant gateway and is read-only. Physical microphone, interruption and live-model accuracy remain separate from browser simulation. |
| Delivery | Workstream materials can be presented or exported. The existing renderer cannot validate benefits. | Next, link a specific observation or analysis version to a plan step, record baseline, intervention, measured outcome and owner sign-off, then calculate savings only with agreed rates. |

## Verification

Run scripts/acceptance/luna-private-day.mjs, luna-associate.mjs and luna-my-work.mjs with the isolated acceptance environment. The first exercises a natural home request, an attempted same-name tracker update, private discussion with a simulated assistant, client preview, navigation and customer change. Focused checks are in src/colleague/__tests__/briefing.test.ts. No production data migration is required.
