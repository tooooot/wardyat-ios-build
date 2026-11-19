#!/usr/bin/env python3
import json, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
LOG = open('ci/out/mock.log', 'a', buffering=1)
class H(BaseHTTPRequestHandler):
    def do_POST(s):
        n = int(s.headers.get('content-length') or 0); b = s.rfile.read(n).decode('utf8', 'ignore')
        LOG.write(json.dumps({'path': s.path, 'sess': s.headers.get('X-Session'), 'body': b[:300]}, ensure_ascii=False) + '\n')
        out = {'reading': {'done': 1, 'target': 2, 'complete': False}, 'readPage': 1} if '/read' in s.path else {'ok': True}
        d = json.dumps(out).encode(); s.send_response(200); s.send_header('content-type', 'application/json'); s.send_header('content-length', str(len(d))); s.end_headers(); s.wfile.write(d)
    def log_message(s, *a): pass
ThreadingHTTPServer(('0.0.0.0', 4555), H).serve_forever()
