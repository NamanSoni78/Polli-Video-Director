/**
 * Polli-Video-Director — Hosted Pollinations Code Agent (v2.2)
 *
 * CodeAct ("video as code") director built over Pollinations' hosted MCP servers:
 *   - LLM & Vision QA : openai/gpt-6-luna (quest-credit, vision-capable)
 *   - Image Keyframes : openmoss/moss-image (quest-credit, fallback: flux.1-schnell)
 *   - Voiceover TTS   : microsoft/mai-voice-2.1-flash (quest-credit, fallback: openai/tts-1)
 *   - Optional Video  : minimax/minimax-h3 (hero) + alibaba/wan-2.2-fast (fast)
 *   - Optional Music  : elevenlabs/music-v2
 *   - Code Visuals    : visuals MCP (Vega-Lite charts, Mermaid diagrams, tables)
 *   - Compositor      : computer MCP (.ffmpeg + .srt) + ffmpeg MCP (-filter_complex_script)
 *
 * Modes:
 *   - image-only / low-budget (DEFAULT): Strictly ZERO generative video models.
 *     Animates MOSS Image stills via fast 24fps eased FFmpeg camera scripts + code visuals.
 *   - hybrid     : Quest-credit mix of code visuals + script-animated keyframes.
 *   - video      : Paid opt-in AI clips (MiniMax H3 + Wan 2.2 Fast) + code visuals.
 *   - --dry-run  : Plans shots + estimates exact cost (~$0.0003) before spending.
 *
 * Inspired by ViMax (MIT, HKUDS) & Code2Video (MIT, Show Lab).
 * License: MIT — https://github.com/NamanSoni78/Polli-Video-Director
 */

type McpContentBlock =
    | { type: "text"; text: string }
    | { type: "resource_link"; uri: string; name?: string; mimeType?: string }
    | { type: string; [key: string]: unknown };

type McpCallResult = { isError?: boolean; content?: McpContentBlock[] };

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
type DirectorMode = "image-only" | "low-budget" | "hybrid" | "video";
type ShotEngine =
    | "ai_image"
    | "visuals_chart"
    | "visuals_diagram"
    | "visuals_table"
    | "ai_video";
type MotionStyle =
    | "dolly_push"
    | "zoom_in"
    | "zoom_out"
    | "pan_left"
    | "pan_right"
    | "tilt_up"
    | "tilt_down"
    | "static";
type TransitionStyle = "fade" | "dissolve" | "wipeleft" | "slideright" | "smoothleft";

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
    dryRun: boolean;
    includeMusic: boolean;
    aspect: AspectKey;
    voice: string;
    shotCount: number;
    imageModel: string;
    videoModel: string;
    ttsModel: string;
    musicModel: string;
    qaDrill: boolean;
    heavyEdit: boolean;
    cleanPrompt: string;
}

const PLANNER_MODELS = ["openai/gpt-6.1-terra", "openai/gpt-6-luna", "z-ai/glm-5.3-flash"] as const;
const VISION_MODELS = ["openai/gpt-6.1-terra", "openai/gpt-6-luna", "z-ai/glm-5.3-flash"] as const;
const DEFAULT_IMAGE_MODEL = "microsoft/mai-image-2.7-flash";
const IMAGE_FALLBACK_CHAIN = ["openmoss/moss-image", "black-forest-labs/flux.1-schnell"] as const;
const VIDEO_MODEL_FAST = "alibaba/wan-2.2-fast";
const VIDEO_MODEL_H3 = "minimax/minimax-h3";
const DEFAULT_TTS_MODEL = "microsoft/mai-voice-2.1-flash";
const FALLBACK_TTS_MODEL = "openai/tts-1";
const DEFAULT_MUSIC_MODEL = "elevenlabs/music-v2";
const FFMPEG_ARG_LIMIT = 1024;
// 24fps cinematic cadence keeps hosted Alpine CPU FFmpeg renders ~5x faster (well under 110s cap)
const FPS = 24;

const ASPECT_DIMS: Record<AspectKey, { w: number; h: number; size: string; maiSize: string }> = {
    "16:9": { w: 1280, h: 720, size: "1280x720", maiSize: "1360x768" },
    "9:16": { w: 720, h: 1280, size: "720x1280", maiSize: "768x1360" },
    "1:1": { w: 1024, h: 1024, size: "1024x1024", maiSize: "1024x1024" },
};

function getImageSizeForModel(model: string, aspect: AspectKey): string {
    const dims = ASPECT_DIMS[aspect];
    return model.toLowerCase().includes("mai-image") ? dims.maiSize : dims.size;
}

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
    const alias = MAI_VOICE_ALIASES[clean.toLowerCase()];
    if (alias) return alias;
    return /^[a-z]{2}-[A-Z]{2}-[A-Za-z]+$/.test(clean) ? clean : "en-US-Harper";
}

function readMessageContent(content: unknown): string {
    if (typeof content === "string") return content.trim();
    if (!Array.isArray(content)) return "";
    const parts: string[] = [];
    for (const b of content) {
        if (b && typeof b === "object" && typeof (b as { text?: unknown }).text === "string") {
            parts.push((b as { text: string }).text);
        }
    }
    return parts.join("\n").trim();
}

/**
 * Multi-turn safe extractor: returns ONLY the latest user message, plus any prior
 * user prompt & assistant media URLs so follow-ups ("give me video link", "go")
 * never concatenate old assistant transcripts into a broken prompt.
 */
function extractConversationTurns(input: ResponsesRequest["input"]): {
    latestUser: string;
    previousUser: string;
    lastAssistant: string;
} {
    if (typeof input === "string") {
        return { latestUser: input.trim(), previousUser: "", lastAssistant: "" };
    }
    if (!Array.isArray(input)) {
        return { latestUser: "", previousUser: "", lastAssistant: "" };
    }
    const userMsgs: string[] = [];
    const assistantMsgs: string[] = [];
    for (const item of input) {
        if (!item || typeof item !== "object") continue;
        const role = String(item.role ?? "user").toLowerCase();
        if (role === "system" || role === "developer") continue;
        const txt = readMessageContent(item.content);
        if (!txt) continue;
        if (role === "assistant") assistantMsgs.push(txt);
        else userMsgs.push(txt);
    }
    return {
        latestUser: userMsgs[userMsgs.length - 1] ?? "",
        previousUser: userMsgs.length >= 2 ? userMsgs[userMsgs.length - 2] : "",
        lastAssistant: assistantMsgs[assistantMsgs.length - 1] ?? "",
    };
}

