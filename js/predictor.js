/**
 * SoccerData AI Match Prediction & Sportsbook Odds Engine
 *
 * Uses live team analytics from probberechts/soccerdata pipelines
 * (xG/xGA from Football-Data.co.uk & Understat, Standings/Form from ESPN & Sofascore,
 * ClubElo ratings, Home Advantage, and Market Odds Consensus) to run a Dixon-Coles adjusted
 * Bivariate Poisson scoreline model (0..6 x 0..6).
 *
 * Produces:
 *  - 1X2 Win / Draw / Loss probabilities + Confidence + Value Edge vs Bookmaker
 *  - Top 5 most likely exact scores + Expected Goals (lambdaHome, lambdaAway)
 *  - Asian Handicap (Kèo Châu Á) fair line + multiple alternative lines + cover probabilities
 *  - Over / Under (Tài / Xỉu) fair line + 1.5 / 2.5 / 3.5 probabilities
 *  - BTTS (Both Teams To Score) probability
 *  - Natural Vietnamese tactical explanation & AI recommended picks
 */
window.WH_PREDICTOR = (() => {
  const { getShortClubName } = window.WH_CONFIG;

  const FACT = [1, 1, 2, 6, 24, 120, 720, 5040];

  function poisson(k, lambda) {
    if (lambda <= 0) return k === 0 ? 1 : 0;
    return (Math.pow(lambda, k) * Math.exp(-lambda)) / FACT[k];
  }

  // Dixon-Coles low-score correlation correction (rho ~ -0.065)
  function dcTau(x, y, lh, la, rho = -0.065) {
    if (x === 0 && y === 0) return Math.max(0.1, 1 - lh * la * rho);
    if (x === 0 && y === 1) return Math.max(0.1, 1 + lh * rho);
    if (x === 1 && y === 0) return Math.max(0.1, 1 + la * rho);
    if (x === 1 && y === 1) return Math.max(0.1, 1 - rho);
    return 1;
  }

  function normKey(name) {
    return getShortClubName(name || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");
  }

  // Vietnamese Asian Handicap / Over-Under fraction formatter (8xbet style)
  // e.g. 0 -> "0", 0.25 -> "0/0.5", 0.5 -> "0.5", 0.75 -> "0.5/1", 1.25 -> "1/1.5"
  function formatAsianLine(val) {
    if (val === null || val === undefined || isNaN(val)) return "-";
    const num = Number(val);
    const abs = Math.abs(num);
    const whole = Math.floor(abs);
    const frac = Math.round((abs - whole) * 100) / 100;
    if (Math.abs(frac - 0.25) < 0.02) {
      return whole === 0 ? "0/0.5" : `${whole}/${whole}.5`;
    }
    if (Math.abs(frac - 0.5) < 0.02) {
      return `${whole}.5`;
    }
    if (Math.abs(frac - 0.75) < 0.02) {
      return whole === 0 ? "0.5/1" : `${whole}.5/${whole + 1}`;
    }
    return `${whole}`;
  }

  function formatSignedAsianLine(val) {
    if (val === null || val === undefined || isNaN(val)) return "-";
    const num = Number(val);
    if (Math.abs(num) < 0.01) return "0";
    const s = formatAsianLine(num);
    return num > 0 ? `+${s}` : `-${s}`;
  }

  function probToDecimalOdd(prob, margin = 1.055) {
    const p = Math.min(0.95, Math.max(0.04, prob));
    return (1 / (p * margin)).toFixed(2);
  }

  function formPointsScore(formStr) {
    if (!formStr) return 0.5;
    const chars = String(formStr)
      .toUpperCase()
      .replace(/[^WDL]/g, "")
      .slice(-5)
      .split("");
    if (chars.length === 0) return 0.5;
    let sum = 0;
    let wSum = 0;
    chars.forEach((c, idx) => {
      const w = 1 + idx * 0.25; // more recent matches weigh slightly more
      const pts = c === "W" ? 1 : c === "D" ? 0.45 : 0;
      sum += pts * w;
      wSum += w;
    });
    return sum / wSum; // 0..1
  }

  function lookupTeamStats(teamName, analytics, standings) {
    const key = normKey(teamName);
    let aTeam = null;
    if (analytics && Array.isArray(analytics.teams)) {
      aTeam = analytics.teams.find(
        (t) => normKey(t.team) === key || normKey(t.shortName) === key
      );
    }
    let sRow = null;
    if (standings && Array.isArray(standings.groups)) {
      for (const g of standings.groups) {
        const f = g.rows.find(
          (r) => normKey(r.name) === key || normKey(r.shortName) === key
        );
        if (f) {
          sRow = f;
          break;
        }
      }
    }
    return { aTeam, sRow };
  }

  // Evaluate Asian Handicap cover probability for home handicap h (e.g. -0.5, -0.75, +0.25)
  function evalAsianHandicap(matrix, h) {
    // Handles quarter lines by averaging the two half-stakes
    const frac = Math.round((Math.abs(h) % 1) * 100) / 100;
    if (Math.abs(frac - 0.25) < 0.02 || Math.abs(frac - 0.75) < 0.02) {
      const r1 = evalAsianHandicap(matrix, h - 0.25);
      const r2 = evalAsianHandicap(matrix, h + 0.25);
      return {
        homeWin: (r1.homeWin + r2.homeWin) / 2,
        awayWin: (r1.awayWin + r2.awayWin) / 2,
        push: (r1.push + r2.push) / 2,
      };
    }
    let homeWin = 0;
    let awayWin = 0;
    let push = 0;
    for (let i = 0; i <= 6; i++) {
      for (let j = 0; j <= 6; j++) {
        const p = matrix[i][j];
        const diff = i - j + h;
        if (diff > 0.001) homeWin += p;
        else if (diff < -0.001) awayWin += p;
        else push += p;
      }
    }
    const active = homeWin + awayWin || 1;
    return {
      homeWin: homeWin / active,
      awayWin: awayWin / active,
      push,
    };
  }

  // Evaluate Over/Under probability for line total (supports 2.0, 2.25, 2.5, 2.75, 3.0, 3.25, 3.5)
  function evalOverUnder(matrix, line) {
    const frac = Math.round((line % 1) * 100) / 100;
    if (Math.abs(frac - 0.25) < 0.02 || Math.abs(frac - 0.75) < 0.02) {
      const r1 = evalOverUnder(matrix, line - 0.25);
      const r2 = evalOverUnder(matrix, line + 0.25);
      return {
        over: (r1.over + r2.over) / 2,
        under: (r1.under + r2.under) / 2,
      };
    }
    let over = 0;
    let under = 0;
    for (let i = 0; i <= 6; i++) {
      for (let j = 0; j <= 6; j++) {
        const p = matrix[i][j];
        const tot = i + j;
        if (tot > line + 0.001) over += p;
        else if (tot < line - 0.001) under += p;
      }
    }
    const active = over + under || 1;
    return { over: over / active, under: under / active };
  }

  function buildScoreMatrix(lambdaHome, lambdaAway) {
    const matrix = [];
    let totalProb = 0;
    for (let i = 0; i <= 6; i++) {
      matrix[i] = [];
      for (let j = 0; j <= 6; j++) {
        const p =
          poisson(i, lambdaHome) *
          poisson(j, lambdaAway) *
          dcTau(i, j, lambdaHome, lambdaAway);
        matrix[i][j] = p;
        totalProb += p;
      }
    }
    for (let i = 0; i <= 6; i++) {
      for (let j = 0; j <= 6; j++) {
        matrix[i][j] /= totalProb;
      }
    }
    return matrix;
  }

  // Invert de-vigged bookmaker 1X2 & O/U odds into market-implied (lambdaH, lambdaA)
  // so US .5-only sportsbooks (DraftKings) convert accurately into balanced Asian quarter-lines
  function solveMarketLambdas(bookmakerOdds) {
    if (!bookmakerOdds) return null;
    const hMl = Number(bookmakerOdds.homeMl);
    const dMl = Number(bookmakerOdds.drawMl);
    const aMl = Number(bookmakerOdds.awayMl);
    const has1x2 = hMl > 1.01 && dMl > 1.01 && aMl > 1.01;

    const ouLine = Number(bookmakerOdds.overUnder);
    const oOdd = Number(bookmakerOdds.overOdds);
    const uOdd = Number(bookmakerOdds.underOdds);
    const hasOu = Number.isFinite(ouLine) && ouLine > 0.5 && oOdd > 1.01 && uOdd > 1.01;

    if (!has1x2 && !hasOu) return null;

    let targetOver = 0.5;
    let targetOuLine = hasOu ? ouLine : 2.5;
    if (hasOu) {
      const po = 1 / oOdd;
      const pu = 1 / uOdd;
      targetOver = po / (po + pu);
    }

    let targetHomeShare = 0.5;
    if (has1x2) {
      const ph = 1 / hMl;
      const pd = 1 / dMl;
      const pa = 1 / aMl;
      const sum = ph + pd + pa;
      const mH = ph / sum;
      const mA = pa / sum;
      targetHomeShare = mH / (mH + mA);
    }

    // 1. Solve total expected goals mu = lambdaH + lambdaA matching targetOver at targetOuLine
    let loMu = 0.9;
    let hiMu = 5.6;
    let share = targetHomeShare;
    for (let outer = 0; outer < 3; outer++) {
      loMu = 0.9;
      hiMu = 5.6;
      for (let it = 0; it < 18; it++) {
        const mid = (loMu + hiMu) / 2;
        const m = buildScoreMatrix(mid * share, mid * (1 - share));
        const ev = evalOverUnder(m, targetOuLine);
        if (ev.over < targetOver) loMu = mid;
        else hiMu = mid;
      }
      const mu = (loMu + hiMu) / 2;

      // 2. Solve share = lambdaH / mu matching targetHomeShare = P(H) / (P(H) + P(A))
      let loS = 0.12;
      let hiS = 0.88;
      for (let it = 0; it < 18; it++) {
        const midS = (loS + hiS) / 2;
        const m = buildScoreMatrix(mu * midS, mu * (1 - midS));
        let pH = 0;
        let pA = 0;
        for (let i = 0; i <= 6; i++) {
          for (let j = 0; j <= 6; j++) {
            if (i > j) pH += m[i][j];
            else if (j > i) pA += m[i][j];
          }
        }
        const curShare = pH / (pH + pA || 1);
        if (curShare < targetHomeShare) loS = midS;
        else hiS = midS;
      }
      share = (loS + hiS) / 2;
    }

    const finalMu = (loMu + hiMu) / 2;
    return {
      lambdaHome: Math.min(4.2, Math.max(0.25, finalMu * share)),
      lambdaAway: Math.min(4.0, Math.max(0.25, finalMu * (1 - share))),
    };
  }

  /**
   * Predict a match using SoccerData live league analytics + standings + optional bookmaker odds.
   */
  function predictMatch({
    homeName,
    awayName,
    homeForm = "",
    awayForm = "",
    leagueName = "",
    analytics = null,
    standings = null,
    bookmakerOdds = null,
  }) {
    const hShort = getShortClubName(homeName);
    const aShort = getShortClubName(awayName);

    const { aTeam: hA, sRow: hS } = lookupTeamStats(homeName, analytics, standings);
    const { aTeam: aA, sRow: aS } = lookupTeamStats(awayName, analytics, standings);

    // League baselines
    const leagueAvgGoals = analytics?.summary?.goalsPerMatch || 2.75;
    const avgPerTeam = leagueAvgGoals / 2;
    const homeAdvFactor =
      analytics?.summary?.homeWinPct && analytics?.summary?.awayWinPct
        ? 1 +
          Math.min(
            0.22,
            Math.max(
              0.06,
              (analytics.summary.homeWinPct - analytics.summary.awayWinPct) / 140
            )
          )
        : 1.12;

    const getRate = (aTeam, sRow, isHomeSide) => {
      let atk = avgPerTeam;
      let def = avgPerTeam;
      let usedXg = false;

      if (aTeam && aTeam.mp >= 3) {
        const actualGf = aTeam.gf / aTeam.mp;
        const actualGa = aTeam.ga / aTeam.mp;

        let splitGf = actualGf;
        let splitGa = actualGa;
        const split = isHomeSide ? aTeam.home : aTeam.away;
        if (split && split.mp >= 2) {
          splitGf = split.gf / split.mp;
          splitGa = split.ga / split.mp;
        }

        if (analytics?.hasXg && aTeam.xg > 0) {
          const xgRate = aTeam.xg / aTeam.mp;
          const xgaRate = aTeam.xga / aTeam.mp;
          atk = xgRate * 0.55 + actualGf * 0.25 + splitGf * 0.2;
          def = xgaRate * 0.55 + actualGa * 0.25 + splitGa * 0.2;
          usedXg = true;
        } else {
          atk = actualGf * 0.65 + splitGf * 0.35;
          def = actualGa * 0.65 + splitGa * 0.35;
        }
      } else if (sRow && sRow.played >= 2) {
        atk = sRow.gf / sRow.played;
        def = sRow.ga / sRow.played;
      }

      const mp = aTeam?.mp || sRow?.played || 0;
      const shrink = Math.min(1, mp / 10);
      atk = atk * (0.25 + 0.75 * shrink) + avgPerTeam * (0.75 * (1 - shrink));
      def = def * (0.25 + 0.75 * shrink) + avgPerTeam * (0.75 * (1 - shrink));

      return { atk, def, usedXg, mp };
    };

    const hRate = getRate(hA, hS, true);
    const aRate = getRate(aA, aS, false);

    // Recent 5-match form momentum adjustment (±7%)
    const hFormStr = hA?.recentForm || hS?.form || homeForm || "";
    const aFormStr = aA?.recentForm || aS?.form || awayForm || "";
    const hMomentum = 1 + (formPointsScore(hFormStr) - 0.5) * 0.14;
    const aMomentum = 1 + (formPointsScore(aFormStr) - 0.5) * 0.14;

    // Pure statistical model lambdas
    let lambdaHome =
      (hRate.atk / avgPerTeam) *
      (aRate.def / avgPerTeam) *
      avgPerTeam *
      homeAdvFactor *
      hMomentum;
    let lambdaAway =
      (aRate.atk / avgPerTeam) *
      (hRate.def / avgPerTeam) *
      avgPerTeam *
      (2 - homeAdvFactor) *
      aMomentum;

    // Solve exact market-implied lambdas from bookmaker odds (for accurate Asian quarter-line pricing!)
    const marketLambdas = solveMarketLambdas(bookmakerOdds);
    let marketProbs = null;
    if (bookmakerOdds?.homeMl && bookmakerOdds?.drawMl && bookmakerOdds?.awayMl) {
      const ih = 1 / Number(bookmakerOdds.homeMl);
      const id = 1 / Number(bookmakerOdds.drawMl);
      const ia = 1 / Number(bookmakerOdds.awayMl);
      const sum = ih + id + ia;
      if (sum > 0) {
        marketProbs = { home: ih / sum, draw: id / sum, away: ia / sum };
      }
    }

    if (marketLambdas) {
      // Blend 70% SoccerData statistical xG model + 30% market consensus for AI prediction
      lambdaHome = lambdaHome * 0.7 + marketLambdas.lambdaHome * 0.3;
      lambdaAway = lambdaAway * 0.7 + marketLambdas.lambdaAway * 0.3;
    }

    lambdaHome = Math.min(3.8, Math.max(0.35, lambdaHome));
    lambdaAway = Math.min(3.5, Math.max(0.3, lambdaAway));

    // AI Prediction Matrix (7x7 Dixon-Coles Poisson)
    const matrix = buildScoreMatrix(lambdaHome, lambdaAway);

    // Odds Pricing Matrix: when live bookmaker odds exist, price Asian quarter-lines from
    // exact market-calibrated matrix so odds faithfully match Bet365 / Pinnacle / 8xbet Asian lines!
    const oddsMatrix = marketLambdas
      ? buildScoreMatrix(marketLambdas.lambdaHome, marketLambdas.lambdaAway)
      : matrix;

    let pHome = 0;
    let pDraw = 0;
    let pAway = 0;
    let pBtts = 0;
    let pOver15 = 0;
    let pOver25 = 0;
    let pOver35 = 0;
    const scorelines = [];

    for (let i = 0; i <= 6; i++) {
      for (let j = 0; j <= 6; j++) {
        const p = matrix[i][j];
        if (i > j) pHome += p;
        else if (i === j) pDraw += p;
        else pAway += p;
        if (i > 0 && j > 0) pBtts += p;
        if (i + j >= 2) pOver15 += p;
        if (i + j >= 3) pOver25 += p;
        if (i + j >= 4) pOver35 += p;
        scorelines.push({ home: i, away: j, score: `${i}-${j}`, prob: p });
      }
    }

    scorelines.sort((a, b) => b.prob - a.prob);
    const topScores = scorelines.slice(0, 5).map((s) => ({
      ...s,
      pct: +(s.prob * 100).toFixed(1),
    }));

    const homePct = Math.round(pHome * 100);
    const drawPct = Math.round(pDraw * 100);
    const awayPct = Math.max(1, 100 - homePct - drawPct);

    // Price ALL Asian Handicap quarter-lines from oddsMatrix and pick the balanced main line (~50/50)
    const candidateAh = [
      -2.5, -2.25, -2, -1.75, -1.5, -1.25, -1, -0.75, -0.5, -0.25, 0, 0.25, 0.5,
      0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5,
    ];
    let bestAh = 0;
    let bestAhDist = 99;
    const ahTable = candidateAh.map((line) => {
      const mktEv = evalAsianHandicap(oddsMatrix, line);
      const aiEv = evalAsianHandicap(matrix, line);
      const dist = Math.abs(mktEv.homeWin - 0.5);
      if (dist < bestAhDist) {
        bestAhDist = dist;
        bestAh = line;
      }
      return {
        line,
        homeLabel: formatSignedAsianLine(line),
        awayLabel: formatSignedAsianLine(line === 0 ? 0 : -line),
        homeProb: Math.round(aiEv.homeWin * 100),
        awayProb: Math.round(aiEv.awayWin * 100),
        homeOdd: probToDecimalOdd(mktEv.homeWin, 1.045),
        awayOdd: probToDecimalOdd(mktEv.awayWin, 1.045),
      };
    });

    const mainAhIdx = ahTable.findIndex((x) => x.line === bestAh);
    const mainAhObj = ahTable[mainAhIdx] || ahTable[10];
    const altAhLines = ahTable.slice(
      Math.max(0, mainAhIdx - 2),
      Math.min(ahTable.length, mainAhIdx + 3)
    );

    // Price ALL Asian Over/Under quarter-lines from oddsMatrix and pick the balanced main line (~50/50)
    const candidateOu = [1.75, 2.0, 2.25, 2.5, 2.75, 3.0, 3.25, 3.5, 3.75];
    let bestOu = 2.5;
    let bestOuDist = 99;
    const ouTable = candidateOu.map((line) => {
      const mktEv = evalOverUnder(oddsMatrix, line);
      const aiEv = evalOverUnder(matrix, line);
      const dist = Math.abs(mktEv.over - 0.5);
      if (dist < bestOuDist) {
        bestOuDist = dist;
        bestOu = line;
      }
      return {
        line,
        label: formatAsianLine(line),
        overProb: Math.round(aiEv.over * 100),
        underProb: Math.round(aiEv.under * 100),
        overOdd: probToDecimalOdd(mktEv.over, 1.045),
        underOdd: probToDecimalOdd(mktEv.under, 1.045),
      };
    });
    const mainOuObj = ouTable.find((x) => x.line === bestOu) || ouTable[3];

    // If bookmaker's own .5 spread is ALREADY balanced (both odds 1.76..2.12), keep it verbatim;
    // otherwise use the market-calibrated balanced Asian quarter-line (0, 0/0.5, 0.5/1, 1, 1/1.5...)!
    const bkHomeSp = bookmakerOdds?.homeSpread;
    const bkHomeSpOdd = Number(bookmakerOdds?.homeSpreadOdds);
    const bkAwaySpOdd = Number(bookmakerOdds?.awaySpreadOdds);
    const bkSpreadIsBalanced =
      bkHomeSp !== null &&
      bkHomeSp !== undefined &&
      bkHomeSpOdd >= 1.76 &&
      bkHomeSpOdd <= 2.12 &&
      bkAwaySpOdd >= 1.76 &&
      bkAwaySpOdd <= 2.12;

    const effectiveHomeSpread = bkSpreadIsBalanced ? bkHomeSp : mainAhObj.line;
    const effectiveAwaySpread = effectiveHomeSpread === 0 ? 0 : -effectiveHomeSpread;
    const effectiveHomeSpreadOdd = bkSpreadIsBalanced
      ? bookmakerOdds.homeSpreadOdds
      : mainAhObj.homeOdd;
    const effectiveAwaySpreadOdd = bkSpreadIsBalanced
      ? bookmakerOdds.awaySpreadOdds
      : mainAhObj.awayOdd;
    const effectiveAhEval = evalAsianHandicap(matrix, effectiveHomeSpread);

    // Same for Over/Under: keep bookmaker's .5 line verbatim if balanced (1.76..2.12),
    // otherwise use the market-calibrated Asian O/U quarter-line (2.25, 2.75, 3.0, 3.25...)!
    const bkOu = bookmakerOdds?.overUnder;
    const bkOverOdd = Number(bookmakerOdds?.overOdds);
    const bkUnderOdd = Number(bookmakerOdds?.underOdds);
    const bkOuIsBalanced =
      bkOu !== null &&
      bkOu !== undefined &&
      bkOverOdd >= 1.76 &&
      bkOverOdd <= 2.12 &&
      bkUnderOdd >= 1.76 &&
      bkUnderOdd <= 2.12;

    const effectiveOu = bkOuIsBalanced ? bkOu : mainOuObj.line;
    const effectiveOverOdd = bkOuIsBalanced ? bookmakerOdds.overOdds : mainOuObj.overOdd;
    const effectiveUnderOdd = bkOuIsBalanced ? bookmakerOdds.underOdds : mainOuObj.underOdd;
    const effectiveOuEval = evalOverUnder(matrix, effectiveOu);

    const displayOdds = {
      isLiveBookmaker: !!bookmakerOdds?.isLiveBookmaker,
      provider: bookmakerOdds?.isLiveBookmaker
        ? `${bookmakerOdds.provider} • Kèo Châu Á`
        : "SoccerData AI",
      homeSpread: effectiveHomeSpread,
      awaySpread: effectiveAwaySpread,
      homeSpreadLabel: formatSignedAsianLine(effectiveHomeSpread),
      awaySpreadLabel: formatSignedAsianLine(effectiveAwaySpread),
      homeSpreadOdd: effectiveHomeSpreadOdd,
      awaySpreadOdd: effectiveAwaySpreadOdd,
      overUnder: effectiveOu,
      overUnderLabel: formatAsianLine(effectiveOu),
      overOdd: effectiveOverOdd,
      underOdd: effectiveUnderOdd,
      homeMl: bookmakerOdds?.homeMl || probToDecimalOdd(pHome, 1.06),
      drawMl: bookmakerOdds?.drawMl || probToDecimalOdd(pDraw, 1.06),
      awayMl: bookmakerOdds?.awayMl || probToDecimalOdd(pAway, 1.06),
      altAhLines,
      ouTable,
    };

    // Winner pick & confidence
    const maxP = Math.max(pHome, pDraw, pAway);
    let pick1x2 = "Hòa (X)";
    let pickSide = "draw";
    if (pHome >= pAway && pHome >= pDraw) {
      pick1x2 = `${hShort} thắng (1)`;
      pickSide = "home";
    } else if (pAway > pHome && pAway >= pDraw) {
      pick1x2 = `${aShort} thắng (2)`;
      pickSide = "away";
    }

    // Ensure headline predicted score is consistent with the AI 1X2 pick
    const consistentScore = scorelines.find((s) =>
      pickSide === "home"
        ? s.home > s.away
        : pickSide === "away"
          ? s.away > s.home
          : s.home === s.away
    );
    const bestScore = consistentScore?.score || topScores[0]?.score || "1-1";

    const confidence =
      maxP >= 0.56 ? "Cao" : maxP >= 0.44 ? "Trung bình" : "Cân bằng";
    const confidenceLevel =
      maxP >= 0.56 ? "high" : maxP >= 0.44 ? "medium" : "low";

    // Value Bet Edge vs Bookmaker (if live 1X2 odds exist)
    let valueBet = null;
    if (marketProbs) {
      const edges = [
        { label: `${hShort} thắng (1)`, edge: (pHome - marketProbs.home) * 100, odd: displayOdds.homeMl },
        { label: `Hòa (X)`, edge: (pDraw - marketProbs.draw) * 100, odd: displayOdds.drawMl },
        { label: `${aShort} thắng (2)`, edge: (pAway - marketProbs.away) * 100, odd: displayOdds.awayMl },
      ].sort((a, b) => b.edge - a.edge);
      if (edges[0].edge >= 2.5) {
        valueBet = {
          label: edges[0].label,
          edgePct: +edges[0].edge.toFixed(1),
          odd: edges[0].odd,
        };
      }
    }

    // Asian Handicap & O/U AI Pick
    const ahPick =
      effectiveAhEval.homeWin >= effectiveAhEval.awayWin
        ? `${hShort} (${displayOdds.homeSpreadLabel}) — ${Math.round(effectiveAhEval.homeWin * 100)}%`
        : `${aShort} (${displayOdds.awaySpreadLabel}) — ${Math.round(effectiveAhEval.awayWin * 100)}%`;

    const ouPick =
      effectiveOuEval.over >= effectiveOuEval.under
        ? `Tài ${displayOdds.overUnderLabel} — ${Math.round(effectiveOuEval.over * 100)}%`
        : `Xỉu ${displayOdds.overUnderLabel} — ${Math.round(effectiveOuEval.under * 100)}%`;

    // Natural Vietnamese tactical reasoning
    const reasons = [];
    if (hRate.usedXg || aRate.usedXg) {
      reasons.push(
        `Mô hình xG Dixon-Coles ước tính bàn thắng kỳ vọng ${hShort} ${lambdaHome.toFixed(2)} – ${lambdaAway.toFixed(2)} ${aShort}.`
      );
    } else {
      reasons.push(
        `Hiệu suất ghi bàn & phòng ngự mùa giải dự phóng xG trận này ${hShort} ${lambdaHome.toFixed(2)} – ${lambdaAway.toFixed(2)} ${aShort}.`
      );
    }
    if (hS && aS) {
      reasons.push(
        `Vị trí BXH: ${hShort} hạng #${hS.rank} (${hS.pts}đ) tiếp đón ${aShort} hạng #${aS.rank} (${aS.pts}đ).`
      );
    }
    if (hFormStr || aFormStr) {
      reasons.push(
        `Phong độ gần nhất: ${hShort} (${hFormStr || "—"}) vs ${aShort} (${aFormStr || "—"}).`
      );
    }
    if (pOver25 >= 0.56) {
      reasons.push(
        `Xác suất Tài 2.5 đạt ${Math.round(pOver25 * 100)}% (BTTS ${Math.round(pBtts * 100)}%) — kịch bản cởi mở nhiều bàn thắng.`
      );
    } else if (pOver25 <= 0.44) {
      reasons.push(
        `Thế trận chặt chẽ: xác suất Xỉu 2.5 đạt ${Math.round((1 - pOver25) * 100)}%, tỷ số dễ xuất hiện nhất là ${topScores[0].score}.`
      );
    }

    return {
      homeName: hShort,
      awayName: aShort,
      leagueName,
      lambdaHome: +lambdaHome.toFixed(2),
      lambdaAway: +lambdaAway.toFixed(2),
      homePct,
      drawPct,
      awayPct,
      over15Pct: Math.round(pOver15 * 100),
      over25Pct: Math.round(pOver25 * 100),
      over35Pct: Math.round(pOver35 * 100),
      bttsPct: Math.round(pBtts * 100),
      topScores,
      bestScore,
      pick1x2,
      pickSide,
      ahPick,
      ouPick,
      confidence,
      confidenceLevel,
      confidencePct: Math.round(maxP * 100),
      valueBet,
      usedXg: hRate.usedXg || aRate.usedXg,
      reasons,
      displayOdds,
    };
  }

  return {
    formatAsianLine,
    formatSignedAsianLine,
    predictMatch,
  };
})();
