/**
 * UI Renderers for WILLIAM HIEU SoccerData Platform.
 */
window.WH_RENDER = (() => {
  const { LEAGUE_MAP, getShortClubName, isManUnited } = window.WH_CONFIG;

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
      return { time, date, full: `${time} • ${date}` };
    } catch (_) {
      return { time: "--:--", date: "--/--", full: "--:--" };
    }
  }

  function teamLogoHtml(logo, name) {
    const initials = (name || "FC")
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    if (!logo) {
      return `<div class="team-logo-fallback">${esc(initials)}</div>`;
    }
    return `<img class="team-logo" src="${esc(logo)}" alt="${esc(name)}" loading="lazy" onerror="this.outerHTML='<div class=\\'team-logo-fallback\\'>${esc(initials)}</div>'" />`;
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
  // 1. MATCHES VIEW
  // =========================================================================
  function renderMatchRow(match) {
    const { time, date } = formatVnTime(match.dateIso);
    const homeIsMu = isManUnited(match.home.name);
    const awayIsMu = isManUnited(match.away.name);
    const isMu = homeIsMu || awayIsMu;

    const hasScore = match.home.score !== null && match.away.score !== null;
    const homeWin = hasScore && match.home.score > match.away.score;
    const awayWin = hasScore && match.away.score > match.home.score;

    let statusBadge = `<span class="mono" style="font-weight:700;color:var(--ink-secondary)">${esc(time)}</span> <span>${esc(date)}</span>`;
    if (match.isLive) {
      statusBadge = `<span class="badge-live">LIVE ${esc(match.clock || match.statusShort)}</span>`;
    } else if (match.isFinished) {
      statusBadge = `<span class="badge-ft">${esc(match.statusShort || "FT")}</span> <span>${esc(time)} • ${esc(date)}</span>`;
    }

    let scoreHtml = "";
    if (match.isLive) {
      scoreHtml = `<span class="score-pill live">${match.home.score ?? 0} - ${match.away.score ?? 0}</span>`;
    } else if (match.isFinished && hasScore) {
      scoreHtml = `<span class="score-pill finished">${match.home.score} - ${match.away.score}</span>`;
    } else {
      scoreHtml = `<span class="score-pill upcoming">${esc(time)}</span>`;
    }

    // Inline goals / red cards summary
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

    // Inline odds badges
    let oddsHtml = "";
    if (match.odds) {
      const chips = [];
      if (match.odds.spread !== null) {
        const sp = match.odds.spread > 0 ? `+${match.odds.spread}` : `${match.odds.spread}`;
        chips.push(`<span class="odd-tag" title="Kèo chấp">Chấp ${esc(sp)}</span>`);
      }
      if (match.odds.overUnder !== null) {
        chips.push(`<span class="odd-tag" title="Tài Xỉu">T/X ${esc(match.odds.overUnder)}</span>`);
      }
      if (match.odds.homeMl && match.odds.awayMl) {
        chips.push(
          `<span class="odd-tag" title="1X2 (${esc(match.odds.provider)})">1X2: ${esc(match.odds.homeMl)} / ${esc(match.odds.drawMl || "-")} / ${esc(match.odds.awayMl)}</span>`
        );
      }
      if (chips.length > 0) {
        oddsHtml = `<div class="odds-inline">${chips.join("")}</div>`;
      }
    }

    return `
      <article class="match-row ${isMu ? "is-mu" : ""}" data-match-id="${esc(match.id)}">
        <div class="match-top">
          <div class="match-top-left">
            ${statusBadge}
            ${match.round ? `<span style="color:var(--ink-faint)">• ${esc(match.round)}</span>` : ""}
            ${isMu ? `<span class="badge-mu">🔴 MAN UTD</span>` : ""}
          </div>
          <span style="font-size:0.72rem;color:var(--ink-faint)">${match.source === "livescore" ? "V.League Live" : "ESPN Matchsheet"}</span>
        </div>

        <div class="match-body">
          <div class="team-side home">
            <div style="min-width:0">
              <div class="team-name ${homeWin ? "winner" : ""} ${homeIsMu ? "mu-text" : ""}" title="${esc(match.home.name)}">
                ${esc(match.home.shortName)}
              </div>
              ${match.home.form ? `<div class="team-form-mini mono">${esc(match.home.form)}</div>` : ""}
            </div>
            ${teamLogoHtml(match.home.logo, match.home.shortName)}
          </div>

          <div class="score-center">
            ${scoreHtml}
          </div>

          <div class="team-side away">
            ${teamLogoHtml(match.away.logo, match.away.shortName)}
            <div style="min-width:0">
              <div class="team-name ${awayWin ? "winner" : ""} ${awayIsMu ? "mu-text" : ""}" title="${esc(match.away.name)}">
                ${esc(match.away.shortName)}
              </div>
              ${match.away.form ? `<div class="team-form-mini mono">${esc(match.away.form)}</div>` : ""}
            </div>
          </div>
        </div>

        <div class="match-footer">
          ${inlineEventsHtml}
          ${oddsHtml}
          <button class="btn-detail" onclick="window.WH_APP.openMatchModal('${esc(match.id)}')">
            📊 Chi tiết &amp; Thống kê
          </button>
        </div>

        ${renderMuBanner(match)}
      </article>
    `;
  }

  function renderLeagueMatchGroups(matches) {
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

    // Sort groups strictly by priority (Ngoại Hạng Anh -> Cúp C1 -> La Liga -> Serie A -> V.League 1 -> Others)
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
                <span class="league-meta-tag">${rows.length} trận</span>
              </div>
              <button class="btn-secondary" style="padding:4px 10px;font-size:0.74rem" onclick="window.WH_APP.jumpToLeagueStats('${esc(g.meta.key)}')">
                Thống kê giải →
              </button>
            </header>
            <div>
              ${rows.map(renderMatchRow).join("")}
            </div>
          </section>
        `;
      })
      .join("");
  }

  function renderMatchesView({
    matches,
    isMorning,
    dateMode,
    leagueFilter,
    vleagueFallback,
  }) {
    if (!matches || matches.length === 0) {
      // Special helpful view when user filters V.League 1 on a non-matchday
      if (
        leagueFilter === "VNM-V.League 1" &&
        vleagueFallback &&
        (vleagueFallback.upcoming.length > 0 || vleagueFallback.recent.length > 0)
      ) {
        return `
          <div class="alert-banner info">
            <span>🇻🇳 Không có trận V.League 1 trong ngày đã chọn. Dưới đây là <strong>lịch sắp đá &amp; kết quả vòng gần nhất</strong> của V.League 1 mùa 2026/27:</span>
          </div>
          ${
            vleagueFallback.upcoming.length > 0
              ? `<div>
                  <div class="section-header">
                    <div class="section-title-group">
                      <span class="section-dot"></span>
                      <h2 class="section-title">V.League 1 — Lịch thi đấu sắp tới</h2>
                      <span class="count-badge">${vleagueFallback.upcoming.length} trận</span>
                    </div>
                  </div>
                  ${renderLeagueMatchGroups(vleagueFallback.upcoming)}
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
                  ${renderLeagueMatchGroups(vleagueFallback.recent)}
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
            Chưa có lịch thi đấu khớp với bộ lọc giải đấu hoặc từ khóa tìm kiếm. Hãy chọn ngày khác hoặc chuyển sang tab <strong>BXH</strong> / <strong>Thống Kê</strong> để xem đầy đủ dữ liệu mùa giải.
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
                <h2 class="section-title">Đang diễn ra trực tiếp</h2>
                <span class="count-badge">${live.length} trận</span>
              </div>
            </div>
            ${renderLeagueMatchGroups(live)}
          </div>`
        : "";

    const upcomingBlock =
      upcoming.length > 0
        ? `<div>
            <div class="section-header">
              <div class="section-title-group">
                <span class="section-dot"></span>
                <h2 class="section-title">Lịch thi đấu sắp đá</h2>
                <span class="count-badge">${upcoming.length} trận</span>
              </div>
            </div>
            ${renderLeagueMatchGroups(upcoming)}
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
            ${renderLeagueMatchGroups(finished)}
          </div>`
        : "";

    if (dateMode === "today" && isMorning) {
      return liveBlock + finishedBlock + upcomingBlock;
    }
    return liveBlock + upcomingBlock + finishedBlock;
  }

  // =========================================================================
  // 2. STANDINGS VIEW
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
              <table class="data-table">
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
  // 3. FULL LEAGUE ANALYTICS VIEW (SOCCERDATA: xG, TEAM STATS, SPLITS, HISTORY, LEADERS)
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
              <table class="data-table">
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
        // V.League 1 & UCL team analytics table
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
              <table class="data-table">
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
            <table class="data-table">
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
          { key: "goalsLeaders", title: "⚽ Vua Phá Lưới (Bàn thắng)", unit: "bàn" },
          { key: "assistsLeaders", title: "🎯 Vua Kiến Tạo (Assists)", unit: "kiến tạo" },
          { key: "shotsOnTarget", title: "🔥 Sút Trúng Đích Nhiều Nhất", unit: "lần" },
          { key: "yellowCards", title: "🟨 Nhận Nhiều Thẻ Vàng Nhất", unit: "thẻ" },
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
  // 4. MULTI-LEAGUE OVERVIEW HUB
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

    // Visual Comparison Bars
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
              const o25 = analytics.summary.over25Pct;
              return `
                <div class="bar-compare-row">
                  <div style="font-weight:700;color:var(--ink-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                    ${meta.flag} ${esc(meta.name)}
                  </div>
                  <div class="bar-track">
                    <div class="bar-fill" style="width:${pct}%"></div>
                  </div>
                  <div class="mono" style="text-align:right;font-weight:800;color:var(--accent-strong)" title="${o25 ? `Tài 2.5: ${o25}%` : ""}">
                    ${g} <span style="font-size:0.7rem;font-weight:500;color:var(--ink-muted)">bàn</span>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>
    `;

    return cardsHtml + compareCard;
  }

  // =========================================================================
  // 5. MATCH CENTER MODAL CONTENT (MATCHSHEET, LINEUPS, TIMELINE, ODDS)
  // =========================================================================
  function renderMatchModalBody(match, detail, activeTab) {
    if (!detail) {
      return `<div class="state-card" style="border:none;padding:28px"><div class="spinner"></div><p class="state-desc">Đang tải dữ liệu Matchsheet &amp; Đội hình...</p></div>`;
    }

    if (activeTab === "stats") {
      if (!detail.stats || detail.stats.length === 0) {
        return `<p style="text-align:center;color:var(--ink-muted);padding:24px 0">Chưa có thông số boxscore chi tiết cho trận đấu này (trận chưa đá hoặc giải chưa cung cấp boxscore).</p>`;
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

    if (activeTab === "odds") {
      const o = detail.odds || match.odds;
      if (!o) {
        return `<p style="text-align:center;color:var(--ink-muted);padding:24px 0">Chưa có dữ liệu tỷ lệ kèo cho trận đấu này.</p>`;
      }
      return `
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Nhà cái tham chiếu</div>
            <div class="kpi-value" style="font-size:1.05rem">${esc(o.provider)}</div>
            <div class="kpi-sub">${esc(o.details || "Tỷ lệ châu Âu & Tài Xỉu")}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Kèo Chấp (Spread)</div>
            <div class="kpi-value num">${o.spread !== null ? (o.spread > 0 ? `+${o.spread}` : o.spread) : "—"}</div>
            <div class="kpi-sub num">Chủ ${esc(o.homeSpreadOdds || "-")} • Khách ${esc(o.awaySpreadOdds || "-")}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Kèo Tài / Xỉu</div>
            <div class="kpi-value num">${o.overUnder ?? "—"}</div>
            <div class="kpi-sub num">Tài ${esc(o.overOdds || "-")} • Xỉu ${esc(o.underOdds || "-")}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Kèo 1X2 (Decimal)</div>
            <div class="kpi-value num" style="font-size:1.05rem">${esc(o.homeMl || "-")} / ${esc(o.drawMl || "-")} / ${esc(o.awayMl || "-")}</div>
            <div class="kpi-sub">Chủ / Hòa / Khách</div>
          </div>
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
    renderStandingsView,
    renderAnalyticsView,
    renderOverviewHub,
    renderMatchModalBody,
  };
})();
