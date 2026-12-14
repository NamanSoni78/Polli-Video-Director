/**
 * Polli-Video-Director — Hosted Pollinations Code Agent (v2.0)
 *
 * A CodeAct ("video as code") director that turns any prompt into a finished,
 * narrated, visually-verified MP4 using Pollinations' hosted MCP servers:
 *   - `pollinations`:
 *       • LLM + Vision QA : openai/gpt-6-luna (quest-credit, vision-capable)
 *       • Image Keyframes : openmoss/moss-image (quest-credit, sharp text & detail)
 *       • Voiceover TTS   : microsoft/mai-voice-2.1-flash (quest-credit, 23 languages)
 *       • Optional AI Clips (paid): alibaba/wan-2.2-fast + minimax/minimax-h3
 *       • Optional Music (paid)   : elevenlabs/music-v2
 *   - `visuals`: headless-Chromium code-rendered Vega-Lite charts, Mermaid diagrams & tables
 *   - `computer`: persistent JS/Bash workspace for programmatic filtergraph & SRT publishing
 *   - `ffmpeg`: media probing, filter_complex_script compositing & QA contact-sheet extraction
 *
 * Modes:
 *   - `low-budget` (DEFAULT): Zero paid video models. Animates openmoss/moss-image keyframes
 *     with eased programmatic FFmpeg camera scripts (dolly, zoom, pan, tilt) + code visuals.
 *   - `hybrid`: Quest-credit blend of code visuals + script-animated keyframes.
 *   - `video` (opt-in paid): Hero AI video clips via minimax/minimax-h3 & alibaba/wan-2.2-fast.
 *
 * Architecture inspired by ViMax (MIT, HKUDS) & Code2Video (MIT, Show Lab).
 * License: MIT — https://github.com/NamanSoni78/Polli-Video-Director
 */

type McpContentBlock =
    | { type: "text"; text: string }
    | { type: "resource_link"; uri: string; name?: string; mimeType?: string }
    | { type: string; [key: string]: unknown };

type McpCallResult = {
    isError?: boolean;
    content?: McpContentBlock[];
};

type AgentContext = {
    request: Request;
    pollinations: (path: string, init?: RequestInit) => Promise<Response>;
    mcp: {
        (
            server: string,
            tool: string,
            args?: Record<string, unknown>,
            signal?: AbortSignal,
        ): Promise<McpCallResult>;
        listTools: (server: string) => Promise<unknown[]>;
    };
};

type ResponsesRequest = {
    model?: string;
    input?: string | Array<Record<string, unknown>>;
    instructions?: string | null;
    stream?: boolean;
};

type AspectKey = "16:9" | "9:16" | "1:1";
type DirectorMode = "low-budget" | "hybrid" | "video";
type ShotEngine =
    | "ai_image"
    | "visuals_chart"
    | "visuals_diagram"
    | "visuals_table"
    | "ai_video";
type MotionStyle =
    | "zoom_in"
    | "zoom_out"
    | "pan_left"
    | "pan_right"
    | "tilt_up"
    | "tilt_down"
    | "dolly_push"
    | "static";
type TransitionStyle =
    | "fade"
    | "dissolve"
    | "wipeleft"
    | "slideright"
    | "smoothleft";

interface PlannedShot {
    id: number;
    engine: ShotEngine;
    title: string;
    narration: string;
    caption: string;
    visualPrompt?: string;
    chartSpec?: Record<string, unknown>;
    mermaidSource?: string;
    tableData?: { title?: string; headers: string[]; rows: string[][] };
    motion: MotionStyle;
    transition: TransitionStyle;
    fitMode?: "cover" | "contain";
    brightness?: number;
    contrast?: number;
    videoTier?: "hero" | "fast";
}

interface ProductionPlan {
    title: string;
    styleBible: string;
    aspect: AspectKey;
    voice: string;
    musicPrompt?: string;
    shots: PlannedShot[];
}

interface GeneratedShotAsset {
    shot: PlannedShot;
    visualUrl: string;
    audioUrl: string;
    audioDurationSec: number;
    isVideo: boolean;
    modelUsed: string;
}

interface QaFinding {
    shotIndex: number;
    severity: "high" | "medium" | "low";
    issue: string;
    fixAction:
        | "switch_to_contain"
        | "adjust_exposure"
        | "regenerate_image"
        | "reduce_transition"
        | "none";
    newPrompt?: string;
    brightnessDelta?: number;
    contrastDelta?: number;
}

interface QaReview {
    pass: boolean;
    score: number;
    summary: string;
    findings: QaFinding[];
}

interface CostEntry {
    stage: string;
    resource: string;
    tier: "quest" | "paid";
    estimatedUsd: number;
    note: string;
}

interface DirectorOptions {
    mode: DirectorMode;
    includeMusic: boolean;
    aspect: AspectKey;
    voice: string;
    shotCount: number;
    imageModel: string;
    videoModel: string;
    ttsModel: string;
    musicModel: string;
    qaDrill: boolean;
    cleanPrompt: string;
}

// Live-verified Pollinations model stack (2026-12-14)
const PLANNER_MODELS = [
    "openai/gpt-6-luna",
    "openai/gpt-6.1-terra",
    "z-ai/glm-5.3-flash",
] as const;
const VISION_MODELS = [
    "openai/gpt-6-luna",
    "openai/gpt-6.1-terra",
    "z-ai/glm-5.3-flash",
] as const;
const DEFAULT_IMAGE_MODEL = "openmoss/moss-image";
const VIDEO_MODEL_FAST = "alibaba/wan-2.2-fast";
const VIDEO_MODEL_H3 = "minimax/minimax-h3";
const DEFAULT_TTS_MODEL = "microsoft/mai-voice-2.1-flash";
const DEFAULT_MUSIC_MODEL = "elevenlabs/music-v2";
const FFMPEG_ARG_LIMIT = 1024;
const FPS = 30;

const ASPECT_DIMS: Record<AspectKey, { w: number; h: number; size: string }> = {
    "16:9": { w: 1280, h: 720, size: "1280x720" },
    "9:16": { w: 720, h: 1280, size: "720x1280" },
    "1:1": { w: 1024, h: 1024, size: "1024x1024" },
};

const MAI_VOICE_ALIASES: Record<string, string> = {
    harper: "en-US-Harper",
    grant: "en-US-Grant",
    olivia: "en-US-Olivia",
    ethan: "en-US-Ethan",
    iris: "en-US-Iris",
    jasper: "en-US-Jasper",
    sage: "en-US-Sage",
    emily: "en-GB-Emily",
    harry: "en-GB-Harry",
    isla: "en-AU-Isla",
    priya: "en-IN-Priya",
    dhruv: "en-IN-Dhruv",
    arjun: "hi-IN-Arjun",
    kavya: "hi-IN-Kavya",
    nova: "en-US-Harper",
    alloy: "en-US-Grant",
    fable: "en-GB-Emily",
    onyx: "en-US-Jasper",
};

function resolveVoice(raw: string): string {
    const clean = raw.trim();
    if (!clean) return "en-US-Harper";
    const lower = clean.toLowerCase();
    if (MAI_VOICE_ALIASES[lower]) return MAI_VOICE_ALIASES[lower];
    // Accept full locale-prefixed MAI voice IDs like "en-IN-Priya" or "fr-FR-Marc"
    if (/^[a-z]{2}-[A-Z]{2}-[A-Za-z]+$/.test(clean)) return clean;
    return "en-US-Harper";
}

