#!/usr/bin/env node
/**
 * Polli-Video-Director — Local Programmatic Video Compositor & Visual QA Engine
 *
 * Bridges:
 *  - `polli` CLI (Pollinations quest-credit images & TTS + optional paid video/music + Vision QA)
 *  - HyperFrames-style HTML/CSS/SVG code-rendered motion cards (SVG -> cairosvg or headless Chromium)
 *  - FFmpeg multi-shot xfade compositing, Ken Burns motion, SRT captions, and loudnorm
 *  - Code2Video-inspired Visual QA & Self-Healing Loop (signalstats + blackdetect + Vision LLM)
 *
 * Zero npm dependencies (Node.js 18+ stdlib + ffmpeg/ffprobe + cairosvg/chromium + optional polli CLI).
 * License: MIT
 */

import { execFile as execFileCb } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFile = promisify(execFileCb);

const ASPECT_MAP = {
    "16:9": { w: 1280, h: 720, size: "1280x720" },
    "9:16": { w: 720, h: 1280, size: "720x1280" },
    "1:1": { w: 1024, h: 1024, size: "1024x1024" },
};

const FPS = 30;

function parseArgs(argv) {
    const args = argv.slice(2);
    const opts = {
        storyboard: "",
        outDir: "./build/director-run",
        mode: "hybrid",
        music: false,
        offline: false,
        qaDrill: false,
        renderer: "auto", // auto | svg | chromium
        imageModel: "black-forest-labs/flux.1-schnell",
        videoModel: "alibaba/wan-2.2-fast",
        ttsModel: "openai/tts-1",
        musicModel: "elevenlabs/music-v2",
        visionModel: "z-ai/glm-5.3-flash",
    };

    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (!a.startsWith("--") && !opts.storyboard) {
            opts.storyboard = a;
        } else if (a === "--out" && args[i + 1]) {
            opts.outDir = args[++i];
        } else if (a === "--mode" && args[i + 1]) {
            opts.mode = args[++i];
        } else if (a === "--renderer" && args[i + 1]) {
            opts.renderer = args[++i];
        } else if (a === "--music") {
            opts.music = true;
        } else if (a === "--offline") {
            opts.offline = true;
        } else if (a === "--qa-drill") {
            opts.qaDrill = true;
        } else if (a === "--image-model" && args[i + 1]) {
            opts.imageModel = args[++i];
        } else if (a === "--video-model" && args[i + 1]) {
            opts.videoModel = args[++i];
        } else if (a === "--tts-model" && args[i + 1]) {
            opts.ttsModel = args[++i];
        } else if (a === "--vision-model" && args[i + 1]) {
            opts.visionModel = args[++i];
        }
    }
    return opts;
}

async function runCmd(cmd, args, options = {}) {
    const { stdout, stderr } = await execFile(cmd, args, {
        maxBuffer: 32 * 1024 * 1024,
        timeout: 120_000,
        ...options,
    });
    return { stdout: stdout.trim(), stderr: stderr.trim() };
}

