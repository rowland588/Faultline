# Camera in walking conversations

On the Notes menu start a line walk, or use the full-screen walk. Say where you are and then “Luna, just listen”. Watch for the listening indicator and check your first observation.

Use Photo inside the voice screen. The microphone pauses when opening the phone camera. Return to the same walk and tap Talk. Check the saved photo count. Say “Luna, that photo shows…” to caption the latest shot. The same note can also be opened in Text.

Review photo sends the selected image and up to two recent spoken or typed observations preceding it to Luna. Review new photos with Luna opts into this for subsequent camera shots in that voice view. An unsuccessful review leaves the image available for retry. Inspect the proposed reading and explicitly choose whether to include it in reports. This updates a building draft, never a finished edition. Older photographs have to be present in the same note on this device. An interrupted or unsaved photograph cannot be recovered from the voice session.

## Exercise

Run scripts/acceptance/luna-walk-camera.mjs with the standard synthetic Vite session, then repeat with HALL=1. The browser simulates the microphone, file picker and gateway including a failed review and retry. The walkJourney tests check that only approved readings follow their own photo into both report builders. Physical device capture, background suspension and real visual accuracy still require device testing.
