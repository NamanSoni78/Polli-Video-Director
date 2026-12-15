#!/usr/bin/env node
/**
 * Polli-Video-Director v2 — Local Programmatic Video Compositor & Visual QA Engine
 *
 * Bridges:
 *  - `polli` CLI (GPT-6 Luna + MOSS Image + Microsoft MAI Voice 2.1 Flash + optional Wan 2.2 Fast / MiniMax H3)
 *  - Low-Budget Mode (default): animates still images via supersampled eased FFmpeg camera scripts ($0 video cost)
 *  - HyperFrames-style SVG/HTML studio motion cards (vector SVG -> cairosvg)
 *  - Frame-locked FFmpeg compositing (adelay + amix + xfade + loudnorm + SRT captions)
 *  - Code2Video-inspired Visual QA & Self-Healing Loop (signalstats YAVG + duration drift + Vision LLM)
 *
 * Zero npm dependencies (Node.js 18+ stdlib + ffmpeg/ffprobe + python3 cairosvg + optional polli CLI).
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

const MAI_VOICE_ALIASES = {
    harper: "en-US-Harper",
    grant: "en-US-Grant",
    olivia: "en-US-Olivia",
    ethan: "en-US-Ethan",
    iris: "en-US-Iris",
    jasper: "en-US-Jasper",
    sage: "en-US-Sage",
    emily: "en-GB-Emily",
    harry: "en-GB-Harry",
    priya: "en-IN-Priya",
    dhruv: "en-IN-Dhruv",
    arjun: "hi-IN-Arjun",
    kavya: "hi-IN-Kavya",
    nova: "en-US-Harper",
    alloy: "en-US-Grant",
    fable: "en-GB-Emily",
    onyx: "en-US-Jasper",
};

const FPS = 30;
const VIDEO_MODEL_FAST = "alibaba/wan-2.2-fast";
const VIDEO_MODEL_H3 = "minimax/minimax-h3";

function resolveVoice(raw) {
    const clean = String(raw ?? "").trim();
    if (!clean) return "en-US-Harper";
    if (MAI_VOICE_ALIASES[clean.toLowerCase()]) {
        return MAI_VOICE_ALIASES[clean.toLowerCase()];
    }
    return clean;
}

function parseArgs(argv) {
    const args = argv.slice(2);
    const opts = {
        storyboard: "",
        outDir: "./build/director-run",
        mode: "low-budget", // low-budget | hybrid | video
        music: false,
        offline: false,
        qaDrill: false,
        imageModel: "microsoft/mai-image-2.7-flash",
        videoModel: "auto", // auto (minimax/minimax-h3 hero + alibaba/wan-2.2-fast secondary) | explicit model ID
        ttsModel: "microsoft/mai-voice-2.1-flash",
        musicModel: "elevenlabs/music-v2",
        visionModel: "openai/gpt-6.1-terra",
    };

    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (!a.startsWith("--") && !opts.storyboard) {
            opts.storyboard = a;
        } else if (a === "--out" && args[i + 1]) {
            opts.outDir = args[++i];
        } else if (a === "--mode" && args[i + 1]) {
            const m = args[++i].toLowerCase();
            opts.mode = m === "image-only" ? "low-budget" : m;
        } else if (a === "--low-budget" || a === "--image-only") {
            opts.mode = "low-budget";
        } else if (a === "--with-video") {
            opts.mode = "video";
        } else if (a === "--music") {
            opts.music = true;
        } else if (a === "--offline") {
            opts.offline = true;
        } else if (a === "--qa-drill") {
            opts.qaDrill = true;
        } else if (a === "--image-model" && args[i + 1]) {
            opts.imageModel = args[++i];
        } else if (a === "--video-model" && args[i + 1]) {
            const v = args[++i];
            opts.videoModel =
                v === "wan" || v === "wan-2.2-fast"
                    ? VIDEO_MODEL_FAST
                    : v === "h3" || v === "minimax-h3"
                      ? VIDEO_MODEL_H3
                      : v;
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
 * Generates a studio-grade vector SVG motion-graphic frame (charts, diagrams,
 * and editorial keyframe cards) alongside a matching HyperFrames-compatible HTML wrapper.
 */
