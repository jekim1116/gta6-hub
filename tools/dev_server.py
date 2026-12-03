"""Development server: serves units/ directly with the same URL layout as dist/.

Edit a file under units/ and refresh the browser; no rebuild or restart needed.
Caching is disabled so ES modules and JSON are always re-fetched.
For deployment keep using tools/build.py (dist/ stays the release artefact, ADR-008).

  python3 tools/dev_server.py            # http://localhost:8080
  python3 tools/dev_server.py 8081       # another port

Stdlib only. Binds to 127.0.0.1 (not reachable from other machines).
"""
import http.server, pathlib, sys, urllib.parse

R = pathlib.Path(__file__).resolve().parents[1]
U = R / 'units'
# URL prefix -> source directory. Mirrors tools/build.py.
ROUTES = [
    ('/units/', U),
    ('/data/', U / 'map-data' / 'data'),
    ('/vendor/', R / 'third_party' / 'maplibre'),
    ('/', U / 'place-explorer'),
]
TOP_LEVEL = {'index.html', 'style.css', 'icon.svg'}


def resolve(url_path):
    """Map a URL path to a file under an allowed root, or None."""
    path = urllib.parse.unquote(urllib.parse.urlsplit(url_path).path)
    if path == '/':
        path = '/index.html'
    for prefix, root in ROUTES:
        if not path.startswith(prefix):
            continue
        rest = path[len(prefix):]
        if prefix == '/' and rest not in TOP_LEVEL:
            return None
        if prefix == '/units/' and '/src/' not in '/' + rest:
            return None  # only unit src/ folders are served, as in dist/
        target = (root / rest).resolve()
        if root.resolve() not in target.parents or not target.is_file():
            return None  # blocks ../ traversal and directories
        return target
    return None


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        target = resolve(path)
        return str(target) if target else str(R / '__not_found__')

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler)
    print(f'dev server: http://localhost:{port}  (serving units/ live, Ctrl+C to stop)')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
