# Luna • memory and evidence

Release candidate for the consultant workspace. Uses optional fields in the existing owner and customer scoped plan JSON. No data migration or background recording.

## Try it

In a visual tree select a node and open Ask Luna, or use My work → Start with Luna. Say “Record a decision to repeat the night sample” or “Record a question about scale calibration”. Use Memory & evidence to review, resolve or remove entries before saving. These commands change the draft only. Entries never create commitments.

Link an analysis for a dated snapshot of up to six numeric totals plus row counts and available caveats. Check the original result for filters and complete details. Other files are references only. Readings are manually entered in recording order. Use identical metric names and units on the same node for like-for-like readings. A change alone cannot establish cause.

Save and reopen the same branch. Ask “What did we decide?”, “What questions are open?” or “What evidence do we have?” for local recall. The private daily briefing can answer across this customer. Recent entries go to Luna for discussion, limited to 24 in an editor or 30 in a briefing. Unlinked branches are excluded. The optional conversation switch retains up to eight messages of 2,000 characters each per plan. Turn it off and save to clear them. Always review generated materials before sharing.

During a model request choose Interrupt to start a new spoken turn. Briefings display streaming text where supported. Edits wait for a complete response and approval.

## Verification

Run scripts/acceptance/luna-memory.mjs against the acceptance Vite server with synthetic credentials. Also run luna-private-day, luna-my-work, luna-visual-tree and luna-work-talk. Automated checks simulate speech, model and tracker storage. Verify microphone quality and live response time on the target headset separately.
