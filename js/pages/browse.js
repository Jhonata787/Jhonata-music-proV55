// Catálogo completo em páginas: todas as músicas e todos os artistas das fontes.
import * as api from '../providers/index.js';
import { trackList, shelf, header, skeleton, empty } from '../ui.js';

const MODES = {
  musicas: { title: 'Todas as músicas', load: page => api.popular(page), view: trackList },
  artistas: { title: 'Todos os artistas', load: page => api.artists('', page), view: list => shelf(list).replace('class="shelf"', 'class="shelf grid"') }
};
const memo = { musicas: { items: [], page: 0, done: false }, artistas: { items: [], page: 0, done: false } };

export default async function browse(el, alive, mode) {
  const key = MODES[mode] ? mode : 'musicas';
  const { title, load, view } = MODES[key];
  const data = memo[key];

  const paint = loading => {
    el.innerHTML = header(title)
      + `<p class="note">${data.items.length} carregado(s)</p>`
      + (data.items.length ? view(data.items) : loading ? '' : empty('Nenhuma fonte respondeu.'))
      + (loading ? skeleton() : data.done ? '' : '<button class="pill wide" data-more>Carregar mais</button>');
    el.querySelector('[data-more]')?.addEventListener('click', more);
  };

  async function more() {
    const y = scrollY;
    paint(true);
    scrollTo(0, y);
    const r = await load(data.page);
    const before = data.items.length;
    data.items = [...new Map([...data.items, ...r.items].map(x => [x.id, x])).values()];
    // falha total não avança a página
    if (r.failed.length < r.total) {
      data.page++;
      data.done = data.items.length === before && data.page > 3;
    }
    if (!alive()) return;
    paint(false);
    scrollTo(0, y);
  }

  if (data.items.length) paint(false);
  else await more();
}
