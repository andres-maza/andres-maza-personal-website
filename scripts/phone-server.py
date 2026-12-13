#!/usr/bin/env python3
"""Preview the site on a phone on the same Wi-Fi.

    python3 scripts/phone-server.py

Serves only the site's own files (never _private/, .git, scripts…), over HTTPS because
unlocking a case study needs it, under a random path so others on the network can't just
browse to it. The certificate is self-signed: the phone warns once. Ctrl-C stops it.
"""
import http.server, os, secrets, ssl, subprocess, sys, urllib.parse

ROOT = os.path.realpath(os.path.join(os.path.dirname(__file__), '..'))
KEEP = os.path.expanduser('~/.phone-preview')
PORT = 8443
TOP = {'index.html', '404.html', 'stats.js', 'styles.css', 'case-study.css', 'carousel.js', 'name.js', 'unlock.js', 'present.js', 'work.js', 'stage.js', 'sky.js', 'loops.js'}
DIRS = {'images', 'work', 'resume'}

def ip():
    for dev in ('en0', 'en1'):
        r = subprocess.run(['ipconfig', 'getifaddr', dev], capture_output=True, text=True)
        if r.stdout.strip():
            return r.stdout.strip()
    sys.exit('No Wi-Fi address found.')

IP = ip()
KEY = secrets.token_urlsafe(6)

def certificate():
    os.makedirs(KEEP, mode=0o700, exist_ok=True)
    crt, key = os.path.join(KEEP, IP + '.crt'), os.path.join(KEEP, IP + '.key')
    if not os.path.exists(crt):
        subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '90',
                        '-keyout', key, '-out', crt, '-subj', '/CN=' + IP,
                        '-addext', 'subjectAltName=IP:' + IP], check=True, stderr=subprocess.DEVNULL)
        os.chmod(key, 0o600)
    return crt, key

class Handler(http.server.SimpleHTTPRequestHandler):
    def resolve(self):
        path = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)
        if not path.startswith('/' + KEY + '/'):
            return None
        parts = path[len(KEY) + 2:].split('/')
        if any(p.startswith(('.', '_')) for p in parts):
            return None
        if parts == ['']:
            parts = ['index.html']
        if not ((len(parts) == 1 and parts[0] in TOP) or (parts[0] in DIRS and len(parts) > 1)):
            return None
        full = os.path.realpath(os.path.join(ROOT, *parts))
        if not full.startswith(ROOT + os.sep):
            return None
        if os.path.isdir(full):
            if not path.endswith('/'):
                return None
            full = os.path.join(full, 'index.html')
        # the real location must be an allowed one too
        top = os.path.relpath(full, ROOT).split(os.sep)[0]
        return full if os.path.isfile(full) and (top in TOP or top in DIRS) else None
    def serve(self):
        full = self.resolve()
        if not full:
            self.send_error(404)
            return None
        self._full = full
        return super().send_head()
    def send_head(self):
        return self.serve()
    def translate_path(self, path):
        return self._full
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, fmt, *a):
        if os.environ.get('PHONE_LOG'):   # debugging: print each request
            print(self.address_string(), fmt % a, flush=True)

class Server(http.server.ThreadingHTTPServer):
    def get_request(self):
        s, a = super().get_request()
        s.settimeout(30)
        return s, a

ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
ctx.load_cert_chain(*certificate())
srv = Server((IP, PORT), Handler)
srv.socket = ctx.wrap_socket(srv.socket, server_side=True, do_handshake_on_connect=False)
print(f'https://{IP}:{PORT}/{KEY}/', flush=True)
try:
    srv.serve_forever()
except KeyboardInterrupt:
    pass
