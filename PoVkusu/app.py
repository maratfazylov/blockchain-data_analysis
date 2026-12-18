"""Локальный сервер. Для запуска достаточно стандартной библиотеки Python."""
import json
import sqlite3
from pathlib import Path
from tempfile import TemporaryDirectory
import threading
import webbrowser
import sys
from contextlib import closing
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
from catalog import ROOT, recipes
from engine import recommend

DB = ROOT / 'data' / 'kitchen.sqlite3'
catalog = list(recipes())
products = {p for r in catalog for p in r['ingredients']}
ids = {r['id'] for r in catalog}


def database(state=None):
    with closing(sqlite3.connect(DB)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS kitchen (key TEXT PRIMARY KEY, value TEXT)')
        if state is not None:
            for key, allowed in [('pantry', products), ('cart', products), ('favorites', ids)]:
                values = list(dict.fromkeys(state[key]))
                if not set(values) <= allowed:
                    raise ValueError('Unknown item')
                db.execute('INSERT OR REPLACE INTO kitchen VALUES (?,?)', (key, json.dumps(values)))
        return {key: json.loads(v) for key, v in db.execute('SELECT * FROM kitchen')}


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".webp": "image/webp", ".js": "text/javascript", ".css": "text/css"}

    def __init__(self, *args, **kw):
        super().__init__(*args, directory=str(ROOT / 'static'), **kw)

    def send_json(self, data, code=200):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if urlsplit(self.path).path == '/api/start':
            self.send_json(dict(catalog=catalog, state=database()))
        else:
            super().do_GET()

    def do_POST(self):
        if self.headers.get_content_type() != 'application/json':
            return self.send_error(415)
        if self.headers.get('Origin', self.server.origin) != self.server.origin:
            return self.send_error(403)
        try:
            size = int(self.headers['Content-Length'])
            if not 0 < size < 32768:
                raise ValueError()
            obj = json.loads(self.rfile.read(size))
            if self.path == '/api/store':
                self.send_json(database(obj))
            elif self.path == '/api/pick':
                self.send_json(recommend(catalog, **obj))
            else:
                self.send_error(404)
        except (KeyError, TypeError, ValueError):
            self.send_json({'error': 'Некорректный запрос'}, 400)


if __name__ == '__main__':
    demo = TemporaryDirectory() if '--demo' in sys.argv else None
    if demo:
        DB = Path(demo.name) / 'demo.sqlite3'
        print('Demo mode: changes last until the server stops.')
    try:
        server = ThreadingHTTPServer(('127.0.0.1', 8765), Handler)
    except OSError:
        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    server.origin = 'http://127.0.0.1:' + str(server.server_port)
    print('PoVkusu ->', server.origin, '  |  Ctrl+C = stop', flush=True)
    if '--no-browser' not in sys.argv:
        threading.Timer(0.6, webbrowser.open, args=(server.origin,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        if demo:
            demo.cleanup()
