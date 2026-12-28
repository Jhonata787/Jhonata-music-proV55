import { icon } from './icons.js';
import { saved, active } from './downloads.js';
import { current } from './player.js';

// dados das fontes são texto não confiável: sempre escapar
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const time = s => s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '--:--';
export const bytes = n => n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`;

const lists = new Map();
const items = new Map();
let seq = 0;
export const getList = id => lists.get(id) || [];
export const getItem = id => items.get(id);
export const rememberItem = c => items.set(c.id, c);
export const resetLists = () => { lists.clear(); seq = 0; };

export const img = (src, cls = 'cover') =>
  `<span class="${cls}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>`;

export const coverOf = t => saved.get(t.id)?.coverUrl || t.cover;

function dlButton(t) {
  if (saved.has(t.id)) return `<span class="badge ok" title="Disponível offline">${icon('check')}</span>`;
  const job = active.get(t.id);
  if (job && job.status !== 'error') return `<button class="btn dl" data-act="cancel" data-id="${esc(t.id)}" aria-label="Cancelar download"><b data-pct="${esc(t.id)}">${job.pct}%</b></button>`;
  if (!t.download) return '';
  return `<button class="btn" data-act="download" aria-label="Baixar">${icon('download')}</button>`;
}

export function trackList(tracks, extra = () => '') {
  const lid = `l${++seq}`;
  lists.set(lid, tracks);
  return `<ul class="tracks">${tracks.map((t, i) => `
    <li data-list="${lid}" data-i="${i}" class="${current()?.id === t.id ? 'playing' : ''}">
      <button class="row" data-act="play">
        ${img(coverOf(t))}
        <span class="info"><strong>${esc(t.title)}</strong>
        <small>${saved.has(t.id) ? '<em>offline</em> · ' : ''}${esc(t.artist)} · ${time(t.duration)} · ${esc(t.sourceName)}</small></span>
      </button>
      ${dlButton(t)}${extra(t, i)}
      <button class="btn" data-act="menu" aria-label="Opções">${icon('more')}</button>
    </li>`).join('')}</ul>`;
}

export function shelf(list) {
  list.forEach(rememberItem);
  return `<div class="shelf">${list.map(c => `
    <a class="card ${c.type}" href="#/c/${encodeURIComponent(c.id)}">
      ${img(c.cover)}<strong>${esc(c.title)}</strong><small>${esc(c.subtitle)}</small></a>`).join('')}</div>`;
}

export const empty = (text, action = '') => `<div class="empty"><p>${esc(text)}</p>${action}</div>`;
export const skeleton = (n = 4) => `<div class="skeleton">${'<i></i>'.repeat(n)}</div>`;
export const section = (title, body) => `<section><h2>${esc(title)}</h2>${body}</section>`;
export const header = (title, right = '') => `<header class="top"><h1>${esc(title)}</h1>${right}</header>`;

export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el.t);
  el.t = setTimeout(() => el.classList.remove('show'), 3200);
}

export function sheet(html) {
  const el = document.getElementById('sheet');
  el.innerHTML = `<div class="panel">${html}</div>`;
  el.hidden = false;
}
export const closeSheet = () => { document.getElementById('sheet').hidden = true; };

export function ask(title, value = '') {
  return new Promise(resolve => {
    sheet(`<form><h3>${esc(title)}</h3><input name="v" value="${esc(value)}" maxlength="60" autocomplete="off">
      <div class="actions"><button type="button" class="pill ghost">Cancelar</button><button class="pill">Salvar</button></div></form>`);
    const f = document.querySelector('#sheet form');
    f.v.focus();
    f.onsubmit = e => { e.preventDefault(); closeSheet(); resolve(f.v.value.trim()); };
    f.querySelector('.ghost').onclick = () => { closeSheet(); resolve(''); };
  });
}

// reduz foto/capa antes de gravar
export async function shrink(file, size = 512) {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.85);
}
