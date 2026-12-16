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

## 2026-12-14 — v2.2 Live Production Hardening (Post-Live-Run Audit)
- Inspected live hosted runs (`aa4475c3-...` & `c2ff550d-...`) via `curl -sSI` + `ffprobe` + contact-sheet vision check.
- Fixed 5 live production issues:
  1. **Fast 24fps FFmpeg Compositor**: `1472x828` supersample + `-preset ultrafast -crf 23` (eliminates `FFmpeg deadline exceeded` 110s timeout).
  2. **Multi-Turn Chat Awareness**: `"give me video link"` returns prior URLs at `$0`; `"go"` after `--dry-run` renders only the prior user prompt.
  3. **44.1 kHz Audio Lock**: Added `,aresample=44100` after `loudnorm` in both `agent.ts` and `director.mjs`.
  4. **Explicit Image-Only Budget Mode**: `--image-only` / `--mode=image-only` default guaranteeing zero generative video model calls.
  5. **Direct MP4 Download Tip + `PROBLEMS_REPORT.md` #9**: Documented `media.pollinations.ai` `CSP: default-src 'none'; sandbox` header blocking Chrome's inline player and added `curl -L -o final.mp4` output.
- **Verification**: All **10/10 unit tests** pass (`npm test`), `agent.ts` is `57,997` bytes (`< 65,536`).

## 2026-12-14 — v2.3 MAI Image 2.7 Flash Default & Computer MCP Heavy-Edit Engine
- Switched default image model to `microsoft/mai-image-2.7-flash` (verified live on `gen.pollinations.ai/image/models`, `paid_only: false`) with automatic fallback chain `openmoss/moss-image` → `black-forest-labs/flux.1-schnell`, plus `--image-model=mai|moss|flux|<id>`.
- Added `--heavy-edit` + automatic `computer` MCP heavy-edit compositor fallback in `agent.ts`: when `--heavy-edit` is requested or `ffmpeg:runFfmpeg` hits a timeout/deadline error, `agent.ts` offloads media download, FFmpeg compositing, and `assets publish` directly to `computer:bash`.
- **Verification**: All **11/11 unit tests** pass (`npm test`), `agent.ts` is `61,778` bytes (`< 65,536`).

## 2026-12-14 — v2.4 MAI Image 2.7 Flash Zero-Error Dimension Lock
- Probed Azure Myceli (`microsoft/mai-image-2.7-flash`) directly and fixed `HTTP 400` dimension errors by mapping `16:9` -> `1360x768` and `9:16` -> `768x1360` (`>= 768px` and multiples of `16px`).
- Improved dark-mode diagram framing (`0.95x` canvas) and Vision QA rubric to prevent false-positive Cut v2 re-renders.
- **Verification**: All **12/12 unit tests** pass (`npm test`), `agent.ts` is `62,121` bytes (`< 65,536`).

## 2026-12-15 — v3.0 GPT-6.1 Terra Upgrade & Official Pollinations Studio (`polli-video-director.pollinations.app`)
- Upgraded primary planner & 6-point Vision QA Critic in `agent.ts` and `director.mjs` to `openai/gpt-6.1-terra` (fallbacks `openai/gpt-6-luna` → `z-ai/glm-5.3-flash`), with enhanced cinematography continuity rules and high-contrast diagram/chart guidance.
- Built `studio/index.html` matching Pollinations.ai's official visual system (`Fraunces` + `Inter` + `JetBrains Mono`, Warm Obsidian Dark / Warm Stone Light toggle, honey-gold `#f2c14e` accents), official `<polli-connect>` BYOP (zero manual `sk_` input), 3 custom `microsoft/mai-image-2.7-flash` Bee Director WebP illustrations (`35–38 KB` each), animated Bee Production Theater (floating pollen canvas, fluttering mini-bee SVG, scrolling filmstrip sprockets, 4-stage live stepper), and Blob-backed native MP4 playback bypassing `media.pollinations.ai`'s `sandbox` CSP.
- Deployed live to `https://polli-video-director.pollinations.app` via `PUT /account/sites/polli-video-director` (200 OK).
- **Verification**: All **12/12 unit tests** pass (`npm test`), `agent.ts` is `62,940` bytes (`< 65,536`).

## 2026-12-15 — v5.0 Dynamic GPT-6.1 Terra Tool-Calling Router & Pixel-Art Film Workstation
- Verified live that `openai/gpt-6.1-terra` natively supports OpenAI `tools` function calling on Pollinations.
- Upgraded `agent.ts` to route dynamically between conversational chat (`$0`), `get_session_links` (full multi-turn history scan), `plan_video`, and `produce_video`.
- Fixed `audioDurationSec` `NaN` calculation in Auto Heavy Computer MCP and added real-time SSE stage streaming.
- Built and deployed the Pollinations Pixel-Art Film Workstation (`studio/index.html`) with BYOP `<polli-connect>`, custom pixel-art Bee assets, interactive NLE timeline, and live streaming chat to `https://polli-video-director.pollinations.app`.

