import { state, save } from '../library.js';
import { saved, active, totalBytes, start } from '../downloads.js';
import { trackList, section, empty, header, esc, bytes } from '../ui.js';
import { removeButton } from './library.js';

let group = 'date';

function grouped(records) {
  if (group === 'date') return trackList(records.map(r => r.track), removeButton);
  const map = new Map();
  for (const r of records) {
    const k = (group === 'artist' ? r.track.artist : r.track.album) || 'Sem álbum';
    map.set(k, [...(map.get(k) || []), r.track]);
  }
  return [...map].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
    .map(([k, t]) => `<h3>${esc(k)}</h3>${trackList(t, removeButton)}`).join('');
}

export default function downloads(el) {
  const jobs = [...active.values()];
  const records = [...saved.values()].sort((a, b) => b.date - a.date);
  el.innerHTML = header('Downloads') + `<p class="note">${records.length} arquivo(s) · ${bytes(totalBytes())} usados</p>`
    + (jobs.length ? section('Em andamento', jobs.map(j => `
      <div class="job"><div><strong>${esc(j.track.title)}</strong>
        <small>${j.status === 'error' ? esc('Falhou: ' + j.error) : j.status === 'queued' ? 'Na fila' : `<span data-pct="${esc(j.track.id)}">${j.pct}%</span> · <span data-size="${esc(j.track.id)}">${bytes(j.loaded)}</span>`}</small>
        <progress max="100" value="${j.pct}" data-bar="${esc(j.track.id)}"></progress></div>
        ${j.status === 'error' ? `<button class="pill ghost" data-retry="${esc(j.track.id)}">Repetir</button>` : ''}
        <button class="pill ghost" data-act="cancel" data-id="${esc(j.track.id)}">${j.status === 'error' ? 'Descartar' : 'Cancelar'}</button></div>`).join('')) : '')
    + section('No aparelho', records.length
      ? `<div class="chips">${[['date', 'Recentes'], ['artist', 'Por artista'], ['album', 'Por álbum']].map(([k, n]) => `<button data-group="${k}" class="${group === k ? 'on' : ''}">${n}</button>`).join('')}</div>${grouped(records)}`
      : empty('Músicas com download liberado mostram o botão de baixar.', '<a class="pill" href="#/search">Buscar músicas</a>'))
    + (state.dlHistory.length ? section('Histórico de downloads', `<ul class="log">${state.dlHistory.slice(0, 30).map(h => `
      <li><span>${esc(h.title)} <small>${esc(h.artist)}</small></span><small>${h.ok ? (saved.has(h.id) ? 'no aparelho' : 'removida') : 'falhou'} · ${new Date(h.date).toLocaleDateString('pt-BR')}</small></li>`).join('')}</ul>
      <button class="pill ghost" data-clear>Limpar histórico</button>`) : '');
  el.querySelectorAll('[data-group]').forEach(b => b.onclick = () => { group = b.dataset.group; downloads(el); });
  el.querySelectorAll('[data-retry]').forEach(b => b.onclick = () => start(active.get(b.dataset.retry).track));
  el.querySelector('[data-clear]')?.addEventListener('click', () => save('dlHistory', []));
}
