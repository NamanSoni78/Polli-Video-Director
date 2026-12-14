# Credits, Licenses & Upstream Skill Verification

`Polli-Video-Director` is built from **4 unchanged open-source skills** with permissive licenses (MIT / Apache-2.0 — zero AGPL dependencies) plus architectural inspiration from two MIT-licensed open-source research frameworks.

---

## Unchanged Upstream Skills Bundled in `skills/`

Every upstream skill below is vendored **byte-for-byte unchanged** alongside its original `LICENSE` file.

| Skill Folder | Upstream Source | Commit / Version | License | SHA-256 of `SKILL.md` |
|---|---|---|---|---|
| `skills/polli/` | [Pollinations `polli` Agent Skill](https://gen.pollinations.ai/.well-known/agent-skills/polli/SKILL.md) | Live spec (fetched 2026-12-14) | MIT | `c5d547c1b304f1b15393512312904c402111823e2119c9007f053c632d9de71f` |
| `skills/hyperframes/` | [`heygen-com/hyperframes`](https://github.com/heygen-com/hyperframes) | `f3cf3dc210e4e1a250c553be995f83b8e7723a25` | Apache-2.0 | `9b14221e6cecc29fbaf8a84ca8cf90efd1f560fc0710b40cb5861e1aa6bcfba8` |
| `skills/ffmpeg-skill/` | [`kajisho5/ffmpeg-skill`](https://github.com/kajisho5/ffmpeg-skill) | `041d3f3a8ef97c76a248ea68db72eff2271f3cf9` | MIT | `b4b107c64e82fe651c056254f1e4300bd9af03c70205111f0bfb217d8d0a0a82` |
| `skills/manim-composer/` | [`adithya-s-k/manim_skill`](https://github.com/adithya-s-k/manim_skill) | `cef045011722d285692e3381d12d4d637da56e18` | MIT | `79e7c224fa8912f3e26897aa91252ab30996eddd1208c1128238057a7b89b176` |

### Verify Integrity Locally

```bash
sha256sum skills/polli/SKILL.md skills/hyperframes/SKILL.md skills/ffmpeg-skill/SKILL.md skills/manim-composer/SKILL.md
```

---

## Original Orchestrator Skill & Hosted Code Agent

- **`skills/polli-video-director/`** — Original MIT-licensed director skill and local code compositor (`scripts/director.mjs`) by Naman Soni (`NamanSoni78`), uniting the four upstream skills above.
- **`agent.ts`** — Original MIT-licensed Pollinations Hosted Code Agent implementing the 5-stage CodeAct video production pipeline over Pollinations' hosted MCP servers (`pollinations`, `visuals`, `computer`, `ffmpeg`).

---

## Architectural Inspiration (Credited, Not Copied)

- **[`HKUDS/ViMax`](https://github.com/HKUDS/ViMax)** (MIT) — Inspired the structured multi-stage Director architecture (script -> shot storyboard -> parallel asset generation -> timeline assembly).
- **[`showlab/Code2Video`](https://github.com/showlab/Code2Video)** (MIT) — Inspired the Critic / Vision QA self-healing loop that inspects rendered frames and patches the compositor code automatically before final delivery.
- **[Pollinations `Floret`](https://github.com/pollinations/pollinations/tree/main/apps/agents/floret)** & **[`isalpeyem98-ux/idea-to-video`](https://github.com/isalpeyem98-ux/idea-to-video)** — Baseline reference implementations that `Polli-Video-Director` builds beyond with code-driven compositing, contact-sheet visual QA self-healing, and an optional AI video clip path.
