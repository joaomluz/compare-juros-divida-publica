import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Brief, Config } from "./types";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * config.json + variáveis de ambiente (JUROS_DIVIDA, JUROS_PERIODO, TTS_VOICE, TTS_RATE, MUSIC_FILE)
 * + opções da linha de comando, nesta ordem de prioridade crescente.
 */
export function loadConfig(overrides: { juros?: number; voz?: string } = {}): Config {
  const cfg = JSON.parse(readFileSync(path.join(ROOT, "config.json"), "utf8")) as Config;
  const env = process.env;
  if (env.JUROS_DIVIDA) cfg.juros.valor = parseNumber(env.JUROS_DIVIDA);
  if (env.JUROS_PERIODO) cfg.juros.periodo = env.JUROS_PERIODO;
  if (env.TTS_VOICE) cfg.voz.nome = env.TTS_VOICE;
  if (env.TTS_RATE) cfg.voz.velocidade = env.TTS_RATE;
  if (env.MUSIC_FILE) cfg.musica.arquivo = env.MUSIC_FILE;
  if (overrides.juros) cfg.juros.valor = overrides.juros;
  if (overrides.voz) cfg.voz.nome = overrides.voz;
  if (!(cfg.juros.valor > 0)) throw new Error("Valor dos juros da dívida inválido em config.json / JUROS_DIVIDA.");
  return cfg;
}

/** Aceita 1205000000000, "1.205e12", "1,205 tri", "6 milhões", "R$ 350 mil". */
export function parseNumber(input: string | number): number {
  if (typeof input === "number") return input;
  const s = input.trim().toLowerCase().replace(/r\$\s*/, "");
  if (/^[\d.]+e\d+$/.test(s)) return Number(s);
  const m = s.match(/^([\d.,]+)\s*(tri|trilh\S*|bi|bilh\S*|mi|milh\S*|mil)?$/);
  if (!m) throw new Error(`Número não reconhecido: "${input}"`);
  let num = m[1];
  // "1.205.000" (milhar) vs "1,205" (decimal)
  if (/,/.test(num)) num = num.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(num)) num = num.replace(/\./g, "");
  const mult = !m[2] ? 1 : m[2].startsWith("tri") ? 1e12 : m[2].startsWith("bi") ? 1e9 : m[2] === "mil" ? 1e3 : 1e6;
  return Number(num) * mult;
}

export function validateBrief(b: Partial<Brief>): Brief {
  const missing = (["url", "fonte", "titulo", "valor", "item", "descricao"] as const).filter((k) => b[k] === undefined || b[k] === "");
  if (missing.length) throw new Error(`Brief incompleto, faltam: ${missing.join(", ")}`);
  const valor = parseNumber(b.valor as number | string);
  if (!(valor > 0)) throw new Error(`Valor inválido no brief: ${b.valor}`);
  return { ...(b as Brief), valor };
}

export function slugify(s: string): string {
  const slug = s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  // até 60 caracteres, cortando na última palavra inteira
  return slug.length <= 60 ? slug : slug.slice(0, 61).replace(/-[^-]*$/, "");
}
