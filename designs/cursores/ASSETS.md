# Origem da mídia

## Pingo

`pingo.webp` adapta [Capybaracropped.jpg, de Giles Laurent](https://commons.wikimedia.org/wiki/File:Capybaracropped.jpg). A foto foi espelhada, recortada, convertida para preto e branco e tratada com máscara, grão e sombras. O recorte inicial foi feito com U²-Net. O acabamento usa a textura do chão da própria foto. A adaptação segue a licença [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), com crédito também na página de contato.

`yuzu.webp` é uma ilustração procedural original e independente da foto. Um cálculo em Python com NumPy, SciPy e Pillow gerou o volume, as irregularidades da casca, o grão, a iluminação lateral e a folha. A composição usa duas imagens locais. Nenhum pixel da fruta veio de foto, banco de imagens ou modelo generativo.

## Ditado do DiveIn

As falas são exemplos escritos para esta demonstração. O navegador reproduz os MP3 locais só quando alguém aciona o áudio. Nenhuma fala do visitante é capturada.

| Arquivo | Texto enviado ao Piper 1.9.3 | Voz e licença informada para os dados |
| --- | --- | --- |
| `dictation-en.mp3` | Add Pingo, issue seven, for forty dollars. | [en_US-ljspeech-medium](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ljspeech/medium/MODEL_CARD), domínio público |
| `dictation-pt.mp3` | Cadastre Pingo, edição sete, por quarenta dólares. | [pt_BR-faber-medium](https://huggingface.co/rhasspy/piper-voices/blob/main/pt/pt_BR/faber/medium/MODEL_CARD), CC0 |

A síntese foi local, com os parâmetros padrão de cada voz. O FFmpeg converteu cada WAV mono de 22.050 Hz para MP3 a 72 kb/s. O [repositório das vozes](https://huggingface.co/rhasspy/piper-voices) declara MIT e a [documentação do Piper](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/VOICES.md) remete às fichas de cada voz. O site distribui só os dois trechos sintetizados. As licenças indicadas nas fichas descrevem os dados de treinamento. Nenhuma licença pública separada foi atribuída aos MP3 gerados ou à ilustração do yuzu.

## Fonte

`schibsted.woff2` vem de Fontsource, Schibsted Grotesk, sob a SIL Open Font License incluída em `OFL.txt`.
