"""Fluxo completo no Chromium com as APIs SIMULADAS (não valida as fontes reais).
Uso: python3 tests/e2e.py"""
import functools, http.server, io, json, math, pathlib, struct, threading, wave
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent

def tone(seconds=8, rate=8000):
    b = io.BytesIO()
    with wave.open(b, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes(b''.join(struct.pack('<h', int(8000 * math.sin(i / 3))) for i in range(rate * seconds)))
    return b.getvalue()

WAV = tone()
TRACKS = [dict(id=f't{i}', title=f'Faixa de teste {i}', duration=8, is_downloadable=i < 3,
               user=dict(id='u1', name='Artista Teste')) for i in (1, 2, 3)]
CORS = {'access-control-allow-origin': '*'}

def fake(route):
    url = route.request.url
    if '/stream' in url or '/download' in url:
        kind = 'text/html; charset=UTF-8' if '/download' in url else 'audio/wav'
        return route.fulfill(status=200, headers=CORS, content_type=kind, body=WAV)
    if 'audius' in url:
        data = TRACKS if '/tracks' in url else []
        return route.fulfill(status=200, headers=CORS, content_type='application/json', body=json.dumps({'data': data}))
    return route.fulfill(status=503, headers=CORS, body='')  # demais fontes "fora do ar"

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
    browser = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    ctx = browser.new_context(viewport={'width': 390, 'height': 844})
    for pattern in ('https://api.jamendo.com/**', 'https://api.audius.co/**', 'https://api.openverse.org/**', 'https://archive.org/**'):
        ctx.route(pattern, fake)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE)
    page.wait_for_selector('.tracks li')
    check('início carrega músicas', True)
    page.evaluate('navigator.serviceWorker.ready')
    page.screenshot(path='/tmp/jm-home.png')

    page.goto(BASE + '#/browse/musicas'); page.wait_for_selector('.tracks li')
    check('lista todas as músicas com mais páginas', page.locator('[data-more]').count() == 1)
    page.goto(BASE + '#/browse/artistas'); page.wait_for_selector('.grid .card')
    check('lista artistas', page.locator('.grid .card').count() >= 1)

    page.goto(BASE + '#/search')
    page.fill('input[name=q]', 'teste'); page.press('input[name=q]', 'Enter')
    page.wait_for_selector('.tracks li')
    check('busca retorna resultados', page.locator('.tracks li').count() == 3)
    check('avisa fonte fora do ar', page.locator('.warn').count() == 1)
    check('sem botão de baixar quando não autorizado', page.locator('[data-act=download]').count() == 2)

    page.locator('.tracks [data-act=download]').first.click()
    page.wait_for_selector('.tracks .badge.ok')
    check('download termina e marca a faixa', True)
    page.goto(BASE + '#/library/baixadas'); page.wait_for_selector('.tracks li')
    check('entra sozinha em Baixadas', page.locator('.tracks li').count() == 1)

    page.goto(BASE + '#/library/playlists'); page.click('[data-new]')
    page.fill('#sheet input', 'Treino'); page.press('#sheet input', 'Enter')
    page.wait_for_selector('.hero h1')
    page.goto(BASE + '#/library/baixadas'); page.click('.tracks [data-act=menu]')
    page.click('[data-m=playlist]'); page.click('#sheet button:has-text("Treino")')
    page.click('.tracks [data-act=menu]'); page.click('[data-m=fav]')
    page.wait_for_timeout(400)

    ctx.set_offline(True)
    page.close(); page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(BASE + '#/library/baixadas')
    page.wait_for_selector('.tracks li')
    check('app reabre offline', True)
    page.locator('.tracks [data-act=play]').first.click()
    page.wait_for_selector('#mini:not([hidden])'); page.wait_for_timeout(1200)
    page.click('[data-act=open-player]'); page.wait_for_selector('#seek')
    check('toca do aparelho offline', page.locator('.now small.ok').count() == 1)
    check('o tempo avança', page.locator('#tNow').inner_text() != '0:00')
    page.screenshot(path='/tmp/jm-player.png')
    for act in ('shuffle', 'repeat', 'toggle', 'toggle'):
        page.click(f'#full [data-act={act}]')
    check('controles respondem', 'Repetindo a fila' in page.locator('.mode').inner_text())
    page.click('[data-act=close-player]')
    page.goto(BASE + '#/library/favoritas'); page.wait_for_selector('.tracks li')
    check('favorito persiste', page.locator('.tracks li').count() == 1)
    page.goto(BASE + '#/library/playlists'); page.click('.card'); page.wait_for_selector('.tracks li')
    check('playlist persiste com a faixa', page.locator('.tracks li').count() == 1)
    page.goto(BASE + '#/downloads'); page.wait_for_selector('.tracks li')
    page.screenshot(path='/tmp/jm-downloads.png')
    page.on('dialog', lambda d: d.accept())
    page.click('[data-act=undownload]'); page.wait_for_selector('.empty')
    check('remover download libera a biblioteca', page.locator('.tracks li').count() == 0)
    check('sem erros de JavaScript', not errors)
    for e in errors: print('   ', e)
    browser.close()
server.shutdown()
raise SystemExit(0 if all(results) else 1)
