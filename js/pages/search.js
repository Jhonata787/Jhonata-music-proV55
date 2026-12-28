import * as api from '../providers/index.js';
import { state, playlists, save, addSearch } from '../library.js';
import { saved } from '../downloads.js';
import { trackList, shelf, section, skeleton, empty, esc } from '../ui.js';
import { GENRES } from './home.js';

const memo = { q: '', tracks: [], albums: [], artists: [], failed: [], page: 0, more: true };
let run = 0, timer;

const norm = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function suggestions(q) {
  const pool = [...state.searches, ...GENRES.map(g => g[0]),
    ...state.history.flatMap(t => [t.artist, t.title]), ...state.favorites.map(t => t.artist)];
  return [...new Set(pool)].filter(s => q && norm(s).includes(norm(q)) && norm(s) !== norm(q)).slice(0, 5);
}

// busca no que está no aparelho (funciona offline)
function local(q) {
  const n = norm(q);
  const hit = t => norm(`${t.title} ${t.artist} ${t.album}`).includes(n);
  return {
    tracks: [...saved.values()].map(r => r.track).filter(hit),
    lists: playlists.filter(p => norm(p.name).includes(n))
      .map(p => ({ id: `local:${p.id}`, type: 'playlist', title: p.name, subtitle: `${p.tracks.length} faixas`, cover: p.cover }))
  };
}

function paint(box) {
  const l = local(memo.q);
  const mine = (l.lists.length ? section('Suas playlists', shelf(l.lists)) : '');
  if (!navigator.onLine) {
    box.innerHTML = mine + (l.tracks.length ? section('Baixadas', trackList(l.tracks)) : empty('Offline: nada baixado corresponde à busca.'));
    return;
  }
  box.innerHTML = mine
    + (memo.failed.length ? `<p class="warn">Sem resposta: ${esc(memo.failed.join(', '))}. Mostrando as demais fontes.</p>` : '')
    + (memo.artists.length ? section('Artistas e bandas', shelf(memo.artists)) : '')
    + (memo.albums.length ? section('Álbuns e playlists', shelf(memo.albums)) : '')
    + (memo.tracks.length ? section('Músicas', trackList(memo.tracks)) : empty('Nenhuma música encontrada nas fontes livres.'))
    + (memo.tracks.length && memo.more ? '<button class="pill wide" data-more>Carregar mais</button>' : '');
  box.querySelector('[data-more]')?.addEventListener('click', async e => {
    e.target.textContent = 'Carregando…';
    const mine = run;
    const r = await api.searchTracks(memo.q, ++memo.page);
    if (mine !== run) return;
    const before = memo.tracks.length;
    memo.tracks = [...new Map([...memo.tracks, ...r.items].map(t => [t.id, t])).values()];
    memo.more = memo.tracks.length > before;
    paint(box);
  });
}

async function search(q, box) {
  const id = ++run;
  Object.assign(memo, { q, tracks: [], albums: [], artists: [], failed: [], page: 0, more: true });
  if (!navigator.onLine) return paint(box);
  box.innerHTML = skeleton(6);
  const [t, al, ar] = await Promise.all([api.searchTracks(q, 0), api.albums(q), api.artists(q)]);
  if (id !== run || !box.isConnected) return;
  Object.assign(memo, { tracks: t.items, albums: al.items.slice(0, 18), artists: ar.items.slice(0, 14), failed: t.failed });
  paint(box);
}

export default function searchPage(el, alive, arg) {
  if (arg) memo.q = arg, memo.tracks = [];
  el.innerHTML = `<header class="top"><h1>Buscar</h1></header>
    <form class="searchbar"><input type="search" name="q" placeholder="Música, artista, álbum, gênero ou playlist" value="${esc(memo.q)}" autocomplete="off"></form>
    <div id="sug" class="chips"></div><div id="res"></div>`;
  const form = el.querySelector('form'), box = el.querySelector('#res'), sug = el.querySelector('#sug');

  const idle = () => {
    box.innerHTML = state.searches.length
      ? section('Pesquisas recentes', `<div class="chips wrap">${state.searches.map(s => `<a href="#/search/${encodeURIComponent(s)}">${esc(s)}</a>`).join('')}</div><button class="pill ghost" data-clear>Limpar histórico</button>`)
      : empty('Digite para pesquisar em todas as fontes.');
    box.querySelector('[data-clear]')?.addEventListener('click', () => save('searches', []).then(idle));
  };

  form.q.addEventListener('input', () => {
    const q = form.q.value.trim();
    sug.innerHTML = suggestions(q).map(s => `<button type="button">${esc(s)}</button>`).join('');
    clearTimeout(timer);
    if (q.length < 2) { run++; memo.q = q; return idle(); }
    timer = setTimeout(() => search(q, box), 450);
  });
  sug.addEventListener('click', e => {
    if (e.target.tagName !== 'BUTTON') return;
    form.q.value = e.target.textContent;
    sug.innerHTML = '';
    form.requestSubmit();
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const q = form.q.value.trim();
    clearTimeout(timer);
    if (!q) return;
    addSearch(q);
    search(q, box);
    form.q.blur();
  });

  if (arg) { addSearch(arg); search(arg, box); }
  else if (memo.q.length >= 2 && memo.tracks.length) paint(box);
  else idle();
}
