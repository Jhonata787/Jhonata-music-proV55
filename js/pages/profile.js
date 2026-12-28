import { state, playlists, save } from '../library.js';
import { saved } from '../downloads.js';
import { header, esc, img, ask, shrink, section, trackList, empty } from '../ui.js';

const COLORS = ['#ff8a3d', '#ffc814', '#38d39f', '#4ea8ff', '#ff5d8f'];

export default function profile(el) {
  const p = state.profile;
  el.innerHTML = header('Perfil') + `
    <div class="hero">${img(p.photo || 'icons/icon-192.png', 'cover round')}<h1>${esc(p.name)}</h1>
      <div class="actions"><button class="pill ghost" data-name>Mudar nome</button>
      <label class="pill ghost">Trocar foto<input type="file" accept="image/*" hidden></label></div>
      <div class="swatches">${COLORS.map(c => `<button style="background:${c}" data-color="${c}" class="${p.color === c ? 'on' : ''}" aria-label="Cor ${c}"></button>`).join('')}</div></div>
    <div class="stats">
      <a href="#/library/favoritas"><b>${state.favorites.length}</b>favoritas</a>
      <a href="#/library/playlists"><b>${playlists.length}</b>playlists</a>
      <a href="#/library/baixadas"><b>${saved.size}</b>baixadas</a></div>
    <a class="pill wide" href="#/settings">Configurações</a>
    ${section('Histórico musical', state.history.length ? trackList(state.history.slice(0, 10)) : empty('Nada tocado ainda.'))}`;
  const update = patch => save('profile', { ...state.profile, ...patch });
  el.querySelector('[data-name]').onclick = async () => { const n = await ask('Seu nome', p.name); if (n) update({ name: n }); };
  el.querySelector('input[type=file]').onchange = async e => { const f = e.target.files[0]; if (f) update({ photo: await shrink(f, 256) }); };
  el.querySelectorAll('[data-color]').forEach(b => b.onclick = () => update({ color: b.dataset.color }));
}