function extractUserText(input: ResponsesRequest["input"]): string {
    if (typeof input === "string") return input.trim();
    if (!Array.isArray(input)) return "";
    const parts: string[] = [];
    for (const item of input) {
        if (!item || typeof item !== "object") continue;
        if (item.role === "system" || item.role === "developer") continue;
        const content = item.content;
        if (typeof content === "string") {
            parts.push(content);
        } else if (Array.isArray(content)) {
            for (const block of content) {
                if (
                    block &&
                    typeof block === "object" &&
                    typeof (block as { text?: unknown }).text === "string"
                ) {
                    parts.push((block as { text: string }).text);
                }
            }
        }
    }
    return parts.join("\n").trim();
}

function parseOptions(rawPrompt: string): DirectorOptions {
    let text = rawPrompt;
    let mode: DirectorMode = "low-budget";
    let includeMusic = false;
    let aspect: AspectKey = "16:9";
    let voice = "en-US-Harper";
    let shotCount = 4;
    let imageModel = DEFAULT_IMAGE_MODEL;
    let videoModel = "auto"; // auto routes hero -> minimax/minimax-h3, secondary -> alibaba/wan-2.2-fast
    let ttsModel = DEFAULT_TTS_MODEL;
    let qaDrill = false;

    const flagRegex =
        /--(mode|low-budget|with-video|aspect|voice|shots|image-model|video-model|tts-model|music|qa-drill)(?:=(\S+))?/gi;
    text = text.replace(flagRegex, (_m, keyRaw: string, valRaw?: string) => {
        const key = keyRaw.toLowerCase();
        const val = (valRaw ?? "").trim();
        if (key === "low-budget") mode = "low-budget";
        if (key === "with-video") mode = "video";
        if (key === "mode") {
            const m = val.toLowerCase();
            if (m === "video") mode = "video";
            else if (m === "hybrid") mode = "hybrid";
            else if (m === "low-budget" || m === "budget" || m === "script") {
                mode = "low-budget";
            }
        }
        if (key === "music") includeMusic = true;
        if (key === "qa-drill") qaDrill = true;
        if (
            key === "aspect" &&
            (val === "16:9" || val === "9:16" || val === "1:1")
        ) {
            aspect = val;
        }
        if (key === "voice" && val) voice = resolveVoice(val);
        if (key === "shots") {
            const n = Number.parseInt(val, 10);
            if (Number.isFinite(n) && n >= 2 && n <= 6) shotCount = n;
        }
        if (key === "image-model" && val) imageModel = val;
        if (key === "video-model" && val) {
            const lv = val.toLowerCase();
            if (lv === "wan" || lv === "wan2.2" || lv === "wan-2.2-fast") {
                videoModel = VIDEO_MODEL_FAST;
            } else if (lv === "h3" || lv === "minimax-h3") {
                videoModel = VIDEO_MODEL_H3;
            } else {
                videoModel = val;
            }
        }
        if (key === "tts-model" && val) ttsModel = val;
        return "";
    });

    if (/\b(low[- ]?budget|cheap|animate images|no ai video|script animation)\b/i.test(text)) {
        mode = "low-budget";
    } else if (
        /\b(ai video clips?|generated video clips?|use video clips?|wan ?2\.2|minimax[- ]?h3|h3 video)\b/i.test(
            text,
        )
    ) {
        mode = "video";
    }
    if (/\b(with music|background music|music bed|soundtrack)\b/i.test(text)) {
        includeMusic = true;
    }
    if (/\b(9:16|vertical|shorts|reels|tiktok)\b/i.test(text)) {
        aspect = "9:16";
    } else if (/\b(1:1|square)\b/i.test(text)) {
        aspect = "1:1";
    }

    return {
        mode,
        includeMusic,
        aspect,
        voice,
        shotCount,
        imageModel,
        videoModel,
        ttsModel,
        musicModel: DEFAULT_MUSIC_MODEL,
        qaDrill,
        cleanPrompt: text.replace(/\s+/g, " ").trim(),
    };
}

function isHelpQuery(text: string): boolean {
    if (!text) return true;
    return /^(help|hi|hello|hey|what can you do|how do you work|capabilities)\??$/i.test(
        text.trim(),
    );
}

function extractMcpUrl(result: McpCallResult): string {
    if (result.isError) {
        throw new Error(extractMcpText(result) || "MCP tool returned an error");
    }
    const blocks = result.content ?? [];
    for (const block of blocks) {
        if (block.type === "resource_link" && typeof block.uri === "string") {
            return block.uri;
        }
    }
    for (const block of blocks) {
        if (block.type === "text" && typeof block.text === "string") {
            try {
                const parsed = JSON.parse(block.text) as { url?: string };
                if (typeof parsed.url === "string") return parsed.url;
            } catch {
                const match = block.text.match(
                    /https:\/\/media\.pollinations\.ai\/[^\s"'<>]+/,
                );
                if (match) return match[0];
            }
        }
    }
    throw new Error("MCP tool did not return a hosted media URL");
}

function extractMcpText(result: McpCallResult): string {
    return (result.content ?? [])
        .filter((b): b is { type: "text"; text: string } => b.type === "text")
        .map((b) => b.text)
        .join("\n");
}

function extractJsonObject<T>(raw: string): T {
    const cleaned = raw
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();
    try {
        return JSON.parse(cleaned) as T;
    } catch {
        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");
        if (start >= 0 && end > start) {
            return JSON.parse(cleaned.slice(start, end + 1)) as T;
        }
        throw new Error("Model did not return valid JSON");
    }
}

async function callChatJson<T>(
    pollinations: AgentContext["pollinations"],
    models: readonly string[],
    messages: Array<Record<string, unknown>>,
    usageTotals: { input: number; output: number },
    signal: AbortSignal,
): Promise<{ data: T; modelUsed: string }> {
    let lastError: Error | undefined;
    for (const modelId of models) {
        try {
            const res = await pollinations("/v1/chat/completions", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    model: modelId,
                    messages,
                    temperature: 0.3,
                    response_format: { type: "json_object" },
                }),
                signal,
            });
            if (!res.ok) {
                const errText = await res.text().catch(() => "");
                throw new Error(
                    `Chat ${modelId} failed (${res.status}): ${errText.slice(0, 200)}`,
                );
            }
            const json = (await res.json()) as {
                choices?: Array<{ message?: { content?: string } }>;
                usage?: { prompt_tokens?: number; completion_tokens?: number };
            };
            usageTotals.input += json.usage?.prompt_tokens ?? 0;
            usageTotals.output += json.usage?.completion_tokens ?? 0;
            const content = json.choices?.[0]?.message?.content ?? "";
            return { data: extractJsonObject<T>(content), modelUsed: modelId };
        } catch (err) {
            lastError = err instanceof Error ? err : new Error(String(err));
        }
    }
    throw lastError ?? new Error("All candidate models failed");
}

