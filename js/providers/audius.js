// Audius: artistas independentes. Download só quando o artista liberou e não há bloqueio.
import { json, qs } from './util.js';

const BASE = 'https://api.audius.co/v1';
const APP = 'JhonataMusic';
const PAGE = 50;
// cada "página" de populares é uma parada diferente: períodos e depois gêneros
const CHARTS = [{ time: 'week' }, { time: 'month' }, { time: 'allTime' },
  ...['Electronic', 'Hip-Hop/Rap', 'Pop', 'Latin', 'Rock', 'R&B/Soul', 'Reggae', 'Lo-Fi', 'Classical', 'Country',
    'Folk', 'Jazz', 'Metal', 'Acoustic', 'World', 'Soundtrack', 'Trap', 'Funk', 'House', 'Ambient']
    .map(genre => ({ genre, time: 'allTime' }))];
const url = (path, params = {}) => `${BASE}${path}?${qs({ ...params, app_name: APP, api_key: window.JM_CONFIG?.audiusApiKey })}`;
const list = async (path, params) => (await json(url(path, params))).data || [];
const art = a => a?.['480x480'] || a?.['150x150'] || '';

const track = t => ({
  id: `audius:${t.id}`, source: 'audius', sourceName: 'Audius',
  title: t.title, artist: t.user?.name || 'Artista', artistRef: t.user?.id,
  album: '', duration: t.duration || 0, cover: art(t.artwork),
  stream: url(`/tracks/${t.id}/stream`),
  download: (t.is_downloadable ?? t.downloadable) && !t.is_download_gated ? url(`/tracks/${t.id}/download`) : null,
  license: t.license || '', page: t.permalink ? `https://audius.co${t.permalink}` : ''
});
const tracks = arr => arr.filter(t => !t.is_stream_gated && t.is_delete !== true).map(track);

const playlist = p => ({
  id: `audius:pl:${p.id}`, source: 'audius', type: p.is_album ? 'album' : 'playlist', ref: p.id,
  title: p.playlist_name, subtitle: p.user?.name || 'Audius', cover: art(p.artwork)
});
const artist = u => ({
  id: `audius:ar:${u.id}`, source: 'audius', type: 'artist', ref: u.id,
  title: u.name, subtitle: 'Audius', cover: art(u.profile_picture)
});

const chart = async page => CHARTS[page] ? list('/tracks/trending', { ...CHARTS[page], limit: 100 }) : [];

// discografia inteira, em blocos de 100
async function everything(ref) {
  const all = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const part = await list(`/users/${ref}/tracks`, { limit: 100, offset });
    all.push(...part);
    if (part.length < 100) break;
  }
  return tracks(all);
}

export default {
  id: 'audius', name: 'Audius', enabled: () => true,
  search: async (q, page = 0) => tracks(await list('/tracks/search', { query: q, limit: PAGE, offset: page * PAGE })),
  popular: async (page = 0) => tracks(await chart(page)),
  newest: async () => tracks(await list('/tracks/trending/underground', { limit: PAGE })),
  albums: async q => (await list(q ? '/playlists/search' : '/playlists/trending', { query: q, limit: 30 })).map(playlist),
  async artists(q, page = 0) {
    if (q) return (await list('/users/search', { query: q, limit: PAGE, offset: page * PAGE })).map(artist);
    const users = (await chart(page)).map(t => t.user).filter(u => u?.id);
    return [...new Map(users.map(u => [u.id, artist(u)])).values()];
  },
  async open(c) {
    if (c.type === 'artist') return everything(c.ref);
    return tracks(await list(`/playlists/${c.ref}/tracks`));
  }
};
