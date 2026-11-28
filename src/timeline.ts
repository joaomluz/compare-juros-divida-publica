import { integer, moneyFull, moneyShort } from "./format";
import type { Brief, Config, ScriptScene, SpeechClip, Timeline, TimelineScene } from "./types";

/** Respiro antes e depois de cada fala (s). */
const LEAD = 0.3;
const TAIL = 0.45;
/** Os quadrados vermelhos crescem por pelo menos este tempo (s), do início da cena "escala" até o final. */
const GROW_MIN = 12;
/** Quadro final parado depois da última fala (s). */
const HOLD = 1.2;
/** O crescimento começa este tempo depois do início da cena "escala" (igual à página). */
export const GROW_OFFSET = 0.8;

/** Junta o roteiro com as falas: horário de cada cena e de cada fala. */
export function buildTimeline(script: ScriptScene[], clips: SpeechClip[], brief: Brief, cfg: Config, logo: string | null = null): Timeline {
  const durations = script.map((s, i) => Math.max(s.minDuration, LEAD + clips[i].duration + TAIL));

  // O bloco vermelho precisa de tempo para crescer: se as falas do meio forem curtas, a última cena antes do final se estica.
  const iEscala = script.findIndex((s) => s.id === "escala");
  const iFinal = script.findIndex((s) => s.id === "final");
  const grow = durations.slice(iEscala, iFinal).reduce((a, b) => a + b, 0) - GROW_OFFSET;
  if (grow < GROW_MIN) durations[iFinal - 1] += GROW_MIN - grow;
  durations[durations.length - 1] += HOLD;

  let t = 0;
  const scenes: TimelineScene[] = script.map((s, i) => {
    const scene = { ...s, start: t, duration: durations[i], speechStart: t + LEAD, speechDuration: clips[i].duration };
    t += durations[i];
    return scene;
  });
  const fps = cfg.video.fps;
  const N = Math.floor(cfg.juros.valor / brief.valor);
  return {
    width: cfg.video.largura,
    height: cfg.video.altura,
    fps,
    duration: Math.ceil(t * fps) / fps,
    scenes,
    data: {
      titulo: brief.titulo,
      item: brief.item,
      fonte: brief.fonte,
      data: brief.data ? brief.data.split("-").reverse().join("/") : "",
      periodo: cfg.juros.periodo,
      jurosFonte: cfg.juros.fonte,
      valor: brief.valor,
      juros: cfg.juros.valor,
      valorCurto: moneyShort(brief.valor),
      valorCheio: moneyFull(brief.valor),
      jurosCurto: moneyShort(cfg.juros.valor),
      vezes: integer(N),
      logo,
      ctaTexto: cfg.cta.texto,
      instagram: cfg.cta.instagram,
    },
  };
}

/** WAV PCM 16 bits mono. */
export function wavHeader(dataBytes: number, sampleRate: number) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + dataBytes, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sampleRate, 24);
  h.writeUInt32LE(sampleRate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(dataBytes, 40);
  return h;
}

/** Faixa de narração do tamanho do vídeo, com cada fala no início da sua cena. */
export function buildNarrationWav(timeline: Timeline, clips: SpeechClip[], sampleRate: number): Buffer {
  const pcm = Buffer.alloc(Math.ceil(timeline.duration * sampleRate) * 2);
  timeline.scenes.forEach((scene, i) => {
    const clip = clips[i];
    if (!clip.duration) return;
    const offset = Math.round(scene.speechStart * sampleRate) * 2;
    clip.pcm.copy(pcm, offset, 0, Math.min(clip.pcm.length, pcm.length - offset));
  });
  return Buffer.concat([wavHeader(pcm.length, sampleRate), pcm]);
}

/** Legenda .srt: cada fala dividida em blocos de até ~7 palavras, no ritmo da voz. */
export function toSrt(timeline: Timeline, clips: SpeechClip[]): string {
  const ts = (s: number) => {
    const ms = Math.max(0, Math.round(s * 1000));
    const p = (n: number, w = 2) => String(n).padStart(w, "0");
    return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
  };
  const cues: Array<[number, number, string]> = [];
  timeline.scenes.forEach((scene, i) => {
    const words = clips[i].words;
    if (!words?.length) return;
    for (let k = 0; k < words.length; k += 7) {
      const chunk = words.slice(k, k + 7);
      cues.push([scene.speechStart + chunk[0].start, scene.speechStart + chunk[chunk.length - 1].end, chunk.map((w) => w.text).join(" ")]);
    }
  });
  return cues.map(([a, b, text], i) => `${i + 1}\n${ts(a)} --> ${ts(b)}\n${text}\n`).join("\n");
}
