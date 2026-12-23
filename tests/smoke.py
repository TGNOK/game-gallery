"""在一份空白副本里跑后台，检查各系统上的基本功能。不联网，也不碰 data/。"""
import json, os, shutil, subprocess, sys, tempfile, threading, time, unittest, urllib.error, urllib.request, zipfile, io
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = 8791
BASE = f'http://127.0.0.1:{PORT}'
NET = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def get(path):
    return NET.open(BASE + path, timeout=10)


def post(path, body, raw=False):
    data = body if raw else json.dumps(body).encode()
    q = urllib.request.Request(BASE + path, data, {'X-Gallery-Request': '1', 'Content-Type': 'application/json'})
    return json.load(NET.open(q, timeout=20))


def launch(folder, *args):
    p = subprocess.Popen([sys.executable, str(folder / 'server.py'), *args], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                         env={**os.environ, 'GALLERY_PORT': str(PORT)})
    return p


class Smoke(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = Path(tempfile.mkdtemp()) / '画廊 test'
        cls.dir.mkdir()
        shutil.copy(ROOT / 'server.py', cls.dir)
        shutil.copytree(ROOT / 'static', cls.dir / 'static')
        cls.server = launch(cls.dir, '--app')
        for _ in range(60):
            try:
                get('/api/version'); return
            except OSError:
                time.sleep(.25)
        cls.server.kill()
        raise RuntimeError(cls.server.stdout.read().decode('utf-8', 'replace'))

    @classmethod
    def tearDownClass(cls):
        cls.server.kill()

    def test_1_pages(self):
        for path, kind in (('/', 'text/html'), ('/edit.html', 'text/html'), ('/i18n.js', 'text/javascript'), ('/style.css', 'text/css'), ('/icon.png', 'image/png'), ('/api/ui.js', 'text/javascript')):
            r = get(path)
            self.assertTrue(r.headers['Content-Type'].startswith(kind), (path, r.headers['Content-Type']))

    def test_2_edit_and_backup(self):
        r = post('/api/edit', {'action': 'create', 'game': {'titleZh': '最终幻想', 'titleEn': 'Final Fantasy', 'status': '已通关', 'score': '90', 'platforms': ['Steam']}})
        self.assertEqual(json.load(get('/api/games'))[0]['score'], '90')
        for i in range(60):
            post('/api/edit', {'action': 'save', 'id': r['id'], 'set': {'score': str(i)}})
        raw = get('/api/export').read()
        self.assertIn('games.json', zipfile.ZipFile(io.BytesIO(raw)).namelist())
        post('/api/edit', {'action': 'delete', 'ids': [r['id']]})
        self.assertEqual(json.load(get('/api/games')), [])
        post('/api/backup/restore', raw, True)
        self.assertEqual(json.load(get('/api/games'))[0]['titleZh'], '最终幻想')

    def test_3_curl(self):
        seen = {}

        class Echo(BaseHTTPRequestHandler):
            def log_message(self, *a): pass

            def do_POST(self):
                seen['body'] = self.rfile.read(int(self.headers['Content-Length'])).decode()
                seen['auth'] = self.headers['Authorization']
                b = json.dumps({'名字': '塞尔达'}, ensure_ascii=False).encode()
                self.send_response(200); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
        echo = HTTPServer(('127.0.0.1', 0), Echo)
        threading.Thread(target=echo.serve_forever, daemon=True).start()
        os.environ['no_proxy'] = '127.0.0.1'
        sys.path.insert(0, str(self.dir))
        import server
        out = server.request(f'http://127.0.0.1:{echo.server_port}/x', {'Authorization': 'Bearer a"b\\c'}, form={'q': '塞尔达 传说'})
        self.assertEqual(out, {'名字': '塞尔达'})
        self.assertEqual(seen['auth'], 'Bearer a"b\\c')
        cfg = f'url = "http://127.0.0.1:{echo.server_port}/x"\nsilent\ndata = ' + json.dumps('search "塞尔达";', ensure_ascii=False)
        subprocess.check_output([server.CURL, '--config', '-'], input=cfg.encode())
        self.assertEqual(seen['body'], 'search "塞尔达";')
        cfg = f'url = "http://127.0.0.1:{echo.server_port}/x"\nsilent\ndata = "a"\ndump-header = "-"\noutput = "{"NUL" if os.name == "nt" else "/dev/null"}"'
        r = subprocess.check_output([server.CURL, '--config', '-'], input=cfg.encode())
        self.assertIn(b'200', r); self.assertNotIn('塞尔达'.encode(), r)
        echo.shutdown()

    def test_4_second_copy_refused(self):
        p = launch(self.dir)
        try:
            self.assertNotEqual(p.wait(15), 0)
        finally:
            p.kill()

    @unittest.skipUnless(os.name == 'nt', 'Windows only')
    def test_5_stops_with_launcher(self):
        self.server.stdin.close()
        self.assertEqual(self.server.wait(15), 0)


if __name__ == '__main__':
    unittest.main(verbosity=2)
