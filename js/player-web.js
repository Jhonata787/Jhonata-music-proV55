// Um único <audio> para online e offline.
import { state, save, addHistory } from './library.js';
import { isSaved, getRecord, saved } from './downloads.js';
import { resolveStream } from './providers/index.js';

export const audio = new Audio();
audio.preload = 'auto';

export const player = { queue: [], index: -1, shuffle: false, repeat: 'off', local: false, loading: false };
let order = [];       // ordem de reprodução (índices da fila)
let blobUrl = '';
let failures = 0;
let ticket = 0;       // descarta carregamentos antigos

export const current = () => player.queue[player.index];
const emit = () => dispatchEvent(new Event('jm:player'));
const toast = m => dispatchEvent(new CustomEvent('jm:toast', { detail: m }));

function buildOrder() {
  order = player.queue.map((_, i) => i);
  if (!player.shuffle) return;
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const at = order.indexOf(player.index);
  if (at > 0) [order[0], order[at]] = [order[at], order[0]];
}

export function playList(tracks, index = 0) {
  if (!tracks.length) return;
  player.queue = [...tracks];
  player.index = index;
  buildOrder();
  failures = 0;
  return loadCurrent();
}

async function loadCurrent() {
  const track = current();
  if (!track) return;
  const mine = ++ticket;
  audio.pause();
  player.loading = true;
  emit();
  try {
    let src, local = false;
    const rec = isSaved(track.id) ? await getRecord(track.id) : null;
    if (rec) {
      src = URL.createObjectURL(rec.blob);
      local = true;
    } else {
      if (!navigator.onLine) throw new Error('sem internet e a música não foi baixada');
      src = await resolveStream(track, state.settings.quality);
    }
    if (mine !== ticket) { if (local) URL.revokeObjectURL(src); return; }
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = local ? src : '';
    player.local = local;
    audio.src = src;
    audio.volume = state.settings.volume;
    player.loading = false;
    mediaSession(track);
    emit();
    await audio.play();
    failures = 0;
    addHistory(track);
  } catch (e) {
    if (mine !== ticket) return;
    player.loading = false;
    emit();
    if (e.name === 'NotAllowedError') return; // navegador exige toque: basta apertar play
    if (e.name === 'AbortError') return;
    skipBroken(e.message);
  }
}

function skipBroken(reason) {
  toast(`Não foi possível tocar: ${reason || 'arquivo indisponível'}`);
  if (++failures < 3 && failures < player.queue.length) next(false);
}

audio.addEventListener('error', () => { if (audio.src) skipBroken('arquivo indisponível na fonte'); });

export function toggle() {
  if (!current()) return;
  if (!audio.src) return loadCurrent();
  audio.paused ? audio.play().catch(() => {}) : audio.pause();
}

export function next(manual = true) {
  if (!player.queue.length) return;
  let at = order.indexOf(player.index) + 1;
  if (at >= order.length) {
    if (player.repeat !== 'all' && !manual) return;
    at = 0;
  }
  player.index = order[at];
  return loadCurrent();
}

export function prev() {
  if (!player.queue.length) return;
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  const at = order.indexOf(player.index);
  player.index = order[(at - 1 + order.length) % order.length];
  return loadCurrent();
}

audio.addEventListener('ended', () => {
  if (player.repeat === 'one') { audio.currentTime = 0; audio.play(); return; }
  if (state.settings.autoplay) next(false);
});

export function jump(i) { player.index = i; return loadCurrent(); }

export function enqueue(track) {
  if (!current()) return playList([track]);
  player.queue.push(track);
  order.push(player.queue.length - 1);
  emit();
}

export function dequeue(i) {
  if (i === player.index) return;
  player.queue.splice(i, 1);
  order = order.filter(x => x !== i).map(x => x > i ? x - 1 : x);
  if (i < player.index) player.index--;
  emit();
}

export function toggleShuffle() { player.shuffle = !player.shuffle; buildOrder(); emit(); }
export function cycleRepeat() {
  player.repeat = { off: 'all', all: 'one', one: 'off' }[player.repeat];
  emit();
}
export function setVolume(v) { audio.volume = v; save('settings', { ...state.settings, volume: v }); }
export function seek(fraction) { if (Number.isFinite(audio.duration)) audio.currentTime = fraction * audio.duration; }

function mediaSession(track) {
  if (!('mediaSession' in navigator)) return;
  const art = saved.get(track.id)?.coverUrl || track.cover || new URL('icons/icon-512.png', location.href).href;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title, artist: track.artist, album: track.album || '',
    artwork: [{ src: art, sizes: '512x512' }]
  });
  const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch { /* sem suporte */ } };
  set('play', () => audio.play());
  set('pause', () => audio.pause());
  set('previoustrack', prev);
  set('nexttrack', () => next());
  set('seekto', d => { audio.currentTime = d.seekTime; });
}

for (const ev of ['play', 'pause', 'durationchange']) audio.addEventListener(ev, () => {
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = audio.paused ? 'paused' : 'playing';
  emit();
});

export function init() {}
