/**
 * Gera o Reel a partir de um brief (JSON com título, valor e descrição tirados da notícia).
 *
 *   npm run video -- briefs/minha-noticia.json
 *   npm run video -- briefs/minha-noticia.json --juros=1.3e12 --silent --out=output/teste
 *
 * Saída em output/<slug>/: video.mp4, capa.jpg, caption.txt, legenda.srt, narracao.wav,
 * roteiro.json, timeline.json e quadros de conferência em check/.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadConfig, parseNumber, ROOT, slugify, validateBrief } from "./config";
import { fetchLogo } from "./logo";
import { encodeVideo, extractFrame, renderFrames } from "./render";
import { buildCaption, buildScript } from "./script";
import { buildNarrationWav, buildTimeline, toSrt } from "./timeline";
import { createSpeechProvider, SAMPLE_RATE } from "./tts";

function parseArgs(argv: string[]) {
  const flags: Record<string, string | true> = {};
  const positional: string[] = [];
  for (const a of argv) {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    if (m) flags[m[1]] = m[2] ?? true;
    else positional.push(a);
  }
  return { flags, positional };
}

async function main() {
  const { flags, positional } = parseArgs(process.argv.slice(2));
  if (!positional[0]) {
    console.error("Uso: npm run video -- <brief.json> [--juros=1.205e12] [--voz=pt-BR-AntonioNeural] [--silent] [--out=pasta] [--script-only]");
    process.exit(1);
  }
  const brief = validateBrief(JSON.parse(await readFile(path.resolve(positional[0]), "utf8")));
  const cfg = loadConfig({
    juros: typeof flags.juros === "string" ? parseNumber(flags.juros) : undefined,
    voz: typeof flags.voz === "string" ? flags.voz : undefined,
  });
  const slug = brief.slug || slugify(brief.titulo);
  const folder = path.resolve(typeof flags.out === "string" ? flags.out : path.join(ROOT, "output", slug));
  await mkdir(path.join(folder, "check"), { recursive: true });
  const t0 = Date.now();

  const script = buildScript(brief, cfg);
  await writeFile(path.join(folder, "roteiro.json"), JSON.stringify(script, null, 2));
  if (flags["script-only"]) {
    for (const s of script) console.log(`[${s.id}]\n  tela: ${s.display}\n  voz:  ${s.spoken}`);
    return;
  }

  const speech = createSpeechProvider({
    provider: flags.silent ? "silent" : "azure",
    voice: cfg.voz.nome,
    rate: cfg.voz.velocidade,
    cacheDir: path.join(ROOT, "output", ".tts-cache"),
  });
  const clips = [];
  for (const s of script) clips.push(await speech.synthesize(s.spoken));
  const logo = await fetchLogo(brief.url, brief.logo);
  if (!logo) console.warn("[reel] logo do veículo não encontrado; a abertura sai só com o nome.");
  const timeline = buildTimeline(script, clips, brief, cfg, logo);
  console.log(`[reel] ${script.length} cenas, ${timeline.duration.toFixed(1)} s, voz ${speech.name} (${cfg.voz.nome}), juros ${cfg.juros.valor.toExponential(4)}`);

  const narration = path.join(folder, "narracao.wav");
  const video = path.join(folder, "video.mp4");
  await Promise.all([
    writeFile(narration, buildNarrationWav(timeline, clips, SAMPLE_RATE)),
    writeFile(path.join(folder, "timeline.json"), JSON.stringify(timeline, null, 2)),
    writeFile(path.join(folder, "legenda.srt"), toSrt(timeline, clips)),
    writeFile(path.join(folder, "caption.txt"), buildCaption(brief, cfg)),
    writeFile(path.join(folder, "brief.json"), JSON.stringify(brief, null, 2)),
  ]);

  let last = 0;
  const frames = renderFrames(timeline, (i, total) => {
    if (i === total || Date.now() - last > 5000) {
      last = Date.now();
      console.log(`[reel] quadro ${i}/${total} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
  });
  const music = cfg.musica.arquivo ? path.resolve(ROOT, cfg.musica.arquivo) : null;
  await encodeVideo(frames, { fps: timeline.fps, duration: timeline.duration, narration, music, musicVolume: cfg.musica.volume, out: video });

  // Capa: o título com o valor já na tela. Conferência: um quadro no meio de cada cena + o final.
  const titulo = timeline.scenes[0];
  await extractFrame(video, titulo.start + titulo.duration * 0.7, path.join(folder, "capa.jpg"));
  for (const s of timeline.scenes) await extractFrame(video, s.id === "final" ? s.start + s.duration - 0.2 : s.id === "cta" ? timeline.duration - 0.1 : s.start + s.duration * 0.6, path.join(folder, "check", `${s.id}.jpg`));

  console.log(`[reel] pronto em ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  console.log(JSON.stringify({ pasta: folder, video, capa: path.join(folder, "capa.jpg"), caption: path.join(folder, "caption.txt"), duracao: timeline.duration }, null, 2));
}

main().catch((e) => {
  console.error(`[reel] erro: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