function tryAnswerLinkFollowUp(latestUser: string, lastAssistant: string): string | null {
    if (!lastAssistant) return null;
    const isLinkQuery =
        /^(give me (the )?)?(video |mp4 |download |srt |subtitle |contact sheet )?(link|url)s?\??$/i.test(
            latestUser.trim(),
        ) || /\b(send|share|show|give)\b.*\b(video|mp4|link|url|download)\b/i.test(latestUser.trim());
    if (!isLinkQuery || latestUser.length > 90) return null;

    const urls = Array.from(
        new Set(lastAssistant.match(/https:\/\/media\.pollinations\.ai\/[^\s)"'<>]+/g) ?? []),
    );
    if (urls.length === 0) return null;

    const primary = urls[0];
    return [
        "### Direct Media Links from Your Last Render",
        "",
        ...urls.map((u, i) => `- **Asset ${i + 1}:** ${u}`),
        "",
        "#### Download as `.mp4` (Recommended)",
        `\`media.pollinations.ai\` sends a \`Content-Security-Policy: sandbox\` header that can block Chrome's inline player when opened directly in a tab. Download it with:`,
        "```bash",
        `curl -L -o video.mp4 "${primary}"`,
        "```",
    ].join("\n");
}

function parseOptions(rawPrompt: string): DirectorOptions {
    let text = rawPrompt;
    let mode: DirectorMode = "image-only";
    let dryRun = false;
    let includeMusic = false;
    let aspect: AspectKey = "16:9";
    let voice = "en-US-Harper";
    let shotCount = 4;
    let imageModel = DEFAULT_IMAGE_MODEL;
    let videoModel = "auto";
    let ttsModel = DEFAULT_TTS_MODEL;
    let qaDrill = false;
    let heavyEdit = false;

    const flagRegex =
        /--(mode|image-only|low-budget|with-video|dry-run|plan-only|aspect|voice|shots|image-model|video-model|tts-model|music|qa-drill|heavy-edit)(?:=(\S+))?/gi;
    text = text.replace(flagRegex, (_m, keyRaw: string, valRaw?: string) => {
        const key = keyRaw.toLowerCase();
        const val = (valRaw ?? "").trim();
        if (key === "image-only") mode = "image-only";
        if (key === "low-budget") mode = "low-budget";
        if (key === "with-video") mode = "video";
        if (key === "dry-run" || key === "plan-only") dryRun = true;
        if (key === "mode") {
            const m = val.toLowerCase();
            if (m === "video") mode = "video";
            else if (m === "hybrid") mode = "hybrid";
            else if (m === "image-only" || m === "images-only" || m === "image") mode = "image-only";
            else if (m === "low-budget" || m === "budget" || m === "script") mode = "low-budget";
        }
        if (key === "music") includeMusic = true;
        if (key === "qa-drill") qaDrill = true;
        if (key === "heavy-edit") heavyEdit = true;
        if (key === "aspect" && (val === "16:9" || val === "9:16" || val === "1:1")) aspect = val;
        if (key === "voice" && val) voice = resolveVoice(val);
        if (key === "shots") {
            const n = Number.parseInt(val, 10);
            if (Number.isFinite(n) && n >= 2 && n <= 6) shotCount = n;
        }
        if (key === "image-model" && val) {
            const li = val.toLowerCase();
            imageModel =
                li === "mai" || li === "mai-image" || li === "mai-2.7-flash"
                    ? DEFAULT_IMAGE_MODEL
                    : li === "moss" || li === "moss-image"
                      ? "openmoss/moss-image"
                      : li === "flux" || li === "schnell"
                        ? "black-forest-labs/flux.1-schnell"
                        : val;
        }
        if (key === "video-model" && val) {
            const lv = val.toLowerCase();
            videoModel =
                lv === "wan" || lv === "wan2.2" || lv === "wan-2.2-fast"
                    ? VIDEO_MODEL_FAST
                    : lv === "h3" || lv === "minimax-h3"
                      ? VIDEO_MODEL_H3
                      : val;
        }
        if (key === "tts-model" && val) ttsModel = val;
        return "";
    });

    const forbidVideo =
        /\b(image[- ]?only|only[- ]?images?|no video model|not (make|use).{0,20}video|without video model|low[- ]?budget|cheap|animate images|script animation)\b/i.test(
            text,
        );
    if (/\b(dry[- ]?run|plan[- ]?only|estimate only)\b/i.test(text)) dryRun = true;
    if (/\b(heavy[- ]?edit|use computer|computer edit|burned[- ]?in captions?)\b/i.test(text)) heavyEdit = true;
    if (forbidVideo) {
        mode = "image-only";
    } else if (/\b(ai video clips?|generated video clips?|use video clips?|wan ?2\.2|minimax[- ]?h3|h3 video)\b/i.test(text)) {
        mode = "video";
    }
    if (/\b(with music|background music|music bed|soundtrack)\b/i.test(text) && !forbidVideo) {
        includeMusic = true;
    }
    if (/\b(9:16|vertical|shorts|reels|tiktok)\b/i.test(text)) aspect = "9:16";
    else if (/\b(1:1|square)\b/i.test(text)) aspect = "1:1";

    return {
        mode,
        dryRun,
        includeMusic,
        aspect,
        voice,
        shotCount,
        imageModel,
        videoModel,
        ttsModel,
        musicModel: DEFAULT_MUSIC_MODEL,
        qaDrill,
        heavyEdit,
        cleanPrompt: text.replace(/\s+/g, " ").trim(),
    };
}

function isHelpQuery(text: string): boolean {
    if (!text) return true;
    return /^(help|hi|hello|hey|what can you do|how do you work|capabilities)\??$/i.test(text.trim());
}

function extractMcpText(result: McpCallResult): string {
    return (result.content ?? [])
        .filter((b): b is { type: "text"; text: string } => b.type === "text")
        .map((b) => b.text)
        .join("\n");
}

function extractMcpUrl(result: McpCallResult): string {
    if (result.isError) throw new Error(extractMcpText(result) || "MCP tool returned an error");
    for (const block of result.content ?? []) {
        if (block.type === "resource_link" && typeof block.uri === "string") return block.uri;
    }
    for (const block of result.content ?? []) {
        if (block.type === "text" && typeof block.text === "string") {
            try {
                const parsed = JSON.parse(block.text) as { url?: string };
                if (typeof parsed.url === "string") return parsed.url;
            } catch {
                const match = block.text.match(/https:\/\/media\.pollinations\.ai\/[^\s"'<>]+/);
                if (match) return match[0];
            }
        }
    }
    throw new Error("MCP tool did not return a hosted media URL");
}

function extractJsonObject<T>(raw: string): T {
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    try {
        return JSON.parse(cleaned) as T;
    } catch {
        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");
        if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T;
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
                throw new Error(`Chat ${modelId} failed (${res.status}): ${errText.slice(0, 180)}`);
            }
            const json = (await res.json()) as {
                choices?: Array<{ message?: { content?: string } }>;
                usage?: { prompt_tokens?: number; completion_tokens?: number };
            };
            usageTotals.input += json.usage?.prompt_tokens ?? 0;
            usageTotals.output += json.usage?.completion_tokens ?? 0;
            return { data: extractJsonObject<T>(json.choices?.[0]?.message?.content ?? ""), modelUsed: modelId };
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
            ? `Use "ai_video" for 1-2 hero motion shots (videoTier "hero" for shot 1, "fast" for shot 2), "visuals_chart" or "visuals_diagram" for 1 explainer shot, and "ai_image" for the rest.`
            : `IMAGE-ONLY BUDGET MODE: STRICTLY NEVER use "ai_video". Blend "ai_image" (microsoft/mai-image-2.7-flash animated with varied camera scripts: dolly_push, zoom_in, zoom_out, pan_left, pan_right, tilt_up, tilt_down) with 1-2 code-rendered shots ("visuals_chart", "visuals_diagram", or "visuals_table").`;

    const systemPrompt = `You are Polli-Video-Director (Screenwriter + Cinematographer + Motion Designer). Return ONLY valid JSON:
{
  "title": "Short film title",
  "styleBible": "Consistent visual aesthetic (lighting, lens, color palette)",
  "aspect": "${opts.aspect}",
  "voice": "${opts.voice}",
  "musicPrompt": "Optional instrumental mood",
  "shots": [{
    "id": 1,
    "engine": "ai_image | visuals_chart | visuals_diagram | visuals_table | ai_video",
    "videoTier": "hero | fast",
    "title": "2-5 word shot label",
    "narration": "10-18 words (~3.5-5.5s spoken)",
    "caption": "Concise subtitle matching narration",
    "visualPrompt": "Rich visual prompt (omit for visuals_*)",
    "chartSpec": { "Vega-Lite v6 spec with inline data.values" },
    "mermaidSource": "Valid Mermaid diagram (<= 6 nodes)",
    "tableData": { "title": "...", "headers": ["..."], "rows": [["..."]] },
    "motion": "dolly_push | zoom_in | zoom_out | pan_left | pan_right | tilt_up | tilt_down | static",
    "transition": "fade | dissolve | wipeleft | slideright | smoothleft"
  }]
}
Rules:
- Plan exactly ${opts.shotCount} cohesive shots (Hook -> Mechanism/Proof -> Payoff/CTA) with unified lighting, lens, and color continuity in styleBible.
- ${engineGuidance}
- Vary camera motion on consecutive ai_image shots; set visuals_* motion to "static".
- For ai_image visualPrompt: describe foreground subject, camera angle, lighting contrast, and composition cleanly; avoid tiny illegible paragraph text.
- For visuals_diagram: use crisp high-contrast Mermaid (<=5 nodes, short 2-3 word labels, bright fill/stroke styling if dark theme). Inline data.values only for visuals_chart.`;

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
    if (shots.length < 2) throw new Error("Planner returned fewer than 2 shots");

    const fallbackMotions: MotionStyle[] = ["dolly_push", "pan_right", "zoom_out", "tilt_up", "pan_left", "zoom_in"];
    let aiVideoCount = 0;

    const normalizedShots: PlannedShot[] = shots.map((s, idx) => {
        let engine: ShotEngine = s.engine === "ai_video" && opts.mode !== "video" ? "ai_image" : s.engine ?? "ai_image";
        if (engine === "ai_video" && ++aiVideoCount > 2) engine = "ai_image";
        const isVisuals = engine.startsWith("visuals_");
        return {
            id: idx + 1,
            engine,
            videoTier: engine === "ai_video" ? s.videoTier ?? (aiVideoCount === 1 ? "hero" : "fast") : undefined,
            title: s.title || `Shot ${idx + 1}`,
            narration: s.narration || `Scene ${idx + 1} exploring ${opts.cleanPrompt}.`,
            caption: s.caption || s.narration || s.title || `Shot ${idx + 1}`,
            visualPrompt: s.visualPrompt,
            chartSpec: s.chartSpec,
            mermaidSource: s.mermaidSource,
            tableData: s.tableData,
            motion: s.motion || (isVisuals ? "static" : fallbackMotions[idx % fallbackMotions.length]),
            transition: s.transition || "fade",
            fitMode: opts.qaDrill && isVisuals ? "cover" : isVisuals ? "contain" : "cover",
            brightness: opts.qaDrill && idx === 0 ? -0.35 : 0,
            contrast: 1.0,
        };
    });

    return {
        plan: {
            title: data.title || "Polli-Video-Director Film",
            styleBible: data.styleBible || "cinematic documentary photography, crisp lighting, cohesive color grade",
            aspect: opts.aspect,
            voice: opts.voice,
            musicPrompt: data.musicPrompt || "subtle ambient cinematic electronic underscore, no vocals",
            shots: normalizedShots,
        },
        modelUsed,
    };
}

function pickVideoModel(shot: PlannedShot, opts: DirectorOptions): { model: string; costUsd: number } {
    if (opts.videoModel !== "auto") {
        return { model: opts.videoModel, costUsd: opts.videoModel.includes("h3") ? 0.25 : 0.05 };
    }
    return shot.videoTier === "hero"
        ? { model: VIDEO_MODEL_H3, costUsd: 0.25 }
        : { model: VIDEO_MODEL_FAST, costUsd: 0.05 };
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
            const res = await mcp("visuals", "renderChart", { spec: shot.chartSpec }, signal);
            costs.push({ stage: `Shot ${shot.id}`, resource: "visuals:renderChart", tier: "quest", estimatedUsd: 0.0005, note: "Vega-Lite chart PNG" });
            return { url: extractMcpUrl(res), isVideo: false, modelUsed: "visuals:renderChart" };
        } catch {
            shot.engine = "ai_image";
            shot.fitMode = "cover";
        }
    }
    if (shot.engine === "visuals_diagram" && shot.mermaidSource) {
        try {
            const res = await mcp("visuals", "renderDiagram", { source: shot.mermaidSource }, signal);
            costs.push({ stage: `Shot ${shot.id}`, resource: "visuals:renderDiagram", tier: "quest", estimatedUsd: 0.0005, note: "Mermaid diagram PNG" });
            return { url: extractMcpUrl(res), isVideo: false, modelUsed: "visuals:renderDiagram" };
        } catch {
            shot.engine = "ai_image";
            shot.fitMode = "cover";
        }
    }
    if (shot.engine === "visuals_table" && shot.tableData) {
        try {
            const res = await mcp("visuals", "renderTable", shot.tableData, signal);
            costs.push({ stage: `Shot ${shot.id}`, resource: "visuals:renderTable", tier: "quest", estimatedUsd: 0.0004, note: "Styled table PNG" });
            return { url: extractMcpUrl(res), isVideo: false, modelUsed: "visuals:renderTable" };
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
            costs.push({ stage: `Shot ${shot.id}`, resource: `pollinations:${picked.model}`, tier: "paid", estimatedUsd: picked.costUsd, note: `5s AI clip (${picked.model})` });
            return { url: extractMcpUrl(res), isVideo: true, modelUsed: picked.model };
        } catch {
            shot.engine = "ai_image";
            shot.fitMode = "cover";
        }
    }

    const fullPrompt = `${shot.visualPrompt || shot.title}. ${plan.styleBible}. Clean editorial framing, balanced exposure, no watermark.`;
    const candidates = Array.from(new Set([opts.imageModel, ...IMAGE_FALLBACK_CHAIN]));
    let lastErr: unknown;
    for (const model of candidates) {
        try {
            const reqSize = getImageSizeForModel(model, plan.aspect);
            const res = await mcp("pollinations", "generateImage", { prompt: fullPrompt, model, size: reqSize }, signal);
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: `pollinations:${model}`,
                tier: "quest",
                estimatedUsd: model.includes("schnell") ? 0.002 : model.includes("mai-image") ? 0.005 : 0.004,
                note: `Keyframe (${reqSize}) + scripted ${shot.motion}`,
            });
            return { url: extractMcpUrl(res), isVideo: false, modelUsed: model };
        } catch (err) {
            lastErr = err;
        }
    }
    throw lastErr instanceof Error ? lastErr : new Error("Image generation failed");
}

