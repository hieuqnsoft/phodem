/**
 * Vercel Serverless Function: ClubElo API proxy
 * Modeled directly on probberechts/soccerdata/clubelo.py (http://api.clubelo.com)
 * Endpoints:
 *   /api/clubelo?date=2026-12-27
 *   /api/clubelo?team=Arsenal
 */
function parseClubEloCsv(text) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    if (cols.length < 4) continue;
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = (cols[j] || "").trim();
    }
    rows.push(obj);
  }
  return rows;
}

export default async function handler(req, res) {
  const date = String(req.query.date || "").trim();
  const team = String(req.query.team || "").trim();

  let target = "";
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    target = `http://api.clubelo.com/${date}`;
  } else if (team && /^[A-Za-z0-9_-]{2,40}$/.test(team)) {
    target = `http://api.clubelo.com/${encodeURIComponent(team)}`;
  } else {
    const today = new Date().toISOString().slice(0, 10);
    target = `http://api.clubelo.com/${today}`;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const upstream = await fetch(target, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `ClubElo HTTP ${upstream.status}` });
    }
    const text = await upstream.text();
    const rows = parseClubEloCsv(text);
    res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=7200");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(200).json({ source: "ClubElo", count: rows.length, rows });
  } catch (err) {
    clearTimeout(timer);
    return res.status(504).json({ error: err?.message || "ClubElo upstream timeout" });
  }
}
