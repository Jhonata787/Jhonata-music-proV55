// Consulta as fontes REAIS com os mesmos módulos do app. Uso: node tests/sources.mjs
globalThis.window = {};
await import('../config.js'); // as mesmas chaves que vão no app
const { providers } = await import('../js/providers/index.js');
const ORIGIN = 'https://appassets.androidplatform.net';

const real = globalThis.fetch;
const cors = new Map();
globalThis.fetch = async (url, init = {}) => {
  const res = await real(url, { ...init, headers: { ...init.headers, origin: ORIGIN } });
  cors.set(new URL(url).host, `${res.status} acao=${res.headers.get('access-control-allow-origin')}`);
  return res;
};

async function attempt(label, fn) {
  try {
    const r = await fn();
    console.log(`  ${label}: ${r.length}${r[0] ? ` | ex.: ${r[0].artist || r[0].subtitle} - ${r[0].title} | capa=${!!r[0].cover}` : ''}`);
    return r;
  } catch (e) {
    console.log(`  ${label}: ERRO ${e.message}`);
    return [];
  }
}

async function media(label, url) {
  if (!url) return console.log(`  ${label}: sem endereço`);
  try {
    const res = await real(url, { headers: { range: 'bytes=0-2047' }, signal: AbortSignal.timeout(20000) });
    const head = Buffer.from(await res.arrayBuffer());
    console.log(`  ${label}: ${res.status} ${res.headers.get('content-type')} | tamanho=${res.headers.get('content-range') || res.headers.get('content-length')} | início=${head.subarray(0, 4).toString('hex')} "${head.subarray(0, 40).toString('latin1').replace(/[^ -~]/g, '.')}" | ${res.headers.get('content-disposition') || ''}`);
  } catch (e) { console.log(`  ${label}: ERRO ${e.message}`); }
}

for (const p of providers) {
  console.log(`\n== ${p.name} (${p.enabled() ? 'ativa' : 'sem chave'})`);
  if (!p.enabled()) continue;
  const popular = await attempt('populares', () => p.popular());
  await attempt('lançamentos', () => p.newest());
  for (const q of ['funk', 'sertanejo', 'gospel']) await attempt(`busca ${q}`, () => p.search(q));
  const albums = await attempt('álbuns', () => p.albums(''));
  await attempt('populares pág. 2', () => p.popular(1));
  await attempt('populares pág. 4', () => p.popular(3));
  const all = await attempt('artistas', () => p.artists('', 0));
  await attempt('artistas pág. 2', () => p.artists('', 1));
  if (all[0]) await attempt('abrir artista', () => p.open(all[0]));
  await attempt('artistas "ana"', () => p.artists('ana'));
  if (albums[0]) await attempt('abrir álbum', () => p.open(albums[0]));
  const sample = popular[0] || (await p.search('rock').catch(() => []))[0];
  await media('áudio', sample?.stream);
  await media('download', sample?.download);
  for (const [label, url] of [['download', sample?.download], ['reserva', sample?.downloadAlt]]) {
    if (!url) continue;
    try {
      const res = await real(url, { signal: AbortSignal.timeout(90000) });
      const body = Buffer.from(await res.arrayBuffer());
      console.log(`  ${label} inteiro: ${res.status} ${body.length} bytes de ${res.headers.get('content-length')}, início=${body.subarray(0, 4).toString('hex')}`);
    } catch (e) { console.log(`  ${label} inteiro: ERRO ${e.message} ${e.cause?.code || ''}`); }
  }
}
console.log('\nCORS por servidor:'); for (const [h, v] of cors) console.log(`  ${h} ${v}`);
