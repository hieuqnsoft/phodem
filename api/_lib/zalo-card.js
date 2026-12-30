/**
 * Server-side High-Contrast Mobile-First PNG Schedule & Results Card Renderer for Zalo Bot (sendPhoto)
 *
 * Features:
 *  - Compact 560px logical width rendered at 2x Retina (1120px PNG) for effortless reading in Zalo chat
 *  - Official ESPN club crests (resized 64x64 & inlined as cached base64 Data URIs)
 *  - Vibrant Ocean Blue (#0284c7) score badges with large 23px bold scores
 *  - Extra-large 18.5-19.5px bold team names, 17px kickoff badges, 15.5px odds chips
 *  - Bundled Be Vietnam Pro TTF fonts for 100% Vietnamese diacritic accuracy
 */
import fs from "node:fs";
import path from "node:path";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const VN_OFFSET_MS = 7 * 3600 * 1000;
const VN_WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

let cachedFonts = null;
const logoCache = new Map();

function loadFonts() {
  if (cachedFonts) return cachedFonts;
  const fontDir = path.resolve(
    path.dirname(new URL(import.meta.url).pathname),
    "../_assets/fonts"
  );
  const regular = fs.readFileSync(path.join(fontDir, "BeVietnamPro-Regular.ttf"));
  const semiBold = fs.readFileSync(path.join(fontDir, "BeVietnamPro-SemiBold.ttf"));
  const bold = fs.readFileSync(path.join(fontDir, "BeVietnamPro-Bold.ttf"));
  cachedFonts = [
    { name: "Be Vietnam Pro", data: regular, weight: 400, style: "normal" },
    { name: "Be Vietnam Pro", data: semiBold, weight: 600, style: "normal" },
    { name: "Be Vietnam Pro", data: bold, weight: 700, style: "normal" },
  ];
  return cachedFonts;
}

function toCompactEspnLogoUrl(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return "";
  try {
    const u = new URL(s);
    if (u.hostname === "a.espncdn.com" && u.pathname.startsWith("/i/")) {
      return `https://a.espncdn.com/combiner/i?img=${encodeURIComponent(u.pathname)}&w=64&h=64`;
    }
  } catch (_) {}
  return s;
}

async function fetchOneLogoDataUri(rawUrl) {
  const key = String(rawUrl || "").trim();
  if (!key) return "";
  if (logoCache.has(key)) return logoCache.get(key);

  const candidates = [toCompactEspnLogoUrl(key)];
  if (candidates[0] !== key) candidates.push(key);

  for (const url of candidates) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    try {
      const resp = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!resp.ok) continue;
      const ct = (resp.headers.get("content-type") || "image/png").split(";")[0].trim();
      if (!ct.startsWith("image/")) continue;
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length < 64) continue;
      const dataUri = `data:${ct};base64,${buf.toString("base64")}`;
      if (logoCache.size > 200) logoCache.clear();
      logoCache.set(key, dataUri);
      return dataUri;
    } catch (_) {
      clearTimeout(timer);
    }
  }
  return "";
}

async function preloadLogos(sections) {
  const urls = new Set();
  sections.forEach((sec) => {
    (sec.matches || []).forEach((m) => {
      if (m.homeLogo) urls.add(m.homeLogo);
      if (m.awayLogo) urls.add(m.awayLogo);
    });
  });
  const map = new Map();
  await Promise.all(
    Array.from(urls).map(async (u) => {
      const uri = await fetchOneLogoDataUri(u);
      if (uri) map.set(u, uri);
    })
  );
  return map;
}

function h(type, style, children, extraProps = null) {
  const props = extraProps ? { ...extraProps } : {};
  if (style) props.style = style;
  if (children !== undefined && children !== null) {
    props.children = Array.isArray(children)
      ? children.filter((c) => c !== null && c !== undefined && c !== false)
      : children;
  }
  return { type, props };
}

function teamLogoEl(logoUri, size = 26) {
  if (!logoUri) return null;
  return h(
    "img",
    {
      width: size,
      height: size,
      objectFit: "contain",
      flexShrink: 0,
    },
    null,
    { src: logoUri, width: size, height: size }
  );
}

function formatVnTime(isoStr) {
  const ts = Date.parse(isoStr);
  if (!Number.isFinite(ts)) return "--:--";
  const vn = new Date(ts + VN_OFFSET_MS);
  return `${String(vn.getUTCHours()).padStart(2, "0")}:${String(vn.getUTCMinutes()).padStart(2, "0")}`;
}

function formatVnDayMonth(dateStr) {
  const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}` : dateStr;
}

function formatVnDateLabel(dateStr) {
  const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateStr;
  const utc = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${VN_WEEKDAYS[utc.getUTCDay()]}, ${m[3]}/${m[2]}/${m[1]}`;
}

