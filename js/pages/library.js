import { state, playlists, createPlaylist, save } from '../library.js';
import { saved, totalBytes } from '../downloads.js';
import { trackList, shelf, empty, header, ask, bytes, coverOf } from '../ui.js';
import { icon } from '../icons.js';

const TABS = [['baixadas', 'Baixadas'], ['favoritas', 'Favoritas'], ['playlists', 'Playlists'],
  ['albuns', 'Álbuns'], ['artistas', 'Artistas'], ['historico', 'Histórico']];

const none = text => empty(text, '<a class="pill" href="#/search">Buscar músicas</a>');

export const removeButton = t => `<button class="btn small" data-act="undownload" data-id="${t.id.replace(/"/g, '&quot;')}" aria-label="Remover download">${icon('trash')}</button>`;

export default function library(el, alive, tab = 'baixadas') {
  const views = {
    baixadas: () => saved.size
      ? `<p class="note">${saved.size} música(s) · ${bytes(totalBytes())} · disponíveis offline</p>` +
        trackList([...saved.values()].sort((a, b) => b.date - a.date).map(r => r.track), removeButton)
      : none('Nada baixado ainda.'),
    favoritas: () => state.favorites.length ? trackList(state.favorites) : none('Nenhuma favorita ainda.'),
    playlists: () => `<button class="pill wide" data-new>Nova playlist</button>` +
      shelf([...playlists].sort((a, b) => b.favorite - a.favorite).map(p => ({
        id: `local:${p.id}`, type: 'playlist', title: p.name, subtitle: `${p.tracks.length} faixas`, cover: p.cover || coverOf(p.tracks[0] || {})
      }))),
    albuns: () => state.albums.length ? shelf(state.albums) : none('Nenhum álbum salvo.'),
    artistas: () => state.artists.length ? shelf(state.artists) : none('Nenhum artista favorito.'),
    historico: () => state.history.length
      ? '<button class="pill ghost" data-clear>Limpar histórico</button>' + trackList(state.history)
      : none('Nada tocado ainda.')
  };
  const view = views[tab] || views.baixadas;
  el.innerHTML = header('Minha Biblioteca') +
    `<div class="chips tabs">${TABS.map(([k, n]) => `<a href="#/library/${k}" class="${k === tab ? 'on' : ''}">${n}</a>`).join('')}</div>` + view();
  el.querySelector('[data-new]')?.addEventListener('click', async () => {
    const name = await ask('Nome da playlist');
    if (name) { const p = await createPlaylist(name); location.hash = `#/c/${encodeURIComponent('local:' + p.id)}`; }
  });
  el.querySelector('[data-clear]')?.addEventListener('click', () => save('history', []));
}