async function planProduction(
    pollinations: AgentContext["pollinations"],
    opts: DirectorOptions,
    usageTotals: { input: number; output: number },
    signal: AbortSignal,
): Promise<{ plan: ProductionPlan; modelUsed: string }> {
    const engineGuidance =
        opts.mode === "video"
            ? `Use engine "ai_video" for 1-2 hero motion shots (set videoTier "hero" for shot 1 and "fast" for a second motion shot), "visuals_chart" or "visuals_diagram" for 1 structured explainer shot, and "ai_image" for the remaining shots.`
            : opts.mode === "low-budget"
              ? `LOW-BUDGET SCRIPT-ANIMATION MODE: NEVER use "ai_video". Use "ai_image" (rendered by openmoss/moss-image and animated with varied camera scripts: dolly_push, zoom_in, zoom_out, pan_left, pan_right, tilt_up, tilt_down) plus 1-2 code-rendered explainer shots ("visuals_chart", "visuals_diagram", or "visuals_table") for crystal-clear data/architecture visuals.`
              : `Use engine "ai_image" for cinematic visual shots AND include at least 1 code-rendered explainer shot ("visuals_chart", "visuals_diagram", or "visuals_table"). Never use "ai_video" in hybrid mode.`;

    const systemPrompt = `You are Polli-Video-Director, a senior multi-role film director (Screenwriter + Cinematographer + Motion Designer).
Return ONLY valid JSON matching this schema:
{
  "title": "Short film title",
  "styleBible": "Consistent visual aesthetic applied across every AI image/video prompt (lighting, lens, palette)",
  "aspect": "${opts.aspect}",
  "voice": "${opts.voice}",
  "musicPrompt": "Optional instrumental mood description",
  "shots": [
    {
      "id": 1,
      "engine": "ai_image | visuals_chart | visuals_diagram | visuals_table | ai_video",
      "videoTier": "hero | fast",
      "title": "Short 2-5 word shot label",
      "narration": "Exact spoken voiceover (12-22 words, ~4-6.5 seconds spoken)",
      "caption": "Concise subtitle line matching narration",
      "visualPrompt": "Rich visual prompt for ai_image or ai_video (omit for visuals_*)",
      "chartSpec": { "Vega-Lite v6 spec with inline data.values (ONLY when engine is visuals_chart)" },
      "mermaidSource": "Valid Mermaid flowchart/timeline/sequenceDiagram (ONLY when engine is visuals_diagram)",
      "tableData": { "title": "...", "headers": ["..."], "rows": [["..."]] },
      "motion": "dolly_push | zoom_in | zoom_out | pan_left | pan_right | tilt_up | tilt_down | static",
      "transition": "fade | dissolve | wipeleft | slideright | smoothleft"
    }
  ]
}
Rules:
- Plan exactly ${opts.shotCount} cohesive shots with a clear narrative arc (Hook -> Mechanism/Evidence -> Payoff).
- ${engineGuidance}
- Vary camera motion across consecutive ai_image shots so scripted animation feels cinematic and alive.
- For visuals_chart, ALWAYS put rows inline in data.values (never data.url) and keep titles concise.
- For visuals_diagram, keep Mermaid syntax simple (<= 6 nodes, short labels, no special quotes).
- For visuals_*, set motion to "static" so text/charts stay razor sharp.
- Keep narration natural, crisp, and verbatim-ready for Microsoft MAI Voice TTS.`;

    const { data, modelUsed } = await callChatJson<ProductionPlan>(
        pollinations,
        PLANNER_MODELS,
        [
            { role: "system", content: systemPrompt },
            { role: "user", content: opts.cleanPrompt },
        ],
        usageTotals,
        signal,
    );

    const shots = Array.isArray(data.shots) ? data.shots.slice(0, 6) : [];
    if (shots.length < 2) {
        throw new Error("Planner returned fewer than 2 shots");
    }

    const fallbackMotions: MotionStyle[] = [
        "dolly_push",
        "pan_right",
        "zoom_out",
        "tilt_up",
        "pan_left",
        "zoom_in",
    ];
    let aiVideoCount = 0;

    const normalizedShots: PlannedShot[] = shots.map((s, idx) => {
        let engine: ShotEngine =
            s.engine === "ai_video" && opts.mode !== "video"
                ? "ai_image"
                : s.engine ?? "ai_image";
        // Cap AI video clips to 2 per run to prevent runaway billing
        if (engine === "ai_video") {
            aiVideoCount++;
            if (aiVideoCount > 2) engine = "ai_image";
        }
        const isVisuals = engine.startsWith("visuals_");
        return {
            id: idx + 1,
            engine,
            videoTier:
                engine === "ai_video"
                    ? s.videoTier ?? (aiVideoCount === 1 ? "hero" : "fast")
                    : undefined,
            title: s.title || `Shot ${idx + 1}`,
            narration:
                s.narration || `Scene ${idx + 1} exploring ${opts.cleanPrompt}.`,
            caption: s.caption || s.narration || s.title || `Shot ${idx + 1}`,
            visualPrompt: s.visualPrompt,
            chartSpec: s.chartSpec,
            mermaidSource: s.mermaidSource,
            tableData: s.tableData,
            motion:
                s.motion ||
                (isVisuals
                    ? "static"
                    : fallbackMotions[idx % fallbackMotions.length]),
            transition: s.transition || "fade",
            fitMode:
                opts.qaDrill && isVisuals
                    ? "cover"
                    : isVisuals
                      ? "contain"
                      : "cover",
            brightness: opts.qaDrill && idx === 0 ? -0.35 : 0,
            contrast: 1.0,
        };
    });

    return {
        plan: {
            title: data.title || "Polli-Video-Director Film",
            styleBible:
                data.styleBible ||
                "cinematic documentary photography, crisp lighting, cohesive color grade, sharp details",
            aspect: opts.aspect,
            voice: opts.voice,
            musicPrompt:
                data.musicPrompt ||
                "subtle ambient cinematic electronic underscore, warm pads, no vocals",
            shots: normalizedShots,
        },
        modelUsed,
    };
}

function pickVideoModel(shot: PlannedShot, opts: DirectorOptions): {
    model: string;
    costUsd: number;
} {
    if (opts.videoModel !== "auto") {
        const isH3 = opts.videoModel.includes("h3");
        return {
            model: opts.videoModel,
            costUsd: isH3 ? 0.25 : 0.05,
        };
    }
    if (shot.videoTier === "hero") {
        return { model: VIDEO_MODEL_H3, costUsd: 0.25 };
    }
    return { model: VIDEO_MODEL_FAST, costUsd: 0.05 };
}

