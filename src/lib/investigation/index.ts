/* LUNA'S TRUSTED INVESTIGATION REPORT — the engine. The model is filled from the walk (fromWalk) and, when she has read it, from her
 * extraction (extract); the sums are code (maths); the pages are planned (layout) and drawn (html, svg) by code; the checks run before
 * anything is handed over (checks). The PDF is drawn from the same pages in the browser (pdf); Word from the same order (toReport). */
export * from './model';
export * from './maths';
export * from './layout';
export * from './checks';
export * from './houseRules';
export { investigationHtml, sourceTag, targetStageOf, type Picture, type RenderInputs } from './html';
export { investigationFromWalk, figuresIn, stageIn, wastesIn, type WalkLine, type WalkMeta } from './fromWalk';
export { EXTRACTION_SCHEMA, applyExtraction, extractionPrompt, readExtraction, type Extraction } from './extract';
export { investigationReport } from './toReport';
