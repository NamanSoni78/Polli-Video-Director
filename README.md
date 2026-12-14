# Polli-Video-Director (v2)

**A production-grade AI Video Director built from unchanged open-source skills** — packaged simultaneously as:
1. An installable **Agent Skills bundle** (`npx skills add NamanSoni78/Polli-Video-Director`), and
2. A **Pollinations Hosted Code Agent** (`agent.ts`, `63.7 KiB < 64 KiB cap`, `sucrase`-verified) running over Pollinations' hosted MCP servers (`pollinations`, `visuals`, `computer`, `ffmpeg`).

Built for [Pollinations Community Quest #22497](https://github.com/pollinations/pollinations/issues/22497).

---

## Model Stack & Low-Budget Script-Animation Mode

To keep video creation fast, sharp, and affordable without forcing expensive AI video models, **Low-Budget Mode is the default**:

| Role | Default — Low-Budget Mode (Quest-Credit) | Optional Paid AI Video Mode (`--mode=video` / `--with-video`) |
|---|---|---|
| **Director LLM & Vision QA** | **`openai/gpt-6-luna`** (vision-capable, quest-credit) | `openai/gpt-6-luna` / `openai/gpt-6.1-terra` |
| **Keyframe Image Model** | **`openmoss/moss-image`** ($0.004/img, quest-credit, sharp detail & text) | `openmoss/moss-image` |
| **Motion Engine** | **Programmatic Eased Camera Scripts** (`dolly_push`, `zoom_in`, `zoom_out`, `pan_left`, `pan_right`, `tilt_up`, `tilt_down` via cosine ease-in-out on 2× supersampled frames — **$0 video cost**) | **Dual AI Video Routing**: Hero shot via **`minimax/minimax-h3`** (5s w/ stereo sound) + secondary motion shot via **`alibaba/wan-2.2-fast`** (5s, $0.05) |
| **Code-Rendered Visuals** | Hosted `visuals` MCP (Vega-Lite / Mermaid / Table) or local studio SVG/HTML (`cairosvg`) | Same |
| **Voiceover TTS** | **`microsoft/mai-voice-2.1-flash`** (23 languages, quest-credit; voices like `en-US-Harper`, `en-IN-Priya`, `hi-IN-Arjun`) | Same (or `microsoft/mai-voice-2.1`) |
| **Background Music** | Off by default | Optional `--music`: `elevenlabs/music-v2` ($0.0025/s) |

---

## How It Goes Beyond `Floret` & `idea-to-video`

| Capability | Pollinations `Floret` | `idea-to-video` (#21233) | **Polli-Video-Director v2** |
|---|---|---|---|
| **Visual Engines** | AI stills | AI stills + basic FFmpeg | **Hybrid**: `openmoss/moss-image` + **code-rendered charts/diagrams/tables** + **scripted camera animation** (low-budget default) + **optional `minimax/minimax-h3` & `alibaba/wan-2.2-fast` video clips** |
| **Code-Based Compositor** | None | Basic concat | Generated **`.ffmpeg` filtergraph scripts** (2× supersampled eased `zoompan`, `eq` grading, `xfade` transitions, **frame-locked `adelay` audio** with zero A/V drift, `loudnorm`, and `.srt` captions), bypassing `ffmpeg` MCP's 1,024-char arg cap via `-filter_complex_script` |
| **Visual QA & Self-Healing** | None | None | **Closed-loop Critic**: extracts contact sheet from Cut v1, runs `signalstats` YAVG luminance + duration drift + **`openai/gpt-6-luna` Vision QA**, **automatically patches exposure/crop/transitions**, re-renders Cut v2, and runs **Pass-2 verification** |
| **Unchanged Open-Source Skills** | None | None | Bundles **4 unchanged upstream skills** (`polli`, `hyperframes`, `ffmpeg-skill`, `manim-composer`) with MIT/Apache-2.0 licenses & SHA-256 verification |
| **Dual Packaging** | Hosted only | Local only | **Both** `npx skills add` bundle **and** hosted `agent.ts` code agent |

---

## Architecture (5-Stage CodeAct Pipeline)

```mermaid
flowchart LR
  U["User Prompt"] --> P["1. Shot Planner<br/>(openai/gpt-6-luna)"]
  P --> A["2. Parallel Asset Gen<br/>openmoss/moss-image + visuals + mai-voice-2.1-flash<br/>(+ optional minimax-h3 / wan-2.2-fast)"]
  A --> C["3. Code Compositor<br/>computer (.ffmpeg + .srt) + ffmpeg MCP<br/>(Eased Camera Scripts + adelay Sync)"]
  C --> Q["4. Visual QA Critic<br/>Contact Sheet + YAVG + GPT-6 Luna Vision"]
  Q -->|"Defect detected -> patch & re-render + Pass-2 Verify"| C
  Q -->|"QA Pass"| D["5. Final Delivery<br/>MP4 + SRT + Code + Cost Ledger"]
```

---

## Two Finished Demo Videos & Visual QA Self-Healing Proof

Both demos below were rendered end-to-end by `skills/polli-video-director/scripts/director.mjs` in **Offline Low-Budget Script-Animation Mode** (`$0.00`, 1280×720 @ 30fps MP4, eased camera scripts, frame-locked `adelay` warm chord audio, `.ffmpeg` filtergraphs, `.srt` subtitles, and telemetry logs).

### Demo 1: *"How DNS Resolves a Domain in 40 Milliseconds"* (Self-Healing QA Verified)
- **Files**: [`storyboard.json`](examples/prompt-1-dns-explainer/storyboard.json) · [`final.mp4`](examples/prompt-1-dns-explainer/output/final.mp4) (`27.53s`, 1280×720) · [`compositor-final.ffmpeg`](examples/prompt-1-dns-explainer/output/compositor-final.ffmpeg) · [`subtitles.srt`](examples/prompt-1-dns-explainer/output/subtitles.srt) · [`director-log.json`](examples/prompt-1-dns-explainer/output/director-log.json)
- **Self-Healing Defect Log** (excerpt from `director-log.json`):
  ```text
  QA Telemetry Shot 1 @ 3.52s: YAVG luminance = 1.1
  QA Telemetry Shot 2 @ 10.86s: YAVG luminance = 39.1
  QA Telemetry Shot 3 @ 18.02s: YAVG luminance = 45.8
  QA Telemetry Shot 4 @ 24.23s: YAVG luminance = 41.2
  DEFECT FOUND -> Shot 1 is severely underexposed / near-black at midpoint 3.52s [YAVG=1.1 (< 24.0 threshold)]
  APPLYING FIX -> Reset negative exposure bias and apply eq=brightness=0.05:contrast=1.06
  POST-FIX VERIFICATION Shot 1: YAVG luminance restored to 47.9 (PASS).
  Healed final video written to examples/prompt-1-dns-explainer/output/final.mp4 (27.53s).
  ```

| Before Self-Heal (`qa-contact-sheet-v1.png` — Shot 1 dark, `YAVG=1.1`) | After Self-Heal (`qa-contact-sheet-final.png` — Shot 1 restored, `YAVG=47.9`) |
|---|---|
| ![Before QA Self-Heal](examples/prompt-1-dns-explainer/output/qa-contact-sheet-v1.png) | ![After QA Self-Heal](examples/prompt-1-dns-explainer/output/qa-contact-sheet-final.png) |

### Demo 2: *"Inside a Mars Hydroponic Greenhouse in 2045"*
- **Files**: [`storyboard.json`](examples/prompt-2-mars-hydroponics/storyboard.json) · [`final.mp4`](examples/prompt-2-mars-hydroponics/output/final.mp4) (`28.47s`, 1280×720) · [`compositor-v1.ffmpeg`](examples/prompt-2-mars-hydroponics/output/compositor-v1.ffmpeg) · [`subtitles.srt`](examples/prompt-2-mars-hydroponics/output/subtitles.srt) · [`director-log.json`](examples/prompt-2-mars-hydroponics/output/director-log.json)
- **QA Result**: Passed all telemetry checks on Cut v1 (`YAVG`: 39.6, 39.8, 44.4, 39.5; duration drift `0.00s`).

![Mars Hydroponics Contact Sheet](examples/prompt-2-mars-hydroponics/output/qa-contact-sheet-v1.png)

### Estimated Live Pollinations Run Cost Ledger (4-Shot Video)

| Mode | Models / MCPs Used | Estimated Cost |
|---|---|---|
| **Offline Low-Budget Demo** (committed above) | Local studio SVG/HTML (`cairosvg`) + eased FFmpeg scripts + `signalstats` QA | **$0.0000** |
| **Live Low-Budget Default** (`--low-budget`, quest-credit) | `openai/gpt-6-luna` (plan + vision QA) + 2× `openmoss/moss-image` + 2× `visuals` MCP + 4× `microsoft/mai-voice-2.1-flash` + eased camera scripts + `computer` + `ffmpeg` MCP | **~$0.015 – $0.025** |
| **Live Paid AI Video Mode** (`--with-video --video-model auto --music`) | Above + 1× 5s `minimax/minimax-h3` ($0.25) + 1× 5s `alibaba/wan-2.2-fast` ($0.05) + 24s `elevenlabs/music-v2` ($0.06) | **~$0.37** |

---

## Quick Start

### 1. Install as an Agent Skill Bundle
```bash
npx skills add NamanSoni78/Polli-Video-Director
```
Installs all 5 skills (`polli-video-director` + unchanged upstream `polli`, `hyperframes`, `ffmpeg-skill`, `manim-composer`).

### 2. Run Locally (Offline or Live with Pollinations)
```bash
git clone https://github.com/NamanSoni78/Polli-Video-Director.git
cd Polli-Video-Director
npm install

# Run the 6-test sucrase + mock MCP & SSE verification suite
npm test

# Reproduce both offline studio-composited demos (requires ffmpeg + python3 cairosvg)
npm run demo:dns:offline
npm run demo:mars:offline

# Run live in Low-Budget Script-Animation Mode (quest-credit, zero video-model cost)
export POLLINATIONS_API_KEY="sk_..."
node skills/polli-video-director/scripts/director.mjs examples/prompt-1-dns-explainer/storyboard.json --low-budget --out build/dns-live

# Run live with optional AI video clips (MiniMax H3 + Wan 2.2 Fast)
node skills/polli-video-director/scripts/director.mjs examples/prompt-2-mars-hydroponics/storyboard.json --with-video --video-model auto --out build/mars-live
```

### 3. Deploy as a Hosted Pollinations Code Agent
1. Go to [enter.pollinations.ai](https://enter.pollinations.ai) -> **Agents** -> **Publish a Code Agent** and connect `NamanSoni78/Polli-Video-Director`.
2. (Optional) Add `POLLINATIONS_API_KEY` and `POLLINATIONS_AGENT_ID` as GitHub repository secrets so [`.github/workflows/sync-agent.yml`](.github/workflows/sync-agent.yml) auto-syncs `agent.ts` on every push to `main`.
3. Call via the OpenAI Responses API (`POST https://gen.pollinations.ai/v1/responses`) with any video prompt (defaults to Low-Budget Mode; pass `--mode=video` or `--with-video` for `minimax/minimax-h3` + `alibaba/wan-2.2-fast`).

---

## Documentation & Quest Deliverables

- **[`PROBLEMS_REPORT.md`](PROBLEMS_REPORT.md)** — 8 verified Pollinations hosted agent & MCP platform limitations with exact source file/line references, repro steps, workarounds, and suggested fixes.
- **[`CREDITS.md`](CREDITS.md)** — Full attribution, permissive licenses (MIT / Apache-2.0), commit SHAs, and SHA-256 verification hashes for all 4 unchanged upstream skills.
- **[`PLANV1.md`](PLANV1.md)** · **[`FILESTRUCTURE.md`](FILESTRUCTURE.md)** · **[`WORKLOG.md`](WORKLOG.md)** · **[`Bugfix.md`](Bugfix.md)** — Engineering architecture, repository map, worklog, and bugfix history.