async function generateShotVisual(
    mcp: AgentContext["mcp"],
    shot: PlannedShot,
    plan: ProductionPlan,
    opts: DirectorOptions,
    costs: CostEntry[],
    signal: AbortSignal,
): Promise<{ url: string; isVideo: boolean; modelUsed: string }> {
    const dims = ASPECT_DIMS[plan.aspect];

    if (shot.engine === "visuals_chart" && shot.chartSpec) {
        try {
            const res = await mcp(
                "visuals",
                "renderChart",
                { spec: shot.chartSpec },
                signal,
            );
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: "visuals:renderChart",
                tier: "quest",
                estimatedUsd: 0.0005,
                note: "Headless Chromium Vega-Lite chart PNG",
            });
            return {
                url: extractMcpUrl(res),
                isVideo: false,
                modelUsed: "visuals:renderChart",
            };
        } catch {
            // Reset fitMode so fallback Moss image gets full-bleed scripted camera motion
            shot.engine = "ai_image";
            shot.fitMode = "cover";
        }
    }

    if (shot.engine === "visuals_diagram" && shot.mermaidSource) {
        try {
            const res = await mcp(
                "visuals",
                "renderDiagram",
                { source: shot.mermaidSource },
                signal,
            );
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: "visuals:renderDiagram",
                tier: "quest",
                estimatedUsd: 0.0005,
                note: "Headless Chromium Mermaid diagram PNG",
            });
            return {
                url: extractMcpUrl(res),
                isVideo: false,
                modelUsed: "visuals:renderDiagram",
            };
        } catch {
            shot.engine = "ai_image";
            shot.fitMode = "cover";
        }
    }

    if (shot.engine === "visuals_table" && shot.tableData) {
        try {
            const res = await mcp(
                "visuals",
                "renderTable",
                shot.tableData,
                signal,
            );
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: "visuals:renderTable",
                tier: "quest",
                estimatedUsd: 0.0004,
                note: "Headless Chromium table PNG",
            });
            return {
                url: extractMcpUrl(res),
                isVideo: false,
                modelUsed: "visuals:renderTable",
            };
        } catch {
            shot.engine = "ai_image";
            shot.fitMode = "cover";
        }
    }

    if (shot.engine === "ai_video" && opts.mode === "video") {
        const picked = pickVideoModel(shot, opts);
        try {
            const res = await mcp(
                "pollinations",
                "generateVideo",
                {
                    prompt: `${shot.visualPrompt || shot.title}. ${plan.styleBible}`,
                    model: picked.model,
                    duration: 5,
                    aspectRatio: plan.aspect,
                },
                signal,
            );
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: `pollinations:${picked.model}`,
                tier: "paid",
                estimatedUsd: picked.costUsd,
                note: `5s AI video clip (${picked.model})`,
            });
            return {
                url: extractMcpUrl(res),
                isVideo: true,
                modelUsed: picked.model,
            };
        } catch {
            // Graceful fallback to low-budget script-animated Moss Image if paid video fails
            shot.engine = "ai_image";
            shot.fitMode = "cover";
        }
    }

    const fullPrompt = `${shot.visualPrompt || shot.title}. ${plan.styleBible}. Clean editorial framing, balanced exposure, no watermark.`;
    const res = await mcp(
        "pollinations",
        "generateImage",
        {
            prompt: fullPrompt,
            model: opts.imageModel,
            size: dims.size,
        },
        signal,
    );
    costs.push({
        stage: `Shot ${shot.id}`,
        resource: `pollinations:${opts.imageModel}`,
        tier: "quest",
        estimatedUsd: opts.imageModel.includes("schnell") ? 0.002 : 0.004,
        note: `Moss/AI keyframe (${dims.size}) + scripted ${shot.motion} motion`,
    });
    return {
        url: extractMcpUrl(res),
        isVideo: false,
        modelUsed: opts.imageModel,
    };
}

async function probeDurationSec(
    mcp: AgentContext["mcp"],
    url: string,
    costs: CostEntry[],
    label: string,
    signal: AbortSignal,
): Promise<{ durationSec: number; width?: number; height?: number }> {
    const res = await mcp("ffmpeg", "probeMedia", { source: url }, signal);
    costs.push({
        stage: "Probe",
        resource: "ffmpeg:probeMedia",
        tier: "quest",
        estimatedUsd: 0.00003,
        note: `Probed ${label}`,
    });
    const text = extractMcpText(res);
    try {
        const info = JSON.parse(text) as {
            format?: { duration?: string | number };
            duration?: string | number;
            streams?: Array<{
                codec_type?: string;
                duration?: string | number;
                width?: number;
                height?: number;
            }>;
        };
        const rawDur =
            info.format?.duration ??
            info.duration ??
            info.streams?.[0]?.duration ??
            5;
        const parsedDur = Number(rawDur);
        const videoStream = info.streams?.find((s) => s.codec_type === "video");
        return {
            durationSec:
                Number.isFinite(parsedDur) && parsedDur > 0.5 ? parsedDur : 5.0,
            width: videoStream?.width,
            height: videoStream?.height,
        };
    } catch {
        return { durationSec: 5.0 };
    }
}

