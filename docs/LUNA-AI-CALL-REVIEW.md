# Luna AI call review · 13 December 2026

Rowland expects OpenAI for Luna. Changing the selected model in an exam never switches the app. An operator can change the provider explicitly. No automatic fallback to another AI provider is acceptable. Use [the launch checks](LUNA-COMPLETION-PLAN.md) independently of this routing review.

| Path | Failure or risk | Control and evidence |
| --- | --- | --- |
| Talk, chat and background work | Tests ran on OpenAI while ordinary calls used Grok. No saved provider table existed. | RLS and service-role access on the one-row setting. Owner and environment both select OpenAI. The handover checked a synthetic greeting on the server. Test the application and the parked job worker independently. |
| Task selection | A per-task override could undo the OpenAI choice. A failed deployment proof could restore Grok. | OpenAI takes priority over task overrides. Failed proof stops the handover. Owner-only switching remains deliberate. Background workers read the same owner setting. |
| Model tools | Invalid arguments became an empty object. Duplicate call IDs and calls alongside refusals could reach application code. | Validate the whole response before execution. Reject malformed arguments and repeated IDs. Suppress tools on refusal or incomplete output. Keep write approval and existing permissions. This does not prove deduplication across separate turns. |
| Speech output | A separate Vercel endpoint used xAI. Its key said nothing about chat. | Authenticated assist speech uses OpenAI Coral and returns MP3. The device may read locally if cloud playback fails. Configuration readiness cannot prove a person heard a reply. |
| Voice forms | Six forms used a separate Gemini route. A public diagnostic could request paid inference. | Forward only recording, known form and context. Check the actual 16 kHz mono WAV before spending. Transcribe first and extract proposed fields separately. Preserve the transcript. Reject incomplete or empty responses. No public paid diagnostic. |
| Privacy and spending | Audio previously bypassed the common usage ledger. A dropped connection can leave costs unclear. | Record an estimated cost before calling. Audio uses the shared monthly ceiling and per-task limits. Speech duration and extraction are estimates, including on interrupted requests. Do not equate them with provider invoices. No prompts, transcripts or recordings in usage records. Browser dictation can still use device or browser speech services. |
| Study exports | Standard studies bypassed personalisation. | Build both generic and custom downloads from the actual sheet. Check the title inside the archive, three chart definitions and the PDF pages after reload. |

## Remaining proof

Test real short and long spoken exchanges with a speaker and headset, cancellation while waiting and during playback, returning from the background, the six form types, and a network interruption after save. Confirm first audible response, spoken content and the resulting saved records. Track repeated calls and cost against the provider bill. Test simultaneous requests near limits and network recovery without duplicate writes. Use synthetic data and existing allowances. Do not infer general intelligence, accuracy or readiness from one passing document.

Run the adapter and audio regressions, type-check both Edge Functions, then run the full release gate. Verify public version, function deployment, configuration probe and published synthetic flows separately. Roll back a defective component without restoring an unapproved provider.

## Stream recovery

Three cases failed before the repair. A reset after the complete final event could trigger another model request. A split CRLF separator could lose a valid answer. A stalled typed request could wait forever. Keep the first complete response, ignore heartbeats and let Stop and the silence timer end a typed turn too. The 66 conversation and stream checks passed after the change. Before any final event arrives the existing single recovery attempt can still incur another charge. A lost response alone cannot prove the provider did no work.

## Parked jobs

The four original worker cases failed against the old implementation. The same row could be picked twice, a late answer could replace Stop, hitting the limit could look like completion, and a fresh running job could be picked immediately. The worker now claims a specific row version and checks that version and status again to commit the result. A stale claim can recover after six minutes. If a provider has already received a request, cancellation cannot undo its charge. Independent jobs are still separate operations.

Use the real Supabase SDK with the in-memory transport in serverJobLeg_test.ts. Exercise the phone via scripts/acceptance/luna-g6-job.mjs. A dropped acknowledgement must leave one saved answer, with a stable job ID and the original thread scope. Confirm a saved reply before acknowledging. Never run a different chat's pending tools on a new chat. These tests do not measure real database contention or real provider latency.
