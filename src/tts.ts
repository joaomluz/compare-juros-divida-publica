/**
 * Narração com Azure Neural TTS — mesma abordagem de as-flores-de-jesus/src/lib/cinematic/tts.ts:
 * PCM 24 kHz mono + horário de cada palavra, com cache em disco para não pagar a mesma frase duas vezes.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { SpeechClip, WordTiming } from "./types";

export const SAMPLE_RATE = 24_000;

export interface SpeechProvider {
  readonly name: string;
  synthesize(text: string): Promise<SpeechClip>;
}

export type TtsOptions = { provider: "azure" | "silent"; voice: string; rate: string; cacheDir: string };

export function createSpeechProvider(o: TtsOptions): SpeechProvider {
  if (o.provider === "silent") return new SilentSpeech();
  const key = process.env.AZURE_SPEECH_KEY ?? "";
  const region = process.env.AZURE_SPEECH_REGION ?? "brazilsouth";
  if (!key) throw new Error("AZURE_SPEECH_KEY não configurada no .env (ou rode com --silent).");
  return new CachedSpeech(new AzureSpeech(key, region, o.voice, o.rate), o.cacheDir, `${o.voice}|${o.rate}`);
}

const escapeXml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

export function buildSsml(text: string, voice: string, rate: string) {
  return (
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="pt-BR">` +
    `<voice name="${escapeXml(voice)}"><prosody rate="${escapeXml(rate)}">${escapeXml(text)}</prosody></voice></speak>`
  );
}

class AzureSpeech implements SpeechProvider {
  readonly name = "azure";
  constructor(
    private readonly key: string,
    private readonly region: string,
    private readonly voice: string,
    private readonly rate: string,
  ) {}

  async synthesize(text: string): Promise<SpeechClip> {
    const sdk = await import("microsoft-cognitiveservices-speech-sdk");
    const config = sdk.SpeechConfig.fromSubscription(this.key, this.region);
    config.speechSynthesisOutputFormat = sdk.SpeechSynthesisOutputFormat.Raw24Khz16BitMonoPcm;
    const synth = new sdk.SpeechSynthesizer(config, null as unknown as undefined);
    const words: WordTiming[] = [];
    synth.wordBoundary = (_s, e) => {
      if (e.boundaryType !== sdk.SpeechSynthesisBoundaryType.Word) return;
      words.push({ text: e.text, start: e.audioOffset / 1e7, end: (e.audioOffset + e.duration) / 1e7 });
    };
    try {
      const audio = await new Promise<ArrayBuffer>((resolve, reject) => {
        synth.speakSsmlAsync(
          buildSsml(text, this.voice, this.rate),
          (r) => {
            if (r.reason === sdk.ResultReason.SynthesizingAudioCompleted) resolve(r.audioData);
            else reject(new Error(`Azure TTS falhou: ${r.errorDetails || sdk.ResultReason[r.reason]}`));
          },
          (err) => reject(new Error(`Azure TTS falhou: ${err}`)),
        );
      });
      const pcm = Buffer.from(audio);
      return { pcm, sampleRate: SAMPLE_RATE, duration: pcm.length / 2 / SAMPLE_RATE, words };
    } finally {
      synth.close();
    }
  }
}

/** Sem voz (teste sem gastar Azure): silêncio com a duração estimada da fala. */
export class SilentSpeech implements SpeechProvider {
  readonly name = "silent";
  async synthesize(text: string): Promise<SpeechClip> {
    const tokens = text.split(/\s+/).filter(Boolean);
    const words: WordTiming[] = [];
    let t = 0;
    for (const w of tokens) {
      const d = 0.1 + w.length * 0.05;
      words.push({ text: w, start: t, end: t + d });
      t += d + (/[.!?]$/.test(w) ? 0.4 : /[,:;]$/.test(w) ? 0.18 : 0.03);
    }
    const duration = Math.max(0.5, t);
    return { pcm: Buffer.alloc(Math.round(duration * SAMPLE_RATE) * 2), sampleRate: SAMPLE_RATE, duration, words };
  }
}

class CachedSpeech implements SpeechProvider {
  constructor(
    private readonly inner: SpeechProvider,
    private readonly dir: string,
    private readonly variant: string,
  ) {}
  get name() {
    return this.inner.name;
  }
  async synthesize(text: string): Promise<SpeechClip> {
    const key = createHash("sha1").update(`${this.variant}|${text}`).digest("hex");
    const pcmPath = path.join(this.dir, `${key}.pcm`);
    const metaPath = path.join(this.dir, `${key}.json`);
    try {
      const [pcm, meta] = await Promise.all([readFile(pcmPath), readFile(metaPath, "utf8")]);
      const { words } = JSON.parse(meta) as { words: WordTiming[] | null };
      return { pcm, sampleRate: SAMPLE_RATE, duration: pcm.length / 2 / SAMPLE_RATE, words };
    } catch {
      const clip = await this.inner.synthesize(text);
      await mkdir(this.dir, { recursive: true });
      await Promise.all([writeFile(pcmPath, clip.pcm), writeFile(metaPath, JSON.stringify({ text, words: clip.words }))]);
      return clip;
    }
  }
}
