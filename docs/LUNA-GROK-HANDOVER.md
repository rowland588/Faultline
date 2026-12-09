# Grok handover for Luna

## Speech provider contract

The Vercel speech endpoint returns MP3 to signed-in callers. Its GET response describes server configuration. Use a signed-in playback check to verify sound. Preserve the seven-second server deadline, the browser startup fallback, and cancellation during both loading and playback when changing the provider. The clip in `scripts/fixtures/cloud-voice-silence.mp3` is three seconds of synthetic silence for that browser check.

Luna is a personal operational improvement assistant. Faultline is the operational toolset inside Luna. The owner wants Grok to improve graphics, animations, video and presentations. Visual work can proceed independently of switching the production chat provider. Start with AGENTS.md, the Jarvis handoff and the newest STATE entry. Compare origin/main with production version.json and inspect open PRs before treating a feature as deployed.

## What the API owns

| Request | Existing execution path | What counts as success |
|---|---|---|
| “Make a blank shift handover worksheet” | writingRequest → libraryDocument → writeDocumentDraft → build_report | A saved report with the requested headings and empty fields. An explicit HTML request exports it to Artifacts. An exact library match uses no authoring API call. |
| “Write yesterday’s handover for Line 2” | Resolve the authorised project, line, time and sources. Read records and use their identifiers when building the report. | Actual findings have traceable evidence. Missing observations are identified. A generic worksheet cannot fulfil a request for actual results. |
| “What share of downtime came from each line?” | Model chooses the fields and query. The workbook or dataset engine computes grouped sums and shares across matched rows. | Units, period, denominator and coverage are explicit. Preserve missing entries and workbook filters as reported by the engine. The model explains the returned figures. |
| “Send the findings / change that project” | Model proposes a registered capability. The app resolves scope, validates arguments and applies the capability’s confirmation rules. | The next turn receives a result for the matching call ID. Report the outcome the authorised executor actually returned, including declines and failures. |
| “Keep tracking this KPI” | Resolve the measure, source and refresh permission. Reuse dashboardTracking and the standing worker where applicable. | Reopen after a source change and verify the new value, time and source. A standalone snapshot or manually editable worksheet has different behaviour. |
| “Make a training film” | The demo currently plays a prepared asset. A generated-media worker is a separate implementation. | A fresh request creates a playable, persisted film linked to its originating job. Playback of a sample only proves the player works. |

## Provider contract and commissioning

