import { describe, expect, it } from "vitest";
import { parseNumber } from "../src/config";
import { moneyCandidates } from "../src/extract";
import { extenso, moneyShort, moneySpoken, timesSpoken } from "../src/format";
import { milestone } from "../src/script";

describe("moneyShort", () => {
  it.each([
    [6e6, "R$ 6 milhões"],
    [1.205e12, "R$ 1,205 trilhão"],
    [350e3, "R$ 350 mil"],
    [12.4e6, "R$ 12,4 milhões"],
    [1.5e9, "R$ 1,5 bilhão"],
    [6e9, "R$ 6 bilhões"],
  ])("%d → %s", (v, s) => expect(moneyShort(v)).toBe(s));
});

describe("extenso", () => {
  it.each([
    [1, "um"],
    [100, "cem"],
    [101, "cento e um"],
    [1000, "mil"],
    [1100, "mil e cem"],
    [200833, "duzentos mil oitocentos e trinta e três"],
    [200800, "duzentos mil e oitocentos"],
    [2_000_000, "dois milhões"],
    [1_000_021, "um milhão e vinte e um"],
  ])("%d → %s", (n, s) => expect(extenso(n)).toBe(s));

  it("feminino concorda com vezes", () => {
    expect(extenso(200833, { fem: true })).toBe("duzentas mil oitocentas e trinta e três");
    expect(extenso(2_000_002, { fem: true })).toBe("dois milhões e duas");
  });
});

describe("moneySpoken", () => {
  it.each([
    [6e6, "seis milhões de reais"],
    [1.205e12, "um trilhão e duzentos e cinco bilhões de reais"],
    [350e3, "trezentos e cinquenta mil reais"],
    [12.4e6, "doze milhões e quatrocentos mil reais"],
    [6e9, "seis bilhões de reais"],
  ])("%d → %s", (v, s) => expect(moneySpoken(v)).toBe(s));
});

describe("timesSpoken", () => {
  it("exato abaixo de um milhão", () => expect(timesSpoken(200833)).toBe("duzentas mil oitocentas e trinta e três vezes"));
  it("arredonda acima de um milhão", () => expect(timesSpoken(24_123_456)).toBe("cerca de vinte e quatro milhões cento e vinte e três mil vezes"));
  it("milhões redondos", () => expect(timesSpoken(3_000_000)).toBe("três milhões de vezes"));
});

describe("parseNumber", () => {
  it.each([
    ["1.205e12", 1.205e12],
    ["1,205 trilhão", 1.205e12],
    ["R$ 6 milhões", 6e6],
    ["350 mil", 350e3],
    ["1.500.000", 1.5e6],
    ["2,3 bi", 2.3e9],
  ])("%s → %d", (s, n) => expect(parseNumber(s)).toBeCloseTo(n));
});

describe("milestone", () => {
  it("escolhe a maior potência de 10 com folga", () => {
    expect(milestone(200833)).toBe(10_000);
    expect(milestone(50)).toBeNull();
    expect(milestone(1500)).toBe(100);
  });
});

describe("moneyCandidates", () => {
  it("acha valores em reais no texto, do maior ao menor", () => {
    const c = moneyCandidates("O contrato de R$ 6 milhões prevê R$ 2.500 por aparelho e R$ 1,2 bilhão no total.");
    expect(c.map((x) => x.valor)).toEqual([1.2e9, 6e6, 2500]);
  });
});

import { buildCaption, buildScript, withSource } from "../src/script";
import { loadConfig } from "../src/config";

describe("fonte na abertura", () => {
  const brief = { url: "u", fonte: "Metrópoles", titulo: "T", valor: 3.8e9, item: "i", descricao: "os reajustes de servidores" };
  it("narração começa com 'Segundo o <fonte>'", () => {
    expect(withSource("O governo federal prevê gastar.", brief)).toBe("Segundo o Metrópoles, o governo federal prevê gastar.");
    expect(withSource("Congresso gasta.", { ...brief, fonte: "Folha", fonteArtigo: "a" })).toBe("Segundo a Folha, Congresso gasta.");
    expect(withSource("Segundo o g1, algo.", brief)).toBe("Segundo o g1, algo.");
  });
  it("roteiro e post usam a fonte e o resultado em 'Nx'", () => {
    const cfg = loadConfig();
    const s = buildScript({ ...brief, narracaoIntro: "O governo prevê gastar." }, cfg);
    expect(s[0].spoken.startsWith("Segundo o Metrópoles, o governo")).toBe(true);
    expect(s.find((x) => x.id === "final")!.display).toMatch(/\|317x\|$/);
    expect(buildCaption(brief, cfg).startsWith("Segundo o Metrópoles, os reajustes de servidores: R$ 3,8 bilhões.")).toBe(true);
  });
});

import { iconLinks } from "../src/logo";

describe("logo do veículo", () => {
  it("prefere apple-touch-icon e ícones maiores", () => {
    const html = `<link rel="icon" href="/f16.png" sizes="16x16"><link rel="icon" href="/f192.png" sizes="192x192"><link rel="apple-touch-icon" href="https://cdn.x.com/apple.png">`;
    expect(iconLinks(html, "https://x.com/a/b")).toEqual(["https://cdn.x.com/apple.png", "https://x.com/f192.png", "https://x.com/f16.png"]);
  });
});

describe("cena final", () => {
  it("termina com a chamada e o @ do Instagram", () => {
    const s = buildScript({ url: "u", fonte: "g1", titulo: "T", valor: 6e6, item: "i", descricao: "d" }, loadConfig());
    expect(s[s.length - 1]).toMatchObject({ id: "cta", display: "Compartilhe essa informação!|@comparandojurosdividapublica" });
  });
});
