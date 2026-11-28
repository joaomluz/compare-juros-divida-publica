import { capitalize, extenso, integer, moneyShort, moneySpoken, timesSpoken } from "./format";
import type { Brief, Config, ScriptScene } from "./types";

/** Marco intermediário ("Mil quadrados já seriam R$ 6 bilhões"): a maior potência de 10 com folga até o total. */
export function milestone(n: number): number | null {
  let m: number | null = null;
  for (const c of [100, 1000, 10_000, 100_000, 1_000_000, 10_000_000]) if (c * 10 <= n) m = c;
  return m;
}

const milestoneWords = (m: number) => (m >= 1e6 ? `${extenso(m)} de` : extenso(m));

/** Garante ponto final, para a voz fazer a pausa. */
const sentence = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

/** Roteiro do vídeo: o que aparece na tela e o que a voz fala em cada cena. */
export function buildScript(brief: Brief, cfg: Config): ScriptScene[] {
  const v = brief.valor;
  const J = cfg.juros.valor;
  const ratio = J / v;
  if (ratio < 1) throw new Error(`O valor da notícia (${moneyShort(v)}) é maior que os juros da dívida (${moneyShort(J)}); a comparação em quadrados não faz sentido.`);
  const N = Math.floor(ratio);
  const desc = brief.descricao.trim().replace(/[.]$/, "");

  const intro = brief.narracaoIntro ?? `${brief.titulo.replace(/[.]$/, "")}: ${moneySpoken(v)}`;
  const scenes: ScriptScene[] = [
    {
      id: "titulo",
      display: brief.titulo,
      spoken: sentence(withSource(intro, brief)),
      minDuration: 3.5,
    },
    {
      id: "quadrado",
      display: `Este quadrado vale ${moneyShort(v)}: ${desc}.`,
      spoken: `Este quadrado vale ${moneySpoken(v)}: ${desc}.`,
      minDuration: 3.2,
    },
    {
      id: "pergunta",
      display: "Vamos comparar: quantas vezes os juros da dívida pública representam esse valor?",
      spoken: "Vamos comparar: quantas vezes os juros da dívida pública representam esse valor?",
      minDuration: 2.8,
    },
    {
      id: "escala",
      display: `Cada quadrado vermelho, do mesmo tamanho, é mais ${moneyShort(v)} em juros da dívida pública.`,
      spoken: `Cada quadrado vermelho, do mesmo tamanho, é mais ${moneySpoken(v)} em juros da dívida pública.`,
      minDuration: 4,
    },
    {
      id: "mesmo",
      display: "Todos os quadrados têm o mesmo tamanho. Só a quantidade muda.",
      spoken: "Todos os quadrados têm o mesmo tamanho. Só a quantidade muda.",
      minDuration: 3.5,
    },
  ];

  const m = milestone(N);
  if (m) {
    const w = capitalize(milestoneWords(m));
    scenes.push({
      id: "marco",
      display: `${w} quadrados já seriam ${moneyShort(m * v)}. E não para por aí.`,
      spoken: `${w} quadrados já seriam ${moneySpoken(m * v)}. E não para por aí.`,
      minDuration: 3.5,
    });
  }

  const periodo = cfg.juros.periodo.trim();
  scenes.push({
    id: "final",
    display: `Os juros da dívida pública ${periodo} equivalem a|${integer(N)}x|`,
    spoken: `${capitalize(periodo)}, os juros da dívida pública somaram ${moneySpoken(J)}. Isso equivale a ${timesSpoken(N)} esse valor.`,
    minDuration: 6.5,
  });
  scenes.push({
    id: "cta",
    display: `${cfg.cta.texto}|${cfg.cta.instagram}`,
    spoken: cfg.cta.narracao,
    minDuration: 3.5,
  });
  return scenes;
}

/** "segundo o Metrópoles" / "segundo a Folha". */
export function segundo(brief: Brief): string {
  return `segundo ${brief.fonteArtigo ?? "o"} ${brief.fonte}`;
}

/** Abre a frase com a fonte: "Segundo o Metrópoles, o governo prevê...". */
export function withSource(text: string, brief: Brief): string {
  const t = text.trim();
  if (/^segundo\b/i.test(t)) return t;
  // artigo no início vira minúsculo ("O governo" → "o governo"); nomes próprios ficam como estão
  const rest = t.replace(/^(O|A|Os|As|Um|Uma)\b/, (m) => m.toLowerCase());
  return `${capitalize(segundo(brief))}, ${rest}`;
}

/** Texto do post no Instagram. */
export function buildCaption(brief: Brief, cfg: Config): string {
  const N = Math.floor(cfg.juros.valor / brief.valor);
  return [
    `${capitalize(segundo(brief))}, ${brief.descricao.trim().replace(/[.]$/, "")}: ${moneyShort(brief.valor)}.`,
    "",
    brief.titulo,
    `Os juros da dívida pública ${cfg.juros.periodo} somaram ${moneyShort(cfg.juros.valor)} — ${integer(N)} vezes esse valor.`,
    "",
    `Notícia: ${brief.fonte}${brief.data ? ` (${brief.data.split("-").reverse().join("/")})` : ""} — ${brief.url}`,
    `Juros: ${cfg.juros.fonte}.`,
    "",
    `${cfg.cta.texto} Siga ${cfg.cta.instagram}`,
    "",
    cfg.hashtags.join(" "),
  ].join("\n");
}
