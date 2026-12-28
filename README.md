# Jhônata Music

PWA de músicas livres: busca, player, downloads autorizados e reprodução offline. Sem dependências e sem etapa de build.

## Instalar e executar
    git clone https://github.com/Jhonata787/jhonata-music-prov55
    cd jhonata-music-prov55
    python3 -m http.server 8080    # abra http://localhost:8080

## Configurar as APIs
| Fonte | Chave | Download |
|---|---|---|
| Audius | opcional (`AUDIUS_API_KEY`) | quando o artista libera |
| Jamendo | obrigatória (`JAMENDO_CLIENT_ID`, em devportal.jamendo.com) | quando `audiodownload_allowed` |
| Internet Archive | não precisa | itens com licença Creative Commons |
| Openverse | não precisa | licenciados, exceto origem Jamendo |

Local: `JAMENDO_CLIENT_ID=xxx node tools/make-config.mjs`.
No GitHub: Settings → Secrets and variables → Actions → New repository secret.
Os valores vão para o `config.js` publicado, então são visíveis no navegador. Não coloque segredo (client secret, token privado) ali; se uma fonte exigir, use um backend.

## Publicar
1. Settings → Pages → Source: **GitHub Actions**.
2. Actions → Publicar → Run workflow.

## Instalar no Android
Abra o endereço no Chrome → menu → **Instalar app**.

## Atualizar
Altere o código, suba `VERSION` em `sw.js` (e `APP_VERSION` em `js/pages/settings.js`) e faça push. Downloads e playlists ficam no IndexedDB e sobrevivem. Arquivo novo precisa entrar na lista `FILES` do `sw.js`.

## Adicionar uma fonte
Crie `js/providers/nome.js` exportando `{ id, name, enabled, search, popular, newest, albums, artists, open }` e inclua em `js/providers/index.js`. Faixa:

    { id: 'nome:123', source: 'nome', sourceName, title, artist, album, duration,
      cover, stream, download /* null se não autorizado */, license, page }

A fonte precisa permitir CORS para o download funcionar.

## APK Android
Cada push na `main` roda o workflow **APK**: testes do equalizador, compilação e publicação em **Releases** (`JhonataMusic.apk`). Um segundo job toca uma playlist num emulador com a interface fechada e a tela apagada.

Para atualizar por cima sem perder downloads, cadastre o secret `KEYSTORE_BASE64` (Settings → Secrets and variables → Actions). A chave usa o alias `jhonata` e a senha `jhonata-music`. Nunca faça commit dela.

Local (Android SDK + JDK 17 + Gradle 8.9): `gradle -p android assembleDebug`.

Arquitetura: a interface web roda num WebView; reprodução (Media3 `MediaSessionService`), downloads (WorkManager) e equalizador são Kotlin, em `android/`.

Roteiro de teste no celular: `docs/TESTE_APK.md`.

## Testes
`python3 tests/e2e.py` (Playwright + Chromium). As APIs são simuladas.

## Limites
- Só há música livre: hits comerciais não aparecem. Sertanejo, pagode, piseiro e funk têm pouco acervo aberto.
- Segundo plano depende do navegador e da economia de bateria do Android.
- O Android pode apagar dados de sites sem espaço livre; use "Proteger downloads" nas configurações.
- Downloads ficam dentro do app, não na pasta Música do celular.
- No APK, o histórico só registra músicas trocadas com a interface aberta.
- A normalização ajusta o nível em tempo real; não é análise faixa a faixa.
