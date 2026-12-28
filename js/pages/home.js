import * as api from '../providers/index.js';
import { state, playlists } from '../library.js';
import { saved } from '../downloads.js';
import { trackList, shelf, section, skeleton, empty, esc, coverOf } from '../ui.js';
import { icon } from '../icons.js';

export const GENRES = [
  ['Funk brasileiro', 'brazilian funk'], ['Trap', 'trap'], ['Rap', 'rap'], ['Hip-hop', 'hip hop'],
  ['Sertanejo', 'sertanejo'], ['Sertanejo universitário', 'sertanejo universitario'], ['Pagode', 'pagode'],
  ['Samba', 'samba'], ['Gospel', 'gospel'], ['Eletrônica', 'electronic'], ['Pop internacional', 'pop'],
  ['Pop brasileiro', 'mpb'], ['Rock', 'rock'], ['Reggae', 'reggae'], ['Forró', 'forro'], ['Piseiro', 'piseiro'],
  ['Clássica', 'classical'], ['Lo-fi', 'lofi'], ['Phonk', 'phonk'], ['K-pop', 'kpop'], ['Japonesa', 'japanese'],
  ['Internacional', 'world'], ['Trilhas sonoras', 'soundtrack'], ['Instrumentais', 'instrumental'], ['Remixes', 'remix']
];

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };

export default async function home(el, alive) {
  const recent = state.history.slice(0, 5);
  const fav = playlists.filter(p => p.favorite);
  el.innerHTML = `
    <header class="top brand"><img src="icons/icon-192.png" alt=""><div><h1>Jhônata Music</h1><small>${greeting()}, ${esc(state.profile.name)}</small></div>
      <a class="btn" href="#/settings" aria-label="Configurações">${icon('gear')}</a></header>
    <div class="chips">${GENRES.map(([n, q]) => `<a href="#/search/${encodeURIComponent(q)}">${n}</a>`).join('')}</div>
    ${recent.length ? section('Tocadas recentemente', trackList(recent)) : ''}
    ${fav.length ? section('Suas playlists favoritas', shelf(fav.map(p => ({ id: `local:${p.id}`, type: 'playlist', title: p.name, subtitle: `${p.tracks.length} faixas`, cover: p.cover || coverOf(p.tracks[0] || {}) })))) : ''}
    <div id="s-rec"></div><div id="s-pop">${skeleton()}</div><div id="s-new">${skeleton()}</div>
    <div id="s-alb"></div><div id="s-art"></div><div id="s-dl"></div>`;

  if (!navigator.onLine) {
    el.querySelector('#s-pop').innerHTML = empty(`Você está offline. ${saved.size} música(s) baixada(s).`, '<a class="pill" href="#/library/baixadas">Ouvir baixadas</a>');
    el.querySelector('#s-new').innerHTML = '';
    return;
  }

  const fill = (id, html) => { const n = el.querySelector(id); if (n && alive()) n.innerHTML = html; };

  // recomendadas: busca pelos artistas que você mais ouviu
  const top = state.history[0]?.artist;
  if (top) api.searchTracks(top, 0).then(r => {
    const seen = new Set(state.history.map(t => t.id));
    const rec = r.items.filter(t => !seen.has(t.id)).slice(0, 6);
    if (rec.length) fill('#s-rec', section('Recomendadas para você', trackList(rec)));
  });

  api.popular().then(r => {
    fill('#s-pop', section('Populares', r.items.length ? trackList(r.items.slice(0, 10)) : empty('Nenhuma fonte respondeu agora.', '<button class="pill" data-act="reload">Tentar de novo</button>')));
    const free = r.items.filter(t => t.download).slice(0, 6);
    if (free.length) fill('#s-dl', section('Liberadas para baixar', trackList(free)));
  });
  api.newest().then(r => fill('#s-new', r.items.length ? section('Lançamentos', trackList(r.items.slice(0, 8))) : ''));
  api.albums('').then(r => {
    const al = r.items.filter(x => x.type === 'album'), pl = r.items.filter(x => x.type === 'playlist');
    fill('#s-alb', (al.length ? section('Álbuns em destaque', shelf(al.slice(0, 14))) : '') +
      (pl.length ? section('Playlists recomendadas', shelf(pl.slice(0, 14))) : ''));
  });
  Promise.all([api.artists(''), api.popular()]).then(([a, p]) => {
    const fromTracks = p.items.filter(t => t.source === 'audius' && t.artistRef).map(t => ({
      id: `audius:ar:${t.artistRef}`, source: 'audius', type: 'artist', ref: t.artistRef, title: t.artist, subtitle: 'Audius', cover: t.cover
    }));
    const list = [...new Map([...a.items, ...fromTracks].map(x => [x.id, x])).values()].slice(0, 14);
    if (list.length) fill('#s-art', section('Artistas populares', shelf(list)));
  });
}
