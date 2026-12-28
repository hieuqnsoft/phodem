/**
 * Multi-source soccer data engine modeled directly on probberechts/soccerdata:
 *  - ESPN API (soccerdata/espn.py): Live scoreboards, matchsheets (boxscore), lineups, standings, player leaders.
 *  - Football-Data.co.uk (soccerdata/match_history.py): Full season match history with xG (HxG/AxG), shots, corners, cards & Bet365 odds.
 *  - LiveScore Vietnam (Sofascore-equivalent coverage): Live V.League 1 standings, 182 season matches, and match goalscorer incidents.
 */
window.SoccerData = (() => {
  const {
    LEAGUES,
    LEAGUE_MAP,
    getCurrentSeasonYear,
    getMatchHistorySeasonCode,
    getSeasonLabel,
    getShortClubName,
  } = window.WH_CONFIG;

  // In-memory cache with TTL
  const memCache = new Map();
  const SOURCE_HEALTH = {
    espn: "idle",
    matchHistory: "idle",
    vleague: "idle",
  };

  function getCached(key, maxAgeMs) {
    const mem = memCache.get(key);
    if (mem && Date.now() - mem.ts < maxAgeMs) return mem.data;
    try {
      const raw = localStorage.getItem(`sd_${key}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Date.now() - parsed.ts < maxAgeMs) {
          memCache.set(key, parsed);
          return parsed.data;
        }
      }
    } catch (_) {}
    return null;
  }

  function setCached(key, data) {
    const entry = { ts: Date.now(), data };
    memCache.set(key, entry);
    try {
      localStorage.setItem(`sd_${key}`, JSON.stringify(entry));
    } catch (_) {}
  }

  function clearAllCache() {
    memCache.clear();
    try {
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith("sd_")) localStorage.removeItem(k);
      });
    } catch (_) {}
  }

  async function fetchJsonWithFallback(urls, timeoutMs = 10000) {
    let lastErr = null;
    for (const url of urls) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) {
          return await res.json();
        }
        lastErr = new Error(`HTTP ${res.status} for ${url}`);
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
      }
    }
    throw lastErr || new Error("All endpoints failed");
  }

  async function fetchTextWithFallback(urls, timeoutMs = 12000) {
    let lastErr = null;
    for (const url of urls) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) {
          return await res.text();
        }
        lastErr = new Error(`HTTP ${res.status} for ${url}`);
      } catch (err) {
        clearTimeout(timer);
        lastErr = err;
      }
    }
    throw lastErr || new Error("All text endpoints failed");
  }

  // Convert American odds (-155, +125, "EVEN", "-105") to Decimal odds ("1.65", "2.25", "2.00")
  function americanToDecimal(val) {
    if (val === null || val === undefined || val === "") return null;
    const str = String(val).trim().toUpperCase();
    if (str === "EVEN" || str === "EV" || str === "PK") return "2.00";
    const n = Number(str.replace("+", ""));
    if (!Number.isFinite(n) || n === 0) return null;
    if (n > 0) return (1 + n / 100).toFixed(2);
    return (1 + 100 / Math.abs(n)).toFixed(2);
  }

  function parseLineNum(val) {
    if (val === null || val === undefined || val === "") return null;
    const str = String(val).trim().toUpperCase();
    if (str === "PK" || str === "EVEN") return 0;
    const m = str.match(/([+-]?\d+(\.\d+)?)/);
    return m ? parseFloat(m[1]) : null;
  }

  function parseEspnOdds(oddsList) {
    if (!Array.isArray(oddsList) || oddsList.length === 0) return null;
    const o = oddsList.find(
      (x) =>
        x &&
        (x.pointSpread ||
          x.total ||
          x.moneyline ||
          x.overUnder !== undefined ||
          x.homeTeamOdds ||
          x.details)
    );
    if (!o) return null;

    // 1. Asian Handicap / Spread (home perspective: negative means home gives handicap)
    const psHome = o.pointSpread?.home?.close || o.pointSpread?.home?.open;
    const psAway = o.pointSpread?.away?.close || o.pointSpread?.away?.open;
    let homeSpread = parseLineNum(psHome?.line);
    let awaySpread = parseLineNum(psAway?.line);

    if (homeSpread === null && o.spread !== undefined && o.spread !== null) {
      homeSpread = Number(o.spread);
    }
    if (homeSpread !== null && awaySpread === null) {
      awaySpread = homeSpread === 0 ? 0 : -homeSpread;
    } else if (awaySpread !== null && homeSpread === null) {
      homeSpread = awaySpread === 0 ? 0 : -awaySpread;
    }

    const homeSpreadOdds =
      americanToDecimal(psHome?.odds) ||
      americanToDecimal(o.homeTeamOdds?.spreadOdds) ||
      (o.homeTeamOdds?.current?.spread?.decimal
        ? Number(o.homeTeamOdds.current.spread.decimal).toFixed(2)
        : null);
    const awaySpreadOdds =
      americanToDecimal(psAway?.odds) ||
      americanToDecimal(o.awayTeamOdds?.spreadOdds) ||
      (o.awayTeamOdds?.current?.spread?.decimal
        ? Number(o.awayTeamOdds.current.spread.decimal).toFixed(2)
        : null);

    // 2. Over / Under (Tài / Xỉu)
    const totOver = o.total?.over?.close || o.total?.over?.open;
    const totUnder = o.total?.under?.close || o.total?.under?.open;
    let overUnder = parseLineNum(totOver?.line);
    if (overUnder === null && o.overUnder !== undefined && o.overUnder !== null) {
      overUnder = Number(o.overUnder);
    }
    const overOdds =
      americanToDecimal(totOver?.odds) || americanToDecimal(o.overOdds);
    const underOdds =
      americanToDecimal(totUnder?.odds) || americanToDecimal(o.underOdds);

    // 3. 1X2 Moneyline (Kèo chính)
    const mlHome = o.moneyline?.home?.close || o.moneyline?.home?.open;
    const mlDraw = o.moneyline?.draw?.close || o.moneyline?.draw?.open;
    const mlAway = o.moneyline?.away?.close || o.moneyline?.away?.open;

    const homeMl =
      americanToDecimal(mlHome?.odds) ||
      americanToDecimal(o.homeTeamOdds?.moneyLine) ||
      (o.homeTeamOdds?.current?.moneyLine?.decimal
        ? Number(o.homeTeamOdds.current.moneyLine.decimal).toFixed(2)
        : null);
    const drawMl =
      americanToDecimal(mlDraw?.odds) ||
      americanToDecimal(o.drawOdds?.moneyLine) ||
      (o.drawOdds?.current?.moneyLine?.decimal
        ? Number(o.drawOdds.current.moneyLine.decimal).toFixed(2)
        : null);
    const awayMl =
      americanToDecimal(mlAway?.odds) ||
      americanToDecimal(o.awayTeamOdds?.moneyLine) ||
      (o.awayTeamOdds?.current?.moneyLine?.decimal
        ? Number(o.awayTeamOdds.current.moneyLine.decimal).toFixed(2)
        : null);

    if (
      homeSpread === null &&
      overUnder === null &&
      !homeMl &&
      !awayMl &&
      !o.details
    ) {
      return null;
    }

    return {
      isLiveBookmaker: true,
      provider: o.provider?.displayName || o.provider?.name || "DraftKings",
      details: o.details || "",
      spread: homeSpread,
      homeSpread,
      awaySpread,
      homeSpreadOdds,
      awaySpreadOdds,
      overUnder,
      overOdds,
      underOdds,
      homeMl,
      drawMl,
      awayMl,
    };
  }

  // =========================================================================
  // 1. ESPN CLIENT (soccerdata/espn.py)
  // =========================================================================
  function normalizeEspnEvent(ev, leagueMeta) {
    const comp = ev.competitions?.[0];
    if (!comp) return null;
    const competitors = comp.competitors || [];
    const homeComp = competitors.find((c) => c.homeAway === "home") || competitors[0];
    const awayComp = competitors.find((c) => c.homeAway === "away") || competitors[1];
    if (!homeComp || !awayComp) return null;

    const statusObj = comp.status || ev.status || {};
    const statusType = statusObj.type || {};
    const state = statusType.state || "pre"; // 'pre' | 'in' | 'post'
    const isLive = state === "in";
    const isFinished = state === "post" || statusType.completed === true;
    const isUpcoming = !isLive && !isFinished;

    const homeId = String(homeComp.team?.id || homeComp.id || "");
    const awayId = String(awayComp.team?.id || awayComp.id || "");
    const homeScore =
      homeComp.score !== undefined && homeComp.score !== "" && !isUpcoming
        ? Number(homeComp.score)
        : null;
    const awayScore =
      awayComp.score !== undefined && awayComp.score !== "" && !isUpcoming
        ? Number(awayComp.score)
        : null;

    const details = Array.isArray(comp.details) ? comp.details : [];
    const events = details
      .filter((d) => d.scoringPlay || d.redCard)
      .map((d) => {
        const teamId = String(d.team?.id || "");
        const teamSide = teamId === homeId ? "home" : "away";
        const athlete = d.athletesInvolved?.[0]?.displayName || d.athletesInvolved?.[0]?.shortName || "";
        return {
          minute: d.clock?.displayValue || "",
          type: d.redCard ? "red_card" : "goal",
          teamSide,
          player: athlete,
          penalty: !!d.penaltyKick,
          ownGoal: !!d.ownGoal,
        };
      });

    const dateIso = ev.date || comp.date;
    return {
      id: String(ev.id),
      source: "espn",
      leagueKey: leagueMeta.key,
      leagueName: leagueMeta.name,
      leagueShort: leagueMeta.shortName,
      leagueFlag: leagueMeta.flag,
      leagueLogo: leagueMeta.logo,
      leaguePriority: leagueMeta.priority,
      espnSlug: leagueMeta.espn,
      dateIso,
      timestamp: new Date(dateIso).getTime(),
      statusShort: statusType.shortDetail || statusType.detail || (isFinished ? "FT" : "NS"),
      clock: statusObj.displayClock || "",
      isLive,
      isFinished,
      isUpcoming,
      venue: comp.venue?.fullName || "",
      round: comp.notes?.[0]?.headline || "",
      home: {
        id: homeId,
        name: homeComp.team?.displayName || homeComp.team?.name || "",
        shortName: getShortClubName(homeComp.team?.displayName || homeComp.team?.shortDisplayName || ""),
        logo: homeComp.team?.logo || "",
        score: homeScore,
        form: homeComp.form || "",
        record: homeComp.records?.[0]?.summary || "",
      },
      away: {
        id: awayId,
        name: awayComp.team?.displayName || awayComp.team?.name || "",
        shortName: getShortClubName(awayComp.team?.displayName || awayComp.team?.shortDisplayName || ""),
        logo: awayComp.team?.logo || "",
        score: awayScore,
        form: awayComp.form || "",
        record: awayComp.records?.[0]?.summary || "",
      },
      events,
      odds: parseEspnOdds(comp.odds),
    };
  }

  async function fetchEspnScoreboardForLeague(leagueMeta, yyyymmdd, force = false) {
    if (!leagueMeta.espn) return [];
    const cacheKey = `espn_sb_${leagueMeta.espn}_${yyyymmdd}`;
    if (!force) {
      const cached = getCached(cacheKey, 90 * 1000);
      if (cached) return cached;
    }
    const path = `apis/site/v2/sports/soccer/${leagueMeta.espn}/scoreboard?dates=${yyyymmdd}`;
    try {
      const data = await fetchJsonWithFallback([
        `https://site.api.espn.com/${path}`,
        `/api/espn-site/${path}`,
      ]);
      SOURCE_HEALTH.espn = "ok";
      const list = (data.events || [])
        .map((ev) => normalizeEspnEvent(ev, leagueMeta))
        .filter(Boolean);
      setCached(cacheKey, list);
      return list;
    } catch (err) {
      console.warn(`ESPN scoreboard failed for ${leagueMeta.espn}:`, err);
      return [];
    }
  }

  async function fetchEspnMatchSummary(espnSlug, eventId) {
    const cacheKey = `espn_sum_${espnSlug}_${eventId}`;
    const cached = getCached(cacheKey, 2 * 60 * 1000);
    if (cached) return cached;

    const path = `apis/site/v2/sports/soccer/${espnSlug}/summary?event=${eventId}`;
    const data = await fetchJsonWithFallback([
      `https://site.api.espn.com/${path}`,
      `/api/espn-site/${path}`,
    ]);

    const boxTeams = data.boxscore?.teams || [];
    const homeBox = boxTeams[0] || {};
    const awayBox = boxTeams[1] || {};

    const toStatMap = (teamObj) => {
      const map = {};
      (teamObj.statistics || []).forEach((s) => {
        map[s.name] = s.displayValue;
      });
      return map;
    };
    const hStats = toStatMap(homeBox);
    const aStats = toStatMap(awayBox);

    const STAT_DEF = [
      { key: "possessionPct", label: "Kiểm soát bóng (%)", suffix: "%" },
      { key: "totalShots", label: "Tổng cú sút" },
      { key: "shotsOnTarget", label: "Sút trúng đích" },
      { key: "wonCorners", label: "Phạt góc" },
      { key: "passPct", label: "Tỷ lệ chuyền chính xác", pct100: true },
      { key: "accuratePasses", label: "Đường chuyền thành công" },
      { key: "totalPasses", label: "Tổng số đường chuyền" },
      { key: "effectiveTackles", label: "Tắc bóng thành công" },
      { key: "interceptions", label: "Cắt bóng (Interceptions)" },
      { key: "saves", label: "Cứu thua (Saves)" },
      { key: "foulsCommitted", label: "Phạm lỗi" },
      { key: "offsides", label: "Việt vị" },
      { key: "yellowCards", label: "Thẻ vàng" },
      { key: "redCards", label: "Thẻ đỏ" },
    ];

    const stats = STAT_DEF.map((def) => {
      let hv = hStats[def.key];
      let av = aStats[def.key];
      if (hv === undefined && av === undefined) return null;
      if (def.pct100) {
        const hn = parseFloat(hv);
        const an = parseFloat(av);
        if (Number.isFinite(hn) && hn <= 1) hv = `${Math.round(hn * 100)}%`;
        if (Number.isFinite(an) && an <= 1) av = `${Math.round(an * 100)}%`;
      } else if (def.suffix) {
        if (hv !== undefined && !String(hv).includes("%")) hv = `${hv}%`;
        if (av !== undefined && !String(av).includes("%")) av = `${av}%`;
      }
      return {
        key: def.key,
        label: def.label,
        home: hv ?? "-",
        away: av ?? "-",
        homeNum: parseFloat(String(hv).replace("%", "")) || 0,
        awayNum: parseFloat(String(av).replace("%", "")) || 0,
      };
    }).filter(Boolean);

    // Lineups (soccerdata/espn.py read_lineup)
    const rosters = (data.rosters || []).map((r) => {
      const players = (r.roster || []).map((p) => ({
        name: p.athlete?.displayName || p.athlete?.shortName || "",
        jersey: p.jersey || "",
        position: p.position?.abbreviation || p.position?.name || "",
        starter: !!p.starter,
        subbedIn: !!(typeof p.subbedIn === "boolean" ? p.subbedIn : p.subbedIn?.didSub),
        subbedOut: !!(typeof p.subbedOut === "boolean" ? p.subbedOut : p.subbedOut?.didSub),
      }));
      return {
        teamName: r.team?.displayName || "",
        formation: r.formation || "",
        starters: players.filter((p) => p.starter),
        subs: players.filter((p) => !p.starter),
      };
    });

    // Key events timeline
    const timeline = (data.keyEvents || [])
      .filter((k) => {
        const t = (k.type?.type || k.type?.text || "").toLowerCase();
        return (
          k.scoringPlay ||
          t.includes("goal") ||
          t.includes("card") ||
          t.includes("substitution") ||
          t.includes("penalty")
        );
      })
      .map((k) => ({
        clock: k.clock?.displayValue || "",
        type: k.type?.text || k.type?.type || "",
        text: k.text || "",
        teamName: k.team?.displayName || "",
        scoringPlay: !!k.scoringPlay,
        isRed: (k.type?.text || "").toLowerCase().includes("red"),
        isYellow: (k.type?.text || "").toLowerCase().includes("yellow"),
        isSub: (k.type?.text || "").toLowerCase().includes("substitution"),
      }));

    // Pickcenter / Odds
    const odds = parseEspnOdds(data.pickcenter || data.odds || []);

    const result = {
      source: "espn",
      venue: data.gameInfo?.venue?.fullName || "",
      attendance: data.gameInfo?.attendance || null,
      capacity: data.gameInfo?.venue?.capacity || null,
      stats,
      rosters,
      timeline,
      odds,
    };
    setCached(cacheKey, result);
    return result;
  }

  async function fetchEspnStandings(leagueMeta, force = false) {
    const cacheKey = `espn_std_${leagueMeta.espn}`;
    if (!force) {
      const cached = getCached(cacheKey, 5 * 60 * 1000);
      if (cached) return cached;
    }
    const path = `apis/v2/sports/soccer/${leagueMeta.espn}/standings`;
    const data = await fetchJsonWithFallback([
      `https://site.web.api.espn.com/${path}`,
      `/api/espn-web/${path}`,
    ]);
    SOURCE_HEALTH.espn = "ok";

    const children = data.children || [];
    const groups = children.map((child) => {
      const entries = child.standings?.entries || [];
      const rows = entries
        .map((entry, idx) => {
          const statMap = {};
          (entry.stats || []).forEach((s) => {
            statMap[s.name] = s.value !== undefined ? s.value : s.displayValue;
          });
          const rank = Number(statMap.rank) || idx + 1;
          const played = Number(statMap.gamesPlayed) || 0;
          const win = Number(statMap.wins) || 0;
          const draw = Number(statMap.ties) || 0;
          const lose = Number(statMap.losses) || 0;
          const gf = Number(statMap.pointsFor) || 0;
          const ga = Number(statMap.pointsAgainst) || 0;
          const gd = Number(statMap.pointDifferential) || gf - ga;
          const pts = Number(statMap.points) || 0;
          const ppg = played > 0 ? (pts / played).toFixed(2) : "0.00";
          const note = entry.note || null;
          const zone = (leagueMeta.zones || []).find((z) => rank >= z.min && rank <= z.max);

          return {
            rank,
            teamId: String(entry.team?.id || ""),
            name: entry.team?.displayName || entry.team?.name || "",
            shortName: getShortClubName(entry.team?.displayName || entry.team?.shortDisplayName || ""),
            logo: entry.team?.logos?.[0]?.href || "",
            played,
            win,
            draw,
            lose,
            gf,
            ga,
            gd,
            pts,
            ppg,
            form: "",
            zoneColor: zone?.color || note?.color || null,
            zoneLabel: zone?.label || note?.description || "",
          };
        })
        .sort((a, b) => a.rank - b.rank);

      return {
        name: child.name || leagueMeta.name,
        rows,
      };
    });

    const result = {
      leagueKey: leagueMeta.key,
      seasonLabel: getSeasonLabel(),
      groups,
      source: "ESPN API (soccerdata)",
    };
    setCached(cacheKey, result);
    return result;
  }

  async function fetchEspnLeaders(leagueMeta, force = false) {
    if (!leagueMeta.espn || !leagueMeta.hasLeaders) return null;
    const year = getCurrentSeasonYear();
    const cacheKey = `espn_leaders_${leagueMeta.espn}_${year}`;
    if (!force) {
      const cached = getCached(cacheKey, 15 * 60 * 1000);
      if (cached) return cached;
    }

    const path = `v2/sports/soccer/leagues/${leagueMeta.espn}/seasons/${year}/types/1/leaders?limit=10`;
    let data = null;
    try {
      data = await fetchJsonWithFallback([
        `https://sports.core.api.espn.com/${path}`,
        `/api/espn-core/${path}`,
      ]);
    } catch (_) {
      return null;
    }

    const wanted = ["goalsLeaders", "assistsLeaders", "shotsOnTarget", "yellowCards"];
    const cats = (data.categories || []).filter((c) => wanted.includes(c.name));
    if (cats.length === 0) return null;

    // Collect unique athlete & team $refs to resolve in parallel
    const refCache = new Map();
    const allRefs = new Set();
    cats.forEach((cat) => {
      (cat.leaders || []).slice(0, 10).forEach((l) => {
        if (l.athlete?.$ref) allRefs.add(l.athlete.$ref.replace("http://", "https://"));
        if (l.team?.$ref) allRefs.add(l.team.$ref.replace("http://", "https://"));
      });
    });

    await Promise.all(
      Array.from(allRefs).map(async (url) => {
        try {
          const j = await fetchJsonWithFallback([url], 6000);
          refCache.set(url, j);
        } catch (_) {}
      })
    );

    const parsedCategories = {};
    cats.forEach((cat) => {
      parsedCategories[cat.name] = (cat.leaders || []).slice(0, 10).map((l, idx) => {
        const aUrl = l.athlete?.$ref?.replace("http://", "https://");
        const tUrl = l.team?.$ref?.replace("http://", "https://");
        const ath = refCache.get(aUrl) || {};
        const tm = refCache.get(tUrl) || {};
        return {
          rank: idx + 1,
          player: ath.displayName || ath.fullName || ath.shortName || "Cầu thủ",
          team: getShortClubName(tm.displayName || tm.shortDisplayName || ""),
          teamLogo: tm.logos?.[0]?.href || "",
          value: l.value,
          summary: l.shortDisplayValue || l.displayValue || String(l.value),
        };
      });
    });

    setCached(cacheKey, parsedCategories);
    return parsedCategories;
  }

  // =========================================================================
  // 2. VIETNAM V.LEAGUE 1 CLIENT (LiveScore Public API via Vercel rewrite)
  // =========================================================================
  function parseLiveScoreDate(esd) {
    // Esd format: 20261107180000 (already shifted by +7 from /7 endpoint!)
    const s = String(esd || "");
    if (s.length < 14) return { dateIso: new Date().toISOString(), dateStr: "", timeStr: "" };
    const y = s.slice(0, 4);
    const m = s.slice(4, 6);
    const d = s.slice(6, 8);
    const hh = s.slice(8, 10);
    const mm = s.slice(10, 12);
    // Construct ISO string with +07:00 offset
    const dateIso = `${y}-${m}-${d}T${hh}:${mm}:00+07:00`;
    return { dateIso, dateStr: `${y}-${m}-${d}`, timeStr: `${hh}:${mm}` };
  }

  async function fetchVLeagueRaw(force = false) {
    const cacheKey = "vleague_stage_raw";
    if (!force) {
      const cached = getCached(cacheKey, 3 * 60 * 1000);
      if (cached) return cached;
    }
    try {
      const data = await fetchJsonWithFallback([
        "/api/livescore/stage/soccer/vietnam/v-league/7",
        "https://prod-public-api.livescore.com/v1/api/app/stage/soccer/vietnam/v-league/7",
      ]);
      const stage = data?.Stages?.[0];
      if (!stage) throw new Error("Empty V.League stage");
      SOURCE_HEALTH.vleague = "ok";
      setCached(cacheKey, stage);
      return stage;
    } catch (err) {
      SOURCE_HEALTH.vleague = "error";
      console.warn("V.League fetch failed:", err);
      return null;
    }
  }

  function normalizeVLeagueEvent(e) {
    const leagueMeta = LEAGUE_MAP["VNM-V.League 1"];
    const t1 = e.T1?.[0] || {};
    const t2 = e.T2?.[0] || {};
    const { dateIso, dateStr } = parseLiveScoreDate(e.Esd);
    const eps = String(e.Eps || "NS");
    const isFinished = eps === "FT" || eps === "AET" || eps === "AP";
    const isLive = /^\d+/.test(eps) || eps === "HT";
    const isUpcoming = !isFinished && !isLive;
    const hScore = e.Tr1 !== undefined && e.Tr1 !== null && e.Tr1 !== "" ? Number(e.Tr1) : null;
    const aScore = e.Tr2 !== undefined && e.Tr2 !== null && e.Tr2 !== "" ? Number(e.Tr2) : null;

    const logoBase = "https://lsm-static-prod.livescore.com/medium/";
    return {
      id: String(e.Eid),
      source: "livescore",
      leagueKey: leagueMeta.key,
      leagueName: leagueMeta.name,
      leagueShort: leagueMeta.shortName,
      leagueFlag: leagueMeta.flag,
      leagueLogo: "",
      leaguePriority: leagueMeta.priority,
      espnSlug: null,
      dateIso,
      dateStr,
      timestamp: new Date(dateIso).getTime(),
      statusShort: eps,
      clock: isLive ? eps : "",
      isLive,
      isFinished,
      isUpcoming,
      venue: "",
      round: e.ErnInf ? `Vòng ${e.ErnInf}` : "",
      home: {
        id: String(t1.ID || ""),
        name: t1.Nm || "",
        shortName: getShortClubName(t1.Nm || ""),
        logo: t1.Img ? logoBase + t1.Img : "",
        score: hScore,
        form: "",
        record: "",
      },
      away: {
        id: String(t2.ID || ""),
        name: t2.Nm || "",
        shortName: getShortClubName(t2.Nm || ""),
        logo: t2.Img ? logoBase + t2.Img : "",
        score: aScore,
        form: "",
        record: "",
      },
      events: [],
      odds: null,
    };
  }

  async function fetchVLeagueMatchIncidents(eid) {
    const cacheKey = `vl_inc_${eid}`;
    const cached = getCached(cacheKey, 10 * 60 * 1000);
    if (cached) return cached;

    const data = await fetchJsonWithFallback([
      `/api/livescore/incidents/soccer/${eid}`,
      `https://prod-public-api.livescore.com/v1/api/app/incidents/soccer/${eid}`,
    ]);

    const timeline = [];
    const incs = data.Incs || {};
    Object.values(incs).forEach((halfList) => {
      if (!Array.isArray(halfList)) return;
      halfList.forEach((ev) => {
        const it = ev.IT; // 36=Goal, 37=Pen, 39=OG, 43=Yellow, 44=2nd Yellow, 45=Red
        const isGoal = it === 36 || it === 37 || it === 39;
        const isRed = it === 44 || it === 45;
        const isYellow = it === 43;
        if (!isGoal && !isRed && !isYellow) return;
        const side = ev.Nm === 1 ? "home" : "away";
        const min = `${ev.Min || 0}${ev.MinEx ? "+" + ev.MinEx : ""}'`;
        let label = isGoal ? "Bàn thắng" : isRed ? "Thẻ đỏ" : "Thẻ vàng";
        if (it === 37) label = "Bàn thắng (Pen)";
        if (it === 39) label = "Phản lưới nhà (OG)";
        timeline.push({
          clock: min,
          type: label,
          text: `${ev.Pn || ev.Ln || "Cầu thủ"} (${label})`,
          teamSide: side,
          player: ev.Pn || ev.Ln || "Cầu thủ",
          scoringPlay: isGoal,
          isRed,
          isYellow,
          isSub: false,
        });
      });
    });

    const result = {
      source: "livescore",
      htHome: data.Trh1 ?? null,
      htAway: data.Trh2 ?? null,
      venue: "",
      stats: [],
      rosters: [],
      timeline,
      odds: null,
    };
    setCached(cacheKey, result);
    return result;
  }

  async function fetchVLeagueStandings(force = false) {
    const stage = await fetchVLeagueRaw(force);
    if (!stage) return null;
    const leagueMeta = LEAGUE_MAP["VNM-V.League 1"];
    const tableTeams = stage.LeagueTable?.L?.[0]?.Tables?.[0]?.team || [];
    const events = (stage.Events || []).map(normalizeVLeagueEvent);

    // Compute recent 5-match form for each V.League team from finished matches
    const finished = events
      .filter((m) => m.isFinished && m.home.score !== null && m.away.score !== null)
      .sort((a, b) => a.timestamp - b.timestamp);
    const formMap = new Map();
    const pushForm = (teamName, res) => {
      const k = teamName.toLowerCase();
      if (!formMap.has(k)) formMap.set(k, []);
      formMap.get(k).push(res);
    };
    finished.forEach((m) => {
      if (m.home.score > m.away.score) {
        pushForm(m.home.name, "W");
        pushForm(m.away.name, "L");
      } else if (m.home.score < m.away.score) {
        pushForm(m.home.name, "L");
        pushForm(m.away.name, "W");
      } else {
        pushForm(m.home.name, "D");
        pushForm(m.away.name, "D");
      }
    });

    const logoBase = "https://lsm-static-prod.livescore.com/medium/";
    const rows = tableTeams.map((t) => {
      const rank = Number(t.rnk) || 0;
      const played = Number(t.pld) || 0;
      const pts = Number(t.pts) || 0;
      const zone = (leagueMeta.zones || []).find((z) => rank >= z.min && rank <= z.max);
      const recent = (formMap.get((t.Tnm || "").toLowerCase()) || []).slice(-5).join("");
      return {
        rank,
        teamId: String(t.Tid || ""),
        name: t.Tnm || "",
        shortName: getShortClubName(t.Tnm || ""),
        logo: t.Img ? logoBase + t.Img : "",
        played,
        win: Number(t.win) || 0,
        draw: Number(t.drw) || 0,
        lose: Number(t.lst) || 0,
        gf: Number(t.gf) || 0,
        ga: Number(t.ga) || 0,
        gd: Number(t.gd) || 0,
        pts,
        ppg: played > 0 ? (pts / played).toFixed(2) : "0.00",
        form: recent,
        zoneColor: zone?.color || null,
        zoneLabel: zone?.label || "",
      };
    });

    return {
      leagueKey: leagueMeta.key,
      seasonLabel: getSeasonLabel(),
      groups: [{ name: "V.League 1 — VĐQG Việt Nam", rows }],
      source: "LiveScore V.League Feed",
    };
  }

  // =========================================================================
  // 3. FOOTBALL-DATA.CO.UK MATCH HISTORY + xG ENGINE (soccerdata/match_history.py)
  // =========================================================================
  function parseCsv(text) {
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

  function toNum(v) {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  }

  const mhInFlight = new Map();
  let mhQueue = Promise.resolve();

  async function fetchMatchHistoryCsv(leagueMeta, force = false) {
    if (!leagueMeta.matchHistory) return null;
    const seasonCode = getMatchHistorySeasonCode();
    const prevSeasonCode = getMatchHistorySeasonCode(getCurrentSeasonYear() - 1);
    const cacheKey = `mh_json_${leagueMeta.matchHistory}_${seasonCode}`;
    if (!force) {
      const cached = getCached(cacheKey, 10 * 60 * 1000);
      if (cached) {
        SOURCE_HEALTH.matchHistory = "ok";
        return cached;
      }
    }

    const code = leagueMeta.matchHistory;
    if (mhInFlight.has(code)) {
      return mhInFlight.get(code);
    }

    const promise = (async () => {
      // Serialize match-history fetches slightly to avoid upstream burst limits
      await new Promise((resolve) => {
        mhQueue = mhQueue.then(() => new Promise((r) => setTimeout(r, 150))).then(resolve);
      });
      try {
        const payload = await fetchJsonWithFallback([
          `/api/match-history?season=${seasonCode}&code=${code}`,
          `/api/match-history?season=${prevSeasonCode}&code=${code}`,
        ]);
        const rows = payload?.rows || [];
        if (rows.length === 0) throw new Error("Empty match-history rows");
        SOURCE_HEALTH.matchHistory = "ok";
        setCached(cacheKey, rows);
        return rows;
      } catch (err) {
        if (SOURCE_HEALTH.matchHistory !== "ok") {
          SOURCE_HEALTH.matchHistory = "error";
        }
        console.warn(`MatchHistory failed for ${code}:`, err);
        return null;
      } finally {
        mhInFlight.delete(code);
      }
    })();

    mhInFlight.set(code, promise);
    return promise;
  }

  function aggregateAnalyticsFromMatches(matches, hasAdvancedStats = false) {
    const teamMap = new Map();
    const ensure = (name) => {
      if (!teamMap.has(name)) {
        teamMap.set(name, {
          team: name,
          shortName: getShortClubName(name),
          mp: 0,
          w: 0,
          d: 0,
          l: 0,
          pts: 0,
          gf: 0,
          ga: 0,
          xg: 0,
          xga: 0,
          shots: 0,
          sot: 0,
          corners: 0,
          fouls: 0,
          yellows: 0,
          reds: 0,
          over25: 0,
          btts: 0,
          cs: 0,
          form: [],
          home: { mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 },
          away: { mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 },
        });
      }
      return teamMap.get(name);
    };

    let totalGoals = 0;
    let totalXg = 0;
    let homeWins = 0;
    let draws = 0;
    let awayWins = 0;
    let over25Count = 0;
    let bttsCount = 0;
    let totalCorners = 0;
    let totalCards = 0;

    matches.forEach((m) => {
      const h = ensure(m.homeTeam);
      const a = ensure(m.awayTeam);
      const hg = m.fthg;
      const ag = m.ftag;

      totalGoals += hg + ag;
      totalXg += (m.hxg || 0) + (m.axg || 0);
      totalCorners += (m.hc || 0) + (m.ac || 0);
      totalCards += (m.hy || 0) + (m.ay || 0) + (m.hr || 0) + (m.ar || 0);

      const isO25 = hg + ag >= 3;
      const isBtts = hg > 0 && ag > 0;
      if (isO25) over25Count++;
      if (isBtts) bttsCount++;

      h.mp++;
      a.mp++;
      h.home.mp++;
      a.away.mp++;
      h.gf += hg;
      h.ga += ag;
      a.gf += ag;
      a.ga += hg;
      h.home.gf += hg;
      h.home.ga += ag;
      a.away.gf += ag;
      a.away.ga += hg;

      if (hasAdvancedStats) {
        h.xg += m.hxg || 0;
        h.xga += m.axg || 0;
        a.xg += m.axg || 0;
        a.xga += m.hxg || 0;
        h.shots += m.hs || 0;
        a.shots += m.as || 0;
        h.sot += m.hst || 0;
        a.sot += m.ast || 0;
        h.corners += m.hc || 0;
        a.corners += m.ac || 0;
        h.fouls += m.hf || 0;
        a.fouls += m.af || 0;
        h.yellows += m.hy || 0;
        a.yellows += m.ay || 0;
        h.reds += m.hr || 0;
        a.reds += m.ar || 0;
      }

      if (isO25) {
        h.over25++;
        a.over25++;
      }
      if (isBtts) {
        h.btts++;
        a.btts++;
      }
      if (ag === 0) h.cs++;
      if (hg === 0) a.cs++;

      if (hg > ag) {
        homeWins++;
        h.w++;
        h.pts += 3;
        h.home.w++;
        h.home.pts += 3;
        a.l++;
        a.away.l++;
        h.form.push("W");
        a.form.push("L");
      } else if (hg < ag) {
        awayWins++;
        a.w++;
        a.pts += 3;
        a.away.w++;
        a.away.pts += 3;
        h.l++;
        h.home.l++;
        h.form.push("L");
        a.form.push("W");
      } else {
        draws++;
        h.d++;
        h.pts += 1;
        h.home.d++;
        h.home.pts += 1;
        a.d++;
        a.pts += 1;
        a.away.d++;
        a.away.pts += 1;
        h.form.push("D");
        a.form.push("D");
      }
    });

    const teams = Array.from(teamMap.values())
      .map((t) => {
        const mp = t.mp || 1;
        return {
          ...t,
          gd: t.gf - t.ga,
          ppg: +(t.pts / mp).toFixed(2),
          gfPg: +(t.gf / mp).toFixed(2),
          gaPg: +(t.ga / mp).toFixed(2),
          xg: +t.xg.toFixed(2),
          xga: +t.xga.toFixed(2),
          xgd: +(t.xg - t.xga).toFixed(2),
          xgDiff: +(t.gf - t.xg).toFixed(2),
          shotsPg: +(t.shots / mp).toFixed(1),
          sotPg: +(t.sot / mp).toFixed(1),
          sotPct: t.shots > 0 ? Math.round((t.sot / t.shots) * 100) : 0,
          cornersPg: +(t.corners / mp).toFixed(1),
          foulsPg: +(t.fouls / mp).toFixed(1),
          over25Pct: Math.round((t.over25 / mp) * 100),
          bttsPct: Math.round((t.btts / mp) * 100),
          csPct: Math.round((t.cs / mp) * 100),
          recentForm: t.form.slice(-5).join(""),
        };
      })
      .sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf);

    const n = matches.length || 1;
    return {
      hasAdvancedStats,
      hasXg: hasAdvancedStats && totalXg > 0,
      summary: {
        played: matches.length,
        totalGoals,
        goalsPerMatch: +(totalGoals / n).toFixed(2),
        xgPerMatch: totalXg > 0 ? +(totalXg / n).toFixed(2) : null,
        homeWinPct: Math.round((homeWins / n) * 100),
        drawPct: Math.round((draws / n) * 100),
        awayWinPct: Math.round((awayWins / n) * 100),
        over25Pct: Math.round((over25Count / n) * 100),
        bttsPct: Math.round((bttsCount / n) * 100),
        cornersPerMatch: hasAdvancedStats ? +(totalCorners / n).toFixed(1) : null,
        cardsPerMatch: hasAdvancedStats ? +(totalCards / n).toFixed(1) : null,
      },
      teams,
      matches: [...matches].reverse(), // Newest first
    };
  }

  async function fetchLeagueAnalytics(leagueKey, force = false) {
    const leagueMeta = LEAGUE_MAP[leagueKey];
    if (!leagueMeta) return null;

    // 1. Big-5 European Leagues -> Football-Data.co.uk MatchHistory CSV (with xG, Shots, Corners, Cards, Bet365 Odds!)
    if (leagueMeta.matchHistory) {
      const rows = await fetchMatchHistoryCsv(leagueMeta, force);
      if (rows && rows.length > 0) {
        const matches = rows.map((r) => ({
          date: r.Date,
          time: r.Time || "",
          homeTeam: r.HomeTeam,
          awayTeam: r.AwayTeam,
          fthg: toNum(r.FTHG),
          ftag: toNum(r.FTAG),
          hthg: r.HTHG !== "" ? toNum(r.HTHG) : null,
          htag: r.HTAG !== "" ? toNum(r.HTAG) : null,
          referee: r.Referee || "",
          hxg: toNum(r.HxG),
          axg: toNum(r.AxG),
          hs: toNum(r.HS),
          as: toNum(r.AS),
          hst: toNum(r.HST),
          ast: toNum(r.AST),
          hf: toNum(r.HF),
          af: toNum(r.AF),
          hc: toNum(r.HC),
          ac: toNum(r.AC),
          hy: toNum(r.HY),
          ay: toNum(r.AY),
          hr: toNum(r.HR),
          ar: toNum(r.AR),
          b365h: r.B365H || "",
          b365d: r.B365D || "",
          b365a: r.B365A || "",
          b365o25: r["B365>2.5"] || "",
          b365u25: r["B365<2.5"] || "",
          ahh: r.AHh || "",
          b365ahh: r.B365AHH || "",
          b365aha: r.B365AHA || "",
        }));
        const analytics = aggregateAnalyticsFromMatches(matches, true);
        return {
          ...analytics,
          leagueKey,
          source: "Football-Data.co.uk (soccerdata MatchHistory + xG)",
        };
      }
    }

    // 2. Vietnam V.League 1 -> Full 182 season matches from LiveScore!
    if (leagueKey === "VNM-V.League 1") {
      const stage = await fetchVLeagueRaw(force);
      if (stage) {
        const allEvents = (stage.Events || []).map(normalizeVLeagueEvent);
        const finished = allEvents
          .filter((m) => m.isFinished && m.home.score !== null && m.away.score !== null)
          .sort((a, b) => a.timestamp - b.timestamp)
          .map((m) => {
            const d = new Date(m.dateIso);
            const dd = String(d.getDate()).padStart(2, "0");
            const mm = String(d.getMonth() + 1).padStart(2, "0");
            const yyyy = d.getFullYear();
            const hh = String(d.getHours()).padStart(2, "0");
            const mi = String(d.getMinutes()).padStart(2, "0");
            return {
              id: m.id,
              date: `${dd}/${mm}/${yyyy}`,
              time: `${hh}:${mi}`,
              round: m.round,
              homeTeam: m.home.name,
              awayTeam: m.away.name,
              fthg: m.home.score,
              ftag: m.away.score,
              hthg: null,
              htag: null,
            };
          });
        const upcoming = allEvents
          .filter((m) => m.isUpcoming || m.isLive)
          .sort((a, b) => a.timestamp - b.timestamp)
          .slice(0, 21);

        const analytics = aggregateAnalyticsFromMatches(finished, false);
        return {
          ...analytics,
          upcoming,
          leagueKey,
          source: "LiveScore V.League 1 (Toàn mùa 2026/27)",
        };
      }
    }

    // 3. Champions League & other ESPN competitions -> Derive team stats from ESPN Standings
    if (leagueMeta.espn) {
      const std = await fetchEspnStandings(leagueMeta, force);
      if (std && std.groups.length > 0) {
        const allRows = std.groups.flatMap((g) => g.rows);
        const totalMp = allRows.reduce((s, r) => s + r.played, 0) / 2;
        const totalGoals = allRows.reduce((s, r) => s + r.gf, 0);
        const teams = allRows.map((r) => ({
          team: r.name,
          shortName: r.shortName,
          logo: r.logo,
          mp: r.played,
          w: r.win,
          d: r.draw,
          l: r.lose,
          pts: r.pts,
          gf: r.gf,
          ga: r.ga,
          gd: r.gd,
          ppg: Number(r.ppg),
          gfPg: r.played > 0 ? +(r.gf / r.played).toFixed(2) : 0,
          gaPg: r.played > 0 ? +(r.ga / r.played).toFixed(2) : 0,
          recentForm: r.form,
        }));
        return {
          hasAdvancedStats: false,
          hasXg: false,
          summary: {
            played: Math.round(totalMp),
            totalGoals,
            goalsPerMatch: totalMp > 0 ? +(totalGoals / totalMp).toFixed(2) : 0,
            xgPerMatch: null,
            homeWinPct: null,
            drawPct: null,
            awayWinPct: null,
            over25Pct: null,
            bttsPct: null,
            cornersPerMatch: null,
            cardsPerMatch: null,
          },
          teams,
          matches: [],
          leagueKey,
          source: "ESPN Standings & Stats (soccerdata)",
        };
      }
    }

    return null;
  }

  // =========================================================================
  // 4. UNIFIED PUBLIC FACADE
  // =========================================================================
  async function fetchMatchesByDate(dateStr, force = false) {
    // dateStr is YYYY-MM-DD (Vietnam date)
    const yyyymmdd = dateStr.replace(/-/g, "");
    // Note: European night matches (00:00-04:00 VN) happen on UTC previous day!
    // Fetch both yyyymmdd and previous UTC day for ESPN, then filter cleanly by VN local date!
    const dObj = new Date(`${dateStr}T12:00:00+07:00`);
    const prevObj = new Date(dObj.getTime() - 24 * 3600 * 1000);
    const prevYmd = `${prevObj.getFullYear()}${String(prevObj.getMonth() + 1).padStart(2, "0")}${String(prevObj.getDate()).padStart(2, "0")}`;

    const espnLeagues = LEAGUES.filter((l) => l.espn);

    const [espnResults, vleagueStage] = await Promise.all([
      Promise.all(
        espnLeagues.map(async (l) => {
          const [curr, prev] = await Promise.all([
            fetchEspnScoreboardForLeague(l, yyyymmdd, force),
            fetchEspnScoreboardForLeague(l, prevYmd, force),
          ]);
          const seen = new Set();
          const merged = [];
          [...prev, ...curr].forEach((m) => {
            if (seen.has(m.id)) return;
            seen.add(m.id);
            // Convert match kickoff to VN date YYYY-MM-DD
            const mVnDate = toVietnamDateKey(m.dateIso);
            if (mVnDate === dateStr) merged.push(m);
          });
          return merged;
        })
      ),
      fetchVLeagueRaw(force),
    ]);

    const allMatches = espnResults.flat();

    if (vleagueStage && Array.isArray(vleagueStage.Events)) {
      vleagueStage.Events.forEach((e) => {
        const norm = normalizeVLeagueEvent(e);
        if (norm.dateStr === dateStr) {
          allMatches.push(norm);
        }
      });
    }

    // Sort by league priority first, then kickoff timestamp
    allMatches.sort((a, b) => a.timestamp - b.timestamp || a.leaguePriority - b.leaguePriority);
    return allMatches;
  }

  function toVietnamDateKey(isoStr) {
    try {
      const d = new Date(isoStr);
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(d);
      const y = parts.find((p) => p.type === "year")?.value;
      const m = parts.find((p) => p.type === "month")?.value;
      const day = parts.find((p) => p.type === "day")?.value;
      return `${y}-${m}-${day}`;
    } catch (_) {
      return String(isoStr || "").slice(0, 10);
    }
  }

  async function fetchVLeagueRecentAndUpcoming(force = false) {
    const stage = await fetchVLeagueRaw(force);
    if (!stage) return { recent: [], upcoming: [] };
    const events = (stage.Events || []).map(normalizeVLeagueEvent);
    const recent = events
      .filter((m) => m.isFinished)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 14);
    const upcoming = events
      .filter((m) => m.isUpcoming || m.isLive)
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(0, 14);
    return { recent, upcoming };
  }

  function normTeamKey(name) {
    return getShortClubName(name || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");
  }

  async function fetchStandings(leagueKey, force = false) {
    const leagueMeta = LEAGUE_MAP[leagueKey];
    if (!leagueMeta) return null;
    if (leagueKey === "VNM-V.League 1") {
      return await fetchVLeagueStandings(force);
    }
    if (leagueMeta.espn) {
      const std = await fetchEspnStandings(leagueMeta, force);
      // Enrich Big-5 league standings with recent 5-match Form from MatchHistory
      if (std && leagueMeta.matchHistory) {
        try {
          const analytics = await fetchLeagueAnalytics(leagueKey, force);
          if (analytics && Array.isArray(analytics.teams)) {
            const formByKey = new Map();
            analytics.teams.forEach((t) => {
              if (t.recentForm) {
                formByKey.set(normTeamKey(t.team), t.recentForm);
                formByKey.set(normTeamKey(t.shortName), t.recentForm);
              }
            });
            std.groups.forEach((g) => {
              g.rows.forEach((r) => {
                if (!r.form) {
                  r.form =
                    formByKey.get(normTeamKey(r.shortName)) ||
                    formByKey.get(normTeamKey(r.name)) ||
                    "";
                }
              });
            });
          }
        } catch (_) {}
      }
      return std;
    }
    return null;
  }

  async function fetchMatchDetail(match) {
    if (match.source === "espn" && match.espnSlug) {
      return await fetchEspnMatchSummary(match.espnSlug, match.id);
    }
    if (match.source === "livescore") {
      return await fetchVLeagueMatchIncidents(match.id);
    }
    return null;
  }

  async function fetchMultiLeagueOverview(force = false) {
    const targetKeys = [
      "ENG-Premier League",
      "INT-Champions League",
      "ESP-La Liga",
      "ITA-Serie A",
      "VNM-V.League 1",
      "GER-Bundesliga",
      "FRA-Ligue 1",
    ];
    const results = await Promise.all(
      targetKeys.map(async (key) => {
        const meta = LEAGUE_MAP[key];
        const [standings, analytics] = await Promise.all([
          fetchStandings(key, force).catch(() => null),
          fetchLeagueAnalytics(key, force).catch(() => null),
        ]);
        const topTeam = standings?.groups?.[0]?.rows?.[0] || null;
        const secondTeam = standings?.groups?.[0]?.rows?.[1] || null;
        return {
          meta,
          standings,
          analytics,
          topTeam,
          secondTeam,
        };
      })
    );
    return results;
  }

  return {
    SOURCE_HEALTH,
    clearAllCache,
    fetchMatchesByDate,
    fetchVLeagueRecentAndUpcoming,
    fetchStandings,
    fetchLeagueAnalytics,
    fetchEspnLeaders,
    fetchMatchDetail,
    fetchMultiLeagueOverview,
  };
})();
