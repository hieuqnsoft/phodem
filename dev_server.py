#!/usr/bin/env python3
"""Local development server mirroring ALL probberechts/soccerdata API endpoints."""

import csv
import http.cookiejar
import http.server
import io
import json
import os
import re
import socketserver
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8080

ALLOWED_MH_CODES = {"E0", "SP1", "I1", "D1", "F1"}
ALLOWED_UNDERSTAT_LEAGUES = {"EPL", "La_liga", "Serie_A", "Bundesliga", "Ligue_1"}
SOFASCORE_PATH_RE = re.compile(
    r"^(config/default-unique-tournaments/EN/football|"
    r"unique-tournament/\d+/(seasons|season/\d+/(standings/total|rounds|events/round/\d+))|"
    r"event/\d+/(incidents|statistics|lineups)|"
    r"sport/football/scheduled-events/\d{4}-\d{2}-\d{2})$"
)

CACHE = {}
CACHE_TTL = 600

ESPN_REWRITES = [
    ("/api/espn-site/", "https://site.api.espn.com/"),
    ("/api/espn-web/", "https://site.web.api.espn.com/"),
    ("/api/espn-core/", "https://sports.core.api.espn.com/"),
]


class SoccerDataProxyHandler(http.server.SimpleHTTPRequestHandler):
    def _send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "public, max-age=120")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _get_cache(self, key):
        entry = CACHE.get(key)
        if entry and time.time() - entry[0] < CACHE_TTL:
            return entry[1]
        return None

    def _set_cache(self, key, val):
        CACHE[key] = (time.time(), val)

    def _handle_match_history(self, query_str):
        params = urllib.parse.parse_qs(query_str)
        code = (params.get("code", [""])[0] or "").upper()
        season = params.get("season", [""])[0] or ""
        if code not in ALLOWED_MH_CODES or not re.match(r"^\d{4}$", season):
            self._send_json(400, {"error": "Invalid season or league code"})
            return

        ck = ("mh", season, code)
        cached = self._get_cache(ck)
        if cached:
            self._send_json(200, cached)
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
                payload = {"source": "MatchHistory", "season": season, "code": code, "count": len(rows), "rows": rows}
                self._set_cache(ck, payload)
                self._send_json(200, payload)
        except urllib.error.HTTPError as e:
            self._send_json(e.code, {"error": f"MatchHistory HTTP {e.code}"})
        except Exception as e:
            self._send_json(502, {"error": str(e)})

    def _handle_clubelo(self, query_str):
        params = urllib.parse.parse_qs(query_str)
        date = (params.get("date", [""])[0] or "").strip()
        team = (params.get("team", [""])[0] or "").strip()
        if date and re.match(r"^\d{4}-\d{2}-\d{2}$", date):
            target = f"http://api.clubelo.com/{date}"
            ck = ("clubelo", date)
        elif team and re.match(r"^[A-Za-z0-9_-]{2,40}$", team):
            target = f"http://api.clubelo.com/{urllib.parse.quote(team)}"
            ck = ("clubelo_team", team)
        else:
            today = time.strftime("%Y-%m-%d", time.gmtime())
            target = f"http://api.clubelo.com/{today}"
            ck = ("clubelo", today)

        cached = self._get_cache(ck)
        if cached:
            self._send_json(200, cached)
            return

        req = urllib.request.Request(target, headers={"User-Agent": "Mozilla/5.0"})
        try:
            with urllib.request.urlopen(req, timeout=4) as resp:
                text = resp.read().decode("utf-8", errors="ignore").lstrip("\ufeff")
                reader = csv.DictReader(io.StringIO(text))
                rows = [{k.strip(): (v or "").strip() for k, v in row.items() if k} for row in reader]
                payload = {"source": "ClubElo", "count": len(rows), "rows": rows}
                self._set_cache(ck, payload)
                self._send_json(200, payload)
        except urllib.error.HTTPError as e:
            self._send_json(e.code, {"error": f"ClubElo HTTP {e.code}"})
        except Exception as e:
            self._send_json(504, {"error": str(e)})

    def _handle_understat(self, query_str):
        params = urllib.parse.parse_qs(query_str)
        league = (params.get("league", [""])[0] or "").strip()
        season = (params.get("season", [""])[0] or "").strip()
        match = (params.get("match", [""])[0] or "").strip()

        if match and re.match(r"^\d{1,10}$", match):
            target = f"https://understat.com/getMatchData/{match}"
            referer = f"https://understat.com/match/{match}"
            ck = ("understat_m", match)
        elif league in ALLOWED_UNDERSTAT_LEAGUES and re.match(r"^\d{4}$", season):
            target = f"https://understat.com/getLeagueData/{league}/{season}"
            referer = f"https://understat.com/league/{league}/{season}"
            ck = ("understat_l", league, season)
        else:
            self._send_json(400, {"error": "Invalid Understat parameters"})
            return

        cached = self._get_cache(ck)
        if cached:
            self._send_json(200, cached)
            return

        cj = http.cookiejar.CookieJar()
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
        try:
            opener.open(urllib.request.Request("https://understat.com/", headers={"User-Agent": "Mozilla/5.0"}), timeout=5)
            req = urllib.request.Request(
                target,
                headers={
                    "User-Agent": "Mozilla/5.0",
                    "X-Requested-With": "XMLHttpRequest",
                    "Accept": "application/json, text/javascript, */*; q=0.01",
                    "Referer": referer,
                },
            )
            with opener.open(req, timeout=6) as resp:
                text = resp.read().decode("utf-8", errors="ignore")
                if text.lstrip().startswith("<"):
                    self._send_json(503, {"error": "Understat maintenance"})
                    return
                data = json.loads(text)
                payload = {"source": "Understat", "data": data}
                self._set_cache(ck, payload)
                self._send_json(200, payload)
        except urllib.error.HTTPError as e:
            self._send_json(e.code, {"error": f"Understat HTTP {e.code}"})
        except Exception as e:
            self._send_json(503, {"error": str(e)})

    def _handle_sofascore(self, query_str):
        params = urllib.parse.parse_qs(query_str)
        path = (params.get("path", [""])[0] or "").lstrip("/")
        if not SOFASCORE_PATH_RE.match(path):
            self._send_json(400, {"error": "Invalid Sofascore path"})
            return

        ck = ("sofascore", path)
        cached = self._get_cache(ck)
        if cached:
            self._send_json(200, cached)
            return

        target = f"https://api.sofascore.com/api/v1/{path}"
        req = urllib.request.Request(
            target,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                "Accept": "application/json",
                "Origin": "https://www.sofascore.com",
                "Referer": "https://www.sofascore.com/",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=6) as resp:
                data = json.loads(resp.read().decode("utf-8", errors="ignore"))
                self._set_cache(ck, data)
                self._send_json(200, data)
        except urllib.error.HTTPError as e:
            self._send_json(e.code, {"error": f"Sofascore HTTP {e.code}"})
        except Exception as e:
            self._send_json(502, {"error": str(e)})

    def _handle_node_api(self, module_path, method, query_str, raw_body=b""):
        params = {k: v[0] for k, v in urllib.parse.parse_qs(query_str).items()}
        body_obj = {}
        if raw_body:
            try:
                body_obj = json.loads(raw_body.decode("utf-8", errors="ignore"))
            except Exception:
                body_obj = {}

        runner = f"""
import handler from '{module_path}';
const payloadIn = JSON.parse(process.env.__API_REQ || '{{}}');
let statusCode = 200;
let headers = {{}};
let out = null;
let binB64 = null;
const res = {{
  setHeader(k, v) {{ headers[String(k).toLowerCase()] = String(v); }},
  status(c) {{ statusCode = c; return this; }},
  json(d) {{ out = d; return this; }},
  send(d) {{
    if (Buffer.isBuffer(d) || d instanceof Uint8Array) {{
      binB64 = Buffer.from(d).toString('base64');
    }} else {{
      out = d;
    }}
    return this;
  }},
}};
await handler({{ method: payloadIn.method, query: payloadIn.query || {{}}, body: payloadIn.body || {{}}, headers: {{}} }}, res);
process.stdout.write(JSON.stringify({{ statusCode, headers, out, binB64 }}));
"""
        env = dict(os.environ)
        env["__API_REQ"] = json.dumps({"method": method, "query": params, "body": body_obj})
        try:
            proc = subprocess.run(
                ["node", "--input-type=module", "-e", runner],
                capture_output=True,
                text=True,
                timeout=20,
                env=env,
            )
            if proc.returncode != 0 or not proc.stdout.strip():
                self._send_json(500, {"ok": False, "error": proc.stderr.strip() or "Node API handler error"})
                return
            res_obj = json.loads(proc.stdout.strip())
            status_code = int(res_obj.get("statusCode", 200))
            if res_obj.get("binB64"):
                import base64
                raw_bin = base64.b64decode(res_obj["binB64"])
                ct = (res_obj.get("headers") or {}).get("content-type", "application/octet-stream")
                self.send_response(status_code)
                self.send_header("Content-Type", ct)
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(raw_bin)))
                self.end_headers()
                self.wfile.write(raw_bin)
                return
            self._send_json(status_code, res_obj.get("out") or {})
        except Exception as e:
            self._send_json(500, {"ok": False, "error": str(e)})

    def do_POST(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == "/api/zalo-notify":
            length = int(self.headers.get("Content-Length", "0") or "0")
            raw_body = self.rfile.read(length) if length > 0 else b""
            self._handle_node_api("./api/zalo-notify.js", "POST", parsed.query, raw_body)
            return
        self._send_json(404, {"error": "Not found"})

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == "/api/matches":
            self._handle_node_api("./api/matches.js", "GET", parsed.query)
            return
        if parsed.path == "/api/zalo-notify":
            self._handle_node_api("./api/zalo-notify.js", "GET", parsed.query)
            return
        if parsed.path == "/api/match-history":
            self._handle_match_history(parsed.query)
            return
        if parsed.path == "/api/clubelo":
            self._handle_clubelo(parsed.query)
            return
        if parsed.path == "/api/understat":
            self._handle_understat(parsed.query)
            return
        if parsed.path == "/api/sofascore":
            self._handle_sofascore(parsed.query)
            return

        for prefix, target_base in ESPN_REWRITES:
            if self.path.startswith(prefix):
                target_url = target_base + self.path[len(prefix):]
                req = urllib.request.Request(target_url, headers={"User-Agent": "Mozilla/5.0"})
                try:
                    with urllib.request.urlopen(req, timeout=10) as resp:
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
        sys.stderr.write(f"[soccerdata-dev] {self.address_string()} - {fmt % args}\n")
        sys.stderr.flush()


class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    with ReusableTCPServer(("127.0.0.1", PORT), SoccerDataProxyHandler) as httpd:
        print(f"Serving pure SoccerData app at http://localhost:{PORT}", flush=True)
        httpd.serve_forever()