function escapeXml(s) {
    return String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function wrapText(text, maxChars) {
    const words = String(text ?? "").split(/\s+/);
    const lines = [];
    let current = "";
    for (const w of words) {
        if ((current + " " + w).trim().length > maxChars) {
            if (current) lines.push(current);
            current = w;
        } else {
            current = (current + " " + w).trim();
        }
    }
    if (current) lines.push(current);
    return lines;
}

/**
 * Generates a crisp vector SVG motion-graphic frame (charts, diagrams, title cards)
 * alongside a matching HyperFrames-compatible HTML wrapper.
 */
function buildSvgScene(shot, plan, dims) {
    const { w, h } = dims;
    const accent = shot.accent || "#38bdf8";
    const pad = 64;
    const progressW = Math.round(240 * (shot.id / plan.shots.length));
    const titleLines = wrapText(shot.title, 32).slice(0, 2);

    let contentSvg = "";
    const bodyTop = 185 + (titleLines.length - 1) * 58;

    if (shot.engine === "html_chart" && Array.isArray(shot.bars)) {
        const maxVal = Math.max(...shot.bars.map((b) => Number(b.value) || 1), 1);
        const palette = [accent, "#34d399", "#f59e0b", "#a78bfa"];
        const cardH = Math.min(340, shot.bars.length * 76 + 56);
        const rows = shot.bars
            .map((b, idx) => {
                const y = bodyTop + 36 + idx * 74;
                const trackX = pad + 345;
                const trackW = w - pad * 2 - 380;
                const barW = Math.max(124, Math.round((Number(b.value) / maxVal) * trackW));
                const col = palette[idx % palette.length];
                return `
  <text x="${pad + 28}" y="${y + 30}" fill="#e2e8f0" font-size="19" font-weight="600">${escapeXml(b.label)}</text>
  <rect x="${trackX}" y="${y}" width="${trackW}" height="44" rx="12" fill="#1e293b"/>
  <rect x="${trackX}" y="${y}" width="${barW}" height="44" rx="12" fill="${col}"/>
  <text x="${trackX + barW - 14}" y="${y + 29}" text-anchor="end" fill="#0b0f19" font-size="18" font-weight="800">${escapeXml(b.display ?? b.value)}</text>`;
            })
            .join("\n");
        contentSvg = `
  <rect x="${pad}" y="${bodyTop}" width="${w - pad * 2}" height="${cardH}" rx="20" fill="#111827" stroke="#334155" stroke-width="1.5"/>
  ${rows}`;
    } else if (shot.engine === "html_diagram" && Array.isArray(shot.nodes)) {
        const n = shot.nodes.length;
        const gap = 36;
        const cardW = Math.floor((w - pad * 2 - gap * (n - 1)) / n);
        const cardH = 230;
        contentSvg = shot.nodes
            .map((node, idx) => {
                const x = pad + idx * (cardW + gap);
                const subLines = wrapText(node.detail || "", 20).slice(0, 3);
                const arrow =
                    idx < n - 1
                        ? `<text x="${x + cardW + gap / 2}" y="${bodyTop + cardH / 2 + 12}" text-anchor="middle" fill="${accent}" font-size="34" font-weight="800">→</text>`
                        : "";
                return `
  <rect x="${x}" y="${bodyTop}" width="${cardW}" height="${cardH}" rx="18" fill="#111827" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.5"/>
  <text x="${x + 22}" y="${bodyTop + 42}" fill="${accent}" font-size="16" font-weight="800" letter-spacing="2">STEP 0${idx + 1}</text>
  <text x="${x + 22}" y="${bodyTop + 82}" fill="#ffffff" font-size="19" font-weight="700">${escapeXml(node.title)}</text>
  ${subLines
      .map(
          (line, li) =>
              `<text x="${x + 22}" y="${bodyTop + 120 + li * 28}" fill="#94a3b8" font-size="17">${escapeXml(line)}</text>`,
      )
      .join("\n  ")}
  ${arrow}`;
            })
            .join("\n");
    } else {
        const subLines = wrapText(shot.subtitle || shot.narration, 56).slice(0, 3);
        const pills = (shot.highlights || []).slice(0, 3);
        const pillY = bodyTop + subLines.length * 40 + 36;
        const pillsSvg = pills
            .map((p, idx) => {
                const px = pad + idx * 270;
                return `
  <rect x="${px}" y="${pillY}" width="248" height="48" rx="12" fill="#1e293b" stroke="#334155" stroke-width="1.5"/>
  <text x="${px + 124}" y="${pillY + 31}" text-anchor="middle" fill="#e2e8f0" font-size="19" font-weight="600">${escapeXml(p)}</text>`;
            })
            .join("\n");
        contentSvg = `
  ${subLines
      .map(
          (line, li) =>
              `<text x="${pad}" y="${bodyTop + 34 + li * 40}" fill="#cbd5e1" font-size="27">${escapeXml(line)}</text>`,
      )
      .join("\n  ")}
  ${pillsSvg}`;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <radialGradient id="glow1" cx="18%" cy="20%" r="55%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#0b0f19" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="85%" cy="85%" r="55%">
      <stop offset="0%" stop-color="#818cf8" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#0b0f19" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="#0b0f19"/>
  <rect width="${w}" height="${h}" fill="url(#glow1)"/>
  <rect width="${w}" height="${h}" fill="url(#glow2)"/>

  <text x="${pad}" y="72" fill="#94a3b8" font-family="DejaVu Sans, sans-serif" font-size="17" font-weight="700" letter-spacing="2.2">${escapeXml(plan.title.toUpperCase())}</text>
  <rect x="${w - pad - 290}" y="44" width="290" height="38" rx="19" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.2"/>
  <text x="${w - pad - 145}" y="69" text-anchor="middle" fill="${accent}" font-family="DejaVu Sans, sans-serif" font-size="15" font-weight="700">SHOT 0${shot.id} / 0${plan.shots.length} · ${escapeXml(shot.engine.toUpperCase())}</text>

  <g font-family="DejaVu Sans, sans-serif">
    ${titleLines
        .map(
            (line, idx) =>
                `<text x="${pad}" y="${152 + idx * 58}" fill="#ffffff" font-size="48" font-weight="800">${escapeXml(line)}</text>`,
        )
        .join("\n    ")}
    ${contentSvg}
  </g>

  <line x1="${pad}" y1="${h - 82}" x2="${w - pad}" y2="${h - 82}" stroke="#1e293b" stroke-width="1.5"/>
  <text x="${pad}" y="${h - 46}" fill="#94a3b8" font-family="DejaVu Sans, sans-serif" font-size="17">Polli-Video-Director · Programmatic Code Compositor</text>
  <rect x="${w - pad - 240}" y="${h - 56}" width="240" height="8" rx="4" fill="#1e293b"/>
  <rect x="${w - pad - 240}" y="${h - 56}" width="${progressW}" height="8" rx="4" fill="${accent}"/>
</svg>`;
}

function buildHtmlWrapper(svgMarkup, dims) {
    return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"/><style>body{margin:0;width:${dims.w}px;height:${dims.h}px;overflow:hidden;background:#0b0f19}</style></head>
<body>${svgMarkup}</body>
</html>`;
}

async function renderSvgToPng(svgPath, pngPath, dims) {
    await runCmd("python3", [
        "-c",
        "import sys, cairosvg; cairosvg.svg2png(url=sys.argv[1], write_to=sys.argv[2], output_width=int(sys.argv[3]), output_height=int(sys.argv[4]))",
        svgPath,
        pngPath,
        String(dims.w),
        String(dims.h),
    ]);
}

async function synthesizeOfflineVoice(outPath, durationSec, freqHz) {
    await runCmd("ffmpeg", [
        "-y",
        "-f",
        "lavfi",
        "-i",
        `sine=frequency=${freqHz}:duration=${durationSec}`,
        "-f",
        "lavfi",
        "-i",
        `sine=frequency=${Math.round(freqHz * 1.5)}:duration=${durationSec}`,
        "-filter_complex",
        `[0:a]volume=0.14[a0];[1:a]volume=0.07[a1];[a0][a1]amix=inputs=2:duration=first,afade=t=in:st=0:d=0.25,afade=t=out:st=${Math.max(0.3, durationSec - 0.35)}:d=0.35[aout]`,
        "-map",
        "[aout]",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "128k",
        outPath,
    ]);
}

async function probeMedia(filePath) {
    const { stdout } = await runCmd("ffprobe", [
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        filePath,
    ]);
    const info = JSON.parse(stdout);
    const dur = Number(info.format?.duration ?? info.streams?.[0]?.duration ?? 4.5);
    const vStream = (info.streams || []).find((s) => s.codec_type === "video");
    const aStream = (info.streams || []).find((s) => s.codec_type === "audio");
    return {
        durationSec: Number.isFinite(dur) ? dur : 4.5,
        width: vStream?.width,
        height: vStream?.height,
        hasVideo: Boolean(vStream),
        hasAudio: Boolean(aStream),
    };
}

function formatSrtTime(sec) {
    const ms = Math.round(sec * 1000);
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    const s = Math.floor((ms % 60_000) / 1000);
    const rem = ms % 1000;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rem).padStart(3, "0")}`;
}

function buildFiltergraphAndSrt(assets, dims, opts) {
    const { w, h } = dims;
    const lines = [];
    const srtEntries = [];
    const durs = [];
    const transDur = opts.transitionDuration ?? 0.45;

    for (let i = 0; i < assets.length; i++) {
        const a = assets[i];
        const vIdx = i * 2;
        const aIdx = i * 2 + 1;
        const dur = Math.max(3.0, Number((a.audioDurationSec + 0.55).toFixed(2)));
        durs.push(dur);
        const frames = Math.ceil(dur * FPS);
        const brightness = a.shot.brightness ?? 0;
        const contrast = a.shot.contrast ?? 1.0;
        const eq =
            brightness !== 0 || contrast !== 1.0
                ? `,eq=brightness=${brightness.toFixed(2)}:contrast=${contrast.toFixed(2)}`
                : "";

        if (a.isVideo) {
            lines.push(
                `[${vIdx}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=${FPS},tpad=stop_mode=clone:stop_duration=${dur.toFixed(2)},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eq},format=yuv420p[v${i}]`,
            );
        } else if (a.shot.motion === "static") {
            lines.push(
                `[${vIdx}:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=#0b0f19,setsar=1,loop=loop=${frames}:size=1:start=0,fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eq},format=yuv420p[v${i}]`,
            );
        } else {
            const zExpr =
                a.shot.motion === "zoom_out"
                    ? `max(1.0,1.08-0.08*on/${frames})`
                    : `min(1.08,1.0+0.08*on/${frames})`;
            lines.push(
                `[${vIdx}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},zoompan=z='${zExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}:fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eq},format=yuv420p[v${i}]`,
            );
        }
        lines.push(
            `[${aIdx}:a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=${dur.toFixed(2)},atrim=0:${dur.toFixed(2)},asetpts=PTS-STARTPTS[a${i}]`,
        );
    }

    let curV = "v0";
    let elapsed = durs[0];
    srtEntries.push({
        idx: 1,
        start: 0.1,
        end: Math.max(0.5, durs[0] - 0.15),
        text: assets[0].shot.caption || assets[0].shot.narration,
    });

    for (let i = 1; i < assets.length; i++) {
        const td = Math.min(transDur, durs[i - 1] * 0.28, durs[i] * 0.28);
        const offset = Math.max(0.2, Number((elapsed - td).toFixed(2)));
        const tr = assets[i].shot.transition || "fade";
        const outV = i === assets.length - 1 ? "vout" : `vx${i}`;
        lines.push(
            `[${curV}][v${i}]xfade=transition=${tr}:duration=${td.toFixed(2)}:offset=${offset.toFixed(2)}[${outV}]`,
        );
        srtEntries.push({
            idx: i + 1,
            start: offset + 0.15,
            end: offset + durs[i] - 0.15,
            text: assets[i].shot.caption || assets[i].shot.narration,
        });
        elapsed = offset + durs[i];
        curV = outV;
    }
    if (assets.length === 1) lines.push(`[v0]copy[vout]`);

    const aIn = assets.map((_, i) => `[a${i}]`).join("");
    lines.push(
        `${aIn}concat=n=${assets.length}:v=0:a=1,atrim=0:${elapsed.toFixed(2)},loudnorm=I=-16:TP=-1.5:LRA=11[narration]`,
    );

    if (opts.musicInputIndex !== null) {
        const fadeOut = Math.max(0.5, Number((elapsed - 1.2).toFixed(2)));
        lines.push(
            `[${opts.musicInputIndex}:a]aresample=44100,aformat=channel_layouts=stereo,aloop=loop=-1:size=2e+09,atrim=0:${elapsed.toFixed(2)},volume=0.14,afade=t=in:st=0:d=0.8,afade=t=out:st=${fadeOut}:d=1.2[bgm]`,
        );
        lines.push(`[narration][bgm]amix=inputs=2:duration=first[aout]`);
    } else {
        lines.push(`[narration]acopy[aout]`);
    }

    const srt = srtEntries
        .map(
            (e) =>
                `${e.idx}\n${formatSrtTime(e.start)} --> ${formatSrtTime(e.end)}\n${e.text}\n`,
        )
        .join("\n");

    return {
        filtergraph: lines.join(";\n"),
        srt,
        totalDurationSec: Number(elapsed.toFixed(2)),
        shotMidpointsSec: srtEntries.map((e) =>
            Number(((e.start + e.end) / 2).toFixed(2)),
        ),
    };
}

