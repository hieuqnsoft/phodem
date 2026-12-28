/**
 * Vercel Serverless Function: Sofascore API proxy
 * Modeled directly on probberechts/soccerdata/sofascore.py
 * Endpoint: /api/sofascore?path=unique-tournament/626/seasons
 */
const ALLOWED_PATH_RE =
  /^(config\/default-unique-tournaments\/EN\/football|unique-tournament\/\d+\/(seasons|season\/\d+\/(standings\/total|rounds|events\/round\/\d+))|event\/\d+\/(incidents|statistics|lineups)|sport\/football\/scheduled-events\/\d{4}-\d{2}-\d{2})$/;

export default async function handler(req, res) {
  const path = String(req.query.path || "").replace(/^\/+/, "");
  if (!ALLOWED_PATH_RE.test(path)) {
    return res.status(400).json({ error: "Invalid Sofascore API path" });
  }

  const target = `https://api.sofascore.com/api/v1/${path}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const upstream = await fetch(target, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "application/json",
        Origin: "https://www.sofascore.com",
        Referer: "https://www.sofascore.com/",
      },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json({ error: `Sofascore HTTP ${upstream.status}` });
    }
    const data = await upstream.json();
    res.setHeader("Cache-Control", "s-maxage=120, stale-while-revalidate=300");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(200).json(data);
  } catch (err) {
    clearTimeout(timer);
    return res.status(502).json({ error: err?.message || "Sofascore fetch failed" });
  }
}
