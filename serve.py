"""Serve CubeLab and its static assets on a local development port."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent
APP_FILES = {
    "index.html", "styles.css", "app.js", "scanner.js", "solver.js",
    "pocket.js", "pyraminx.js", "solver-worker.js", "bigcube.js", "skewb.js",
    "ivy.js", "megaminx.js", "square1.html", "square1.css", "square1.js",
}


class CubeLabHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_head(self):
        path = self.get_app_path()
        if not path:
            self.send_error(404)
            return None
        self.path = "/" + path
        return super().send_head()

    def get_app_path(self):
        path = unquote(urlsplit(self.path).path)
        target = (ROOT / path.lstrip("/")).resolve()
        if path == "/":
            return "index.html"
        if not target.is_relative_to(ROOT) or not target.is_file():
            return None
        relative = target.relative_to(ROOT)
        if relative.as_posix() in APP_FILES or relative.parts[0] in {"assets", "vendor"}:
            return relative.as_posix()
        return None

    def end_headers(self):
        self.send_header("Permissions-Policy", "camera=(self)")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()

    def log_message(self, format, *args):
        try:
            super().log_message(format, *args)
        except BrokenPipeError:
            # Requests can still succeed after the preview's log reader disconnects.
            pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=3000)
    parser.add_argument("--bind", default="127.0.0.1")
    options = parser.parse_args()
    with ThreadingHTTPServer((options.bind, options.port), CubeLabHandler) as server:
        print(f"CubeLab is listening at http://{options.bind}:{options.port}", flush=True)
        server.serve_forever()
