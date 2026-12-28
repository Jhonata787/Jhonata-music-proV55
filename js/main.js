import * as lib from './library.js';
import * as dl from './downloads.js';
import * as P from './player.js';
import { native } from './native.js';
import equalizer from './pages/equalizer.js';
import browse from './pages/browse.js';
import { icon } from './icons.js';
import { esc, time, img, coverOf, getList, resetLists, toast, sheet, closeSheet, ask, bytes } from './ui.js';
import home from './pages/home.js';
import search from './pages/search.js';
import collection from './pages/collection.js';
import library from './pages/library.js';
import downloads from './pages/downloads.js';
import profile from './pages/profile.js';
import settings from './pages/settings.js';

const $ = s => document.querySelector(s);
const view = $('#view'), mini = $('#mini'), full = $('#full');
const PAGES = { home, search, c: collection, library, downloads, profile, settings, equalizer, browse };
const NAV = [['home', 'Início', 'home'], ['search', 'Buscar', 'search'], ['library', 'Biblioteca', 'library'],
  ['downloads', 'Downloads', 'download'], ['profile', 'Perfil', 'user']];
let visit = 0;

const route = () => { const [, page = 'home', ...rest] = location.hash.split('/'); return [PAGES[page] ? page : 'home', decodeURIComponent(rest.join('/'))]; };

async function render(keepScroll = false) {
  const [page, arg] = route();
  const id = ++visit;
  const y = scrollY;
  resetLists();
  // cada visita ganha um container novo: respostas atrasadas não sujam a tela atual
  const el = document.createElement('div');
  el.className = 'page';
  if (keepScroll) el.style.animation = 'none';
  view.replaceChildren(el);
  $('#nav').innerHTML = NAV.map(([k, n, i]) => `<a href="#/${k}" class="${k === page ? 'on' : ''}">${icon(i)}<span>${n}</span></a>`).join('');
  await PAGES[page](el, () => id === visit, arg || undefined);
  scrollTo(0, keepScroll ? y : 0);
}

function applyTheme() {
  document.documentElement.dataset.theme = lib.state.settings.theme;
  document.documentElement.style.setProperty('--accent', lib.state.profile.color);
}

// ---- player ----
function paintMini() {
  const t = P.current();
  mini.hidden = !t;
  document.body.classList.toggle('has-mini', !!t);
  if (!t) return;
  mini.innerHTML = `<button class="row" data-act="open-player">${img(coverOf(t))}
    <span class="info"><strong>${esc(t.title)}</strong><small>${P.player.loading ? 'Carregando…' : esc(t.artist)}</small></span></button>
    <button class="btn" data-act="toggle" aria-label="Tocar ou pausar">${icon(P.audio.paused ? 'play' : 'pause')}</button>
    <button class="btn" data-act="next" aria-label="Próxima">${icon('next')}</button><i id="miniBar"></i>`;
}

