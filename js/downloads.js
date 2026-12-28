// Downloads reais: o arquivo inteiro é validado e só então gravado no IndexedDB.
import * as db from './db.js';
import { state, save, changed } from './library.js';
import { native } from './native.js';

const MAX_PARALLEL = 2;
export const saved = new Map();  // id -> registro sem o blob
export const active = new Map(); // id -> { track, pct, loaded, ctrl, status }
let running = 0;

const meta = ({ blob, coverBlob, ...rest }) => ({ ...rest, coverUrl: coverBlob ? URL.createObjectURL(coverBlob) : '' });
const emit = id => dispatchEvent(new CustomEvent('jm:download', { detail: id }));
const toast = m => dispatchEvent(new CustomEvent('jm:toast', { detail: m }));

const nativeStatus = id => JSON.parse(native.downloadStatus(id));
const savePending = () => save('pending', [...active.values()].filter(j => j.status !== 'error').map(j => j.track));
let poller;

export async function load() {
  let missing = 0;
  for (const rec of await db.all('downloads')) {
    if (!native) { saved.set(rec.id, meta(rec)); continue; }
    const st = nativeStatus(rec.id);
    if (st.state !== 'done') { missing++; await db.del('downloads', rec.id); continue; }
    saved.set(rec.id, { ...meta(rec), coverUrl: st.cover || '' });
  }
  if (missing) toast(`${missing} arquivo(s) indisponível(is) saíram de Baixadas.`);
  if (!native) return;
  // o download nativo continua com a interface fechada
  for (const track of state.pending) {
    if (!saved.has(track.id)) active.set(track.id, { track, pct: 0, loaded: 0, status: 'queued' });
  }
  if (active.size) poll();
}

function poll() {
  poller ||= setInterval(() => {
    let waiting = 0;
    for (const [id, job] of active) {
      if (job.status === 'error' || job.status === 'saving') continue;
      waiting++;
      const st = nativeStatus(id);
      if (st.state === 'done') { job.status = 'saving'; complete(id, job, { size: st.size }, st.cover); }
      else if (st.state === 'failed') fail(id, job, st.error);
      else if (st.state === 'none') { if ((job.misses = (job.misses || 0) + 1) > 5) fail(id, job, 'download interrompido'); }
      else {
        const started = job.status !== st.state;
        Object.assign(job, { status: st.state, pct: st.pct, loaded: st.loaded });
        if (started) changed();
        emit(id);
      }
    }
    if (!waiting) { clearInterval(poller); poller = undefined; }
  }, 700);
}

export const isSaved = id => saved.has(id);
export const totalBytes = () => [...saved.values()].reduce((n, r) => n + r.size, 0);
export const getRecord = id => db.get('downloads', id);

export function start(track) {
  if (saved.has(track.id)) return toast('Essa música já está baixada.');
  if (active.has(track.id) && active.get(track.id).status !== 'error') return;
  if (!track.download) return toast('A fonte não autoriza o download desta música.');
  if (!navigator.onLine) return toast('Sem internet para baixar.');
  if (state.settings.wifiOnly && navigator.connection?.type === 'cellular') return toast('Downloads só no Wi-Fi (veja Configurações).');
  active.set(track.id, { track, pct: 0, loaded: 0, ctrl: new AbortController(), status: 'queued' });
  navigator.storage?.persist?.();
  if (native) {
    native.download(track.id, track.download, track.downloadAlt || '', track.cover || '', state.settings.wifiOnly);
    savePending();
    poll();
  } else {
    changed();
    pump();
  }
}

export function cancel(id) {
  const job = active.get(id);
  if (!job) return;
  job.ctrl?.abort();
  native?.cancelDownload(id);
  active.delete(id);
  savePending();
}

export async function remove(id) {
  native?.removeDownload(id);
  await db.del('downloads', id);
  const rec = saved.get(id);
  if (rec?.coverUrl) URL.revokeObjectURL(rec.coverUrl);
  saved.delete(id);
  changed();
}

