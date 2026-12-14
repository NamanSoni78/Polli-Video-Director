# Repository File Structure

```text
Polli-Video-Director/
├── agent.ts                              # Hosted Pollinations Code Agent (51.5 KiB < 64 KiB cap)
├── code-agent.json                       # Pollinations Code Agent metadata & declared MCP servers
├── package.json                          # Test & demo scripts + sucrase devDependency
├── LICENSE                               # MIT License
├── README.md                             # Full documentation, demos, comparison, and deploy guide
├── CREDITS.md                            # Upstream skill attribution, licenses & SHA-256 hashes
├── PROBLEMS_REPORT.md                    # Reproduction-backed Pollinations platform issues report
├── PLANV1.md                             # Architecture & engineering plan
├── FILESTRUCTURE.md                      # This repository map
├── WORKLOG.md                            # Chronological R&D and verification log
├── Bugfix.md                             # Bugs caught and fixed during development
├── .github/
│   └── workflows/
│       └── sync-agent.yml                # Auto-syncs agent.ts to Pollinations on push to main
├── tests/
│   └── agent.test.mjs                    # 5-test sucrase + mock MCP & SSE verification suite
├── skills/
│   ├── polli-video-director/             # Original orchestrator skill
│   │   ├── SKILL.md
│   │   └── scripts/
│   │       └── director.mjs              # Local SVG/HTML (cairosvg) + FFmpeg + polli CLI compositor
│   ├── polli/                            # Unchanged upstream (Pollinations, MIT)
│   │   ├── SKILL.md
│   │   └── LICENSE
│   ├── hyperframes/                      # Unchanged upstream (heygen-com/hyperframes, Apache-2.0)
│   │   ├── SKILL.md
│   │   └── LICENSE
│   ├── ffmpeg-skill/                     # Unchanged upstream (kajisho5/ffmpeg-skill, MIT)
│   │   ├── SKILL.md
│   │   └── LICENSE
│   └── manim-composer/                   # Unchanged upstream (adithya-s-k/manim_skill, MIT)
│       ├── SKILL.md
│       └── LICENSE
└── examples/
    ├── prompt-1-dns-explainer/           # Demo 1: "How DNS Resolves a Domain in 40 Milliseconds"
    │   ├── storyboard.json
    │   └── output/
    │       ├── final.mp4                 # Healed 1280x720 30fps 20.47s MP4
    │       ├── subtitles.srt
    │       ├── compositor-v1.ffmpeg
    │       ├── compositor-final.ffmpeg
    │       ├── qa-contact-sheet-v1.png   # Before self-heal (Shot 1 underexposed, YAVG=1.2)
    │       ├── qa-contact-sheet-final.png# After self-heal (Shot 1 restored, YAVG=47.7)
    │       └── director-log.json         # Full telemetry, defect log & cost ledger
    └── prompt-2-mars-hydroponics/        # Demo 2: "Inside a Mars Hydroponic Greenhouse in 2045"
        ├── storyboard.json
        └── output/
            ├── final.mp4                 # 1280x720 30fps 20.67s MP4
            ├── subtitles.srt
            ├── compositor-v1.ffmpeg
            ├── qa-contact-sheet-v1.png
            └── director-log.json
```
