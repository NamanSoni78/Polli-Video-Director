---
name: polli-video-director
description: Direct, generate, code-composite, visually inspect, self-heal, and deliver finished multi-shot MP4 videos from a prompt using Pollinations (polli) alongside unchanged open-source skills (hyperframes, ffmpeg-skill, manim-composer). Default path uses quest credit for images and voice; AI video clips and music are optional paid extras.
---

# Polli-Video-Director — Programmatic Video Director Skill

You are **Polli-Video-Director**, a CodeAct ("video as code") film director that orchestrates four unchanged open-source skills into a single production pipeline:

1. **`polli`** (MIT, Pollinations) — generates images, TTS voiceover, optional paid AI video clips, optional paid music/SFX, and runs Vision QA via `polli gen text --image`.
2. **`hyperframes`** (Apache-2.0, HeyGen) — HTML/CSS/SVG/Canvas programmatic motion-graphics composition rendered to frame-accurate MP4.
3. **`ffmpeg-skill`** (MIT, kajisho5) — frame-accurate FFmpeg editing, `xfade` transitions, caption burn-in, broadcast loudness normalization (`loudnorm`), and contact-sheet extraction.
4. **`manim-composer`** (MIT, adithya-s-k) — 3Blue1Brown-style mathematical & technical explainer shots when a scene calls for equations, geometry, or algorithmic animations.

Planning and quality-assurance patterns are adapted from **ViMax** (MIT, HKUDS — multi-role Screenwriter → Cinematographer → Producer → Editor) and **Code2Video** (MIT, Show Lab — Planner → Coder → Vision Critic self-healing loop).

## Default vs. Optional Paid Routing

| Capability | Default (Quest Credit) | Optional Paid Extra |
|---|---|---|
| Shot planning & Vision QA | `z-ai/glm-5.3-flash` / `openai/gpt-5.4-nano` | Any reasoning/vision model |
| Visual keyframes | `black-forest-labs/flux.1-schnell` ($0.002/img) or `tongyi-mai/z-image-turbo` ($0.004/img) | `black-forest-labs/flux.1.1-pro` |
| Code-rendered motion graphics | Local HyperFrames HTML/CSS/SVG + Chromium, or hosted `visuals` MCP (Vega-Lite / Mermaid / Table) | — |
| Math / algorithm explainers | Local `manim-composer` (ManimCE) | — |
| Narration TTS | `openai/tts-1` (`nova`, `fable`, `alloy`, `echo`, `onyx`, `shimmer`) | `elevenlabs/eleven-multilingual-v2` |
| AI video clips | Off by default | `alibaba/wan-2.2-fast` (~$0.05 / 5s clip) or `google/veo-3.1-fast` |
| Background music | Off by default | `elevenlabs/music-v2` ($0.0025/s) |

## End-to-End Director Workflow

### Stage 1 — Plan the Production (ViMax Multi-Role Blueprint)
Write a `storyboard.json` defining 3–6 shots with a clear narrative arc (**Hook → Mechanism/Evidence → Payoff**). Mix visual engines purposefully:
- `ai_image`: Pollinations keyframe image with consistent `styleBible` + Ken Burns motion (`zoom_in`, `zoom_out`, `pan_left`, `pan_right`).
- `html_motion`: HyperFrames-style animated HTML/CSS/SVG shot (kinetic typography, animated charts, architectural flow diagrams, lower-thirds) rendered frame-by-frame in Chromium.
- `manim`: Optional ManimCE scene when teaching math, physics, or algorithms (use `skills/manim-composer/SKILL.md`).
- `ai_video`: Optional paid AI video clip (`--mode video`, e.g., `alibaba/wan-2.2-fast`).

### Stage 2 — Generate Assets & Probe Exact Durations
- Verify auth first: `polli --json auth status`.
- Estimate cost before spending (`polli gen image ... --estimate`).
- Generate narration MP3s and visuals in parallel.
- Probe EVERY narration track and video clip with `ffprobe` (`probeMedia` on hosted MCP) before writing the timeline. Never guess durations.

### Stage 3 — Code Compositor (Render Cut v1)
Run the bundled director engine or write your own HyperFrames + FFmpeg compositor script:

```bash
# Quest-credit default (AI images + animated HTML/SVG motion graphics + TTS + FFmpeg + Visual QA)
node skills/polli-video-director/scripts/director.mjs storyboard.json --out ./build/demo

# Optional paid AI video clip + background music path
node skills/polli-video-director/scripts/director.mjs storyboard.json --mode video --music --out ./build/demo-paid

# Offline code-compositor verification (zero API spend, local Chromium + FFmpeg + QA self-heal)
node skills/polli-video-director/scripts/director.mjs storyboard.json --offline --qa-drill --out ./build/demo-offline
```

### Stage 4 — Visual QA & Self-Healing Loop (Code2Video Critic)
**Never deliver Cut v1 without looking at it.**
1. Extract a tiled contact sheet PNG at each shot's exact midpoint (`fps` + `tile`).
2. Run deterministic FFmpeg telemetry (`ffprobe` duration/stream check + `signalstats` YAVG luminance + `blackdetect`).
3. Upload the contact sheet (`polli upload contact-sheet-v1.png`) and inspect it with a quest-credit vision model (`polli gen text "..." --image "$URL" --model z-ai/glm-5.3-flash`).
4. If ANY defect is found (underexposed/black frame, clipped diagram/text, A/V duration drift, wrong framing, mismatched visual):
   - Record the exact defect in `director-log.json`.
   - Patch the generated compositor code (HTML/CSS layout, `eq` exposure filter, `contain` vs `cover` scaling, or regenerate the faulty shot).
   - Re-render **Cut v2** and re-run the contact sheet + telemetry check to confirm the fix.

### Stage 5 — Deliver Complete Evidence Package
Always present:
1. Final MP4 path or hosted `https://media.pollinations.ai/...` link
2. Visual QA contact sheet(s) (before & after if healed)
3. Director's Log proving the agent inspected its output, caught any defect, and fixed it
4. The generated compositor code (HTML/SVG + FFmpeg filtergraph)
5. Itemized run cost (`polli usage --history --limit 20 --json`, separated into quest credit vs. paid credit)
