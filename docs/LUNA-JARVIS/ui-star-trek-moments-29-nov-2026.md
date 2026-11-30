# Luna UI — Star Trek moments (29 Nov 2026)

**Rowland:** How Luna **brings up tools** and **layers** them must feel like **futuristic film** moments (Star Trek, and **Jarvis** in particular): you **talk**; she **manages** the system. Not a settings form. End-to-end script: [Jarvis project loop](project-loop-29-nov-2026.md).

**Status:** product design only. **No go** until Rowland approves build slices. Presentation only must not change figures, routes, or capabilities without the gate.

## What “Star Trek” means here (testable, not vague)

| Moment | Person sees | Person does | Under the hood (unchanged rules) |
|---|---|---|---|
| **Summon the library** | A deck or constellation of **tool cards** emerges from Luna’s space (not Factory rails) | Names or picks tools | Catalogue read in code; cards show real tool names and “built / to build” truth |
| **Compose the tool set** | Chosen tools **travel** into a **project stack** or orbit — *“This is your tool set”* | Confirms or sends one back | Metadata persisted on project save; no tool runs yet |
| **Layer the engagement** | **Planes slide**: client workspace → project → dashboard → one tool opening in the work pane | Speaks; watches layout settle | Work pane still the **real** Faultline page |
| **Open a tool** | Card **expands** or **docks**; work pane materialises beside conversation | Uses the tool manually | Same URL/capability path as today |
| **Dashboard breathes** | Tiles **fill in** as records complete (not spinner fiction) | Glances; taps through to source | Readers only; figures from code |
| **Data meets observation** | Two layers **align** (site note vs linked file headline) with clear apart/evidence words | Reads; asks follow-up | G3/G4 guards; no invented X vs Y |
| **Camera / evidence** | Capture **drops in** as a lit panel; handover **swoops** to mark-up on the problem | Takes photo; marks on sheet | Device camera; `show_work` to real UI |

## Principles

1. **Calm power** — few controls (`docs/DESIGN.md` simplicity); motion **explains** state change, not decoration.
2. **Luna speaks; the UI shows** — her first words can land while a layer animates (voice + motion in sync).
3. **Reduced motion** — respect `prefers-reduced-motion`: same information, instant layout, no orbit/travel (`LUNA-LOOK.md` precedent).
4. **Never Fake Trek** — no HUD numbers the app did not work; empty slots say *not run yet*.
5. **Luna Sunrise stays home** — orb, sky, feminine colleague on `#/ai` (`data-luna-product`); Star Trek layering is **composition** on top, not Factory minimal v2 bleeding in.
6. **Phone** — one column: conversation first; layers **stack** with clear back, 44 px targets; no sideways clutter.

## Anti-patterns (would break the illusion and the app)

- Dumping the whole Tools gallery into chat as infinite scroll.
- Animating figures that are not yet in a record.
- Replacing confirm cards with silent auto-writes.
- Starfield gimmicks that fight readability or contrast (`visual-identity`).

## Build slices (when go)

1. **Tool set composition** — founding conversation + motion spec + acceptance stills/video.
2. **Project dashboard reveal** — empty → partial → complete states driven by real record hooks.
3. **Work pane dock** — transition from card to live tool page (existing `AI-OPERATING` work pane).
4. **Observation vs data layer** — two-panel compare with evidence labels.

Cross-refs: [Control panel architecture](control-panel-architecture-29-nov-2026.md), [Luna product vision](one-product-vision-28-nov-2026.md), repo `docs/LUNA-LOOK.md`, `docs/LUNA-PRODUCT.md`.

*Coordinator capture for T‑76.*