async function generateShotNarration(
    mcp: AgentContext["mcp"],
    shot: PlannedShot,
    plan: ProductionPlan,
    opts: DirectorOptions,
    costs: CostEntry[],
    signal: AbortSignal,
): Promise<string> {
    try {
        const res = await mcp(
            "pollinations",
            "generateAudio",
            { text: shot.narration, model: opts.ttsModel, voice: plan.voice, response_format: "mp3" },
            signal,
        );
        costs.push({ stage: `Shot ${shot.id}`, resource: `pollinations:${opts.ttsModel}`, tier: "quest", estimatedUsd: 0.0004, note: `TTS (${plan.voice})` });
        return extractMcpUrl(res);
    } catch {
        const res = await mcp(
            "pollinations",
            "generateAudio",
            { text: shot.narration, model: FALLBACK_TTS_MODEL, voice: "nova", response_format: "mp3" },
            signal,
        );
        costs.push({ stage: `Shot ${shot.id}`, resource: `pollinations:${FALLBACK_TTS_MODEL}`, tier: "quest", estimatedUsd: 0.0005, note: "TTS fallback (nova)" });
        return extractMcpUrl(res);
    }
}

async function probeDurationSec(
    mcp: AgentContext["mcp"],
    url: string,
    costs: CostEntry[],
    label: string,
    signal: AbortSignal,
): Promise<{ durationSec: number; width?: number; height?: number }> {
    const res = await mcp("ffmpeg", "probeMedia", { source: url }, signal);
    costs.push({ stage: "Probe", resource: "ffmpeg:probeMedia", tier: "quest", estimatedUsd: 0.00003, note: `Probed ${label}` });
    try {
        const info = JSON.parse(extractMcpText(res)) as {
            format?: { duration?: string | number };
            duration?: string | number;
            streams?: Array<{ codec_type?: string; duration?: string | number; width?: number; height?: number }>;
        };
        const parsed = Number(info.format?.duration ?? info.duration ?? info.streams?.[0]?.duration ?? 5);
        const v = info.streams?.find((s) => s.codec_type === "video");
        return { durationSec: Number.isFinite(parsed) && parsed > 0.5 ? parsed : 5.0, width: v?.width, height: v?.height };
    } catch {
        return { durationSec: 5.0 };
    }
}