function pump() {
  for (const [id, job] of active) {
    if (running >= MAX_PARALLEL) return;
    if (job.status !== 'queued') continue;
    job.status = 'running';
    running++;
    fetchAndStore(id, job).finally(() => { running--; pump(); });
  }
}

async function readAll(res, job, id) {
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    job.loaded = loaded;
    job.pct = total ? Math.min(99, Math.round(loaded / total * 100)) : 0;
    emit(id);
  }
  // com compressão o content-length não bate, então só acusa arquivo menor
  if (total && !res.headers.get('content-encoding') && loaded < total) throw new Error('arquivo incompleto');
  const type = res.headers.get('content-type') || 'audio/mpeg';
  return new Blob(chunks, { type });
}

// mesma regra do AudioHeader.kt: o Jamendo rotula MP3 como text/html
export function isAudio(type, head) {
  const at = (offset, magic) => [...magic].every((c, i) => head[offset + i] === c.charCodeAt(0));
  if (['ID3', 'OggS', 'fLaC', 'RIFF'].some(m => at(0, m)) || at(4, 'ftyp')) return true;
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return true;
  return /^audio\/|octet-stream/i.test(type) && head[0] !== 0x3c && head[0] !== 0x7b;
}

async function fetchAudio(job, id) {
  let lastError;
  for (const url of [job.track.download, job.track.downloadAlt].filter(Boolean)) {
    try {
      const res = await fetch(url, { signal: job.ctrl.signal });
      if (!res.ok) throw new Error(`o servidor respondeu ${res.status}`);
      let blob = await readAll(res, job, id);
      if (blob.size < 1024) throw new Error('arquivo vazio');
      const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
      if (!isAudio(blob.type, head)) throw new Error('a fonte não devolveu um áudio');
      if (!/^audio|octet-stream/.test(blob.type)) blob = new Blob([blob], { type: 'audio/mpeg' });
      return blob;
    } catch (e) {
      if (job.ctrl.signal.aborted) throw e;
      lastError = e;
    }
  }
  throw lastError;
}

async function fetchCover(url, signal) {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal });
    return res.ok ? await res.blob() : null;
  } catch { return null; }
}

async function complete(id, job, file, coverUrl) {
  const { track } = job;
  const rec = { id, track, date: Date.now(), ...file };
  try {
    await db.put('downloads', rec);
  } catch (e) {
    return fail(id, job, e.name === 'QuotaExceededError' ? 'sem espaço no dispositivo' : e.message);
  }
  saved.set(id, coverUrl ? { ...meta(rec), coverUrl } : meta(rec));
  active.delete(id);
  savePending();
  await save('dlHistory', [{ id, title: track.title, artist: track.artist, date: rec.date, ok: true },
    ...state.dlHistory].slice(0, 100));
  toast(`Baixada: ${track.title}`);
  if (!native && state.settings.notify && globalThis.Notification?.permission === 'granted') {
    navigator.serviceWorker?.ready.then(r => r.showNotification('Download concluído', { body: track.title, icon: 'icons/icon-192.png' }));
  }
}

async function fail(id, job, message) {
  const { track } = job;
  job.status = 'error';
  job.error = message || 'conexão falhou';
  savePending();
  await save('dlHistory', [{ id, title: track.title, artist: track.artist, date: Date.now(), ok: false },
    ...state.dlHistory].slice(0, 100));
  toast(`Falha no download: ${job.error}`);
}

async function fetchAndStore(id, job) {
  try {
    const blob = await fetchAudio(job, id);
    const coverBlob = await fetchCover(job.track.cover, job.ctrl.signal);
    if (job.ctrl.signal.aborted) return;
    await complete(id, job, { blob, coverBlob, size: blob.size });
  } catch (e) {
    if (job.ctrl.signal.aborted) return;
    await fail(id, job, e.name === 'TypeError' ? 'conexão falhou ou a fonte bloqueou o acesso' : e.message);
  }
}
