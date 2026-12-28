/**
 * UI Renderers for WILLIAM HIEU SoccerData Platform.
 * Features:
 *  - 8xbet-style 3-column sportsbook fixtures (Kèo Châu Á / Tài Xỉu / Kèo Chính 1X2)
 *  - Dixon-Coles xG AI Match Prediction Cards, Modal Tab & Custom Match Simulator
 *  - Standings, Deep xG Analytics, Splits, Match History, Player Leaders & Multi-League Hub
 */
window.WH_RENDER = (() => {
  const { LEAGUES, LEAGUE_MAP, getShortClubName, isManUnited } = window.WH_CONFIG;

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatVnTime(isoStr) {
    try {
      const d = new Date(isoStr);
      const time = new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(d);
      const date = new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
      }).format(d);
      return { time, date, full: `${date} ${time}` };
    } catch (_) {
      return { time: "--:--", date: "--/--", full: "--:--" };
    }
  }

  function teamLogoHtml(logo, name, small = false) {
    const initials = (name || "FC")
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    const imgCls = small ? "sb-team-logo" : "team-logo";
    const fbCls = small ? "sb-team-logo-fb" : "team-logo-fallback";
    if (!logo) {
      return `<div class="${fbCls}">${esc(initials)}</div>`;
    }
    return `<img class="${imgCls}" src="${esc(logo)}" alt="${esc(name)}" loading="lazy" onerror="this.outerHTML='<div class=\\'${fbCls}\\'>${esc(initials)}</div>'" />`;
  }

  function formDotsHtml(formStr) {
    if (!formStr) return `<span style="color:var(--ink-faint)">—</span>`;
    const chars = String(formStr)
      .toUpperCase()
      .replace(/[^WDL]/g, "")
      .slice(-5)
      .split("");
    if (chars.length === 0) return `<span style="color:var(--ink-faint)">—</span>`;
    const labelMap = { W: "T", D: "H", L: "B" };
    const titleMap = { W: "Thắng", D: "Hòa", L: "Bại" };
    return `<div class="form-dots">${chars
      .map(
        (c) =>
          `<span class="f-dot ${c}" title="${titleMap[c]}">${labelMap[c]}</span>`
      )
      .join("")}</div>`;
  }

  function renderMuBanner(match) {
    if (!match.isFinished || match.home.score === null || match.away.score === null) {
      return "";
    }
    const homeIsMu = isManUnited(match.home.name);
    const awayIsMu = isManUnited(match.away.name);
    if (!homeIsMu && !awayIsMu) return "";

    const muGoals = homeIsMu ? match.home.score : match.away.score;
    const oppGoals = homeIsMu ? match.away.score : match.home.score;

    if (muGoals > oppGoals) {
      return `
        <div class="mu-banner win">
          <div style="font-size:1.4rem;line-height:1">🎉</div>
          <div>
            <div class="mu-banner-title">GÁY LÊN ANH EM MANUCIAN! MU CHIẾN THẮNG</div>
            <div>Quỷ Đỏ giành trọn 3 điểm — anh em tự tin bước ra khỏi hang hít thở khí trời nhé!</div>
          </div>
        </div>
      `;
    }
    if (muGoals < oppGoals) {
      return `
        <div class="mu-banner lose">
          <div style="font-size:1.4rem;line-height:1">🦇</div>
          <div>
            <div class="mu-banner-title" style="color:#f87171">BÁO ĐỘNG ĐỎ: MỜI ANH EM MU VÀO HANG!</div>
            <div>Quỷ Đỏ vừa nhận thất bại — cửa hang đã mở điều hòa hai chiều, mời anh em điểm danh trật tự!</div>
          </div>
        </div>
      `;
    }
    return `
      <div class="mu-banner draw">
        <div style="font-size:1.4rem;line-height:1">🧣</div>
        <div>
          <div class="mu-banner-title">MU CHIA ĐIỂM: ĐỨNG HÓNG GIÓ CỬA HANG</div>
          <div>1 điểm bỏ túi — tạm thời một chân trong hang, một chân ngoài hang nghe ngóng tình hình nhé!</div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 1. 8XBET-STYLE FIXTURES & LIVE ODDS VIEW (KÈO CHÂU Á + TÀI XỈU + 1X2)
  // =========================================================================
  function renderSportsbookMatchRow(match, pred) {
    const { time, date } = formatVnTime(match.dateIso);
    const homeIsMu = isManUnited(match.home.name);
    const awayIsMu = isManUnited(match.away.name);
    const isMu = homeIsMu || awayIsMu;

    const hasScore = match.home.score !== null && match.away.score !== null;
    const homeWin = hasScore && match.home.score > match.away.score;
    const awayWin = hasScore && match.away.score > match.home.score;

    const o = pred?.displayOdds || {
      isLiveBookmaker: false,
      provider: "SoccerData AI",
      homeSpreadLabel: "0",
      awaySpreadLabel: "0",
      homeSpreadOdd: "-",
      awaySpreadOdd: "-",
      overUnderLabel: "2.5",
      overOdd: "-",
      underOdd: "-",
      homeMl: "-",
      drawMl: "-",
      awayMl: "-",
    };

    const codeNum = (parseInt(String(match.id).replace(/\D/g, ""), 10) % 899) + 100 || 326;

    let statusHtml = `<span class="mono" style="font-weight:700;color:var(--ink-primary)">${esc(date)} ${esc(time)}</span>`;
    if (match.isLive) {
      statusHtml = `<span class="badge-live">LIVE ${esc(match.clock || match.statusShort)}</span>`;
    } else if (match.isFinished) {
      statusHtml = `<span class="badge-ft">${esc(match.statusShort || "FT")}</span> <span class="mono">${esc(date)} ${esc(time)}</span>`;
    }

    const aiQuickHtml = pred
      ? `<button class="ai-quick-pill" onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'ai')" title="Xem phân tích dự đoán AI chi tiết">
           🤖 AI: ${esc(pred.pickSide === "home" ? pred.homeName : pred.pickSide === "away" ? pred.awayName : "Hòa")} ${pred.confidencePct}% • ${esc(pred.bestScore)}
         </button>`
      : "";

    const evs = match.events || [];
    const inlineEventsHtml =
      evs.length > 0
        ? `<div class="inline-events">${evs
            .slice(0, 6)
            .map((e) => {
              const icon = e.type === "red_card" ? "🟥" : "⚽";
              const tag = e.penalty ? " (P)" : e.ownGoal ? " (OG)" : "";
              return `<span class="ev-chip ${e.type === "red_card" ? "red" : ""}">${icon} ${esc(e.player || "Cầu thủ")} <span class="mono">${esc(e.minute)}</span>${tag}</span>`;
            })
            .join("")}</div>`
        : match.venue
          ? `<div class="inline-events" style="color:var(--ink-faint)">🏟️ ${esc(match.venue)}</div>`
          : `<div class="inline-events"></div>`;

    const aiFavHomeAh = pred && pred.ahPick.startsWith(pred.homeName);
    const aiFavOver = pred && pred.ouPick.startsWith("Tài");

    return `
      <article class="sb-match-row ${isMu ? "is-mu" : ""}" data-match-id="${esc(match.id)}">
        <!-- Dòng 1: Thời gian, Trạng thái, Chip AI nhanh, Nguồn kèo & Mã trận -->
        <div class="sb-top-bar">
          <div class="sb-top-left">
            ${statusHtml}
            ${isMu ? `<span class="badge-mu">🔴 MAN UTD</span>` : ""}
            ${aiQuickHtml}
          </div>
          <div class="sb-top-right">
            <span class="odds-source-chip ${o.isLiveBookmaker ? "live-bookie" : ""}" title="Nguồn tỷ lệ kèo">
              ${o.isLiveBookmaker ? `✓ ${esc(o.provider)}` : "AI Odds"}
            </span>
            <span class="sb-code-pill">${codeNum}</span>
          </div>
        </div>

        <!-- Dòng 2: 2 Đội bên trái | 3 Cột Kèo chuẩn 8xbet (Cược Chấp | Tài/Xỉu | 1X2) bên phải -->
        <div class="sb-main-grid">
          <div class="sb-teams-col">
            <div class="sb-team-line">
              <div class="sb-team-ident">
                ${teamLogoHtml(match.home.logo, match.home.shortName, true)}
                <span class="sb-team-name ${homeWin ? "winner" : ""} ${homeIsMu ? "mu-text" : ""}" title="${esc(match.home.name)}">
                  ${esc(match.home.shortName)}
                </span>
              </div>
              ${hasScore ? `<span class="sb-score-num ${homeWin ? "win" : ""}">${match.home.score}</span>` : ""}
            </div>

            <div class="sb-team-line">
              <div class="sb-team-ident">
                ${teamLogoHtml(match.away.logo, match.away.shortName, true)}
                <span class="sb-team-name ${awayWin ? "winner" : ""} ${awayIsMu ? "mu-text" : ""}" title="${esc(match.away.name)}">
                  ${esc(match.away.shortName)}
                </span>
              </div>
              ${hasScore ? `<span class="sb-score-num ${awayWin ? "win" : ""}">${match.away.score}</span>` : ""}
            </div>

            <div class="sb-draw-meta">
              ${pred ? `<span>xG dự kiến: <strong class="mono">${pred.lambdaHome} – ${pred.lambdaAway}</strong></span>` : ""}
              ${match.round ? `<span>• ${esc(match.round)}</span>` : ""}
            </div>
          </div>

          <!-- 3 Cột Ô Kèo 8xbet -->
          <div class="sb-odds-grid">
            <!-- Cột 1: Kèo Châu Á (Cược Chấp) -->
            <div class="sb-odds-col">
              <div
                class="odd-box ${aiFavHomeAh ? "ai-fav" : ""}"
                onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'odds')"
                title="Bấm xem toàn bộ mốc Kèo Châu Á"
              >
                <span class="odd-line">${esc(o.homeSpreadLabel)}</span>
                <span class="odd-price">${esc(o.homeSpreadOdd)}</span>
              </div>
              <div
                class="odd-box ${pred && !aiFavHomeAh ? "ai-fav" : ""}"
                onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'odds')"
                title="Bấm xem toàn bộ mốc Kèo Châu Á"
              >
                <span class="odd-line">${esc(o.awaySpreadLabel)}</span>
                <span class="odd-price">${esc(o.awaySpreadOdd)}</span>
              </div>
            </div>

            <!-- Cột 2: Tài / Xỉu -->
            <div class="sb-odds-col">
              <div
                class="odd-box ${aiFavOver ? "ai-fav" : ""}"
                onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'odds')"
                title="Bấm xem các mốc Tài Xỉu"
              >
                <span class="odd-line">Tài ${esc(o.overUnderLabel)}</span>
                <span class="odd-price">${esc(o.overOdd)}</span>
              </div>
              <div
                class="odd-box ${pred && !aiFavOver ? "ai-fav" : ""}"
                onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'odds')"
                title="Bấm xem các mốc Tài Xỉu"
              >
                <span class="odd-line">Xỉu ${esc(o.overUnderLabel)}</span>
                <span class="odd-price">${esc(o.underOdd)}</span>
              </div>
            </div>

            <!-- Cột 3: Kèo Chính 1X2 (1 / X / 2) -->
            <div class="sb-odds-col col-1x2">
              <div
                class="odd-box compact-1x2 ${pred?.pickSide === "home" ? "ai-fav" : ""}"
                onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'odds')"
                title="Chủ nhà thắng (1)"
              >
                <span class="odd-line">1</span>
                <span class="odd-price">${esc(o.homeMl)}</span>
              </div>
              <div
                class="odd-box compact-1x2 ${pred?.pickSide === "draw" ? "ai-fav" : ""}"
                onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'odds')"
                title="Hòa (X)"
              >
                <span class="odd-line">X</span>
                <span class="odd-price">${esc(o.drawMl)}</span>
              </div>
              <div
                class="odd-box compact-1x2 ${pred?.pickSide === "away" ? "ai-fav" : ""}"
                onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'odds')"
                title="Đội khách thắng (2)"
              >
                <span class="odd-line">2</span>
                <span class="odd-price">${esc(o.awayMl)}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Footer: Sự kiện + Nút Dự đoán AI & Chi tiết -->
        <div class="sb-footer-bar">
          ${inlineEventsHtml}
          <div class="sb-actions">
            <button class="btn-detail" onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'ai')">
              🤖 Dự đoán AI
            </button>
            <button class="btn-detail" style="color:var(--ink-secondary)" onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'stats')">
              📊 Chi tiết
            </button>
          </div>
        </div>

        ${renderMuBanner(match)}
      </article>
    `;
  }

  function renderFinishedMatchRow(match, pred) {
    const { time, date } = formatVnTime(match.dateIso);
    const homeIsMu = isManUnited(match.home.name);
    const awayIsMu = isManUnited(match.away.name);
    const isMu = homeIsMu || awayIsMu;

    const hasScore = match.home.score !== null && match.away.score !== null;
    const homeWin = hasScore && match.home.score > match.away.score;
    const awayWin = hasScore && match.away.score > match.home.score;

    const evs = match.events || [];
    const inlineEventsHtml =
      evs.length > 0
        ? `<div class="inline-events">${evs
            .slice(0, 6)
            .map((e) => {
              const icon = e.type === "red_card" ? "🟥" : "⚽";
              const tag = e.penalty ? " (P)" : e.ownGoal ? " (OG)" : "";
              return `<span class="ev-chip ${e.type === "red_card" ? "red" : ""}">${icon} ${esc(e.player || "Cầu thủ")} <span class="mono">${esc(e.minute)}</span>${tag}</span>`;
            })
            .join("")}</div>`
        : match.venue
          ? `<div class="inline-events" style="color:var(--ink-faint)">🏟️ ${esc(match.venue)}</div>`
          : `<div class="inline-events"></div>`;

    return `
      <article class="match-row ${isMu ? "is-mu" : ""}" data-match-id="${esc(match.id)}">
        <div class="match-top">
          <div class="match-top-left">
            <span class="badge-ft">${esc(match.statusShort || "FT")}</span>
            <span class="mono">${esc(date)} ${esc(time)}</span>
            ${match.round ? `<span style="color:var(--ink-faint)">• ${esc(match.round)}</span>` : ""}
            ${isMu ? `<span class="badge-mu">🔴 MAN UTD</span>` : ""}
          </div>
          ${pred ? `<span style="font-size:0.72rem;color:var(--ink-faint)">xG mô hình: ${pred.lambdaHome}–${pred.lambdaAway}</span>` : ""}
        </div>

        <div class="match-body">
          <div class="team-side home">
            <div style="min-width:0">
              <div class="team-name ${homeWin ? "winner" : ""} ${homeIsMu ? "mu-text" : ""}" title="${esc(match.home.name)}">
                ${esc(match.home.shortName)}
              </div>
            </div>
            ${teamLogoHtml(match.home.logo, match.home.shortName)}
          </div>

          <div class="score-center">
            <span class="score-pill finished">${match.home.score ?? 0} - ${match.away.score ?? 0}</span>
          </div>

          <div class="team-side away">
            ${teamLogoHtml(match.away.logo, match.away.shortName)}
            <div style="min-width:0">
              <div class="team-name ${awayWin ? "winner" : ""} ${awayIsMu ? "mu-text" : ""}" title="${esc(match.away.name)}">
                ${esc(match.away.shortName)}
              </div>
            </div>
          </div>
        </div>

        <div class="match-footer">
          ${inlineEventsHtml}
          <div class="sb-actions">
            <button class="btn-detail" onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'stats')">
              📊 Thống kê &amp; Đội hình
            </button>
            <button class="btn-detail" style="color:var(--ink-secondary)" onclick="window.WH_APP.openMatchModal('${esc(match.id)}', 'odds')">
              💹 Kèo
            </button>
          </div>
        </div>

        ${renderMuBanner(match)}
      </article>
    `;
  }

  function renderLeagueMatchGroups(matches, predictionsMap, sportsbookMode = true) {
    if (!matches || matches.length === 0) return "";
    const groups = new Map();
    matches.forEach((m) => {
      if (!groups.has(m.leagueKey)) {
        groups.set(m.leagueKey, {
          meta: LEAGUE_MAP[m.leagueKey] || {
            key: m.leagueKey,
            name: m.leagueName,
            flag: m.leagueFlag || "⚽",
            logo: m.leagueLogo || "",
            priority: m.leaguePriority || 99,
          },
          matches: [],
        });
      }
      groups.get(m.leagueKey).matches.push(m);
    });

    const sorted = Array.from(groups.values()).sort(
      (a, b) => (a.meta.priority || 99) - (b.meta.priority || 99)
    );

    return sorted
      .map((g) => {
        const rows = [...g.matches].sort((a, b) => {
          const aMu = isManUnited(a.home.name) || isManUnited(a.away.name) ? 1 : 0;
          const bMu = isManUnited(b.home.name) || isManUnited(b.away.name) ? 1 : 0;
          return bMu - aMu || a.timestamp - b.timestamp;
        });

        const headerRight = sportsbookMode
          ? `<div class="sb-col-headers">
               <span>Cược chấp</span>
               <span>Tài / Xỉu</span>
               <span>1X2 (Chính)</span>
             </div>`
          : `<button class="btn-secondary" style="padding:4px 10px;font-size:0.74rem" onclick="window.WH_APP.jumpToLeagueStats('${esc(g.meta.key)}')">
               Thống kê giải →
             </button>`;

        return `
          <section class="league-card">
            <header class="league-card-head">
              <div class="league-title-wrap">
                ${
                  g.meta.logo
                    ? `<img class="league-crest" src="${esc(g.meta.logo)}" alt="${esc(g.meta.name)}" onerror="this.style.display='none'" />`
                    : `<span style="font-size:1.1rem">${g.meta.flag || "⚽"}</span>`
                }
                <span class="league-name">${esc(g.meta.name)}</span>
                <span class="league-meta-tag">${rows.length}</span>
              </div>
              ${headerRight}
            </header>
            <div>
              ${rows
                .map((m) => {
                  const pred = predictionsMap?.get(m.id) || null;
                  return sportsbookMode
                    ? renderSportsbookMatchRow(m, pred)
                    : renderFinishedMatchRow(m, pred);
                })
                .join("")}
            </div>
          </section>
        `;
      })
      .join("");
  }

  function renderMatchesView({
    matches,
    predictionsMap,
    isMorning,
    dateMode,
    leagueFilter,
    vleagueFallback,
  }) {
    if (!matches || matches.length === 0) {
      if (
        leagueFilter === "VNM-V.League 1" &&
        vleagueFallback &&
        (vleagueFallback.upcoming.length > 0 || vleagueFallback.recent.length > 0)
      ) {
        return `
          <div class="alert-banner info">
            <span>🇻🇳 Nguồn <strong>${esc(vleagueFallback.source || "SoccerData")}</strong>${vleagueFallback.sofascoreBlocked ? " (Sofascore V.League 1 tạm bị Cloudflare 403 — tự động hiển thị AFF Cup & AFC C2 từ ESPN)" : ""}:</span>
          </div>
          ${
            vleagueFallback.upcoming.length > 0
              ? `<div>
                  <div class="section-header">
                    <div class="section-title-group">
                      <span class="section-dot"></span>
                      <h2 class="section-title">Việt Nam — Lịch Thi Đấu</h2>
                      <span class="count-badge">${vleagueFallback.upcoming.length} trận</span>
                    </div>
                  </div>
                  ${renderLeagueMatchGroups(vleagueFallback.upcoming, predictionsMap, true)}
                </div>`
              : ""
          }
          ${
            vleagueFallback.recent.length > 0
              ? `<div>
                  <div class="section-header">
                    <div class="section-title-group">
                      <span class="section-dot finished"></span>
                      <h2 class="section-title">V.League 1 — Kết quả gần nhất</h2>
                      <span class="count-badge">${vleagueFallback.recent.length} trận</span>
                    </div>
                  </div>
                  ${renderLeagueMatchGroups(vleagueFallback.recent, predictionsMap, false)}
                </div>`
              : ""
          }
        `;
      }
      return `
        <div class="state-card">
          <div style="font-size:2rem">📭</div>
          <h3 class="state-title">Không có trận đấu nào trong ngày này</h3>
          <p class="state-desc">
            Hãy chuyển sang <strong>Ngày mai</strong>, chọn ngày khác trên lịch hoặc mở tab <strong>🤖 Dự Đoán AI</strong> để xem toàn bộ lịch sắp tới &amp; giả lập bất kỳ cặp đấu nào.
          </p>
        </div>
      `;
    }

    const live = matches.filter((m) => m.isLive);
    const upcoming = matches.filter((m) => m.isUpcoming);
    const finished = matches.filter((m) => m.isFinished);

    const liveBlock =
      live.length > 0
        ? `<div>
            <div class="section-header">
              <div class="section-title-group">
                <span class="section-dot live"></span>
                <h2 class="section-title">Đang diễn ra trực tiếp — Kèo Live</h2>
                <span class="count-badge">${live.length} trận</span>
              </div>
            </div>
            ${renderLeagueMatchGroups(live, predictionsMap, true)}
          </div>`
        : "";

    const upcomingBlock =
      upcoming.length > 0
        ? `<div>
            <div class="section-header">
              <div class="section-title-group">
                <span class="section-dot"></span>
                <h2 class="section-title">Lịch Thi Đấu</h2>
                <span class="count-badge">${upcoming.length} trận</span>
              </div>
              <span style="font-size:0.74rem;color:var(--ink-muted)">Bấm ô kèo để xem đủ mốc chấp • Ô xanh = AI ưu tiên</span>
            </div>
            ${renderLeagueMatchGroups(upcoming, predictionsMap, true)}
          </div>`
        : "";

    const finishedBlock =
      finished.length > 0
        ? `<div>
            <div class="section-header">
              <div class="section-title-group">
                <span class="section-dot finished"></span>
                <h2 class="section-title">${dateMode === "today" ? "Kết quả hôm nay / đêm qua" : "Kết quả đã đấu"}</h2>
                <span class="count-badge">${finished.length} trận</span>
              </div>
            </div>
            ${renderLeagueMatchGroups(finished, predictionsMap, false)}
          </div>`
        : "";

    if (dateMode === "today" && isMorning) {
      return liveBlock + finishedBlock + upcomingBlock;
    }
    return liveBlock + upcomingBlock + finishedBlock;
  }

  // =========================================================================
  // 2. DEDICATED AI PREDICTION HUB & CUSTOM MATCH SIMULATOR
  // =========================================================================
  function renderAiPredictionCard(pred, meta = null) {
    const { time, date } = meta?.dateIso ? formatVnTime(meta.dateIso) : { time: "", date: "" };
    const o = pred.displayOdds;
    return `
      <article class="ai-pred-card">
        <div class="ai-pred-head">
          <span>
            ${meta?.leagueFlag ? `${meta.leagueFlag} ` : ""}
            <strong style="color:var(--ink-primary)">${esc(meta?.leagueName || pred.leagueName || "Giả lập AI")}</strong>
            ${time ? ` • <span class="mono">${esc(date)} ${esc(time)}</span>` : ""}
          </span>
          <div style="display:flex;gap:5px;align-items:center">
            ${pred.valueBet ? `<span class="value-badge">🔥 Value +${pred.valueBet.edgePct}%</span>` : ""}
            <span class="conf-badge ${pred.confidenceLevel}">Độ tin cậy: ${esc(pred.confidence)}</span>
          </div>
        </div>

        <!-- Matchup Header + xG -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1">
            ${meta?.homeLogo ? teamLogoHtml(meta.homeLogo, pred.homeName, true) : ""}
            <div style="min-width:0">
              <div style="font-weight:800;font-size:0.96rem;color:var(--ink-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(pred.homeName)}</div>
              <div style="font-size:0.72rem;color:var(--ink-muted)">xG: <strong class="mono">${pred.lambdaHome}</strong></div>
            </div>
          </div>

          <div style="text-align:center;flex-shrink:0">
            <div class="score-pill finished" style="padding:4px 12px;font-size:0.92rem">${esc(pred.bestScore)}</div>
            <div style="font-size:0.66rem;color:var(--ink-muted);margin-top:2px">Tỷ số AI</div>
          </div>

          <div style="display:flex;align-items:center;justify-content:flex-end;gap:8px;min-width:0;flex:1;text-align:right">
            <div style="min-width:0">
              <div style="font-weight:800;font-size:0.96rem;color:var(--ink-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(pred.awayName)}</div>
              <div style="font-size:0.72rem;color:var(--ink-muted)">xG: <strong class="mono">${pred.lambdaAway}</strong></div>
            </div>
            ${meta?.awayLogo ? teamLogoHtml(meta.awayLogo, pred.awayName, true) : ""}
          </div>
        </div>

        <!-- 1X2 Probability Bar -->
        <div>
          <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--ink-muted);margin-bottom:4px">
            <span>Chủ thắng (${pred.homePct}%)</span>
            <span>Hòa (${pred.drawPct}%)</span>
            <span>Khách thắng (${pred.awayPct}%)</span>
          </div>
          <div class="ai-prob-bar">
            <div class="ai-prob-seg home" style="width:${pred.homePct}%">${pred.homePct >= 14 ? `${pred.homePct}%` : ""}</div>
            <div class="ai-prob-seg draw" style="width:${pred.drawPct}%">${pred.drawPct >= 14 ? `${pred.drawPct}%` : ""}</div>
            <div class="ai-prob-seg away" style="width:${pred.awayPct}%">${pred.awayPct >= 14 ? `${pred.awayPct}%` : ""}</div>
          </div>
        </div>

        <!-- 4 AI Picks Grid -->
        <div class="ai-picks-grid">
          <div class="ai-pick-box">
            <div class="ai-pick-lbl">Kèo Chính (1X2)</div>
            <div class="ai-pick-val" style="color:var(--accent-strong)">${esc(pred.pick1x2)}</div>
          </div>
          <div class="ai-pick-box">
            <div class="ai-pick-lbl">Kèo Châu Á</div>
            <div class="ai-pick-val">${esc(pred.ahPick)}</div>
          </div>
          <div class="ai-pick-box">
            <div class="ai-pick-lbl">Tài / Xỉu</div>
            <div class="ai-pick-val">${esc(pred.ouPick)}</div>
          </div>
          <div class="ai-pick-box">
            <div class="ai-pick-lbl">2 Đội Ghi Bàn (BTTS)</div>
            <div class="ai-pick-val">${pred.bttsPct >= 50 ? `Có (${pred.bttsPct}%)` : `Không (${100 - pred.bttsPct}%)`}</div>
          </div>
        </div>

        <!-- Top 5 Exact Scorelines -->
        <div>
          <div style="font-size:0.7rem;font-weight:700;text-transform:uppercase;color:var(--ink-muted);margin-bottom:5px">Top 5 tỷ số có xác suất cao nhất</div>
          <div class="score-chips">
            ${pred.topScores
              .map(
                (s, i) =>
                  `<span class="score-chip ${i === 0 ? "top" : ""}">${esc(s.score)} <span style="opacity:0.72">(${s.pct}%)</span></span>`
              )
              .join("")}
          </div>
        </div>

        <!-- Tactical Reasoning -->
        <ul class="ai-reasons">
          ${pred.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}
        </ul>

        <!-- Odds Footer -->
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px dashed var(--border-subtle);font-size:0.74rem;color:var(--ink-muted);flex-wrap:wrap">
          <span class="mono">Chấp ${esc(o.homeSpreadLabel)} (${esc(o.homeSpreadOdd)}) • T/X ${esc(o.overUnderLabel)} • 1X2: ${esc(o.homeMl)}/${esc(o.drawMl)}/${esc(o.awayMl)}</span>
          ${
            meta?.matchId
              ? `<button class="btn-detail" onclick="window.WH_APP.openMatchModal('${esc(meta.matchId)}', 'odds')">Bảng kèo chi tiết →</button>`
              : `<span class="brand-tag">${pred.usedXg ? "xG Dixon-Coles" : "Poisson + BXH"}</span>`
          }
        </div>
      </article>
    `;
  }

  function renderAiHubView({
    simLeague,
    simTeams,
    simHome,
    simAway,
    simPrediction,
    upcomingPredictions,
    leagueFilter,
    searchQuery,
  }) {
    const simLeagues = LEAGUES.filter(
      (l) => l.featured || l.key === "GER-Bundesliga" || l.key === "FRA-Ligue 1"
    );

    const simulatorHtml = `
      <section class="ai-simulator-card">
        <div>
          <h2 class="table-title">🤖 Giả Lập &amp; Dự Đoán Kết Quả Bằng AI (SoccerData Dixon-Coles xG)</h2>
          <p class="table-sub">
            Kết hợp dữ liệu thật mùa 2026/27: Expected Goals (xG/xGA), phân tách Sân nhà/Sân khách, phong độ 5 trận gần nhất và tỷ lệ nhà cái để tính ma trận xác suất tỷ số.
          </p>
        </div>

        <div class="ai-sim-controls">
          <div class="ai-field">
            <label for="sim-league">Giải đấu</label>
            <select id="sim-league" class="ai-select" onchange="window.WH_APP.setSimLeague(this.value)">
              ${simLeagues
                .map(
                  (l) =>
                    `<option value="${l.key}" ${simLeague === l.key ? "selected" : ""}>${l.flag} ${esc(l.name)}</option>`
                )
                .join("")}
            </select>
          </div>

          <div class="ai-field">
            <label for="sim-home">Đội chủ nhà (Sân nhà)</label>
            <select id="sim-home" class="ai-select" onchange="window.WH_APP.setSimHome(this.value)">
              ${simTeams
                .map(
                  (t) =>
                    `<option value="${esc(t.name)}" ${simHome === t.name ? "selected" : ""}>#${t.rank} ${esc(t.shortName)} (${t.pts}đ)</option>`
                )
                .join("")}
            </select>
          </div>

          <div class="ai-field">
            <label for="sim-away">Đội khách (Sân khách)</label>
            <select id="sim-away" class="ai-select" onchange="window.WH_APP.setSimAway(this.value)">
              ${simTeams
                .map(
                  (t) =>
                    `<option value="${esc(t.name)}" ${simAway === t.name ? "selected" : ""}>#${t.rank} ${esc(t.shortName)} (${t.pts}đ)</option>`
                )
                .join("")}
            </select>
          </div>

          <button class="btn-primary" style="height:37px" onclick="window.WH_APP.swapSimTeams()">
            ⇄ Đổi sân
          </button>
        </div>

        ${simPrediction ? renderAiPredictionCard(simPrediction, { leagueName: LEAGUE_MAP[simLeague]?.name, leagueFlag: LEAGUE_MAP[simLeague]?.flag }) : ""}
      </section>
    `;

    let list = upcomingPredictions || [];
    if (leagueFilter && leagueFilter !== "all") {
      list = list.filter((x) => x.match.leagueKey === leagueFilter);
    }
    const q = (searchQuery || "").trim().toLowerCase();
    if (q) {
      list = list.filter(
        (x) =>
          x.match.home.name.toLowerCase().includes(q) ||
          x.match.away.name.toLowerCase().includes(q) ||
          x.match.home.shortName.toLowerCase().includes(q) ||
          x.match.away.shortName.toLowerCase().includes(q)
      );
    }

    const upcomingSection = `
      <div>
        <div class="section-header">
          <div class="section-title-group">
            <span class="section-dot"></span>
            <h2 class="section-title">Dự Đoán AI Các Trận Sắp Diễn Ra</h2>
            <span class="count-badge">${list.length} trận</span>
          </div>
          <span style="font-size:0.74rem;color:var(--ink-muted)">Sắp xếp theo giải ưu tiên &amp; độ tin cậy AI</span>
        </div>

        ${
          list.length > 0
            ? `<div class="ai-cards-grid">
                 ${list
                   .map(({ match, pred }) =>
                     renderAiPredictionCard(pred, {
                       matchId: match.id,
                       leagueName: match.leagueName,
                       leagueFlag: match.leagueFlag,
                       dateIso: match.dateIso,
                       homeLogo: match.home.logo,
                       awayLogo: match.away.logo,
                     })
                   )
                   .join("")}
               </div>`
            : `<div class="state-card">
                 <div style="font-size:2rem">🤖</div>
                 <h3 class="state-title">Chưa có trận sắp đá cho bộ lọc này trong 3 ngày tới</h3>
                 <p class="state-desc">Bạn vẫn có thể dùng công cụ <strong>Giả lập AI</strong> ở ngay phía trên để dự đoán bất kỳ cặp đấu nào trong mùa giải!</p>
               </div>`
        }
      </div>
    `;

    return simulatorHtml + upcomingSection;
  }

  // =========================================================================
  // 3. STANDINGS VIEW
  // =========================================================================
  function renderStandingsView(standingsData, leagueMeta, searchQuery) {
    if (!standingsData || !standingsData.groups || standingsData.groups.length === 0) {
      return `
        <div class="state-card">
          <div style="font-size:2rem">📊</div>
          <h3 class="state-title">Chưa có bảng xếp hạng cho ${esc(leagueMeta.name)}</h3>
          <p class="state-desc">Giải đấu này có thể đang trong giai đoạn đấu cúp loại trực tiếp hoặc chưa khởi tranh mùa mới.</p>
        </div>
      `;
    }

    const allRows = standingsData.groups.flatMap((g) => g.rows);
    const leader = allRows[0];
    const bestAttack = [...allRows].sort((a, b) => b.gf - a.gf)[0];
    const bestDefense = [...allRows]
      .filter((r) => r.played > 0)
      .sort((a, b) => a.ga - b.ga)[0];
    const totalGames = allRows.reduce((s, r) => s + r.played, 0) / 2;
    const totalGoals = allRows.reduce((s, r) => s + r.gf, 0);
    const avgGoals = totalGames > 0 ? (totalGoals / totalGames).toFixed(2) : "—";

    const kpiHtml = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Đội dẫn đầu</div>
          <div class="kpi-value" style="font-size:1.1rem">${esc(leader?.shortName || "—")}</div>
          <div class="kpi-sub num">${leader ? `${leader.pts} điểm • ${leader.played} trận` : ""}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Hàng công mạnh nhất</div>
          <div class="kpi-value" style="font-size:1.1rem">${esc(bestAttack?.shortName || "—")}</div>
          <div class="kpi-sub num">${bestAttack ? `${bestAttack.gf} bàn thắng` : ""}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Hàng thủ chắc nhất</div>
          <div class="kpi-value" style="font-size:1.1rem">${esc(bestDefense?.shortName || "—")}</div>
          <div class="kpi-sub num">${bestDefense ? `Chỉ thủng ${bestDefense.ga} bàn` : ""}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Bàn thắng TB / Trận</div>
          <div class="kpi-value num">${avgGoals}</div>
          <div class="kpi-sub num">${Math.round(totalGames)} trận • ${totalGoals} bàn</div>
        </div>
      </div>
    `;

    const q = (searchQuery || "").trim().toLowerCase();

    const groupsHtml = standingsData.groups
      .map((group) => {
        const filteredRows = q
          ? group.rows.filter(
              (r) =>
                r.name.toLowerCase().includes(q) ||
                r.shortName.toLowerCase().includes(q) ||
                (q === "mu" && isManUnited(r.name))
            )
          : group.rows;

        const bodyRows = filteredRows
          .map((r) => {
            const gdStr = r.gd > 0 ? `+${r.gd}` : `${r.gd}`;
            const gdClass = r.gd > 0 ? "pos-val" : r.gd < 0 ? "neg-val" : "";
            const badgeStyle = r.zoneColor
              ? `background:${r.zoneColor};color:#fff;`
              : "";
            const muRow = isManUnited(r.name);
            return `
              <tr style="${muRow ? "background:var(--mu-bg)" : ""}">
                <td class="num">
                  <span class="rank-cell ${r.zoneColor ? "zone" : ""}" style="${badgeStyle}" title="${esc(r.zoneLabel)}">${r.rank}</span>
                </td>
                <td class="left">
                  <div class="team-cell">
                    ${teamLogoHtml(r.logo, r.shortName)}
                    <span class="team-cell-name ${muRow ? "mu-text" : ""}" title="${esc(r.name)}">${esc(r.shortName)}</span>
                  </div>
                </td>
                <td class="num">${r.played}</td>
                <td class="num">${r.win}</td>
                <td class="num">${r.draw}</td>
                <td class="num">${r.lose}</td>
                <td class="num">${r.gf}</td>
                <td class="num">${r.ga}</td>
                <td class="num ${gdClass}">${gdStr}</td>
                <td class="num pts-col">${r.pts}</td>
                <td class="num" style="color:var(--ink-muted)">${r.ppg}</td>
                <td>${formDotsHtml(r.form)}</td>
              </tr>
            `;
          })
          .join("");

        return `
          <div class="table-card" style="margin-bottom:14px">
            <div class="table-head-bar">
              <div>
                <h2 class="table-title">
                  <span>${leagueMeta.flag}</span>
                  <span>${esc(standingsData.groups.length > 1 ? `${leagueMeta.name} — ${group.name}` : `Bảng Xếp Hạng ${leagueMeta.name}`)}</span>
                  <span class="brand-tag">${esc(standingsData.seasonLabel)}</span>
                </h2>
                <p class="table-sub">Nguồn: ${esc(standingsData.source)}</p>
              </div>
              <button class="btn-secondary" onclick="window.WH_APP.jumpToLeagueStats('${esc(leagueMeta.key)}')">
                📈 Xem phân tích chuyên sâu →
              </button>
            </div>
            <div class="table-scroll">
              <table class="data-table sticky-team-table">
                <thead>
                  <tr>
                    <th style="width:44px">#</th>
                    <th class="left">CLB</th>
                    <th title="Số trận đã đá">Trận</th>
                    <th title="Thắng">T</th>
                    <th title="Hòa">H</th>
                    <th title="Thua">B</th>
                    <th title="Bàn thắng">BT</th>
                    <th title="Bàn thua">BB</th>
                    <th title="Hiệu số">HS</th>
                    <th title="Điểm số">Điểm</th>
                    <th title="Điểm trung bình mỗi trận">Đ/Trận</th>
                    <th>Phong độ</th>
                  </tr>
                </thead>
                <tbody>
                  ${bodyRows || `<tr><td colspan="12" style="padding:24px;color:var(--ink-muted)">Không tìm thấy CLB phù hợp</td></tr>`}
                </tbody>
              </table>
            </div>
            ${
              leagueMeta.zones && leagueMeta.zones.length > 0
                ? `<div class="legend-bar">
                    <div class="legend-items">
                      ${leagueMeta.zones
                        .map(
                          (z) =>
                            `<span class="legend-item"><span class="legend-swatch" style="background:${z.color}"></span>${esc(z.label)}</span>`
                        )
                        .join("")}
                    </div>
                    <span>T: Thắng • H: Hòa • B: Bại • HS: Hiệu số</span>
                  </div>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    return kpiHtml + groupsHtml;
  }

  // =========================================================================
  // 4. FULL LEAGUE ANALYTICS VIEW
  // =========================================================================
  function renderAnalyticsView({
    leagueMeta,
    analytics,
    leaders,
    subTab,
    sortField,
    sortDir,
    searchQuery,
  }) {
    if (!analytics) {
      return `
        <div class="state-card">
          <div style="font-size:2rem">📈</div>
          <h3 class="state-title">Không thể tải dữ liệu thống kê cho ${esc(leagueMeta.name)}</h3>
          <p class="state-desc">Vui lòng bấm <strong>Làm mới</strong> hoặc thử lại sau ít giây.</p>
        </div>
      `;
    }

    const s = analytics.summary;
    const kpiHtml = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Số trận đã đấu</div>
          <div class="kpi-value num">${s.played}</div>
          <div class="kpi-sub">Tổng ${s.totalGoals} bàn thắng</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Bàn thắng / Trận</div>
          <div class="kpi-value num">${s.goalsPerMatch}</div>
          <div class="kpi-sub">${s.xgPerMatch ? `xG TB: ${s.xgPerMatch}/trận` : "Hiệu suất toàn giải"}</div>
        </div>
        ${
          s.over25Pct !== null
            ? `<div class="kpi-card">
                <div class="kpi-label">Tỷ lệ Tài 2.5</div>
                <div class="kpi-value num">${s.over25Pct}%</div>
                <div class="kpi-sub">Trận có ≥ 3 bàn thắng</div>
              </div>`
            : ""
        }
        ${
          s.bttsPct !== null
            ? `<div class="kpi-card">
                <div class="kpi-label">Hai đội ghi bàn (BTTS)</div>
                <div class="kpi-value num">${s.bttsPct}%</div>
                <div class="kpi-sub">Cả 2 đội đều lập công</div>
              </div>`
            : ""
        }
        ${
          s.cornersPerMatch !== null
            ? `<div class="kpi-card">
                <div class="kpi-label">Phạt góc / Trận</div>
                <div class="kpi-value num">${s.cornersPerMatch}</div>
                <div class="kpi-sub">Thẻ phạt TB: ${s.cardsPerMatch}/trận</div>
              </div>`
            : ""
        }
      </div>
    `;

    const distHtml =
      s.homeWinPct !== null
        ? `
      <div class="dist-bar-wrap">
        <div class="dist-bar-head">
          <span>🏠 Chủ nhà thắng: <strong class="num">${s.homeWinPct}%</strong></span>
          <span>🤝 Hòa: <strong class="num">${s.drawPct}%</strong></span>
          <span>✈️ Đội khách thắng: <strong class="num">${s.awayWinPct}%</strong></span>
        </div>
        <div class="dist-bar">
          <div class="dist-seg home" style="width:${s.homeWinPct}%"></div>
          <div class="dist-seg draw" style="width:${s.drawPct}%"></div>
          <div class="dist-seg away" style="width:${s.awayWinPct}%"></div>
        </div>
      </div>
    `
        : "";

    const subTabsHtml = `
      <div class="toolbar-row">
        <div class="segmented">
          <button class="seg-btn ${subTab === "teams" ? "active" : ""}" onclick="window.WH_APP.setAnalyticsSubTab('teams')">
            📊 Thống kê đội bóng ${analytics.hasXg ? "& xG" : ""}
          </button>
          ${
            analytics.teams.some((t) => t.home)
              ? `<button class="seg-btn ${subTab === "splits" ? "active" : ""}" onclick="window.WH_APP.setAnalyticsSubTab('splits')">
                  🏠 Sân nhà / Sân khách
                </button>`
              : ""
          }
          ${
            analytics.matches.length > 0
              ? `<button class="seg-btn ${subTab === "history" ? "active" : ""}" onclick="window.WH_APP.setAnalyticsSubTab('history')">
                  📜 Lịch sử &amp; Kèo (${analytics.matches.length})
                </button>`
              : ""
          }
          ${
            leagueMeta.hasLeaders
              ? `<button class="seg-btn ${subTab === "leaders" ? "active" : ""}" onclick="window.WH_APP.setAnalyticsSubTab('leaders')">
                  👟 Vua phá lưới &amp; Kiến tạo
                </button>`
              : ""
          }
        </div>
        <span style="font-size:0.76rem;color:var(--ink-muted)">Nguồn: <strong>${esc(analytics.source)}</strong></span>
      </div>
    `;

    let bodyHtml = "";
    const q = (searchQuery || "").trim().toLowerCase();

    if (subTab === "teams") {
      let teams = [...analytics.teams];
      if (q) {
        teams = teams.filter(
          (t) =>
            t.team.toLowerCase().includes(q) ||
            t.shortName.toLowerCase().includes(q) ||
            (q === "mu" && isManUnited(t.team))
        );
      }
      teams.sort((a, b) => {
        const av = a[sortField] ?? 0;
        const bv = b[sortField] ?? 0;
        if (typeof av === "string") {
          return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
        }
        return sortDir === "asc" ? av - bv : bv - av;
      });

      const thSort = (field, label, title = "") => {
        const isSorted = sortField === field;
        const arrow = isSorted ? (sortDir === "desc" ? " ↓" : " ↑") : "";
        return `<th class="sortable ${isSorted ? "sorted" : ""}" title="${esc(title)}" onclick="window.WH_APP.sortAnalytics('${field}')">${label}${arrow}</th>`;
      };

      if (analytics.hasAdvancedStats) {
        bodyHtml = `
          <div class="table-card">
            <div class="table-head-bar">
              <div>
                <h3 class="table-title">${leagueMeta.flag} Phân Tích Toàn Diện CLB — ${esc(leagueMeta.name)}</h3>
                <p class="table-sub">Bấm vào tiêu đề cột bất kỳ để sắp xếp • Dữ liệu Expected Goals (xG), Sút, Phạt góc, Tài Xỉu &amp; Thẻ phạt</p>
              </div>
            </div>
            <div class="table-scroll">
              <table class="data-table sticky-team-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th class="left">CLB</th>
                    ${thSort("mp", "Trận")}
                    ${thSort("pts", "Điểm")}
                    ${thSort("gf", "BT", "Bàn thắng")}
                    ${thSort("ga", "BB", "Bàn thua")}
                    ${analytics.hasXg ? thSort("xg", "xG", "Bàn thắng kỳ vọng (Expected Goals)") : ""}
                    ${analytics.hasXg ? thSort("xga", "xGA", "Bàn thua kỳ vọng") : ""}
                    ${analytics.hasXg ? thSort("xgd", "xGD", "Hiệu số xG") : ""}
                    ${analytics.hasXg ? thSort("xgDiff", "BT−xG", "Hiệu suất dứt điểm so với kỳ vọng") : ""}
                    ${analytics.hasUnderstat ? thSort("xpts", "xPTS", "Điểm kỳ vọng từ Understat") : ""}
                    ${analytics.hasUnderstat ? thSort("ppda", "PPDA", "Cường độ pressing (Understat)") : ""}
                    ${analytics.hasElo ? thSort("elo", "Elo", "Điểm sức mạnh ClubElo") : ""}
                    ${thSort("shotsPg", "Sút/T", "Cú sút trung bình mỗi trận")}
                    ${thSort("sotPct", "Trúng%", "Tỷ lệ sút trúng đích")}
                    ${thSort("cornersPg", "Góc/T", "Phạt góc trung bình mỗi trận")}
                    ${thSort("over25Pct", "Tài 2.5", "Tỷ lệ trận ≥ 3 bàn")}
                    ${thSort("bttsPct", "BTTS", "Tỷ lệ cả 2 đội ghi bàn")}
                    ${thSort("csPct", "Sạch lưới", "Tỷ lệ giữ sạch lưới")}
                    ${thSort("yellows", "Thẻ V/Đ", "Thẻ vàng / Thẻ đỏ")}
                  </tr>
                </thead>
                <tbody>
                  ${teams
                    .map((t, idx) => {
                      const xgdClass = t.xgd > 0 ? "pos-val" : t.xgd < 0 ? "neg-val" : "";
                      const diffClass = t.xgDiff > 0 ? "pos-val" : t.xgDiff < 0 ? "neg-val" : "";
                      return `
                        <tr>
                          <td class="num" style="color:var(--ink-muted)">${idx + 1}</td>
                          <td class="left"><span class="team-cell-name">${esc(t.shortName)}</span></td>
                          <td class="num">${t.mp}</td>
                          <td class="num pts-col">${t.pts}</td>
                          <td class="num">${t.gf}</td>
                          <td class="num">${t.ga}</td>
                          ${analytics.hasXg ? `<td class="num" style="font-weight:700">${t.xg.toFixed(2)}</td>` : ""}
                          ${analytics.hasXg ? `<td class="num">${t.xga.toFixed(2)}</td>` : ""}
                          ${analytics.hasXg ? `<td class="num ${xgdClass}">${t.xgd > 0 ? "+" : ""}${t.xgd.toFixed(2)}</td>` : ""}
                          ${analytics.hasXg ? `<td class="num ${diffClass}">${t.xgDiff > 0 ? "+" : ""}${t.xgDiff.toFixed(2)}</td>` : ""}
                          ${analytics.hasUnderstat ? `<td class="num">${t.xpts ?? "—"}</td>` : ""}
                          ${analytics.hasUnderstat ? `<td class="num">${t.ppda ?? "—"}</td>` : ""}
                          ${analytics.hasElo ? `<td class="num" style="font-weight:700;color:var(--ucl)">${t.elo ?? "—"}</td>` : ""}
                          <td class="num">${t.shotsPg}</td>
                          <td class="num">${t.sotPct}%</td>
                          <td class="num">${t.cornersPg}</td>
                          <td class="num">${t.over25Pct}%</td>
                          <td class="num">${t.bttsPct}%</td>
                          <td class="num">${t.csPct}%</td>
                          <td class="num">${t.yellows} / <span style="color:var(--loss);font-weight:700">${t.reds}</span></td>
                        </tr>
                      `;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>
        `;
      } else {
        const hasMatchDerived = teams.some((t) => t.over25Pct !== undefined);
        bodyHtml = `
          <div class="table-card">
            <div class="table-head-bar">
              <div>
                <h3 class="table-title">${leagueMeta.flag} Hiệu Suất Đội Bóng — ${esc(leagueMeta.name)}</h3>
                <p class="table-sub">Bấm vào tiêu đề cột để sắp xếp theo hiệu suất tấn công, phòng ngự &amp; phong độ</p>
              </div>
            </div>
            <div class="table-scroll">
              <table class="data-table sticky-team-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th class="left">CLB</th>
                    ${thSort("mp", "Trận")}
                    ${thSort("pts", "Điểm")}
                    ${thSort("ppg", "Đ/Trận")}
                    ${thSort("gf", "BT")}
                    ${thSort("ga", "BB")}
                    ${thSort("gd", "HS")}
                    ${thSort("gfPg", "BT/Trận")}
                    ${thSort("gaPg", "BB/Trận")}
                    ${hasMatchDerived ? thSort("over25Pct", "Tài 2.5") : ""}
                    ${hasMatchDerived ? thSort("bttsPct", "BTTS") : ""}
                    ${hasMatchDerived ? thSort("csPct", "Sạch lưới") : ""}
                    <th>Phong độ</th>
                  </tr>
                </thead>
                <tbody>
                  ${teams
                    .map(
                      (t, idx) => `
                    <tr>
                      <td class="num" style="color:var(--ink-muted)">${idx + 1}</td>
                      <td class="left"><span class="team-cell-name">${esc(t.shortName)}</span></td>
                      <td class="num">${t.mp}</td>
                      <td class="num pts-col">${t.pts}</td>
                      <td class="num">${t.ppg}</td>
                      <td class="num">${t.gf}</td>
                      <td class="num">${t.ga}</td>
                      <td class="num ${t.gd > 0 ? "pos-val" : t.gd < 0 ? "neg-val" : ""}">${t.gd > 0 ? "+" : ""}${t.gd}</td>
                      <td class="num">${t.gfPg}</td>
                      <td class="num">${t.gaPg}</td>
                      ${hasMatchDerived ? `<td class="num">${t.over25Pct}%</td>` : ""}
                      ${hasMatchDerived ? `<td class="num">${t.bttsPct}%</td>` : ""}
                      ${hasMatchDerived ? `<td class="num">${t.csPct}%</td>` : ""}
                      <td>${formDotsHtml(t.recentForm)}</td>
                    </tr>
                  `
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>
        `;
      }
    } else if (subTab === "splits") {
      const teams = [...analytics.teams].filter((t) =>
        !q
          ? true
          : t.team.toLowerCase().includes(q) || t.shortName.toLowerCase().includes(q)
      );
      bodyHtml = `
        <div class="table-card">
          <div class="table-head-bar">
            <div>
              <h3 class="table-title">🏠 Thành Tích Sân Nhà vs ✈️ Sân Khách — ${esc(leagueMeta.name)}</h3>
              <p class="table-sub">Phân tách phong độ sân nhà và sân khách của từng CLB trong mùa giải</p>
            </div>
          </div>
          <div class="table-scroll">
            <table class="data-table sticky-team-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th class="left">CLB</th>
                  <th>Sân nhà (Trận)</th>
                  <th>T-H-B (Nhà)</th>
                  <th>BT:BB (Nhà)</th>
                  <th>Điểm (Nhà)</th>
                  <th>Sân khách (Trận)</th>
                  <th>T-H-B (Khách)</th>
                  <th>BT:BB (Khách)</th>
                  <th>Điểm (Khách)</th>
                </tr>
              </thead>
              <tbody>
                ${teams
                  .map(
                    (t, idx) => `
                  <tr>
                    <td class="num" style="color:var(--ink-muted)">${idx + 1}</td>
                    <td class="left"><span class="team-cell-name">${esc(t.shortName)}</span></td>
                    <td class="num">${t.home.mp}</td>
                    <td class="num">${t.home.w}-${t.home.d}-${t.home.l}</td>
                    <td class="num">${t.home.gf}:${t.home.ga}</td>
                    <td class="num pts-col">${t.home.pts}</td>
                    <td class="num">${t.away.mp}</td>
                    <td class="num">${t.away.w}-${t.away.d}-${t.away.l}</td>
                    <td class="num">${t.away.gf}:${t.away.ga}</td>
                    <td class="num" style="font-weight:800;color:var(--ucl)">${t.away.pts}</td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (subTab === "history") {
      let list = analytics.matches;
      if (q) {
        list = list.filter(
          (m) =>
            m.homeTeam.toLowerCase().includes(q) ||
            m.awayTeam.toLowerCase().includes(q) ||
            getShortClubName(m.homeTeam).toLowerCase().includes(q) ||
            getShortClubName(m.awayTeam).toLowerCase().includes(q)
        );
      }
      const shown = list.slice(0, 60);
      bodyHtml = `
        <div class="table-card">
          <div class="table-head-bar">
            <div>
              <h3 class="table-title">📜 Lịch Sử Trận Đấu &amp; Kèo Thống Kê — ${esc(leagueMeta.name)}</h3>
              <p class="table-sub">Hiển thị ${shown.length} / ${list.length} trận gần nhất (từ Football-Data.co.uk / V.League Archive)</p>
            </div>
          </div>
          <div class="table-scroll">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Ngày</th>
                  <th class="left">Trận đấu</th>
                  <th>Tỷ số (HT)</th>
                  ${analytics.hasXg ? "<th>xG</th>" : ""}
                  ${analytics.hasAdvancedStats ? "<th>Sút (Trúng)</th><th>Góc</th><th>Thẻ</th><th>1X2 (B365)</th><th>T/X 2.5</th><th>Chấp</th>" : "<th>Vòng</th>"}
                </tr>
              </thead>
              <tbody>
                ${shown
                  .map((m) => {
                    const ht = m.hthg !== null ? ` (${m.hthg}-${m.htag})` : "";
                    return `
                    <tr>
                      <td class="num" style="color:var(--ink-muted)">${esc(m.date)}</td>
                      <td class="left">
                        <strong style="color:var(--ink-primary)">${esc(getShortClubName(m.homeTeam))}</strong>
                        <span style="color:var(--ink-faint)"> vs </span>
                        <strong style="color:var(--ink-primary)">${esc(getShortClubName(m.awayTeam))}</strong>
                      </td>
                      <td class="num" style="font-weight:800;color:var(--accent-strong)">${m.fthg} - ${m.ftag}<span style="font-weight:500;color:var(--ink-faint);font-size:0.74rem">${ht}</span></td>
                      ${analytics.hasXg ? `<td class="num">${m.hxg.toFixed(2)} - ${m.axg.toFixed(2)}</td>` : ""}
                      ${
                        analytics.hasAdvancedStats
                          ? `<td class="num">${m.hs}(${m.hst}) - ${m.as}(${m.ast})</td>
                             <td class="num">${m.hc} - ${m.ac}</td>
                             <td class="num">${m.hy + m.hr} - ${m.ay + m.ar}</td>
                             <td class="mono" style="font-size:0.76rem">${esc(m.b365h || "-")} / ${esc(m.b365d || "-")} / ${esc(m.b365a || "-")}</td>
                             <td class="mono" style="font-size:0.76rem">${esc(m.b365o25 || "-")} / ${esc(m.b365u25 || "-")}</td>
                             <td class="mono" style="font-size:0.76rem">${esc(m.ahh || "-")}</td>`
                          : `<td class="num">${esc(m.round || "—")}</td>`
                      }
                    </tr>
                  `;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (subTab === "leaders") {
      if (!leaders) {
        bodyHtml = `
          <div class="state-card">
            <div class="spinner"></div>
            <h3 class="state-title">Đang tải danh sách Vua phá lưới &amp; Kiến tạo...</h3>
            <p class="state-desc">Đang đồng bộ từ ESPN Core API (soccerdata)</p>
          </div>
        `;
      } else {
        const cards = [
          { key: "goalsLeaders", title: "⚽ Vua Phá Lưới (Bàn thắng)" },
          { key: "assistsLeaders", title: "🎯 Vua Kiến Tạo (Assists)" },
          { key: "shotsOnTarget", title: "🔥 Sút Trúng Đích Nhiều Nhất" },
          { key: "yellowCards", title: "🟨 Nhận Nhiều Thẻ Vàng Nhất" },
        ];
        bodyHtml = `
          <div class="leaders-grid">
            ${cards
              .map((c) => {
                const items = leaders[c.key] || [];
                if (items.length === 0) return "";
                return `
                  <div class="table-card">
                    <div class="table-head-bar">
                      <h3 class="table-title" style="font-size:0.95rem">${c.title}</h3>
                    </div>
                    <div>
                      ${items
                        .map(
                          (p) => `
                        <div class="leader-row">
                          <div class="leader-left">
                            <span class="leader-rank ${p.rank === 1 ? "top1" : ""}">${p.rank}</span>
                            <div style="min-width:0">
                              <div class="leader-name">${esc(p.player)}</div>
                              <div class="leader-club">
                                ${p.teamLogo ? `<img src="${esc(p.teamLogo)}" alt="${esc(p.team)}" onerror="this.style.display='none'" />` : ""}
                                <span>${esc(p.team)}</span>
                                <span style="color:var(--ink-faint)">• ${esc(p.summary)}</span>
                              </div>
                            </div>
                          </div>
                          <span class="leader-val">${p.value}</span>
                        </div>
                      `
                        )
                        .join("")}
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        `;
      }
    }

    return kpiHtml + distHtml + subTabsHtml + bodyHtml;
  }

  // =========================================================================
  // 5. MULTI-LEAGUE OVERVIEW HUB
  // =========================================================================
  function renderOverviewHub(items) {
    if (!items || items.length === 0) {
      return `<div class="state-card"><div class="spinner"></div><h3 class="state-title">Đang tổng hợp dữ liệu đa giải đấu...</h3></div>`;
    }

    const cardsHtml = `
      <div class="overview-grid">
        ${items
          .map(({ meta, analytics, topTeam, secondTeam }) => {
            const s = analytics?.summary || {};
            return `
              <article class="league-summary-card">
                <div class="lsc-head">
                  <div class="league-title-wrap">
                    ${
                      meta.logo
                        ? `<img class="league-crest" src="${esc(meta.logo)}" alt="${esc(meta.name)}" onerror="this.style.display='none'" />`
                        : `<span style="font-size:1.25rem">${meta.flag}</span>`
                    }
                    <div>
                      <div class="league-name">${esc(meta.name)}</div>
                      <div style="font-size:0.74rem;color:var(--ink-muted)">${esc(meta.country)} ${meta.featured ? "• Giải ưu tiên" : ""}</div>
                    </div>
                  </div>
                  ${meta.featured ? `<span class="brand-tag">Ưu tiên</span>` : ""}
                </div>

                ${
                  topTeam
                    ? `<div class="lsc-leader">
                        <div class="team-cell" style="min-width:0">
                          <span style="font-weight:800;color:var(--accent)">#1</span>
                          ${teamLogoHtml(topTeam.logo, topTeam.shortName)}
                          <div style="min-width:0">
                            <div class="team-cell-name" style="font-size:0.86rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(topTeam.shortName)}</div>
                            ${secondTeam ? `<div style="font-size:0.72rem;color:var(--ink-muted)">#2 ${esc(secondTeam.shortName)} (${secondTeam.pts}đ)</div>` : ""}
                          </div>
                        </div>
                        <div class="mono" style="font-weight:800;font-size:1.05rem;color:var(--accent-strong)">${topTeam.pts}đ</div>
                      </div>`
                    : ""
                }

                <div class="lsc-metrics">
                  <div class="lsc-metric">
                    <div class="lsc-metric-val">${s.goalsPerMatch ?? "—"}</div>
                    <div class="lsc-metric-lbl">Bàn / Trận</div>
                  </div>
                  <div class="lsc-metric">
                    <div class="lsc-metric-val">${s.over25Pct !== null && s.over25Pct !== undefined ? `${s.over25Pct}%` : "—"}</div>
                    <div class="lsc-metric-lbl">Tài 2.5</div>
                  </div>
                  <div class="lsc-metric">
                    <div class="lsc-metric-val">${s.bttsPct !== null && s.bttsPct !== undefined ? `${s.bttsPct}%` : "—"}</div>
                    <div class="lsc-metric-lbl">BTTS</div>
                  </div>
                </div>

                <div class="lsc-actions">
                  <button class="btn-secondary" onclick="window.WH_APP.jumpToStandings('${esc(meta.key)}')">📊 BXH</button>
                  <button class="btn-primary" onclick="window.WH_APP.jumpToLeagueStats('${esc(meta.key)}')">📈 Thống kê</button>
                </div>
              </article>
            `;
          })
          .join("")}
      </div>
    `;

    const withGoals = items
      .filter((x) => x.analytics?.summary?.goalsPerMatch > 0)
      .sort((a, b) => b.analytics.summary.goalsPerMatch - a.analytics.summary.goalsPerMatch);
    const maxGoals = Math.max(...withGoals.map((x) => x.analytics.summary.goalsPerMatch), 3.5);

    const compareCard = `
      <div class="table-card">
        <div class="table-head-bar">
          <div>
            <h3 class="table-title">⚖️ So Sánh Hiệu Suất Ghi Bàn &amp; Tỷ Lệ Tài 2.5 Giữa Các Giải</h3>
            <p class="table-sub">Tổng hợp trực tiếp từ dữ liệu mùa 2026/27 (Ngoại Hạng Anh, Cúp C1, La Liga, Serie A, V.League 1, Bundesliga, Ligue 1)</p>
          </div>
        </div>
        <div class="bar-compare-list">
          ${withGoals
            .map(({ meta, analytics }) => {
              const g = analytics.summary.goalsPerMatch;
              const pct = Math.min(100, Math.round((g / maxGoals) * 100));
              return `
                <div class="bar-compare-row">
                  <div style="font-weight:700;color:var(--ink-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                    ${meta.flag} ${esc(meta.name)}
                  </div>
                  <div class="bar-track">
                    <div class="bar-fill" style="width:${pct}%"></div>
                  </div>
                  <div class="mono" style="text-align:right;font-weight:800;color:var(--accent-strong)">
                    ${g} <span style="font-size:0.7rem;font-weight:500;color:var(--ink-muted)">bàn</span>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `;

    const sources = window.WH_CONFIG.SOCCERDATA_SOURCES || [];
    const health = window.SoccerData?.SOURCE_HEALTH || {};
    const sourcesCard = `
      <div class="table-card">
        <div class="table-head-bar">
          <div>
            <h3 class="table-title">🔌 Hệ Sinh Thái 8 Nguồn API chuẩn probberechts/soccerdata</h3>
            <p class="table-sub">Đã loại bỏ hoàn toàn các API cũ — toàn bộ dữ liệu đi qua các adapter chính thức của soccerdata</p>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;padding:14px 16px">
          ${sources
            .map((src) => {
              const st = health[src.key];
              const badge =
                st === "ok"
                  ? `<span class="conf-badge high">Hoạt động</span>`
                  : st === "error"
                    ? `<span class="conf-badge medium">Bảo trì / Giới hạn</span>`
                    : `<span class="conf-badge low">Sẵn sàng</span>`;
              return `
                <div style="padding:10px 12px;border:1px solid var(--border-subtle);border-radius:10px;background:var(--bg-subtle)">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px">
                    <strong style="font-size:0.86rem;color:var(--ink-primary)">${esc(src.name)}</strong>
                    ${badge}
                  </div>
                  <div style="font-size:0.74rem;color:var(--ink-muted);line-height:1.4">${esc(src.desc)}</div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `;

    return cardsHtml + compareCard + sourcesCard;
  }

  // =========================================================================
  // 6. MATCH CENTER MODAL CONTENT (AI + ODDS/HANDICAP + STATS + TIMELINE + LINEUPS)
  // =========================================================================
  function renderMatchModalBody(match, detail, pred, activeTab) {
    if (activeTab === "ai") {
      if (!pred) {
        return `<p style="text-align:center;color:var(--ink-muted);padding:24px 0">Đang tính toán mô hình dự đoán AI...</p>`;
      }
      return renderAiPredictionCard(pred, {
        leagueName: match.leagueName,
        leagueFlag: match.leagueFlag,
        dateIso: match.dateIso,
        homeLogo: match.home.logo,
        awayLogo: match.away.logo,
      });
    }

    if (activeTab === "odds") {
      const o = pred?.displayOdds;
      if (!o) {
        return `<p style="text-align:center;color:var(--ink-muted);padding:24px 0">Chưa có dữ liệu tỷ lệ kèo cho trận đấu này.</p>`;
      }
      const ahRows = (o.altAhLines || [])
        .map((line) => {
          const isMain = Math.abs(line.line - o.homeSpread) < 0.01;
          return `
            <tr style="${isMain ? "background:var(--accent-soft);font-weight:700" : ""}">
              <td class="mono">${esc(line.homeLabel)} ${isMain ? `<span class="brand-tag" style="margin-left:4px">Chính</span>` : ""}</td>
              <td class="mono" style="color:var(--accent-strong);font-weight:800">${esc(line.homeOdd)} <span style="font-weight:500;color:var(--ink-muted)">(${line.homeProb}%)</span></td>
              <td class="mono">${esc(line.awayLabel)}</td>
              <td class="mono" style="color:var(--ucl);font-weight:800">${esc(line.awayOdd)} <span style="font-weight:500;color:var(--ink-muted)">(${line.awayProb}%)</span></td>
            </tr>
          `;
        })
        .join("");

      const ouRows = (o.ouTable || [])
        .filter((r) => [1.5, 2.0, 2.25, 2.5, 2.75, 3.0, 3.5].includes(r.line))
        .map((r) => {
          const isMain = Math.abs(r.line - o.overUnder) < 0.01;
          return `
            <tr style="${isMain ? "background:var(--accent-soft);font-weight:700" : ""}">
              <td class="mono">Tài / Xỉu ${esc(r.label)} ${isMain ? `<span class="brand-tag" style="margin-left:4px">Chính</span>` : ""}</td>
              <td class="mono" style="color:var(--accent-strong);font-weight:800">${esc(r.overOdd)} <span style="font-weight:500;color:var(--ink-muted)">(${r.overProb}%)</span></td>
              <td class="mono" style="color:var(--ucl);font-weight:800">${esc(r.underOdd)} <span style="font-weight:500;color:var(--ink-muted)">(${r.underProb}%)</span></td>
            </tr>
          `;
        })
        .join("");

      return `
        <div style="display:flex;flex-direction:column;gap:14px">
          <div class="kpi-grid">
            <div class="kpi-card">
              <div class="kpi-label">Nguồn kèo</div>
              <div class="kpi-value" style="font-size:1rem">${esc(o.provider)}</div>
              <div class="kpi-sub">${o.isLiveBookmaker ? "Kèo trực tiếp nhà cái" : "Kèo tham chiếu mô hình AI"}</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Kèo Châu Á chính</div>
              <div class="kpi-value num">${esc(o.homeSpreadLabel)}</div>
              <div class="kpi-sub mono">Chủ ${esc(o.homeSpreadOdd)} • Khách ${esc(o.awaySpreadOdd)}</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Tài / Xỉu chính</div>
              <div class="kpi-value num">${esc(o.overUnderLabel)}</div>
              <div class="kpi-sub mono">Tài ${esc(o.overOdd)} • Xỉu ${esc(o.underOdd)}</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Kèo Chính 1X2</div>
              <div class="kpi-value num" style="font-size:1rem">${esc(o.homeMl)} / ${esc(o.drawMl)} / ${esc(o.awayMl)}</div>
              <div class="kpi-sub">Chủ / Hòa / Khách</div>
            </div>
          </div>

          <div class="table-card">
            <div class="table-head-bar">
              <h4 class="table-title" style="font-size:0.9rem">Các Mốc Kèo Châu Á (Asian Handicap) &amp; Xác Suất AI</h4>
            </div>
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Chấp (${esc(match.home.shortName)})</th>
                    <th>Tỷ lệ Chủ (XS AI)</th>
                    <th>Chấp (${esc(match.away.shortName)})</th>
                    <th>Tỷ lệ Khách (XS AI)</th>
                  </tr>
                </thead>
                <tbody>${ahRows}</tbody>
              </table>
            </div>
          </div>

          <div class="table-card">
            <div class="table-head-bar">
              <h4 class="table-title" style="font-size:0.9rem">Các Mốc Tài / Xỉu (Over / Under) &amp; Xác Suất AI</h4>
            </div>
            <div class="table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Mốc bàn thắng</th>
                    <th>Cửa Tài (XS AI)</th>
                    <th>Cửa Xỉu (XS AI)</th>
                  </tr>
                </thead>
                <tbody>${ouRows}</tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    if (!detail) {
      return `<div class="state-card" style="border:none;padding:28px"><div class="spinner"></div><p class="state-desc">Đang tải dữ liệu Matchsheet &amp; Đội hình...</p></div>`;
    }

    if (activeTab === "stats") {
      if (!detail.stats || detail.stats.length === 0) {
        return `<p style="text-align:center;color:var(--ink-muted);padding:24px 0">Chưa có thông số boxscore chi tiết cho trận đấu này (trận chưa bắt đầu hoặc giải chưa cung cấp boxscore). Chuyển sang tab <strong>🤖 Dự đoán AI</strong> hoặc <strong>💹 Tỷ lệ kèo</strong> để xem phân tích trước trận!</p>`;
      }
      return detail.stats
        .map((st) => {
          const total = st.homeNum + st.awayNum || 1;
          const hPct = Math.round((st.homeNum / total) * 100);
          const aPct = Math.round((st.awayNum / total) * 100);
          return `
            <div class="stat-comp-row">
              <div class="stat-comp-top">
                <span class="stat-comp-val">${esc(st.home)}</span>
                <span class="stat-comp-label">${esc(st.label)}</span>
                <span class="stat-comp-val">${esc(st.away)}</span>
              </div>
              <div class="stat-comp-bars">
                <div class="stat-bar-half home"><div class="fill-home" style="width:${hPct}%"></div></div>
                <div class="stat-bar-half"><div class="fill-away" style="width:${aPct}%"></div></div>
              </div>
            </div>
          `;
        })
        .join("");
    }

    if (activeTab === "timeline") {
      const list = detail.timeline || [];
      if (list.length === 0) {
        return `<p style="text-align:center;color:var(--ink-muted);padding:24px 0">Chưa có diễn biến sự kiện nào được ghi nhận.</p>`;
      }
      return `
        <div class="timeline-list">
          ${list
            .map((ev) => {
              const icon = ev.scoringPlay
                ? "⚽"
                : ev.isRed
                  ? "🟥"
                  : ev.isYellow
                    ? "🟨"
                    : ev.isSub
                      ? "🔄"
                      : "•";
              return `
                <div class="timeline-item">
                  <span class="timeline-min">${esc(ev.clock || "-")}</span>
                  <span>${icon}</span>
                  <div style="flex:1">
                    <div style="font-weight:700;color:var(--ink-primary)">${esc(ev.text || ev.player)}</div>
                    ${ev.teamName ? `<div style="font-size:0.74rem;color:var(--ink-muted)">${esc(ev.teamName)}</div>` : ""}
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      `;
    }

    if (activeTab === "lineups") {
      const rosters = detail.rosters || [];
      if (rosters.length === 0 || rosters.every((r) => r.starters.length === 0)) {
        return `<p style="text-align:center;color:var(--ink-muted);padding:24px 0">Đội hình ra sân sẽ hiển thị khoảng 60 phút trước giờ bóng lăn.</p>`;
      }
      return `
        <div class="lineup-grid">
          ${rosters
            .map(
              (r) => `
            <div>
              <h4 class="lineup-col-title">
                <span>${esc(getShortClubName(r.teamName))}</span>
                ${r.formation ? `<span class="brand-tag">${esc(r.formation)}</span>` : ""}
              </h4>
              <div style="margin-bottom:12px">
                ${r.starters
                  .map(
                    (p) => `
                  <div class="player-item">
                    <span class="player-jersey">${esc(p.jersey || "-")}</span>
                    <span style="flex:1;font-weight:600">${esc(p.name)}</span>
                    ${p.subbedOut ? `<span title="Rời sân">🔻</span>` : ""}
                    <span class="player-pos">${esc(p.position)}</span>
                  </div>
                `
                  )
                  .join("")}
              </div>
              ${
                r.subs.length > 0
                  ? `<div style="font-size:0.74rem;font-weight:700;color:var(--ink-muted);margin:8px 0 4px;text-transform:uppercase">Dự bị</div>
                     ${r.subs
                       .map(
                         (p) => `
                       <div class="player-item" style="color:var(--ink-muted)">
                         <span class="player-jersey">${esc(p.jersey || "-")}</span>
                         <span style="flex:1">${esc(p.name)}</span>
                         ${p.subbedIn ? `<span title="Vào sân">🔼</span>` : ""}
                         <span class="player-pos">${esc(p.position)}</span>
                       </div>
                     `
                       )
                       .join("")}`
                  : ""
              }
            </div>
          `
            )
            .join("")}
        </div>
      `;
    }

    return "";
  }

  return {
    esc,
    formatVnTime,
    teamLogoHtml,
    renderMatchesView,
    renderAiHubView,
    renderStandingsView,
    renderAnalyticsView,
    renderOverviewHub,
    renderMatchModalBody,
  };
})();