function isManUtdName(name) {
  return /man utd|manchester united/i.test(String(name || ""));
}

function isManUtdMatch(m) {
  return isManUtdName(m.home) || isManUtdName(m.away);
}

function muBadge() {
  return h(
    "div",
    {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "2px 6px",
      borderRadius: 5,
      backgroundColor: "#fee2e2",
      border: "1.5px solid #f87171",
      color: "#b91c1c",
      fontSize: 11.5,
      fontWeight: 700,
      letterSpacing: "0.02em",
      flexShrink: 0,
    },
    "MU"
  );
}

function renderFinishedRow(m, idx, isLast, logoMap) {
  const hs = Number(m.homeScore);
  const as = Number(m.awayScore);
  const homeWin = Number.isFinite(hs) && Number.isFinite(as) && hs > as;
  const awayWin = Number.isFinite(hs) && Number.isFinite(as) && as > hs;
  const hasMu = isManUtdMatch(m);
  const homeIsMu = isManUtdName(m.home);
  const awayIsMu = isManUtdName(m.away);
  const homeUri = logoMap.get(m.homeLogo) || "";
  const awayUri = logoMap.get(m.awayLogo) || "";

  const rowBg = hasMu ? "#fff5f5" : idx % 2 === 1 ? "#f8fafc" : "#ffffff";

  return h(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      padding: "13px 12px",
      borderBottom: isLast ? "none" : "1px solid #e2e8f0",
      backgroundColor: rowBg,
      gap: 8,
    },
    [
      // Compact left time + FT badge column
      h(
        "div",
        {
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          width: 48,
          gap: 3,
          flexShrink: 0,
        },
        [
          m.isYesterday && m.vnDateKey
            ? h(
                "div",
                {
                  display: "flex",
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: "#64748b",
                  lineHeight: 1,
                },
                formatVnDayMonth(m.vnDateKey)
              )
            : null,
          h(
            "div",
            {
              display: "flex",
              fontSize: 13.5,
              fontWeight: 700,
              color: "#475569",
              lineHeight: 1.1,
            },
            formatVnTime(m.dateIso)
          ),
          h(
            "div",
            {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "2px 7px",
              borderRadius: 5,
              backgroundColor: "#dcfce7",
              color: "#15803d",
              fontSize: 11,
              fontWeight: 700,
              lineHeight: 1.1,
            },
            "FT"
          ),
        ]
      ),

      // Broadcast scoreboard: [Home] [HomeLogo] [ SCORE ] [AwayLogo] [Away]
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          flex: 1,
          gap: 8,
        },
        [
          // Home side (right-aligned)
          h(
            "div",
            {
              display: "flex",
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 7,
            },
            [
              homeIsMu ? muBadge() : null,
              h(
                "div",
                {
                  display: "flex",
                  textAlign: "right",
                  justifyContent: "flex-end",
                  fontSize: 18.5,
                  fontWeight: homeWin ? 700 : 600,
                  color: homeWin ? "#0f172a" : awayWin ? "#64748b" : "#1e293b",
                  lineHeight: 1.2,
                },
                m.home
              ),
              teamLogoEl(homeUri, 26),
            ]
          ),

          // Vibrant Ocean Blue score badge (replaces dark black pill)
          h(
            "div",
            {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 84,
              padding: "6px 12px",
              borderRadius: 11,
              backgroundColor: "#0284c7",
              border: "1.5px solid #0369a1",
              color: "#ffffff",
              fontSize: 22.5,
              fontWeight: 700,
              letterSpacing: "0.04em",
              lineHeight: 1.1,
              flexShrink: 0,
            },
            `${m.homeScore ?? 0} - ${m.awayScore ?? 0}`
          ),

          // Away side (left-aligned)
          h(
            "div",
            {
              display: "flex",
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "flex-start",
              gap: 7,
            },
            [
              teamLogoEl(awayUri, 26),
              h(
                "div",
                {
                  display: "flex",
                  textAlign: "left",
                  justifyContent: "flex-start",
                  fontSize: 18.5,
                  fontWeight: awayWin ? 700 : 600,
                  color: awayWin ? "#0f172a" : homeWin ? "#64748b" : "#1e293b",
                  lineHeight: 1.2,
                },
                m.away
              ),
              awayIsMu ? muBadge() : null,
            ]
          ),
        ]
      ),
    ]
  );
}

