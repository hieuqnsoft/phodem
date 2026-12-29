/**
 * Vercel Serverless Function: Pure probberechts/soccerdata (ESPN) Match Aggregator
 * Endpoint:
 *   GET /api/matches?date=YYYY-MM-DD
 *
 * Solves Vietnam ISP throttling/blocking of direct browser requests to site.api.espn.com,
 * eliminates 28-connection browser fan-out, and performs exact fixed UTC+7 (Asia/Ho_Chi_Minh)
 * calendar filtering server-side across [date-1, date, date+1] ESPN scoreboard windows.
 */

const VN_OFFSET_MS = 7 * 3600 * 1000;

const ESPN_LEAGUES = [
  { key: "ENG-Premier League", espn: "eng.1", priority: 1 },
  { key: "INT-Champions League", espn: "uefa.champions", priority: 2 },
  { key: "ESP-La Liga", espn: "esp.1", priority: 3 },
  { key: "ITA-Serie A", espn: "ita.1", priority: 4 },
  { key: "VNM-V.League 1", espn: "aff.championship", priority: 5 },
  { key: "GER-Bundesliga", espn: "ger.1", priority: 6 },
  { key: "FRA-Ligue 1", espn: "fra.1", priority: 7 },
  { key: "INT-Europa League", espn: "uefa.europa", priority: 8 },
  { key: "INT-Conference League", espn: "uefa.europa.conf", priority: 9 },
  { key: "AFC-Champions League Two", espn: "afc.cup", priority: 10 },
  { key: "AFC-Champions League Elite", espn: "afc.champions", priority: 11 },
  { key: "ENG-FA Cup", espn: "eng.fa", priority: 12 },
  { key: "KSA-Saudi Pro League", espn: "ksa.1", priority: 13 },
  { key: "USA-MLS", espn: "usa.1", priority: 14 },
];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function getVietnamTodayStr() {
  const vn = new Date(Date.now() + VN_OFFSET_MS);
  return `${vn.getUTCFullYear()}-${pad2(vn.getUTCMonth() + 1)}-${pad2(vn.getUTCDate())}`;
}

function toVietnamDateKey(isoStr) {
  const ts = Date.parse(isoStr);
  if (!Number.isFinite(ts)) return String(isoStr || "").slice(0, 10);
  const vn = new Date(ts + VN_OFFSET_MS);
  return `${vn.getUTCFullYear()}-${pad2(vn.getUTCMonth() + 1)}-${pad2(vn.getUTCDate())}`;
}

function shiftYmd(dateStr, deltaDays) {
  const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(dateStr || "").replace(/-/g, "");
  const utc = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays));
  return `${utc.getUTCFullYear()}${pad2(utc.getUTCMonth() + 1)}${pad2(utc.getUTCDate())}`;
}

async function fetchLeagueDay(slug, yyyymmdd) {
  const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?dates=${yyyymmdd}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const resp = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; SoccerDataHub/1.0)",
        Accept: "application/json",
      },
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return { ok: false, events: [] };
    const data = await resp.json();
    return { ok: true, events: Array.isArray(data.events) ? data.events : [] };
  } catch (_) {
    clearTimeout(timer);
    return { ok: false, events: [] };
  }
}

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");

  const rawDate = String(req.query?.date || "").trim();
  const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getVietnamTodayStr();

  // Vietnam day D (UTC+7) spans [D-1 17:00 UTC .. D 16:59 UTC].
  // Query prevYmd (D-1) and currYmd (D) on ESPN (US Eastern Time) server-side.
  const prevYmd = shiftYmd(dateStr, -1);
  const currYmd = shiftYmd(dateStr, 0);

  let okCount = 0;
  let failCount = 0;

  const perLeague = await Promise.all(
    ESPN_LEAGUES.map(async (lg) => {
      const [prevRes, currRes] = await Promise.all([
        fetchLeagueDay(lg.espn, prevYmd),
        fetchLeagueDay(lg.espn, currYmd),
      ]);
      if (prevRes.ok) okCount++;
      else failCount++;
      if (currRes.ok) okCount++;
      else failCount++;

      const seen = new Set();
      const matched = [];
      for (const ev of [...prevRes.events, ...currRes.events]) {
        const id = String(ev?.id || "");
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const dateIso = ev.date || ev.competitions?.[0]?.date || "";
        if (toVietnamDateKey(dateIso) === dateStr) {
          matched.push(ev);
        }
      }
      return { leagueKey: lg.key, events: matched };
    })
  );

  // Short CDN cache when healthy; never cache failed upstream bursts
  if (failCount === 0) {
    res.setHeader("Cache-Control", "s-maxage=45, stale-while-revalidate=90");
  } else {
    res.setHeader("Cache-Control", "no-store");
  }

  return res.status(200).json({
    ok: okCount > 0,
    source: "ESPN (soccerdata server aggregator)",
    date: dateStr,
    timezone: "Asia/Ho_Chi_Minh (UTC+7)",
    queriedEspnDates: [prevYmd, currYmd],
    okCalls: okCount,
    failedCalls: failCount,
    leagues: perLeague.filter((x) => x.events.length > 0),
  });
}
