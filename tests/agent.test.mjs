import { webcrypto } from "node:crypto";
if (!globalThis.crypto) globalThis.crypto = webcrypto;

import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { transform } from "sucrase";

const REPO_ROOT = path.resolve(
    import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname),
    "..",
);
const AGENT_TS_PATH = path.join(REPO_ROOT, "agent.ts");

async function loadAgent() {
    const source = await fs.readFile(AGENT_TS_PATH, "utf8");
    const { code } = transform(source, {
        transforms: ["typescript"],
        disableESTransforms: true,
    });
    const dataUrl = `data:text/javascript;base64,${Buffer.from(code, "utf8").toString("base64")}`;
    const mod = await import(dataUrl);
    return { agent: mod.default, sourceBytes: Buffer.byteLength(source, "utf8") };
}

function createMockRuntime({ failQaFirstPass = false, forcePlannerFail = false } = {}) {
    const mcpCalls = [];
    const chatCalls = [];
    let qaCalls = 0;
    let renderCount = 0;

    const pollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        chatCalls.push({ urlPath, body });

        if (forcePlannerFail) {
            return new Response("upstream error", { status: 503 });
        }

        const userMsg = body.messages?.find((m) => m.role === "user");
        const isVision = Array.isArray(userMsg?.content);

        if (isVision) {
            qaCalls++;
            const review =
                failQaFirstPass && qaCalls === 1
                    ? {
                          pass: false,
                          score: 4,
                          summary:
                              "Shot 1 is underexposed and Shot 2 diagram edges are clipped by cover crop.",
                          findings: [
                              {
                                  shotIndex: 0,
                                  severity: "high",
                                  issue: "Shot 1 frame is underexposed",
                                  fixAction: "adjust_exposure",
                                  brightnessDelta: 0.05,
                                  contrastDelta: 1.06,
                              },
                              {
                                  shotIndex: 1,
                                  severity: "high",
                                  issue: "Shot 2 Mermaid diagram clipped at edges",
                                  fixAction: "switch_to_contain",
                              },
                          ],
                      }
                    : {
                          pass: true,
                          score: 9,
                          summary: "All frames are crisp, well-exposed, and properly framed.",
                          findings: [],
                      };
            return Response.json({
                choices: [{ message: { content: JSON.stringify(review) } }],
                usage: { prompt_tokens: 410, completion_tokens: 130 },
            });
        }

        const isVideoMode = String(body.messages?.[0]?.content || "").includes(
            '"ai_video" for 1-2 hero motion shots',
        );
        const plan = {
            title: isVideoMode
                ? "Mars Hydroponics 2045"
                : "How DNS Resolves in 40ms",
            styleBible: "clean dark editorial cinematography, sharp lighting",
            aspect: "16:9",
            voice: "en-US-Harper",
            musicPrompt: "subtle futuristic ambient synth pad",
            shots: [
                {
                    id: 1,
                    engine: isVideoMode ? "ai_video" : "ai_image",
                    videoTier: isVideoMode ? "hero" : undefined,
                    title: "Opening Hook",
                    narration:
                        "Every time you type a web address, a global relay race finishes in forty milliseconds.",
                    caption: "A global DNS relay finishes in 40 milliseconds.",
                    visualPrompt: "glowing fiber optic globe network at night",
                    motion: "dolly_push",
                    transition: "fade",
                },
                {
                    id: 2,
                    engine: "visuals_diagram",
                    title: "Recursive Lookup Flow",
                    narration:
                        "Your recursive resolver checks Root, TLD, and Authoritative servers in sequence.",
                    caption: "Recursive resolver queries Root -> TLD -> Authoritative.",
                    mermaidSource:
                        "flowchart LR\n  A[Browser] --> B[Resolver]\n  B --> C[Root]\n  C --> D[TLD]\n  D --> E[Auth DNS]",
                    motion: "static",
                    transition: "smoothleft",
                },
                {
                    id: 3,
                    engine: isVideoMode ? "ai_video" : "visuals_chart",
                    videoTier: isVideoMode ? "fast" : undefined,
                    title: isVideoMode ? "Hydroponic Mist Chamber" : "Latency Breakdown",
                    narration: isVideoMode
                        ? "Aeroponic mist chambers cut water usage by ninety five percent inside sealed domes."
                        : "Cached lookups return in two milliseconds while cold queries complete under forty.",
                    caption: isVideoMode
                        ? "Aeroponic mist chambers save 95% water."
                        : "Warm cache: 2ms vs Cold lookup: 38ms.",
                    visualPrompt: "futuristic mars greenhouse misting lettuce rows",
                    chartSpec: {
                        $schema: "https://vega.github.io/schema/vega-lite/v6.json",
                        data: {
                            values: [
                                { stage: "Cache", ms: 2 },
                                { stage: "Cold", ms: 38 },
                            ],
                        },
                        mark: "bar",
                        encoding: {
                            x: { field: "stage", type: "nominal" },
                            y: { field: "ms", type: "quantitative" },
                        },
                    },
                    motion: isVideoMode ? "static" : "static",
                    transition: "dissolve",
                },
                {
                    id: 4,
                    engine: "ai_image",
                    title: "Connection Established",
                    narration:
                        "With the IP address cached locally, your browser opens a secure connection instantly.",
                    caption: "IP address cached -> secure connection opens.",
                    visualPrompt: "sleek glass server room with emerald status lights",
                    motion: "pan_right",
                    transition: "fade",
                },
            ],
        };
        return Response.json({
            choices: [{ message: { content: JSON.stringify(plan) } }],
            usage: { prompt_tokens: 520, completion_tokens: 430 },
        });
    };

    const mcp = async (server, tool, args = {}) => {
        mcpCalls.push({ server, tool, args });
        if (server === "pollinations" && tool === "generateImage") {
            return {
                content: [
                    {
                        type: "resource_link",
                        uri: `https://media.pollinations.ai/img-${mcpCalls.length}.png`,
                    },
                ],
            };
        }
        if (server === "pollinations" && tool === "generateVideo") {
            return {
                content: [
                    {
                        type: "resource_link",
                        uri: `https://media.pollinations.ai/vid-${mcpCalls.length}.mp4`,
                    },
                ],
            };
        }
        if (server === "pollinations" && tool === "generateAudio") {
            return {
                content: [
                    {
                        type: "resource_link",
                        uri: `https://media.pollinations.ai/aud-${mcpCalls.length}.mp3`,
                    },
                ],
            };
        }
        if (server === "visuals") {
            return {
                content: [
                    {
                        type: "resource_link",
                        uri: `https://media.pollinations.ai/vis-${mcpCalls.length}.png`,
                    },
                ],
            };
        }
        if (server === "computer" && tool === "javascript") {
            return { content: [{ type: "text", text: '{"filterBytes":2100,"srtBytes":320}' }] };
        }
        if (server === "computer" && tool === "bash") {
            const isSrt = String(args.command || "").includes("subtitles.srt");
            const isHeavy = String(args.command || "").includes("heavy_cut.mp4");
            return {
                content: [
                    {
                        type: "text",
                        text: isSrt
                            ? "Published: https://media.pollinations.ai/subtitles.srt"
                            : isHeavy
                              ? "Published: https://media.pollinations.ai/heavy-cut.mp4"
                              : "Published: https://media.pollinations.ai/filtergraph.txt",
                    },
                ],
            };
        }
        if (server === "ffmpeg" && tool === "probeMedia") {
            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            format: { duration: "4.60" },
                            streams: [{ codec_type: "video", width: 1280, height: 720 }],
                        }),
                    },
                ],
            };
        }
        if (server === "ffmpeg" && tool === "runFfmpeg") {
            const isPng = args.outputExtension === "png";
            if (!isPng) renderCount++;
            return {
                content: [
                    {
                        type: "resource_link",
                        uri: isPng
                            ? `https://media.pollinations.ai/sheet-${renderCount}.png`
                            : `https://media.pollinations.ai/cut-v${renderCount}.mp4`,
                    },
                ],
            };
        }
        throw new Error(`Unexpected MCP call: ${server}:${tool}`);
    };
    mcp.listTools = async () => [];

    return { pollinations, mcp, mcpCalls, chatCalls, getQaCalls: () => qaCalls };
}