function renderLiveRow(m, isLast, logoMap) {
  const homeIsMu = isManUtdName(m.home);
  const awayIsMu = isManUtdName(m.away);
  const homeUri = logoMap.get(m.homeLogo) || "";
  const awayUri = logoMap.get(m.awayLogo) || "";

  return h(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      padding: "13px 12px",
      borderBottom: isLast ? "none" : "1px solid #fecaca",
      backgroundColor: "#fef2f2",
      gap: 8,
    },
    [
      h(
        "div",
        {
          display: "flex",
          width: 48,
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        },
        [
          h(
            "div",
            {
              display: "flex",
              padding: "4px 7px",
              borderRadius: 6,
              backgroundColor: "#dc2626",
              color: "#ffffff",
              fontSize: 11.5,
              fontWeight: 700,
            },
            "LIVE"
          ),
        ]
      ),
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          flex: 1,
          gap: 8,
        },
        [
          h(
            "div",
            {
              display: "flex",
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 7,
            },
            [
              homeIsMu ? muBadge() : null,
              h(
                "div",
                {
                  display: "flex",
                  textAlign: "right",
                  justifyContent: "flex-end",
                  fontSize: 18.5,
                  fontWeight: 700,
                  color: "#0f172a",
                },
                m.home
              ),
              teamLogoEl(homeUri, 26),
            ]
          ),
          h(
            "div",
            {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 84,
              padding: "6px 12px",
              borderRadius: 11,
              backgroundColor: "#dc2626",
              color: "#ffffff",
              fontSize: 22.5,
              fontWeight: 700,
              letterSpacing: "0.04em",
              flexShrink: 0,
            },
            `${m.homeScore ?? 0} - ${m.awayScore ?? 0}`
          ),
          h(
            "div",
            {
              display: "flex",
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "flex-start",
              gap: 7,
            },
            [
              teamLogoEl(awayUri, 26),
              h(
                "div",
                {
                  display: "flex",
                  textAlign: "left",
                  justifyContent: "flex-start",
                  fontSize: 18.5,
                  fontWeight: 700,
                  color: "#0f172a",
                },
                m.away
              ),
              awayIsMu ? muBadge() : null,
            ]
          ),
        ]
      ),
    ]
  );
}

function renderUpcomingRow(m, idx, isLast, logoMap) {
  const hasMu = isManUtdMatch(m);
  const rowBg = hasMu ? "#fff5f5" : idx % 2 === 1 ? "#f8fafc" : "#ffffff";
  const homeUri = logoMap.get(m.homeLogo) || "";
  const awayUri = logoMap.get(m.awayLogo) || "";
  const oddsChips = [];

  if (m.ahLabel) {
    oddsChips.push(
      h(
        "div",
        {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minWidth: 142,
          padding: "6px 13px",
          borderRadius: 8,
          backgroundColor: "#f0f9ff",
          border: "1.5px solid #7dd3fc",
          color: "#0369a1",
          fontSize: 15.5,
          fontWeight: 700,
        },
        `Chấp ${m.ahLabel}`
      )
    );
  }
  if (m.ouLabel) {
    oddsChips.push(
      h(
        "div",
        {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minWidth: 116,
          padding: "6px 13px",
          borderRadius: 8,
          backgroundColor: "#ecfdf5",
          border: "1.5px solid #6ee7b7",
          color: "#065f46",
          fontSize: 15.5,
          fontWeight: 700,
        },
        `T/X ${m.ouLabel}`
      )
    );
  }

  return h(
    "div",
    {
      display: "flex",
      flexDirection: "column",
      padding: "14px 14px",
      borderBottom: isLast ? "none" : "1px solid #e2e8f0",
      backgroundColor: rowBg,
      gap: 9,
    },
    [
      // Top line: Big kickoff badge + team logos & extra-large matchup
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
        },
        [
          h(
            "div",
            {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 70,
              padding: "6px 10px",
              borderRadius: 9,
              backgroundColor: "#fff7ed",
              border: "1.5px solid #fdba74",
              color: "#c2410c",
              fontSize: 17,
              fontWeight: 700,
              flexShrink: 0,
            },
            formatVnTime(m.dateIso)
          ),
          h(
            "div",
            {
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              flex: 1,
              gap: 7,
              flexWrap: "wrap",
            },
            [
              teamLogoEl(homeUri, 26),
              h(
                "div",
                {
                  display: "flex",
                  fontSize: 19.5,
                  fontWeight: 700,
                  color: "#0f172a",
                  lineHeight: 1.2,
                },
                m.home
              ),
              h(
                "div",
                {
                  display: "flex",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "#94a3b8",
                  padding: "0 2px",
                },
                "vs"
              ),
              teamLogoEl(awayUri, 26),
              h(
                "div",
                {
                  display: "flex",
                  fontSize: 19.5,
                  fontWeight: 700,
                  color: "#0f172a",
                  lineHeight: 1.2,
                },
                m.away
              ),
              hasMu ? muBadge() : null,
            ]
          ),
        ]
      ),

      // Second line: Extra-large high-contrast odds chips aligned under matchup
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          paddingLeft: 80,
          gap: 8,
        },
        oddsChips.length > 0
          ? oddsChips
          : [
              h(
                "div",
                {
                  display: "flex",
                  fontSize: 14.5,
                  color: "#94a3b8",
                  fontWeight: 600,
                },
                "Đang cập nhật tỷ lệ kèo"
              ),
            ]
      ),
    ]
  );
}