- Read **supabase/functions/assist/provider.ts** for provider selection. Interactive calls enter **assist/index.ts**. Parked jobs enter **colleague-job/index.ts**. The Claude-compatible boundary keeps Luna’s turns and capability schemas portable. **assist/grokProtocol.ts** translates messages, photographs, tool IDs and results, structured JSON schemas, public search citations and token/cost receipts into or out of xAI Responses. **src/lib/openaiProtocol.ts** does the same for OpenAI Responses. A model never receives direct database authority.
- **9 December 2026.** Three providers: `grok` (live default), `claude`, `openai`. Keys: `XAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, all Supabase Edge Function secrets. `LUNA_PROVIDER` chooses. A saved row in `luna_provider` wins over the env once `supabase/LUNA_PROVIDER.sql` is applied. Optional `LUNA_TASK_PROVIDERS=talk=openai`. OpenAI model ids are `OPENAI_MODELS` in `src/lib/lunaProvider.ts`. ChatGPT with no key fails with “ChatGPT key isn't set yet” and does not fall back. Test ChatGPT is an owner-only catalogue read and does not switch. Speech (`/api/luna-speak`) stays on xAI. Mail is Resend or Graph, not a model. Hearing is the phone’s. There is no embedding call.
- Keep the source capability schemas, prompts and validation in sync using **scripts/sync-assist.mjs**. Check its diff before shipping copied gateway sources. Keep calculation logic in the workbook and operational engines. Keep project identity, file scope and edit rights in Luna. The provider is replaceable.
- In a staging Supabase project with a funded key, set **LUNA_PROVIDER=grok**, **XAI_API_KEY** and the tested **LUNA_GROK_MODEL**. Keep secrets server-side. Restore **LUNA_PROVIDER=claude** to roll back. Recheck both the gateway and background worker after changing providers.
- First run the offline provider tests. Then send synthetic examples through the actual funded account. Verify a normal answer, streamed answer, multi-tool continuation with a declined or failed operation, valid structured output, public search with working citations, a saved report and a resumed background job. Compare the saved records, model ID, billed usage and cost. Run the six-question analysis exam on the same fixture used for Claude. A passing protocol fixture cannot establish provider availability or equal model quality.
- Verify client, function deployment and database compatibility separately. Vercel publishing the web app does not establish that the Supabase function is current. Existing production and account constraints are in **docs/LUNA-BRAND-AND-MEDIA.md**. Only switch production after the owner approves the funded trial results.

## Reusable work library

Build around what a person needs to decide. Each reusable format specifies its required inputs, known calculation or evidence source, resulting artifact, and what the person can do with it. Keep the catalogue behind voice and chat. A large template menu adds another navigation task.

| User need | Starting point in the code | Next reusable output |
|---|---|---|
| Run a shift | Shift handover and daily performance review worksheets | Handover filled from the shift’s saved exceptions, open actions and owners |
| Diagnose a loss | Bottleneck and changeover observation worksheets, Loss Engine, capacity and downtime tools | Constraint investigation brief combining observed queues, measured rates and an evidence gap |
| Test an improvement | Improvement trial and action effectiveness review worksheets, project actions | Before/after trial with matched periods and a decision on whether to adopt |
| Set measures and review work | KPI definition worksheet, dashboard tracking and report outputs | Weekly review with metric definitions, source freshness and a named response |
| Prepare a customer visit | Customer visit worksheet and project report | Visit brief with the customer’s open decisions and evidence requests |
| Teach a method | Method catalogue, knowledgeDocuments, presentationMedia and reportFiles | Short narrated explainer followed by a learner decision and feedback |

The eight blank worksheets are implemented in **src/colleague/operationsWorksheets.ts**. The last column describes candidates for future source-bound automation. For a new format, first check the catalogue and existing outputs. Use an exact generic match for reusable content. Keep tailored requests, named sites and uploaded evidence on their existing authoring paths. Personalisation may change voice and layout. A filled-in business fact always needs an authorised source.

## First visual assignment

Start with one user brief, “Teach an operator how to spot a bottleneck.” Show a queue forming, the sealer running and downstream equipment waiting. Freeze the scene and ask what the learner would check. Overlay measured rates from code or label illustrative figures clearly. Keep source values, units, chart domains and arithmetic outside the generative image. Apply the same principle to graphs, interactive HTML and presentations.

Use existing report sections and chart data as the interface to the renderer. Preserve selectable labels, a readable mobile view, captions, reduced-motion behaviour and the downloadable output. Check long names and negative values. For paid video persist provider request IDs, poll after restart and attach the completed private file to the job. Confirm a fresh creation, reopening, playback, consent and cost before replacing the prepared demo.

## Verification on 2 December 2026

On the handover branch, GitHub ran 7,593 tests across 544 files and built the client. The catalogue check passed 380 assertions, and all 36 Python calculation-reference scripts exited successfully. TypeScript passed. ESLint reported zero errors and 44 existing warnings. Five offline adapter/SDK tests passed. The desktop and 390-pixel browser fixtures saved a blank shift handover worksheet to Artifacts without invoking a model. The phone fixture expands the procedure chapter before checking the quoted source step.

A read-only comparison of production database metadata found all mapped columns in the 28 checked tables. The public OpenAPI request returned HTTP 401, so the metadata comparison does not verify end-user API permissions. The 6/6 Claude analysis result belongs to PR #103. Neither that result nor these checks demonstrate funded xAI inference or paid video delivery. For release status check PRs #102, #103 and #104, production version.json, and the Supabase function deploy workflow.

## Trial without changing live chat

Run the **Luna real-model exam** workflow on main with provider **grok**, suite **analysis**, runs **1**. The authenticated examination uses the server’s xAI key and the colleague-check allowance (a separate response count per provider, with shared daily spend and the overall monthly ceiling). Its preflight records the returned model ID or refusal. The six questions use the existing manufacturing fixture and scoring. Compare the saved score and tool evidence with the Claude baseline before extending the trial to packing, web search and jobs. A provider refusal or an exhausted allowance leaves the comparison incomplete.

Use suite `grok-access` for a read-only xAI model catalogue check from the production Supabase gateway. It uses that gateway’s own credential and configured model. Inference quality, billing credit and workbook performance are measured separately.

For the first metered test, `grok-hello` requests one simple reply and checks its model ID. It uses the same check allowance as the full exam.

## Commissioning checkpoint · 4 December 2026

Grok 4.7 [passed the six workbook questions](https://github.com/rowland588/Faultline/actions/runs/47364131489), all 31 marks and the three saved-record checks. Luna recorded $0.75 including the greeting, 16 exam requests and 2.3 minutes. [Claude on the same fixture](https://github.com/rowland588/Faultline/actions/runs/47196806250) used $0.51, 13 requests and 1.3 minutes. Three Grok queries needed a retry.

On 5 December 2026 the owner ordered the handover. The xAI key was already on the project. [The switch](https://github.com/rowland588/Faultline/actions/runs/47508916315) set `LUNA_PROVIDER=grok` and `LUNA_GROK_MODEL=grok-4.7`, refreshed `assist` and `colleague-job`, and a greeting through the configured provider returned `grok-4.7`. The live chat provider is Grok. Set `LUNA_PROVIDER=claude`, or run the deploy workflow with function `handover-claude`, to switch back. A parked job and a paid film were not run.

Use the existing Luna real-model exam workflow with `provider=grok`, `suite=actions`, `runs=1` for the next funded comparison. It opens an isolated synthetic line, discusses a possible action, inspects the tracker before approving one specific action, then reopens the chat and asks who owns the work. The exam checks row identity, wording, owner, line, earlier tasks and problems, and the link back to the saved action. The last answer comes from application code. The same scenario runs with a scripted model in `scripts/acceptance/luna-client-office.mjs`. Paid runs use the existing colleague-check allowance. Check the turn marks inside the run: a completed exam can have incorrect answers.

Before switching, also verify interruption and resumption on the intended phone and headset, then check a representative background job and a real media delivery with its recorded cost. The workbook result established analytical performance on one fixture.