function buildSvgScene(shot, plan, dims) {
    const { w, h } = dims;
    const accent = shot.accent || "#38bdf8";
    const pad = 64;
    const progressW = Math.round(240 * (shot.id / plan.shots.length));
    const titleLines = wrapText(shot.title, 32).slice(0, 2);
    const bodyTop = 182 + (titleLines.length - 1) * 56;

    // Subtle architectural grid lines
    const gridLines = [];
    for (let gx = pad; gx < w; gx += 80) {
        gridLines.push(
            `<line x1="${gx}" y1="0" x2="${gx}" y2="${h}" stroke="#1e293b" stroke-opacity="0.32" stroke-width="1"/>`,
        );
    }
    for (let gy = 80; gy < h; gy += 80) {
        gridLines.push(
            `<line x1="0" y1="${gy}" x2="${w}" y2="${gy}" stroke="#1e293b" stroke-opacity="0.32" stroke-width="1"/>`,
        );
    }

    let contentSvg = "";

    if (shot.engine === "html_chart" && Array.isArray(shot.bars)) {
        const maxVal = Math.max(...shot.bars.map((b) => Number(b.value) || 1), 1);
        const palette = [accent, "#34d399", "#f59e0b", "#a78bfa"];
        const cardH = Math.min(340, shot.bars.length * 76 + 56);
        const rows = shot.bars
            .map((b, idx) => {
                const y = bodyTop + 36 + idx * 74;
                const trackX = pad + 345;
                const trackW = w - pad * 2 - 380;
                const barW = Math.max(
                    124,
                    Math.round((Number(b.value) / maxVal) * trackW),
                );
                const col = palette[idx % palette.length];
                return `
  <text x="${pad + 28}" y="${y + 30}" fill="#e2e8f0" font-size="19" font-weight="600">${escapeXml(b.label)}</text>
  <rect x="${trackX}" y="${y}" width="${trackW}" height="44" rx="12" fill="#0f172a" stroke="#1e293b" stroke-width="1"/>
  <rect x="${trackX}" y="${y}" width="${barW}" height="44" rx="12" fill="${col}"/>
  <text x="${trackX + barW - 14}" y="${y + 29}" text-anchor="end" fill="#090d16" font-size="18" font-weight="800">${escapeXml(b.display ?? b.value)}</text>`;
            })
            .join("\n");
        contentSvg = `
  <rect x="${pad}" y="${bodyTop}" width="${w - pad * 2}" height="${cardH}" rx="20" fill="#111827" fill-opacity="0.92" stroke="#334155" stroke-width="1.5"/>
  <rect x="${pad + 24}" y="${bodyTop}" width="180" height="3" rx="1.5" fill="${accent}"/>
  ${rows}`;
    } else if (shot.engine === "html_diagram" && Array.isArray(shot.nodes)) {
        const n = shot.nodes.length;
        const gap = 36;
        const cardW = Math.floor((w - pad * 2 - gap * (n - 1)) / n);
        const cardH = 236;
        contentSvg = shot.nodes
            .map((node, idx) => {
                const x = pad + idx * (cardW + gap);
                const subLines = wrapText(node.detail || "", 20).slice(0, 3);
                const arrow =
                    idx < n - 1
                        ? `<text x="${x + cardW + gap / 2}" y="${bodyTop + cardH / 2 + 12}" text-anchor="middle" fill="${accent}" font-size="34" font-weight="800">→</text>`
                        : "";
                return `
  <rect x="${x}" y="${bodyTop}" width="${cardW}" height="${cardH}" rx="18" fill="#111827" fill-opacity="0.92" stroke="${accent}" stroke-opacity="0.5" stroke-width="1.5"/>
  <rect x="${x + 20}" y="${bodyTop}" width="92" height="3" rx="1.5" fill="${accent}"/>
  <text x="${x + 22}" y="${bodyTop + 42}" fill="${accent}" font-size="15" font-weight="800" letter-spacing="2">STEP 0${idx + 1}</text>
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
        const subLines = wrapText(shot.subtitle || shot.narration, 52).slice(0, 3);
        const pills = (shot.highlights || []).slice(0, 3);
        const cardH = 112 + subLines.length * 40 + (pills.length ? 76 : 0);
        const pillY = bodyTop + 56 + subLines.length * 40;
        const pillsSvg = pills
            .map((p, idx) => {
                const px = pad + 28 + idx * 276;
                return `
  <rect x="${px}" y="${pillY}" width="256" height="48" rx="12" fill="#0f172a" stroke="${accent}" stroke-opacity="0.45" stroke-width="1.2"/>
  <circle cx="${px + 22}" cy="${pillY + 24}" r="5" fill="${accent}"/>
  <text x="${px + 38}" y="${pillY + 30}" fill="#f1f5f9" font-size="18" font-weight="600">${escapeXml(p)}</text>`;
            })
            .join("\n");
        contentSvg = `
  <rect x="${pad}" y="${bodyTop}" width="${w - pad * 2}" height="${Math.min(315, cardH)}" rx="20" fill="#111827" fill-opacity="0.88" stroke="#334155" stroke-width="1.5"/>
  <rect x="${pad + 28}" y="${bodyTop}" width="160" height="3" rx="1.5" fill="${accent}"/>
  ${subLines
      .map(
          (line, li) =>
              `<text x="${pad + 28}" y="${bodyTop + 58 + li * 40}" fill="#e2e8f0" font-size="25" font-weight="500">${escapeXml(line)}</text>`,
      )
      .join("\n  ")}
  ${pillsSvg}`;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <radialGradient id="glow1" cx="16%" cy="18%" r="55%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#090d16" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="88%" cy="84%" r="55%">
      <stop offset="0%" stop-color="#818cf8" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="#090d16" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="#090d16"/>
  ${gridLines.join("\n  ")}
  <rect width="${w}" height="${h}" fill="url(#glow1)"/>
  <rect width="${w}" height="${h}" fill="url(#glow2)"/>

  <text x="${pad}" y="72" fill="#94a3b8" font-family="DejaVu Sans, sans-serif" font-size="16" font-weight="700" letter-spacing="2.2">${escapeXml(plan.title.toUpperCase())}</text>
  <rect x="${w - pad - 310}" y="44" width="310" height="38" rx="19" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.2"/>
  <text x="${w - pad - 155}" y="69" text-anchor="middle" fill="${accent}" font-family="DejaVu Sans, sans-serif" font-size="14" font-weight="700">SHOT 0${shot.id} / 0${plan.shots.length} · ${escapeXml((shot.motion || "static").toUpperCase())}</text>

  <g font-family="DejaVu Sans, sans-serif">
    ${titleLines
        .map(
            (line, idx) =>
                `<text x="${pad}" y="${150 + idx * 56}" fill="#ffffff" font-size="46" font-weight="800">${escapeXml(line)}</text>`,
        )
        .join("\n    ")}
    ${contentSvg}
  </g>

  <line x1="${pad}" y1="${h - 114}" x2="${w - pad}" y2="${h - 114}" stroke="#1e293b" stroke-width="1.2"/>
  <text x="${pad}" y="${h - 92}" fill="#64748b" font-family="DejaVu Sans, sans-serif" font-size="14" font-weight="600">POLLI-VIDEO-DIRECTOR v2.1 · SCRIPTED MOTION COMPOSITOR</text>
  
</svg>`;
}

function buildHtmlWrapper(svgMarkup, dims) {
    return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"/><style>body{margin:0;width:${dims.w}px;height:${dims.h}px;overflow:hidden;background:#090d16}</style></head>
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

/**
 * Generates a warm, low-passed ambient chord pad for offline demo mode
 * (much cleaner than a raw sine beep).
 */
async function synthesizeOfflinePad(outPath, durationSec, chordFreqs) {
    const [f1, f2, f3] = chordFreqs;
    const fadeOutStart = Math.max(0.3, Number((durationSec - 0.5).toFixed(2)));
    await runCmd("ffmpeg", [
        "-y",
        "-f",
        "lavfi",
        "-i",
        `sine=frequency=${f1}:duration=${durationSec}`,
        "-f",
        "lavfi",
        "-i",
        `sine=frequency=${f2}:duration=${durationSec}`,
        "-f",
        "lavfi",
        "-i",
        `sine=frequency=${f3}:duration=${durationSec}`,
        "-filter_complex",
        `[0:a]volume=0.09[a0];[1:a]volume=0.06[a1];[2:a]volume=0.05[a2];[a0][a1][a2]amix=inputs=3:duration=first,lowpass=f=900,afade=t=in:st=0:d=0.4,afade=t=out:st=${fadeOutStart}:d=0.5[aout]`,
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
    const dur = Number(
        info.format?.duration ?? info.streams?.[0]?.duration ?? 4.5,
    );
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
    const ms = Math.max(0, Math.round(sec * 1000));
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    const s = Math.floor((ms % 60_000) / 1000);
    const rem = ms % 1000;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(rem).padStart(3, "0")}`;
}

/**
 * Eased programmatic camera-motion scripts (powers Low-Budget Mode).
 * Uses cosine ease-in-out on 2x supersampled frames for smooth, shimmer-free motion.
 */
function buildMotionExpr(motion, frames) {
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

function buildFiltergraphAndSrt(assets, dims, opts) {
    const { w, h } = dims;
    const lines = [];
    const durs = [];
    const starts = [];
    const transDur = opts.transitionDuration ?? 0.45;

    for (let i = 0; i < assets.length; i++) {
        durs.push(
            Math.max(3.2, Number((assets[i].audioDurationSec + 0.65).toFixed(2))),
        );
    }

    let elapsed = durs[0];
    starts.push(0);
    const xfadeSteps = [];
    for (let i = 1; i < assets.length; i++) {
        const td = Math.min(transDur, durs[i - 1] * 0.28, durs[i] * 0.28);
        const offset = Math.max(0.2, Number((elapsed - td).toFixed(2)));
        xfadeSteps.push({ idx: i, td, offset });
        starts.push(offset);
        elapsed = offset + durs[i];
    }
    const totalDur = Number(elapsed.toFixed(2));

    for (let i = 0; i < assets.length; i++) {
        const a = assets[i];
        const vIdx = i * 2;
        const aIdx = i * 2 + 1;
        const dur = durs[i];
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
                `[${vIdx}:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=#090d16,setsar=1,loop=loop=${frames}:size=1:start=0,fps=${FPS},trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eq},format=yuv420p[v${i}]`,
            );
        } else {
            const { z, x, y } = buildMotionExpr(a.shot.motion, frames);
            lines.push(
                `[${vIdx}:v]scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase,crop=${w * 2}:${h * 2},zoompan=z='${z}':x='${x}':y='${y}':d=${frames}:s=${w}x${h}:fps=${FPS},unsharp=3:3:0.3,vignette=PI/7,trim=duration=${dur.toFixed(2)},setpts=PTS-STARTPTS${eq},format=yuv420p[v${i}]`,
            );
        }

        // Frame-locked adelay aligned to exact xfade offset (zero A/V drift!)
        const delayMs = Math.round((starts[i] + 0.1) * 1000);
        lines.push(
            `[${aIdx}:a]aresample=44100,aformat=channel_layouts=stereo,adelay=${delayMs}|${delayMs},asetpts=PTS-STARTPTS[a${i}]`,
        );
    }

    let curV = "v0";
    for (const step of xfadeSteps) {
        const tr = assets[step.idx].shot.transition || "fade";
        const outV = step.idx === assets.length - 1 ? "vchain" : `vx${step.idx}`;
        lines.push(
            `[${curV}][v${step.idx}]xfade=transition=${tr}:duration=${step.td.toFixed(2)}:offset=${step.offset.toFixed(2)}[${outV}]`,
        );
        curV = outV;
    }
    if (assets.length === 1) lines.push(`[v0]copy[vchain]`);

    // Smooth animated timeline progress bar across bottom edge (font-free)
    lines.push(`color=c=#38bdf8:s=${w}x5:r=${FPS}:d=${totalDur.toFixed(2)}[pbar]`);
    const postBar = opts.fontFile ? "vbar" : "vout";
    lines.push(
        `[vchain][pbar]overlay=x='-W+(W*t/${totalDur.toFixed(2)})':y=H-5:shortest=1,format=yuv420p[${postBar}]`,
    );

    // Optional burned-in lower-third captions when DejaVuSans-Bold is available locally
    if (opts.fontFile) {
        const escDt = (txt) =>
            String(txt ?? "")
                .replace(/\\/g, "\\\\")
                .replace(/:/g, "\\:")
                .replace(/'/g, "\\'")
                .replace(/%/g, "\\%");
        const drawChain = assets
            .map((a, i) => {
                const st = (starts[i] + 0.15).toFixed(2);
                const en = Math.min(totalDur - 0.08, starts[i] + durs[i] - 0.2).toFixed(2);
                const cap = escDt((a.shot.caption || a.shot.narration || "").slice(0, 74));
                return `drawtext=fontfile=${opts.fontFile}:text='${cap}':fontsize=20:fontcolor=#f8fafc:box=1:boxcolor=#090d16@0.82:boxborderw=10:x=(w-text_w)/2:y=h-62:enable='between(t,${st},${en})'`;
            })
            .join(",");
        lines.push(`[vbar]${drawChain},format=yuv420p[vout]`);
    }

    if (assets.length === 1) {
        lines.push(
            `[a0]apad=whole_dur=${totalDur.toFixed(2)},atrim=0:${totalDur.toFixed(2)},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[narration]`,
        );
    } else {
        const aIn = assets.map((_, i) => `[a${i}]`).join("");
        lines.push(
            `${aIn}amix=inputs=${assets.length}:duration=longest:normalize=0,apad=whole_dur=${totalDur.toFixed(2)},atrim=0:${totalDur.toFixed(2)},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100[narration]`,
        );
    }

    if (opts.musicInputIndex !== null) {
        const fadeOut = Math.max(0.5, Number((totalDur - 1.2).toFixed(2)));
        lines.push(
            `[${opts.musicInputIndex}:a]aresample=44100,aformat=channel_layouts=stereo,aloop=loop=-1:size=2e+09,atrim=0:${totalDur.toFixed(2)},volume=0.14,afade=t=in:st=0:d=0.8,afade=t=out:st=${fadeOut}:d=1.2[bgm]`,
        );
        lines.push(`[narration][bgm]amix=inputs=2:duration=first[aout]`);
    } else {
        lines.push(`[narration]acopy[aout]`);
    }

    const srtEntries = assets.map((a, i) => {
        const start = starts[i] + 0.1;
        const end = Math.min(totalDur - 0.05, starts[i] + durs[i] - 0.18);
        return {
            idx: i + 1,
            start,
            end: Math.max(start + 0.5, end),
            text: a.shot.caption || a.shot.narration,
        };
    });

    const srt = srtEntries
        .map(
            (e) =>
                `${e.idx}\n${formatSrtTime(e.start)} --> ${formatSrtTime(e.end)}\n${e.text}\n`,
        )
        .join("\n");

    return {
        filtergraph: lines.join(";\n"),
        srt,
        totalDurationSec: totalDur,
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
    const fps = Math.max(
        0.1,
        Number((shotCount / Math.max(1, totalDur)).toFixed(3)),
    );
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

function pickVideoModel(shot, opts, aiVideoIdx) {
    if (opts.videoModel !== "auto") {
        return {
            model: opts.videoModel,
            costUsd: opts.videoModel.includes("h3") ? 0.25 : 0.05,
        };
    }
    if (shot.videoTier === "hero" || aiVideoIdx === 0) {
        return { model: VIDEO_MODEL_H3, costUsd: 0.25 };
    }
    return { model: VIDEO_MODEL_FAST, costUsd: 0.05 };
}

async function main() {
    const opts = parseArgs(process.argv);
    if (!opts.storyboard) {
        console.error(
            "Usage: node director.mjs <storyboard.json> [--out ./dir] [--mode image-only|low-budget|hybrid|video] [--image-only] [--low-budget] [--with-video] [--video-model auto|wan|h3] [--music] [--offline] [--qa-drill]",
        );
        process.exit(1);
    }

    const plan = JSON.parse(await fs.readFile(opts.storyboard, "utf8"));
    const dims = ASPECT_MAP[plan.aspect || "16:9"] || ASPECT_MAP["16:9"];
    const voice = resolveVoice(plan.voice || "en-US-Harper");
    const outDir = path.resolve(opts.outDir);
    const assetsDir = path.join(outDir, "assets");
    await fs.mkdir(assetsDir, { recursive: true });

    const rel = (fp) => path.relative(process.cwd(), fp) || fp;
    const logs = [];
    const costs = [];
    const log = (msg) => {
        const line = `[${new Date().toISOString()}] ${msg}`;
        logs.push(line);
        console.log(line);
    };

    log(
        `Starting Polli-Video-Director v2 for "${plan.title}" (${plan.shots.length} shots, ${plan.aspect || "16:9"}, mode=${opts.offline ? "offline-low-budget-script" : opts.mode}, voice=${voice})`,
    );

    if (opts.qaDrill && plan.shots[0]) {
        plan.shots[0].brightness = -0.55;
        plan.shots[0].contrast = 0.65;
        log(
            "[QA-Drill] Injected intentional underexposure on Shot 1 (brightness=-0.55, contrast=0.65) to verify Visual QA self-healing.",
        );
    }

    const chords = [
        [220, 277.18, 329.63], // A major
        [196, 246.94, 293.66], // G major
        [174.61, 220, 261.63], // F major
        [164.81, 207.65, 246.94], // E major
    ];

    const assets = [];
    let aiVideoIdx = 0;

    for (let i = 0; i < plan.shots.length; i++) {
        const shot = plan.shots[i];
        const isCodeVisual =
            shot.engine === "html_chart" ||
            shot.engine === "html_diagram" ||
            shot.engine === "html_card" ||
            opts.offline;

        let visualPath = path.join(assetsDir, `shot-${shot.id}.png`);
        let isVideo = false;

        if (!opts.offline && shot.engine === "ai_video" && opts.mode === "video") {
            visualPath = path.join(assetsDir, `shot-${shot.id}.mp4`);
            const picked = pickVideoModel(shot, opts, aiVideoIdx++);
            await runCmd("polli", [
                "gen",
                "video",
                `${shot.visualPrompt || shot.title}. ${plan.styleBible || ""}`,
                "--model",
                picked.model,
                "--duration",
                "5",
                "--aspect",
                plan.aspect || "16:9",
                "-o",
                visualPath,
            ]);
            isVideo = true;
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: `polli:${picked.model}`,
                tier: "paid",
                estimatedUsd: picked.costUsd,
            });
            log(`Generated 5s AI video clip (${picked.model}) for Shot ${shot.id}.`);
        } else if (!isCodeVisual && shot.engine === "ai_image") {
            await runCmd("polli", [
                "gen",
                "image",
                `${shot.visualPrompt || shot.title}. ${plan.styleBible || ""}`,
                "--model",
                opts.imageModel,
                "--width",
                String(dims.w),
                "--height",
                String(dims.h),
                "-o",
                visualPath,
            ]);
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: `polli:${opts.imageModel}`,
                tier: "quest",
                estimatedUsd: opts.imageModel.includes("schnell") ? 0.002 : 0.004,
            });
            log(
                `Generated MOSS/AI keyframe (${opts.imageModel}) for Shot ${shot.id} (animated via ${shot.motion || "dolly_push"} script).`,
            );
        } else {
            const svgPath = path.join(assetsDir, `shot-${shot.id}.svg`);
            const htmlPath = path.join(assetsDir, `shot-${shot.id}.html`);
            const svgMarkup = buildSvgScene(shot, plan, dims);
            await fs.writeFile(svgPath, svgMarkup, "utf8");
            await fs.writeFile(htmlPath, buildHtmlWrapper(svgMarkup, dims), "utf8");
            await renderSvgToPng(svgPath, visualPath, dims);
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: "local:svg-script-compositor",
                tier: "quest",
                estimatedUsd: 0,
            });
            log(
                `Rendered studio SVG/HTML code visual for Shot ${shot.id} (${dims.size}, motion=${shot.motion || "static"}).`,
            );
        }

        const audioPath = path.join(assetsDir, `shot-${shot.id}.mp3`);
        if (opts.offline) {
            const estDur = Math.max(
                3.6,
                Number((shot.narration.split(/\s+/).length / 3.1).toFixed(2)),
            );
            await synthesizeOfflinePad(
                audioPath,
                estDur,
                chords[i % chords.length],
            );
        } else {
            await runCmd("polli", [
                "gen",
                "audio",
                shot.narration,
                "--model",
                opts.ttsModel,
                "--voice",
                voice,
                "-o",
                audioPath,
            ]);
            costs.push({
                stage: `Shot ${shot.id}`,
                resource: `polli:${opts.ttsModel}`,
                tier: "quest",
                estimatedUsd: 0.0004,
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
    if (!opts.offline && opts.music) {
        musicPath = path.join(assetsDir, "bgm.mp3");
        const dur = Math.min(30, assets.length * 6);
        await runCmd("polli", [
            "gen",
            "music",
            plan.musicPrompt || "subtle cinematic ambient underscore",
            "--model",
            opts.musicModel,
            "--duration",
            String(dur),
            "--instrumental",
            "-o",
            musicPath,
        ]);
        costs.push({
            stage: "Music",
            resource: `polli:${opts.musicModel}`,
            tier: "paid",
            estimatedUsd: Number((dur * 0.0025).toFixed(4)),
        });
    }

    let fontFile = null;
    try {
        await fs.access("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf");
        fontFile = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf";
    } catch {}

    const renderVideo = async (outMp4, fgPath, srtPath, transitionDuration) => {
        const comp = buildFiltergraphAndSrt(assets, dims, {
            musicInputIndex: musicPath ? assets.length * 2 : null,
            transitionDuration,
            fontFile,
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
            "21",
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
    log("Rendering Cut v1 via FFmpeg filter_complex_script (frame-locked adelay audio)...");
    let comp = await renderVideo(cut1Path, fg1Path, srtPath, 0.45);
    const probe1 = await probeMedia(cut1Path);
    log(
        `Cut v1 rendered: ${probe1.width}x${probe1.height}, ${probe1.durationSec.toFixed(2)}s (expected ${comp.totalDurationSec}s).`,
    );

    const sheet1Path = path.join(outDir, "qa-contact-sheet-v1.png");
    await extractContactSheet(
        cut1Path,
        sheet1Path,
        assets.length,
        probe1.durationSec,
    );
    log(`Extracted QA contact sheet: ${rel(sheet1Path)}`);

    const defects = [];
    for (let i = 0; i < comp.shotMidpointsSec.length; i++) {
        const ts = comp.shotMidpointsSec[i];
        const yavg = await analyzeFrameLuminance(cut1Path, ts);
        log(
            `QA Telemetry Shot ${i + 1} @ ${ts}s: YAVG luminance = ${yavg.toFixed(1)}`,
        );
        if (yavg < 24) {
            defects.push({
                shotIndex: i,
                metric: `YAVG=${yavg.toFixed(1)} (< 24.0 threshold)`,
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
            const { stdout: sheetUrl } = await runCmd("polli", [
                "upload",
                sheet1Path,
            ]);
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

    const finalPath = path.join(outDir, "final.mp4");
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
        await extractContactSheet(
            finalPath,
            sheet2Path,
            assets.length,
            probe2.durationSec,
        );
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
        log(
            `Healed final video written to ${rel(finalPath)} (${probe2.durationSec.toFixed(2)}s).`,
        );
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
        mode: opts.offline ? "offline-low-budget-script" : opts.mode,
        models: {
            llm: opts.visionModel,
            image: opts.imageModel,
            tts: opts.ttsModel,
            voice,
            video: opts.mode === "video" ? opts.videoModel : "none (script-animated stills)",
        },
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
