# Polli-Video-Director

**A production-grade AI Video Director built from unchanged open-source skills** — packaged simultaneously as:
1. An installable **Agent Skills bundle** (`npx skills add NamanSoni78/Polli-Video-Director`), and
2. A **Pollinations Hosted Code Agent** (`agent.ts`, `51.5 KiB`, `sucrase`-verified) running over Pollinations' hosted MCP servers (`pollinations`, `visuals`, `computer`, `ffmpeg`).

Built for [Pollinations Community Quest #22497](https://github.com/pollinations/pollinations/issues/22497).

---

## How It Goes Beyond `Floret` & `idea-to-video`

| Capability | Pollinations `Floret` | `idea-to-video` (#21233) | **Polli-Video-Director** |
|---|---|---|---|
| **Visual Asset Types** | AI stills | AI stills + basic FFmpeg | **Hybrid**: AI images (`flux.1-schnell`) + **code-rendered charts, diagrams & tables** (`visuals` MCP / SVG-HTML compositor) + **optional AI video clips** (`wan-2.2-fast` / `veo-3.1-fast`) |
| **Code-Based Compositor** | None | Basic concat | Generated **`.ffmpeg` filtergraph scripts** (Ken Burns `zoompan`, `eq` grading, `xfade` transitions, frame-locked audio + `.srt` captions), bypassing `ffmpeg` MCP's 1,024-char arg cap via `-filter_complex_script` |
| **Visual QA & Self-Healing** | None | None | **Closed-loop Critic**: extracts multi-shot contact sheet from Cut v1, runs `signalstats` YAVG luminance + duration drift + Vision LLM critique, **automatically patches exposure/crop/transitions**, re-renders, and verifies |
| **Unchanged Open-Source Skills** | None | None | Bundles **4 unchanged upstream skills** (`polli`, `hyperframes`, `ffmpeg-skill`, `manim-composer`) with MIT/Apache-2.0 licenses & SHA-256 verification |
| **Cost Control** | Fixed | Fixed | **Quest-credit default** (`$0.01–$0.03` per 4-shot video) with itemized cost ledger & explicit opt-in for paid video/music models |
| **Dual Packaging** | Hosted only | Local only | **Both** `npx skills add` bundle **and** hosted `agent.ts` code agent |

---

## Architecture (5-Stage CodeAct Pipeline)

```mermaid
flowchart LR
  U["User Prompt"] --> P["1. Shot Planner<br/>(z-ai/glm-5.3-flash)"]
  P --> A["2. Parallel Asset Gen<br/>pollinations + visuals + probeMedia"]
  A --> C["3. Code Compositor<br/>computer (.ffmpeg + .srt) + ffmpeg MCP"]
  C --> Q["4. Visual QA Critic<br/>Contact Sheet + YAVG + Vision LLM"]
  Q -->|"Defect detected -> patch & re-render"| C
  Q -->|"QA Pass"| D["5. Final Delivery<br/>MP4 + SRT + Code + Cost Ledger"]
```

---

## Two Finished Demo Videos & Visual QA Self-Healing Proof

Both example prompts below were rendered end-to-end by `skills/polli-video-director/scripts/director.mjs` (code-composited 1280×720 @ 30fps MP4s with multi-shot Ken Burns motion, `xfade` transitions, `.ffmpeg` filtergraph scripts, `.srt` subtitles, and telemetry logs).

### Demo 1: *"How DNS Resolves a Domain in 40 Milliseconds"* (Self-Healing QA Verified)
- **Files**: [`storyboard.json`](examples/prompt-1-dns-explainer/storyboard.json) · [`final.mp4`](examples/prompt-1-dns-explainer/output/final.mp4) (`20.47s`, 1280×720) · [`compositor-final.ffmpeg`](examples/prompt-1-dns-explainer/output/compositor-final.ffmpeg) · [`subtitles.srt`](examples/prompt-1-dns-explainer/output/subtitles.srt) · [`director-log.json`](examples/prompt-1-dns-explainer/output/director-log.json)
- **Self-Healing Defect Log** (excerpt from `director-log.json`):
  ```text
  QA Telemetry Shot 1 @ 2.77s: YAVG luminance = 1.2
  QA Telemetry Shot 2 @ 8.04s: YAVG luminance = 39.8
  QA Telemetry Shot 3 @ 13.16s: YAVG luminance = 47.1
  QA Telemetry Shot 4 @ 17.92s: YAVG luminance = 41.1
  DEFECT FOUND -> Shot 1 is severely underexposed / near-black at midpoint 2.77s [YAVG=1.2 (< 26.0 threshold)]
  APPLYING FIX -> Reset negative exposure bias and apply eq=brightness=0.05:contrast=1.06
  POST-FIX VERIFICATION Shot 1: YAVG luminance restored to 47.7 (PASS).
  Healed final video written to examples/prompt-1-dns-explainer/output/final.mp4 (20.47s).
  ```

| Before Self-Heal (`qa-contact-sheet-v1.png` — Shot 1 dark, `YAVG=1.2`) | After Self-Heal (`qa-contact-sheet-final.png` — Shot 1 restored, `YAVG=47.7`) |
|---|---|
| ![Before QA Self-Heal](examples/prompt-1-dns-explainer/output/qa-contact-sheet-v1.png) | ![After QA Self-Heal](examples/prompt-1-dns-explainer/output/qa-contact-sheet-final.png) |

### Demo 2: *"Inside a Mars Hydroponic Greenhouse in 2045"*
- **Files**: [`storyboard.json`](examples/prompt-2-mars-hydroponics/storyboard.json) · [`final.mp4`](examples/prompt-2-mars-hydroponics/output/final.mp4) (`20.67s`, 1280×720) · [`compositor-v1.ffmpeg`](examples/prompt-2-mars-hydroponics/output/compositor-v1.ffmpeg) · [`subtitles.srt`](examples/prompt-2-mars-hydroponics/output/subtitles.srt) · [`director-log.json`](examples/prompt-2-mars-hydroponics/output/director-log.json)
- **QA Result**: Passed all telemetry checks on Cut v1 (`YAVG`: 39.5, 40.5, 46.0, 39.5; duration drift `0.00s`).

![Mars Hydroponics Contact Sheet](examples/prompt-2-mars-hydroponics/output/qa-contact-sheet-v1.png)

### Estimated Live Pollinations Run Cost Ledger (4-Shot Hybrid Video)

| Mode | Models / MCPs Used | Estimated Cost |
|---|---|---|
| **Offline Code-Compositor Demo** (committed above) | Local SVG/HTML (`cairosvg`) + FFmpeg + `signalstats` QA | **$0.0000** |
| **Live Quest-Credit Default** (`paid_only: false`) | `z-ai/glm-5.3-flash` (plan + vision QA) + 2× `flux.1-schnell` + 2× `visuals` MCP + 4× `openai/tts-1` + `computer` + `ffmpeg` MCP | **~$0.014 – $0.025** |
| **Live + Optional AI Video Clip & Music** (`--with-video`) | Above + 1× 5s `alibaba/wan-2.2-fast` ($0.05) + 20s `elevenlabs/music-v2` ($0.05) | **~$0.11 – $0.13** |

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

# Run the 5-test sucrase + mock MCP & SSE verification suite
npm test

# Reproduce both offline code-composited demos (requires ffmpeg + python3 cairosvg)
npm run demo:dns:offline
npm run demo:mars:offline

# Run live against Pollinations API (uses quest-credit models by default)
export POLLINATIONS_API_KEY="sk_..."
node skills/polli-video-director/scripts/director.mjs examples/prompt-1-dns-explainer/storyboard.json --out build/dns-live
node skills/polli-video-director/scripts/director.mjs examples/prompt-2-mars-hydroponics/storyboard.json --with-video --out build/mars-live
```

### 3. Deploy as a Hosted Pollinations Code Agent
1. Go to [enter.pollinations.ai](https://enter.pollinations.ai) -> **Agents** -> **Publish a Code Agent** and connect `NamanSoni78/Polli-Video-Director`.
2. (Optional) Add `POLLINATIONS_API_KEY` and `POLLINATIONS_AGENT_ID` as GitHub repository secrets so [`.github/workflows/sync-agent.yml`](.github/workflows/sync-agent.yml) automatically syncs `agent.ts` on every push to `main`.
3. Call the hosted agent via the OpenAI Responses API (`POST https://gen.pollinations.ai/v1/responses`) with any video prompt (add `include video clip` or `with music` to trigger the optional `wan-2.2-fast` / `elevenlabs/music-v2` path).

---

## Documentation & Quest Deliverables

- **[`PROBLEMS_REPORT.md`](PROBLEMS_REPORT.md)** — 8 verified Pollinations hosted agent & MCP platform limitations with exact source file/line references, repro steps, workarounds, and suggested fixes.
- **[`CREDITS.md`](CREDITS.md)** — Full attribution, permissive licenses (MIT / Apache-2.0), commit SHAs, and SHA-256 verification hashes for all 4 unchanged upstream skills.
- **[`PLANV1.md`](PLANV1.md)** · **[`FILESTRUCTURE.md`](FILESTRUCTURE.md)** · **[`WORKLOG.md`](WORKLOG.md)** · **[`Bugfix.md`](Bugfix.md)** — Engineering architecture, repository map, worklog, and bugfix history.