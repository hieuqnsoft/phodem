/**
 * Vercel Serverless Function: Football-Data.co.uk MatchHistory + xG proxy
 * Modeled on probberechts/soccerdata/match_history.py
 * Endpoint: /api/match-history?season=2627&code=E0
 */
const ALLOWED_CODES = new Set(["E0", "SP1", "I1", "D1", "F1"]);

function parseCsvToRows(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const lines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    if (cols.length < 6) continue;
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = (cols[j] || "").trim();
    }
    if (obj.HomeTeam && obj.AwayTeam) rows.push(obj);
  }
  return rows;
}

export default async function handler(req, res) {
  const code = String(req.query.code || "").toUpperCase();
  const season = String(req.query.season || "");

  if (!ALLOWED_CODES.has(code) || !/^\d{4}$/.test(season)) {
    return res.status(400).json({ error: "Invalid season or league code" });
  }

  const url = `https://www.football-data.co.uk/mmz4281/${season}/${code}.csv`;
  try {
    const upstream = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `Upstream HTTP ${upstream.status}` });
    }
    const text = await upstream.text();
    const rows = parseCsvToRows(text);
    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(200).json({ season, code, count: rows.length, rows });
  } catch (err) {
    return res.status(502).json({ error: err?.message || "Upstream fetch failed" });
  }
}
