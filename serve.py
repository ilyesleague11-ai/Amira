"""Local server for the site. Unlike `python -m http.server`, it supports HTTP Range requests,
which browsers need to seek (jump) inside long audio files.  Usage:  python serve.py  ->  http://localhost:8000"""
import os, re, sys, mimetypes, urllib.parse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
mimetypes.add_type('audio/mp4', '.m4a'); mimetypes.add_type('audio/mpeg', '.mp3')

class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('X-Content-Type-Options', 'nosniff')
        request = urllib.parse.urlsplit(self.path)
        path = urllib.parse.unquote(request.path)
        if path in ('/', '/index.html') or path.endswith('.json'):
            cache_control = 'public, max-age=0, must-revalidate'
        elif path.endswith(('.css', '.js')) and 'v' in urllib.parse.parse_qs(request.query):
            cache_control = 'public, max-age=31536000, immutable'
        elif path.startswith(('/assets/', '/covers/')):
            cache_control = 'public, max-age=2592000, stale-while-revalidate=86400'
        elif path.startswith('/audio/mp3/'):
            cache_control = 'public, max-age=604800, stale-while-revalidate=86400'
        else:
            cache_control = 'public, max-age=0, must-revalidate'
        self.send_header('Cache-Control', cache_control)
        super().end_headers()
    def list_directory(self, path):
        self.send_error(404, 'Directory listings are disabled')
        return None
    def send_head(self):
        requested = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path).replace('\\', '/')
        if any(part.startswith('.') for part in requested.split('/') if part):
            self._range = None
            self.send_error(404)
            return None
        rng = self.headers.get('Range'); path = self.translate_path(self.path)
        m = re.match(r'bytes=(\d*)-(\d*)$', rng or '')
        if not m or not os.path.isfile(path): self._range = None; return super().send_head()
        size = os.path.getsize(path)
        start = int(m.group(1)) if m.group(1) else max(0, size - int(m.group(2) or 0))
        end = int(m.group(2)) if m.group(1) and m.group(2) else size - 1
        end = min(end, size - 1)
        if start > end or start >= size:
            self.send_error(416); return None
        f = open(path, 'rb'); self._range = (start, end)
        self.send_response(206); self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.send_header('Content-Length', str(end - start + 1)); self.end_headers(); return f
    def copyfile(self, source, out):
        r = getattr(self, '_range', None)
        if not r: return super().copyfile(source, out)
        source.seek(r[0]); left = r[1] - r[0] + 1
        while left > 0:
            chunk = source.read(min(64 * 1024, left))
            if not chunk: break
            out.write(chunk); left -= len(chunk)
    def handle(self):
        try: super().handle()
        except (BrokenPipeError, ConnectionResetError): pass

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f'Serving on http://localhost:{port}  (Ctrl+C to stop)')
    ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