test("agent.ts transpiles with Pollinations' sucrase config and stays under 64 KiB", async () => {
    const { agent, sourceBytes } = await loadAgent();
    assert.equal(typeof agent, "function");
    assert.ok(
        sourceBytes < 65_536,
        `agent.ts (${sourceBytes} bytes) must stay under MAX_SOURCE_BYTES (65,536)`,
    );
});

test("returns help markdown cleanly for greeting queries without spending tools", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ input: "help", stream: false }),
        }),
        pollinations: rt.pollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.status, "completed");
    assert.match(json.output[0].content[0].text, /GPT-6\.1 Terra/);
    assert.match(json.output[0].content[0].text, /MAI Image 2\.7 Flash/);
    assert.match(json.output[0].content[0].text, /Image-Only Budget Mode/);
    assert.equal(rt.mcpCalls.length, 0);
});

test("low-budget default uses GPT-6 Luna, MOSS Image, MAI Voice, eased scripts, adelay audio, SRT, and Pass-2 QA self-healing", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime({ failQaFirstPass: true });

    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Explain how DNS resolves a domain in 40ms --qa-drill --voice=priya",
                stream: false,
            }),
        }),
        pollinations: rt.pollinations,
        mcp: rt.mcp,
    });

    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;

    // Verify exact requested model stack
    assert.equal(rt.chatCalls[0].body.model, "openai/gpt-6.1-terra");
    const imgCalls = rt.mcpCalls.filter((c) => c.tool === "generateImage");
    assert.ok(imgCalls.length >= 2);
    assert.ok(imgCalls.every((c) => c.args.model === "microsoft/mai-image-2.7-flash"));

    const ttsCalls = rt.mcpCalls.filter((c) => c.tool === "generateAudio");
    assert.equal(ttsCalls.length, 4);
    assert.ok(ttsCalls.every((c) => c.args.model === "microsoft/mai-voice-2.1-flash"));
    assert.ok(ttsCalls.every((c) => c.args.voice === "en-IN-Priya"));

    // Zero paid AI video calls in low-budget default mode
    assert.equal(
        rt.mcpCalls.filter((c) => c.tool === "generateVideo").length,
        0,
    );

    // Verify -filter_complex_script, eased motion, adelay frame-locked audio, SRT sidecar, and 2x Vision QA
    const mp4Renders = rt.mcpCalls.filter(
        (c) => c.tool === "runFfmpeg" && c.args.outputExtension === "mp4",
    );
    assert.equal(mp4Renders.length, 2, "Expected Cut v1 + healed Cut v2");
    for (const r of mp4Renders) {
        assert.ok(r.args.args.includes("-filter_complex_script"));
        for (const arg of r.args.args) {
            assert.ok(String(arg).length <= 1024);
        }
    }

    assert.equal(rt.getQaCalls(), 2, "Expected Vision QA Pass 1 + Pass 2 verification");
    assert.match(text, /cut-v2\.mp4/);
    assert.match(text, /subtitles\.srt/);
    assert.match(text, /adelay=/);
    assert.match(text, /cos\(PI/);
    assert.match(text, /Cut v2 Post-Fix Verification/);
    assert.match(text, /\[pbar\]/);
    assert.match(text, /Itemized Cost Ledger/);
});

