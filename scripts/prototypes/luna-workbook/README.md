# Luna workbook prototype

A working mock-up of one real customer journey, built against Luna revision `731f98bc70bae5b056fb223babefe73cc9e7beef`. The workbook parser, grouped calculation and London weekly due-time logic are imported from that revision. A loopback fixture server, a SQLite project record and a small set of text requests stand in for the production conversation, identity, storage and scheduler. All data is fictional. There are no network connectors, credentials or model calls in this demonstration.

## Try the proof

Open **Luna-workbook-walkthrough.html** from the evidence folder. Pick any of the eight moments in the recording. The saved work tabs, workbook evidence and guide exercise are interactive. The figures were captured from the browser and worker run.

To use the working prototype from the standalone zip, extract it, open a terminal in its folder and run the following command with Node 22+ and Python 3.10+ installed. Python needs the Europe/London timezone database.

```sh
python server.py --state ./sample-state
```

Open http://127.0.0.1:4327 and choose **Connect sample workbook**. Ask for downtime or a guide, then ask for a customer report. Ask Luna to track the result every Monday and confirm. The sample clock starts on Sunday 13 December 2026. A separate browser context can reopen the same project. Both fictional projects belong to this local demonstration. Their URLs are fixture selectors and provide no production authentication.

## Prove the closed-browser refresh

Close all browser windows. Keep the server running. Replace `sample-state/Juniper.xlsx` with `fixtures/revised.xlsx`. Put `2026-12-14T08:00:00+00:00` in `sample-state/clock.txt`. The independent worker reads the amended file. Reopen the project. The original report still holds 105 minutes for 30 November–6 December. The dashboard now shows 130 minutes for 7–13 December. Before the amendment, that second week held 85 minutes. The extra event was 45 minutes on Line B. Browser requests only read saved state when the dashboard opens.

For the device-only example open /?site=Alder and select **Open sample on this device** with one of the supplied fixtures. The bytes stay in the browser’s IndexedDB. Another browser can reopen a saved result. Recalculation there requires the matching original, checked by its SHA-256 fingerprint. The unattended tracking request explains why a connection is required.

## Rebuild and repeat the automated run

From this folder with an installed Luna checkout at /path/to/Faultline, run the following commands. The standalone zip already contains both generated engine bundles. The repository copy contains sources only. The browser proof uses the checkout’s Playwright dependency and a local Chromium executable. Set CHROMIUM_PATH to change its location.

```sh
node build.mjs /path/to/Faultline
node verify.mjs /path/to/Faultline ./evidence
```

The test creates a fresh database in a temporary directory, closes the desktop browser, restarts the service, changes the source, advances the clock, verifies the saved refresh before opening a clean phone-sized browser, and checks source and project isolation. It produces the standalone walkthrough, PDF, images and structured results. The original and revised fixtures are real Excel workbooks. The optional fixture generator uses openpyxl.

## Production handoff

Use the normal chat and voice request path to preserve intention when a source arrives. Keep the shared workbook engine and permissions. Bind the report, source revision and tracking recipe to one authorised project and schedule. Move the supported connected-source refresh into the production standing-job runner, then repeat the same scenario through a signed-in browser and scoped connector. Use the same-project and second-project assertions, close the first device, verify persistence in Supabase and repeat with voice input. The mock-up establishes the behaviour and expected figures. It does not evaluate speech, general model reasoning, production access control or a live Microsoft connection.