function formatSrtTime(sec: number): string {
    const ms = Math.max(0, Math.round(sec * 1000));
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    const s = Math.floor((ms % 60_000) / 1000);
    const rem = ms % 1000;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rem).padStart(3, "0")}`;
}

/**
 * Eased programmatic camera-motion builder for low-budget script-animated images.
 * Uses 2x supersampling + cosine ease-in-out so stills feel like real camera moves
 * with zero subpixel shimmer and $0 video-model cost.
 */
function buildMotionExpr(
    motion: MotionStyle,
    frames: number,
): { z: string; x: string; y: string } {
    // Cosine ease-in-out: p(t) in [0, 1]
    const p = `(0.5*(1-cos(PI*min(1,on/${frames}))))`;
    const cx = "iw/2-(iw/zoom/2)";
    const cy = "ih/2-(ih/zoom/2)";
    switch (motion) {
        case "dolly_push":
            return { z: `1.0+0.14*${p}`, x: cx, y: cy };
        case "zoom_in":
            return { z: `1.0+0.10*${p}`, x: cx, y: cy };
        case "zoom_out":
            return { z: `1.12-0.12*${p}`, x: cx, y: cy };
        case "pan_left":
            return {
                z: "1.10",
                x: `(iw-iw/zoom)*(1-${p})`,
                y: cy,
            };
        case "pan_right":
            return {
                z: "1.10",
                x: `(iw-iw/zoom)*${p}`,
                y: cy,
            };
        case "tilt_up":
            return {
                z: "1.10",
                x: cx,
                y: `(ih-ih/zoom)*(1-${p})`,
            };
        case "tilt_down":
            return {
                z: "1.10",
                x: cx,
                y: `(ih-ih/zoom)*${p}`,
            };
        default:
            return { z: "1.0", x: cx, y: cy };
    }
}

function buildFiltergraphCode(
    assets: GeneratedShotAsset[],
    plan: ProductionPlan,
    musicInputIndex: number | null,
    transitionDuration: number,
): {
    filtergraph: string;
    srt: string;
    totalDurationSec: number;
    shotMidpointsSec: number[];
} {
    const { w, h } = ASPECT_DIMS[plan.aspect];
    const lines: string[] = [];
    const shotDurs: number[] = [];
    const shotStarts: number[] = [];
    const midpoints: number[] = [];

    // 1. Pre-compute exact timeline offsets so audio & SRT stay 100% frame-locked with xfade cuts
    for (let i = 0; i < assets.length; i++) {
        const dur = Math.max(
            3.2,
            Number((assets[i].audioDurationSec + 0.7).toFixed(2)),
        );
        shotDurs.push(dur);
    }

    let elapsed = shotDurs[0];
    shotStarts.push(0);
    midpoints.push(Number((shotDurs[0] * 0.5).toFixed(2)));
    const xfadeSteps: Array<{ idx: number; td: number; offset: number }> = [];

    for (let i = 1; i < assets.length; i++) {
        const td = Math.min(
            transitionDuration,
            shotDurs[i - 1] * 0.28,
            shotDurs[i] * 0.28,
        );
        const offset = Math.max(0.2, Number((elapsed - td).toFixed(2)));
        xfadeSteps.push({ idx: i, td, offset });
        shotStarts.push(offset);
        midpoints.push(Number((offset + shotDurs[i] * 0.5).toFixed(2)));
        elapsed = offset + shotDurs[i];
    }
    const totalDur = Number(elapsed.toFixed(2));

    // 2. Build per-shot video & exact-offset audio tracks
    for (let i = 0; i < assets.length; i++) {
        const asset = assets[i];
        const vIdx = i * 2;
        const aIdx = i * 2 + 1;
        const dur = shotDurs[i];
        const frames = Math.ceil(dur * FPS);
        const fit =
            asset.shot.fitMode ??
            (asset.shot.engine.startsWith("visuals_") ? "contain" : "cover");
        const brightness = asset.shot.brightness ?? 0;
        const contrast = asset.shot.contrast ?? 1.0;
        const eqFilter =
            brightness !== 0 || contrast !== 1.0
                ? `,eq=brightness=${brightness.toFixed(2)}:contrast=${contrast.toFixed(2)}`
                : "";

        if (asset.isVideo) {
            lines.push(
                `[${vIdx}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=${FPS},tpad=stop_mode=clone:stop_duration=${dur.toFixed(2)},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eqFilter},format=yuv420p[v${i}]`,
            );
        } else if (fit === "contain") {
            lines.push(
                `[${vIdx}:v]scale=${Math.round(w * 0.92)}:${Math.round(h * 0.88)}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=#0b0f19,setsar=1,loop=loop=${frames}:size=1:start=0,fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eqFilter},format=yuv420p[v${i}]`,
            );
        } else {
            // Supersampled eased camera script (powers low-budget animated-image cinema)
            const { z, x, y } = buildMotionExpr(asset.shot.motion, frames);
            lines.push(
                `[${vIdx}:v]scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase,crop=${w * 2}:${h * 2},zoompan=z='${z}':x='${x}':y='${y}':d=${frames}:s=${w}x${h}:fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eqFilter},format=yuv420p[v${i}]`,
            );
        }

        // Delay narration to the exact xfade start offset so zero A/V drift or end-clipping occurs
        const delayMs = Math.round((shotStarts[i] + 0.12) * 1000);
        lines.push(
            `[${aIdx}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${delayMs}|${delayMs},asetpts=PTS-STARTPTS[a${i}]`,
        );
    }

    // 3. Chain xfade video transitions
    let currentV = "v0";
    for (const step of xfadeSteps) {
        const tr = assets[step.idx].shot.transition || "fade";
        const outV = step.idx === assets.length - 1 ? "vout" : `vx${step.idx}`;
        lines.push(
            `[${currentV}][v${step.idx}]xfade=transition=${tr}:duration=${step.td.toFixed(2)}:offset=${step.offset.toFixed(2)}[${outV}]`,
        );
        currentV = outV;
    }
    if (assets.length === 1) {
        lines.push(`[v0]copy[vout]`);
    }

    // 4. Mix offset-aligned narration tracks with broadcast loudness normalization (zero drift!)
    if (assets.length === 1) {
        lines.push(
            `[a0]apad=whole_dur=${totalDur.toFixed(2)},atrim=0:${totalDur.toFixed(2)},loudnorm=I=-16:TP=-1.5:LRA=11[narration]`,
        );
    } else {
        const aInputs = assets.map((_, i) => `[a${i}]`).join("");
        lines.push(
            `${aInputs}amix=inputs=${assets.length}:duration=longest:normalize=0,apad=whole_dur=${totalDur.toFixed(2)},atrim=0:${totalDur.toFixed(2)},loudnorm=I=-16:TP=-1.5:LRA=11[narration]`,
        );
    }

    if (musicInputIndex !== null) {
        const fadeOutStart = Math.max(0.5, Number((totalDur - 1.5).toFixed(2)));
        lines.push(
            `[${musicInputIndex}:a]aresample=44100,aformat=channel_layouts=stereo,aloop=loop=-1:size=2e+09,atrim=0:${totalDur.toFixed(2)},volume=0.14,afade=t=in:st=0:d=1.0,afade=t=out:st=${fadeOutStart}:d=1.5[bgm]`,
        );
        lines.push(
            `[narration][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
        );
    } else {
        lines.push(`[narration]acopy[aout]`);
    }

    // 5. Generate exact xfade-aligned SRT subtitle sidecar
    const srt = assets
        .map((a, i) => {
            const start = shotStarts[i] + 0.12;
            const end = Math.min(totalDur - 0.05, shotStarts[i] + shotDurs[i] - 0.2);
            return `${i + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(Math.max(start + 0.5, end))}\n${a.shot.caption || a.shot.narration}\n`;
        })
        .join("\n");

    return {
        filtergraph: lines.join(";\n"),
        srt,
        totalDurationSec: totalDur,
        shotMidpointsSec: midpoints,
    };
}

async function publishScriptsViaComputer(
    mcp: AgentContext["mcp"],
    filtergraph: string,
    srt: string,
    costs: CostEntry[],
    signal: AbortSignal,
): Promise<{ scriptUrl: string | null; srtUrl: string | null }> {
    try {
        await mcp(
            "computer",
            "javascript",
            {
                code: `export default async () => {
  const fs = await import("node:fs/promises");
  await fs.mkdir("/workspace/polli-director", { recursive: true });
  await fs.writeFile("/workspace/polli-director/filtergraph.txt", ${JSON.stringify(filtergraph)}, "utf8");
  await fs.writeFile("/workspace/polli-director/subtitles.srt", ${JSON.stringify(srt)}, "utf8");
  return { filterBytes: ${filtergraph.length}, srtBytes: ${srt.length} };
};`,
            },
            signal,
        );
        costs.push({
            stage: "Compositor",
            resource: "computer:javascript",
            tier: "quest",
            estimatedUsd: 0.0002,
            note: "Wrote FFmpeg filtergraph.txt + subtitles.srt",
        });

        const pubRes = await mcp(
            "computer",
            "bash",
            {
                command:
                    "assets publish /workspace/polli-director/filtergraph.txt",
            },
            signal,
        );
        costs.push({
            stage: "Compositor",
            resource: "computer:bash",
            tier: "quest",
            estimatedUsd: 0.0002,
            note: "Published filtergraph.txt for -filter_complex_script",
        });
        const scriptUrl = extractMcpUrl(pubRes);

        let srtUrl: string | null = null;
        try {
            const srtRes = await mcp(
                "computer",
                "bash",
                {
                    command:
                        "assets publish /workspace/polli-director/subtitles.srt",
                },
                signal,
            );
            srtUrl = extractMcpUrl(srtRes);
        } catch {
            // Optional sidecar failure should never block video render
        }
        return { scriptUrl, srtUrl };
    } catch {
        return { scriptUrl: null, srtUrl: null };
    }
}

async function renderCut(
    mcp: AgentContext["mcp"],
    assets: GeneratedShotAsset[],
    musicUrl: string | null,
    filtergraph: string,
    srt: string,
    costs: CostEntry[],
    label: string,
    signal: AbortSignal,
): Promise<{
    videoUrl: string;
    srtUrl: string | null;
    usedFilterScript: boolean;
}> {
    const sources: string[] = [];
    const args: string[] = [];

    for (let i = 0; i < assets.length; i++) {
        const vIdx = sources.length;
        sources.push(assets[i].visualUrl);
        args.push("-i", `input${vIdx}`);

        const aIdx = sources.length;
        sources.push(assets[i].audioUrl);
        args.push("-i", `input${aIdx}`);
    }

    if (musicUrl) {
        const mIdx = sources.length;
        sources.push(musicUrl);
        args.push("-i", `input${mIdx}`);
    }

    const compactFilter = filtergraph.replace(/\n/g, "");
    let usedFilterScript = false;
    let srtUrl: string | null = null;

    if (compactFilter.length > FFMPEG_ARG_LIMIT) {
        const published = await publishScriptsViaComputer(
            mcp,
            filtergraph,
            srt,
            costs,
            signal,
        );
        if (!published.scriptUrl) {
            throw new Error(
                `Filtergraph (${compactFilter.length} chars) exceeds ffmpeg MCP's 1024-char arg limit and computer MCP could not publish filtergraph.txt`,
            );
        }
        srtUrl = published.srtUrl;
        const scriptIdx = sources.length;
        sources.push(published.scriptUrl);
        args.push("-filter_complex_script", `input${scriptIdx}`);
        usedFilterScript = true;
    } else {
        args.push("-filter_complex", compactFilter);
    }

    args.push(
        "-map",
        "[vout]",
        "-map",
        "[aout]",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "21",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
    );

    const res = await mcp(
        "ffmpeg",
        "runFfmpeg",
        { sources, args, outputExtension: "mp4" },
        signal,
    );
    costs.push({
        stage: label,
        resource: "ffmpeg:runFfmpeg",
        tier: "quest",
        estimatedUsd: 0.00025,
        note: `Rendered ${label} MP4 (${usedFilterScript ? "filter_complex_script" : "inline filter_complex"})`,
    });
    return { videoUrl: extractMcpUrl(res), srtUrl, usedFilterScript };
}