test("video mode routes hero shot to minimax/minimax-h3 and secondary shot to alibaba/wan-2.2-fast with valid SSE", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime({ failQaFirstPass: false });

    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Mars hydroponic greenhouse 2045 --mode=video --music",
                stream: true,
            }),
        }),
        pollinations: rt.pollinations,
        mcp: rt.mcp,
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "text/event-stream");
    const rawSse = await res.text();
    assert.match(rawSse, /event: response\.created/);
    assert.match(rawSse, /event: response\.output_text\.delta/);
    assert.match(rawSse, /event: response\.completed/);
    assert.match(rawSse, /data: \[DONE\]/);

    const videoCalls = rt.mcpCalls.filter((c) => c.tool === "generateVideo");
    assert.equal(videoCalls.length, 2);
    assert.equal(videoCalls[0].args.model, "minimax/minimax-h3");
    assert.equal(videoCalls[1].args.model, "alibaba/wan-2.2-fast");
});

test("non-streaming mode returns clean JSON error response on failure", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime({ forcePlannerFail: true });
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ input: "Make a video about gravity", stream: false }),
        }),
        pollinations: rt.pollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 500);
    const json = await res.json();
    assert.equal(json.status, "failed");
    assert.ok(json.error?.message);
});

test("all upstream skills include unchanged SKILL.md and LICENSE files", async () => {
    for (const skill of [
        "polli",
        "hyperframes",
        "ffmpeg-skill",
        "manim-composer",
        "polli-video-director",
    ]) {
        const skillMd = path.join(REPO_ROOT, "skills", skill, "SKILL.md");
        const content = await fs.readFile(skillMd, "utf8");
        assert.ok(content.length > 200, `${skill}/SKILL.md should be populated`);
        if (skill !== "polli-video-director") {
            const lic = path.join(REPO_ROOT, "skills", skill, "LICENSE");
            const licText = await fs.readFile(lic, "utf8");
            assert.ok(licText.length > 50, `${skill}/LICENSE must be present`);
        }
    }
});

test("dry-run mode plans shots and estimates cost without spending media MCPs", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Explain quantum tunneling in 20 seconds --dry-run",
                stream: false,
            }),
        }),
        pollinations: rt.pollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.equal(rt.mcpCalls.length, 0, "Dry-run must make zero media MCP calls");
    assert.match(text, /Dry-Run Cost Estimate/);
    assert.match(text, /\$0\.0003/);
});