## 2026-12-15 — v6.0 YouTube-Grade Director (Exa MCP, ASS Subtitles, Auto Multi-Voice, PiP, DESIGN.md & Timeline Fix)
- **Live Exa Web Search MCP (`exa:web_search_exa`)**: Verified live JSON-RPC schema on `https://gen.pollinations.ai/mcp/exa` and added both conversational `web_research` tool calls and `--research=<query>` script grounding.
- **Burned-In Diverse Subtitles (`.ass`)**: Added 6 styles (`none`, `cinematic`, `youtube_bold`, `neon_box`, `minimal_lower`, `karaoke_gold`), 3 positions (`bottom`, `center`, `top`), and 3 sizes (`sm`, `md`, `lg`) rendered via `computer:bash` FFmpeg `ass=subtitles.ass`.
- **YouTube-Grade AI Editorial Control**: Added 11 camera motions (`dolly_push`, `zoom_in`, `zoom_out`, `pan_left`, `pan_right`, `tilt_up`, `tilt_down`, `ken_burns_diag`, `dramatic_punch`, `handheld_drift`, `static`), 11 transitions, 5 color grades, AI-decided **Picture-in-Picture (`pipPrompt`/`pipPos`)**, per-shot exact `durationSec`, per-shot `atempo` speed & `volume`, and **`--voice=auto` multi-character casting**.
- **Custom `DESIGN.md` Flavor Support**: Added `[Design Spec: ...]` parsing in `agent.ts` and a dedicated `DESIGN.md` panel (`.md` upload + `"AI Draft"` button) in `studio/index.html`.
- **Fixed Stale Timeline Bug**: Starting a fresh video production now archives the previous cut and immediately resets the NLE timeline & shot bin to `00:00:00:00 · PLANNING FRESH CUT...` until Stage 1 streams the new shots.
- **Verification**: All **20/20 unit tests** pass (`npm test`), `agent.ts` is `65,331` bytes (`< 65,536`), and v6.0 `studio/index.html` is deployed live on `https://polli-video-director.pollinations.app` (`HTTP/2 200`).

## 2026-12-15 — v7.0 True Autonomous ReAct Agent, Dynamic Subagent Squad (up to 6) & Live Agent Activity Workstation
- Upgraded `agent.ts` (`63,605` bytes `< 65,536`, **23/23 tests passing**) to a true multi-step GPT-6.1 Terra ReAct tool-calling loop with 6 tools (`get_session_links`, `web_search`, `delegate_subagents` up to 6 parallel specialists, `save_design_spec`, `plan_video`, `produce_video`) and ZERO accidental fallthrough to rendering on questions or `DESIGN.md` drafting.
- Added **Dynamic Mode (`mode=dynamic`)** where AI decides shot-by-shot between MAI Image 2.7 Flash vs AI Video (`minimax-h3`/`wan-2.2-fast`), removed Dry-Run from Studio Engine, and added **`Auto`** default Target Length.
- Replaced the static Studio hero block with a **Dynamic Live Agent Activity Canvas** showing real-time agent decisions, Exa research, live **Subagent Squad cards (up to 6)**, and 1-click **"Apply to DESIGN.md"**.
- Deployed v7.0 Studio live to `https://polli-video-director.pollinations.app`.

## 2026-12-15 — v7.3 FFmpeg AAC `NaN/+-Inf` Bugbounty & Studio Error Preservation
- **Fixed FFmpeg AAC `Input contains (near) NaN/+-Inf` (`-22 Invalid argument`)**: Replaced `loudnorm=I=-16:TP=-1.5:LRA=11` (which divides by zero / emits `NaN` on `apad` silence & `amix` transitions) with `acompressor=threshold=-18dB:ratio=3:attack=10:release=120,alimiter=limit=0.95`, locked every audio node to `aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo`, clamped `atempo` (`0.65..1.6`) and `volume` (`0.2..2.0`), fixed `aloop` `size=2646000`, enforced monotonic `xfade` offsets, and added automatic ASS-free fallback inside `computer:bash` if `libass` lacks a font.
- **Verified with Real FFmpeg 5.1.9 Encode**: Tested `filtergraph.txt` + `subtitles.ass` + PiP + `atempo=1.15` + `anullsrc` silent audio + music BGM — exited `0` with `aac 44100 Hz` and `0` NaN errors.
- **Fixed Studio Chat Error Preservation**: Errors occurring mid-stream no longer hide already-streamed shot plans or subagent cards.
