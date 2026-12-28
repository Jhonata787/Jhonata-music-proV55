import { state, save } from '../library.js';
import { saved, totalBytes, remove } from '../downloads.js';
import { providers } from '../providers/index.js';
import { clearCache } from '../providers/util.js';
import { header, section, toast, bytes, esc } from '../ui.js';
import { native } from '../native.js';

export const APP_VERSION = '1.3.0';

export default async function settings(el, alive) {
  const s = state.settings;
  const est = await navigator.storage?.estimate?.().catch(() => null);
  const persisted = await navigator.storage?.persisted?.().catch(() => false);
  if (!alive()) return;
  const check = (k, label) => `<label class="opt"><span>${label}</span><input type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''}></label>`;
  const select = (k, label, opts) => `<label class="opt"><span>${label}</span><select data-set="${k}">${opts.map(([v, n]) => `<option value="${v}" ${s[k] === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
  el.innerHTML = header('Configurações')
    + section('Aparência', select('theme', 'Tema escuro', [['graphite', 'Grafite'], ['black', 'Preto total']]))
    + section('Reprodução', select('quality', 'Qualidade (quando a fonte oferece)', [['high', 'Alta'], ['low', 'Economia de dados']]) + check('autoplay', 'Tocar a próxima automaticamente')
      + (native ? '<a class="pill ghost" href="#/equalizer">Equalizador</a> <button class="pill ghost" data-battery>Ajustes de bateria</button><p class="note">Se a música parar sozinha, deixe o Jhônata Music sem restrição de bateria.</p>' : ''))
    + section('Downloads', check('wifiOnly', 'Bloquear downloads em dados móveis') + (native ? '' : check('notify', 'Notificar quando terminar'))
      + '<a class="pill ghost" href="#/downloads">Gerenciar downloads</a> <button class="pill ghost" data-wipe>Apagar todos</button>')
    + section('Armazenamento', `<p class="note">Músicas baixadas: ${bytes(totalBytes())}${est ? ` · Total do app: ${bytes(est.usage)} de ${bytes(est.quota)}` : ''}<br>
      ${native ? 'Os arquivos ficam no armazenamento do app.' : `Proteção contra limpeza automática: ${persisted ? 'ativa' : 'não concedida pelo navegador'}`}</p>
      ${native ? '' : '<button class="pill ghost" data-persist>Proteger downloads</button>'} <button class="pill ghost" data-cache>Limpar cache</button>`)
    + section('Fontes', `<ul class="log">${providers.map(p => `<li><span>${esc(p.name)}</span><small>${p.enabled() ? 'ativa' : 'falta a chave'}</small></li>`).join('')}</ul>`)
    + section('Sobre', `<p class="note">Jhônata Music · versão ${APP_VERSION}<br>Cada faixa segue a licença da própria fonte; o link está no menu da música.</p>`);
  el.querySelectorAll('[data-set]').forEach(i => i.onchange = async () => {
    const k = i.dataset.set;
    let v = i.type === 'checkbox' ? i.checked : i.value;
    if (k === 'notify' && v) {
      v = globalThis.Notification ? await Notification.requestPermission() === 'granted' : false;
      if (!v) { i.checked = false; toast('Notificações não permitidas.'); }
    }
    save('settings', { ...state.settings, [k]: v });
  });
  el.querySelector('[data-cache]').onclick = async () => {
    clearCache();
    await caches.delete('jm-img');
    toast('Cache limpo. Downloads mantidos.');
  };
  el.querySelector('[data-battery]')?.addEventListener('click', () => native.openBatterySettings());
  const persist = el.querySelector('[data-persist]');
  if (persist) persist.onclick = async () => toast(await navigator.storage?.persist?.() ? 'Proteção ativada.' : 'O navegador não concedeu. Instale o app e tente de novo.');
  el.querySelector('[data-wipe]').onclick = async () => {
    if (!saved.size || !confirm('Apagar todas as músicas baixadas?')) return;
    for (const id of [...saved.keys()]) await remove(id);
    toast('Downloads apagados.');
  };
}
