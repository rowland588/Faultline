# Luna customer flow review

## Customer work and navigation, 12 December 2026

A consultant can be at the same site with the team for months. Choosing a customer sets the context for work and persists across days. Starting a visit report is a separate, optional decision to collect evidence for a specific period. Walks, tools, chats and connected dashboards can all begin independently. A project supplies a sequence when the consultant chooses a project method.

| Surface | What the person should be able to do | What the review changed or checks |
| --- | --- | --- |
| Home and navigation | Start a conversation, look at the figures, or go straight to the floor | New chat is the first drawer action. Dashboards and standalone Tools open directly. Walk notes keeps its own capture and resume actions. |
| Customers and visit reports | Choose the business once and keep working. Collect a dated report when needed | One header control names the customer, including on a phone. The menu opens that customer’s report with the site and date. The customer directory opens the selected customer in Luna. |
| Notes, walks and meetings | Start or resume the right record, capture a photograph and leave without losing it | Walk notes retains Luna’s navigation. Check the saved photograph and report membership after switching customers with an open report. Check the independent walk, separate meeting and downloadable handover. |
| Library, Artifacts and Reports | Find the issued document for this customer and distinguish it from a saved HTML output | Library opens Reports. Reports keeps the customer and opens the edition shown on its row. Artifacts holds saved HTML. The report shelf test downloads PDFs and checks two customers with identically titled documents. |
| Dashboards and data setup | Add data to an existing dashboard and return to the work in progress | Check visiting the customer report, account and notes from setup with staged files. Keep the working dashboard, source identity and last successful figures. |
| Tools, lines and projects | Open a tool directly or enter it from a named project phase and get back to that phase | Tools has Browse tools and Saved work. A named line or project retains its own working controls. An open visit report leads with Record a problem. Finish collecting is a separate action. Photo and measurement sections appear when there is evidence to show. |
| Actions and problems | Use the correct owner and line, including when no project or line has been selected | A problem at the current customer uses that customer's holding place. An open report at another customer supplies no default for a problem, conversation or photograph. The Problems register waits for customer selection to load before showing rows. |
| Account and update | Reach account and update from the current work and return to the same work | Check the account overlay on the Luna shell, the staged-data interruption and the separate offline update and recovery journeys. |

The browser review checks Home, Dashboards, Walk notes, Reports, Tools, Projects, a project, a line, Actions, Problems, Customers, a visit report, Data connections and Account at 320 × 650, 390 × 844, 844 × 390 and 1440 × 900. Run `scripts/acceptance/luna-navigation-layout.mjs` for the layout review. Run `scripts/acceptance/luna-customer-navigation.mjs` for the independent tool and photo journey, including real scrolling. A fixed-height chat layout had prevented ordinary scrolling in Tools. Work pages now scroll separately from the chat composer. On a cold start Luna announces that she is opening. The compact header menu has a visible ellipsis for Settings, Search records and Recent work.