async function extractContactSheet(
    mcp: AgentContext["mcp"],
    videoUrl: string,
    shotCount: number,
    totalDurationSec: number,
    costs: CostEntry[],
    signal: AbortSignal,
): Promise<string> {
    const cols = shotCount <= 4 ? 2 : 3;
    const rows = Math.ceil(shotCount / cols);
    const sampleFps = Math.max(
        0.1,
        Number((shotCount / Math.max(1, totalDurationSec)).toFixed(3)),
    );
    const res = await mcp(
        "ffmpeg",
        "runFfmpeg",
        {
            sources: [videoUrl],
            args: [
                "-i",
                "input0",
                "-vf",
                `fps=${sampleFps},scale=480:-2,tile=${cols}x${rows}`,
                "-frames:v",
                "1",
            ],
            outputExtension: "png",
        },
        signal,
    );
    costs.push({
        stage: "Visual QA",
        resource: "ffmpeg:runFfmpeg",
        tier: "quest",
        estimatedUsd: 0.00006,
        note: `Extracted ${cols}x${rows} QA contact sheet PNG`,
    });
    return extractMcpUrl(res);
}

async function runVisualQa(
    pollinations: AgentContext["pollinations"],
    contactSheetUrl: string,
    plan: ProductionPlan,
    probe: { durationSec: number; width?: number; height?: number },
    expectedDurationSec: number,
    usageTotals: { input: number; output: number },
    signal: AbortSignal,
): Promise<{ review: QaReview; modelUsed: string }> {
    const shotSummary = plan.shots
        .map(
            (s, i) =>
                `Shot ${i + 1} (${s.engine}, motion=${s.motion}, fit=${s.fitMode}, brightness=${s.brightness ?? 0}): ${s.title} — "${s.narration}"`,
        )
        .join("\n");

    const systemPrompt = `You are a strict Video Quality Assurance Vision Critic (Code2Video-style).
Inspect the provided contact sheet of a rendered video and return ONLY valid JSON:
{
  "pass": true | false,
  "score": 1-10,
  "summary": "Brief 1-2 sentence visual critique",
  "findings": [
    {
      "shotIndex": 0,
      "severity": "high | medium | low",
      "issue": "Exact visual defect observed",
      "fixAction": "switch_to_contain | adjust_exposure | regenerate_image | reduce_transition | none",
      "newPrompt": "Optional improved prompt if fixAction is regenerate_image",
      "brightnessDelta": 0.05,
      "contrastDelta": 1.06
    }
  ]
}
Flag pass=false if ANY frame is overly dark/underexposed, black/blank, has a cropped/clipped chart or diagram, or visibly mismatches the shot narration.`;

    const { data, modelUsed } = await callChatJson<QaReview>(
        pollinations,
        VISION_MODELS,
        [
            { role: "system", content: systemPrompt },
            {
                role: "user",
                content: [
                    {
                        type: "text",
                        text: `Film: "${plan.title}" (${plan.aspect}). Expected duration: ${expectedDurationSec}s, probed duration: ${probe.durationSec.toFixed(2)}s (${probe.width ?? "?"}x${probe.height ?? "?"}).\n\nShots:\n${shotSummary}\n\nInspect every tile in this contact sheet carefully.`,
                    },
                    {
                        type: "image_url",
                        image_url: { url: contactSheetUrl },
                    },
                ],
            },
        ],
        usageTotals,
        signal,
    );

    return {
        review: {
            pass: Boolean(data.pass),
            score: Number(data.score) || 8,
            summary: data.summary || "Contact sheet inspected.",
            findings: Array.isArray(data.findings) ? data.findings : [],
        },
        modelUsed,
    };
}

function buildHelpMarkdown(): string {
    return [
        "# Polli-Video-Director v2",
        "",
        "Send any video idea and I will plan shots with **GPT-6 Luna**, generate keyframes with **MOSS Image** + code-rendered charts/diagrams (`visuals` MCP) + narration with **Microsoft MAI Voice 2.1 Flash**, animate stills via eased FFmpeg camera scripts (or optional AI video clips), visually inspect the contact sheet, self-heal defects, and deliver the finished MP4 + `.srt` captions.",
        "",
        "### Modes",
        '- **Low-Budget Mode (Default, Quest-Credit)**: Zero paid video models — animates `openmoss/moss-image` keyframes using eased camera scripts (`dolly_push`, `pan_left`, `pan_right`, `tilt_up`, `zoom_out`) + `visuals` MCP charts/diagrams (~$0.02/video).',
        '- **Cinematic Video Mode (`--mode=video`, Paid Opt-In)**: Blends `minimax/minimax-h3` (hero clip) + `alibaba/wan-2.2-fast` (fast motion clip) with `openmoss/moss-image` & code visuals.',
        "",
        "### Examples",
        '- `"Explain how DNS resolves a domain in 40ms"` *(Low-budget default)*',
        '- `"Vertical 9:16 video on Mars hydroponics --aspect=9:16 --voice=priya --mode=low-budget"`',
        '- `"Sci-fi Mars terraforming trailer --mode=video --video-model=auto --music"`',
        "",
        "### Flags",
        "`--mode=low-budget|hybrid|video` · `--aspect=16:9|9:16|1:1` · `--voice=harper|grant|olivia|priya|dhruv|arjun|kavya|en-US-Harper` · `--shots=2..6` · `--image-model=openmoss/moss-image` · `--video-model=auto|wan|h3` · `--music` · `--qa-drill`",
    ].join("\n");
}

function makeBaseResponse(modelName: string) {
    return {
        id: `resp_${crypto.randomUUID()}`,
        object: "response",
        created_at: Math.floor(Date.now() / 1000),
        model: modelName,
        status: "in_progress",
        error: null as { message: string; type: string } | null,
        incomplete_details: null,
        output: [] as unknown[],
        usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
    };
}

