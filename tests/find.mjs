// Confere quais músicas existem nas fontes reais. Lista: "artista|título"
globalThis.window = {};
await import('../config.js');
const { providers } = await import('../js/providers/index.js');
const LIST = ['Louis Tomlinson|Palaces', 'Young Jonn|Lalala', 'Adekunle Gold|Many People', 'Erick the Architect|All That I Need',
  'The F16s|Whateverest', 'Jatniel|Sirius', 'Tame Impala|Dracula', 'Luckhaos|Bonde do discord', 'Luckhaos|Amor hospitalar',
  'Robyn|Dopamine', 'Finn Wolfhard|Objection', 'Rafa|Brawl Stars Wendy', 'Rafa|Brawl Stars Pierce', 'Rafa|Brawl Stars Sirius', 'Rafa|Brawl Stars Najia'];
const norm = s => s.normalize('NFD').replace(/[^a-zA-Z0-9]+/g, ' ').toLowerCase().trim();

for (const line of LIST) {
  const [artist, title] = line.split('|');
  console.log(`\n## ${artist} - ${title}`);
  for (const p of providers.filter(p => p.enabled())) {
    const found = new Map();
    for (const q of [`${artist} ${title}`, artist, title]) {
      try { for (const t of await p.search(q)) found.set(t.id, t); }
      catch (e) { console.log(`  ${p.name}: ERRO ${e.message}`); }
    }
    const words = norm(title).split(' ');
    for (const t of found.values()) {
      const who = norm(t.artist), what = norm(t.title);
      const byArtist = who.includes(norm(artist)) && artist !== 'Rafa';
      const byTitle = words.every(w => ` ${what} `.includes(` ${w} `));
      if (byArtist || (byTitle && (what.includes(norm(artist)) || words.length > 2)))
        console.log(`  ${p.name}: ${byArtist ? 'ARTISTA' : 'titulo'}${byTitle ? '+TITULO' : ''} | ${t.artist} - ${t.title} | baixar=${!!t.download} | ${t.page}`);
    }
  }
}
