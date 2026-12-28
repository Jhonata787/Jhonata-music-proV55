// Álbum, artista ou playlist (remota ou local).
import { openCollection } from '../providers/index.js';
import { playlists, savePlaylist, deletePlaylist, move, state, hasItem, toggleItem } from '../library.js';
import { playList, toggleShuffle, player } from '../player.js';
import { trackList, skeleton, empty, esc, img, getItem, ask, shrink, coverOf } from '../ui.js';
import { icon } from '../icons.js';

const top = (title, sub, cover, actions) => `<a class="btn back" href="javascript:history.back()" aria-label="Voltar">${icon('back')}</a>
  <div class="hero">${img(cover)}<h1>${esc(title)}</h1><small>${esc(sub)}</small><div class="actions">${actions}</div></div>`;

const playButtons = '<button class="pill" data-go="play">Tocar tudo</button><button class="pill ghost" data-go="shuffle">Aleatório</button>';

function wire(el, tracks) {
  el.querySelector('[data-go="play"]')?.addEventListener('click', () => playList(tracks, 0));
  el.querySelector('[data-go="shuffle"]')?.addEventListener('click', () => {
    if (!tracks.length) return;
    if (!player.shuffle) toggleShuffle();
    playList(tracks, Math.floor(Math.random() * tracks.length));
  });
}

function localPlaylist(el, p, rerender) {
  el.innerHTML = top(p.name, `${p.tracks.length} faixas`, p.cover || coverOf(p.tracks[0] || {}), `${playButtons}
    <button class="btn" data-go="fav" aria-label="Favoritar">${icon('heart', p.favorite)}</button>
    <button class="pill ghost" data-go="rename">Renomear</button>
    <label class="pill ghost">Capa<input type="file" accept="image/*" hidden></label>
    <button class="btn" data-go="delete" aria-label="Excluir playlist">${icon('trash')}</button>`)
    + (p.tracks.length ? trackList(p.tracks, (t, i) => `
      <button class="btn small" data-move="${i}:-1" aria-label="Subir">${icon('up')}</button>
      <button class="btn small" data-move="${i}:1" aria-label="Descer">${icon('down')}</button>
      <button class="btn small" data-remove="${i}" aria-label="Remover">${icon('close')}</button>`)
      : empty('Playlist vazia. Use o menu de uma música para adicionar.', '<a class="pill" href="#/search">Buscar músicas</a>'));
  wire(el, p.tracks);
  const commit = () => savePlaylist(p).then(rerender);
  el.querySelector('[data-go="fav"]').onclick = () => { p.favorite = !p.favorite; commit(); };
  el.querySelector('[data-go="rename"]').onclick = async () => { const n = await ask('Renomear playlist', p.name); if (n) { p.name = n; commit(); } };
  el.querySelector('input[type=file]').onchange = async e => { const f = e.target.files[0]; if (f) { p.cover = await shrink(f); commit(); } };
  el.querySelector('[data-go="delete"]').onclick = () => {
    if (confirm(`Excluir a playlist "${p.name}"?`)) deletePlaylist(p.id).then(() => { location.hash = '#/library/playlists'; });
  };
  el.querySelectorAll('[data-move]').forEach(b => b.onclick = () => {
    const [i, d] = b.dataset.move.split(':').map(Number);
    move(p.tracks, i, i + d); commit();
  });
  el.querySelectorAll('[data-remove]').forEach(b => b.onclick = () => { p.tracks.splice(Number(b.dataset.remove), 1); commit(); });
}

const memo = new Map();

export default async function collection(el, alive, id) {
  if (id.startsWith('local:')) {
    const p = playlists.find(x => `local:${x.id}` === id);
    if (!p) { el.innerHTML = empty('Playlist não encontrada.'); return; }
    return localPlaylist(el, p, () => collection(el, alive, id));
  }
  const c = getItem(id) || [...state.albums, ...state.artists].find(x => x.id === id);
  if (!c) { el.innerHTML = empty('Abra este item pela busca ou pela biblioteca.', '<a class="pill" href="#/search">Buscar</a>'); return; }
  const key = c.type === 'artist' ? 'artists' : 'albums';
  const actions = () => `${playButtons}<button class="btn" data-go="save" aria-label="Salvar na biblioteca">${icon('heart', hasItem(key, c.id))}</button>`;
  el.innerHTML = top(c.title, c.subtitle, c.cover, '') + skeleton(6);
  let tracks = memo.get(id);
  try { tracks ||= await openCollection(c); }
  catch { if (alive()) el.innerHTML = top(c.title, c.subtitle, c.cover, '') + empty(navigator.onLine ? 'A fonte não respondeu.' : 'Precisa de internet para abrir.', '<button class="pill" data-act="reload">Tentar de novo</button>'); return; }
  if (!alive()) return;
  memo.set(id, tracks);
  el.innerHTML = top(c.title, c.subtitle, c.cover, actions()) + (tracks.length ? trackList(tracks) : empty('Sem faixas disponíveis.'));
  wire(el, tracks);
  el.querySelector('[data-go="save"]').onclick = e => toggleItem(key, c).then(() => { e.currentTarget?.blur?.(); collection(el, alive, id); });
}
