/** Formatação de valores em reais: curta para a tela, por extenso para a narração. */

const nf = (n: number, o?: Intl.NumberFormatOptions) => n.toLocaleString("pt-BR", o);

const SCALES: Array<[number, string, string]> = [
  [1e12, "trilhão", "trilhões"],
  [1e9, "bilhão", "bilhões"],
  [1e6, "milhão", "milhões"],
  [1e3, "mil", "mil"],
];

/** "R$ 6 milhões", "R$ 1,205 trilhão", "R$ 350 mil", "R$ 12,4 milhões". */
export function moneyShort(v: number): string {
  for (const [d, one, many] of SCALES) {
    if (v >= d) {
      const x = v / d;
      return `R$ ${nf(x, { maximumSignificantDigits: 4 })} ${x < 2 ? one : many}`;
    }
  }
  return `R$ ${nf(v, { maximumFractionDigits: 2 })}`;
}

/** "R$ 6.000.000". */
export function moneyFull(v: number): string {
  return `R$ ${nf(Math.round(v))}`;
}

/** "200.833". */
export function integer(n: number): string {
  return nf(Math.round(n));
}

const UNITS = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const UNITS_F: Record<number, string> = { 1: "uma", 2: "duas" };
const TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const HUNDREDS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
const BIG: Array<[string, string]> = [["", ""], ["mil", "mil"], ["milhão", "milhões"], ["bilhão", "bilhões"], ["trilhão", "trilhões"]];

function unit(n: number, fem: boolean) {
  return fem && UNITS_F[n] ? UNITS_F[n] : UNITS[n];
}

function upTo999(n: number, fem: boolean): string {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (c) parts.push(fem && c > 1 ? HUNDREDS[c].replace(/os$/, "as") : HUNDREDS[c]);
  if (r) {
    if (r < 20) parts.push(unit(r, fem));
    else {
      const d = Math.floor(r / 10);
      const u = r % 10;
      parts.push(u ? `${TENS[d]} e ${unit(u, fem)}` : TENS[d]);
    }
  }
  return parts.join(" e ");
}

/**
 * Número por extenso em português do Brasil.
 * `fem` concorda com substantivos femininos ("duzentas mil vezes"); milhão/bilhão continuam masculinos.
 */
export function extenso(value: number, opts: { fem?: boolean } = {}): string {
  let n = Math.round(Math.abs(value));
  if (n === 0) return "zero";
  const groups: number[] = [];
  while (n > 0) {
    groups.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  const parts: Array<{ text: string; g: number }> = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    const fem = !!opts.fem && i <= 1;
    let text: string;
    if (i === 0) text = upTo999(g, fem);
    else if (i === 1) text = g === 1 ? "mil" : `${upTo999(g, fem)} mil`;
    else text = `${upTo999(g, false)} ${g === 1 ? BIG[i][0] : BIG[i][1]}`;
    parts.push({ text, g });
  }
  return parts
    .map((p, idx) => {
      if (idx === 0) return p.text;
      const last = idx === parts.length - 1;
      return (last && (p.g < 100 || p.g % 100 === 0) ? " e " : " ") + p.text;
    })
    .join("");
}

/**
 * Valor em reais para a voz, arredondado aos dois grupos mais altos:
 * 1,205e12 → "um trilhão e duzentos e cinco bilhões de reais"; 350e3 → "trezentos e cinquenta mil reais".
 */
export function moneySpoken(v: number): string {
  if (v < 1000) return `${extenso(v)} ${Math.round(v) === 1 ? "real" : "reais"}`;
  const top = Math.floor(Math.log10(v) / 3);
  const step = Math.pow(1000, Math.max(0, top - 1));
  const rounded = Math.round(v / step) * step;
  const groups: Array<{ g: number; i: number }> = [];
  for (let i = top + 1; i >= 0; i--) {
    const g = Math.floor(rounded / Math.pow(1000, i)) % 1000;
    if (g) groups.push({ g, i });
  }
  const lastScale = groups[groups.length - 1].i;
  // Entre dois grupos grandes a fala natural usa "e": "um trilhão e duzentos e cinco bilhões".
  const text = groups
    .map(({ g, i }) => (i === 0 ? upTo999(g, false) : i === 1 ? (g === 1 ? "mil" : `${upTo999(g, false)} mil`) : `${upTo999(g, false)} ${g === 1 ? BIG[i][0] : BIG[i][1]}`))
    .join(" e ");
  return `${text} ${lastScale >= 2 ? "de reais" : "reais"}`;
}

/** Quantidade de vezes para a voz: exata até 999.999, arredondada ("cerca de 24 milhões de vezes") acima. */
export function timesSpoken(n: number): string {
  if (n < 1e6) return `${extenso(n, { fem: true })} ${Math.round(n) === 1 ? "vez" : "vezes"}`;
  const top = Math.floor(Math.log10(n) / 3);
  const step = Math.pow(1000, top - 1);
  const rounded = Math.round(n / step) * step;
  const exact = rounded === Math.round(n);
  const words = extenso(rounded, { fem: true });
  return `${exact ? "" : "cerca de "}${words}${/(milhão|milhões|bilhão|bilhões|trilhão|trilhões)$/.test(words) ? " de" : ""} vezes`;
}

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
