/**
 * Ajuda a montar o brief: baixa a notícia e mostra título, veículo, data, um trecho do texto e
 * todos os valores em reais encontrados, do maior para o menor. Quem decide o valor principal é
 * a skill (ou você); isto só junta os candidatos.
 *
 *   npm run extract -- https://exemplo.com/noticia
 */
import { parseNumber } from "./config";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));

function meta(html: string, key: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  return tag ? decode(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "") || null : null;
}

function bodyText(html: string): string {
  const main = html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html;
  return decode(
    main
      .replace(/<(script|style|noscript|svg|figure|aside|nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<\/(p|h\d|li|div)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*/g, "\n")
    .trim();
}

export type Candidate = { valor: number; trecho: string; contexto: string };

const MONEY = /R\$\s*([\d.,]+)\s*(trilh(?:ão|ões)|tri\b|bilh(?:ão|ões)|bi\b|milh(?:ão|ões)|mi\b|mil\b)?/gi;

export function moneyCandidates(text: string): Candidate[] {
  const seen = new Map<number, Candidate>();
  for (const m of text.matchAll(MONEY)) {
    let valor: number;
    try {
      valor = parseNumber(`${m[1].replace(/[.,]$/, "")} ${m[2] ?? ""}`.trim());
    } catch {
      continue;
    }
    if (!(valor > 0) || seen.has(valor)) continue;
    const i = m.index ?? 0;
    seen.set(valor, { valor, trecho: m[0].trim(), contexto: text.slice(Math.max(0, i - 140), i + m[0].length + 140).replace(/\s+/g, " ").trim() });
  }
  return [...seen.values()].sort((a, b) => b.valor - a.valor);
}

export async function extract(url: string) {
  const res = await fetch(url, { headers: { "user-agent": UA, "accept-language": "pt-BR,pt;q=0.9" }, redirect: "follow" });
  if (!res.ok) throw new Error(`Falha ao baixar a notícia: HTTP ${res.status}`);
  const html = await res.text();
  const text = bodyText(html);
  return {
    url: res.url || url,
    titulo: meta(html, "og:title") ?? decode(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? ""),
    descricao: meta(html, "og:description") ?? meta(html, "description"),
    fonte: meta(html, "og:site_name") ?? new URL(url).hostname.replace(/^www\./, ""),
    data: (meta(html, "article:published_time") ?? html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1] ?? "").slice(0, 10) || null,
    candidatos: moneyCandidates(text),
    texto: text.slice(0, 6000),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.argv[2];
  if (!url) {
    console.error("Uso: npm run extract -- <url da notícia>");
    process.exit(1);
  }
  extract(url)
    .then((r) => console.log(JSON.stringify(r, null, 2)))
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