Regression evidence is recorded on [the delivery checkpoint](https://github.com/rowland588/Faultline/issues/221). A browser viewport check measures layout. The customer journeys also exercise the controls and inspect saved records and downloads. Physical Android microphone and installed-app behaviour require separate device evidence.


Start with what the operator is trying to finish. For each journey, enter through the same button or spoken request a customer would use. Record the starting screen, every tap or spoken turn, the visible result and where Back goes. Then reopen the work and check its contents. Use synthetic customers, files and visits.

## Order of work

| Order | Journey to run | Specific failure to look for | Proof of completion |
|---|---|---|---|
| 1 | Open Notes, write one observation, leave and reopen it. Start a line walk from Home, the sidebar and Walk notes. Switch to text or finish the walk. | A second start button after the user has started, an inactive microphone presented as recording, a draft dropped on exit, a hidden exit or an empty note created on cancel. | Read the observation back from the same note. Verify that finishing closes voice capture, returns to the right list and creates no duplicate. Repeat with a project selected. |
| 2 | Start a visit on a phone, interrupt a line walk with a meeting, then resume the walk. Record one finding, assign an action and hand over the current report. | Visit menus appearing behind sheets, Back reopening an action on the same page, a second walk created on resume, an old report exported, a finding assigned to the wrong line. | The original visit and walk IDs survive. Read back the owner and line on the action and the observation in the exported report. Repeat without an assigned line. |
| 3 | Start a dashboard from both chat and the dashboard shelf. Attach two Excel files, cancel setup with a file staged, reopen it, correct one week and add an unrelated file. | A picker covering navigation, an apparently successful save that lands on another dashboard, a filter or correction applied to only part of the view. | Verify the saved dashboard ID, versions and values against a separate answer key. Reopen the dashboard from its shelf. Repeat with a failed refresh and a phone keyboard open. |
| 4 | Open a project, run a tool in its current phase, create an action and export the project for a customer. Repeat on another line in the same site. | A tool exits into the global app, a phase loses its result, duplicate doors to the same action, records leaking between lines or projects. | Each result and action is in the intended phase and report. Back returns to the originating project. |
| 5 | Return on the next visit. Find a previous chat, note, dashboard and report. Open Profile, check for an update and go back to the open work. | Dead controls after returning, a changed customer, lost context or a screen that can only be escaped by reloading. | Record the route and selected record before and after leaving. Reopen on a clean session to distinguish persistent work from what is only held on screen. |

## How to find and fix gaps

1. Capture a baseline before editing. Include an empty screen, an existing record and an interrupted task. Do one pass starting from the operator's words or onscreen labels alone. Having to know a hidden button or an internal name is a finding.
2. Exercise a narrow phone, phone landscape and desktop. Check actual hit targets, horizontal scroll, on-screen keyboard, dialogs, keyboard focus and browser Back. Test mic denial and losing the network where relevant. Record separately what was seen on a physical Android phone and what was simulated in Chromium.
3. Fix in order of impact. A lost or misfiled record, a microphone still running after leaving, or a blocked exit comes first. Then remove misleading controls and repeated steps. Keep infrequent actions reachable from the relevant screen.
4. Add the reproduced case to the closest existing browser journey. Retest the exact case and a neighbouring case. Inspect the saved record or exported file as well as what the screen says. For notes, count the notes before and after cancelling an empty draft.
5. Record each finding with the route, device, expected and observed behaviour, fix, regression case and release. Verify on the published bundles in an isolated session. Carry outstanding journeys forward in [the release checkpoint](https://github.com/rowland588/Faultline/issues/221).

## First case, 12 December

Rowland's phone showed two Start walk buttons, Walk full screen, Stop, Continue and a location form inside a new typed note. The note editor and the voice walk shared the same empty-state and controls. Another path on Home started the voice interface inside a plain chat. Testing the Walk notes page also found its full-screen Text button opened a read-only thread. Rendering could consume its walk request before the screen mounted. The regression follows each of these entry points separately.

The regression for the first repair is in scripts/acceptance/luna-drawer.mjs. Existing tests for the next cases include luna-visits.mjs, recovery-loss-action-outcome.mjs, talk-report-flow.mjs, luna-weekly-dashboard.mjs and recovery-customer-journey.mjs. A green result from a previous release is a starting point. Record each complete cross-screen journey on its own release before marking it verified.

## Interrupted walk and meeting, 12 December

The phone regression reproduced Continue walk selecting a separate, newer meeting note. A walk now keeps its identity from the first saved observation, including when its place is unknown. Explicitly asking for a walk from a particular day requires finding a walk on that day. An older text-only record with no reliable walk evidence is available in Notes by its title.

The browser case starts an isolated customer visit, writes a walk finding, leaves for a meeting note, resumes the same walk, then hands over the PDF. Read the IDs, checked owner and line, report count and downloaded text. The action tool response is scripted. Permissions, the confirmation card, the record write, the report and its download run in the application. The PDF must include the walk finding and omit the meeting discussion. The desktop sidebar is immediately clickable while a note saves. Its regression opens the walk during that save and checks that both records survive and that the walk stays open. Real-device microphone interruption remains a separate test.

## Returning to work offline, 12 December

A two-version browser replay using published bundles confirmed that the update kept IndexedDB, yet the saved note could not open offline. More than 80 runtime files had been requested and required code and styles had been evicted. The new acceptance case opens the same note before and after an installed update, disconnects and reloads. The offline shell includes the walk screen’s static imports and styles. Optional tools and media are fetched as needed.