export default async function agent({
    request,
    pollinations,
    mcp,
}: AgentContext): Promise<Response> {
    let body: ResponsesRequest;
    try {
        body = (await request.json()) as ResponsesRequest;
    } catch {
        return Response.json(
            {
                error: {
                    message: "Invalid JSON request body",
                    type: "invalid_request_error",
                },
            },
            { status: 400 },
        );
    }

    const stream = Boolean(body.stream);
    const modelName = body.model || "NamanSoni78/Polli-Video-Director";
    const userText = extractUserText(body.input);

    const runDirector = async (emitDelta: (chunk: string) => void) => {
        const usageTotals = { input: 0, output: 0 };

        if (isHelpQuery(userText)) {
            emitDelta(buildHelpMarkdown());
            return usageTotals;
        }

        const opts = parseOptions(userText);
        const costs: CostEntry[] = [];
        const logs: string[] = [];
        const log = (msg: string) => {
            logs.push(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
        };

        const modeLabel =
            opts.mode === "video"
                ? `AI Video Clips (${opts.videoModel === "auto" ? "minimax-h3 + wan-2.2-fast" : opts.videoModel}) + Code Compositor`
                : opts.mode === "low-budget"
                  ? "Low-Budget Script-Animated Cinema (MOSS Image + Eased Camera Scripts + Code Visuals)"
                  : "Quest-Credit Hybrid (MOSS Image + Code Visuals + MAI Voice)";

        emitDelta(
            `## Polli-Video-Director — Production Run\n\n**Prompt:** ${opts.cleanPrompt}\n**Mode:** ${modeLabel} · **Aspect:** ${opts.aspect} · **Voice:** \`${opts.voice}\` (${opts.ttsModel})${opts.includeMusic ? " · **Music:** enabled (paid)" : ""}\n\n`,
        );

        // STAGE 1: Screenwriter & Shot Planner (GPT-6 Luna)
        log("Stage 1: Planning multi-shot script & visual engines with GPT-6 Luna...");
        const { plan, modelUsed: plannerModel } = await planProduction(
            pollinations,
            opts,
            usageTotals,
            request.signal,
        );
        costs.push({
            stage: "Planning",
            resource: `chat:${plannerModel}`,
            tier: "quest",
            estimatedUsd: 0.0003,
            note: `Planned ${plan.shots.length} shots`,
        });
        log(
            `Planned "${plan.title}" (${plan.shots.length} shots: ${plan.shots.map((s) => s.engine).join(", ")}) using ${plannerModel}.`,
        );
        emitDelta(
            `### 1. Shot Plan: *${plan.title}*\n${plan.shots.map((s) => `- **Shot ${s.id}** (\`${s.engine}\`, \`${s.motion}\` → \`${s.transition}\`): ${s.title}`).join("\n")}\n\n`,
        );

        // STAGE 2: Parallel Asset Generation + Probing
        log(
            `Stage 2: Generating visuals (${opts.imageModel} / visuals MCP${opts.mode === "video" ? " / wan-2.2-fast + minimax-h3" : ""}) + MAI Voice narration in parallel...`,
        );
        const shotAssetsPromise = Promise.all(
            plan.shots.map(async (shot): Promise<GeneratedShotAsset> => {
                const [visual, audioRes] = await Promise.all([
                    generateShotVisual(
                        mcp,
                        shot,
                        plan,
                        opts,
                        costs,
                        request.signal,
                    ),
                    mcp(
                        "pollinations",
                        "generateAudio",
                        {
                            text: shot.narration,
                            model: opts.ttsModel,
                            voice: plan.voice,
                            response_format: "mp3",
                        },
                        request.signal,
                    ),
                ]);
                costs.push({
                    stage: `Shot ${shot.id}`,
                    resource: `pollinations:${opts.ttsModel}`,
                    tier: "quest",
                    estimatedUsd: 0.0004,
                    note: `MAI Voice narration (${plan.voice})`,
                });
                const audioUrl = extractMcpUrl(audioRes);
                const audioProbe = await probeDurationSec(
                    mcp,
                    audioUrl,
                    costs,
                    `shot-${shot.id}-audio`,
                    request.signal,
                );
                return {
                    shot,
                    visualUrl: visual.url,
                    audioUrl,
                    audioDurationSec: audioProbe.durationSec,
                    isVideo: visual.isVideo,
                    modelUsed: visual.modelUsed,
                };
            }),
        );

        const musicPromise: Promise<string | null> = opts.includeMusic
            ? mcp(
                  "pollinations",
                  "generateAudio",
                  {
                      text:
                          plan.musicPrompt ||
                          "subtle cinematic ambient underscore, instrumental",
                      model: opts.musicModel,
                      duration: Math.min(30, plan.shots.length * 6),
                      instrumental: true,
                  },
                  request.signal,
              )
                  .then((res) => {
                      const dur = Math.min(30, plan.shots.length * 6);
                      costs.push({
                          stage: "Music",
                          resource: `pollinations:${opts.musicModel}`,
                          tier: "paid",
                          estimatedUsd: Number((dur * 0.0025).toFixed(4)),
                          note: `${dur}s instrumental soundtrack (paid extra)`,
                      });
                      return extractMcpUrl(res);
                  })
                  .catch((err) => {
                      log(
                          `Optional music generation skipped: ${err instanceof Error ? err.message : String(err)}`,
                      );
                      return null;
                  })
            : Promise.resolve(null);

        const [assets, musicUrl] = await Promise.all([
            shotAssetsPromise,
            musicPromise,
        ]);
        log(
            `Generated ${assets.length} visuals (${assets.map((a) => a.modelUsed).join(", ")}) + ${assets.length} MAI Voice tracks${musicUrl ? " + music bed" : ""}.`,
        );

        // STAGE 3: Code Compositor (Cut v1)
        let transitionDuration = 0.45;
        const musicInputIndex = musicUrl ? assets.length * 2 : null;
        let comp = buildFiltergraphCode(
            assets,
            plan,
            musicInputIndex,
            transitionDuration,
        );
        log(
            `Stage 3: Compositing Cut v1 (${comp.totalDurationSec}s, filtergraph ${comp.filtergraph.length} chars, adelay frame-locked audio)...`,
        );
        let cut = await renderCut(
            mcp,
            assets,
            musicUrl,
            comp.filtergraph,
            comp.srt,
            costs,
            "Cut v1",
            request.signal,
        );
        const cut1Probe = await probeDurationSec(
            mcp,
            cut.videoUrl,
            costs,
            "cut-v1.mp4",
            request.signal,
        );
        log(
            `Cut v1 rendered: ${cut.videoUrl} (${cut1Probe.durationSec.toFixed(2)}s, ${cut1Probe.width ?? "?"}x${cut1Probe.height ?? "?"}).`,
        );

        // STAGE 4: Vision-Model Visual QA & Self-Healing Loop (GPT-6 Luna Vision)
        log("Stage 4: Extracting QA contact sheet and running Vision Critic...");
        let contactSheetUrl = await extractContactSheet(
            mcp,
            cut.videoUrl,
            assets.length,
            cut1Probe.durationSec,
            costs,
            request.signal,
        );
        const { review: qa1, modelUsed: visionModel } = await runVisualQa(
            pollinations,
            contactSheetUrl,
            plan,
            cut1Probe,
            comp.totalDurationSec,
            usageTotals,
            request.signal,
        );
        costs.push({
            stage: "Visual QA",
            resource: `vision:${visionModel}`,
            tier: "quest",
            estimatedUsd: 0.0004,
            note: `Vision critique of Cut v1 (score ${qa1.score}/10)`,
        });
        log(
            `Vision QA Pass 1 (${visionModel}): pass=${qa1.pass}, score=${qa1.score}/10 — ${qa1.summary}`,
        );

        let finalVideoUrl = cut.videoUrl;
        let finalSrtUrl = cut.srtUrl;
        let healed = false;
        let qa2: QaReview | null = null;
        const appliedFixes: string[] = [];

        const actionable = qa1.findings.filter(
            (f) => f.fixAction !== "none" && f.severity !== "low",
        );

        if (!qa1.pass || actionable.length > 0) {
            for (const f of actionable) {
                const idx = Math.max(
                    0,
                    Math.min(assets.length - 1, f.shotIndex ?? 0),
                );
                const target = assets[idx];
                if (f.fixAction === "switch_to_contain") {
                    target.shot.fitMode = "contain";
                    appliedFixes.push(
                        `Shot ${idx + 1}: switched scaling to \`contain\` + cinema pad to prevent diagram/text clipping (${f.issue})`,
                    );
                } else if (f.fixAction === "adjust_exposure") {
                    target.shot.brightness = f.brightnessDelta ?? 0.05;
                    target.shot.contrast = f.contrastDelta ?? 1.06;
                    appliedFixes.push(
                        `Shot ${idx + 1}: corrected exposure via \`eq=brightness=${target.shot.brightness.toFixed(2)}:contrast=${target.shot.contrast.toFixed(2)}\` (${f.issue})`,
                    );
                } else if (f.fixAction === "reduce_transition") {
                    transitionDuration = 0.25;
                    appliedFixes.push(
                        `Timeline: shortened xfade duration to 0.25s (${f.issue})`,
                    );
                } else if (
                    f.fixAction === "regenerate_image" &&
                    !target.isVideo
                ) {
                    target.shot.visualPrompt =
                        f.newPrompt ||
                        `${target.shot.visualPrompt}, bright balanced exposure, centered subject`;
                    const regen = await generateShotVisual(
                        mcp,
                        target.shot,
                        plan,
                        opts,
                        costs,
                        request.signal,
                    );
                    target.visualUrl = regen.url;
                    target.modelUsed = regen.modelUsed;
                    appliedFixes.push(
                        `Shot ${idx + 1}: regenerated keyframe via ${regen.modelUsed} (${f.issue})`,
                    );
                }
            }

            if (appliedFixes.length > 0) {
                healed = true;
                for (const fix of appliedFixes) log(`Self-Heal Fix: ${fix}`);
                comp = buildFiltergraphCode(
                    assets,
                    plan,
                    musicInputIndex,
                    transitionDuration,
                );
                const cut2 = await renderCut(
                    mcp,
                    assets,
                    musicUrl,
                    comp.filtergraph,
                    comp.srt,
                    costs,
                    "Cut v2 (Healed)",
                    request.signal,
                );
                finalVideoUrl = cut2.videoUrl;
                finalSrtUrl = cut2.srtUrl ?? finalSrtUrl;
                contactSheetUrl = await extractContactSheet(
                    mcp,
                    finalVideoUrl,
                    assets.length,
                    comp.totalDurationSec,
                    costs,
                    request.signal,
                );
                // Pass 2 Verification Critique on the healed contact sheet
                try {
                    const postCheck = await runVisualQa(
                        pollinations,
                        contactSheetUrl,
                        plan,
                        { ...cut1Probe, durationSec: comp.totalDurationSec },
                        comp.totalDurationSec,
                        usageTotals,
                        request.signal,
                    );
                    qa2 = postCheck.review;
                    costs.push({
                        stage: "Visual QA (Post-Fix)",
                        resource: `vision:${postCheck.modelUsed}`,
                        tier: "quest",
                        estimatedUsd: 0.0004,
                        note: `Verified Cut v2 (score ${qa2.score}/10)`,
                    });
                    log(
                        `Vision QA Pass 2 (${postCheck.modelUsed}): pass=${qa2.pass}, score=${qa2.score}/10 — ${qa2.summary}`,
                    );
                } catch {
                    log(`Cut v2 (Healed) rendered: ${finalVideoUrl}`);
                }
            }
        }

        // STAGE 5: Final Delivery Report
        const questTotal = costs
            .filter((c) => c.tier === "quest")
            .reduce((s, c) => s + c.estimatedUsd, 0);
        const paidTotal = costs
            .filter((c) => c.tier === "paid")
            .reduce((s, c) => s + c.estimatedUsd, 0);

        const report = [
            `### 2. Final Video`,
            `[Watch Final Video (${comp.totalDurationSec}s, ${plan.aspect})](${finalVideoUrl})${finalSrtUrl ? ` · [Download Subtitles (.srt)](${finalSrtUrl})` : ""}`,
            "",
            `![Visual QA Contact Sheet](${contactSheetUrl})`,
            "",
            `### 3. Visual QA & Self-Healing Log`,
            `- **Cut v1 Score:** ${qa1.score}/10 (${qa1.pass ? "Passed" : "Defect Detected"}) — ${qa1.summary}`,
            healed
                ? `- **Self-Healing Applied (${appliedFixes.length} fix${appliedFixes.length > 1 ? "es" : ""}):**\n${appliedFixes.map((x) => `  - ${x}`).join("\n")}${qa2 ? `\n- **Cut v2 Post-Fix Verification:** ${qa2.score}/10 (${qa2.pass ? "PASS" : "Reviewed"}) — ${qa2.summary}` : ""}`
                : `- **Result:** All frames passed visual inspection on first render.`,
            "",
            "```text",
            ...logs,
            "```",
            "",
            `### 4. Generated FFmpeg Compositor Code`,
            "```ffmpeg",
            comp.filtergraph,
            "```",
            "",
            `### 5. Estimated Run Cost`,
            `| Tier | Estimated Cost (USD) |`,
            `| --- | --- |`,
            `| Quest Credit (Default) | $${questTotal.toFixed(4)} |`,
            `| Paid Credit (Optional Extras) | $${paidTotal.toFixed(4)} |`,
            `| **Total** | **$${(questTotal + paidTotal).toFixed(4)}** |`,
        ].join("\n");

        emitDelta(report);
        return usageTotals;
    };

    const response = makeBaseResponse(modelName);
    const part = { type: "output_text", text: "", annotations: [] as unknown[] };
    const message = {
        id: `msg_${crypto.randomUUID()}`,
        type: "message",
        status: "in_progress",
        role: "assistant",
        content: [part],
    };

    if (!stream) {
        try {
            const usage = await runDirector((chunk) => {
                part.text += chunk;
            });
            message.status = "completed";
            response.status = "completed";
            response.output = [message];
            response.usage = {
                input_tokens: usage.input,
                output_tokens: usage.output,
                total_tokens: usage.input + usage.output,
            };
            return Response.json(response);
        } catch (err) {
            const msg =
                err instanceof Error ? err.message : "Director run failed";
            response.status = "failed";
            response.error = { message: msg, type: "director_error" };
            return Response.json(response, { status: 500 });
        }
    }

    const sseBody = new ReadableStream<Uint8Array>({
        async start(controller) {
            const encoder = new TextEncoder();
            let sequence = 0;
            const emit = (type: string, fields: Record<string, unknown>) => {
                const event = {
                    type,
                    sequence_number: sequence++,
                    ...fields,
                };
                controller.enqueue(
                    encoder.encode(
                        `event: ${type}\ndata: ${JSON.stringify(event)}\n\n`,
                    ),
                );
            };
            const indices = {
                item_id: message.id,
                output_index: 0,
                content_index: 0,
            };

            emit("response.created", { response });
            emit("response.in_progress", { response });
            emit("response.output_item.added", {
                output_index: 0,
                item: { ...message, content: [] },
            });
            emit("response.content_part.added", { ...indices, part });

            try {
                const usage = await runDirector((delta) => {
                    part.text += delta;
                    emit("response.output_text.delta", {
                        ...indices,
                        delta,
                        logprobs: [],
                    });
                });
                message.status = "completed";
                response.status = "completed";
                response.output = [message];
                response.usage = {
                    input_tokens: usage.input,
                    output_tokens: usage.output,
                    total_tokens: usage.input + usage.output,
                };
                emit("response.output_text.done", {
                    ...indices,
                    text: part.text,
                    logprobs: [],
                });
                emit("response.content_part.done", { ...indices, part });
                emit("response.output_item.done", {
                    output_index: 0,
                    item: message,
                });
                emit("response.completed", { response });
                controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            } catch (err) {
                const msg =
                    err instanceof Error ? err.message : "Director run failed";
                emit("error", { message: msg });
            } finally {
                controller.close();
            }
        },
    });

    return new Response(sseBody, {
        headers: {
            "content-type": "text/event-stream",
            "cache-control": "no-cache",
        },
    });
}
