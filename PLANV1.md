# Polli-Video-Director — Architecture & Execution Plan (v1)

## Objective
Build a production-grade solution for Pollinations Community Quest [#22497](https://github.com/pollinations/pollinations/issues/22497) that works in **both** required packaging modes from a single repository:
1. **Skill Bundle** (`npx skills add NamanSoni78/Polli-Video-Director`): 4 unchanged upstream open-source skills (`polli`, `hyperframes`, `ffmpeg-skill`, `manim-composer`) + our `polli-video-director` orchestrator skill and local deterministic compositor (`scripts/director.mjs`).
2. **Hosted Pollinations Code Agent** (`agent.ts` at repo root, `< 64 KiB`, `sucrase`-compatible): 5-stage CodeAct pipeline orchestrating Pollinations' hosted MCP servers (`pollinations`, `visuals`, `computer`, `ffmpeg`).

## 5-Stage Pipeline Architecture

```mermaid
flowchart LR
  P["User Prompt"] --> S1["1. Shot Planner<br/>(LLM JSON Storyboard)"]
  S1 --> S2["2. Parallel Asset Gen<br/>pollinations + visuals + probeMedia"]
  S2 --> S3["3. Code Compositor<br/>computer (.ffmpeg + .srt) + ffmpeg MCP"]
  S3 --> S4["4. Visual QA & Self-Heal<br/>Contact Sheet + Vision LLM / Signalstats"]
  S4 -->|"Defect found"| S3
  S4 -->|"Pass"| S5["5. Delivery Report<br/>MP4 + SRT + Code + Cost Ledger"]
```

## Key Design Decisions
- **Quest-Credit First, Paid Clips Optional**: Default path uses `paid_only: false` models (`z-ai/glm-5.3-flash`, `black-forest-labs/flux.1-schnell`, `openai/tts-1`) + `visuals` MCP charts/diagrams. Users can opt into `alibaba/wan-2.2-fast` or `google/veo-3.1-fast` video clips and `elevenlabs/music-v2` background music via prompt flag or `--with-video`.
- **Bypassing the 1,024-Char `ffmpeg` MCP Arg Limit**: Publish the generated filtergraph script via `computer` MCP (`assets publish`) and invoke `-filter_complex_script /work/inN.ffmpeg`.
- **Bypassing the 16-Call `mcp.tools()` Cap**: Call `mcp(server, tool, args, signal)` directly in `agent.ts` instead of delegating to `mcp.tools()`.
- **Font-Safe Hosted Text Rendering**: Because `apps/mcp/ffmpeg/Dockerfile` ships zero fonts, render charts, diagrams, and typography via `visuals` MCP (Chromium) and emit `.srt` subtitle sidecars instead of calling `drawtext`/`subtitles` in `ffmpeg` MCP.
- **Closed-Loop Visual QA**: Always extract a multi-shot contact sheet from Cut v1, run luminance/duration telemetry + Vision LLM inspection, patch exposure/crop/transition parameters automatically if defects are found, re-render, and verify the healed output.
