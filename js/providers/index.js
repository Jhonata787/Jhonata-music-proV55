// Para adicionar uma fonte: crie o módulo com a mesma interface e inclua aqui.
import audius from './audius.js';
import jamendo from './jamendo.js';
import archive from './archive.js';
import openverse from './openverse.js';

export const providers = [audius, jamendo, archive, openverse];
export const enabled = () => providers.filter(p => p.enabled());

const interleave = lists => {
  const out = [];
  for (let i = 0; lists.some(l => i < l.length); i++)
    for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
};

// Uma fonte fora do ar não derruba as outras.
async function gather(method, args = []) {
  const active = enabled();
  const done = await Promise.allSettled(active.map(p => p[method](...args)));
  const failed = active.filter((_, i) => done[i].status === 'rejected').map(p => p.name);
  const items = interleave(done.map(r => r.status === 'fulfilled' ? r.value : []));
  return { items: [...new Map(items.map(x => [x.id, x])).values()], failed, total: active.length };
}

export const searchTracks = (q, page) => gather('search', [q, page]);
export const popular = page => gather('popular', [page]);
export const newest = () => gather('newest');
export const albums = q => gather('albums', [q]);
export const artists = (q, page) => gather('artists', [q, page]);
export const openCollection = c => providers.find(p => p.id === c.source).open(c);

export async function resolveStream(track, quality) {
  // Jamendo oferece mp31 (96 kbps) para economizar dados
  if (track.source === 'jamendo' && quality === 'low') return track.stream.replace('format=mp32', 'format=mp31');
  return track.stream;
}