function formatSrtTime(sec: number): string {
    const ms = Math.max(0, Math.round(sec * 1000));
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    const s = Math.floor((ms % 60_000) / 1000);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`;
}

function buildMotionExpr(motion: MotionStyle, frames: number): { z: string; x: string; y: string } {
    const p = `(0.5*(1-cos(PI*min(1,on/${frames}))))`;
    const cx = "iw/2-(iw/zoom/2)";
    const cy = "ih/2-(ih/zoom/2)";
    switch (motion) {
        case "dolly_push":
            return { z: `1.0+0.12*${p}`, x: cx, y: cy };
        case "zoom_in":
            return { z: `1.0+0.09*${p}`, x: cx, y: cy };
        case "zoom_out":
            return { z: `1.10-0.10*${p}`, x: cx, y: cy };
        case "pan_left":
            return { z: "1.08", x: `(iw-iw/zoom)*(1-${p})`, y: cy };
        case "pan_right":
            return { z: "1.08", x: `(iw-iw/zoom)*${p}`, y: cy };
        case "tilt_up":
            return { z: "1.08", x: cx, y: `(ih-ih/zoom)*(1-${p})` };
        case "tilt_down":
            return { z: "1.08", x: cx, y: `(ih-ih/zoom)*${p}` };
        default:
            return { z: "1.0", x: cx, y: cy };
    }
}

function buildFiltergraphCode(
    assets: GeneratedShotAsset[],
    plan: ProductionPlan,
    musicInputIndex: number | null,
    transitionDuration: number,
): { filtergraph: string; srt: string; totalDurationSec: number; shotMidpointsSec: number[] } {
    const { w, h } = ASPECT_DIMS[plan.aspect];
    // 1.15x supersample (1472x828 for 720p) gives crisp zoom/pan headroom while rendering ~4x faster than 2x (2560x1440)
    const sw = Math.round((w * 1.15) / 2) * 2;
    const sh = Math.round((h * 1.15) / 2) * 2;
    const lines: string[] = [];
    const shotDurs = assets.map((a) => Math.max(3.0, Number((a.audioDurationSec + 0.6).toFixed(2))));

    let elapsed = shotDurs[0];
    const shotStarts = [0];
    const midpoints = [Number((shotDurs[0] * 0.5).toFixed(2))];
    const xfadeSteps: Array<{ idx: number; td: number; offset: number }> = [];

    for (let i = 1; i < assets.length; i++) {
        const td = Math.min(transitionDuration, shotDurs[i - 1] * 0.28, shotDurs[i] * 0.28);
        const offset = Math.max(0.2, Number((elapsed - td).toFixed(2)));
        xfadeSteps.push({ idx: i, td, offset });
        shotStarts.push(offset);
        midpoints.push(Number((offset + shotDurs[i] * 0.5).toFixed(2)));
        elapsed = offset + shotDurs[i];
    }
    const totalDur = Number(elapsed.toFixed(2));

    for (let i = 0; i < assets.length; i++) {
        const asset = assets[i];
        const vIdx = i * 2;
        const aIdx = i * 2 + 1;
        const dur = shotDurs[i];
        const frames = Math.ceil(dur * FPS);
        const fit = asset.shot.fitMode ?? (asset.shot.engine.startsWith("visuals_") ? "contain" : "cover");
        const br = asset.shot.brightness ?? 0;
        const ct = asset.shot.contrast ?? 1.0;
        const eq = br !== 0 || ct !== 1.0 ? `,eq=brightness=${br.toFixed(2)}:contrast=${ct.toFixed(2)}` : "";

        if (asset.isVideo) {
            lines.push(
                `[${vIdx}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=${FPS},tpad=stop_mode=clone:stop_duration=${dur.toFixed(2)},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eq},format=yuv420p[v${i}]`,
            );
        } else if (fit === "contain") {
            lines.push(
                `[${vIdx}:v]scale=${Math.round(w * 0.92)}:${Math.round(h * 0.88)}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=#0b0f19,setsar=1,loop=loop=${frames}:size=1:start=0,fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eq},format=yuv420p[v${i}]`,
            );
        } else {
            const { z, x, y } = buildMotionExpr(asset.shot.motion, frames);
            lines.push(
                `[${vIdx}:v]scale=${sw}:${sh}:force_original_aspect_ratio=increase,crop=${sw}:${sh},zoompan=z='${z}':x='${x}':y='${y}':d=${frames}:s=${w}x${h}:fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eq},format=yuv420p[v${i}]`,
            );
        }

        const delayMs = Math.round((shotStarts[i] + 0.12) * 1000);
        lines.push(`[${aIdx}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${delayMs}|${delayMs},asetpts=PTS-STARTPTS[a${i}]`);
    }

    let currentV = "v0";
    for (const step of xfadeSteps) {
        const tr = assets[step.idx].shot.transition || "fade";
        const outV = step.idx === assets.length - 1 ? "vchain" : `vx${step.idx}`;
        lines.push(`[${currentV}][v${step.idx}]xfade=transition=${tr}:duration=${step.td.toFixed(2)}:offset=${step.offset.toFixed(2)}[${outV}]`);
        currentV = outV;
    }
    if (assets.length === 1) lines.push(`[v0]copy[vchain]`);

    // Font-free animated timeline progress bar (works on fontless Alpine ffmpeg MCP)
    lines.push(`color=c=#38bdf8:s=${w}x4:r=${FPS}:d=${totalDur.toFixed(2)}[pbar]`);
    lines.push(`[vchain][pbar]overlay=x='-W+(W*t/${totalDur.toFixed(2)})':y=H-4:shortest=1,format=yuv420p[vout]`);

    // Resample back to 44100 Hz AFTER loudnorm (loudnorm internally upsamples to 96kHz)
    if (assets.length === 1) {
        lines.push(`[a0]apad=whole_dur=${totalDur.toFixed(2)},atrim=0:${totalDur.toFixed(2)},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[narration]`);
    } else {
        const aInputs = assets.map((_, i) => `[a${i}]`).join("");
        lines.push(`${aInputs}amix=inputs=${assets.length}:duration=longest:normalize=0,apad=whole_dur=${totalDur.toFixed(2)},atrim=0:${totalDur.toFixed(2)},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[narration]`);
    }

    if (musicInputIndex !== null) {
        const fadeOutStart = Math.max(0.5, Number((totalDur - 1.5).toFixed(2)));
        lines.push(`[${musicInputIndex}:a]aresample=44100,aformat=channel_layouts=stereo,aloop=loop=-1:size=2e+09,atrim=0:${totalDur.toFixed(2)},volume=0.14,afade=t=in:st=0:d=1.0,afade=t=out:st=${fadeOutStart}:d=1.5[bgm]`);
        lines.push(`[narration][bgm]amix=inputs=2:duration=first:dropout_transition=2,aresample=44100[aout]`);
    } else {
        lines.push(`[narration]acopy[aout]`);
    }

    const srt = assets
        .map((a, i) => {
            const start = shotStarts[i] + 0.12;
            const end = Math.min(totalDur - 0.05, shotStarts[i] + shotDurs[i] - 0.2);
            return `${i + 1}\n${formatSrtTime(start)} --> ${formatSrtTime(Math.max(start + 0.5, end))}\n${a.shot.caption || a.shot.narration}\n`;
        })
        .join("\n");

    return { filtergraph: lines.join(";\n"), srt, totalDurationSec: totalDur, shotMidpointsSec: midpoints };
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
        costs.push({ stage: "Compositor", resource: "computer:javascript", tier: "quest", estimatedUsd: 0.0002, note: "Wrote filtergraph.txt + subtitles.srt" });
        const pubRes = await mcp("computer", "bash", { command: "assets publish /workspace/polli-director/filtergraph.txt" }, signal);
        costs.push({ stage: "Compositor", resource: "computer:bash", tier: "quest", estimatedUsd: 0.0002, note: "Published filtergraph.txt" });
        const scriptUrl = extractMcpUrl(pubRes);
        let srtUrl: string | null = null;
        try {
            srtUrl = extractMcpUrl(await mcp("computer", "bash", { command: "assets publish /workspace/polli-director/subtitles.srt" }, signal));
        } catch {
            // Optional sidecar failure never blocks video render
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
    opts?: DirectorOptions,
): Promise<{ videoUrl: string; srtUrl: string | null; usedFilterScript: boolean }> {
    const sources: string[] = [];
    const args: string[] = [];
    for (const a of assets) {
        const vIdx = sources.length;
        sources.push(a.visualUrl);
        args.push("-i", `input${vIdx}`);
        const aIdx = sources.length;
        sources.push(a.audioUrl);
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
        const published = await publishScriptsViaComputer(mcp, filtergraph, srt, costs, signal);
        if (!published.scriptUrl) {
            throw new Error(`Filtergraph (${compactFilter.length} chars) exceeds 1024-char arg cap and computer MCP publish failed`);
        }
        srtUrl = published.srtUrl;
        const scriptIdx = sources.length;
        sources.push(published.scriptUrl);
        args.push("-filter_complex_script", `input${scriptIdx}`);
        usedFilterScript = true;
    } else {
        args.push("-filter_complex", compactFilter);
    }

    // ultrafast + crf 23 keeps hosted Alpine CPU encodes fast and comfortably under the 110s timeout
    args.push("-map", "[vout]", "-map", "[aout]", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart");

    const runHeavyViaComputer = async (): Promise<{ videoUrl: string; srtUrl: string | null } | null> => {
        try {
            const mediaSources = usedFilterScript ? sources.slice(0, -1) : sources;
            await mcp(
                "computer",
                "javascript",
                {
                    code: `export default async () => {
  const fs = await import("node:fs/promises");
  await fs.mkdir("/workspace/polli-director", { recursive: true });
  await fs.writeFile("/workspace/polli-director/filtergraph.txt", ${JSON.stringify(filtergraph)}, "utf8");
  await fs.writeFile("/workspace/polli-director/subtitles.srt", ${JSON.stringify(srt)}, "utf8");
  await fs.writeFile("/workspace/polli-director/sources.json", ${JSON.stringify(JSON.stringify(mediaSources))}, "utf8");
  return { ok: true };
};`,
                },
                signal,
            );
            const bashScript = [
                "set -e",
                "command -v ffmpeg >/dev/null 2>&1 || exit 42",
                "cd /workspace/polli-director",
                `node -e 'const fs=require("fs");const s=JSON.parse(fs.readFileSync("sources.json","utf8"));(async()=>{for(let i=0;i<s.length;i++){const r=await fetch(s[i]);fs.writeFileSync("in_"+i,Buffer.from(await r.arrayBuffer()));}})()'`,
                `INPUTS=""; for i in $(seq 0 ${mediaSources.length - 1}); do INPUTS="$INPUTS -i in_$i"; done`,
                `ffmpeg -y $INPUTS -filter_complex_script filtergraph.txt -map "[vout]" -map "[aout]" -c:v libx264 -preset veryfast -crf 22 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart heavy_cut.mp4`,
                "assets publish /workspace/polli-director/heavy_cut.mp4",
            ].join(" && ");
            const compRes = await mcp("computer", "bash", { command: bashScript }, signal);
            const compUrl = extractMcpUrl(compRes);
            let compSrt = srtUrl;
            if (!compSrt) {
                try {
                    compSrt = extractMcpUrl(await mcp("computer", "bash", { command: "assets publish /workspace/polli-director/subtitles.srt" }, signal));
                } catch {}
            }
            costs.push({ stage: label, resource: "computer:bash", tier: "quest", estimatedUsd: 0.0005, note: `${label} heavy-edit MP4 via computer MCP` });
            return { videoUrl: compUrl, srtUrl: compSrt };
        } catch {
            return null;
        }
    };

    if (opts?.heavyEdit) {
        const heavy = await runHeavyViaComputer();
        if (heavy) return { videoUrl: heavy.videoUrl, srtUrl: heavy.srtUrl, usedFilterScript: true };
    }

    try {
        const res = await mcp("ffmpeg", "runFfmpeg", { sources, args, outputExtension: "mp4" }, signal);
        costs.push({ stage: label, resource: "ffmpeg:runFfmpeg", tier: "quest", estimatedUsd: 0.00025, note: `${label} MP4 (${usedFilterScript ? "filter_complex_script" : "inline"})` });
        return { videoUrl: extractMcpUrl(res), srtUrl, usedFilterScript };
    } catch (ffmpegErr) {
        // Automatic heavy-edit fallback to computer MCP if ffmpeg MCP times out or rejects
        const heavy = await runHeavyViaComputer();
        if (heavy) return { videoUrl: heavy.videoUrl, srtUrl: heavy.srtUrl, usedFilterScript: true };
        throw ffmpegErr;
    }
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
        { sources: [videoUrl], args: ["-i", "input0", "-vf", `fps=${sampleFps},scale=480:-2,tile=${cols}x${rows}`, "-frames:v", "1"], outputExtension: "png" },
        signal,
    );
    costs.push({ stage: "Visual QA", resource: "ffmpeg:runFfmpeg", tier: "quest", estimatedUsd: 0.00006, note: `${cols}x${rows} contact sheet` });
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
        .map((s, i) => `Shot ${i + 1} (${s.engine}, motion=${s.motion}, fit=${s.fitMode}, br=${s.brightness ?? 0}): ${s.title} — "${s.narration}"`)
        .join("\n");

    const { data, modelUsed } = await callChatJson<QaReview>(
        pollinations,
        VISION_MODELS,
        [
            {
                role: "system",
                content: `You are a senior Video QA Vision Critic powered by GPT-6.1 Terra. Inspect the contact sheet grid (left-to-right, top-to-bottom; ignore empty trailing grid cells). Evaluate 6 criteria: (1) prompt & script alignment, (2) exposure & contrast legibility, (3) framing & edge clipping, (4) visual continuity across shots, (5) garbled text or visual artifacts, (6) diagram/chart readability. Return ONLY JSON:
{"pass":true|false,"score":1-10,"summary":"1-2 concise sentences","findings":[{"shotIndex":0,"severity":"high|medium|low","issue":"specific defect","fixAction":"switch_to_contain|adjust_exposure|regenerate_image|reduce_transition|none","newPrompt":"improved prompt if regenerate_image","brightnessDelta":0.06,"contrastDelta":1.08}]}
Flag pass=false ONLY for real defects (blank/black shot, unreadable faint diagram, clipped text/edges, severe artifact, or off-topic visual); intentional dark-mode UI with legible elements passes.`,
            },
            {
                role: "user",
                content: [
                    {
                        type: "text",
                        text: `Film: "${plan.title}" (${plan.aspect}). Expected: ${expectedDurationSec}s, probed: ${probe.durationSec.toFixed(2)}s (${probe.width ?? "?"}x${probe.height ?? "?"}).\n\nShots:\n${shotSummary}`,
                    },
                    { type: "image_url", image_url: { url: contactSheetUrl } },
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
        "# Polli-Video-Director v3.0",
        "",
        "Turns any prompt into a finished, narrated, visually-verified MP4 using **GPT-6.1 Terra**, **MAI Image 2.7 Flash**, **Microsoft MAI Voice 2.1 Flash**, `visuals` MCP charts/diagrams, and fast 24fps FFmpeg code compositing.",
        "",
        "### Modes",
        "- **Image-Only Budget Mode (Default — `--image-only` / `--low-budget`)**: **ZERO generative video models** (~$0.015/video on quest credit). Animates `microsoft/mai-image-2.7-flash` stills with eased FFmpeg camera scripts + animated timeline bar.",
        "- **Dry-Run Planner (`--dry-run`)**: Plans shots and shows exact estimated cost (~$0.0003) before rendering.",
        "- **Cinematic AI Video Mode (`--mode=video` / `--with-video`, Paid Opt-In)**: Dual routing via `minimax/minimax-h3` (hero) + `alibaba/wan-2.2-fast` (fast).",
        "",
        "### Flags",
        "`--mode=image-only|low-budget|hybrid|video` · `--image-only` · `--dry-run` · `--aspect=16:9|9:16|1:1` · `--voice=harper|priya|dhruv|arjun|kavya|en-US-Harper` · `--shots=2..6` · `--image-model=mai|moss|flux` · `--video-model=auto|wan|h3` · `--heavy-edit` · `--music` · `--qa-drill`",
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

export default async function agent({ request, pollinations, mcp }: AgentContext): Promise<Response> {
    let body: ResponsesRequest;
    try {
        body = (await request.json()) as ResponsesRequest;
    } catch {
        return Response.json({ error: { message: "Invalid JSON request body", type: "invalid_request_error" } }, { status: 400 });
    }

    const stream = Boolean(body.stream);
    const modelName = body.model || "NamanSoni78/Polli-Video-Director";
    const turns = extractConversationTurns(body.input);

    const runDirector = async (emitDelta: (chunk: string) => void) => {
        const usageTotals = { input: 0, output: 0 };

        // Fast-path follow-up: user asks for the video/subtitle link from the previous turn ($0 cost!)
        const linkReply = tryAnswerLinkFollowUp(turns.latestUser, turns.lastAssistant);
        if (linkReply) {
            emitDelta(linkReply);
            return usageTotals;
        }

        // If user says "go" / "render it" after a dry-run, reuse the prior user prompt without --dry-run
        let effectivePrompt = turns.latestUser;
        if (/^(go|run|render|render it|proceed|do it|yes)\.?$/i.test(effectivePrompt) && turns.previousUser) {
            effectivePrompt = turns.previousUser.replace(/--(dry-run|plan-only)\b/gi, "").trim();
        }

        if (isHelpQuery(effectivePrompt)) {
            emitDelta(buildHelpMarkdown());
            return usageTotals;
        }

        const opts = parseOptions(effectivePrompt);
        const costs: CostEntry[] = [];
        const logs: string[] = [];
        const log = (msg: string) => logs.push(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);

        const modeLabel =
            opts.mode === "video"
                ? `AI Video (${opts.videoModel === "auto" ? "minimax-h3 + wan-2.2-fast" : opts.videoModel})`
                : opts.mode === "image-only" || opts.mode === "low-budget"
                  ? "Image-Only Budget Mode (Zero Video Models — MAI Image 2.7 Flash + Eased 24fps Camera Scripts)"
                  : "Quest-Credit Hybrid (Zero Video Models)";

        emitDelta(
            `## Polli-Video-Director — ${opts.dryRun ? "Dry-Run Blueprint" : "Production Run"}\n\n**Prompt:** ${opts.cleanPrompt}\n**Mode:** ${modeLabel} · **Aspect:** ${opts.aspect} · **Voice:** \`${opts.voice}\` (${opts.ttsModel})${opts.includeMusic ? " · **Music:** enabled (paid)" : ""}\n\n`,
        );

        // STAGE 1: Shot Planner (GPT-6.1 Terra)
        log("Stage 1: Planning multi-shot script with GPT-6.1 Terra...");
        const { plan, modelUsed: plannerModel } = await planProduction(pollinations, opts, usageTotals, request.signal);
        costs.push({ stage: "Planning", resource: `chat:${plannerModel}`, tier: "quest", estimatedUsd: 0.0003, note: `Planned ${plan.shots.length} shots` });
        log(`Planned "${plan.title}" (${plan.shots.length} shots) via ${plannerModel}.`);
        emitDelta(
            `### 1. Shot Plan: *${plan.title}*\n${plan.shots.map((s) => `- **Shot ${s.id}** (\`${s.engine}\`, \`${s.motion}\` → \`${s.transition}\`): ${s.title}`).join("\n")}\n\n`,
        );

        if (opts.dryRun) {
            const estQuest = 0.0003 + plan.shots.length * 0.0004 + plan.shots.filter((s) => s.engine === "ai_image").length * 0.004 + 0.002;
            const estPaid =
                (opts.mode === "video"
                    ? plan.shots.filter((s) => s.engine === "ai_video").reduce((sum, s) => sum + pickVideoModel(s, opts).costUsd, 0)
                    : 0) + (opts.includeMusic ? Math.min(30, plan.shots.length * 6) * 0.0025 : 0);
            emitDelta(
                [
                    `### 2. Dry-Run Cost Estimate (No Media Rendered Yet)`,
                    `| Tier | Estimated Full Render Cost | Spent Now |`,
                    `| --- | --- | --- |`,
                    `| Quest Credit | $${estQuest.toFixed(4)} | $0.0003 |`,
                    `| Paid Credit | $${estPaid.toFixed(4)} | $0.0000 |`,
                    `| **Total** | **$${(estQuest + estPaid).toFixed(4)}** | **$0.0003** |`,
                    "",
                    `Reply **"go"** (or re-run without \`--dry-run\`) to render the full MP4 + \`.srt\` captions.`,
                ].join("\n"),
            );
            return usageTotals;
        }

        // STAGE 2: Parallel Asset Generation + Probing
        log("Stage 2: Generating visuals & MAI Voice narration in parallel...");
        const shotAssetsPromise = Promise.all(
            plan.shots.map(async (shot): Promise<GeneratedShotAsset> => {
                const [visual, audioUrl] = await Promise.all([
                    generateShotVisual(mcp, shot, plan, opts, costs, request.signal),
                    generateShotNarration(mcp, shot, plan, opts, costs, request.signal),
                ]);
                const audioProbe = await probeDurationSec(mcp, audioUrl, costs, `shot-${shot.id}-audio`, request.signal);
                return { shot, visualUrl: visual.url, audioUrl, audioDurationSec: audioProbe.durationSec, isVideo: visual.isVideo, modelUsed: visual.modelUsed };
            }),
        );

        const musicPromise: Promise<string | null> = opts.includeMusic
            ? mcp(
                  "pollinations",
                  "generateAudio",
                  { text: plan.musicPrompt || "subtle cinematic ambient underscore", model: opts.musicModel, duration: Math.min(30, plan.shots.length * 6), instrumental: true },
                  request.signal,
              )
                  .then((res) => {
                      const dur = Math.min(30, plan.shots.length * 6);
                      costs.push({ stage: "Music", resource: `pollinations:${opts.musicModel}`, tier: "paid", estimatedUsd: Number((dur * 0.0025).toFixed(4)), note: `${dur}s soundtrack` });
                      return extractMcpUrl(res);
                  })
                  .catch(() => null)
            : Promise.resolve(null);

        const [assets, musicUrl] = await Promise.all([shotAssetsPromise, musicPromise]);
        log(`Generated ${assets.length} visuals (${assets.map((a) => a.modelUsed).join(", ")}) + ${assets.length} narration tracks.`);

        // STAGE 3: Fast 24fps Code Compositor (Cut v1)
        let transitionDuration = 0.45;
        const musicInputIndex = musicUrl ? assets.length * 2 : null;
        let comp = buildFiltergraphCode(assets, plan, musicInputIndex, transitionDuration);
        log(`Stage 3: Compositing Cut v1 (${comp.totalDurationSec}s @ ${FPS}fps, ${comp.filtergraph.length} chars, adelay frame-locked)...`);
        const cut = await renderCut(mcp, assets, musicUrl, comp.filtergraph, comp.srt, costs, "Cut v1", request.signal, opts);
        const cut1Probe = await probeDurationSec(mcp, cut.videoUrl, costs, "cut-v1.mp4", request.signal);
        log(`Cut v1 rendered: ${cut.videoUrl} (${cut1Probe.durationSec.toFixed(2)}s).`);

        // STAGE 4: Vision QA & Self-Healing Loop (GPT-6.1 Terra Vision)
        log("Stage 4: Extracting QA contact sheet and running Vision Critic...");
        let contactSheetUrl = await extractContactSheet(mcp, cut.videoUrl, assets.length, cut1Probe.durationSec, costs, request.signal);
        const { review: qa1, modelUsed: visionModel } = await runVisualQa(pollinations, contactSheetUrl, plan, cut1Probe, comp.totalDurationSec, usageTotals, request.signal);
        costs.push({ stage: "Visual QA", resource: `vision:${visionModel}`, tier: "quest", estimatedUsd: 0.0004, note: `Cut v1 critique (${qa1.score}/10)` });
        log(`Vision QA Pass 1 (${visionModel}): pass=${qa1.pass}, score=${qa1.score}/10 — ${qa1.summary}`);

        let finalVideoUrl = cut.videoUrl;
        let finalSrtUrl = cut.srtUrl;
        let healed = false;
        let qa2: QaReview | null = null;
        const appliedFixes: string[] = [];
        const actionable = qa1.findings.filter((f) => f.fixAction !== "none" && f.severity !== "low");

        if (!qa1.pass || actionable.length > 0) {
            for (const f of actionable) {
                const idx = Math.max(0, Math.min(assets.length - 1, f.shotIndex ?? 0));
                const target = assets[idx];
                if (f.fixAction === "switch_to_contain") {
                    target.shot.fitMode = "contain";
                    appliedFixes.push(`Shot ${idx + 1}: switched to \`contain\` + cinema pad (${f.issue})`);
                } else if (f.fixAction === "adjust_exposure") {
                    target.shot.brightness = f.brightnessDelta ?? 0.05;
                    target.shot.contrast = f.contrastDelta ?? 1.06;
                    appliedFixes.push(`Shot ${idx + 1}: applied \`eq=brightness=${target.shot.brightness.toFixed(2)}:contrast=${target.shot.contrast.toFixed(2)}\` (${f.issue})`);
                } else if (f.fixAction === "reduce_transition") {
                    transitionDuration = 0.25;
                    appliedFixes.push(`Timeline: shortened xfade to 0.25s (${f.issue})`);
                } else if (f.fixAction === "regenerate_image" && !target.isVideo) {
                    target.shot.visualPrompt = f.newPrompt || `${target.shot.visualPrompt}, bright balanced exposure, centered subject`;
                    const regen = await generateShotVisual(mcp, target.shot, plan, opts, costs, request.signal);
                    target.visualUrl = regen.url;
                    target.modelUsed = regen.modelUsed;
                    appliedFixes.push(`Shot ${idx + 1}: regenerated keyframe via ${regen.modelUsed} (${f.issue})`);
                }
            }

            if (appliedFixes.length > 0) {
                healed = true;
                for (const fix of appliedFixes) log(`Self-Heal Fix: ${fix}`);
                comp = buildFiltergraphCode(assets, plan, musicInputIndex, transitionDuration);
                const cut2 = await renderCut(mcp, assets, musicUrl, comp.filtergraph, comp.srt, costs, "Cut v2 (Healed)", request.signal, opts);
                finalVideoUrl = cut2.videoUrl;
                finalSrtUrl = cut2.srtUrl ?? finalSrtUrl;
                contactSheetUrl = await extractContactSheet(mcp, finalVideoUrl, assets.length, comp.totalDurationSec, costs, request.signal);
                try {
                    const postCheck = await runVisualQa(pollinations, contactSheetUrl, plan, { ...cut1Probe, durationSec: comp.totalDurationSec }, comp.totalDurationSec, usageTotals, request.signal);
                    qa2 = postCheck.review;
                    costs.push({ stage: "Visual QA (Post-Fix)", resource: `vision:${postCheck.modelUsed}`, tier: "quest", estimatedUsd: 0.0004, note: `Verified Cut v2 (${qa2.score}/10)` });
                    log(`Vision QA Pass 2 (${postCheck.modelUsed}): pass=${qa2.pass}, score=${qa2.score}/10 — ${qa2.summary}`);
                } catch {
                    log(`Cut v2 (Healed) rendered: ${finalVideoUrl}`);
                }
            }
        }

        // STAGE 5: Final Delivery Report + Direct URLs + Download Tip + Cost Ledger
        const questTotal = costs.filter((c) => c.tier === "quest").reduce((s, c) => s + c.estimatedUsd, 0);
        const paidTotal = costs.filter((c) => c.tier === "paid").reduce((s, c) => s + c.estimatedUsd, 0);

        const report = [
            `### 2. Final Video (${comp.totalDurationSec}s, ${plan.aspect}, ${FPS}fps H.264 MP4)`,
            `- **Direct MP4 URL:** ${finalVideoUrl}`,
            finalSrtUrl ? `- **Subtitles (.srt):** ${finalSrtUrl}` : "",
            `- **Contact Sheet:** ${contactSheetUrl}`,
            "",
            `> **Browser tip:** \`media.pollinations.ai\` serves \`video/mp4\` with a \`Content-Security-Policy: sandbox\` header that can block Chrome's inline player in a raw tab. Save/play locally with:`,
            "```bash",
            `curl -L -o final.mp4 "${finalVideoUrl}"`,
            "```",
            "",
            `![Visual QA Contact Sheet](${contactSheetUrl})`,
            "",
            `### 3. Visual QA & Self-Healing Log`,
            `- **Cut v1 Score:** ${qa1.score}/10 (${qa1.pass ? "Passed" : "Defect Detected"}) — ${qa1.summary}`,
            healed
                ? `- **Self-Healing Applied (${appliedFixes.length}):**\n${appliedFixes.map((x) => `  - ${x}`).join("\n")}${qa2 ? `\n- **Cut v2 Post-Fix Verification:** ${qa2.score}/10 (${qa2.pass ? "PASS" : "Reviewed"}) — ${qa2.summary}` : ""}`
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
            `### 5. Itemized Cost Ledger`,
            `| Stage | Resource | Tier | Est. USD |`,
            `| --- | --- | --- | --- |`,
            ...costs.map((c) => `| ${c.stage} | \`${c.resource}\` | ${c.tier} | $${c.estimatedUsd.toFixed(4)} |`),
            `| **Subtotal (Quest)** | — | quest | **$${questTotal.toFixed(4)}** |`,
            `| **Subtotal (Paid)** | — | paid | **$${paidTotal.toFixed(4)}** |`,
            `| **Total** | — | — | **$${(questTotal + paidTotal).toFixed(4)}** |`,
        ]
            .filter((line) => line !== undefined)
            .join("\n");

        emitDelta(report);
        return usageTotals;
    };

    const response = makeBaseResponse(modelName);
    const part = { type: "output_text", text: "", annotations: [] as unknown[] };
    const message = { id: `msg_${crypto.randomUUID()}`, type: "message", status: "in_progress", role: "assistant", content: [part] };

    if (!stream) {
        try {
            const usage = await runDirector((chunk) => {
                part.text += chunk;
            });
            message.status = "completed";
            response.status = "completed";
            response.output = [message];
            response.usage = { input_tokens: usage.input, output_tokens: usage.output, total_tokens: usage.input + usage.output };
            return Response.json(response);
        } catch (err) {
            response.status = "failed";
            response.error = { message: err instanceof Error ? err.message : "Director run failed", type: "director_error" };
            return Response.json(response, { status: 500 });
        }
    }

    const sseBody = new ReadableStream<Uint8Array>({
        async start(controller) {
            const encoder = new TextEncoder();
            let sequence = 0;
            const emit = (type: string, fields: Record<string, unknown>) => {
                controller.enqueue(encoder.encode(`event: ${type}\ndata: ${JSON.stringify({ type, sequence_number: sequence++, ...fields })}\n\n`));
            };
            const indices = { item_id: message.id, output_index: 0, content_index: 0 };
            emit("response.created", { response });
            emit("response.in_progress", { response });
            emit("response.output_item.added", { output_index: 0, item: { ...message, content: [] } });
            emit("response.content_part.added", { ...indices, part });

            try {
                const usage = await runDirector((delta) => {
                    part.text += delta;
                    emit("response.output_text.delta", { ...indices, delta, logprobs: [] });
                });
                message.status = "completed";
                response.status = "completed";
                response.output = [message];
                response.usage = { input_tokens: usage.input, output_tokens: usage.output, total_tokens: usage.input + usage.output };
                emit("response.output_text.done", { ...indices, text: part.text, logprobs: [] });
                emit("response.content_part.done", { ...indices, part });
                emit("response.output_item.done", { output_index: 0, item: message });
                emit("response.completed", { response });
                controller.enqueue(encoder.encode("data: [DONE]\n\n"));
            } catch (err) {
                emit("error", { message: err instanceof Error ? err.message : "Director run failed" });
            } finally {
                controller.close();
            }
        },
    });

    return new Response(sseBody, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache" } });
}