test("multi-turn 'give me video link' returns prior video URL at $0 without re-rendering", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: [
                    { role: "user", content: "Make a SaaS launch video for PulseFlow AI --image-only" },
                    {
                        role: "assistant",
                        content:
                            "### 2. Final Video\n[Watch Final Video (18.2s)](https://media.pollinations.ai/aa4475c3-4c8e-43c7-b2be-2c2384c5f1b1)\n[Download Subtitles (.srt)](https://media.pollinations.ai/sub-1234-5678-90ab-cdef12345678)",
                    },
                    { role: "user", content: "give me video link" },
                ],
                stream: false,
            }),
        }),
        pollinations: rt.pollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.equal(rt.mcpCalls.length, 0, "Link follow-up must spend 0 MCP calls");
    assert.equal(rt.chatCalls.length, 0, "Link follow-up must spend 0 LLM calls");
    assert.match(text, /https:\/\/media\.pollinations\.ai\/aa4475c3-4c8e-43c7-b2be-2c2384c5f1b1/);
    assert.match(text, /curl -L -o/);
});

test("multi-turn 'go' after --dry-run renders the previous user prompt cleanly without re-sending assistant transcript", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: [
                    { role: "user", content: "Explain DNS in 15 seconds --dry-run --image-only" },
                    { role: "assistant", content: "# Polli-Video-Director — Dry-Run Cost Estimate\n..." },
                    { role: "user", content: "go" },
                ],
                stream: false,
            }),
        }),
        pollinations: rt.pollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.equal(rt.mcpCalls.filter((c) => c.tool === "generateVideo").length, 0);
    assert.ok(rt.mcpCalls.filter((c) => c.tool === "runFfmpeg" && c.args.outputExtension === "mp4").length >= 1);
    // Verify the planner received the original user prompt without --dry-run or assistant prose
    const plannerPrompt = String(rt.chatCalls[0].body.messages[1].content);
    assert.match(plannerPrompt, /Explain DNS in 15 seconds/);
    assert.doesNotMatch(plannerPrompt, /Dry-Run Cost Estimate/);
    assert.match(text, /Image-Only Budget Mode/);
});

test("v2.2 FFmpeg filtergraph uses 24fps, ultrafast preset, and 44100 Hz resample after loudnorm", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Fast SaaS motion graphics promo --image-only",
                stream: false,
            }),
        }),
        pollinations: rt.pollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    const mp4Render = rt.mcpCalls.find(
        (c) => c.tool === "runFfmpeg" && c.args.outputExtension === "mp4",
    );
    assert.ok(mp4Render, "Expected MP4 render call");
    assert.ok(mp4Render.args.args.includes("ultrafast"), "Expected -preset ultrafast");
    assert.match(text, /fps=24/);
    assert.match(text, /acompressor=threshold=-18dB.*alimiter=limit=0\.95,aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo/);
    assert.match(text, /curl -L -o/);
});

test("v2.3 --heavy-edit routes compositing through computer:bash and defaults to microsoft/mai-image-2.7-flash", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "SaaS launch video with kinetic typography --image-only --heavy-edit",
                stream: false,
            }),
        }),
        pollinations: rt.pollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    const imgCalls = rt.mcpCalls.filter((c) => c.tool === "generateImage");
    assert.ok(imgCalls.length >= 2);
    assert.ok(imgCalls.every((c) => c.args.model === "microsoft/mai-image-2.7-flash"));
    const heavyCalls = rt.mcpCalls.filter(
        (c) => c.server === "computer" && c.tool === "bash" && String(c.args.command || "").includes("heavy_cut.mp4"),
    );
    assert.ok(heavyCalls.length >= 1, "Expected computer:bash heavy-edit render");
    assert.match(text, /heavy-cut\.mp4/);
});

test("v2.4 MAI Image 2.7 Flash always receives >=768px multiple-of-16 dimensions for 16:9 and 9:16", async () => {
    const { agent } = await loadAgent();
    for (const flag of ["--aspect=16:9", "--aspect=9:16", "--aspect=1:1"]) {
        const rt = createMockRuntime();
        const res = await agent({
            request: new Request("https://agent.local/v1/responses", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    input: `Tech product launch ${flag} --image-only`,
                    stream: false,
                }),
            }),
            pollinations: rt.pollinations,
            mcp: rt.mcp,
        });
        assert.equal(res.status, 200);
        const imgCalls = rt.mcpCalls.filter((c) => c.tool === "generateImage");
        assert.ok(imgCalls.length >= 1);
        for (const c of imgCalls) {
            assert.equal(c.args.model, "microsoft/mai-image-2.7-flash");
            const [w, h] = String(c.args.size).split("x").map(Number);
            assert.ok(w >= 768 && h >= 768, `MAI Image requires >=768px, got ${c.args.size}`);
            assert.equal(w % 16, 0, `MAI Image width must be multiple of 16, got ${w}`);
            assert.equal(h % 16, 0, `MAI Image height must be multiple of 16, got ${h}`);
        }
    }
});

