// Jamendo: exige client_id. Download apenas com audiodownload_allowed === true.
import { json, qs } from './util.js';

const BASE = 'https://api.jamendo.com/v3.0';
const PAGE = 20;
const key = () => window.JM_CONFIG?.jamendoClientId || '';

async function call(path, params) {
  const data = await json(`${BASE}${path}?${qs({ client_id: key(), format: 'json', imagesize: 400, ...params })}`);
  if (data.headers?.status !== 'success') throw new Error(data.headers?.error_message || 'Jamendo falhou');
  return data.results;
}

const track = (t, extra = {}) => ({
  id: `jamendo:${t.id}`, source: 'jamendo', sourceName: 'Jamendo',
  title: t.name, artist: t.artist_name || extra.artist || 'Artista', artistRef: t.artist_id,
  album: t.album_name || extra.album || '', duration: Number(t.duration) || 0,
  cover: t.album_image || t.image || extra.cover || '',
  stream: t.audio,
  download: t.audiodownload_allowed === true && t.audiodownload ? t.audiodownload : null,
  license: t.license_ccurl || '', page: t.shareurl || ''
});

const tracks = async params => (await call('/tracks/', { limit: PAGE, audioformat: 'mp32', include: 'licenses', ...params })).map(t => track(t));
const item = (type, o) => ({
  id: `jamendo:${type}:${o.id}`, source: 'jamendo', type, ref: o.id,
  title: o.name, subtitle: o.artist_name || o.user_name || 'Jamendo', cover: o.image || ''
});

export default {
  id: 'jamendo', name: 'Jamendo', enabled: () => !!key(),
  search: (q, page = 0) => tracks({ search: q, offset: page * PAGE }),
  popular: () => tracks({ order: 'popularity_week' }),
  newest: () => tracks({ order: 'releasedate_desc' }),
  async albums(q) {
    const albums = (await call('/albums/', q ? { namesearch: q, limit: 12 } : { order: 'popularity_month', limit: 12 }))
      .map(a => item('album', a));
    const lists = q ? (await call('/playlists/', { namesearch: q, limit: 8 })).map(p => item('playlist', p)) : [];
    return [...albums, ...lists];
  },
  artists: async q => (await call('/artists/', q ? { namesearch: q, limit: 12 } : { order: 'popularity_month', limit: 12 }))
    .map(a => item('artist', a)),
  async open(c) {
    if (c.type === 'artist') return tracks({ artist_id: c.ref, limit: 50 });
    const [group] = await call(c.type === 'album' ? '/albums/tracks/' : '/playlists/tracks/', { id: c.ref, audioformat: 'mp32' });
    return (group?.tracks || []).map(t => track(t, { artist: group.artist_name, album: c.type === 'album' ? group.name : '', cover: c.cover }));
  }
};
