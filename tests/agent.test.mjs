import { webcrypto } from "node:crypto";
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { transform } from "sucrase";

const REPO_ROOT = path.resolve(import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname), "..");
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

function createMockRuntime({ failQaFirstPass = false } = {}) {
    const mcpCalls = [];
    const chatCalls = [];
    let qaCalls = 0;
    let renderCount = 0;

    const pollinations = async (urlPath, init = {}) => {
        const body = JSON.parse(init.body || "{}");
        chatCalls.push({ urlPath, body });

        // Detect Vision QA call (multimodal user message with image_url)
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
                                  brightnessDelta: 0.04,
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
                          summary: "All four shots are crisp, well-lit, and accurately framed.",
                          findings: [],
                      };
            return Response.json({
                choices: [{ message: { content: JSON.stringify(review) } }],
                usage: { prompt_tokens: 420, completion_tokens: 95 },
            });
        }

        // Planner call
        const plan = {
            title: "How DNS Resolves in 40ms",
            styleBible: "cinematic tech documentary, deep navy and cyan glow",
            aspect: "16:9",
            voice: "nova",
            musicPrompt: "subtle pulse electronic underscore",
            shots: [
                {
                    id: 1,
                    engine: "ai_image",
                    title: "The Global Relay Race",
                    narration: "Every web address starts a global relay race before a single pixel loads.",
                    caption: "Every click starts a global relay race.",
                    visualPrompt: "Glowing fiber optic cables converging into a server hall",
                    motion: "zoom_in",
                    transition: "fade",
                },
                {
                    id: 2,
                    engine: "visuals_diagram",
                    title: "Four Hops to an IP",
                    narration: "Your resolver queries the root, top-level domain, and authoritative nameserver.",
                    caption: "Cache -> Resolver -> Root & TLD -> Authoritative.",
                    mermaidSource: "flowchart LR\n  A[Browser] --> B[Resolver]\n  B --> C[Root & TLD]\n  C --> D[Authoritative IP]",
                    motion: "static",
                    transition: "wipeleft",
                },
                {
                    id: 3,
                    engine: "visuals_chart",
                    title: "Lookup Latency Breakdown",
                    narration: "Cached lookups finish in twelve milliseconds; cold lookups take around thirty-eight.",
                    caption: "Cached: 12 ms. Cold recursion: 38 ms.",
                    chartSpec: {
                        title: "DNS Latency (ms)",
                        data: {
                            values: [
                                { stage: "OS Cache", ms: 1 },
                                { stage: "Resolver Cache", ms: 12 },
                                { stage: "Cold Lookup", ms: 38 },
                            ],
                        },
                        mark: "bar",
                        encoding: {
                            x: { field: "stage", type: "nominal" },
                            y: { field: "ms", type: "quantitative" },
                        },
                    },
                    motion: "static",
                    transition: "dissolve",
                },
                {
                    id: 4,
                    engine: "ai_video",
                    title: "Instant Connections",
                    narration: "TTL caching keeps the modern web feeling completely instantaneous.",
                    caption: "TTL caching keeps the web instant.",
                    visualPrompt: "Luminous streams of data flowing across a futuristic globe",
                    motion: "zoom_out",
                    transition: "fade",
                },
            ],
        };
        return Response.json({
            choices: [{ message: { content: JSON.stringify(plan) } }],
            usage: { prompt_tokens: 350, completion_tokens: 280 },
        });
    };

    const mcp = async (server, tool, args = {}) => {
        mcpCalls.push({ server, tool, args });
        if (server === "pollinations" && tool === "generateImage") {
            return {
                content: [
                    { type: "resource_link", uri: `https://media.pollinations.ai/img-${mcpCalls.length}.jpg` },
                ],
            };
        }
        if (server === "pollinations" && tool === "generateVideo") {
            return {
                content: [
                    { type: "resource_link", uri: `https://media.pollinations.ai/vid-${mcpCalls.length}.mp4` },
                ],
            };
        }
        if (server === "pollinations" && tool === "generateAudio") {
            return {
                content: [
                    { type: "resource_link", uri: `https://media.pollinations.ai/aud-${mcpCalls.length}.mp3` },
                ],
            };
        }
        if (server === "visuals") {
            return {
                content: [
                    { type: "resource_link", uri: `https://media.pollinations.ai/vis-${tool}-${mcpCalls.length}.png` },
                ],
            };
        }
        if (server === "computer" && tool === "javascript") {
            return { content: [{ type: "text", text: '{"bytes":1800}' }] };
        }
        if (server === "computer" && tool === "bash") {
            return {
                content: [
                    { type: "text", text: `https://media.pollinations.ai/filtergraph-${mcpCalls.length}.txt` },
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
                            streams: [{ codec_type: "video", width: 1280, height: 720, duration: "4.60" }],
                        }),
                    },
                ],
            };
        }
        if (server === "ffmpeg" && tool === "runFfmpeg") {
            // Enforce the real 1024-char per-arg Zod limit from apps/mcp/ffmpeg/worker.js!
            for (const a of args.args || []) {
                assert.ok(
                    typeof a === "string" && a.length <= 1024,
                    `ffmpeg arg exceeded 1024-char limit (${a.length} chars)`,
                );
            }
            if (args.outputExtension === "png") {
                return {
                    content: [
                        { type: "resource_link", uri: `https://media.pollinations.ai/sheet-${mcpCalls.length}.png` },
                    ],
                };
            }
            renderCount++;
            return {
                content: [
                    { type: "resource_link", uri: `https://media.pollinations.ai/cut-v${renderCount}.mp4` },
                ],
            };
        }
        throw new Error(`Unexpected MCP call: ${server}:${tool}`);
    };
    mcp.listTools = async () => [];

    return { pollinations, mcp, mcpCalls, chatCalls, getRenderCount: () => renderCount };
}