test("v4.0 long-form (--duration=5m) spawns parallel chapter subagents and auto-routes to computer:bash", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Create a 5 minute documentary on solar sails --image-only --duration=5m",
                stream: false,
            }),
        }),
        pollinations: rt.pollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    // Multiple parallel planner calls for chapters
    const plannerCalls = rt.chatCalls.filter((c) => !Array.isArray(c.body.messages?.find((m) => m.role === "user")?.content));
    assert.ok(plannerCalls.length >= 2, `Expected >=2 parallel chapter sub-director calls, got ${plannerCalls.length}`);
    // Auto heavy-edit must route through computer:bash
    const heavyCalls = rt.mcpCalls.filter((c) => c.server === "computer" && c.tool === "bash" && String(c.args.command || "").includes("heavy_cut.mp4"));
    assert.ok(heavyCalls.length >= 1, "Expected auto heavy-edit routing to computer:bash for 5m film");
    assert.match(text, /\[SUBAGENT\]/);
});

test("v5.0 dynamic GPT-6.1 Terra tool-calling router replies conversationally without spending media MCPs", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const customPollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        if (Array.isArray(body.tools) && !body.messages.some((m) => m.role === "tool")) {
            return Response.json({
                choices: [{
                    message: {
                        role: "assistant",
                        content: "For a 15s dark-mode launch reel, try opening with a 2-second kinetic hook followed by a clean workflow diagram.",
                    },
                }],
                usage: { prompt_tokens: 180, completion_tokens: 45 },
            });
        }
        return rt.pollinations(urlPath, init);
    };
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Can you suggest 3 hook ideas for my SaaS video?\n\n[Studio Preferences: mode=image-only duration=15s aspect=16:9 voice=harper]",
                stream: false,
            }),
        }),
        pollinations: customPollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.match(json.output[0].content[0].text, /kinetic hook/i);
    assert.equal(rt.mcpCalls.length, 0, "Conversational reply must spend zero media MCPs");
});

test("v5.0 multi-turn link query with Studio Preferences finds MP4 URL from earlier assistant turns at $0", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: [
                    { role: "user", content: "Make a promo for PulseFlow" },
                    { role: "assistant", content: "### 2. Final Video (20.1s)\n- **Direct MP4 URL:** https://media.pollinations.ai/older-cut-999\n- **Subtitles (.srt):** https://media.pollinations.ai/older-sub-999" },
                    { role: "user", content: "What voice did you use?" },
                    { role: "assistant", content: "I used en-US-Harper via MAI Voice 2.1 Flash." },
                    { role: "user", content: "bro give me video link please\n\n[Studio Preferences: mode=image-only duration=15s aspect=16:9 voice=harper]" },
                ],
                stream: false,
            }),
        }),
        pollinations: rt.pollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.match(text, /older-cut-999/);
    assert.match(text, /older-sub-999/);
    assert.equal(rt.mcpCalls.length, 0, "Link follow-up must spend zero media MCPs");
});

test("v5.0 GPT-6.1 Terra produce_video tool call applies structured duration/voice/heavy_edit args", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const customPollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        if (Array.isArray(body.tools)) {
            return Response.json({
                choices: [{
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: [{
                            id: "call_1",
                            type: "function",
                            function: {
                                name: "produce_video",
                                arguments: JSON.stringify({
                                    prompt: "A 2-minute explainer on Mars solar sails",
                                    mode: "image-only",
                                    duration_sec: 120,
                                    voice: "priya",
                                    heavy_edit: "auto",
                                }),
                            },
                        }],
                    },
                }],
                usage: { prompt_tokens: 200, completion_tokens: 60 },
            });
        }
        return rt.pollinations(urlPath, init);
    };
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Make a 2 minute explainer on Mars solar sails with Priya voice",
                stream: false,
            }),
        }),
        pollinations: customPollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.match(text, /\[SUBAGENT\]/);
    const ttsCalls = rt.mcpCalls.filter((c) => c.tool === "generateAudio");
    assert.ok(ttsCalls.length >= 2 && ttsCalls.every((c) => c.args.voice === "en-IN-Priya"));
    const heavyCalls = rt.mcpCalls.filter((c) => c.server === "computer" && c.tool === "bash" && String(c.args.command || "").includes("heavy_cut.mp4"));
    assert.ok(heavyCalls.length >= 1, "Expected auto heavy-edit via computer:bash for 120s video");
});

