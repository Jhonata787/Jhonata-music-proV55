// Ganhos em dB nas 5 bandas do Dsp.kt.
import { state, save } from '../library.js';
import { native } from '../native.js';
import { header, empty } from '../ui.js';

export const PRESETS = {
  'Normal': [0, 0, 0, 0, 0],
  'Bass Boost': [7, 4, 0, 0, 0],
  'Pop': [-1, 2, 4, 2, -1],
  'Rock': [4, 2, -1, 2, 4],
  'Funk': [6, 3, -1, 1, 2],
  'Rap': [5, 3, 0, 1, 2],
  'Eletrônica': [5, 2, -1, 2, 4],
  'Sertanejo': [1, 0, 2, 3, 2],
  'Personalizado': null
};
const BANDS = ['Graves · 90 Hz', 'Médio-graves · 230 Hz', 'Médios · 910 Hz', 'Presença (voz) · 3,6 kHz', 'Agudos · 10 kHz'];

export default function equalizer(el) {
  if (!native) { el.innerHTML = header('Equalizador') + empty('Disponível no aplicativo Android.'); return; }
  const eq = state.settings.eq;
  const update = patch => save('settings', { ...state.settings, eq: { ...eq, ...patch } }).then(() => equalizer(el));
  el.innerHTML = header('Equalizador') + `
    <label class="opt"><span>Efeitos de áudio</span><input type="checkbox" data-k="enabled" ${eq.enabled ? 'checked' : ''}></label>
    <label class="opt"><span>Normalizar volume entre músicas</span><input type="checkbox" data-k="normalize" ${eq.normalize ? 'checked' : ''}></label>
    <div class="chips wrap">${Object.keys(PRESETS).map(n => `<button data-preset="${n}" class="${eq.preset === n ? 'on' : ''}">${n}</button>`).join('')}</div>
    ${BANDS.map((n, i) => `<label class="band"><span>${n}<b>${eq.gains[i] > 0 ? '+' : ''}${eq.gains[i]} dB</b></span>
      <input type="range" min="-8" max="8" step="1" value="${eq.gains[i]}" data-band="${i}" ${eq.enabled ? '' : 'disabled'}></label>`).join('')}
    <p class="note">Com efeitos desligados, o som sai intacto. Reforços baixam um pouco o volume geral para não distorcer.</p>`;
  el.querySelectorAll('[data-k]').forEach(i => i.onchange = () => update({ [i.dataset.k]: i.checked }));
  el.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => {
    const name = b.dataset.preset;
    update({ preset: name, gains: [...(PRESETS[name] || eq.custom)], enabled: true });
  });
  el.querySelectorAll('[data-band]').forEach(i => i.onchange = () => {
    const gains = [...eq.gains];
    gains[Number(i.dataset.band)] = Number(i.value);
    update({ preset: 'Personalizado', gains, custom: gains });
  });
}
