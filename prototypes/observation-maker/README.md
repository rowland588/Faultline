# Catch the difference

Working offline research prototype. Different accounts of a line stop can predict the same counts and disagree about event order. A team describes two to six accounts using the same two to nine observable signals. The maker exhaustively finds the smallest set of signals that preserves every distinction available in these predictions. For a recalled incident it computes an adaptive sequence of binary order questions with the smallest worst-case number of comparisons, among the unobserved pairs.

Run `python prototypes/observation-maker/build.py instrument.html` and open the resulting file. Create your own account orders, record an incident without displaying the account names, print a blank instrument or review the saved evidence. Unseen signals stay unknown. Ties, contradictions, corrections and indistinguishable accounts are explicit. The result is consistency with the recorded order. It does not validate a causal mechanism. One event name represents one occurrence per incident. Data is held by the browser on the device. Export a record before clearing local storage.

The phone replay tested three hidden event orders, a missed signal, a tie, equivalent predictions, a new two-event study, correction and reopening. This prototype is independent of customer data and the production chat until explicitly integrated. The separate paper-sheet capability is reachable from Luna chat.

There is related work on distinguishing test sequences and on event-log conformance. Worldwide novelty has not been established.

Generate the separate clipboard sheet and its calculation workbook with `python prototypes/observation-maker/line_sheet.py output` (ReportLab and XlsxWriter). On the Review sheet, declare the product, waste stream and running speed unit. The chart and descriptive correlation use only paired rows marked Include with valid readings. Overall waste percentage is weighted by material input.

The Excel download used by Luna is the generated workbook in `src/assets/speed-waste-study.xlsx`. Regenerate it with the script above and copy the workbook there when the study changes. Time plots use independent observation timestamps and a shared clock scale.

Regenerate the general numeric-pair workbook using `python prototypes/observation-maker/paired_workbook.py src/assets/paired-study.xlsx`. Luna binds field names as XML text. The calculation ranges and chart definitions come from the workbook generator.