function renderSectionCard(sec, logoMap) {
  const isResultsOnly = sec.matches.length > 0 && sec.matches.every((m) => m.isFinished);
  const headerBg = isResultsOnly ? "#065f46" : "#0f766e";
  const accentBar = isResultsOnly ? "#10b981" : "#14b8a6";

  // Group by league preserving priority order
  const byLeague = new Map();
  sec.matches.forEach((m) => {
    if (!byLeague.has(m.leagueKey)) {
      byLeague.set(m.leagueKey, { name: m.leagueName, priority: m.leaguePriority, items: [] });
    }
    byLeague.get(m.leagueKey).items.push(m);
  });
  const leagues = Array.from(byLeague.values()).sort((a, b) => a.priority - b.priority);

  const leagueBlocks = [];
  if (leagues.length === 0) {
    leagueBlocks.push(
      h(
        "div",
        {
          display: "flex",
          padding: "24px 16px",
          justifyContent: "center",
          color: "#64748b",
          fontSize: 16.5,
          fontWeight: 600,
        },
        "Không có trận đấu nào thuộc các giải theo dõi."
      )
    );
  } else {
    leagues.forEach((g) => {
      leagueBlocks.push(
        h(
          "div",
          {
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 14px",
            backgroundColor: "#f1f5f9",
            borderBottom: "1px solid #cbd5e1",
          },
          [
            h(
              "div",
              {
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              },
              [
                h("div", {
                  display: "flex",
                  width: 5,
                  height: 17,
                  borderRadius: 3,
                  backgroundColor: accentBar,
                }),
                h(
                  "div",
                  {
                    display: "flex",
                    fontSize: 15,
                    fontWeight: 700,
                    color: "#1e293b",
                    letterSpacing: "0.04em",
                    textTransform: "uppercase",
                  },
                  g.name
                ),
              ]
            ),
            h(
              "div",
              {
                display: "flex",
                fontSize: 14,
                fontWeight: 700,
                color: "#475569",
              },
              `${g.items.length} trận`
            ),
          ]
        )
      );

      g.items.forEach((m, idx) => {
        const isLast = idx === g.items.length - 1;
        if (m.isFinished) leagueBlocks.push(renderFinishedRow(m, idx, isLast, logoMap));
        else if (m.isLive) leagueBlocks.push(renderLiveRow(m, isLast, logoMap));
        else leagueBlocks.push(renderUpcomingRow(m, idx, isLast, logoMap));
      });
    });
  }

  const titleText =
    sec.title ||
    `${sec.badge || (isResultsOnly ? "KẾT QUẢ" : "LỊCH THI ĐẤU")} · ${sec.label} (${formatVnDateLabel(sec.dateStr)})`;

  return h(
    "div",
    {
      display: "flex",
      flexDirection: "column",
      backgroundColor: "#ffffff",
      borderRadius: 16,
      border: "1.5px solid #cbd5e1",
      overflow: "hidden",
    },
    [
      // Bold high-contrast section header bar
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 16px",
          backgroundColor: headerBg,
          gap: 10,
        },
        [
          h(
            "div",
            {
              display: "flex",
              fontSize: 19.5,
              fontWeight: 700,
              color: "#ffffff",
              letterSpacing: "0.01em",
            },
            titleText
          ),
          h(
            "div",
            {
              display: "flex",
              padding: "4px 12px",
              borderRadius: 999,
              backgroundColor: "rgba(255, 255, 255, 0.22)",
              color: "#ffffff",
              fontSize: 14.5,
              fontWeight: 700,
              flexShrink: 0,
            },
            `${sec.matches.length} trận`
          ),
        ]
      ),
      ...leagueBlocks,
    ]
  );
}

/**
 * Render structured digest sections to a crisp 2x Retina mobile-first PNG Buffer (1120px wide).
 * @param {object} digest - Result from buildDailyDigest() containing `sections`
 * @returns {Promise<Buffer>}
 */
export async function renderDigestPng(digest) {
  const sections = Array.isArray(digest?.sections) ? digest.sections : [];
  const logoMap = await preloadLogos(sections);

  const root = h(
    "div",
    {
      display: "flex",
      flexDirection: "column",
      width: 560,
      padding: 12,
      gap: 14,
      backgroundColor: "#dbe4ee",
      fontFamily: "Be Vietnam Pro",
    },
    sections.map((sec) => renderSectionCard(sec, logoMap))
  );

  const svg = await satori(root, {
    width: 560,
    fonts: loadFonts(),
  });

  const resvg = new Resvg(svg, {
    fitTo: {
      mode: "width",
      value: 1120,
    },
  });
  const pngData = resvg.render();
  return pngData.asPng();
}
