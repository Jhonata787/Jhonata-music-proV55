// Internet Archive: só itens que declaram licença Creative Commons ou domínio público.
import { json, qs } from './util.js';

const LICENSED = 'mediatype:audio AND licenseurl:(*creativecommons.org*) AND format:(MP3)';
const clean = q => q.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
const first = v => Array.isArray(v) ? v[0] : v;
const cover = id => `https://archive.org/services/img/${encodeURIComponent(id)}`;

async function items(query, sort = 'downloads desc', rows = 12, page = 0) {
  const p = new URLSearchParams(qs({ q: query ? `${LICENSED} AND (${query})` : LICENSED, rows, page: page + 1, output: 'json' }));
  for (const f of ['identifier', 'title', 'creator']) p.append('fl[]', f);
  p.append('sort[]', sort);
  const data = await json(`https://archive.org/advancedsearch.php?${p}`);
  return data.response?.docs || [];
}

const seconds = v => !v ? 0 : String(v).split(':').reduce((n, x) => n * 60 + Number(x), 0) || 0;

async function files(id, limit = 100) {
  const data = await json(`https://archive.org/metadata/${encodeURIComponent(id)}`);
  const m = data.metadata || {};
  if (!/creativecommons\.org/.test(first(m.licenseurl) || '') || m['access-restricted-item']) return [];
  return (data.files || []).filter(f => /MP3/i.test(f.format) && f.private !== 'true').slice(0, limit).map(f => {
    const path = `${encodeURIComponent(id)}/${f.name.split('/').map(encodeURIComponent).join('/')}`;
    return {
      id: `archive:${id}/${f.name}`, source: 'archive', sourceName: 'Internet Archive',
      title: f.title || f.name.replace(/\.mp3$/i, ''), artist: f.artist || f.creator || first(m.creator) || 'Desconhecido',
      album: first(m.title) || id, duration: seconds(f.length), cover: cover(id),
      stream: `https://archive.org/download/${path}`,
      // o APK não sofre CORS e usa /download/ (o /cors/ costuma cortar arquivos inteiros)
      download: `https://archive.org/${globalThis.JMNative ? 'download' : 'cors'}/${path}`,
      downloadAlt: `https://archive.org/${globalThis.JMNative ? 'cors' : 'download'}/${path}`,
      license: first(m.licenseurl), page: `https://archive.org/details/${encodeURIComponent(id)}`
    };
  });
}

const album = d => ({
  id: `archive:al:${d.identifier}`, source: 'archive', type: 'album', ref: d.identifier,
  title: first(d.title) || d.identifier, subtitle: first(d.creator) || 'Internet Archive', cover: cover(d.identifier)
});

async function creators(q, page) {
  const docs = await items(q ? `creator:(${clean(q)})` : 'collection:(netlabels)', 'downloads desc', 60, page);
  const map = new Map();
  for (const d of docs) {
    const name = first(d.creator);
    if (!name || map.has(name)) continue;
    map.set(name, { id: `archive:ar:${name}`, source: 'archive', type: 'artist', ref: name, title: name, subtitle: 'Internet Archive', cover: cover(d.identifier) });
  }
  return [...map.values()];
}

async function expand(docs, perItem) {
  const done = await Promise.allSettled(docs.map(d => files(d.identifier, perItem)));
  return done.flatMap(r => r.status === 'fulfilled' ? r.value : []);
}

export default {
  id: 'archive', name: 'Internet Archive', enabled: () => true,
  search: async (q, page = 0) => expand(await items(clean(q), 'downloads desc', 10, page), 10),
  popular: async (page = 0) => expand(await items('collection:(netlabels)', 'downloads desc', 10, page), 6),
  newest: async () => expand(await items('collection:(netlabels)', 'publicdate desc', 6), 2),
  albums: async q => (await items(q ? clean(q) : 'collection:(netlabels)', 'downloads desc', 30)).map(album),
  artists: (q, page = 0) => creators(q, page),
  async open(c) {
    if (c.type !== 'artist') return files(c.ref);
    return expand(await items(`creator:"${c.ref.replace(/["\\]/g, ' ')}"`, 'downloads desc', 25), 30);
  }
};
