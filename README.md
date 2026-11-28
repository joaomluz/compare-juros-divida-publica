# compare-juros-divida-publica

Gera Reels narrados (MP4 1080×1920) que comparam um gasto do governo com os juros da dívida pública, em quadrados de escala real (a mesma animação de `smartphones-vs-juros.html`).

## Uso com o Claude Code

Mande a URL da notícia. A skill `video-juros` (`.claude/skills/video-juros/SKILL.md`) lê a matéria, escolhe o valor principal, escreve o brief e roda a engine.

## Uso manual

```bash
npm install
npm run extract -- <url-da-noticia>        # título, data e valores em R$ achados na página
npm run video -- briefs/<slug>.json --script-only   # confere o roteiro
npm run video -- briefs/<slug>.json        # gera output/<slug>/video.mp4
```

Opções: `--juros=1.3e12`, `--voz=pt-BR-AntonioNeural`, `--silent` (sem Azure), `--out=pasta`.

## Configuração

- `config.json`: valor dos juros da dívida (hoje R$ 1,205 trilhão), período, fonte, voz, música, hashtags.
- `.env` (não versionado): `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` (os mesmos do as-flores-de-jesus), `TTS_VOICE`, `BROWSER_CHANNEL=chrome`. Opcional: `JUROS_DIVIDA`, `TTS_RATE`, `MUSIC_FILE`.

## Como funciona

brief → `src/script.ts` (roteiro: tela + fala com números por extenso) → `src/tts.ts` (Azure Neural TTS, com cache) → `src/timeline.ts` (cenas no ritmo da voz) → `render/reel.html` desenhada quadro a quadro no Chrome (`src/render.ts`) → FFmpeg (H.264 + AAC, -14 LUFS).