test("v6.0 Exa MCP web_research tool call answers live web query without rendering video", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    let exaCalled = false;
    const customMcp = async (server, tool, args) => {
        if (server === "exa" && tool === "web_search_exa") {
            exaCalled = true;
            return {
                content: [{
                    type: "text",
                    text: JSON.stringify({
                        results: [{ title: "Pollinations 2026 Update", url: "https://pollinations.ai", text: "Pollinations launched GPT-6.1 Terra and MAI Image 2.7 Flash." }],
                    }),
                }],
            };
        }
        return rt.mcp(server, tool, args);
    };
    const customPollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        if (Array.isArray(body.tools) && !body.messages.some((m) => m.role === "tool")) {
            return Response.json({
                choices: [{
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: [{
                            id: "call_exa",
                            type: "function",
                            function: { name: "web_research", arguments: JSON.stringify({ query: "Pollinations 2026 models" }) },
                        }],
                    },
                }],
                usage: { prompt_tokens: 120, completion_tokens: 30 },
            });
        }
        return Response.json({
            choices: [{ message: { role: "assistant", content: "According to Exa search, Pollinations launched GPT-6.1 Terra and MAI Image 2.7 Flash (https://pollinations.ai)." } }],
            usage: { prompt_tokens: 150, completion_tokens: 40 },
        });
    };
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ input: "Search the web for latest Pollinations 2026 models", stream: false }),
        }),
        pollinations: customPollinations,
        mcp: customMcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.equal(exaCalled, true, "Expected exa:web_search_exa to be invoked");
    assert.match(text, /GPT-6\.1 Terra/);
    assert.equal(rt.mcpCalls.filter((c) => c.tool === "generateImage").length, 0, "Should not render video for research-only request");
});

test("v6.0 ASS burned-in subtitles (youtube_bold/center/lg) + Picture-in-Picture auto-routes to computer:bash", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const customPollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        const sys = String(body.messages?.[0]?.content || "");
        if (sys.includes("Polli-Video-Director v7.3")) {
            return Response.json({
                choices: [{
                    message: {
                        role: "assistant",
                        content: JSON.stringify({
                            title: "PiP + Subtitles Demo",
                            styleBible: "Crisp tech YouTube documentary",
                            aspect: "16:9",
                            voice: "auto",
                            colorGrade: "teal_orange",
                            shots: [
                                { id: 1, title: "Intro Hook", engine: "ai_image", visualPrompt: "Neon studio desk", pipPrompt: "Glowing telemetry chart overlay", pipPos: "top_right", narration: "Welcome to the breakdown.", durationSec: 2, audioSpeed: 1.15, audioVolume: 1.1, voice: "en-US-Harper", motion: "dramatic_punch", transition: "smoothleft", fitMode: "cover" },
                                { id: 2, title: "Deep Dive", engine: "ai_image", visualPrompt: "Server rack close up", narration: "Here is why speed matters.", durationSec: 3, audioSpeed: 0.95, audioVolume: 0.9, voice: "en-IN-Dhruv", motion: "ken_burns_diag", transition: "fade", fitMode: "cover" },
                            ],
                        }),
                    },
                }],
                usage: { prompt_tokens: 200, completion_tokens: 180 },
            });
        }
        return rt.pollinations(urlPath, init);
    };
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Make a tech breakdown --image-only --voice=auto --subtitles=youtube_bold --sub-pos=center --sub-size=lg --shots=2",
                stream: false,
            }),
        }),
        pollinations: customPollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.match(text, /ASS=youtube_bold/);
    assert.match(text, /ass=subtitles\.ass/);
    assert.match(text, /overlay=/);
    assert.match(text, /atempo=1\.15/);
    assert.match(text, /volume=1\.1/);
    const ttsVoices = rt.mcpCalls.filter((c) => c.tool === "generateAudio").map((c) => c.args.voice);
    assert.deepEqual(ttsVoices, ["en-US-Harper", "en-IN-Dhruv"]);
    const jsCalls = rt.mcpCalls.filter((c) => c.server === "computer" && c.tool === "javascript");
    assert.ok(jsCalls.some((c) => String(c.args.code || "").includes("subtitles.ass")), "Expected subtitles.ass written to computer workspace");
    const heavyCalls = rt.mcpCalls.filter((c) => c.server === "computer" && c.tool === "bash" && String(c.args.command || "").includes("heavy_cut.mp4"));
    assert.ok(heavyCalls.length >= 1, "Expected ASS + PiP to auto-route to computer:bash");
});

test("v6.0 DESIGN.md [Design Spec: ...] tag is injected into planner prompt and stripped from clean prompt", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    let seenDesignInPlanner = false;
    const customPollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        const sys = String(body.messages?.[0]?.content || "");
        if (sys.includes("Polli-Video-Director v7.3") && sys.includes("Cyberpunk amber noir")) {
            seenDesignInPlanner = true;
        }
        return rt.pollinations(urlPath, init);
    };
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Explain quantum tunneling --dry-run\n[Design Spec: Cyberpunk amber noir palette, 2s fast hook cuts, karaoke_gold subtitles]",
                stream: false,
            }),
        }),
        pollinations: customPollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.equal(seenDesignInPlanner, true, "Expected DESIGN.md spec to be injected into planner system prompt");
    assert.doesNotMatch(text, /\[Design Spec:/, "Clean prompt output should strip internal [Design Spec: ...] tag");
});