function paintFull() {
  const t = P.current();
  if (full.hidden || !t) return;
  const { shuffle, repeat, queue, index, local } = P.player;
  full.innerHTML = `<div class="now">
    <button class="btn" data-act="close-player" aria-label="Fechar">${icon('down')}</button>
    ${img(coverOf(t), 'cover big')}
    <h2>${esc(t.title)}</h2><p>${esc(t.artist)}</p>
    <small class="${local ? 'ok' : ''}">${local ? 'Tocando do aparelho (offline)' : `Streaming · ${esc(t.sourceName)}`}</small>
    <input type="range" id="seek" min="0" max="1000" value="0" aria-label="Progresso">
    <div class="times"><span id="tNow">0:00</span><span id="tAll">${time(P.audio.duration || t.duration)}</span></div>
    <div class="controls">
      <button class="btn ${shuffle ? 'on' : ''}" data-act="shuffle" aria-label="Aleatório">${icon('shuffle')}</button>
      <button class="btn" data-act="prev" aria-label="Anterior">${icon('prev')}</button>
      <button class="btn play" data-act="toggle" aria-label="Tocar ou pausar">${icon(P.audio.paused ? 'play' : 'pause')}</button>
      <button class="btn" data-act="next" aria-label="Próxima">${icon('next')}</button>
      <button class="btn ${repeat !== 'off' ? 'on' : ''}" data-act="repeat" aria-label="Repetir">${icon('repeat')}${repeat === 'one' ? '<sup>1</sup>' : ''}</button>
    </div>
    <p class="mode">${shuffle ? 'Aleatório · ' : ''}${{ off: 'Sem repetição', all: 'Repetindo a fila', one: 'Repetindo a música' }[repeat]}</p>
    <label class="vol">Volume<input type="range" id="vol" min="0" max="1" step="0.01" value="${P.audio.volume}"></label>
    <div class="actions">
      <button class="btn" data-act="fav" aria-label="Favoritar">${icon('heart', lib.isFav(t.id))}</button>
      ${dl.isSaved(t.id) ? `<span class="badge ok">${icon('check')}</span>` : t.download ? `<button class="btn" data-act="download" aria-label="Baixar">${icon('download')}</button>` : ''}
      <button class="btn" data-act="menu" aria-label="Opções">${icon('more')}</button>
    </div>
    ${native ? '<a class="pill ghost" href="#/equalizer">Equalizador</a>' : ''}
    <h3>Fila (${queue.length})</h3>
    <ul class="queue">${queue.map((q, i) => `<li class="${i === index ? 'playing' : ''}">
      <button class="row" data-act="jump" data-q="${i}">${img(coverOf(q))}<span class="info"><strong>${esc(q.title)}</strong><small>${esc(q.artist)}</small></span></button>
      ${i === index ? '' : `<button class="btn small" data-act="dequeue" data-q="${i}" aria-label="Tirar da fila">${icon('close')}</button>`}</li>`).join('')}</ul>
  </div>`;
  progress();
}

function progress() {
  const d = P.audio.duration, f = Number.isFinite(d) && d ? P.audio.currentTime / d : 0;
  const bar = $('#miniBar'), seek = $('#seek');
  if (bar) bar.style.width = `${f * 100}%`;
  const vol = $('#vol');
  if (vol && !vol.matches(':active')) vol.value = P.audio.volume;
  if (seek && !seek.matches(':active')) {
    seek.value = f * 1000;
    $('#tNow').textContent = time(P.audio.currentTime) === '--:--' ? '0:00' : time(P.audio.currentTime);
  }
}

// ---- menu da música ----
function trackMenu(t) {
  sheet(`<h3>${esc(t.title)}</h3><p class="note">${esc(t.artist)}${t.album ? ' · ' + esc(t.album) : ''} · ${esc(t.sourceName)}</p>
    <button data-m="queue">Adicionar à fila</button>
    <button data-m="fav">${lib.isFav(t.id) ? 'Remover das favoritas' : 'Favoritar'}</button>
    <button data-m="playlist">Adicionar a uma playlist</button>
    ${dl.isSaved(t.id) ? `<button data-m="remove">Remover download (${bytes(dl.saved.get(t.id).size)})</button>`
      : t.download ? '<button data-m="download">Baixar</button>' : '<p class="note">Download não autorizado por esta fonte.</p>'}
    ${/^https:\/\//.test(t.page) ? `<a href="${esc(t.page)}" target="_blank" rel="noopener">Ver na fonte</a>` : ''}
    ${/^https?:\/\//.test(t.license) ? `<a href="${esc(t.license)}" target="_blank" rel="noopener">Ver licença</a>` : ''}
    <button data-m="close">Fechar</button>`);
  $('#sheet .panel').onclick = e => {
    const m = e.target.dataset.m;
    if (!m) return;
    closeSheet();
    if (m === 'queue') { P.enqueue(t); toast('Na fila.'); }
    if (m === 'fav') lib.toggleFav(t);
    if (m === 'download') dl.start(t);
    if (m === 'remove') dl.remove(t.id);
    if (m === 'playlist') pickPlaylist(t);
  };
}

function pickPlaylist(t) {
  sheet(`<h3>Adicionar a</h3>${lib.playlists.map(p => `<button data-p="${esc(p.id)}">${esc(p.name)}</button>`).join('')}
    <button data-p="new">Nova playlist…</button><button data-p="">Cancelar</button>`);
  $('#sheet .panel').onclick = async e => {
    const id = e.target.dataset.p;
    if (id === undefined) return;
    closeSheet();
    if (!id) return;
    let p = lib.playlists.find(x => x.id === id);
    if (id === 'new') { const name = await ask('Nome da playlist'); if (!name) return; p = await lib.createPlaylist(name); }
    toast(lib.addToPlaylist(p, t) ? `Adicionada a ${p.name}.` : 'Já está nessa playlist.');
  };
}

