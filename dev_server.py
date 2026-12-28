#!/usr/bin/env python3
"""Local development server mirroring vercel.json rewrites & api/match-history.js."""

import csv
import http.server
import io
import json
import re
import socketserver
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080

ALLOWED_CODES = {"E0", "SP1", "I1", "D1", "F1"}
MH_CACHE = {}  # (season, code) -> (ts, payload)
MH_TTL = 600

REWRITES = [
    ("/api/espn-site/", "https://site.api.espn.com/"),
    ("/api/espn-web/", "https://site.web.api.espn.com/"),
    ("/api/espn-core/", "https://sports.core.api.espn.com/"),
    ("/api/livescore/", "https://prod-public-api.livescore.com/v1/api/app/"),
    ("/api/clubelo/", "http://api.clubelo.com/"),
    ("/api/football-data/", "https://api.football-data.org/v4/"),
]


class ProxyHandler(http.server.SimpleHTTPRequestHandler):
    def _send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "public, max-age=120")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_match_history(self, query_str):
        params = urllib.parse.parse_qs(query_str)
        code = (params.get("code", [""])[0] or "").upper()
        season = params.get("season", [""])[0] or ""
        if code not in ALLOWED_CODES or not re.match(r"^\d{4}$", season):
            self._send_json(400, {"error": "Invalid season or league code"})
            return

        cache_key = (season, code)
        cached = MH_CACHE.get(cache_key)
        if cached and time.time() - cached[0] < MH_TTL:
            self._send_json(200, cached[1])
            return

        url = f"https://www.football-data.co.uk/mmz4281/{season}/{code}.csv"
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                text = resp.read().decode("utf-8", errors="ignore").lstrip("\ufeff")
                reader = csv.DictReader(io.StringIO(text))
                rows = [
                    {k.strip(): (v or "").strip() for k, v in row.items() if k}
                    for row in reader
                    if row.get("HomeTeam") and row.get("AwayTeam")
                ]
                payload = {"season": season, "code": code, "count": len(rows), "rows": rows}
                MH_CACHE[cache_key] = (time.time(), payload)
                self._send_json(200, payload)
        except urllib.error.HTTPError as e:
            self._send_json(e.code, {"error": f"Upstream HTTP {e.code}"})
        except Exception as e:
            self._send_json(502, {"error": str(e)})

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == "/api/match-history":
            self._handle_match_history(parsed.query)
            return

        for prefix, target_base in REWRITES:
            if self.path.startswith(prefix):
                target_url = target_base + self.path[len(prefix):]
                req = urllib.request.Request(
                    target_url,
                    headers={"User-Agent": "Mozilla/5.0"},
                )
                try:
                    with urllib.request.urlopen(req, timeout=12) as resp:
                        body = resp.read()
                        self.send_response(resp.status)
                        ct = resp.headers.get("Content-Type", "application/json; charset=utf-8")
                        self.send_header("Content-Type", ct)
                        self.send_header("Access-Control-Allow-Origin", "*")
                        self.send_header("Cache-Control", "public, max-age=60")
                        self.send_header("Content-Length", str(len(body)))
                        self.end_headers()
                        self.wfile.write(body)
                except urllib.error.HTTPError as e:
                    body = e.read()
                    self.send_response(e.code)
                    self.send_header("Content-Type", "application/json; charset=utf-8")
                    self.send_header("Access-Control-Allow-Origin", "*")
                    self.end_headers()
                    self.wfile.write(body)
                except Exception as e:
                    self._send_json(502, {"error": str(e)})
                return

        super().do_GET()

    def log_message(self, fmt, *args):
        sys.stderr.write(f"[dev_server] {self.address_string()} - {fmt % args}\n")
        sys.stderr.flush()


class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    with ReusableTCPServer(("127.0.0.1", PORT), ProxyHandler) as httpd:
        print(f"Serving williamhieu at http://localhost:{PORT}", flush=True)
        httpd.serve_forever()
