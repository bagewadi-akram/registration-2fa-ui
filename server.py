from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json, secrets, time, os
sessions = {}
class Handler(SimpleHTTPRequestHandler):
    def do_POST(self):
        def reply(status, obj):
            data = json.dumps(obj).encode(); self.send_response(status); self.send_header('Content-Type','application/json'); self.send_header('Cache-Control','no-store'); self.end_headers(); self.wfile.write(data)
        try:
            n = int(self.headers.get('Content-Length','0'))
            if not 0 < n <= 4096: return reply(400, {'error':'Invalid body size'})
            data = json.loads(self.rfile.read(n))
            if not isinstance(data, dict): return reply(400, {'error':'Object required'})
        except (ValueError, UnicodeError): return reply(400, {'error':'Invalid JSON'})
        if self.path == '/api/challenge':
            key = secrets.token_urlsafe(24); code = str(secrets.randbelow(1000000)).zfill(6)
            sessions[key] = (code, time.monotonic()+300, 0)
            return reply(200, {'challenge_id':key,'test_code':code,'expires_in':300})
        if self.path == '/api/verify':
            key, code = data.get('challenge_id'), data.get('code')
            if not isinstance(key,str) or not isinstance(code,str): return reply(400, {'error':'Invalid fields'})
            item = sessions.get(key)
            if not item: return reply(400, {'error':'Unknown or used challenge'})
            expected, expiry, attempts = item
            if time.monotonic() > expiry or attempts >= 5:
                sessions.pop(key,None); return reply(400, {'error':'Challenge expired or locked'})
            if not code.isascii() or not secrets.compare_digest(expected, code):
                sessions[key] = (expected,expiry,attempts+1); return reply(400, {'error':'Incorrect code'})
            sessions.pop(key,None); return reply(200, {'verified':True})
        return reply(404, {'error':'Unknown endpoint'})
if __name__ == '__main__':
    os.chdir(Path(__file__).resolve().parent)
    ThreadingHTTPServer(('127.0.0.1', 8765), Handler).serve_forever()
