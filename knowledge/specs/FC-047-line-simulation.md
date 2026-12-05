# FC-047 — Line simulation: stops, a buffer and the output

**Catalogue:** FC-047 · **Knowledge:** `knowledge/methods/capacity/simulation.md` · **Status:** built 3 December 2026 as a calculator for two machines and one buffer.

## 1. Purpose
Stops, speeds and a buffer interact. Adding the rates misleads.

**Scope.** Two machines in series and the packs that can sit between them. Each minute a running machine may stop. A repair is drawn around the mean repair. The first machine fills the buffer. The second empties it, and that is the output. The result is the mean, a low shift, a high shift and the spread, over at least thirty shifts, with the seed kept. Not a line longer than two, a changeover, a shared crew, stops read from the log, or a forecast of the next shift.

## 2. Users and scenarios
An engineer asking what a buffer is worth before it is built. (1) A filler at 100 a minute and a labeller at 90, stopping on average every 60 and 90 minutes, repairs of 4 and 6 minutes, 600 packs between them, 200 shifts. (2) A short shift with a small buffer, to see the same engine on different times.

## 3. Method selection
Time-stepped Monte Carlo, the shape in `scripts/knowledge/cases-capacity.py`. Not Kingman’s one-station formula, and not a discrete-event model of a whole factory.

**Established · assumed · chosen.**
- *Established:* while a machine is up it stops with chance 1 divided by the minutes between stops. A repair is an exponential draw about the mean, counted in whole minutes. The no-stop case is exact: 5 a minute into a buffer of 20, taken at 4 a minute for 10 minutes, is 40. The worked counts are this engine’s (`src/lib/ie/lineSim.ts`). The knowledge case used NumPy, so the counts are not the same stream.
- *Assumed:* failures while running are memoryless, and a minute is short enough when the question is packs in a shift.
- *Chosen:* two hundred shifts unless said otherwise; seed 3 unless changed; a neutral verdict; the picture keeps the stops and changes only the buffer.

## 4. Inputs
Minutes in the shift (1–720). Packs that can sit between them (zero or more). Shifts to run (30–500, default 200). Seed (default 3). Each machine: a name, packs a minute while running, minutes between stops (at least 1), and how long a stop lasts (at least 1).

## 5. Data suitability
The times between stops must be measured. The page does not read the stop log and does not fill a typical time in. A time under a minute is refused, because the step cannot see it. Fewer than thirty shifts is refused.

## 6. Calculations
For each minute of each shift: draw a stop, count a repair down, fill the buffer up to its cap, empty it up to the second rate. Repeat. Mean, sample standard deviation, the 10th and 90th of the sorted shifts, and the second rate times the minutes as the ceiling if nothing stopped.

## 7. Outputs
Verdict, for the first worked example, “40,327 packs”. The sentence with the mean, the low and high shifts, and the ceiling. Tiles for a typical shift, a low shift, a high shift, the spread, the ceiling, and the minutes the second machine waited. A picture of mean output against buffer size.

**The report.** The calculation paper from this definition: the sentence, the tiles, the working, the picture, and what it does not say.

## 8. Manufacturing usability
Twelve boxes, two of them names. The answer is a range a person can say in a meeting. Changing the buffer and asking again is the what-if. One column on a phone.

## 9. Failure handling
A blank needed box is named and the result is withheld. A time between stops under a minute is withheld. The page says a typed guess is not a measurement, and still shows the range of that guess rather than inventing a measured one.

## 10. Integration
A calculator on the shared shape, opened at `/calc/line-simulation`. It does not write the line’s capacity, the stop log, or the loss count.

## 11. Verification
**Acceptance criteria.** `calc-shape.mjs` types both worked examples and reads the sentence, the verdict and the tiles. `src/lib/ie/__tests__/lineSim.test.ts` holds the no-stop case, an empty buffer, and that the same seed repeats while a larger buffer does not make less.

## 12. Maintainability
The arithmetic is `src/lib/ie/lineSim.ts`. The words are `src/tools/calc/defs/line-simulation.ts`. A longer line would be a new engine, not a quiet change to this one.
