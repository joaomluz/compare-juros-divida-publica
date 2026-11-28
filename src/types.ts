/** O que se extrai da notícia (escrito pela skill, ou à mão) — ver briefs/exemplo.json. */
export type Brief = {
  /** Endereço da notícia. */
  url: string;
  /** Veículo: "g1", "Folha de S.Paulo"... */
  fonte: string;
  /** Artigo do veículo para "segundo o/a <fonte>": "o" (g1, Metrópoles, Estadão) ou "a" (Folha, CNN). Padrão "o". */
  fonteArtigo?: "o" | "a" | "os" | "as";
  /** Data da notícia (AAAA-MM-DD), opcional. */
  data?: string;
  /** Título que aparece no vídeo (curto, até ~70 caracteres). */
  titulo: string;
  /** Valor principal da matéria, em reais. */
  valor: number;
  /** Rótulo curto ao lado do quadrado dourado: "smartphones". */
  item: string;
  /** Completa "Este quadrado vale R$ X: ___." — "a compra de smartphones para o Congresso". */
  descricao: string;
  /** Primeira fala do vídeo (título + valor, por extenso). Se faltar, usa "<titulo>. <valor>." */
  narracaoIntro?: string;
  /** Logo do veículo: caminho local ou URL de imagem. false = sem logo. Se faltar, busca o ícone do site. */
  logo?: string | false;
  /** Nome da pasta de saída. Se faltar, vem do título. */
  slug?: string;
};

export type Config = {
  juros: { valor: number; periodo: string; fonte: string };
  voz: { nome: string; velocidade: string };
  video: { fps: number; largura: number; altura: number };
  musica: { arquivo: string | null; volume: number };
  hashtags: string[];
  /** Cena final de chamada: texto na tela, @ do Instagram e o que a voz fala. */
  cta: { texto: string; instagram: string; narracao: string };
};

export type SceneId = "titulo" | "quadrado" | "pergunta" | "escala" | "mesmo" | "marco" | "final" | "cta";

export type ScriptScene = {
  id: SceneId;
  /** Texto da legenda na tela. */
  display: string;
  /** Texto falado (números por extenso). */
  spoken: string;
  minDuration: number;
};

export type WordTiming = { text: string; start: number; end: number };

export type SpeechClip = { pcm: Buffer; sampleRate: number; duration: number; words: WordTiming[] | null };

export type TimelineScene = ScriptScene & { start: number; duration: number; speechStart: number; speechDuration: number };

/** Tudo o que a página de render precisa (vai para window.__REEL__). */
export type Timeline = {
  width: number;
  height: number;
  fps: number;
  duration: number;
  scenes: TimelineScene[];
  data: {
    titulo: string;
    item: string;
    fonte: string;
    data: string;
    periodo: string;
    jurosFonte: string;
    valor: number;
    juros: number;
    valorCurto: string;
    valorCheio: string;
    jurosCurto: string;
    vezes: string;
    /** Logo do veículo (data URL) ou null. */
    logo: string | null;
    /** Chamada final. */
    ctaTexto: string;
    instagram: string;
  };
};
