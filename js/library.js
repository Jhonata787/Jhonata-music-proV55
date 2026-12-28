// Estado do usuário: favoritos, histórico, álbuns, artistas, playlists, perfil e ajustes.
import * as db from './db.js';

const DEFAULTS = {
  favorites: [], history: [], albums: [], artists: [], searches: [], dlHistory: [], pending: [],
  profile: { name: 'Ouvinte', photo: '', color: '#ff8a3d' },
  settings: { theme: 'graphite', quality: 'high', autoplay: true, notify: false, volume: 1, wifiOnly: false,
    eq: { enabled: false, normalize: false, preset: 'Normal', gains: [0, 0, 0, 0, 0], custom: [0, 0, 0, 0, 0] } }
};

export const state = structuredClone(DEFAULTS);
export let playlists = [];

export const changed = () => dispatchEvent(new Event('jm:library'));

export async function load() {
  for (const key of Object.keys(DEFAULTS)) {
    const v = await db.get('kv', key);
    if (v === undefined) continue;
    state[key] = Array.isArray(v) ? v : { ...DEFAULTS[key], ...v };
  }
  playlists = (await db.all('playlists')).sort((a, b) => a.created - b.created);
}

export async function save(key, value) {
  state[key] = value;
  await db.put('kv', value, key);
  changed();
}

export const isFav = id => state.favorites.some(t => t.id === id);
export const toggleFav = track => save('favorites',
  isFav(track.id) ? state.favorites.filter(t => t.id !== track.id) : [track, ...state.favorites]);

export const hasItem = (key, id) => state[key].some(x => x.id === id);
export const toggleItem = (key, item) => save(key,
  hasItem(key, item.id) ? state[key].filter(x => x.id !== item.id) : [item, ...state[key]]);

export const addHistory = track => save('history',
  [track, ...state.history.filter(t => t.id !== track.id)].slice(0, 100));

export const addSearch = q => save('searches',
  [q, ...state.searches.filter(s => s.toLowerCase() !== q.toLowerCase())].slice(0, 12));

export async function createPlaylist(name) {
  const p = { id: crypto.randomUUID(), name: name.trim() || 'Nova playlist', cover: '', favorite: false, tracks: [], created: Date.now() };
  await db.put('playlists', p);
  playlists.push(p);
  changed();
  return p;
}

export async function savePlaylist(p) {
  await db.put('playlists', p);
  changed();
}

export async function deletePlaylist(id) {
  await db.del('playlists', id);
  playlists = playlists.filter(p => p.id !== id);
  changed();
}

export function addToPlaylist(p, track) {
  if (p.tracks.some(t => t.id === track.id)) return false;
  p.tracks.push(track);
  savePlaylist(p);
  return true;
}

export function move(list, from, to) {
  if (to < 0 || to >= list.length) return list;
  const [x] = list.splice(from, 1);
  list.splice(to, 0, x);
  return list;
}
