import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ffmpegStatic from "ffmpeg-static";
import { ROOT } from "./config";
import type { Timeline } from "./types";

declare global {
  interface Window {
    __REEL__?: Timeline;
    __reel?: { ready: boolean; error: string | null; frame?: (t: number, q?: number) => string };
  }
}

export function ffmpegPath(): string {
  const p = process.env.FFMPEG_PATH || (ffmpegStatic as unknown as string | null);
  if (!p) throw new Error("FFmpeg não encontrado: instale ffmpeg-static ou defina FFMPEG_PATH.");
  return p;
}

/**
 * Abre render/reel.html num Chrome sem janela e tira cada quadro do canvas.
 * O relógio é da página só no nome: cada quadro é desenhado no instante exato i/fps.
 */
export async function* renderFrames(timeline: Timeline, onProgress?: (i: number, total: number) => void): AsyncGenerator<Buffer> {
  const { chromium } = await import("playwright");
  const channel = process.env.BROWSER_CHANNEL || undefined;
  const browser = await chromium.launch({ channel, args: ["--disable-background-timer-throttling", "--disable-renderer-backgrounding"] });
  try {
    const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1 });
    page.on("pageerror", (err) => console.error("[reel:page]", err.message));
    await page.addInitScript((tl) => {
      window.__REEL__ = tl;
    }, timeline);
    await page.goto(pathToFileURL(path.join(ROOT, "render", "reel.html")).href, { waitUntil: "load", timeout: 60_000 });
    await page.waitForFunction(() => window.__reel?.ready || window.__reel?.error, null, { timeout: 60_000, polling: 100 });
    const error = await page.evaluate(() => window.__reel?.error);
    if (error) throw new Error(`A página de render falhou: ${error}`);

    const total = Math.round(timeline.duration * timeline.fps);
    const BATCH = 6;
    for (let i = 0; i < total; i += BATCH) {
      const times = Array.from({ length: Math.min(BATCH, total - i) }, (_, k) => (i + k) / timeline.fps);
      const frames = await page.evaluate((ts) => ts.map((t) => window.__reel!.frame!(t)), times);
      for (const f of frames) yield Buffer.from(f, "base64");
      onProgress?.(i + times.length, total);
    }
  } finally {
    await browser.close();
  }
}

/** Quadros JPEG pelo stdin + narração (+ música opcional, que abaixa quando a voz fala) → MP4 H.264/AAC para Reels. */
export async function encodeVideo(
  frames: AsyncIterable<Buffer>,
  o: { fps: number; duration: number; narration: string; music?: string | null; musicVolume: number; out: string },
) {
  const music = o.music && existsSync(o.music) ? o.music : null;
  if (o.music && !music) console.warn(`[reel] música não encontrada em ${o.music}; seguindo sem música.`);
  const args = ["-y", "-hide_banner", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(o.fps), "-c:v", "mjpeg", "-i", "pipe:0", "-i", o.narration];
  let filter: string;
  if (music) {
    const fadeOut = Math.max(0, o.duration - 1.5).toFixed(2);
    args.push("-stream_loop", "-1", "-i", music);
    filter =
      `[2:a]aresample=48000,volume=${o.musicVolume},afade=t=in:d=1,afade=t=out:st=${fadeOut}:d=1.5[m];` +
      `[1:a]aresample=48000,asplit=2[v][vs];` +
      `[m][vs]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[md];` +
      `[v][md]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[a]`;
  } else {
    filter = `[1:a]aresample=48000,loudnorm=I=-14:TP=-1.5:LRA=11[a]`;
  }
  args.push("-filter_complex", filter, "-map", "0:v", "-map", "[a]");
  args.push("-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-r", String(o.fps), "-profile:v", "high");
  args.push("-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2");
  args.push("-t", o.duration.toFixed(3), "-movflags", "+faststart", o.out);

  const proc = spawn(ffmpegPath(), args, { stdio: ["pipe", "inherit", "pipe"] });
  let stderr = "";
  proc.stderr.on("data", (d) => (stderr += d));
  const exited = once(proc, "close") as Promise<[number | null]>;
  try {
    for await (const frame of frames) {
      if (!proc.stdin.write(frame)) await once(proc.stdin, "drain");
    }
  } finally {
    proc.stdin.end();
  }
  const [code] = await exited;
  if (code !== 0) throw new Error(`FFmpeg terminou com código ${code}: ${stderr.trim().slice(-1500)}`);
}

/** Extrai um quadro do vídeo como JPEG (capa, conferência). */
export async function extractFrame(video: string, at: number, out: string) {
  const proc = spawn(ffmpegPath(), ["-y", "-hide_banner", "-loglevel", "error", "-ss", at.toFixed(2), "-i", video, "-frames:v", "1", "-q:v", "3", out]);
  let stderr = "";
  proc.stderr.on("data", (d) => (stderr += d));
  const [code] = (await once(proc, "close")) as [number | null];
  if (code !== 0) throw new Error(`FFmpeg (quadro) terminou com código ${code}: ${stderr.trim()}`);
}
