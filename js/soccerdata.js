/**
 * Pure probberechts/soccerdata Multi-Source Client Engine
 * Zero legacy APIs (no API-Football, no football-data.org, no LiveScore).
 *
 * Official probberechts/soccerdata adapters:
 *  1. ESPN (soccerdata/espn.py): Live scoreboards, matchsheets (boxscore), lineups, odds, standings, player leaders.
 *  2. MatchHistory (soccerdata/match_history.py -> Football-Data.co.uk): Full season match history, HxG/AxG, shots, corners, cards, Bet365 odds.
 *  3. Understat (soccerdata/understat.py): Team xG/xGA/xPTS/PPDA & Player xG/xA/npxG (graceful fallback if Understat is in maintenance).
 *  4. ClubElo (soccerdata/clubelo.py): Official European Club Elo Ratings (graceful fallback if ClubElo times out).
 *  5. Sofascore (soccerdata/sofascore.py): V.League 1 (uniqueTournamentId 626) & global league tables/rounds/incidents (with ESPN Vietnam AFF/AFC fallback when Cloudflare-gated).
 *  6. FBref / SoFIFA / WhoScored: Configured in LEAGUE_MAP & /api/soccerdata-ext.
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

  const memCache = new Map();
  const SOURCE_HEALTH = {
    espn: "idle",
    matchHistory: "idle",
    understat: "idle",
    clubElo: "idle",
    sofascore: "idle",
  };

  function getCached(key, maxAgeMs) {
    const mem = memCache.get(key);
    if (mem && Date.now() - mem.ts < maxAgeMs) return mem.data;
    try {
      const raw = localStorage.getItem(`sd3_${key}`);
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
      localStorage.setItem(`sd3_${key}`, JSON.stringify(entry));
    } catch (_) {}
  }

  function clearAllCache() {
    memCache.clear();
    try {
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith("sd_") || k.startsWith("sd2_") || k.startsWith("sd3_")) {
          localStorage.removeItem(k);
        }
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

  function normTeamKey(name) {
    return getShortClubName(name || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");
  }

  // Convert American odds (-155, +125, "EVEN") to Decimal ("1.65", "2.25", "2.00")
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

    if (homeSpread === null && overUnder === null && !homeMl && !awayMl && !o.details) {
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
  // 1. ESPN ADAPTER (soccerdata/espn.py)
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
    const state = statusType.state || "pre";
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
        const athlete =
          d.athletesInvolved?.[0]?.displayName ||
          d.athletesInvolved?.[0]?.shortName ||
          "";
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
        shortName: getShortClubName(
          homeComp.team?.displayName || homeComp.team?.shortDisplayName || ""
        ),
        logo: homeComp.team?.logo || "",
        score: homeScore,
        form: homeComp.form || "",
        record: homeComp.records?.[0]?.summary || "",
      },
      away: {
        id: awayId,
        name: awayComp.team?.displayName || awayComp.team?.name || "",
        shortName: getShortClubName(
          awayComp.team?.displayName || awayComp.team?.shortDisplayName || ""
        ),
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
        `/api/espn-site/${path}`,
        `https://site.api.espn.com/${path}`,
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
    const toStatMap = (teamObj) => {
      const map = {};
      (teamObj?.statistics || []).forEach((s) => {
        map[s.name] = s.displayValue;
      });
      return map;
    };
    const hStats = toStatMap(boxTeams[0]);
    const aStats = toStatMap(boxTeams[1]);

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
            shortName: getShortClubName(
              entry.team?.displayName || entry.team?.shortDisplayName || ""
            ),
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
            elo: null,
            zoneColor: zone?.color || note?.color || null,
            zoneLabel: zone?.label || note?.description || "",
          };
        })
        .sort((a, b) => a.rank - b.rank);

      return { name: child.name || leagueMeta.name, rows };
    });

    const result = {
      leagueKey: leagueMeta.key,
      seasonLabel: getSeasonLabel(),
      groups,
      source: "ESPN (soccerdata)",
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
  // 2. CLUBELO ADAPTER (soccerdata/clubelo.py -> api.clubelo.com)
  // =========================================================================
  let clubEloAttempted = false;
  async function fetchClubEloMap(force = false) {
    const cacheKey = "clubelo_latest";
    if (!force) {
      const cached = getCached(cacheKey, 60 * 60 * 1000);
      if (cached) {
        SOURCE_HEALTH.clubElo = "ok";
        return cached;
      }
      if (clubEloAttempted && SOURCE_HEALTH.clubElo === "error") {
        return null; // Avoid repeatedly waiting on upstream timeout
      }
    }
    clubEloAttempted = true;
    try {
      const today = new Date().toISOString().slice(0, 10);
      const data = await fetchJsonWithFallback([`/api/clubelo?date=${today}`], 4500);
      const rows = data?.rows || [];
      if (rows.length === 0) throw new Error("Empty ClubElo");
      const eloMap = {};
      rows.forEach((r) => {
        const club = r.Club || r.club;
        const elo = Math.round(parseFloat(r.Elo || r.elo || "0"));
        if (club && elo > 0) {
          eloMap[normTeamKey(club)] = elo;
        }
      });
      SOURCE_HEALTH.clubElo = "ok";
      setCached(cacheKey, eloMap);
      return eloMap;
    } catch (_) {
      SOURCE_HEALTH.clubElo = "error";
      return null;
    }
  }

  // =========================================================================
  // 3. UNDERSTAT ADAPTER (soccerdata/understat.py -> understat.com)
  // =========================================================================
  const understatAttempted = new Set();
  async function fetchUnderstatLeague(leagueMeta, force = false) {
    if (!leagueMeta.understat) return null;
    const year = getCurrentSeasonYear();
    const cacheKey = `understat_${leagueMeta.understat}_${year}`;
    if (!force) {
      const cached = getCached(cacheKey, 15 * 60 * 1000);
      if (cached) {
        SOURCE_HEALTH.understat = "ok";
        return cached;
      }
      if (understatAttempted.has(cacheKey) && SOURCE_HEALTH.understat === "error") {
        return null;
      }
    }
    understatAttempted.add(cacheKey);
    try {
      const res = await fetchJsonWithFallback(
        [`/api/understat?league=${leagueMeta.understat}&season=${year}`],
        6000
      );
      const data = res?.data;
      if (!data || (!data.teams && !data.players)) throw new Error("Empty Understat");
      SOURCE_HEALTH.understat = "ok";

      const teamExtras = {};
      Object.values(data.teams || {}).forEach((t) => {
        const hist = t.history || [];
        const xpts = hist.reduce((s, h) => s + (parseFloat(h.xpts) || 0), 0);
        const deep = hist.reduce((s, h) => s + (parseInt(h.deep, 10) || 0), 0);
        const ppdaVals = hist
          .map((h) => (h.ppda?.def > 0 ? h.ppda.att / h.ppda.def : null))
          .filter((v) => v !== null);
        const ppda =
          ppdaVals.length > 0
            ? +(ppdaVals.reduce((a, b) => a + b, 0) / ppdaVals.length).toFixed(1)
            : null;
        teamExtras[normTeamKey(t.title)] = {
          xpts: +xpts.toFixed(1),
          deep,
          ppda,
        };
      });

      const out = { teamExtras, players: (data.players || []).slice(0, 20) };
      setCached(cacheKey, out);
      return out;
    } catch (_) {
      SOURCE_HEALTH.understat = "error";
      return null;
    }
  }

  // =========================================================================
  // 4. SOFASCORE ADAPTER (soccerdata/sofascore.py -> api.sofascore.com)
  // =========================================================================
  let sofascoreBlocked = false;
  async function fetchSofascorePath(path, force = false) {
    const cacheKey = `sofa_${path.replace(/[^a-zA-Z0-9]/g, "_")}`;
    if (!force) {
      const cached = getCached(cacheKey, 5 * 60 * 1000);
      if (cached) {
        SOURCE_HEALTH.sofascore = "ok";
        return cached;
      }
      if (sofascoreBlocked) return null;
    }
    try {
      const data = await fetchJsonWithFallback(
        [
          `/api/sofascore?path=${encodeURIComponent(path)}`,
          `https://api.sofascore.com/api/v1/${path}`,
        ],
        6000
      );
      SOURCE_HEALTH.sofascore = "ok";
      sofascoreBlocked = false;
      setCached(cacheKey, data);
      return data;
    } catch (_) {
      SOURCE_HEALTH.sofascore = "error";
      sofascoreBlocked = true;
      return null;
    }
  }

  async function fetchSofascoreVLeagueStandings(force = false) {
    const leagueMeta = LEAGUE_MAP["VNM-V.League 1"];
    const seasonsData = await fetchSofascorePath(
      `unique-tournament/${leagueMeta.sofascoreId}/seasons`,
      force
    );
    const currentSeason = seasonsData?.seasons?.[0];
    if (!currentSeason) return null;

    const stdData = await fetchSofascorePath(
      `unique-tournament/${leagueMeta.sofascoreId}/season/${currentSeason.id}/standings/total`,
      force
    );
    const rowsRaw = stdData?.standings?.[0]?.rows || [];
    if (rowsRaw.length === 0) return null;

    const rows = rowsRaw.map((r) => {
      const rank = Number(r.position) || 0;
      const played = Number(r.matches) || 0;
      const pts = Number(r.points) || 0;
      const zone = (leagueMeta.zones || []).find((z) => rank >= z.min && rank <= z.max);
      return {
        rank,
        teamId: String(r.team?.id || ""),
        name: r.team?.name || "",
        shortName: getShortClubName(r.team?.name || ""),
        logo: r.team?.id
          ? `https://api.sofascore.app/api/v1/team/${r.team.id}/image`
          : "",
        played,
        win: Number(r.wins) || 0,
        draw: Number(r.draws) || 0,
        lose: Number(r.losses) || 0,
        gf: Number(r.scoresFor) || 0,
        ga: Number(r.scoresAgainst) || 0,
        gd: (Number(r.scoresFor) || 0) - (Number(r.scoresAgainst) || 0),
        pts,
        ppg: played > 0 ? (pts / played).toFixed(2) : "0.00",
        form: "",
        elo: null,
        zoneColor: zone?.color || null,
        zoneLabel: zone?.label || "",
      };
    });

    return {
      leagueKey: leagueMeta.key,
      seasonLabel: currentSeason.year || getSeasonLabel(),
      groups: [{ name: "V.League 1 — VĐQG Việt Nam", rows }],
      source: "Sofascore (soccerdata)",
    };
  }

  async function fetchSofascoreVLeagueMatches(force = false) {
    const leagueMeta = LEAGUE_MAP["VNM-V.League 1"];
    const seasonsData = await fetchSofascorePath(
      `unique-tournament/${leagueMeta.sofascoreId}/seasons`,
      force
    );
    const currentSeason = seasonsData?.seasons?.[0];
    if (!currentSeason) return { recent: [], upcoming: [] };

    const roundsData = await fetchSofascorePath(
      `unique-tournament/${leagueMeta.sofascoreId}/season/${currentSeason.id}/rounds`,
      force
    );
    const curRound = roundsData?.currentRound?.round || 1;
    const targetRounds = [Math.max(1, curRound - 1), curRound, curRound + 1];

    const roundPayloads = await Promise.all(
      targetRounds.map((r) =>
        fetchSofascorePath(
          `unique-tournament/${leagueMeta.sofascoreId}/season/${currentSeason.id}/events/round/${r}`,
          force
        )
      )
    );

    const events = [];
    roundPayloads.forEach((p) => {
      (p?.events || []).forEach((e) => {
        const statusType = e.status?.type || "notstarted";
        const isFinished = statusType === "finished";
        const isLive = statusType === "inprogress";
        const isUpcoming = !isFinished && !isLive;
        const ts = (e.startTimestamp || 0) * 1000;
        events.push({
          id: `sofa_${e.id}`,
          sofascoreEventId: e.id,
          source: "sofascore",
          leagueKey: leagueMeta.key,
          leagueName: "V.League 1",
          leagueShort: "Việt Nam",
          leagueFlag: "🇻🇳",
          leagueLogo: "",
          leaguePriority: leagueMeta.priority,
          espnSlug: null,
          dateIso: new Date(ts).toISOString(),
          timestamp: ts,
          statusShort: e.status?.description || (isFinished ? "FT" : "NS"),
          clock: isLive ? `${e.time?.played || ""}'` : "",
          isLive,
          isFinished,
          isUpcoming,
          venue: "",
          round: e.roundInfo?.round ? `Vòng ${e.roundInfo.round}` : "",
          home: {
            id: String(e.homeTeam?.id || ""),
            name: e.homeTeam?.name || "",
            shortName: getShortClubName(e.homeTeam?.name || ""),
            logo: e.homeTeam?.id
              ? `https://api.sofascore.app/api/v1/team/${e.homeTeam.id}/image`
              : "",
            score: e.homeScore?.current ?? null,
            form: "",
            record: "",
          },
          away: {
            id: String(e.awayTeam?.id || ""),
            name: e.awayTeam?.name || "",
            shortName: getShortClubName(e.awayTeam?.name || ""),
            logo: e.awayTeam?.id
              ? `https://api.sofascore.app/api/v1/team/${e.awayTeam.id}/image`
              : "",
            score: e.awayScore?.current ?? null,
            form: "",
            record: "",
          },
          events: [],
          odds: null,
        });
      });
    });

    return {
      recent: events.filter((m) => m.isFinished).sort((a, b) => b.timestamp - a.timestamp),
      upcoming: events.filter((m) => m.isUpcoming || m.isLive).sort((a, b) => a.timestamp - b.timestamp),
    };
  }

  // =========================================================================
  // 5. MATCHHISTORY ADAPTER (soccerdata/match_history.py -> Football-Data.co.uk)
  // =========================================================================
  function toNum(v) {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  }

  const mhInFlight = new Map();
  let mhQueue = Promise.resolve();

  async function fetchMatchHistoryRows(leagueMeta, force = false) {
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
    if (mhInFlight.has(code)) return mhInFlight.get(code);

    const promise = (async () => {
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

  function aggregateAnalyticsFromMatches(matches, hasAdvancedStats = false, understatExtras = null, clubEloMap = null) {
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
        const nk = normTeamKey(t.team);
        const uExtra = understatExtras?.[nk] || understatExtras?.[normTeamKey(t.shortName)] || null;
        const elo = clubEloMap?.[nk] || clubEloMap?.[normTeamKey(t.shortName)] || null;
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
          xpts: uExtra?.xpts ?? null,
          ppda: uExtra?.ppda ?? null,
          elo,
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
      hasElo: teams.some((t) => t.elo !== null),
      hasUnderstat: teams.some((t) => t.xpts !== null),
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
      matches: [...matches].reverse(),
    };
  }

  async function fetchLeagueAnalytics(leagueKey, force = false) {
    const leagueMeta = LEAGUE_MAP[leagueKey];
    if (!leagueMeta) return null;

    // 1. Big-5 European Leagues -> MatchHistory (Football-Data.co.uk) + optional Understat + ClubElo
    if (leagueMeta.matchHistory) {
      const [rows, understat, clubElo] = await Promise.all([
        fetchMatchHistoryRows(leagueMeta, force),
        fetchUnderstatLeague(leagueMeta, force),
        fetchClubEloMap(force),
      ]);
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
        const analytics = aggregateAnalyticsFromMatches(
          matches,
          true,
          understat?.teamExtras || null,
          clubElo
        );
        const sources = ["MatchHistory (Football-Data.co.uk)"];
        if (analytics.hasUnderstat) sources.push("Understat");
        if (analytics.hasElo) sources.push("ClubElo");
        return {
          ...analytics,
          leagueKey,
          source: sources.join(" + "),
        };
      }
    }

    // 2. Vietnam / UCL / Other ESPN & Sofascore competitions -> Standings-derived team stats
    const std = await fetchStandings(leagueKey, force);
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
        elo: r.elo || null,
        recentForm: r.form,
      }));
      return {
        hasAdvancedStats: false,
        hasXg: false,
        hasElo: teams.some((t) => t.elo !== null),
        hasUnderstat: false,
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
        source: std.source,
      };
    }

    return null;
  }

  // =========================================================================
  // 6. UNIFIED PUBLIC FACADE (100% probberechts/soccerdata)
  // =========================================================================
  function toVietnamDateKey(isoStr) {
    const ts = Date.parse(isoStr);
    if (!Number.isFinite(ts)) return String(isoStr || "").slice(0, 10);
    const vn = new Date(ts + 7 * 3600 * 1000);
    const y = vn.getUTCFullYear();
    const m = String(vn.getUTCMonth() + 1).padStart(2, "0");
    const day = String(vn.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function shiftYmdCalendar(dateStr, deltaDays) {
    const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(dateStr || "").replace(/-/g, "");
    const utc = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays));
    const y = utc.getUTCFullYear();
    const mo = String(utc.getUTCMonth() + 1).padStart(2, "0");
    const day = String(utc.getUTCDate()).padStart(2, "0");
    return `${y}${mo}${day}`;
  }

  async function fetchMatchesByDate(dateStr, force = false) {
    const dayCacheKey = `day_matches_${dateStr}`;
    if (!force) {
      const cached = getCached(dayCacheKey, 60 * 1000);
      if (cached) return cached;
    }

    // 1. Primary path: Single fast server-side ESPN aggregator (/api/matches?date=YYYY-MM-DD)
    // Eliminates Vietnam ISP blocking/throttling of site.api.espn.com and 28-request browser fan-out.
    try {
      const payload = await fetchJsonWithFallback(
        [`/api/matches?date=${encodeURIComponent(dateStr)}${force ? `&_t=${Date.now()}` : ""}`],
        10000
      );
      if (payload && payload.ok && Array.isArray(payload.leagues)) {
        SOURCE_HEALTH.espn = "ok";
        const seen = new Set();
        const serverMatches = [];
        payload.leagues.forEach((grp) => {
          const meta = LEAGUE_MAP[grp.leagueKey];
          if (!meta) return;
          (grp.events || []).forEach((ev) => {
            const norm = normalizeEspnEvent(ev, meta);
            if (!norm || seen.has(norm.id)) return;
            seen.add(norm.id);
            if (toVietnamDateKey(norm.dateIso) === dateStr) {
              serverMatches.push(norm);
            }
          });
        });
        serverMatches.sort((a, b) => a.timestamp - b.timestamp || a.leaguePriority - b.leaguePriority);
        if (payload.failedCalls === 0) {
          setCached(dayCacheKey, serverMatches);
        }
        return serverMatches;
      }
    } catch (err) {
      console.warn("Server /api/matches unavailable, falling back to direct ESPN:", err);
    }

    // 2. Fallback path: Direct /api/espn-site + site.api.espn.com per-league queries
    const yyyymmdd = shiftYmdCalendar(dateStr, 0);
    const prevYmd = shiftYmdCalendar(dateStr, -1);
    const espnLeagues = LEAGUES.filter((l) => l.espn);

    const espnResults = await Promise.all(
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
          if (toVietnamDateKey(m.dateIso) === dateStr) merged.push(m);
        });
        return merged;
      })
    );

    const allMatches = espnResults.flat();
    allMatches.sort((a, b) => a.timestamp - b.timestamp || a.leaguePriority - b.leaguePriority);
    if (allMatches.length > 0) {
      setCached(dayCacheKey, allMatches);
    }
    return allMatches;
  }

  async function fetchVietnamRecentAndUpcoming(force = false) {
    // 1. Try Sofascore V.League 1 (ID 626) from soccerdata/sofascore.py
    const sofaData = await fetchSofascoreVLeagueMatches(force);
    if (sofaData && (sofaData.recent.length > 0 || sofaData.upcoming.length > 0)) {
      return { ...sofaData, source: "Sofascore V.League 1 (soccerdata)" };
    }
    // 2. Fallback to pure ESPN Vietnam/ASEAN competitions (AFF Cup & AFC C2)
    const affMeta = LEAGUE_MAP["VNM-V.League 1"];
    const afcMeta = LEAGUE_MAP["AFC-Champions League Two"];
    const [affSb, afcSb] = await Promise.all([
      fetchJsonWithFallback([
        `https://site.api.espn.com/apis/site/v2/sports/soccer/${affMeta.espn}/scoreboard`,
        `/api/espn-site/apis/site/v2/sports/soccer/${affMeta.espn}/scoreboard`,
      ]).catch(() => ({ events: [] })),
      fetchJsonWithFallback([
        `https://site.api.espn.com/apis/site/v2/sports/soccer/${afcMeta.espn}/scoreboard`,
        `/api/espn-site/apis/site/v2/sports/soccer/${afcMeta.espn}/scoreboard`,
      ]).catch(() => ({ events: [] })),
    ]);
    const list = [
      ...(affSb.events || []).map((ev) => normalizeEspnEvent(ev, affMeta)),
      ...(afcSb.events || []).map((ev) => normalizeEspnEvent(ev, afcMeta)),
    ].filter(Boolean);

    return {
      recent: list.filter((m) => m.isFinished).sort((a, b) => b.timestamp - a.timestamp).slice(0, 12),
      upcoming: list.filter((m) => m.isUpcoming || m.isLive).sort((a, b) => a.timestamp - b.timestamp).slice(0, 12),
      source: "ESPN AFF Cup & AFC C2 (soccerdata)",
      sofascoreBlocked: true,
    };
  }

  async function fetchStandings(leagueKey, force = false) {
    const leagueMeta = LEAGUE_MAP[leagueKey];
    if (!leagueMeta) return null;

    // Vietnam: Try Sofascore V.League 1 (soccerdata/sofascore.py) first, fallback to ESPN AFF Cup (soccerdata/espn.py)
    if (leagueKey === "VNM-V.League 1") {
      const sofaStd = await fetchSofascoreVLeagueStandings(force);
      if (sofaStd) return sofaStd;
      const espnStd = await fetchEspnStandings(leagueMeta, force);
      if (espnStd) {
        espnStd.source = "ESPN AFF Championship (soccerdata) • Sofascore V.League đang bị Cloudflare chặn";
        return espnStd;
      }
      return null;
    }

    if (leagueMeta.espn) {
      const std = await fetchEspnStandings(leagueMeta, force);
      if (std && leagueMeta.matchHistory) {
        try {
          const [rows, clubElo] = await Promise.all([
            fetchMatchHistoryRows(leagueMeta, force),
            fetchClubEloMap(force),
          ]);
          if (rows && rows.length > 0) {
            const formMap = new Map();
            const push = (name, res) => {
              const k = normTeamKey(name);
              if (!formMap.has(k)) formMap.set(k, []);
              formMap.get(k).push(res);
            };
            rows.forEach((r) => {
              const hg = toNum(r.FTHG);
              const ag = toNum(r.FTAG);
              if (hg > ag) {
                push(r.HomeTeam, "W");
                push(r.AwayTeam, "L");
              } else if (hg < ag) {
                push(r.HomeTeam, "L");
                push(r.AwayTeam, "W");
              } else {
                push(r.HomeTeam, "D");
                push(r.AwayTeam, "D");
              }
            });
            std.groups.forEach((g) => {
              g.rows.forEach((r) => {
                const k1 = normTeamKey(r.shortName);
                const k2 = normTeamKey(r.name);
                if (!r.form) {
                  r.form = (formMap.get(k1) || formMap.get(k2) || []).slice(-5).join("");
                }
                if (clubElo) {
                  r.elo = clubElo[k1] || clubElo[k2] || null;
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
    if (match.source === "sofascore" && match.sofascoreEventId) {
      const inc = await fetchSofascorePath(`event/${match.sofascoreEventId}/incidents`);
      const timeline = (inc?.incidents || [])
        .filter((i) => ["goal", "card", "substitution"].includes(i.incidentType))
        .map((i) => ({
          clock: `${i.time || 0}'`,
          type: i.incidentType,
          text: `${i.player?.name || i.playerIn?.name || "Cầu thủ"} (${i.incidentType})`,
          scoringPlay: i.incidentType === "goal",
          isRed: i.incidentClass === "red",
          isYellow: i.incidentClass === "yellow",
          isSub: i.incidentType === "substitution",
        }));
      return { source: "sofascore", stats: [], rosters: [], timeline, odds: null };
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
        return { meta, standings, analytics, topTeam, secondTeam };
      })
    );
    return results;
  }

  return {
    SOURCE_HEALTH,
    clearAllCache,
    fetchMatchesByDate,
    fetchVLeagueRecentAndUpcoming: fetchVietnamRecentAndUpcoming,
    fetchStandings,
    fetchLeagueAnalytics,
    fetchEspnLeaders,
    fetchMatchDetail,
    fetchMultiLeagueOverview,
  };
})();
