# Bugfix Log

Every bug caught and resolved during R&D, code audit, local rendering, visual inspection, and testing:

## 1. Audio-Video Drift & End-Clipping on `xfade` Overlap (`agent.ts` & `director.mjs`)
- **Symptom**: Video shots overlapped by `td` seconds at each `xfade`, while narration audio used sequential `concat=n=N:v=0:a=1,atrim=0:${elapsed}`. By Shot 4, narration drifted ~1.5s behind the visual cut and the end of the final narration was clipped by `atrim`.
- **Fix**: Pre-computed exact `xfade` start offsets (`shotStarts[i]`) and switched audio assembly to `adelay=${delayMs}|${delayMs}` + `amix=inputs=N:duration=longest:normalize=0` + `loudnorm`, keeping every narration line and `.srt` cue 100% frame-locked to its shot.

## 2. Missing Camera Motions & Subpixel `zoompan` Shimmer (`agent.ts` & `director.mjs`)
- **Symptom**: `director.mjs` ignored `pan_left`, `pan_right`, `tilt_up`, `tilt_down`, and `dolly_push`, and ran `zoompan` at 1× resolution causing subpixel shimmer; `agent.ts` pan offset was only 20px on a 2560px canvas.
- **Fix**: Implemented `buildMotionExpr` with 2× supersampling (`scale=${w*2}:${h*2}`) and smooth cosine ease-in-out (`0.5*(1-cos(PI*min(1,on/frames)))`) across 7 camera moves, powering Low-Budget Script-Animation Mode.

## 3. `visuals` MCP Fallback Left `fitMode: "contain"` on AI Images (`agent.ts`)
- **Symptom**: When `renderChart`/`renderDiagram`/`renderTable` failed and fell back to `generateImage`, the shot kept `fitMode: "contain"` (letterboxed static bars) instead of full-bleed camera motion.
- **Fix**: Reset `shot.engine = "ai_image"` and `shot.fitMode = "cover"` on fallback.

## 4. Missing Vision QA Pass-2 Verification After Self-Healing (`agent.ts`)
- **Symptom**: After re-rendering healed Cut v2, `agent.ts` logged "verified" without running a second Vision QA pass on Cut v2's contact sheet.
- **Fix**: Added Pass-2 `runVisualQa` on Cut v2's contact sheet so the report logs real before/after scores.

## 5. Missing `.srt` Sidecar Publishing & Unhandled Non-Streaming Errors (`agent.ts`)
- **Symptom**: `agent.ts` did not generate/publish `subtitles.srt` via `computer` MCP, and non-streaming requests lacked a `try/catch` wrapper.
- **Fix**: Added exact `xfade`-aligned `.srt` generation + `computer` MCP publishing in the same compositor step, and wrapped non-streaming execution in `try/catch` returning clean Responses API `status: "failed"` JSON.

## 6. Unparsed `--with-video` Flag & Harsh Offline Sine Audio (`director.mjs`)
- **Symptom**: `--with-video` was documented in `README.md` but ignored by `director.mjs`; offline demo audio used a raw dual sine wave.
- **Fix**: Added full `--low-budget`, `--with-video`, `--mode low-budget|hybrid|video`, and `--video-model auto|wan|h3` CLI parsing, and replaced the sine wave with a warm low-passed 3-note ambient chord progression.

## 7. Earlier v1 Fixes (`asset.shot.fitMode`, Chromium Hang, SVG Overlap, Node 18 `crypto`, Relative Log Paths)
- Fixed `asset.shot.fitMode = "contain"` typo in `agent.ts`.
- Replaced hanging headless Chromium with `python3` `cairosvg` rasterization (`< 0.5s`/frame).
- Widened chart label track (`pad + 345`) and minimum bar width (`124px`) after visual contact-sheet inspection caught text overlap.
- Added `globalThis.crypto ??= webcrypto` in `tests/agent.test.mjs` for Node 18 compatibility.
- Converted `director-log.json` output paths to portable repository-relative paths.

## 8. Live Production `FFmpeg deadline exceeded` on Hosted Container (`agent.ts` v2.2)
- **Symptom**: On live Pollinations runs, `2560x1440` `zoompan` + `unsharp` + `vignette` at `30fps` took `112s` (hitting `FFMPEG_MAX_RUN_MS = 110_000`) and timed out on Cut v1.
- **Fix**: Optimized hosted compositor to `24fps`, `1.15x` supersample (`1472x828`), removed CPU-heavy `unsharp`/`vignette` filters, and switched to `-preset ultrafast -crf 23` (~4–5× faster, ~20s render wall time).

## 9. Multi-Turn Follow-Up Prompt Pollution (`agent.ts` v2.2)
- **Symptom**: In multi-turn chat, sending `"give me video link"` or `"go"` concatenated the entire previous assistant transcript into the user prompt and re-ran the full video pipeline.
- **Fix**: Replaced flat text concatenation with `extractConversationTurns()` + `tryAnswerLinkFollowUp()`. Asking for the video link returns previously rendered URLs immediately at `$0` (0 LLM/MCP calls), and replying `"go"` after `--dry-run` cleanly renders the previous user prompt without assistant prose.

## 10. `loudnorm` 96 kHz Audio Upsampling (`agent.ts` & `director.mjs` v2.2)
- **Symptom**: Live `ffprobe` showed `aac, 96000 Hz, stereo` because FFmpeg's `loudnorm` filter internally upsamples to 192/96 kHz unless resampled afterward.
- **Fix**: Appended `,aresample=44100` immediately after `loudnorm=I=-16:TP=-1.5:LRA=11` in both `agent.ts` and `director.mjs`.

## 11. `media.pollinations.ai` Browser Playback Confusion & Explicit `--image-only` Mode (`agent.ts` & `director.mjs` v2.2)
- **Symptom**: Direct Chrome tabs on `media.pollinations.ai/<uuid>` failed to play valid MP4s due to `CSP: default-src 'none'; sandbox`; users also wanted an explicit `--image-only` flag forbidding generative video models.
- **Fix**: Added first-class `--image-only` / `--mode=image-only` (default), printed raw direct URLs + `curl -L -o final.mp4` download commands, and documented the platform CSP issue in `PROBLEMS_REPORT.md` (#9).

## 12. `microsoft/mai-image-2.7-flash` `HTTP 400` on `1280x720` / `720x1280` (`agent.ts` & `director.mjs` v2.4)
- **Symptom**: Live calls to `pollinations:generateImage` with `microsoft/mai-image-2.7-flash` at `1280x720` silently failed and fell back to `openmoss/moss-image`. Direct API probing revealed two strict Azure Myceli constraints:
  1. Both `width` and `height` must be **`>= 768` pixels** (`height: 720` returns `HTTP 400: 'height' must be at least 768 pixels`).
  2. Both `width` and `height` must be **multiples of 16px** (`1365x768` / `1408x792` return `HTTP 400: MAI Image 2.7 Flash requires width and height to be multiples of 16px`).
- **Fix**: Added `getImageSizeForModel()` mapping `mai-image-*` requests to `1360x768` (16:9), `768x1360` (9:16), and `1024x1024` (1:1) while keeping the final FFmpeg output canvas at `1280x720` / `720x1280` / `1024x1024`. Also widened contain-mode diagram framing (`0.95x` canvas) and refined the dark-mode Vision QA rubric so crisp dark-mode Mermaid diagrams pass without unnecessary Cut v2 re-renders.
