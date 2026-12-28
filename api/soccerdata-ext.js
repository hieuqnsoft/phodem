/**
 * Vercel Serverless Function: FBref & SoFIFA proxy
 * Modeled on probberechts/soccerdata/fbref.py & sofifa.py
 * Endpoints:
 *   /api/soccerdata-ext?source=fbref&compId=9&slug=Premier-League
 *   /api/soccerdata-ext?source=sofifa&lg=13
 */
export default async function handler(req, res) {
  const source = String(req.query.source || "").toLowerCase();
  let target = "";

  if (source === "fbref") {
    const compId = String(req.query.compId || "");
    const slug = String(req.query.slug || "");
    if (!/^\d{1,4}$/.test(compId) || !/^[A-Za-z0-9_-]{2,40}$/.test(slug)) {
      return res.status(400).json({ error: "Invalid FBref parameters" });
    }
    target = `https://fbref.com/en/comps/${compId}/${slug}-Stats`;
  } else if (source === "sofifa") {
    const lg = String(req.query.lg || "");
    if (!/^\d{1,4}$/.test(lg)) {
      return res.status(400).json({ error: "Invalid SoFIFA league id" });
    }
    target = `https://sofifa.com/teams?lg=${lg}`;
  } else {
    return res.status(400).json({ error: "Unsupported source" });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const upstream = await fetch(target, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/json,*/*",
      },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!upstream.ok) {
      return res
        .status(upstream.status)
        .json({ error: `${source} HTTP ${upstream.status}` });
    }
    const html = await upstream.text();
    res.setHeader("Cache-Control", "s-maxage=900, stale-while-revalidate=3600");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(200).json({ source, ok: true, length: html.length });
  } catch (err) {
    clearTimeout(timer);
    return res.status(502).json({ error: err?.message || "Upstream fetch failed" });
  }
}