test("v6.0 --research flag grounds video script via Exa MCP before planning", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    let exaUsed = false;
    let plannerSawExa = false;
    const customMcp = async (server, tool, args) => {
        if (server === "exa" && tool === "web_search_exa") {
            exaUsed = true;
            return { content: [{ type: "text", text: JSON.stringify({ results: [{ title: "Starship Flight 9", url: "https://example.com", text: "Booster caught in 7 minutes." }] }) }] };
        }
        return rt.mcp(server, tool, args);
    };
    const customPollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        const sys = String(body.messages?.[0]?.content || "");
        if (sys.includes("Booster caught in 7 minutes")) plannerSawExa = true;
        return rt.pollinations(urlPath, init);
    };
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ input: "Make a documentary about Starship --dry-run --research=Starship Flight 9", stream: false }),
        }),
        pollinations: customPollinations,
        mcp: customMcp,
    });
    assert.equal(res.status, 200);
    assert.equal(exaUsed, true, "Expected Exa MCP to run during --research");
    assert.equal(plannerSawExa, true, "Expected Exa research snippets to ground the planner");
});

test("v7.0 Dynamic Mode (mode=dynamic, duration=auto) lets AI mix ai_video + ai_image dynamically", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const customPollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        const sys = String(body.messages?.[0]?.content || "");
        if (sys.includes("DYNAMIC MODE")) {
            return Response.json({
                choices: [{
                    message: {
                        role: "assistant",
                        content: JSON.stringify({
                            title: "Dynamic Mix Cut",
                            styleBible: "Cinematic hybrid",
                            aspect: "16:9",
                            voice: "auto",
                            shots: [
                                { id: 1, title: "Hero Flythrough", engine: "ai_video", videoTier: "hero", visualPrompt: "Drone shot over Jaipur", narration: "Welcome to Jaipur.", durationSec: 5, motion: "dolly_push", transition: "fade" },
                                { id: 2, title: "Data Insight", engine: "ai_image", visualPrompt: "Architectural blueprint", narration: "Every line has geometry.", durationSec: 3, motion: "ken_burns_diag", transition: "dissolve" },
                            ],
                        }),
                    },
                }],
                usage: { prompt_tokens: 180, completion_tokens: 140 },
            });
        }
        return rt.pollinations(urlPath, init);
    };
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Make a dynamic trailer about Jaipur --mode=dynamic --shots=2\n[Studio Preferences: mode=dynamic duration=auto heavy_edit=auto aspect=16:9 voice=auto]",
                stream: false,
            }),
        }),
        pollinations: customPollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.match(text, /Dynamic Mode/);
    assert.equal(rt.mcpCalls.filter((c) => c.tool === "generateVideo").length, 1, "Dynamic mode should call generateVideo for hero ai_video shot");
    assert.equal(rt.mcpCalls.filter((c) => c.tool === "generateImage").length, 1, "Dynamic mode should call generateImage for ai_image shot");
});

test("v7.0 delegate_subagents runs parallel specialist subagents (up to 6) with live telemetry", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    let subCalls = 0;
    const customPollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        const sys = String(body.messages?.[0]?.content || "");
        if (sys.includes('specialist subagent')) {
            subCalls++;
            return Response.json({
                choices: [{ message: { role: "assistant", content: `Specialist output #${subCalls}: locked optimal timing and style.` } }],
                usage: { prompt_tokens: 60, completion_tokens: 30 },
            });
        }
        if (Array.isArray(body.tools) && !body.messages.some((m) => m.role === "tool")) {
            return Response.json({
                choices: [{
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: [{
                            id: "call_sub",
                            type: "function",
                            function: {
                                name: "delegate_subagents",
                                arguments: JSON.stringify({
                                    tasks: [
                                        { role: "Subtitle Stylist", instruction: "Pick punchy karaoke_gold subtitle pacing" },
                                        { role: "Voice & SFX Director", instruction: "Cast Harper + Dhruv with crisp pauses" },
                                        { role: "Visual & PiP Director", instruction: "Plan 2s hook + top_right chart PiP" },
                                    ],
                                }),
                            },
                        }],
                    },
                }],
                usage: { prompt_tokens: 120, completion_tokens: 50 },
            });
        }
        return Response.json({
            choices: [{ message: { role: "assistant", content: "My 3 specialist subagents (Subtitles, Voice & SFX, Visual & PiP) prepared the full plan! Want me to render it now?" } }],
            usage: { prompt_tokens: 160, completion_tokens: 40 },
        });
    };
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ input: "Use subagents to design subtitles, audio, and PiP for my AI documentary", stream: false }),
        }),
        pollinations: customPollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.equal(subCalls, 3, "Expected 3 parallel specialist subagents to execute");
    assert.match(text, /\[SUBAGENT:START\] Subtitle Stylist/);
    assert.match(text, /\[SUBAGENT:DONE\] Voice & SFX Director/);
    assert.equal(rt.mcpCalls.length, 0, "Subagent planning without render must spend zero media MCPs");
});

