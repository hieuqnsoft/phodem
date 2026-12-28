/**
 * Main Application State & Interaction Controller for WILLIAM HIEU.
 */
window.WH_APP = (() => {
  const {
    LEAGUES,
    LEAGUE_MAP,
    getSeasonLabel,
    getVietnamDateString,
    isMorningHoursVN,
    isManUnited,
  } = window.WH_CONFIG;
  const SD = window.SoccerData;
  const R = window.WH_RENDER;

  const state = {
    view: "matches", // 'matches' | 'standings' | 'analytics' | 'overview'
    dateMode: "today", // 'yesterday' | 'today' | 'tomorrow' | 'custom'
    selectedDate: getVietnamDateString(0),
    leagueFilter: "all", // 'all' | leagueKey
    standingsLeague: "ENG-Premier League",
    analyticsLeague: "ENG-Premier League",
    analyticsSubTab: "teams", // 'teams' | 'splits' | 'history' | 'leaders'
    sortField: "pts",
    sortDir: "desc",
    searchQuery: "",

    // Loaded data
    matchesByDate: new Map(),
    vleagueFallback: null,
    standingsByLeague: new Map(),
    analyticsByLeague: new Map(),
    leadersByLeague: new Map(),
    overviewItems: null,

    // Modal state
    activeMatch: null,
    activeMatchDetail: null,
    modalTab: "stats",
  };

  function el(id) {
    return document.getElementById(id);
  }

  function showLoading(title = "Đang đồng bộ dữ liệu...", sub = "ESPN • Football-Data.co.uk • V.League 1") {
    const c = el("app-content");
    if (!c) return;
    c.innerHTML = `
      <div class="state-card">
        <div class="spinner"></div>
        <h3 class="state-title">${R.esc(title)}</h3>
        <p class="state-desc">${R.esc(sub)}</p>
      </div>
    `;
  }

  function updateSourceHealthBadges() {
    const h = SD.SOURCE_HEALTH;
    const setDot = (id, status) => {
      const d = el(id);
      if (!d) return;
      d.className = `source-dot ${status === "ok" ? "ok" : status === "error" ? "error" : ""}`;
    };
    setDot("src-dot-espn", h.espn);
    setDot("src-dot-mh", h.matchHistory);
    setDot("src-dot-vl", h.vleague);
  }

  function renderToolbar() {
    const dateRow = el("matches-date-controls");
    const strip = el("league-filter-strip");
    if (!strip) return;

    // Show date controls only in matches view
    if (dateRow) {
      dateRow.classList.toggle("hidden", state.view !== "matches");
    }

    // Highlight active date segmented button
    ["yesterday", "today", "tomorrow"].forEach((m) => {
      const btn = el(`date-btn-${m}`);
      if (btn) btn.classList.toggle("active", state.dateMode === m);
    });
    const picker = el("date-picker");
    if (picker) picker.value = state.selectedDate;

    // Hide league filter strip on multi-league overview tab
    if (state.view === "overview") {
      strip.classList.add("hidden");
      return;
    }
    strip.classList.remove("hidden");

    const featuredLeagues = LEAGUES.filter((l) => l.featured);
    const otherLeagues = LEAGUES.filter((l) => !l.featured);

    const activeKey =
      state.view === "matches"
        ? state.leagueFilter
        : state.view === "standings"
          ? state.standingsLeague
          : state.analyticsLeague;

    // For analytics tab, show leagues that have analytics (all featured + Bundesliga + Ligue 1)
    const allowedOthers =
      state.view === "analytics"
        ? otherLeagues.filter((l) => l.matchHistory || l.key === "INT-Europa League")
        : otherLeagues;

    const currentMatches = state.matchesByDate.get(state.selectedDate) || [];
    const countFor = (key) => {
      if (state.view !== "matches") return "";
      const cnt =
        key === "all"
          ? currentMatches.length
          : currentMatches.filter((m) => m.leagueKey === key).length;
      return `<span class="pill-count">(${cnt})</span>`;
    };

    const allPill =
      state.view === "matches"
        ? `<button class="league-pill ${activeKey === "all" ? "active" : ""}" onclick="window.WH_APP.selectLeague('all')">
             ⚽ Tất cả ${countFor("all")}
           </button>`
        : "";

    const featuredPills = featuredLeagues
      .map(
        (l) => `
      <button class="league-pill ${activeKey === l.key ? "active" : ""}" onclick="window.WH_APP.selectLeague('${l.key}')">
        <span>${l.flag}</span>
        <span>${R.esc(l.shortName)}</span>
        ${countFor(l.key)}
      </button>
    `
      )
      .join("");

    const isOtherSelected = allowedOthers.some((l) => l.key === activeKey);
    const otherDropdown =
      allowedOthers.length > 0
        ? `<select class="league-select" aria-label="Chọn giải đấu khác" onchange="if(this.value) window.WH_APP.selectLeague(this.value)">
             <option value="" ${!isOtherSelected ? "selected" : ""}>+ Giải khác (${allowedOthers.length})</option>
             ${allowedOthers
               .map(
                 (l) =>
                   `<option value="${l.key}" ${activeKey === l.key ? "selected" : ""}>${l.flag} ${R.esc(l.name)}</option>`
               )
               .join("")}
           </select>`
        : "";

    strip.innerHTML = `
      <span class="strip-label">Ưu tiên:</span>
      ${allPill}
      ${featuredPills}
      ${otherDropdown}
    `;
  }

  function renderNavTabs() {
    ["matches", "standings", "analytics", "overview"].forEach((v) => {
      const btn = el(`nav-${v}`);
      if (btn) btn.classList.toggle("active", state.view === v);
    });
  }

  function filterMatches(list) {
    let out = [...(list || [])];
    if (state.leagueFilter !== "all") {
      out = out.filter((m) => m.leagueKey === state.leagueFilter);
    }
    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      out = out.filter(
        (m) =>
          m.home.name.toLowerCase().includes(q) ||
          m.away.name.toLowerCase().includes(q) ||
          m.home.shortName.toLowerCase().includes(q) ||
          m.away.shortName.toLowerCase().includes(q) ||
          m.leagueName.toLowerCase().includes(q) ||
          (q === "mu" && (isManUnited(m.home.name) || isManUnited(m.away.name)))
      );
    }
    return out;
  }

  async function renderCurrentView(force = false) {
    renderNavTabs();
    renderToolbar();

    const container = el("app-content");
    if (!container) return;

    if (state.view === "matches") {
      let list = state.matchesByDate.get(state.selectedDate);
      if (!list || force) {
        showLoading(
          "Đang tải lịch thi đấu & tỷ số trực tiếp...",
          "Ưu tiên Ngoại Hạng Anh, Cúp C1, La Liga, Serie A, V.League 1 và các giải hàng đầu"
        );
        list = await SD.fetchMatchesByDate(state.selectedDate, force);
        state.matchesByDate.set(state.selectedDate, list);
      }

      if (state.leagueFilter === "VNM-V.League 1" && (!state.vleagueFallback || force)) {
        state.vleagueFallback = await SD.fetchVLeagueRecentAndUpcoming(force);
      }

      renderToolbar(); // refresh counts
      updateSourceHealthBadges();

      const filtered = filterMatches(list);
      container.innerHTML = R.renderMatchesView({
        matches: filtered,
        isMorning: isMorningHoursVN(),
        dateMode: state.dateMode,
        leagueFilter: state.leagueFilter,
        vleagueFallback: state.vleagueFallback,
      });
      return;
    }

    if (state.view === "standings") {
      const key = state.standingsLeague;
      const meta = LEAGUE_MAP[key];
      let data = state.standingsByLeague.get(key);
      if (!data || force) {
        showLoading(`Đang tải Bảng Xếp Hạng ${meta.name}...`);
        data = await SD.fetchStandings(key, force);
        if (data) state.standingsByLeague.set(key, data);
      }
      updateSourceHealthBadges();
      container.innerHTML = R.renderStandingsView(data, meta, state.searchQuery);
      return;
    }

    if (state.view === "analytics") {
      const key = state.analyticsLeague;
      const meta = LEAGUE_MAP[key];
      let data = state.analyticsByLeague.get(key);
      if (!data || force) {
        showLoading(
          `Đang phân tích thống kê ${meta.name}...`,
          "Tính toán xG, Sút trúng đích, Phạt góc, Tài Xỉu, BTTS & Lịch sử kèo"
        );
        data = await SD.fetchLeagueAnalytics(key, force);
        if (data) state.analyticsByLeague.set(key, data);
      }
      updateSourceHealthBadges();

      let leaders = state.leadersByLeague.get(key) || null;
      if (state.analyticsSubTab === "leaders" && meta.hasLeaders && (!leaders || force)) {
        container.innerHTML = R.renderAnalyticsView({
          leagueMeta: meta,
          analytics: data,
          leaders: null,
          subTab: state.analyticsSubTab,
          sortField: state.sortField,
          sortDir: state.sortDir,
          searchQuery: state.searchQuery,
        });
        leaders = await SD.fetchEspnLeaders(meta, force);
        if (leaders) state.leadersByLeague.set(key, leaders);
      }

      container.innerHTML = R.renderAnalyticsView({
        leagueMeta: meta,
        analytics: data,
        leaders,
        subTab: state.analyticsSubTab,
        sortField: state.sortField,
        sortDir: state.sortDir,
        searchQuery: state.searchQuery,
      });
      return;
    }

    if (state.view === "overview") {
      if (!state.overviewItems || force) {
        showLoading(
          "Đang tổng hợp thống kê đa giải đấu...",
          "Ngoại Hạng Anh • Cúp C1 • La Liga • Serie A • V.League 1 • Bundesliga • Ligue 1"
        );
        state.overviewItems = await SD.fetchMultiLeagueOverview(force);
      }
      updateSourceHealthBadges();
      container.innerHTML = R.renderOverviewHub(state.overviewItems);
    }
  }

  // =========================================================================
  // USER ACTIONS
  // =========================================================================
  function switchView(view) {
    state.view = view;
    renderCurrentView(false);
  }

  function setDateMode(mode) {
    state.dateMode = mode;
    if (mode === "yesterday") state.selectedDate = getVietnamDateString(-1);
    else if (mode === "today") state.selectedDate = getVietnamDateString(0);
    else if (mode === "tomorrow") state.selectedDate = getVietnamDateString(1);
    renderCurrentView(false);
  }

  function setCustomDate(dateStr) {
    if (!dateStr) return;
    state.dateMode = "custom";
    state.selectedDate = dateStr;
    renderCurrentView(false);
  }

  function selectLeague(key) {
    if (state.view === "matches") {
      state.leagueFilter = key;
    } else if (state.view === "standings") {
      state.standingsLeague = key;
    } else if (state.view === "analytics") {
      state.analyticsLeague = key;
      state.analyticsSubTab = "teams";
      state.sortField = "pts";
      state.sortDir = "desc";
    }
    renderCurrentView(false);
  }

  function setAnalyticsSubTab(sub) {
    state.analyticsSubTab = sub;
    renderCurrentView(false);
  }

  function sortAnalytics(field) {
    if (state.sortField === field) {
      state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
    } else {
      state.sortField = field;
      state.sortDir = "desc";
    }
    renderCurrentView(false);
  }

  function handleSearch(val) {
    state.searchQuery = val || "";
    renderCurrentView(false);
  }

  function jumpToStandings(leagueKey) {
    state.standingsLeague = leagueKey;
    state.view = "standings";
    renderCurrentView(false);
  }

  function jumpToLeagueStats(leagueKey) {
    state.analyticsLeague = leagueKey;
    state.analyticsSubTab = "teams";
    state.sortField = "pts";
    state.sortDir = "desc";
    state.view = "analytics";
    renderCurrentView(false);
  }

  async function refreshAll() {
    const icon = el("icon-refresh");
    if (icon) icon.classList.add("spin");
    try {
      SD.clearAllCache();
      state.matchesByDate.clear();
      state.standingsByLeague.clear();
      state.analyticsByLeague.clear();
      state.leadersByLeague.clear();
      state.vleagueFallback = null;
      state.overviewItems = null;
      await renderCurrentView(true);
    } finally {
      if (icon) icon.classList.remove("spin");
    }
  }

  // =========================================================================
  // MATCH CENTER MODAL
  // =========================================================================
  function findMatchById(id) {
    for (const list of state.matchesByDate.values()) {
      const m = list.find((x) => x.id === id);
      if (m) return m;
    }
    if (state.vleagueFallback) {
      const all = [...state.vleagueFallback.upcoming, ...state.vleagueFallback.recent];
      const m = all.find((x) => x.id === id);
      if (m) return m;
    }
    return null;
  }

  async function openMatchModal(matchId) {
    const match = findMatchById(matchId);
    if (!match) return;
    state.activeMatch = match;
    state.activeMatchDetail = null;
    state.modalTab = match.source === "livescore" ? "timeline" : "stats";

    const backdrop = el("match-modal");
    if (!backdrop) return;
    backdrop.classList.remove("hidden");

    const { full } = R.formatVnTime(match.dateIso);
    el("modal-league-label").textContent = `${match.leagueFlag || "⚽"} ${match.leagueName} • ${full}`;
    el("modal-scoreboard").innerHTML = `
      <div class="team-side home">
        <span class="team-name" style="font-weight:800">${R.esc(match.home.shortName)}</span>
        ${R.teamLogoHtml(match.home.logo, match.home.shortName)}
      </div>
      <div class="score-center">
        <span class="score-pill ${match.isLive ? "live" : match.isFinished ? "finished" : "upcoming"}">
          ${match.home.score !== null ? `${match.home.score} - ${match.away.score}` : R.esc(R.formatVnTime(match.dateIso).time)}
        </span>
        <span style="font-size:0.72rem;color:var(--ink-muted)">${R.esc(match.statusShort)}</span>
      </div>
      <div class="team-side away">
        ${R.teamLogoHtml(match.away.logo, match.away.shortName)}
        <span class="team-name" style="font-weight:800">${R.esc(match.away.shortName)}</span>
      </div>
    `;

    renderModalTabs();
    el("modal-body").innerHTML = R.renderMatchModalBody(match, null, state.modalTab);

    try {
      const detail = await SD.fetchMatchDetail(match);
      state.activeMatchDetail = detail || { stats: [], rosters: [], timeline: [], odds: match.odds };
      if (state.activeMatch?.id === match.id) {
        if (state.activeMatchDetail.stats.length === 0 && state.modalTab === "stats") {
          state.modalTab =
            state.activeMatchDetail.timeline.length > 0
              ? "timeline"
              : state.activeMatchDetail.odds || match.odds
                ? "odds"
                : "stats";
          renderModalTabs();
        }
        el("modal-body").innerHTML = R.renderMatchModalBody(
          match,
          state.activeMatchDetail,
          state.modalTab
        );
      }
    } catch (err) {
      console.warn("Failed to load match detail:", err);
      el("modal-body").innerHTML = `<p style="text-align:center;color:var(--ink-muted);padding:24px">Không thể tải chi tiết trận đấu lúc này.</p>`;
    }
  }

  function renderModalTabs() {
    const tabs = [
      { id: "stats", label: "📊 Thống kê" },
      { id: "timeline", label: "⏱️ Diễn biến" },
      { id: "lineups", label: "👥 Đội hình" },
      { id: "odds", label: "💹 Tỷ lệ kèo" },
    ];
    el("modal-tabs").innerHTML = tabs
      .map(
        (t) =>
          `<button class="seg-btn ${state.modalTab === t.id ? "active" : ""}" onclick="window.WH_APP.switchModalTab('${t.id}')">${t.label}</button>`
      )
      .join("");
  }

  function switchModalTab(tabId) {
    state.modalTab = tabId;
    renderModalTabs();
    if (state.activeMatch) {
      el("modal-body").innerHTML = R.renderMatchModalBody(
        state.activeMatch,
        state.activeMatchDetail,
        tabId
      );
    }
  }

  function closeMatchModal() {
    const backdrop = el("match-modal");
    if (backdrop) backdrop.classList.add("hidden");
    state.activeMatch = null;
  }

  function init() {
    const seasonEl = el("season-badge");
    if (seasonEl) seasonEl.textContent = `Mùa ${getSeasonLabel()}`;

    const modal = el("match-modal");
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeMatchModal();
      });
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeMatchModal();
    });

    renderCurrentView(false);
  }

  return {
    init,
    switchView,
    setDateMode,
    setCustomDate,
    selectLeague,
    setAnalyticsSubTab,
    sortAnalytics,
    handleSearch,
    jumpToStandings,
    jumpToLeagueStats,
    refreshAll,
    openMatchModal,
    switchModalTab,
    closeMatchModal,
  };
})();

document.addEventListener("DOMContentLoaded", () => window.WH_APP.init());
