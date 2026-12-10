/* LUNA'S TRUSTED INVESTIGATION REPORT — additions to the report kit (lib/data). The findings model (model) is filled from the walk
 * (fromWalk) and, when she has read it, from her extraction (extract); the sums are code (maths); the drawings are code (drawings); the
 * checks run before anything is handed over (checks); and the investigation is poured into the kit's own report (toReport), which the
 * kit's PDF, HTML and Word builders draw. No layout of its own. */
export * from './model';
export * from './maths';
export * from './checks';
export * from './houseRules';
export { investigationFromWalk, figuresIn, stageIn, wastesIn, type WalkLine, type WalkMeta } from './fromWalk';
export { EXTRACTION_SCHEMA, applyExtraction, extractionPrompt, readExtraction, type Extraction } from './extract';
export { investigationReport, reportCalc, photoKey, targetStageOf, shorten } from './toReport';
