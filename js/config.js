/**
 * League registry & Vietnamese localization modeled 1-to-1 on probberechts/soccerdata (_config.py).
 * Covers ALL 8 official soccerdata sources:
 *   ESPN, MatchHistory (Football-Data.co.uk), ClubElo, Understat, Sofascore, FBref, SoFIFA, WhoScored.
 * Priority order: Premier League -> UEFA Champions League -> La Liga -> Serie A -> Vietnam.
 */
window.WH_CONFIG = (() => {
  function getCurrentSeasonYear() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1; // 1..12
    return m >= 7 ? y : y - 1;
  }

  function getSeasonLabel(year = getCurrentSeasonYear()) {
    const nextShort = String((year + 1) % 100).padStart(2, "0");
    return `${year}/${nextShort}`;
  }

  function getMatchHistorySeasonCode(year = getCurrentSeasonYear()) {
    const a = String(year % 100).padStart(2, "0");
    const b = String((year + 1) % 100).padStart(2, "0");
    return `${a}${b}`;
  }

  const SOCCERDATA_SOURCES = [
    { key: "espn", name: "ESPN", desc: "Lịch đấu, Matchsheet, Đội hình, BXH, Kèo, Vua phá lưới" },
    { key: "matchHistory", name: "Football-Data.co.uk", desc: "Lịch sử mùa giải, HxG/AxG, Sút, Góc, Thẻ & Kèo Bet365" },
    { key: "understat", name: "Understat", desc: "xG, xGA, xPTS, PPDA & thống kê cầu thủ xG/xA" },
    { key: "clubElo", name: "ClubElo", desc: "Điểm sức mạnh Elo CLB châu Âu" },
    { key: "sofascore", name: "Sofascore", desc: "V.League 1 (ID 626), BXH & diễn biến vòng đấu" },
    { key: "fbref", name: "FBref", desc: "Chỉ số nâng cao (Cloudflare)" },
    { key: "sofifa", name: "SoFIFA", desc: "Chỉ số EA FC / FIFA (Cloudflare)" },
    { key: "whoscored", name: "WhoScored", desc: "Opta Event Stream (Browser)" },
  ];

  const LEAGUES = [
    // === 5 GIẢI ƯU TIÊN HÀNG ĐẦU ===
    {
      key: "ENG-Premier League",
      name: "Ngoại Hạng Anh",
      shortName: "Ngoại Hạng Anh",
      country: "Anh",
      flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
      priority: 1,
      featured: true,
      espn: "eng.1",
      matchHistory: "E0",
      clubElo: "ENG_1",
      understat: "EPL",
      sofascoreId: 17,
      fbref: { compId: 9, slug: "Premier-League" },
      sofifaLg: 13,
      whoscored: "England - Premier League",
      logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/23.png",
      hasLeaders: true,
      zones: [
        { min: 1, max: 4, label: "Vòng bảng Cúp C1 (UCL)", color: "#2563eb" },
        { min: 5, max: 5, label: "Europa League (Cúp C2)", color: "#d97706" },
        { min: 18, max: 20, label: "Xuống hạng Championship", color: "#e11d48" },
      ],
    },
    {
      key: "INT-Champions League",
      name: "Cúp C1 Châu Âu",
      shortName: "Cúp C1 (UCL)",
      country: "Châu Âu",
      flag: "🏆",
      priority: 2,
      featured: true,
      espn: "uefa.champions",
      matchHistory: null,
      clubElo: null,
      understat: null,
      sofascoreId: 7,
      fbref: { compId: 8, slug: "Champions-League" },
      sofifaLg: null,
      whoscored: "Europe - Champions League",
      logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/2.png",
      hasLeaders: true,
      isUCL: true,
      zones: [
        { min: 1, max: 8, label: "Vào thẳng vòng 1/8", color: "#2563eb" },
        { min: 9, max: 24, label: "Play-off tranh vé 1/8", color: "#d97706" },
        { min: 25, max: 36, label: "Bị loại", color: "#94a3b8" },
      ],
    },
    {
      key: "ESP-La Liga",
      name: "La Liga",
      shortName: "Tây Ban Nha",
      country: "Tây Ban Nha",
      flag: "🇪🇸",
      priority: 3,
      featured: true,
      espn: "esp.1",
      matchHistory: "SP1",
      clubElo: "ESP_1",
      understat: "La_liga",
      sofascoreId: 8,
      fbref: { compId: 12, slug: "La-Liga" },
      sofifaLg: 53,
      whoscored: "Spain - LaLiga",
      logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/15.png",
      hasLeaders: true,
      zones: [
        { min: 1, max: 4, label: "Vòng bảng Cúp C1 (UCL)", color: "#2563eb" },
        { min: 5, max: 5, label: "Europa League (Cúp C2)", color: "#d97706" },
        { min: 6, max: 6, label: "Conference League (Cúp C3)", color: "#059669" },
        { min: 18, max: 20, label: "Xuống hạng Segunda", color: "#e11d48" },
      ],
    },
    {
      key: "ITA-Serie A",
      name: "Serie A",
      shortName: "Ý (Serie A)",
      country: "Ý",
      flag: "🇮🇹",
      priority: 4,
      featured: true,
      espn: "ita.1",
      matchHistory: "I1",
      clubElo: "ITA_1",
      understat: "Serie_A",
      sofascoreId: 23,
      fbref: { compId: 11, slug: "Serie-A" },
      sofifaLg: 31,
      whoscored: "Italy - Serie A",
      logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/12.png",
      hasLeaders: true,
      zones: [
        { min: 1, max: 4, label: "Vòng bảng Cúp C1 (UCL)", color: "#2563eb" },
        { min: 5, max: 5, label: "Europa League (Cúp C2)", color: "#d97706" },
        { min: 6, max: 6, label: "Conference League (Cúp C3)", color: "#059669" },
        { min: 18, max: 20, label: "Xuống hạng Serie B", color: "#e11d48" },
      ],
    },
    {
      key: "VNM-V.League 1",
      name: "Việt Nam (V.League & AFF)",
      shortName: "Việt Nam",
      country: "Việt Nam",
      flag: "🇻🇳",
      priority: 5,
      featured: true,
      espn: "aff.championship",
      espnSecondary: "afc.cup",
      matchHistory: null,
      clubElo: null,
      understat: null,
      sofascoreId: 626, // Sofascore V-League 1 uniqueTournamentId
      fbref: null,
      sofifaLg: null,
      whoscored: null,
      logo: "",
      hasLeaders: false,
      isVietnam: true,
      zones: [
        { min: 1, max: 2, label: "Nhóm dẫn đầu / Vào vòng trong", color: "#2563eb" },
        { min: 13, max: 13, label: "Play-off trụ hạng (V.League)", color: "#d97706" },
        { min: 14, max: 14, label: "Xuống hạng Nhất (V.League)", color: "#e11d48" },
      ],
    },

    // === CÁC GIẢI ĐẤU MỞ RỘNG (SOCCERDATA FULL COVERAGE) ===
    {
      key: "GER-Bundesliga",
      name: "Bundesliga",
      shortName: "Đức",
      country: "Đức",
      flag: "🇩🇪",
      priority: 6,
      featured: false,
      espn: "ger.1",
      matchHistory: "D1",
      clubElo: "GER_1",
      understat: "Bundesliga",
      sofascoreId: 35,
      fbref: { compId: 20, slug: "Bundesliga" },
      sofifaLg: 19,
      whoscored: "Germany - Bundesliga",
      logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/10.png",
      hasLeaders: true,
      zones: [
        { min: 1, max: 4, label: "Vòng bảng Cúp C1 (UCL)", color: "#2563eb" },
        { min: 5, max: 5, label: "Europa League (Cúp C2)", color: "#d97706" },
        { min: 6, max: 6, label: "Conference League (Cúp C3)", color: "#059669" },
        { min: 16, max: 16, label: "Play-off trụ hạng", color: "#f97316" },
        { min: 17, max: 18, label: "Xuống hạng 2. Bundesliga", color: "#e11d48" },
      ],
    },
    {
      key: "FRA-Ligue 1",
      name: "Ligue 1",
      shortName: "Pháp",
      country: "Pháp",
      flag: "🇫🇷",
      priority: 7,
      featured: false,
      espn: "fra.1",
      matchHistory: "F1",
      clubElo: "FRA_1",
      understat: "Ligue_1",
      sofascoreId: 34,
      fbref: { compId: 13, slug: "Ligue-1" },
      sofifaLg: 16,
      whoscored: "France - Ligue 1",
      logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/9.png",
      hasLeaders: true,
      zones: [
        { min: 1, max: 3, label: "Vòng bảng Cúp C1 (UCL)", color: "#2563eb" },
        { min: 4, max: 4, label: "Vòng loại Cúp C1", color: "#0ea5e9" },
        { min: 5, max: 5, label: "Europa League (Cúp C2)", color: "#d97706" },
        { min: 16, max: 16, label: "Play-off trụ hạng", color: "#f97316" },
        { min: 17, max: 18, label: "Xuống hạng Ligue 2", color: "#e11d48" },
      ],
    },
    {
      key: "INT-Europa League",
      name: "Cúp C2 (Europa League)",
      shortName: "Cúp C2",
      country: "Châu Âu",
      flag: "🟠",
      priority: 8,
      featured: false,
      espn: "uefa.europa",
      matchHistory: null,
      sofascoreId: 679,
      logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/2310.png",
      hasLeaders: true,
      isUCL: true,
      zones: [
        { min: 1, max: 8, label: "Vào thẳng vòng 1/8", color: "#2563eb" },
        { min: 9, max: 24, label: "Play-off tranh vé 1/8", color: "#d97706" },
      ],
    },
    {
      key: "INT-Conference League",
      name: "Cúp C3 (Conference)",
      shortName: "Cúp C3",
      country: "Châu Âu",
      flag: "🟢",
      priority: 9,
      featured: false,
      espn: "uefa.europa.conf",
      matchHistory: null,
      sofascoreId: 17015,
      logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/20296.png",
      hasLeaders: false,
      isUCL: true,
      zones: [
        { min: 1, max: 8, label: "Vào thẳng vòng 1/8", color: "#2563eb" },
        { min: 9, max: 24, label: "Play-off tranh vé 1/8", color: "#d97706" },
      ],
    },
    {
      key: "AFC-Champions League Two",
      name: "AFC C2 (CLB Việt Nam)",
      shortName: "AFC C2",
      country: "Châu Á",
      flag: "🌏",
      priority: 10,
      featured: false,
      espn: "afc.cup",
      matchHistory: null,
      logo: "",
      hasLeaders: false,
      zones: [{ min: 1, max: 2, label: "Vào vòng 1/8", color: "#2563eb" }],
    },
    {
      key: "AFC-Champions League Elite",
      name: "AFC Champions League Elite",
      shortName: "AFC Elite",
      country: "Châu Á",
      flag: "🌏",
      priority: 11,
      featured: false,
      espn: "afc.champions",
      matchHistory: null,
      logo: "",
      hasLeaders: false,
      zones: [{ min: 1, max: 8, label: "Vào vòng 1/8", color: "#2563eb" }],
    },
    {
      key: "ENG-FA Cup",
      name: "Cúp FA (Anh)",
      shortName: "FA Cup",
      country: "Anh",
      flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
      priority: 12,
      featured: false,
      espn: "eng.fa",
      matchHistory: null,
      logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/40.png",
      hasLeaders: false,
      zones: [],
    },
    {
      key: "KSA-Pro League",
      name: "Saudi Pro League",
      shortName: "Ả Rập Saudi",
      country: "Ả Rập Saudi",
      flag: "🇸🇦",
      priority: 13,
      featured: false,
      espn: "ksa.1",
      matchHistory: null,
      logo: "",
      hasLeaders: false,
      zones: [
        { min: 1, max: 3, label: "AFC Champions League Elite", color: "#2563eb" },
        { min: 16, max: 18, label: "Xuống hạng", color: "#e11d48" },
      ],
    },
    {
      key: "USA-MLS",
      name: "MLS (Mỹ)",
      shortName: "MLS",
      country: "Mỹ",
      flag: "🇺🇸",
      priority: 14,
      featured: false,
      espn: "usa.1",
      matchHistory: null,
      logo: "https://a.espncdn.com/i/leaguelogos/soccer/500/19.png",
      hasLeaders: false,
      zones: [],
    },
  ];

  const LEAGUE_MAP = Object.fromEntries(LEAGUES.map((l) => [l.key, l]));

  const CLUB_SHORT_NAMES = {
    // Ngoại Hạng Anh
    "Manchester United": "Man Utd",
    "Manchester United FC": "Man Utd",
    "Man United": "Man Utd",
    "Manchester City": "Man City",
    "Manchester City FC": "Man City",
    "Tottenham Hotspur": "Tottenham",
    "Wolverhampton Wanderers": "Wolves",
    "Brighton & Hove Albion": "Brighton",
    "Brighton and Hove Albion": "Brighton",
    "West Ham United": "West Ham",
    "Newcastle United": "Newcastle",
    "Nottingham Forest": "Nottingham",
    "Nott'm Forest": "Nottingham",
    "AFC Bournemouth": "Bournemouth",
    "Leeds United": "Leeds Utd",
    Leeds: "Leeds Utd",
    "Coventry City": "Coventry",
    Coventry: "Coventry",
    "Ipswich Town": "Ipswich",
    Ipswich: "Ipswich",
    "Leicester City": "Leicester",
    Leicester: "Leicester",
    "Hull City": "Hull City",
    Hull: "Hull City",
    Sunderland: "Sunderland",

    // La Liga
    "FC Barcelona": "Barca",
    Barcelona: "Barca",
    "Atlético Madrid": "Atlético",
    "Atletico Madrid": "Atlético",
    "Club Atlético de Madrid": "Atlético",
    "Ath Madrid": "Atlético",
    "Athletic Club": "Bilbao",
    "Athletic Bilbao": "Bilbao",
    "Ath Bilbao": "Bilbao",
    "Real Sociedad": "Sociedad",
    Sociedad: "Sociedad",
    "Real Betis": "Betis",
    Betis: "Betis",
    "Celta Vigo": "Celta",
    "RC Celta": "Celta",
    Celta: "Celta",
    "Rayo Vallecano": "Vallecano",
    Vallecano: "Vallecano",
    "Deportivo Alavés": "Alavés",
    "Deportivo Alaves": "Alavés",
    Alaves: "Alavés",
    "RCD Espanyol": "Espanyol",
    Espanol: "Espanyol",
    "RCD Mallorca": "Mallorca",
    "CA Osasuna": "Osasuna",

    // Serie A
    Internazionale: "Inter Milan",
    Inter: "Inter Milan",
    "FC Internazionale Milano": "Inter Milan",
    "AC Milan": "AC Milan",
    Milan: "AC Milan",
    "AS Roma": "AS Roma",
    Roma: "AS Roma",
    "SS Lazio": "Lazio",
    "SSC Napoli": "Napoli",
    "Hellas Verona": "Verona",
    "Atalanta BC": "Atalanta",

    // Đức, Pháp & Châu Âu
    "Bayern Munich": "Bayern",
    "Bayern München": "Bayern",
    "Borussia Dortmund": "Dortmund",
    "Bayer Leverkusen": "Leverkusen",
    "Borussia Mönchengladbach": "M'gladbach",
    "M'gladbach": "M'gladbach",
    "Eintracht Frankfurt": "Frankfurt",
    "Ein Frankfurt": "Frankfurt",
    "Paris Saint-Germain": "PSG",
    "Paris Saint Germain": "PSG",
    "Paris SG": "PSG",
    "Olympique de Marseille": "Marseille",
    "Olympique Lyonnais": "Lyon",
    "AS Monaco": "Monaco",
    "Sporting CP": "Sporting",
    "PSV Eindhoven": "PSV",

    // Việt Nam — V.League 1 & ĐTQG (Sofascore + ESPN)
    Vietnam: "Việt Nam 🇻🇳",
    Thailand: "Thái Lan",
    Indonesia: "Indonesia",
    Malaysia: "Malaysia",
    Singapore: "Singapore",
    Philippines: "Philippines",
    "Cong An Ha Noi": "CA Hà Nội",
    "Cong An Ha Noi FC": "CA Hà Nội",
    "Nam Dinh": "Nam Định",
    "Thep Xanh Nam Dinh": "Nam Định",
    Viettel: "Thể Công Viettel",
    "The Cong - Viettel": "Thể Công Viettel",
    "Ha Noi FC": "Hà Nội FC",
    "Hanoi FC": "Hà Nội FC",
    "Hoang Anh Gia Lai": "HAGL",
    "Song Lam Nghe An": "SLNA",
    "Ho Chi Minh City FC": "TP.HCM",
    "Ho Chi Minh City": "TP.HCM",
    "Hong Linh Ha Tinh": "Hà Tĩnh",
    "Hai Phong": "Hải Phòng",
    "Becamex Binh Duong": "Bình Dương",
    "Binh Duong": "Bình Dương",
    "Dong A Thanh Hoa": "Thanh Hóa",
    "Thanh Hoa": "Thanh Hóa",
    "Da Nang": "SHB Đà Nẵng",
    "SHB Da Nang": "SHB Đà Nẵng",
    "Quang Nam": "Quảng Nam",
    "Binh Dinh": "Bình Định",
    "Ninh Binh FC": "Ninh Bình",
    "Binh Phuoc": "Bình Phước",
    "PVF-CAND": "PVF-CAND",
  };

  function getShortClubName(name) {
    if (!name) return "";
    const trimmed = String(name).trim();
    if (CLUB_SHORT_NAMES[trimmed]) return CLUB_SHORT_NAMES[trimmed];
    const lower = trimmed.toLowerCase();
    for (const [k, v] of Object.entries(CLUB_SHORT_NAMES)) {
      if (k.toLowerCase() === lower) return v;
    }
    return (
      trimmed
        .replace(/^(FC|CF|AFC|RCD|UD|CD|SC|AS|SS|SSC|AC)\s+/i, "")
        .replace(/\s+(FC|CF|AFC|SAD|SC)$/i, "")
        .replace(/\s+United$/i, " Utd")
        .trim() || trimmed
    );
  }

  function isManUnited(name) {
    if (!name) return false;
    const n = String(name).toLowerCase();
    return (
      n.includes("manchester united") ||
      n.includes("man united") ||
      n === "man utd" ||
      n.includes("manchester utd")
    );
  }

  function getVietnamParts(date = new Date()) {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        hour12: false,
      }).formatToParts(date);
      const get = (t) => Number(parts.find((p) => p.type === t)?.value || 0);
      return {
        year: get("year"),
        month: get("month"),
        day: get("day"),
        hour: get("hour") % 24,
      };
    } catch (_) {
      const vnMs = date.getTime() + 7 * 3600 * 1000;
      const d = new Date(vnMs);
      return {
        year: d.getUTCFullYear(),
        month: d.getUTCMonth() + 1,
        day: d.getUTCDate(),
        hour: d.getUTCHours(),
      };
    }
  }

  function getVietnamNow() {
    const p = getVietnamParts(new Date());
    return new Date(p.year, p.month - 1, p.day, p.hour, 0, 0);
  }

  function shiftDateString(dateStr, offsetDays = 0) {
    const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return dateStr;
    const utc = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + offsetDays));
    const y = utc.getUTCFullYear();
    const mo = String(utc.getUTCMonth() + 1).padStart(2, "0");
    const day = String(utc.getUTCDate()).padStart(2, "0");
    return `${y}-${mo}-${day}`;
  }

  function getVietnamDateString(offsetDays = 0) {
    const p = getVietnamParts(new Date());
    const utc = new Date(Date.UTC(p.year, p.month - 1, p.day + offsetDays));
    const y = utc.getUTCFullYear();
    const mo = String(utc.getUTCMonth() + 1).padStart(2, "0");
    const day = String(utc.getUTCDate()).padStart(2, "0");
    return `${y}-${mo}-${day}`;
  }

  function isMorningHoursVN() {
    const { hour } = getVietnamParts(new Date());
    return hour >= 5 && hour < 10;
  }

  return {
    SOCCERDATA_SOURCES,
    LEAGUES,
    LEAGUE_MAP,
    CLUB_SHORT_NAMES,
    getCurrentSeasonYear,
    getSeasonLabel,
    getMatchHistorySeasonCode,
    getShortClubName,
    isManUnited,
    getVietnamNow,
    shiftDateString,
    getVietnamDateString,
    isMorningHoursVN,
  };
})();
