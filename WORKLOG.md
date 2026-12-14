# Engineering Worklog

## 2026-12-14 — v1 Research & Build
- Audited Pollinations Quest `#22497`, `BUILD_YOUR_OWN_AGENT.md`, live `/models` & `/mcp`, and production runtime source (`enter.pollinations.ai` & `apps/mcp/*`).
- Vendored 4 unchanged upstream skills (`polli`, `hyperframes`, `ffmpeg-skill`, `manim-composer`) with licenses and SHA-256 hashes.
- Wrote `PROBLEMS_REPORT.md` documenting 8 verified hosted-platform limitations.

## 2026-12-14 — v2 Quality Upgrade, Model Stack Alignment & Deep Bug Audit
- **Live Model Verification**: Queried `gen.pollinations.ai/{image,text,audio}/models` and upgraded both `agent.ts` and `director.mjs` to exact live IDs:
  - LLM + Vision QA: `openai/gpt-6-luna` (quest-credit, vision-capable)
  - Image keyframes: `openmoss/moss-image` (quest-credit, `$0.004/img`)
  - Narration TTS: `microsoft/mai-voice-2.1-flash` (quest-credit, 23 languages, friendly voice aliases)
  - Optional paid AI video clips: dual routing via `minimax/minimax-h3` (hero shot) + `alibaba/wan-2.2-fast` (fast motion shot)
- **Low-Budget Script-Animation Mode (Default)**: Added supersampled 2× cosine-eased FFmpeg camera scripts (`dolly_push`, `zoom_in`, `zoom_out`, `pan_left`, `pan_right`, `tilt_up`, `tilt_down`) so stills animate smoothly at `$0` video-model cost.
- **Bug Fixes**: Fixed `xfade` audio drift via `adelay` + `amix`, added Pass-2 Vision QA verification on Cut v2, added `.srt` sidecar publishing in `agent.ts`, fixed `visuals` fallback `fitMode`, wrapped non-streaming errors cleanly, fixed `--with-video` CLI parsing, upgraded SVG frames to studio glass/grid aesthetic, and replaced raw offline sine audio with warm low-passed chord pads.
- **Verification**: All **6/6 tests** pass (`npm test`), `agent.ts` is `63,690` bytes (`< 65,536`), and both regenerated demos (`27.53s` DNS + `28.47s` Mars) passed visual inspection with zero text overlap and verified QA self-healing (`YAVG 1.1 -> 47.9`).
