// Openverse: agrega acervos Creative Commons (Wikimedia, Freesound, Jamendo).
import { json, qs } from './util.js';

const track = r => ({
  id: `openverse:${r.id}`, source: 'openverse', sourceName: `Openverse / ${r.source}`,
  title: r.title || 'Sem título', artist: r.creator || 'Desconhecido',
  album: r.audio_set?.title || '', duration: Math.round((r.duration || 0) / 1000), cover: r.thumbnail || '',
  stream: r.url,
  // no Jamendo o artista decide sobre download; a Openverse não informa isso
  download: r.source === 'jamendo' || !r.license ? null : r.url,
  license: r.license_url || '', page: r.foreign_landing_url || ''
});

export default {
  id: 'openverse', name: 'Openverse', enabled: () => true,
  async search(q, page = 0) {
    if (page >= 12) return []; // teto para acesso anônimo
    const data = await json(`https://api.openverse.org/v1/audio/?${qs({ q, category: 'music', page: page + 1, page_size: 20 })}`);
    return (data.results || []).map(track);
  },
  popular: async () => [],
  newest: async () => [],
  albums: async () => [],
  artists: async () => [],
  open: async () => []
};
