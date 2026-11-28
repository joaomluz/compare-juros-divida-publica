/**
 * Logo do veículo para a tela de abertura, como data URL (vai embutido na página de render).
 * Ordem: brief.logo (arquivo local ou URL) → ícones declarados pela própria página
 * (apple-touch-icon, icon com o maior tamanho) → /apple-touch-icon.png → /favicon.ico.
 * Qualquer falha devolve null e o vídeo sai só com o nome do veículo.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";
const TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon" };

async function download(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 200 || buf.length > 2_000_000) return null;
    let type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!type.startsWith("image/")) type = TYPES[path.extname(new URL(res.url).pathname).toLowerCase()] ?? "";
    if (!type.startsWith("image/")) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Ícones declarados no <head>, do maior para o menor (apple-touch-icon primeiro: costuma ser o logo em 180 px). */
export function iconLinks(html: string, base: string): string[] {
  const out: Array<{ href: string; score: number }> = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = tag.match(/rel=["']([^"']+)["']/i)?.[1].toLowerCase() ?? "";
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    if (!href || !/icon/.test(rel) || /mask-icon/.test(rel)) continue;
    const size = Number(tag.match(/sizes=["'](\d+)x\d+["']/i)?.[1] ?? 0);
    const svg = /\.svg(\?|$)/i.test(href) || /svg/i.test(tag.match(/type=["']([^"']+)["']/i)?.[1] ?? "");
    const score = (rel.includes("apple-touch-icon") ? 1000 : 0) + (svg ? 900 : 0) + size;
    try {
      out.push({ href: new URL(href, base).href, score });
    } catch {
      /* href inválido */
    }
  }
  return out.sort((a, b) => b.score - a.score).map((x) => x.href);
}

export async function fetchLogo(articleUrl: string, override?: string | false): Promise<string | null> {
  if (override === false) return null;
  if (override) {
    if (/^https?:\/\//.test(override)) return download(override);
    try {
      const file = path.resolve(override);
      return `data:${TYPES[path.extname(file).toLowerCase()] ?? "image/png"};base64,${(await readFile(file)).toString("base64")}`;
    } catch {
      return null;
    }
  }
  const origin = new URL(articleUrl).origin;
  const candidates: string[] = [];
  try {
    const res = await fetch(articleUrl, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15_000) });
    if (res.ok) candidates.push(...iconLinks(await res.text(), res.url || articleUrl));
  } catch {
    /* segue com os caminhos padrão */
  }
  candidates.push(`${origin}/apple-touch-icon.png`, `${origin}/favicon.ico`);
  for (const c of [...new Set(candidates)]) {
    const data = await download(c);
    if (data) return data;
  }
  return null;
}