// ---- eventos ----
document.addEventListener('click', e => {
  if (e.target.id === 'sheet') return closeSheet();
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  const li = b.closest('[data-list]');
  const list = li ? getList(li.dataset.list) : null;
  const track = list ? list[Number(li.dataset.i)] : P.current();
  ({
    play: () => P.playList(list, Number(li.dataset.i)),
    download: () => dl.start(track),
    cancel: () => dl.cancel(b.dataset.id),
    undownload: () => { if (confirm('Remover este download?')) dl.remove(b.dataset.id); },
    menu: () => trackMenu(track),
    fav: () => lib.toggleFav(track),
    toggle: P.toggle, next: () => P.next(), prev: P.prev,
    shuffle: P.toggleShuffle, repeat: P.cycleRepeat,
    jump: () => P.jump(Number(b.dataset.q)),
    dequeue: () => P.dequeue(Number(b.dataset.q)),
    'open-player': () => { full.hidden = false; history.pushState({ player: true }, ''); paintFull(); },
    'close-player': () => history.back(),
    reload: () => render()
  })[act]?.();
});

addEventListener('popstate', () => { full.hidden = true; });
document.addEventListener('input', e => {
  if (e.target.id === 'seek') P.seek(e.target.value / 1000);
  if (e.target.id === 'vol') P.setVolume(Number(e.target.value));
});

addEventListener('hashchange', () => { full.hidden = true; render(); });
addEventListener('jm:player', () => {
  paintMini(); paintFull();
  view.querySelectorAll('li[data-list]').forEach(li =>
    li.classList.toggle('playing', getList(li.dataset.list)[li.dataset.i]?.id === P.current()?.id));
});
P.audio.addEventListener('timeupdate', progress);

// a busca se atualiza sozinha; redesenhar apagaria o que está sendo digitado
let pending;
addEventListener('jm:library', () => {
  applyTheme();
  clearTimeout(pending);
  pending = setTimeout(() => {
    const [page] = route();
    if (['library', 'downloads', 'profile', 'c'].includes(page)) render(true);
    else refreshDownloadButtons();
    paintFull();
  }, 30);
});

function refreshDownloadButtons() {
  view.querySelectorAll('li[data-list]').forEach(li => {
    const t = getList(li.dataset.list)[li.dataset.i];
    const node = li.querySelector('.dl, [data-act="download"]');
    if (!t || !node) return;
    if (dl.isSaved(t.id)) node.outerHTML = `<span class="badge ok">${icon('check')}</span>`;
    else if (dl.active.has(t.id) && dl.active.get(t.id).status !== 'error')
      node.outerHTML = `<button class="btn dl" data-act="cancel" data-id="${esc(t.id)}" aria-label="Cancelar download"><b data-pct="${esc(t.id)}">0%</b></button>`;
    else node.outerHTML = `<button class="btn" data-act="download" aria-label="Baixar">${icon('download')}</button>`;
  });
}

addEventListener('jm:download', e => {
  const job = dl.active.get(e.detail);
  if (!job) return;
  const sel = CSS.escape(e.detail);
  document.querySelectorAll(`[data-pct="${sel}"]`).forEach(n => { n.textContent = `${job.pct}%`; });
  document.querySelectorAll(`[data-size="${sel}"]`).forEach(n => { n.textContent = bytes(job.loaded); });
  document.querySelectorAll(`[data-bar="${sel}"]`).forEach(n => { n.value = job.pct; });
});
addEventListener('jm:toast', e => toast(e.detail));

const net = () => { $('#offline').hidden = navigator.onLine; };
addEventListener('online', () => { net(); render(); });
addEventListener('offline', () => { net(); render(); });

(async () => {
  try {
    await lib.load();
    await dl.load();
  } catch {
    toast('Armazenamento indisponível (aba anônima?). Downloads e playlists não serão salvos.');
  }
  applyTheme();
  net();
  P.init();
  await render();
  $('#splash').remove();
  // no APK os arquivos já são locais
  if (!native) navigator.serviceWorker?.register('sw.js').catch(() => toast('Modo offline indisponível neste navegador.'));
})();
