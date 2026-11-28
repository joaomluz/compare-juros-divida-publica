---
name: video-juros
description: Gera um Reel narrado (MP4 9:16 para o Instagram) a partir da URL de uma notícia sobre um gasto ou política do governo, comparando o valor da notícia com os juros da dívida pública em quadrados de escala real. Use SEMPRE que o usuário mandar um link de notícia sobre custo/gasto/programa/compra do governo, ou pedir "faz o vídeo dessa notícia", "gera o reels", "compara com os juros da dívida", mesmo sem dizer "skill".
---

# Vídeo "gasto do governo × juros da dívida"

Você recebe uma URL de notícia. Sua parte é **ler a notícia e escrever o brief**; a engine (`npm run video`) faz roteiro, narração Azure, animação e MP4.

Projeto: a raiz deste repositório (onde está `package.json`). Rode todos os comandos de lá.

## 1. Ler a notícia

1. `npm run extract -- <url>`: devolve título, veículo (`fonte`), data, um trecho do texto e **todos os valores em R$** achados (`candidatos`, do maior para o menor, com contexto).
2. Se o extrator falhar (paywall, 403, página montada por JavaScript), leia a página com a ferramenta de leitura de páginas web (WebFetch / agente `web-fetch`) e peça título, veículo, data e os valores em reais com contexto.

## 2. Escolher o valor principal

O valor é **o custo do governo de que a notícia trata** (a compra, o programa, o reajuste, a emenda, o rombo). Regras:

- Prefira o custo total da medida, não o unitário (R$ 6 milhões em celulares, não R$ 8 mil por aparelho).
- Se a matéria dá um valor anual e um plurianual, use o que a manchete destaca; diga na `descricao` qual é ("por ano", "em quatro anos").
- Não use valores de comparação da própria matéria (orçamento total do ministério, PIB, etc.).
- O valor tem que ser **menor que os juros da dívida** configurados (hoje R$ 1,205 trilhão). Se for maior, a engine recusa: avise o usuário.
- Se a notícia não traz valor em reais, ou traz vários igualmente centrais, **pergunte ao usuário** antes de gerar. Não invente número.

## 3. Escrever o brief

Salve em `briefs/<slug>.json`:

```json
{
  "url": "https://...",
  "fonte": "g1",
  "data": "2026-11-27",
  "titulo": "Congresso gasta R$ 6 milhões em smartphones",
  "valor": 6000000,
  "item": "smartphones",
  "descricao": "a compra de smartphones para o Congresso",
  "narracaoIntro": "O Congresso vai gastar seis milhões de reais em smartphones."
}
```

- `titulo`: aparece na tela de abertura (só nela), com a referência embaixo: logo do veículo + "Fonte: <veículo> · <data>".
- `logo` (opcional): a engine busca sozinha o ícone do site (apple-touch-icon/favicon). Se o logo sair errado ou feio no `check/titulo.jpg`, passe o caminho ou a URL de uma imagem do logo; `false` tira o logo. Factual, direto, **até ~70 caracteres**, com o valor ("R$ 6 milhões"). Sem adjetivos opinativos ("absurdo", "farra").
- `valor`: número em reais, sem formatação (`6000000`). Aceita também `"6 milhões"`, `"1,5 bi"`.
- `item`: 1 a 3 palavras, aparece no rótulo do quadrado dourado: `↓ R$ 6 milhões · smartphones`.
- `descricao`: completa a frase **"Este quadrado vale R$ 6 milhões: ___."** Comece com artigo minúsculo ("a compra de…", "o reajuste de…", "as emendas para…"). Sem ponto final.
- `narracaoIntro`: primeira fala. Uma frase curta que diga quem gasta, quanto e em quê, **com o valor por extenso** ("seis milhões de reais", "um bilhão e duzentos milhões de reais") — a voz lê melhor assim. Sem siglas obscuras; se houver, escreva por extenso.
- `fonte`: nome do veículo como o público conhece ("g1", "Folha", "Estadão", "Poder360").
- `fonteArtigo`: artigo do veículo para "segundo o/a …": `"o"` (g1, Metrópoles, Estadão, Poder360) ou `"a"` (Folha, CNN, Agência Brasil). Padrão `"o"`.
- A engine **sempre** abre a narração e o texto do post com "Segundo o/a <fonte>, …". Não escreva "segundo…" na `narracaoIntro`: comece pelo fato ("O governo federal prevê gastar…"); o artigo inicial vira minúsculo sozinho.
- `data`: AAAA-MM-DD da publicação, se houver.

O resto do roteiro é fixo: quadrado dourado com o valor, "Vamos comparar: quantas vezes os juros da dívida pública representam esse valor?", quadrados vermelhos crescendo, marco intermediário o resultado ("317x", com o total dos juros numa caixa preta sobre o bloco vermelho) e a chamada final "Compartilhe essa informação!" com o @ do Instagram (texto, @ e fala em `config.json`, chave `cta`). Para conferir antes de gastar Azure:

```bash
npm run video -- briefs/<slug>.json --script-only
```

## 4. Gerar o vídeo

```bash
npm run video -- briefs/<slug>.json
```

Leva ~1 a 2 minutos. Opções: `--juros=1.3e12` (outro valor de juros só nesta vez), `--voz=pt-BR-AntonioNeural`, `--silent` (sem voz, para testar), `--out=pasta`.

O valor dos juros fica em `config.json` (`juros.valor`, `juros.periodo`, `juros.fonte`) ou na variável `JUROS_DIVIDA` do `.env`. Mude lá quando o Banco Central publicar um número novo.

## 5. Conferir e entregar

Em `output/<slug>/`:

- `video.mp4`: o Reel (1080×1920, 30 fps, H.264 + AAC).
- `capa.jpg`: capa para o Reels.
- `caption.txt`: legenda do post com fontes e hashtags.
- `legenda.srt`, `narracao.wav`, `roteiro.json`, `timeline.json`.
- `check/*.jpg`: um quadro de cada cena.

**Sempre olhe `check/titulo.jpg`, `check/quadrado.jpg`, `check/final.jpg` e `check/cta.jpg`** (Read) antes de entregar: título cortado, rótulo saindo da tela ou legenda em cima dos quadrados pedem um título/descrição mais curtos. Corrija o brief e rode de novo (a voz das falas que não mudaram vem do cache, sem custo).

Entregue ao usuário: o caminho do `video.mp4`, o valor escolhido com o trecho da notícia que o justifica, quantas vezes os juros são maiores e o texto de `caption.txt`.
