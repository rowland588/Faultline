/* Factory Science films. The file is in storage, played for a signed-in person.
 * The id is the storage name. Not a public copy. */
export const FACTORY_SCIENCE = [
  { id: "comp-variation", title: "Process Variation in 6 Minutes - Accuracy, Control Charts, Cp vs Cpk", about: "Process Variation in 6 Minutes - Accuracy, Control Charts, Cp vs Cpk" },
  { id: "e04", title: "How to Cut Lead Time with Little's Law", about: "How to Cut Lead Time with Little's Law" },
  { id: "e05", title: "How Pack Weight Spread Creates Giveaway", about: "How Pack Weight Spread Creates Giveaway" },
  { id: "e07", title: "How to Find Your Factory Bottleneck", about: "How to Find Your Factory Bottleneck" },
  { id: "e08", title: "How to Turn Faster Changeovers into Real Capacity", about: "How to Turn Faster Changeovers into Real Capacity" },
  { id: "e09", title: "How to Find Small Stops and Rank Losses", about: "How to Find Small Stops and Rank Losses" },
  { id: "e12", title: "How to Read a Control Chart - When to Act", about: "How to Read a Control Chart - When to Act" },
  { id: "e15", title: "How to Cut Breakdown Time - Fix the Waiting", about: "How to Cut Breakdown Time - Fix the Waiting" },
  { id: "e19", title: "How Giveaway Breaks Your Bill of Materials", about: "How Giveaway Breaks Your Bill of Materials" },
  { id: "e20", title: "How to Do 5 Whys Properly", about: "How to Do 5 Whys Properly" },
  { id: "e26", title: "How to Roll Out Short Interval Control", about: "How to Roll Out Short Interval Control" },
  { id: "e36", title: "How to Write Standard Work People Follow", about: "How to Write Standard Work People Follow" },
  { id: "e37", title: "How to Turn Cleaning into Inspection (TPM)", about: "How to Turn Cleaning into Inspection (TPM)" },
  { id: "e38", title: "How to Check Your Scale with a Gauge R&R Study", about: "How to Check Your Scale with a Gauge R&R Study" },
  { id: "e39", title: "How to Balance a Line to Takt Time", about: "How to Balance a Line to Takt Time" },
  { id: "e40", title: "How to Map a Value Stream", about: "How to Map a Value Stream" },
  { id: "e41", title: "How to Plan Runners, Repeaters and Strangers", about: "How to Plan Runners, Repeaters and Strangers" },
  { id: "ep01", title: "How to See the Cost of Process Spread", about: "How to See the Cost of Process Spread" },
  { id: "ep02", title: "How to Find Your Line's Hidden Factory", about: "How to Find Your Line's Hidden Factory" },
  { id: "ep03", title: "How to Shorten a Changeover - Time and Sequence", about: "How to Shorten a Changeover - Time and Sequence" },
  { id: "episode1-pilot", title: "Episode 1 - Spread and giveaway", about: "Episode 1 - Spread and giveaway" },
  { id: "s01", title: "Final Yield vs Rolled Throughput Yield (RTY)", about: "Final Yield vs Rolled Throughput Yield (RTY)" },
  { id: "s03", title: "Takt Time vs Cycle Time vs Lead Time", about: "Takt Time vs Cycle Time vs Lead Time" },
  { id: "s05", title: "How to Average Percentages Correctly (Scrap Rate)", about: "How to Average Percentages Correctly (Scrap Rate)" },
  { id: "s06", title: "OEE vs TEEP - What Is the Difference", about: "OEE vs TEEP - What Is the Difference" },
  { id: "s07", title: "How to Cut Changeover Time by Changing the Run Order", about: "How to Cut Changeover Time by Changing the Run Order" },
  { id: "s08", title: "Percent vs Percentage Points in a Business Case", about: "Percent vs Percentage Points in a Business Case" },
  { id: "s09", title: "Cp vs Cpk - Potential vs Actual Capability", about: "Cp vs Cpk - Potential vs Actual Capability" },
  { id: "s12", title: "Accuracy vs Precision - Why Your Scale Needs Both", about: "Accuracy vs Precision - Why Your Scale Needs Both" },
  { id: "s34", title: "How to Calculate the Number of Kanban Cards", about: "How to Calculate the Number of Kanban Cards" },
  { id: "s35", title: "RPN vs Real Risk in FMEA", about: "RPN vs Real Risk in FMEA" },
  { id: "s36", title: "The Difference Between Batching and Levelling", about: "The Difference Between Batching and Levelling" },
  { id: "s37", title: "The Difference Between Checking and Mistake-Proofing", about: "The Difference Between Checking and Mistake-Proofing" },
  { id: "s38", title: "Mean vs Median Downtime - Average vs Typical Stop", about: "Mean vs Median Downtime - Average vs Typical Stop" },
  { id: "s39", title: "Machine vs Line Availability - Why Lines Run Worse", about: "Machine vs Line Availability - Why Lines Run Worse" },
  { id: "s40", title: "Utilisation vs Efficiency vs Productivity", about: "Utilisation vs Efficiency vs Productivity" },
  { id: "s41", title: "The Difference Between Service Level and Fill Rate", about: "The Difference Between Service Level and Fill Rate" },
  { id: "s42", title: "How to Read Mean Time Between Failures", about: "How to Read Mean Time Between Failures" },
  { id: "s43", title: "The Difference Between Control Limits and Specification Limits", about: "The Difference Between Control Limits and Specification Limits" },
  { id: "s44", title: "The Difference Between Inventory Turns and Days of Cover", about: "The Difference Between Inventory Turns and Days of Cover" },
  { id: "s45", title: "How the Ideal Rate Decides Your OEE", about: "How the Ideal Rate Decides Your OEE" },
  { id: "s46", title: "How Utilisation Drives Queues", about: "How Utilisation Drives Queues" },
  { id: "s47", title: "The Difference Between Line Fill and Order Fill", about: "The Difference Between Line Fill and Order Fill" },
] as const;

const skip = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'film', 'video', 'about', 'how']);

export interface LibraryFilm { id: string; title: string; about: string }

/** A Factory Science film whose title contains the words of the ask. */
export function findLibraryFilm(subject: string): LibraryFilm | undefined {
  const words = subject.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !skip.has(w));
  if (!words.length) return;
  let best: { film: LibraryFilm; score: number } | undefined;
  for (const film of FACTORY_SCIENCE) {
    const hay = `${film.title} ${film.about}`.toLowerCase();
    const score = words.filter(w => hay.includes(w)).length;
    if (score === 0) continue;
    if (score === words.length || score >= 2) {
      if (!best || score > best.score) best = { film, score };
    }
  }
  return best?.film;
}