test("v7.0 save_design_spec drafts DESIGN.md at $0 and casual questions never fall through to render", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const customPollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        if (Array.isArray(body.tools)) {
            return Response.json({
                choices: [{
                    message: {
                        role: "assistant",
                        content: null,
                        tool_calls: [{
                            id: "call_ds",
                            type: "function",
                            function: {
                                name: "save_design_spec",
                                arguments: JSON.stringify({
                                    title: "Tech Noir YouTube DESIGN.md",
                                    markdown: "# Visual Palette\n- Obsidian + Amber Honey\n# Subtitles\n- youtube_bold, bottom, md",
                                }),
                            },
                        }],
                    },
                }],
                usage: { prompt_tokens: 100, completion_tokens: 50 },
            });
        }
        return rt.pollinations(urlPath, init);
    };
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Write me a concise reusable DESIGN.md style guide for my YouTube channel without rendering a video yet.\n[Studio Preferences: mode=image-only duration=auto heavy_edit=auto]",
                stream: false,
            }),
        }),
        pollinations: customPollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.match(text, /```design-md/);
    assert.match(text, /Obsidian \+ Amber Honey/);
    assert.equal(rt.mcpCalls.length, 0, "DESIGN.md drafting must NEVER trigger media rendering");
});

test("v7.1 ASS subtitles strip {} braces, wrap 9:16 lines, and invalid xfade transitions fall back to fade", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const customPollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        const sys = String(body.messages?.[0]?.content || "");
        if (sys.includes("Polli-Video-Director v7.3")) {
            return Response.json({
                choices: [{
                    message: {
                        role: "assistant",
                        content: JSON.stringify({
                            title: "Shorts Safety Test",
                            styleBible: "Bold vertical",
                            aspect: "9:16",
                            voice: "auto",
                            shots: [
                                { id: 1, title: "Intro", engine: "ai_image", visualPrompt: "City skyline", narration: "Big {O(n)} complexity explained super clearly for vertical mobile viewers.", caption: "Big {O(n)} complexity explained super clearly for mobile", durationSec: 3, motion: "dolly_push", transition: "fade" },
                                { id: 2, title: "Next", engine: "ai_image", visualPrompt: "Code screen", narration: "Watch how fast it runs.", caption: "Watch how fast it runs", durationSec: 3, motion: "zoom_out", transition: "invalid_magic_wipe" },
                            ],
                        }),
                    },
                }],
                usage: { prompt_tokens: 150, completion_tokens: 120 },
            });
        }
        return rt.pollinations(urlPath, init);
    };
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ input: "Make a 9:16 short --image-only --aspect=9:16 --subtitles=youtube_bold --shots=2", stream: false }),
        }),
        pollinations: customPollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.doesNotMatch(text, /invalid_magic_wipe/, "Unsupported xfade transition must never reach FFmpeg");
    const jsCalls = rt.mcpCalls.filter((c) => c.server === "computer" && c.tool === "javascript");
    const assCode = jsCalls.map((c) => String(c.args.code || "")).join("\n");
    assert.match(assCode, /WrapStyle: 2/);
    assert.match(assCode, /Big O\(n\)/, "Braces {} in caption must be stripped so libass never breaks");
});

test("v7.1 <<DESIGN_SPEC>> preserves Markdown [brackets] cleanly without corrupting prompt", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    let sawBracketSpec = false;
    const customPollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        const sys = String(body.messages?.[0]?.content || "");
        if (sys.includes("[Hero Hook]") && sys.includes("[Fast 2s Cuts]")) sawBracketSpec = true;
        return rt.pollinations(urlPath, init);
    };
    const res = await agent({
        request: new Request("https://agent.local/v1/responses", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                input: "Explain black holes --dry-run\n[Studio Preferences: mode=image-only duration=auto]\n<<DESIGN_SPEC>># Channel Rules\n- [Hero Hook] in first 2s\n- [Fast 2s Cuts] on B-roll<</DESIGN_SPEC>>",
                stream: false,
            }),
        }),
        pollinations: customPollinations,
        mcp: rt.mcp,
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    const text = json.output[0].content[0].text;
    assert.equal(sawBracketSpec, true, "Expected <<DESIGN_SPEC>> with Markdown brackets to reach planner intact");
    assert.doesNotMatch(text, /<<DESIGN_SPEC>>/, "Internal <<DESIGN_SPEC>> wrapper must be stripped from output");
});
