// Audius: artistas independentes. Download só quando o artista liberou e não há bloqueio.
import { json, qs } from './util.js';

const BASE = 'https://api.audius.co/v1';
const APP = 'JhonataMusic';
const PAGE = 20;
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

export default {
  id: 'audius', name: 'Audius', enabled: () => true,
  search: async (q, page = 0) => tracks(await list('/tracks/search', { query: q, limit: PAGE, offset: page * PAGE })),
  popular: async () => tracks(await list('/tracks/trending', { time: 'week', limit: PAGE })),
  newest: async () => tracks(await list('/tracks/trending/underground', { limit: PAGE })),
  albums: async q => (await list(q ? '/playlists/search' : '/playlists/trending', { query: q, limit: 12 })).map(playlist),
  artists: async q => q ? (await list('/users/search', { query: q, limit: 12 })).map(artist) : [],
  async open(c) {
    if (c.type === 'artist') return tracks(await list(`/users/${c.ref}/tracks`, { limit: 50 }));
    return tracks(await list(`/playlists/${c.ref}/tracks`));
  }
};
