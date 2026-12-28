// Espelho do PlaybackService: a fila e a reprodução vivem no Android.
import { native } from './native.js';
import { state, save, addHistory } from './library.js';
import { resolveStream } from './providers/index.js';

const MAX_QUEUE = 200; // limite do transporte entre interface e serviço

export const audio = Object.assign(new EventTarget(), { paused: true, duration: NaN, currentTime: 0, volume: 1 });
export const player = { queue: [], index: -1, shuffle: false, repeat: 'off', local: false, loading: false };
export const current = () => player.queue[player.index];

const emit = () => dispatchEvent(new Event('jm:player'));
const tick = () => audio.dispatchEvent(new Event('timeupdate'));
let remembered = '';
let sentAudio = '';

const item = async t => ({
  id: t.id, url: await resolveStream(t, state.settings.quality),
  title: t.title, artist: t.artist, album: t.album || '', art: t.cover || '', track: t
});

export async function playList(tracks, index = 0) {
  if (!tracks.length) return;
  const start = Math.max(0, index - MAX_QUEUE / 2);
  const slice = tracks.slice(start, start + MAX_QUEUE);
  Object.assign(player, { queue: slice, index: index - start, loading: true });
  emit();
  native.play(JSON.stringify(await Promise.all(slice.map(item))), index - start);
}

export async function enqueue(track) {
  if (!current()) return playList([track]);
  native.add(JSON.stringify(await item(track)));
}

export const toggle = () => native.toggle();
export const next = () => native.next();
export const prev = () => native.prev();
export const jump = i => native.jump(i);
export const dequeue = i => native.removeAt(i);
export const toggleShuffle = () => native.setShuffle(!player.shuffle);
export const cycleRepeat = () => native.setRepeat({ off: 'all', all: 'one', one: 'off' }[player.repeat]);
export function setVolume(v) { audio.volume = v; native.setVolume(v); }
export function seek(fraction) { if (Number.isFinite(audio.duration)) native.seek(fraction * audio.duration * 1000); }

function sendSettings() {
  const { enabled, normalize, gains } = state.settings.eq;
  const json = JSON.stringify({ enabled, normalize, gains, autoplay: state.settings.autoplay });
  if (json !== sentAudio) native.setAudio(sentAudio = json);
}

/** Chamado depois que a biblioteca carregou. */
export function init() {
  window.JMState = s => {
    Object.assign(player, { queue: s.queue, index: s.index, shuffle: s.shuffle, repeat: s.repeat, local: s.local, loading: s.loading });
    Object.assign(audio, { paused: !s.playing, duration: s.duration / 1000 || NaN, currentTime: s.position / 1000, volume: s.volume });
    const t = current();
    if (t && s.playing && t.id !== remembered) { remembered = t.id; addHistory(t); }
    emit();
    tick();
  };
  window.JMTick = (position, duration, volume) => {
    Object.assign(audio, { currentTime: position / 1000, duration: duration / 1000 || NaN, volume });
    tick();
  };
  addEventListener('jm:library', sendSettings);
  sendSettings();
  native.ready();
}