test("agent.ts transpiles with Pollinations' sucrase config and stays under 64 KiB", async () => {
    const { agent, sourceBytes } = await loadAgent();
    assert.equal(typeof agent, "function");
    assert.ok(sourceBytes <= 65_536, `agent.ts is ${sourceBytes} bytes (max 65,536)`);
});

test("returns help markdown cleanly for greeting queries without spending tools", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime();
    const req = new Request("https://gen.pollinations.ai/v1/responses", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ input: "help", stream: false }),
    });
    const res = await agent({ request: req, pollinations: rt.pollinations, mcp: rt.mcp });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.status, "completed");
    assert.match(json.output[0].content[0].text, /Polli-Video-Director/);
    assert.equal(rt.mcpCalls.length, 0);
});

test("runs full quest-credit hybrid pipeline, uses -filter_complex_script, and self-heals on QA defect", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime({ failQaFirstPass: true });
    const req = new Request("https://gen.pollinations.ai/v1/responses", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            input: "Make a 20s explainer video about how DNS works --qa-drill",
            stream: false,
        }),
    });

    const res = await agent({ request: req, pollinations: rt.pollinations, mcp: rt.mcp });
    assert.equal(res.status, 200);
    const json = await res.json();
    const outText = json.output[0].content[0].text;

    // Must have used all 4 MCP servers: pollinations, visuals, computer, ffmpeg
    const serversUsed = new Set(rt.mcpCalls.map((c) => c.server));
    assert.ok(serversUsed.has("pollinations"));
    assert.ok(serversUsed.has("visuals"));
    assert.ok(serversUsed.has("computer"));
    assert.ok(serversUsed.has("ffmpeg"));

    // Must have rendered Cut v1 AND Cut v2 (self-healed!)
    assert.equal(rt.getRenderCount(), 2);
    assert.match(outText, /https:\/\/media\.pollinations\.ai\/cut-v2\.mp4/);
    assert.match(outText, /Self-Healing Applied/);
    assert.match(outText, /eq=brightness=0\.04:contrast=1\.06/);

    // Must NOT have called generateVideo in default quest-credit mode
    assert.equal(
        rt.mcpCalls.filter((c) => c.tool === "generateVideo").length,
        0,
    );
});

test("supports optional paid AI video clips + music and streams valid Responses API SSE", async () => {
    const { agent } = await loadAgent();
    const rt = createMockRuntime({ failQaFirstPass: false });
    const req = new Request("https://gen.pollinations.ai/v1/responses", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
            input: "Create a sci-fi DNS video --mode=video --music",
            stream: true,
        }),
    });

    const res = await agent({ request: req, pollinations: rt.pollinations, mcp: rt.mcp });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /text\/event-stream/);
    const sse = await res.text();
    assert.match(sse, /event: response\.created/);
    assert.match(sse, /event: response\.output_text\.delta/);
    assert.match(sse, /event: response\.completed/);
    assert.match(sse, /data: \[DONE\]/);

    // Paid video clip + paid music must have been invoked
    assert.ok(rt.mcpCalls.some((c) => c.tool === "generateVideo"));
    assert.ok(
        rt.mcpCalls.some(
            (c) => c.tool === "generateAudio" && c.args.model === "elevenlabs/music-v2",
        ),
    );
});

test("all upstream skills include unchanged SKILL.md and LICENSE files", async () => {
    for (const skill of ["polli", "hyperframes", "ffmpeg-skill", "manim-composer"]) {
        const skillMd = path.join(REPO_ROOT, "skills", skill, "SKILL.md");
        const license = path.join(REPO_ROOT, "skills", skill, "LICENSE");
        const [mdStat, licStat] = await Promise.all([
            fs.stat(skillMd),
            fs.stat(license),
        ]);
        assert.ok(mdStat.size > 500, `${skill}/SKILL.md missing or empty`);
        assert.ok(licStat.size > 100, `${skill}/LICENSE missing or empty`);
    }
});
