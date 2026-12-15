<div align="center">

> **Live Web Studio v7.0 (BYOP):** https://polli-video-director.pollinations.app — Pixel-Art Pollinations Film Workstation (`studio/index.html`) with `Connect with Pollinations`, Bee Production Theater, NLE Timeline, `DESIGN.md` Flavor Panel, ASS Subtitle Studio, Auto Multi-Voice, and Exa Live Web Research.


# Polli-Video-Director

**Turn any prompt into a narrated, code-composited, visually self-healed MP4 — built from unchanged open-source skills.**

[![Quest #22497](https://img.shields.io/badge/Pollinations-Quest%20%2322497-38bdf8?style=for-the-badge)](https://github.com/pollinations/pollinations/issues/22497)
[![License: MIT](https://img.shields.io/badge/License-MIT-34d399?style=for-the-badge)](LICENSE)
[![Agent Size](https://img.shields.io/badge/agent.ts-62.1%20KiB%20%2F%2064%20KiB-a78bfa?style=for-the-badge)](agent.ts)
[![Tests](https://img.shields.io/badge/Tests-23%2F23%20Passing-22c55e?style=for-the-badge)](tests/agent.test.mjs)
[![AGPL Free](https://img.shields.io/badge/Dependencies-Zero%20AGPL-f59e0b?style=for-the-badge)](CREDITS.md)

**Dual-packaged in one repo:**
[`npx skills add NamanSoni78/Polli-Video-Director`](#1-install-as-an-agent-skill-bundle) · [Pollinations Hosted Code Agent (`agent.ts`)](#3-deploy-as-a-hosted-pollinations-code-agent)

</div>

---

## Why Polli-Video-Director?

Most AI video agents either stitch static slides together without checking the result, or burn expensive video-generation credits on every single shot. **Polli-Video-Director** takes a **CodeAct ("video as code")** approach:

- **v7.0 Dynamic Tool-Calling Director (`openai/gpt-6.1-terra`):** Dynamically decides whether to reply conversationally (`$0`), return session links (`get_session_links`), run live web research (`exa:web_search_exa`), preview a storyboard (`plan_video`), or produce a full YouTube-grade cut (`produce_video`) up to **30 minutes** via parallel chapter sub-directors.
- **Image-Only Budget Mode by Default (`~$0.015/video`):** Zero paid video models required. Uses **`microsoft/mai-image-2.7-flash`** + **`visuals` MCP** + **`microsoft/mai-voice-2.1-flash`** (with **`auto` multi-character voice casting**, per-shot `durationSec`, `atempo` speed, and `volume`), **11 eased camera motions**, **11 transitions**, **5 color grades**, **Picture-in-Picture (`pipPrompt`)**, **6 burned-in `.ass` subtitle styles** (with position & size controls), and custom **`DESIGN.md`** brand flavor specs.
- **Zero-Cost `--dry-run` · `--heavy-edit` (`computer` MCP heavy-edit compositor) Cost Preview:** Plans the full storyboard with **`openai/gpt-6.1-terra`** and outputs an exact cost estimate (`$0.0003` spent) before rendering a single image or audio file.
- **Opt-In Cinematic AI Video Mode (`--mode=video` / `--with-video`):** Routes the hero shot to **`minimax/minimax-h3`** (5s with stereo audio) and secondary motion shot to **`alibaba/wan-2.2-fast`** (5s, `$0.05`), with automatic fallback to script-animated MOSS images if a paid call fails.
- **Closed-Loop Visual QA & Self-Healing:** Never ships Cut v1 blind. Extracts a multi-shot contact sheet, runs `signalstats` YAVG luminance + duration-drift telemetry + **`openai/gpt-6.1-terra` Vision Critic**, automatically patches exposure/crop/transitions, re-renders Cut v2, and runs **Pass-2 verification**.
- **Built for Real Pollinations Constraints:** Automatically bypasses `ffmpeg` MCP's 1,024-char arg cap via `computer` MCP + `-filter_complex_script`, bypasses the 16-call `mcp.tools()` ceiling, stays `11.6 KiB` under the 64 KiB Worker limit, and uses `adelay` + `amix` so audio never drifts across `xfade` cuts.

---

## Live-Verified Model Stack & Automatic Fallbacks

| Role | Default — Low-Budget Mode (Quest-Credit) | Automatic Fallback | Optional Paid Extra (`--with-video` / `--music`) |
|---|---|---|---|
| **Director LLM & Vision QA** | **`openai/gpt-6.1-terra`** (vision-capable) | `openai/gpt-6.1-terra` → `z-ai/glm-5.3-flash` | — |
| **Keyframe Images** | **`openmoss/moss-image`** (`$0.004/img`) | `black-forest-labs/flux.1-schnell` (`$0.002`) | `black-forest-labs/flux.1.1-pro` |
| **Motion Engine** | **Eased FFmpeg Camera Scripts** (`$0`) | — | **`minimax/minimax-h3`** (hero) + **`alibaba/wan-2.2-fast`** (`$0.05`) |
| **Charts, Diagrams & Tables** | Hosted `visuals` MCP / local SVG (`cairosvg`) | `openmoss/moss-image` (`cover` + motion) | — |
| **Voiceover TTS** | **`microsoft/mai-voice-2.1-flash`** (23 languages) | `openai/tts-1` (`nova`) | `microsoft/mai-voice-2.1` |
| **Background Music** | Off by default | Graceful skip | `elevenlabs/music-v2` (`$0.0025/s`) |

---

## Comparison vs. `Floret` & `idea-to-video`

| Capability | Pollinations `Floret` | `idea-to-video` (#21233) | **Polli-Video-Director v2.1** |
|---|---|---|---|
| **Visual Engines** | AI stills | AI stills + basic FFmpeg | **`openmoss/moss-image`** + **code-rendered charts/diagrams/tables** + **scripted camera animation** + **optional `minimax/minimax-h3` & `alibaba/wan-2.2-fast` clips** |
| **Code Compositor** | None | Basic concat | Generated **`.ffmpeg` filtergraphs** (2× supersampled eased `zoompan`, `unsharp`+`vignette`, animated progress bar, burned captions locally + `.srt` sidecar, frame-locked `adelay` audio, `loudnorm`) |
| **Visual QA Self-Healing** | None | None | Contact sheet + `signalstats` YAVG + **`openai/gpt-6.1-terra` Vision Critic** → auto-patch & re-render → **Pass-2 verification** |
| **Unchanged Open-Source Skills** | None | None | **4 unchanged upstream skills** (`polli`, `hyperframes`, `ffmpeg-skill`, `manim-composer`) with MIT / Apache-2.0 licenses & SHA-256 verification |
| **Budget Guardrails** | Fixed | Fixed | **Low-Budget default** + **`--dry-run` estimator** + itemized per-stage cost ledger |
| **Dual Packaging** | Hosted only | Local only | **Both** `npx skills add` bundle **and** hosted `agent.ts` code agent |

---

## Architecture (5-Stage CodeAct Pipeline)

```mermaid
flowchart LR
  U["User Prompt"] --> P["1. Shot Planner<br/>(openai/gpt-6-luna)<br/>optional --dry-run stop"]
  P --> A["2. Parallel Asset Gen<br/>openmoss/moss-image + visuals + mai-voice-2.1-flash<br/>(+ optional minimax-h3 / wan-2.2-fast)"]
  A --> C["3. Code Compositor<br/>computer (.ffmpeg + .srt) + ffmpeg MCP<br/>(Eased Camera Scripts + adelay Sync + Progress Bar)"]
  C --> Q["4. Visual QA Critic<br/>Contact Sheet + YAVG + GPT-6.1 Terra Vision"]
  Q -->|"Defect -> patch & re-render + Pass-2 Verify"| C
  Q -->|"QA Pass"| D["5. Delivery Report<br/>MP4 + SRT + Code + Itemized Cost Ledger"]
```

---

## Two Finished Demo Videos & Visual QA Self-Healing Proof

Both demos below were rendered end-to-end by [`director.mjs`](skills/polli-video-director/scripts/director.mjs) in **Offline Low-Budget Script-Animation Mode** (`$0.00`, 1280×720 @ 30fps MP4, eased camera scripts, burned-in lower-third captions, animated bottom progress bar, warm chord pad audio, `.ffmpeg` filtergraphs, `.srt` subtitles, and telemetry logs).

### Demo 1: *"How DNS Resolves a Domain in 40 Milliseconds"* (Self-Healing QA Verified)
- **Files**: [`storyboard.json`](examples/prompt-1-dns-explainer/storyboard.json) · [`final.mp4`](examples/prompt-1-dns-explainer/output/final.mp4) (`27.53s`) · [`compositor-final.ffmpeg`](examples/prompt-1-dns-explainer/output/compositor-final.ffmpeg) · [`subtitles.srt`](examples/prompt-1-dns-explainer/output/subtitles.srt) · [`director-log.json`](examples/prompt-1-dns-explainer/output/director-log.json)
- **Self-Healing Defect Log** (verbatim from `director-log.json`):
  ```text
  QA Telemetry Shot 1 @ 3.52s: YAVG luminance = 2.1
  QA Telemetry Shot 2 @ 10.86s: YAVG luminance = 40.0
  QA Telemetry Shot 3 @ 18.02s: YAVG luminance = 46.7
  QA Telemetry Shot 4 @ 24.23s: YAVG luminance = 37.0
  DEFECT FOUND -> Shot 1 is severely underexposed / near-black at midpoint 3.52s [YAVG=2.1 (< 24.0 threshold)]
  APPLYING FIX -> Reset negative exposure bias and apply eq=brightness=0.05:contrast=1.06
  POST-FIX VERIFICATION Shot 1: YAVG luminance restored to 43.1 (PASS).
  Healed final video written to examples/prompt-1-dns-explainer/output/final.mp4 (27.53s).
  ```

| Before Self-Heal (`qa-contact-sheet-v1.png` — Shot 1 dark, `YAVG=2.1`) | After Self-Heal (`qa-contact-sheet-final.png` — Shot 1 restored, `YAVG=43.1`) |
|---|---|
| ![Before QA Self-Heal](examples/prompt-1-dns-explainer/output/qa-contact-sheet-v1.png) | ![After QA Self-Heal](examples/prompt-1-dns-explainer/output/qa-contact-sheet-final.png) |

### Demo 2: *"Inside a Mars Hydroponic Greenhouse in 2045"*
- **Files**: [`storyboard.json`](examples/prompt-2-mars-hydroponics/storyboard.json) · [`final.mp4`](examples/prompt-2-mars-hydroponics/output/final.mp4) (`28.47s`) · [`compositor-v1.ffmpeg`](examples/prompt-2-mars-hydroponics/output/compositor-v1.ffmpeg) · [`subtitles.srt`](examples/prompt-2-mars-hydroponics/output/subtitles.srt) · [`director-log.json`](examples/prompt-2-mars-hydroponics/output/director-log.json)
- **QA Result**: Passed all telemetry checks on Cut v1 (`YAVG`: 35.4, 39.9, 45.3, 35.7; duration drift `0.00s`).

![Mars Hydroponics Contact Sheet](examples/prompt-2-mars-hydroponics/output/qa-contact-sheet-v1.png)

---

## Quick Start

### 1. Install as an Agent Skill Bundle
```bash
npx skills add NamanSoni78/Polli-Video-Director
```
Installs `polli-video-director` alongside all 4 unchanged upstream skills (`polli`, `hyperframes`, `ffmpeg-skill`, `manim-composer`).

### 2. Run Locally (Offline, Low-Budget Live, or Paid AI Video)
```bash
git clone https://github.com/NamanSoni78/Polli-Video-Director.git
cd Polli-Video-Director
npm install

# Run the 7-test sucrase + mock MCP & SSE verification suite
npm test

# Reproduce both offline demos (zero API spend; requires ffmpeg + python3 cairosvg)
npm run demo:dns:offline
npm run demo:mars:offline

# Live Low-Budget Mode (quest-credit: GPT-6.1 Terra + MOSS Image + MAI Voice + eased scripts)
export POLLINATIONS_API_KEY="sk_..."
node skills/polli-video-director/scripts/director.mjs examples/prompt-1-dns-explainer/storyboard.json --low-budget --out build/dns-live

# Live Paid AI Video Mode (MiniMax H3 hero + Wan 2.2 Fast secondary + music)
node skills/polli-video-director/scripts/director.mjs examples/prompt-2-mars-hydroponics/storyboard.json --with-video --video-model auto --music --out build/mars-live
```

### 3. Deploy as a Hosted Pollinations Code Agent
1. Open [enter.pollinations.ai](https://enter.pollinations.ai) → **Agents** → **Publish a Code Agent** → connect `NamanSoni78/Polli-Video-Director`.
2. *(Optional)* Add `POLLINATIONS_API_KEY` and `POLLINATIONS_AGENT_ID` in GitHub Secrets so [`.github/workflows/sync-agent.yml`](.github/workflows/sync-agent.yml) auto-syncs `agent.ts` on every push to `main`.
3. Invoke via the OpenAI Responses API:
```bash
# Preview shot plan & exact cost estimate first (~$0.0003)
curl -sS https://gen.pollinations.ai/v1/responses \
  -H "Authorization: Bearer $POLLINATIONS_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"NamanSoni78/Polli-Video-Director","input":"Explain how DNS resolves in 40ms --dry-run --voice=priya"}'

# Render full Low-Budget video (~$0.02 quest credit)
curl -sS https://gen.pollinations.ai/v1/responses \
  -H "Authorization: Bearer $POLLINATIONS_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"NamanSoni78/Polli-Video-Director","input":"Explain how DNS resolves in 40ms --low-budget --voice=harper","stream":true}'
```

---

## Documentation & Quest Deliverables

- **[`PROBLEMS_REPORT.md`](PROBLEMS_REPORT.md)** — 8 verified Pollinations hosted-agent & MCP platform limitations with exact source file/line references, repro steps, workarounds, and upstream fixes.
- **[`CREDITS.md`](CREDITS.md)** — Full attribution, MIT/Apache-2.0 licenses, commit SHAs, and `sha256sum` verification for all 4 unchanged upstream skills.
- **[`PLANV1.md`](PLANV1.md)** · **[`FILESTRUCTURE.md`](FILESTRUCTURE.md)** · **[`WORKLOG.md`](WORKLOG.md)** · **[`Bugfix.md`](Bugfix.md)** — Architecture blueprint, repository map, engineering worklog, and bugfix history.