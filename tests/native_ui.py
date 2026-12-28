"""Interface do APK com a ponte nativa SIMULADA (não executa Kotlin).
Uso: python3 tests/native_ui.py"""
import functools, http.server, json, pathlib, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent

FAKE_BRIDGE = """
window.calls = [];
window.files = {};
let queue = [], index = 0;
const state = playing => window.JMState({ queue, index, shuffle: false, repeat: 'off', local: false,
  loading: false, playing, position: 1000, duration: 8000, volume: 0.5 });
window.JMNative = new Proxy({
  play: (json, i) => { queue = JSON.parse(json).map(x => x.track); index = i; setTimeout(() => state(true), 50); },
  download: id => { files[id] = { state: 'running', pct: 40, loaded: 4096 };
    setTimeout(() => { files[id] = { state: 'done', size: 8192, cover: '' }; }, 1200); },
  downloadStatus: id => JSON.stringify(files[id] || JSON.parse(localStorage.getItem('f:' + id) || '{"state":"none"}')),
}, { get: (t, name) => (...args) => { calls.push([name, ...args]);
  const r = t[name]?.(...args);
  if (name === 'downloadStatus' && files[args[0]]?.state === 'done') localStorage.setItem('f:' + args[0], JSON.stringify(files[args[0]]));
  return r; } });
"""
TRACKS = [dict(id=f't{i}', title=f'Faixa de teste {i}', duration=8, is_downloadable=True,
               user=dict(id='u1', name='Artista Teste')) for i in (1, 2)]

def fake(route):
    url = route.request.url
    data = TRACKS if 'audius' in url and '/tracks' in url else []
    route.fulfill(status=200, headers={'access-control-allow-origin': '*'},
                  content_type='application/json', body=json.dumps({'data': data, 'results': data if 'audius' in url else []}))

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_port}/'
results = []
def check(name, ok):
    results.append(ok); print(('OK   ' if ok else 'FALHA'), name)

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    for pattern in ('https://api.jamendo.com/**', 'https://api.audius.co/**', 'https://api.openverse.org/**', 'https://archive.org/**'):
        page.route(pattern, fake)
    page.add_init_script(FAKE_BRIDGE)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    calls = lambda name: page.evaluate('n => calls.filter(c => c[0] === n)', name)

    page.goto(BASE); page.wait_for_selector('.tracks li')
    check('avisa o Android que está pronto', len(calls('ready')) == 1)
    page.locator('.tracks [data-act=play]').first.click(); page.wait_for_selector('#mini:not([hidden])')
    sent = json.loads(calls('play')[0][1])
    check('fila vai para o serviço nativo', len(sent) >= 2 and sent[0]['url'].startswith('https://'))

    page.locator('.tracks [data-act=download]').first.click()
    page.wait_for_selector('.tracks .badge.ok', timeout=8000)
    check('download nativo vira Baixada', len(calls('download')) == 1)
    page.reload(); page.wait_for_selector('.tracks li')
    page.goto(BASE + '#/library/baixadas'); page.wait_for_selector('.tracks li')
    check('continua baixada após reabrir', page.locator('.tracks li').count() == 1)

    page.goto(BASE + '#/equalizer'); page.click('[data-preset="Funk"]'); page.wait_for_timeout(300)
    audio = json.loads(calls('setAudio')[-1][1])
    check('preset chega ao Android', audio['enabled'] and audio['gains'] == [6, 3, -1, 1, 2])
    page.screenshot(path='/tmp/jm-eq.png')
    check('sem erros de JavaScript', not errors)
    for e in errors: print('   ', e)
    browser.close()
server.shutdown()
raise SystemExit(0 if all(results) else 1)
