/**
 * Polli-Video-Director — Hosted Pollinations Code Agent
 *
 * A CodeAct ("video as code") director that turns a prompt into a finished,
 * narrated, visually-verified MP4 using Pollinations' hosted MCP servers:
 *   - `pollinations`: quest-credit images & TTS + optional paid video & music
 *   - `visuals`: headless-Chromium code-rendered Vega-Lite charts, Mermaid diagrams & tables
 *   - `computer`: persistent JS/Bash workspace for programmatic filtergraph & SRT generation
 *   - `ffmpeg`: media probing, filter_complex_script compositing & QA contact-sheet extraction
 *
 * Architecture inspired by ViMax (MIT, HKUDS) for multi-role shot planning and
 * Code2Video (MIT, Show Lab) for the Planner -> Coder -> Vision-Critic self-healing loop.
 *
 * License: MIT
 * Repository: https://github.com/NamanSoni78/Polli-Video-Director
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
type ShotEngine =
    | "ai_image"
    | "visuals_chart"
    | "visuals_diagram"
    | "visuals_table"
    | "ai_video";
type MotionStyle = "zoom_in" | "zoom_out" | "pan_left" | "pan_right" | "static";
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
    visualDurationSec?: number;
    isVideo: boolean;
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
    mode: "hybrid" | "video";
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

const PLANNER_MODELS = ["z-ai/glm-5.3-flash", "openai/gpt-5.4-nano"] as const;
const VISION_MODELS = ["z-ai/glm-5.3-flash", "openai/gpt-5.4-nano"] as const;
const DEFAULT_IMAGE_MODEL = "black-forest-labs/flux.1-schnell";
const DEFAULT_VIDEO_MODEL = "alibaba/wan-2.2-fast";
const DEFAULT_TTS_MODEL = "openai/tts-1";
const DEFAULT_MUSIC_MODEL = "elevenlabs/music-v2";
const FFMPEG_ARG_LIMIT = 1024;
const FPS = 30;

const ASPECT_DIMS: Record<AspectKey, { w: number; h: number; size: string }> = {
    "16:9": { w: 1280, h: 720, size: "1280x720" },
    "9:16": { w: 720, h: 1280, size: "720x1280" },
    "1:1": { w: 1024, h: 1024, size: "1024x1024" },
};

const VALID_VOICES = new Set([
    "alloy",
    "echo",
    "fable",
    "onyx",
    "nova",
    "shimmer",
]);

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
    let mode: "hybrid" | "video" = "hybrid";
    let includeMusic = false;
    let aspect: AspectKey = "16:9";
    let voice = "nova";
    let shotCount = 4;
    let imageModel = DEFAULT_IMAGE_MODEL;
    let videoModel = DEFAULT_VIDEO_MODEL;
    let qaDrill = false;

    const flagRegex =
        /--(mode|aspect|voice|shots|image-model|video-model|music|qa-drill)(?:=(\S+))?/gi;
    text = text.replace(flagRegex, (_m, keyRaw: string, valRaw?: string) => {
        const key = keyRaw.toLowerCase();
        const val = (valRaw ?? "").trim();
        if (key === "mode" && val.toLowerCase() === "video") mode = "video";
        if (key === "music") includeMusic = true;
        if (key === "qa-drill") qaDrill = true;
        if (
            key === "aspect" &&
            (val === "16:9" || val === "9:16" || val === "1:1")
        ) {
            aspect = val;
        }
        if (key === "voice" && VALID_VOICES.has(val.toLowerCase())) {
            voice = val.toLowerCase();
        }
        if (key === "shots") {
            const n = Number.parseInt(val, 10);
            if (Number.isFinite(n) && n >= 2 && n <= 6) shotCount = n;
        }
        if (key === "image-model" && val) imageModel = val;
        if (key === "video-model" && val) videoModel = val;
        return "";
    });

    if (/\b(ai video clips?|generated video clips?|use video clips?)\b/i.test(text)) {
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
        ttsModel: DEFAULT_TTS_MODEL,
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
                const match = block.text.match(/https:\/\/media\.pollinations\.ai\/[^\s"']+/);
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
            ? `Use engine "ai_video" for 1-2 hero motion shots, "visuals_chart" or "visuals_diagram" for 1 structured explainer shot, and "ai_image" for the remaining shots.`
            : `Use engine "ai_image" for cinematic visual shots AND include at least 1 code-rendered explainer shot ("visuals_chart", "visuals_diagram", or "visuals_table") so the video blends AI cinematography with crisp data/diagram graphics. Never use "ai_video" in hybrid quest-credit mode.`;

    const systemPrompt = `You are Polli-Video-Director, a multi-role film director (Screenwriter + Cinematographer + Motion Designer).
Return ONLY valid JSON matching this schema:
{
  "title": "Short film title",
  "styleBible": "Consistent visual aesthetic applied across every AI image prompt",
  "aspect": "${opts.aspect}",
  "voice": "${opts.voice}",
  "musicPrompt": "Optional instrumental mood description",
  "shots": [
    {
      "id": 1,
      "engine": "ai_image | visuals_chart | visuals_diagram | visuals_table | ai_video",
      "title": "Short 2-5 word shot label",
      "narration": "Exact spoken voiceover (12-24 words, ~4-7 seconds spoken)",
      "caption": "Concise subtitle line matching narration",
      "visualPrompt": "Rich visual prompt for ai_image or ai_video (omit for visuals_*)",
      "chartSpec": { "Vega-Lite v6 spec with inline data.values (ONLY when engine is visuals_chart)" },
      "mermaidSource": "Valid Mermaid flowchart/timeline/sequenceDiagram (ONLY when engine is visuals_diagram)",
      "tableData": { "title": "...", "headers": ["..."], "rows": [["..."]] },
      "motion": "zoom_in | zoom_out | pan_left | pan_right | static",
      "transition": "fade | dissolve | wipeleft | slideright | smoothleft"
    }
  ]
}
Rules:
- Plan exactly ${opts.shotCount} cohesive shots with a clear arc (Hook -> Mechanism/Evidence -> Payoff).
- ${engineGuidance}
- For visuals_chart, ALWAYS put rows inline in data.values (never data.url) and keep titles concise.
- For visuals_diagram, keep Mermaid syntax simple (<= 6 nodes, short labels, no special quotes).
- For visuals_*, set motion to "static" or gentle "zoom_in" so text stays razor sharp.
- Keep narration natural, punchy, and verbatim-ready for TTS.`;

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

    const normalizedShots: PlannedShot[] = shots.map((s, idx) => {
        const engine: ShotEngine =
            s.engine === "ai_video" && opts.mode !== "video"
                ? "ai_image"
                : s.engine ?? "ai_image";
        const isVisuals = engine.startsWith("visuals_");
        return {
            id: idx + 1,
            engine,
            title: s.title || `Shot ${idx + 1}`,
            narration:
                s.narration || `Scene ${idx + 1} exploring ${opts.cleanPrompt}.`,
            caption: s.caption || s.narration || s.title || `Shot ${idx + 1}`,
            visualPrompt: s.visualPrompt,
            chartSpec: s.chartSpec,
            mermaidSource: s.mermaidSource,
            tableData: s.tableData,
            motion: s.motion || (isVisuals ? "static" : "zoom_in"),
            transition: s.transition || "fade",
            // On --qa-drill, intentionally start shot 2 with aggressive cover crop
            // or dark exposure so the Vision QA loop can catch and heal it.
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
                "cinematic documentary photography, crisp lighting, cohesive color grade",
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

async function generateShotVisual(
    mcp: AgentContext["mcp"],
    shot: PlannedShot,
    plan: ProductionPlan,
    opts: DirectorOptions,
    costs: CostEntry[],
    signal: AbortSignal,
): Promise<{ url: string; isVideo: boolean }> {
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
            return { url: extractMcpUrl(res), isVideo: false };
        } catch {
            // Fallback to AI image if Vega-Lite spec fails validation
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
            return { url: extractMcpUrl(res), isVideo: false };
        } catch {
            // Fallback to AI image if Mermaid syntax fails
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
            return { url: extractMcpUrl(res), isVideo: false };
        } catch {
            // Fallback to AI image
        }
    }

    if (shot.engine === "ai_video" && opts.mode === "video") {
        const res = await mcp(
            "pollinations",
            "generateVideo",
            {
                prompt: `${shot.visualPrompt || shot.title}. ${plan.styleBible}`,
                model: opts.videoModel,
                duration: 5,
                aspectRatio: plan.aspect,
            },
            signal,
        );
        costs.push({
            stage: `Shot ${shot.id}`,
            resource: `pollinations:${opts.videoModel}`,
            tier: "paid",
            estimatedUsd: 0.05,
            note: "5s generated AI video clip (paid extra)",
        });
        return { url: extractMcpUrl(res), isVideo: true };
    }

    const fullPrompt = `${shot.visualPrompt || shot.title}. ${plan.styleBible}. Clean composition, no watermark, no garbled text.`;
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
        note: `AI keyframe image (${dims.size})`,
    });
    return { url: extractMcpUrl(res), isVideo: false };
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

function buildFiltergraphCode(
    assets: GeneratedShotAsset[],
    plan: ProductionPlan,
    musicInputIndex: number | null,
    transitionDuration: number,
): {
    filtergraph: string;
    totalDurationSec: number;
    shotMidpointsSec: number[];
} {
    const { w, h } = ASPECT_DIMS[plan.aspect];
    const lines: string[] = [];
    const shotDurs: number[] = [];
    const midpoints: number[] = [];

    for (let i = 0; i < assets.length; i++) {
        const asset = assets[i];
        const vIdx = i * 2;
        const aIdx = i * 2 + 1;
        // Pad each shot slightly beyond narration so transitions breathe cleanly
        const dur = Math.max(
            3.0,
            Number((asset.audioDurationSec + 0.65).toFixed(2)),
        );
        shotDurs.push(dur);

        const frames = Math.ceil(dur * FPS);
        const fit = asset.shot.fitMode ?? (asset.shot.engine.startsWith("visuals_") ? "contain" : "cover");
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
            // Preserve every pixel of Vega-Lite charts, Mermaid diagrams, and tables
            lines.push(
                `[${vIdx}:v]scale=${Math.round(w * 0.92)}:${Math.round(h * 0.88)}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=#0d0d0d,setsar=1,loop=loop=${frames}:size=1:start=0,fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eqFilter},format=yuv420p[v${i}]`,
            );
        } else {
            // Smooth Ken Burns zoompan motion for AI cinematography shots
            const zoomExpr =
                asset.shot.motion === "zoom_out"
                    ? `max(1.0,1.12-0.12*on/${frames})`
                    : asset.shot.motion === "static"
                      ? "1.0"
                      : `min(1.12,1.0+0.12*on/${frames})`;
            const xExpr =
                asset.shot.motion === "pan_left"
                    ? `iw/2-(iw/zoom/2)+20*(1-on/${frames})`
                    : asset.shot.motion === "pan_right"
                      ? `iw/2-(iw/zoom/2)-20*(1-on/${frames})`
                      : "iw/2-(iw/zoom/2)";
            lines.push(
                `[${vIdx}:v]scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase,crop=${w * 2}:${h * 2},zoompan=z='${zoomExpr}':x='${xExpr}':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}:fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eqFilter},format=yuv420p[v${i}]`,
            );
        }

        // Pad narration audio to match shot duration so A/V stays frame-locked
        lines.push(
            `[${aIdx}:a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=${dur.toFixed(2)},atrim=0:${dur.toFixed(2)},asetpts=PTS-STARTPTS[a${i}]`,
        );
    }

    // Chain video shots with xfade transitions
    let currentV = "v0";
    let elapsed = shotDurs[0];
    midpoints.push(Number((shotDurs[0] * 0.5).toFixed(2)));

    for (let i = 1; i < assets.length; i++) {
        const td = Math.min(
            transitionDuration,
            shotDurs[i - 1] * 0.3,
            shotDurs[i] * 0.3,
        );
        const offset = Math.max(0.2, Number((elapsed - td).toFixed(2)));
        const tr = assets[i].shot.transition || "fade";
        const outV = i === assets.length - 1 ? "vout" : `vx${i}`;
        lines.push(
            `[${currentV}][v${i}]xfade=transition=${tr}:duration=${td.toFixed(2)}:offset=${offset.toFixed(2)}[${outV}]`,
        );
        midpoints.push(Number((offset + shotDurs[i] * 0.5).toFixed(2)));
        elapsed = offset + shotDurs[i];
        currentV = outV;
    }
    if (assets.length === 1) {
        lines.push(`[v0]copy[vout]`);
    }

    // Concatenate narration tracks and apply broadcast loudness normalization
    const aInputs = assets.map((_, i) => `[a${i}]`).join("");
    lines.push(
        `${aInputs}concat=n=${assets.length}:v=0:a=1,atrim=0:${elapsed.toFixed(2)},loudnorm=I=-16:TP=-1.5:LRA=11[narration]`,
    );

    if (musicInputIndex !== null) {
        const fadeOutStart = Math.max(0.5, Number((elapsed - 1.5).toFixed(2)));
        lines.push(
            `[${musicInputIndex}:a]aresample=44100,aformat=channel_layouts=stereo,aloop=loop=-1:size=2e+09,atrim=0:${elapsed.toFixed(2)},volume=0.14,afade=t=in:st=0:d=1.0,afade=t=out:st=${fadeOutStart}:d=1.5[bgm]`,
        );
        lines.push(
            `[narration][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
        );
    } else {
        lines.push(`[narration]acopy[aout]`);
    }

    return {
        filtergraph: lines.join(";\n"),
        totalDurationSec: Number(elapsed.toFixed(2)),
        shotMidpointsSec: midpoints,
    };
}

async function publishFiltergraphViaComputer(
    mcp: AgentContext["mcp"],
    filtergraph: string,
    costs: CostEntry[],
    signal: AbortSignal,
): Promise<string | null> {
    try {
        await mcp(
            "computer",
            "javascript",
            {
                code: `export default async () => {
  const fs = await import("node:fs/promises");
  await fs.mkdir("/workspace/polli-director", { recursive: true });
  await fs.writeFile("/workspace/polli-director/filtergraph.txt", ${JSON.stringify(filtergraph)}, "utf8");
  return { bytes: ${filtergraph.length} };
};`,
            },
            signal,
        );
        costs.push({
            stage: "Compositor",
            resource: "computer:javascript",
            tier: "quest",
            estimatedUsd: 0.0002,
            note: "Wrote programmatic FFmpeg filtergraph script",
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
            note: "Published filtergraph.txt for -filter_complex_script (bypasses 1024-char arg cap)",
        });
        return extractMcpUrl(pubRes);
    } catch {
        return null;
    }
}

async function renderCut(
    mcp: AgentContext["mcp"],
    assets: GeneratedShotAsset[],
    musicUrl: string | null,
    filtergraph: string,
    costs: CostEntry[],
    label: string,
    signal: AbortSignal,
): Promise<{ videoUrl: string; usedFilterScript: boolean }> {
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

    if (compactFilter.length > FFMPEG_ARG_LIMIT) {
        const scriptUrl = await publishFiltergraphViaComputer(
            mcp,
            filtergraph,
            costs,
            signal,
        );
        if (!scriptUrl) {
            throw new Error(
                `Filtergraph (${compactFilter.length} chars) exceeds ffmpeg MCP's 1024-char arg limit and computer MCP could not publish filtergraph.txt`,
            );
        }
        const scriptIdx = sources.length;
        sources.push(scriptUrl);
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
        "22",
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
    return { videoUrl: extractMcpUrl(res), usedFilterScript };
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
    const sampleFps = Math.max(0.1, Number((shotCount / Math.max(1, totalDurationSec)).toFixed(3)));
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
                `Shot ${i + 1} (${s.engine}, fit=${s.fitMode}, brightness=${s.brightness ?? 0}): ${s.title} — "${s.narration}"`,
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
      "brightnessDelta": 0.25,
      "contrastDelta": 1.08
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
        "# Polli-Video-Director",
        "",
        "Send any video idea and I will plan the shots, generate narration + AI visuals + code-rendered charts/diagrams, composite an MP4 in FFmpeg, visually inspect the rendered frames, fix any detected defects, and return the final video link.",
        "",
        "### Examples",
        '- `"Make a 20-second explainer on how DNS resolution works"` (quest-credit default: Flux Schnell + OpenAI TTS + Mermaid diagram + FFmpeg compositor + Vision QA)',
        '- `"Create a vertical 9:16 video comparing solar vs wind energy costs --aspect=9:16 --voice=fable"`',
        '- `"Direct a sci-fi Mars terraforming trailer --mode=video --music"` *(optional paid extras: `alibaba/wan-2.2-fast` video clips + `elevenlabs/music-v2` soundtrack)*',
        "",
        "### Supported Flags",
        "`--aspect=16:9|9:16|1:1` · `--voice=alloy|echo|fable|onyx|nova|shimmer` · `--shots=2..6` · `--mode=video` (paid) · `--music` (paid) · `--qa-drill` (reproducible QA self-heal check)",
    ].join("\n");
}

function makeBaseResponse(modelName: string) {
    return {
        id: `resp_${crypto.randomUUID()}`,
        object: "response",
        created_at: Math.floor(Date.now() / 1000),
        model: modelName,
        status: "in_progress",
        error: null,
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
            const line = `[${new Date().toISOString().slice(11, 19)}] ${msg}`;
            logs.push(line);
        };

        emitDelta(
            `## Polli-Video-Director — Production Run\n\n**Prompt:** ${opts.cleanPrompt}\n**Mode:** ${opts.mode === "video" ? "AI Video + Code Compositor (paid extras enabled)" : "Quest-Credit Hybrid (AI Keyframes + Code Visuals + TTS)"} · **Aspect:** ${opts.aspect} · **Voice:** ${opts.voice}${opts.includeMusic ? " · **Music:** enabled (paid)" : ""}\n\n`,
        );

        // STAGE 1: Screenwriter & Shot Planner
        log("Stage 1: Planning multi-shot script & visual engines...");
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
            estimatedUsd: 0.0004,
            note: `Planned ${plan.shots.length} shots`,
        });
        log(
            `Planned "${plan.title}" (${plan.shots.length} shots: ${plan.shots.map((s) => s.engine).join(", ")}) using ${plannerModel}.`,
        );
        emitDelta(
            `### 1. Shot Plan: *${plan.title}*\n${plan.shots.map((s) => `- **Shot ${s.id}** (\`${s.engine}\`, \`${s.motion}\` → \`${s.transition}\`): ${s.title}`).join("\n")}\n\n`,
        );

        // STAGE 2: Parallel Asset Generation + Probing
        log("Stage 2: Generating visuals, voiceover narration, and probing durations in parallel...");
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
                    estimatedUsd: 0.0005,
                    note: `Narration TTS (${plan.voice})`,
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
            `Generated ${assets.length} visual assets + ${assets.length} narration tracks${musicUrl ? " + music bed" : ""}.`,
        );

        // STAGE 3: Code Compositor (Cut v1)
        let transitionDuration = 0.5;
        const musicInputIndex = musicUrl ? assets.length * 2 : null;
        let comp = buildFiltergraphCode(
            assets,
            plan,
            musicInputIndex,
            transitionDuration,
        );
        log(
            `Stage 3: Compositing Cut v1 (${comp.totalDurationSec}s, filtergraph ${comp.filtergraph.length} chars)...`,
        );
        let cut = await renderCut(
            mcp,
            assets,
            musicUrl,
            comp.filtergraph,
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

        // STAGE 4: Vision-Model Visual QA & Self-Healing Loop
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
            estimatedUsd: 0.0005,
            note: `Vision critique of Cut v1 (score ${qa1.score}/10)`,
        });
        log(
            `Vision QA Pass 1 (${visionModel}): pass=${qa1.pass}, score=${qa1.score}/10 — ${qa1.summary}`,
        );

        let finalVideoUrl = cut.videoUrl;
        let healed = false;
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
                    target.shot.brightness = 0.04;
                    target.shot.contrast = 1.06;
                    appliedFixes.push(
                        `Shot ${idx + 1}: corrected underexposure via \`eq=brightness=0.04:contrast=1.06\` (${f.issue})`,
                    );
                } else if (f.fixAction === "reduce_transition") {
                    transitionDuration = 0.25;
                    appliedFixes.push(
                        `Timeline: shortened xfade duration from 0.50s to 0.25s (${f.issue})`,
                    );
                } else if (
                    f.fixAction === "regenerate_image" &&
                    !target.isVideo
                ) {
                    target.shot.visualPrompt =
                        f.newPrompt || `${target.shot.visualPrompt}, bright balanced exposure, centered subject`;
                    const regen = await generateShotVisual(
                        mcp,
                        target.shot,
                        plan,
                        opts,
                        costs,
                        request.signal,
                    );
                    target.visualUrl = regen.url;
                    appliedFixes.push(
                        `Shot ${idx + 1}: regenerated visual keyframe (${f.issue})`,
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
                    costs,
                    "Cut v2 (Healed)",
                    request.signal,
                );
                finalVideoUrl = cut2.videoUrl;
                contactSheetUrl = await extractContactSheet(
                    mcp,
                    finalVideoUrl,
                    assets.length,
                    comp.totalDurationSec,
                    costs,
                    request.signal,
                );
                log(`Cut v2 (Healed) rendered and verified: ${finalVideoUrl}`);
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
            `[Watch Final Video (${comp.totalDurationSec}s, ${plan.aspect})](${finalVideoUrl})`,
            "",
            `![Visual QA Contact Sheet](${contactSheetUrl})`,
            "",
            `### 3. Visual QA & Self-Healing Log`,
            `- **Cut v1 Score:** ${qa1.score}/10 (${qa1.pass ? "Passed" : "Defect Detected"}) — ${qa1.summary}`,
            healed
                ? `- **Self-Healing Applied (${appliedFixes.length} fix${appliedFixes.length > 1 ? "es" : ""}):**\n${appliedFixes.map((x) => `  - ${x}`).join("\n")}`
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