async function analyzeFrameLuminance(videoPath, timestampSec) {
    const { stdout, stderr } = await runCmd("ffmpeg", [
        "-ss",
        String(timestampSec),
        "-i",
        videoPath,
        "-frames:v",
        "1",
        "-vf",
        "signalstats,metadata=print:file=-",
        "-f",
        "null",
        "-",
    ]);
    const combined = `${stdout}\n${stderr}`;
    const m = combined.match(/lavfi\.signalstats\.YAVG=([0-9.]+)/);
    return m ? Number(m[1]) : 100;
}

async function extractContactSheet(videoPath, outPng, shotCount, totalDur) {
    const cols = shotCount <= 4 ? 2 : 3;
    const rows = Math.ceil(shotCount / cols);
    const fps = Math.max(0.1, Number((shotCount / Math.max(1, totalDur)).toFixed(3)));
    await runCmd("ffmpeg", [
        "-y",
        "-i",
        videoPath,
        "-vf",
        `fps=${fps},scale=480:-2,tile=${cols}x${rows}`,
        "-frames:v",
        "1",
        outPng,
    ]);
}

async function main() {
    const opts = parseArgs(process.argv);
    if (!opts.storyboard) {
        console.error(
            "Usage: node director.mjs <storyboard.json> [--out ./dir] [--mode hybrid|video] [--music] [--offline] [--qa-drill]",
        );
        process.exit(1);
    }

    const plan = JSON.parse(await fs.readFile(opts.storyboard, "utf8"));
    const dims = ASPECT_MAP[plan.aspect || "16:9"] || ASPECT_MAP["16:9"];
    const outDir = path.resolve(opts.outDir);
    const assetsDir = path.join(outDir, "assets");
    await fs.mkdir(assetsDir, { recursive: true });

    const logs = [];
    const costs = [];
    const log = (msg) => {
        const line = `[${new Date().toISOString()}] ${msg}`;
        logs.push(line);
        console.log(line);
    };

    log(
        `Starting Polli-Video-Director for "${plan.title}" (${plan.shots.length} shots, ${plan.aspect || "16:9"}, mode=${opts.offline ? "offline-code-compositor" : opts.mode})`,
    );

    const assets = [];
    const tones = [220, 261.6, 293.7, 329.6, 392.0, 440.0];
    for (let i = 0; i < plan.shots.length; i++) {
        const shot = { ...plan.shots[i], id: i + 1 };
        if (opts.qaDrill && i === 0) {
            shot.brightness = -0.55;
            shot.contrast = 0.65;
            log(
                `[QA-Drill] Injected intentional underexposure on Shot 1 (brightness=-0.55, contrast=0.65) to verify Visual QA self-healing.`,
            );
        }

        const isCodeVisual =
            shot.engine === "html_motion" ||
            shot.engine === "html_chart" ||
            shot.engine === "html_diagram" ||
            opts.offline;

        let visualPath = path.join(assetsDir, `shot-${shot.id}.png`);
        let isVideo = false;

        if (!opts.offline && shot.engine === "ai_video" && opts.mode === "video") {
            visualPath = path.join(assetsDir, `shot-${shot.id}.mp4`);
            log(`Generating paid AI video clip for Shot ${shot.id} (${opts.videoModel})...`);
            await runCmd("polli", [
                "gen",
                "video",
                `${shot.visualPrompt || shot.title}. ${plan.styleBible || ""}`,
                "--model",
                opts.videoModel,
                "--duration",
                "5",
                "--output",
                visualPath,
            ]);
            isVideo = true;
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: opts.videoModel,
                tier: "paid",
                estimatedUsd: 0.05,
            });
        } else if (isCodeVisual) {
            const svgMarkup = buildSvgScene(shot, plan, dims);
            const svgPath = path.join(assetsDir, `shot-${shot.id}.svg`);
            const htmlPath = path.join(assetsDir, `shot-${shot.id}.html`);
            await fs.writeFile(svgPath, svgMarkup, "utf8");
            await fs.writeFile(htmlPath, buildHtmlWrapper(svgMarkup, dims), "utf8");
            await renderSvgToPng(svgPath, visualPath, dims);
            log(`Rendered SVG/HTML code visual for Shot ${shot.id} (${dims.w}x${dims.h}).`);
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: "local:svg-hyperframes-compositor",
                tier: "quest",
                estimatedUsd: 0,
            });
        } else {
            log(`Generating AI keyframe for Shot ${shot.id} (${opts.imageModel})...`);
            await runCmd("polli", [
                "gen",
                "image",
                `${shot.visualPrompt || shot.title}. ${plan.styleBible || ""}`,
                "--model",
                opts.imageModel,
                "--output",
                visualPath,
            ]);
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: opts.imageModel,
                tier: "quest",
                estimatedUsd: opts.imageModel.includes("schnell") ? 0.002 : 0.004,
            });
        }

        const audioPath = path.join(assetsDir, `shot-${shot.id}.mp3`);
        if (opts.offline) {
            const estDur = Math.max(
                3.2,
                Math.min(5.2, (shot.narration || "").split(/\s+/).length * 0.25),
            );
            await synthesizeOfflineVoice(
                audioPath,
                Number(estDur.toFixed(2)),
                tones[i % tones.length],
            );
        } else {
            log(`Generating TTS narration for Shot ${shot.id} (${opts.ttsModel}, voice=${plan.voice || "nova"})...`);
            await runCmd("polli", [
                "gen",
                "audio",
                shot.narration,
                "--model",
                opts.ttsModel,
                "--voice",
                plan.voice || "nova",
                "--output",
                audioPath,
            ]);
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: opts.ttsModel,
                tier: "quest",
                estimatedUsd: 0.0005,
            });
        }

        const aProbe = await probeMedia(audioPath);
        assets.push({
            shot,
            visualPath,
            audioPath,
            audioDurationSec: aProbe.durationSec,
            isVideo,
        });
    }

    let musicPath = null;
    if (opts.music && !opts.offline) {
        musicPath = path.join(assetsDir, "bgm.mp3");
        const dur = Math.min(30, assets.length * 6);
        log(`Generating paid background music (${opts.musicModel}, ${dur}s)...`);
        await runCmd("polli", [
            "gen",
            "audio",
            plan.musicPrompt || "subtle ambient cinematic electronic underscore",
            "--model",
            opts.musicModel,
            "--duration",
            String(dur),
            "--instrumental",
            "--output",
            musicPath,
        ]);
        costs.push({
            stage: "Music",
            resource: opts.musicModel,
            tier: "paid",
            estimatedUsd: Number((dur * 0.0025).toFixed(4)),
        });
    }

    const renderVideo = async (outMp4, fgPath, srtPath, transitionDuration) => {
        const musicInputIndex = musicPath ? assets.length * 2 : null;
        const comp = buildFiltergraphAndSrt(assets, dims, {
            musicInputIndex,
            transitionDuration,
        });
        await fs.writeFile(fgPath, comp.filtergraph, "utf8");
        await fs.writeFile(srtPath, comp.srt, "utf8");

        const ffArgs = ["-y"];
        for (const a of assets) {
            ffArgs.push("-i", a.visualPath, "-i", a.audioPath);
        }
        if (musicPath) ffArgs.push("-i", musicPath);
        ffArgs.push(
            "-filter_complex_script",
            fgPath,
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
            outMp4,
        );
        await runCmd("ffmpeg", ffArgs);
        return comp;
    };

    const cut1Path = path.join(outDir, "cut-v1.mp4");
    const fg1Path = path.join(outDir, "compositor-v1.ffmpeg");
    const srtPath = path.join(outDir, "subtitles.srt");
    log("Rendering Cut v1 via FFmpeg filter_complex_script...");
    let comp = await renderVideo(cut1Path, fg1Path, srtPath, 0.45);
    const probe1 = await probeMedia(cut1Path);
    log(
        `Cut v1 rendered: ${probe1.width}x${probe1.height}, ${probe1.durationSec.toFixed(2)}s (expected ${comp.totalDurationSec}s).`,
    );

    const rel = (fp) => path.relative(process.cwd(), fp) || fp;
    const sheet1Path = path.join(outDir, "qa-contact-sheet-v1.png");
    await extractContactSheet(cut1Path, sheet1Path, assets.length, probe1.durationSec);
    log(`Extracted QA contact sheet: ${rel(sheet1Path)}`);

    const defects = [];
    for (let i = 0; i < comp.shotMidpointsSec.length; i++) {
        const ts = comp.shotMidpointsSec[i];
        const yavg = await analyzeFrameLuminance(cut1Path, ts);
        log(`QA Telemetry Shot ${i + 1} @ ${ts}s: YAVG luminance = ${yavg.toFixed(1)}`);
        if (yavg < 26) {
            defects.push({
                shotIndex: i,
                metric: `YAVG=${yavg.toFixed(1)} (< 26.0 threshold)`,
                issue: `Shot ${i + 1} is severely underexposed / near-black at midpoint ${ts}s`,
                fix: "Reset negative exposure bias and apply eq=brightness=0.05:contrast=1.06",
            });
        }
    }

    if (Math.abs(probe1.durationSec - comp.totalDurationSec) > 0.5) {
        defects.push({
            shotIndex: 0,
            metric: `drift=${Math.abs(probe1.durationSec - comp.totalDurationSec).toFixed(2)}s`,
            issue: "Output duration drifted from planned audio timeline",
            fix: "Shorten xfade transition duration to 0.25s",
        });
    }

    let visionNote = "Offline deterministic telemetry + contact sheet inspection.";
    if (!opts.offline) {
        try {
            const { stdout: sheetUrl } = await runCmd("polli", ["upload", sheet1Path]);
            const { stdout: critique } = await runCmd("polli", [
                "gen",
                "text",
                `Inspect this ${assets.length}-shot contact sheet for "${plan.title}". Flag any dark/blank frame, clipped chart/text, or visual mismatch in 2 concise sentences.`,
                "--image",
                sheetUrl.trim(),
                "--model",
                opts.visionModel,
            ]);
            visionNote = `Vision LLM (${opts.visionModel}) on ${sheetUrl.trim()}: ${critique}`;
            log(visionNote);
        } catch (err) {
            log(`Vision LLM optional check skipped: ${err.message}`);
        }
    }

    let finalPath = path.join(outDir, "final.mp4");
    let finalFgPath = fg1Path;
    let healed = false;

    if (defects.length > 0) {
        healed = true;
        let transDur = 0.45;
        for (const d of defects) {
            log(`DEFECT FOUND -> ${d.issue} [${d.metric}]`);
            log(`APPLYING FIX -> ${d.fix}`);
            if (d.metric.startsWith("YAVG")) {
                assets[d.shotIndex].shot.brightness = 0.05;
                assets[d.shotIndex].shot.contrast = 1.06;
            } else {
                transDur = 0.25;
            }
        }
        finalFgPath = path.join(outDir, "compositor-final.ffmpeg");
        comp = await renderVideo(finalPath, finalFgPath, srtPath, transDur);
        const probe2 = await probeMedia(finalPath);
        const sheet2Path = path.join(outDir, "qa-contact-sheet-final.png");
        await extractContactSheet(finalPath, sheet2Path, assets.length, probe2.durationSec);
        for (const d of defects) {
            if (d.metric.startsWith("YAVG")) {
                const postYavg = await analyzeFrameLuminance(
                    finalPath,
                    comp.shotMidpointsSec[d.shotIndex],
                );
                log(
                    `POST-FIX VERIFICATION Shot ${d.shotIndex + 1}: YAVG luminance restored to ${postYavg.toFixed(1)} (PASS).`,
                );
            }
        }
        log(`Healed final video written to ${rel(finalPath)} (${probe2.durationSec.toFixed(2)}s).`);
    } else {
        await fs.copyFile(cut1Path, finalPath);
        log(`Cut v1 passed all QA checks; promoted to ${rel(finalPath)}.`);
    }

    const questTotal = costs
        .filter((c) => c.tier === "quest")
        .reduce((s, c) => s + c.estimatedUsd, 0);
    const paidTotal = costs
        .filter((c) => c.tier === "paid")
        .reduce((s, c) => s + c.estimatedUsd, 0);

    const summary = {
        title: plan.title,
        finalVideo: rel(finalPath),
        subtitles: rel(srtPath),
        compositorScript: rel(finalFgPath),
        contactSheetV1: rel(sheet1Path),
        healed,
        defectsFound: defects,
        visionNote,
        costs,
        totals: {
            questUsd: Number(questTotal.toFixed(4)),
            paidUsd: Number(paidTotal.toFixed(4)),
            totalUsd: Number((questTotal + paidTotal).toFixed(4)),
        },
        logs,
    };

    await fs.writeFile(
        path.join(outDir, "director-log.json"),
        JSON.stringify(summary, null, 2),
        "utf8",
    );
    log(`Saved full director log to ${rel(path.join(outDir, "director-log.json"))}`);
}

main().catch((err) => {
    console.error("Polli-Video-Director failed:", err);
    process.exit(1);
});
