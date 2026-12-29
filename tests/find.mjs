// Procura artistas nas fontes reais. Uso: node tests/find.mjs "nome" "nome"
globalThis.window = {};
await import('../config.js');
const { providers } = await import('../js/providers/index.js');
for (const q of process.argv.slice(2)) {
  console.log(`\n## ${q}`);
  for (const p of providers.filter(p => p.enabled())) {
    try {
      const found = await p.search(q);
      const words = q.toLowerCase().split(' ');
      const hits = found.filter(t => words.some(w => w.length > 3 && `${t.artist} ${t.title}`.toLowerCase().includes(w)));
      console.log(`${p.name}: ${found.length} resultados, ${hits.length} citam o nome`);
      for (const t of hits.slice(0, 8)) console.log(`   ${t.artist} - ${t.title} | ${t.duration}s | baixar=${!!t.download} | ${t.page}`);
    } catch (e) { console.log(`${p.name}: ERRO ${e.message}`); }
  }
}
