/**
 * Vercel Serverless Function: Understat API proxy
 * Modeled directly on probberechts/soccerdata/understat.py
 * Endpoints:
 *   /api/understat?league=EPL&season=2026
 *   /api/understat?match=12345
 */
const ALLOWED_LEAGUES = new Set(["EPL", "La_liga", "Serie_A", "Bundesliga", "Ligue_1"]);

export default async function handler(req, res) {
  const league = String(req.query.league || "").trim();
  const season = String(req.query.season || "").trim();
  const match = String(req.query.match || "").trim();

  let target = "";
  let referer = "https://understat.com/";
  if (match && /^\d{1,10}$/.test(match)) {
    target = `https://understat.com/getMatchData/${match}`;
    referer = `https://understat.com/match/${match}`;
  } else if (ALLOWED_LEAGUES.has(league) && /^\d{4}$/.test(season)) {
    target = `https://understat.com/getLeagueData/${league}/${season}`;
    referer = `https://understat.com/league/${league}/${season}`;
  } else {
    return res.status(400).json({ error: "Invalid Understat parameters" });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    // 1. Obtain session cookie from homepage (mirrors understat.py _ensure_cookies)
    const homeResp = await fetch("https://understat.com/", {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: ctrl.signal,
    });
    const setCookie = homeResp.headers.get("set-cookie") || "";
    const cookieHeader = setCookie
      .split(",")
      .map((c) => c.split(";")[0].trim())
      .filter(Boolean)
      .join("; ");

    // 2. Call AJAX JSON endpoint
    const upstream = await fetch(target, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        "X-Requested-With": "XMLHttpRequest",
        Accept: "application/json, text/javascript, */*; q=0.01",
        Referer: referer,
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
      signal: ctrl.signal,
    });
    clearTimeout(timer);

    const text = await upstream.text();
    if (!upstream.ok || text.trim().startsWith("<")) {
      return res.status(503).json({
        error: "Understat temporarily unavailable or under maintenance",
      });
    }
    const data = JSON.parse(text);
    res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate=1800");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(200).json({ source: "Understat", data });
  } catch (err) {
    clearTimeout(timer);
    return res.status(502).json({ error: err?.message || "Understat fetch failed" });
  }
}
