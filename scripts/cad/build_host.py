"""Serve only the offline Build file and local OCCT export on loopback."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import webbrowser
from zipfile import ZipFile, ZIP_DEFLATED


def assembly(data):
    cad = json.loads(data)
    if not isinstance(cad, dict) or not isinstance(cad.get("edits"), dict):
        raise ValueError("Expected a linked CAD manifest")
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "cad.json"
        source.write_bytes(data)
        out = source.parent / "assembly"
        # The exporter verifies the entire geometry against the native Rust
        # rebuild. Only the verified result reaches OCCT.
        subprocess.run([sys.executable, str(Path(__file__).with_name("solid.py")), str(source),
                        "--jacket-only", "--out", str(out)], check=True, timeout=90, capture_output=True)
        buf = io.BytesIO()
        with ZipFile(buf, "w", ZIP_DEFLATED) as archive:
            for name in ["assembly.step", "assembly.brep", "assembly.glb", "manifest.json"]:
                archive.write(out / name, name)
        return buf.getvalue()


class BuildHost(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(15)

    def respond(self, code, data, mime="text/plain"):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get("Host") != address or self.path != "/":
            return self.respond(404, b"")
        self.respond(200, page, "text/html;charset=utf-8")

    def do_POST(self):
        if (self.headers.get("Host") != address or self.path != "/assembly"
                or self.headers.get("Origin") != "http://" + address
                or self.headers.get("Content-Type") != "application/json"):
            return self.respond(403, b"Only same-origin CAD exports are supported.")
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if not 1 <= n <= 262144:
                return self.respond(413, b"Expected a CAD manifest under 256 KiB.")
            data = assembly(self.rfile.read(n))
        except (OSError, ValueError, subprocess.SubprocessError):
            return self.respond(422, b"OCCT export failed. Check the CAD manifest, Rust CLI and OCCT installation.")
        self.respond(200, data, "application/zip")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    page = args.html.read_bytes().replace(b"<head>", b'<head><meta name="methorium-local-occt">', 1)
    with ThreadingHTTPServer(("127.0.0.1", 0), BuildHost) as host:
        address = "127.0.0.1:" + str(host.server_port)
        url = "http://" + address + "/"
        print(url, flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            host.serve_forever()
        except KeyboardInterrupt:
            pass
