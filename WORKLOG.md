# Engineering Worklog

## 2026-12-14 — Research, Build, Visual QA & Verification

1. **Deep Platform Research**:
   - Read Pollinations Quest `#22497`, `BUILD_YOUR_OWN_AGENT.md`, live `polli` `SKILL.md`, live `/mcp`, `/text/models`, `/image/models`, and `/audio/models`.
   - Audited Pollinations production runtime source (`enter.pollinations.ai/src/services/code-agent*.{ts,js}`, `apps/mcp/ffmpeg/{worker.js,Dockerfile,ffmpeg.js}`, `apps/mcp/visuals/worker.js`, `apps/mcp/computer/src/server.ts`, `packages/mcp/src/server.js`).
   - Identified 8 concrete hosted-platform constraints (1,024-char `ffmpeg` arg cap, zero fonts in `ffmpeg` Alpine image, 16-call `mcp.tools()` cap, 64 KiB `agent.ts` limit, etc.) and documented all with repros and fixes in `PROBLEMS_REPORT.md`.

2. **Upstream Skills Vendoring (Unchanged)**:
   - Vendored `polli` (MIT), `heygen-com/hyperframes` (Apache-2.0), `kajisho5/ffmpeg-skill` (MIT), and `adithya-s-k/manim_skill` (MIT) byte-for-byte unchanged with `LICENSE` files and SHA-256 verification hashes in `CREDITS.md`.

3. **Hosted Code Agent (`agent.ts`)**:
   - Implemented 5-stage CodeAct director pipeline (`51,508` bytes, safely under the `65,536`-byte Cloudflare Worker cap).
   - Added `sucrase` test harness (`tests/agent.test.mjs`) matching `code-agent.ts:137-140` (`{ transforms: ["typescript"], disableESTransforms: true }`) covering greeting short-circuit, quest-credit hybrid pipeline + `-filter_complex_script` + Vision QA self-healing, optional paid video clip + music SSE streaming, and upstream skill integrity.
   - All **5/5 tests passing** (`npm test`, 512ms).

4. **Local Code Compositor (`skills/polli-video-director/scripts/director.mjs`) & Two Demo Videos**:
   - Built deterministic SVG/HTML (`cairosvg`) + FFmpeg + `polli` CLI compositor with automated `signalstats` YAVG luminance telemetry, duration drift check, contact sheet extraction, and self-healing loop.
   - Rendered **Prompt 1** (*How DNS Resolves a Domain in 40 Milliseconds*, 4 shots, `1280x720`, `30fps`, `20.47s`) with `--qa-drill`: QA caught Shot 1 underexposure (`YAVG=1.2 < 26.0`), patched exposure (`eq=brightness=0.05:contrast=1.06`), re-rendered `final.mp4`, and verified `YAVG=47.7 (PASS)`.
   - Rendered **Prompt 2** (*Inside a Mars Hydroponic Greenhouse in 2045*, 4 shots, `1280x720`, `30fps`, `20.67s`): passed all QA checks on Cut v1 (`YAVG` 39.5–46.0).
   - Visually inspected contact sheets, fixed SVG chart/diagram label overlap, re-rendered both demos, and confirmed crisp zero-overlap frames.
