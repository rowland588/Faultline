# LUNA branding and media direction

Decision from Rowland on 1 December 2026. LUNA is the name people should see throughout the app, including operational tools, project reports, installed app surfaces and exported work. Preserve existing installations, links and saved records during the rebrand.

Grok through the xAI API is the intended provider. The current Claude integration remains active. Rowland reported saving an xAI key and that the account was unfunded. A funded end-to-end test is still needed. See [the Grok handover](LUNA-GROK-HANDOVER.md). Verify account access, supported endpoints, tool calling, media limits, cost and output quality before switching production or offering generated video in the interface.

## Planned domain

Rowland intends to move Luna to `luna.opexelevate.co.uk`. The current production address is `faultline.opexelevate.co.uk`. The branding release uses the current address. Schedule the domain move separately.

At cutover, verify the Vercel domain and TLS, the Supabase sign-in and recovery redirects, Microsoft connector redirects and share links on both addresses. Verify the installed app and deep links on an existing device. IndexedDB, device-only workbooks, service workers and notification subscriptions belong to their browser origin. Keep the old origin accessible while the owner transfers or exports local-only work and verifies it at the new address. A redirect alone cannot transfer those records.

## Creating from a topic

A topic and a requested output can be the whole brief. Luna can teach an established method from general knowledge and the manufacturing library. “Make me a presentation explaining the Theory of Constraints” should open a usable deck immediately, including an explicitly fictional worked example. “For our team” identifies the audience. “Find the constraint on our line” requires facts about the line.

Use original authoring for a different topic, audience or purpose. Presentations can be presented in the app and exported to PowerPoint or animated HTML. When current external facts are needed, the intended research flow is to retrieve appropriate public sources, show their dates and cite what was actually used. Generic model knowledge and a library reference are different from a fresh web lookup.

## Two jobs LUNA should be able to finish

- **“Make me an educational video on OEE.”** Deliver a playable, captioned video. Show how availability, performance and quality affect one clearly labelled example shift. Use the app’s calculations for figures. Check that narration, captions and visuals agree and that the learner can apply the calculation to a new example.
- **“Design a training document for spotting capacity bottlenecks.”** Deliver a reusable visual guide. Trace flow across stations, compare effective rates on the same basis, illustrate how a queue can mislead, then ask the learner to identify and verify the constraint. Label worked examples. Site-specific conclusions need authorised site evidence.

For both jobs, show progress while media is rendering, preserve the commissioned work across navigation, and open the finished output from its project or conversation. Verify playback or document rendering on desktop and phone. Identify failed renders and allow a retry without duplicating paid requests. Review a real generated example of each job before describing either as available through Grok.

## Provider integration brief · 1 December 2026

LUNA owns the data permissions, approved actions, calculation, evidence and saved artifact. Claude can already author a tailored lesson through the existing gateway. A standard capacity lesson can run from coded method knowledge and the capacity calculator. Choose the model only for the parts that need interpretation, original illustration or speech.

| Job | Proposed use of xAI | What LUNA must own |
| --- | --- | --- |
| Explain or act | Responses with schema-constrained output and function calls | Validate arguments and scope. Use current confirmation cards and run tools under the signed-in user. Maintain the existing refusal, interruption and result checks. |
| Illustrate a procedure | Generate a still, or edit an authorised reference to preserve layout | Mark teaching examples, obtain permission before sending site material, keep measured labels and arrows as editable overlays. |
| Make an OEE video | Produce a timed storyboard, render selected scenes, assemble the final lesson with captions | Calculate every example, review the storyboard before the paid render, persist each request ID, poll and store finished clips durably. Resume an accepted render after interruption. |
| Talk through a lesson | Bidirectional voice WebSocket with ephemeral client tokens | Make barge-in and stop work during playback, retain text and caption access and confirm consequential actions. |
| Review many assets | Batch supported, non-interactive text tasks such as reviewing transcripts | Reserve interactive calls for people waiting. Keep stable instructions at the front to improve automatic prefix caching and track actual billed usage per job. |

The video API produces short clips asynchronously. The documented 1.5 model supports clips up to 15 seconds. Use lite for simple motion, and the full model for reference-guided visual continuity or pinned frames. One minute assembled from four 15-second clips at the published base rates would cost $1.20 on lite or $4.80 on full for video generation alone. Actual cost depends on the model, resolution, retries and other assets. Confirm the account's access and current rate before enabling a paid job. For teaching OEE, animate the figures locally and spend render budget where motion teaches something a chart cannot, such as the difference between a stopped line and a running line producing rejects.

First provider comparison: give Claude and Grok the same fictional shift and teaching brief. Score arithmetic, action permissions, clarity, visual legibility on phone, cost and latency separately. A video passes only when it plays after reopening and its labels, narration and captions agree with LUNA's computed figures. No xAI inference or media generation has been tested with Rowland’s account.

Official API references: [video modes and limits](https://docs.grok.com/developers/model-capabilities/video/overview), [image generation](https://docs.grok.com/developers/model-capabilities/images/generation), [function calling](https://docs.grok.com/developers/tools/function-calling), [structured outputs](https://docs.grok.com/developers/model-capabilities/text/structured-outputs), [voice](https://docs.grok.com/developers/model-capabilities/audio/speech-to-speech), [prompt caching](https://docs.grok.com/developers/advanced-api-usage/prompt-caching), [batch support](https://docs.grok.com/developers/advanced-api-usage/batch-api), [pricing](https://docs.grok.com/developers/pricing).

## Provider handover

Luna stores conversations, projects, confirmed actions and parked work in the app and Supabase. The interactive gateway is `supabase/functions/assist/index.ts`. The scheduled worker is `supabase/functions/colleague-job/index.ts`. Both select the model service in `assist/provider.ts`. Only the selected service receives the request. The worker can resume supported jobs after the browser closes. Device-only files need the device again.

Production defaults to Claude using the existing server secret `ANTHROPIC_API_KEY`. To commission Grok, configure `XAI_API_KEY` and `LUNA_PROVIDER=grok` in a staging Supabase project first. The default model is `grok-4.7`. Run the same synthetic colleague exams, a structured report, a streamed conversation, a tool confirmation and a parked job. Inspect the saved outputs and usage receipts. After an accepted live trial, apply the same secrets to production. Set `LUNA_PROVIDER=claude` to switch back. Keep credentials in Supabase secrets.

A chat-provider switch does not generate a video. For the OEE lesson, the media worker needs a saved storyboard, a confirmed render budget, a durable xAI request ID for each submitted clip, polling, private storage and a playable result attached to the original job. Resume by polling saved request IDs after a restart. Treat an interrupted submission with an unknown request ID as requiring reconciliation before charging for another submission. The existing text worker can prepare the lesson. Paid video submission, editing and delivery need their own implementation and acceptance test.

### Web research on provider change

With `LUNA_PROVIDER=grok`, the assist gateway sends xAI’s native `web_search` tool on the Responses API. The adapter carries returned URL citations into the conversation and subsequent authoring rounds. Public research follows the same source and customer-data rules as Claude. The xAI request permits three agentic turns per request. xAI can run several tools in one turn. The shared usage ledger prefers xAI’s reported total cost. `LUNA_WEB_SEARCH=off` disables search for either provider. Keep the existing offline evaluation separate from live research. The Grok switch still requires a live credentialed test with a public topic, checked citations and a saved presentation before announcing availability.

[xAI Web Search](https://docs.x.ai/developers/tools/web-search) · [xAI citations](https://docs.x.ai/developers/tools/citations)
