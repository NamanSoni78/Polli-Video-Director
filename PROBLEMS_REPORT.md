# Pollinations Hosted Code Agent & MCP Platform — Problems Report

> **Context**: Filed as part of Community Quest [#22497](https://github.com/pollinations/pollinations/issues/22497) (*Video Director: an agent that turns a prompt into a finished video, built from open-source skills*). Every limitation below was verified directly against the live `pollinations/pollinations` codebase (`enter.pollinations.ai` and `apps/mcp/*`) while building [`NamanSoni78/Polli-Video-Director`](https://github.com/NamanSoni78/Polli-Video-Director).

---

## Executive Summary

Building a multi-shot, code-composited video director with visual QA on Pollinations' hosted code agent platform is **possible**, but hits **8 concrete platform constraints** that are either undocumented or require non-obvious workarounds. Below is each problem, its exact source location, reproduction steps, how `Polli-Video-Director` works around it today, and the recommended upstream fix.

| # | Severity | Area | Root Cause | Exact Source Location |
|---|---|---|---|---|
| 1 | **High** | `ffmpeg` MCP | 1,024-char per-argument Zod limit rejects `-filter_complex` graphs | `apps/mcp/ffmpeg/worker.js:296` |
| 2 | **High** | `ffmpeg` MCP | Alpine container ships **zero font packages**, breaking `drawtext` / `subtitles` / `ass` | `apps/mcp/ffmpeg/Dockerfile:1-8` |
| 3 | **High** | Code Agent Runtime | `mcp.tools()` enforces a hard **16-call cap** per request, too low for multi-shot media pipelines | `enter.pollinations.ai/src/services/code-agent-ai.ts:61-64` |
| 4 | **Medium** | Code Agent Runtime | Single-file `MAX_SOURCE_BYTES = 65_536` (64 KiB) cap & no native `skills/` bundling | `enter.pollinations.ai/src/services/code-agent.ts:26` |
| 5 | **Medium** | `computer` MCP | No Node.js/Python/Chromium in bash & `/tmp` wiped between calls, blocking Manim / Hyperframes rendering | `apps/mcp/computer/src/server.ts` |
| 6 | **Medium** | `machines` MCP | Hosted agents cannot call `machines` MCP (agent tokens lack account permissions) | `BUILD_YOUR_OWN_AGENT.md` / auth scope |
| 7 | **Medium** | `ffmpeg` MCP | 110s execution timeout & 100 MiB media cap constrain 1080p multi-shot renders | `apps/mcp/ffmpeg/worker.js` |
| 8 | **Low** | Documentation | `BUILD_YOUR_OWN_AGENT.md` omits key runtime limits (64 KiB cap, 1024-char ffmpeg arg limit, `mcp()` vs `mcp.tools()` cap difference) | `BUILD_YOUR_OWN_AGENT.md` |

---

## Detailed Findings, Repro Steps & Suggested Fixes

### 1. `ffmpeg` MCP rejects `-filter_complex` graphs > 1,024 characters
- **Location**: `apps/mcp/ffmpeg/worker.js:296` (`z.string().min(1).max(1024)` on each element of `args`).
- **Problem**: Any real multi-shot video compositor (4–6 shots with Ken Burns `zoompan`, `eq` color grading, `xfade` transitions, and `concat` audio) produces a `-filter_complex` string of **1,500–3,500 characters**. Passing it inline in `args` immediately fails Zod validation.
- **Repro**:
  1. Call `mcp("ffmpeg", "runFfmpeg", { inputs: [...4 shots...], args: ["-filter_complex", "<1600-char xfade+zoompan graph>", "-map", "[vout]", "out.mp4"] })`.
  2. Observe schema validation failure: string length exceeds 1024 characters.
- **Workaround in `Polli-Video-Director`**:
  - Publish the filtergraph as a `.ffmpeg` text file via `computer` MCP (`bash` -> `assets publish /workspace/compositor.ffmpeg`), pass the returned `media.pollinations.ai` URL as an extra `inputs` entry to `runFfmpeg`, and invoke `-filter_complex_script /work/inN.ffmpeg` (which is only ~20 characters!).
- **Suggested Fix**:
  - Either raise the per-arg Zod limit on `runFfmpeg` to `16_384` (or `32_768`) characters, or add an explicit optional `filterComplexScript: z.string().max(65_536)` parameter that the worker writes to `/work/filter.ffmpeg` automatically.

### 2. `ffmpeg` MCP Docker image has no installed fonts (`drawtext`, `subtitles`, `ass` fail)
- **Location**: `apps/mcp/ffmpeg/Dockerfile` (`FROM alpine:3.24` installs `ffmpeg util-linux-misc coreutils ca-certificates` only — no `font-dejavu`, `ttf-liberation`, or `fontconfig` default fonts).
- **Problem**: Attempting to burn captions (`-vf subtitles=subs.srt`) or kinetic titles (`-vf drawtext=text=...`) inside `ffmpeg` MCP fails with `Fontconfig error: Cannot load default config file` / `Cannot find a valid font for the family sans`.
- **Repro**:
  1. Call `mcp("ffmpeg", "runFfmpeg", { inputs: [imgUrl], args: ["-loop", "1", "-t", "3", "-i", "/work/in0.png", "-vf", "drawtext=text='Hello':fontsize=48:fontcolor=white:x=40:y=40", "-c:v", "libx264", "out.mp4"] })`.
  2. FFmpeg exits non-zero because no default font exists in the Alpine container.
- **Workaround in `Polli-Video-Director`**:
  - Render text-heavy slides, charts, tables, and diagrams via `visuals` MCP (which runs headless Chromium with full web fonts), and publish clean `.srt` subtitle sidecars via `computer` MCP (`assets publish`) instead of burning captions with `drawtext`/`subtitles`.
- **Suggested Fix**:
  - Add `fontconfig ttf-dejavu ttf-liberation` (about ~4 MB) to `apps/mcp/ffmpeg/Dockerfile` and run `fc-cache -f` during image build so `drawtext`, `subtitles`, and `ass` work out of the box.

### 3. `mcp.tools()` hard-caps tool calls at 16 per request
- **Location**: `enter.pollinations.ai/src/services/code-agent-ai.ts:61-64` (`toolCallCounts.mcp_call` limit = 16).
- **Problem**: A 5-shot video pipeline with voiceover + probing + compositing + contact-sheet QA + self-healing easily requires **20–26 MCP calls**:
  - 5× visual asset generation (`pollinations` / `visuals`)
  - 5× TTS audio generation (`pollinations`)
  - 5× `probeMedia` (`ffmpeg`)
  - 2× `computer` (`bash` + `assets publish` for filtergraph & `.srt`)
  - 2× `runFfmpeg` (Cut v1 + Contact sheet)
  - 2× `runFfmpeg` (Healed Cut v2 + Verification contact sheet)
  If an agent delegates orchestration to an LLM using `mcp.tools()`, it hits the 16-call ceiling mid-pipeline and aborts before QA or final render.
- **Workaround in `Polli-Video-Director`**:
  - Use deterministic CodeAct orchestration in `agent.ts` calling `mcp(server, tool, args, signal)` directly (`code-agent-runtime.js:120`), which bypasses `toolCallCounts.mcp_call` while keeping the pipeline fast, parallel, and predictable.
- **Suggested Fix**:
  - Make the `mcp.tools()` call budget configurable in `code-agent.json` (e.g., `maxToolCalls` up to 48) or raise the default ceiling for media/code-mode agents, and document the distinction between `mcp()` and `mcp.tools()` clearly.

### 4. Single-file `64 KiB` source limit and no `skills/` loading for hosted code agents
- **Location**: `enter.pollinations.ai/src/services/code-agent.ts:26` (`MAX_SOURCE_BYTES = 65_536`).
- **Problem**:
  1. Hosted code agents only fetch and transpile a single root `agent.ts` (max 64 KiB) via `sucrase`, ignoring `package.json` and any `skills/` directory in the same repo.
  2. An agent that bundles open-source skills (`polli`, `hyperframes`, `ffmpeg-skill`, `manim-composer`) cannot dynamically read `skills/*/SKILL.md` at runtime inside Cloudflare Workers; it must inline distilled rules into `agent.ts` while staying under 65,536 bytes.
- **Workaround in `Polli-Video-Director`**:
  - Keep `agent.ts` lean (~51.5 KiB, leaving ~14 KiB headroom) with all hosted CodeAct logic self-contained, while shipping the full unchanged upstream `skills/` directory in the same repository for `npx skills add NamanSoni78/Polli-Video-Director`.
- **Suggested Fix**:
  - Support an optional `skills: ["polli", "ffmpeg-skill", ...]` or multi-file bundle manifest in `code-agent.json`, or raise `MAX_SOURCE_BYTES` to `256_000` (256 KiB) with esbuild bundling of local `./src/*.ts` imports.

### 5. `computer` MCP lacks Node.js, Python, and headless browser for code-driven rendering
- **Location**: `apps/mcp/computer/src/server.ts`.
- **Problem**: `computer` MCP provides an emulated bash shell (no Node.js, no Python, no Manim, no Chromium) and a sandboxed JS runner (`node:fs/promises` only, no npm packages, 60s timeout, `/tmp` wiped every call). This makes it impossible to run `hyperframes` (Chromium), `remotion` (Node + Chromium), or `manim` (Python + Cairo + LaTeX) directly inside hosted agent runs.
- **Workaround in `Polli-Video-Director`**:
  - Hosted `agent.ts` uses `visuals` MCP (`renderChart`, `renderDiagram`, `renderTable`) for code-driven visual generation + `computer` MCP to write/publish `.ffmpeg` filtergraph scripts and `.srt` captions + `ffmpeg` MCP for timeline compositing.
  - Local skill mode (`skills/polli-video-director/scripts/director.mjs`) runs full HTML/SVG (`cairosvg`) + FFmpeg + `polli` CLI compositing on the user's machine (and supports Manim/Hyperframes workflows via the bundled upstream skills).
- **Suggested Fix**:
  - Either expose a `renderHtml` tool on `visuals` MCP (it already runs headless Chromium at `deviceScaleFactor: 2`!) so hosted agents can render arbitrary HTML/CSS/SVG frames (unlocking Hyperframes-style compositions natively), or allow hosted agents to call an ephemeral sandbox container.

### 6. `machines` MCP is inaccessible from hosted code agents
- **Location**: Documented platform auth scope (hosted agent tokens do not have account-level `machines` permissions).
- **Problem**: Even though Pollinations has a `machines` MCP server that *could* run Manim, Hyperframes, or custom Python rendering scripts, a hosted `agent.ts` cannot invoke it.
- **Suggested Fix**:
  - Support opt-in delegated `machines` scopes or an ephemeral sandbox runner tier for published media agents with explicit per-run cost caps.

### 7. `ffmpeg` MCP 110s deadline & 100 MiB media cap constrain high-res / long renders
- **Location**: `apps/mcp/ffmpeg/worker.js` (`FFMPEG_MAX_RUN_MS = 110_000`, `FFMPEG_MAX_MEDIA_BYTES = 100 * 1024 * 1024`).
- **Problem**: Complex `zoompan` + `xfade` at 1080p across 6+ shots on CPU-only Alpine FFmpeg can exceed 110 seconds, causing a hard timeout right before completion.
- **Workaround in `Polli-Video-Director`**:
  - Observed in live production: `2560x1440` `zoompan` + `unsharp` + `vignette` at `30fps` took `112s` and triggered `FFmpeg deadline exceeded` on 4-shot renders. Switching to `1280x720` @ `24fps`, `1.15x` supersample (`1472x828`), removing CPU-heavy `unsharp`/`vignette`, and using `-preset ultrafast -crf 23` cuts render time by ~4–5× (~20s).
- **Suggested Fix**:
  - Expose `-preset` guidance in `ffmpeg` MCP docs, enable multi-threaded x264 where container vCPUs allow, or allow an optional async job / higher timeout tier (e.g., 240s) for video renders.

### 8. Documentation gaps in `BUILD_YOUR_OWN_AGENT.md`
- **Location**: `BUILD_YOUR_OWN_AGENT.md` / `https://gen.pollinations.ai/docs/tag/publish-an-agent`.
- **Missing Details Found Only by Reading Source Code**:
  1. The `MAX_SOURCE_BYTES = 65_536` limit on `agent.ts` is not mentioned in `BUILD_YOUR_OWN_AGENT.md`.
  2. The `sucrase` transpilation config (`{ transforms: ["typescript"], disableESTransforms: true }`) is not documented, making it hard for authors to write local compatibility tests.
  3. The 16-call `mcp.tools()` cap vs. uncapped direct `mcp()` calls is not documented.
  4. The `ffmpeg` MCP 1,024-char per-arg Zod limit and missing font packages are not documented in the MCP tool descriptions.
  5. The `POST /account/agents/<AGENT_ID>/sync` 30-second rate limit and GitHub repo description -> catalog description sync behavior could be highlighted in a quick-reference table.
- **Suggested Fix**:
  - Add a **Runtime Limits & Gotchas** section to `BUILD_YOUR_OWN_AGENT.md` listing the exact limits above and linking to a starter `sucrase` test harness.

### 9. `media.pollinations.ai` sends `CSP: default-src 'none'; sandbox` on `video/mp4`, blocking direct browser playback
- **Location**: `media.pollinations.ai` HTTP response headers (verified live on `2026-12-14` via `curl -sSI https://media.pollinations.ai/aa4475c3-4c8e-43c7-b2be-2c2384c5f1b1`).
- **Observed Headers**:
  ```http
  HTTP/2 200
  content-type: video/mp4
  content-length: 2951752
  content-disposition: inline; filename*=UTF-8''ffmpeg.mp4
  content-security-policy: default-src 'none'; style-src 'unsafe-inline'; sandbox
  ```
- **Problem**: Although the file is a 100% valid H.264 + AAC MP4 (`1280x720`, verified with `ffprobe`), opening the `media.pollinations.ai/<uuid>` URL directly in Chrome/Edge fails to render the native HTML5 `<video>` player because `default-src 'none'; sandbox` blocks Chrome's internal media document media/script elements. Users assume the generated video is broken or corrupted.
- **Workaround in `Polli-Video-Director`**:
  - Print bare copy-pasteable URLs alongside a one-line `curl -L -o final.mp4 "<url>"` command and a brief note explaining the `sandbox` CSP header.
- **Suggested Fix**:
  - For `video/*` and `audio/*` responses on `media.pollinations.ai`, either relax CSP to `default-src 'none'; media-src 'self'; style-src 'unsafe-inline'` (removing `sandbox`), or serve `content-disposition: attachment; filename="ffmpeg.mp4"` so clicking the link downloads a playable `.mp4` cleanly.
