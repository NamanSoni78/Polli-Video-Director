# Bugfix Log

Every bug caught and resolved during R&D, local rendering, visual inspection, and testing:

## 1. `asset.shot.fitMode` Property Typo in `agent.ts`
- **Symptom**: During Visual QA self-healing when a critic finding requested `switch_to_contain`, `agent.ts` mutated `asset.fitMode` instead of `asset.shot.fitMode`, so the compositor filtergraph builder would not pick up the updated `contain` mode on re-render.
- **Fix**: Updated `agent.ts` to mutate `asset.shot.fitMode = "contain"` and verified the change in `tests/agent.test.mjs` Test #3 (`runs full quest-credit hybrid pipeline, uses -filter_complex_script, and self-heals on QA defect`).

## 2. Headless Chromium Zygote Hang in Container Sandbox
- **Symptom**: Invoking `chromium --headless` / `google-chrome --headless` inside the restricted container hung indefinitely (exit code 124) waiting on zygote/dbus/SSL initialization.
- **Fix**: Switched `skills/polli-video-director/scripts/director.mjs` to generate self-contained vector SVG (plus HTML wrapper) and rasterize via `python3` `cairosvg`, achieving `< 0.5s` per 1280x720 PNG frame with deterministic typography and zero browser hang.

## 3. SVG Chart & Diagram Label Overlap Caught via Visual Inspection
- **Symptom**: Manual inspection of `qa-contact-sheet-v1.png` for both demos revealed horizontal bar chart labels (`Warm Resolver Cache`, `Earth Open-Field Soil`, `Mars Aeroponic Loop`) colliding with bar tracks and value labels (`12 L/kg`), plus slightly tight card titles (`Recursive Resolver`) in the 3-node diagram.
- **Fix**: Widened `trackX` to `pad + 345`, enforced a minimum `barW` of `124px`, reduced chart label font size to `19px` and diagram card titles to `18px`, re-rendered both demos, and visually verified zero overlap across all 8 shots.

## 4. Node 18 `globalThis.crypto` Missing in `tests/agent.test.mjs`
- **Symptom**: `agent.ts` calls `crypto.randomUUID()` (global in Cloudflare Workers and Node 19+), causing 3/5 tests to throw `ReferenceError: crypto is not defined` under Node v18.20.4.
- **Fix**: Added `import { webcrypto } from "node:crypto"; if (!globalThis.crypto) globalThis.crypto = webcrypto;` to `tests/agent.test.mjs`. All 5/5 tests now pass.

## 5. Absolute Local Paths Leaked into `director-log.json`
- **Symptom**: `director.mjs` wrote absolute working directory paths into `examples/*/output/director-log.json`.
- **Fix**: Added a `path.relative(process.cwd(), fp)` helper in `director.mjs` and regenerated both demo outputs so all committed logs use clean, portable repository-relative paths.
