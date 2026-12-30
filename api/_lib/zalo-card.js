/**
 * Server-side High-Contrast Mobile-First PNG Schedule & Results Card Renderer for Zalo Bot (sendPhoto)
 *
 * Designed specifically for crisp readability inside Zalo mobile chat bubbles without zooming:
 *  - Compact 580px logical width rendered at 2x Retina (1160px PNG)
 *  - Large 18-19px bold team names, 22px bold centered score badges, 14.5px high-contrast odds chips
 *  - Bundled Be Vietnam Pro TTF fonts for 100% Vietnamese diacritic accuracy
 */
import fs from "node:fs";
import path from "node:path";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const VN_OFFSET_MS = 7 * 3600 * 1000;
const VN_WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

let cachedFonts = null;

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

function h(type, style, children) {
  const props = {};
  if (style) props.style = style;
  if (children !== undefined && children !== null) {
    props.children = Array.isArray(children)
      ? children.filter((c) => c !== null && c !== undefined && c !== false)
      : children;
  }
  return { type, props };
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
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: "0.02em",
      flexShrink: 0,
    },
    "MU"
  );
}

function renderFinishedRow(m, idx, isLast) {
  const hs = Number(m.homeScore);
  const as = Number(m.awayScore);
  const homeWin = Number.isFinite(hs) && Number.isFinite(as) && hs > as;
  const awayWin = Number.isFinite(hs) && Number.isFinite(as) && as > hs;
  const hasMu = isManUtdMatch(m);
  const homeIsMu = isManUtdName(m.home);
  const awayIsMu = isManUtdName(m.away);

  const rowBg = hasMu ? "#fff5f5" : idx % 2 === 1 ? "#f8fafc" : "#ffffff";

  return h(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      padding: "13px 14px",
      borderBottom: isLast ? "none" : "1px solid #e2e8f0",
      backgroundColor: rowBg,
      gap: 10,
    },
    [
      // Compact left column: Time (+ short date if yesterday evening) stacked over FT badge
      h(
        "div",
        {
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          width: 56,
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
              fontSize: 13,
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
              fontSize: 10.5,
              fontWeight: 700,
              lineHeight: 1.1,
            },
            "FT"
          ),
        ]
      ),

      // Main scoreboard: Home [ SCORE ] Away
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          flex: 1,
          gap: 10,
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
              gap: 6,
            },
            [
              homeIsMu ? muBadge() : null,
              h(
                "div",
                {
                  display: "flex",
                  textAlign: "right",
                  justifyContent: "flex-end",
                  fontSize: 17.5,
                  fontWeight: homeWin ? 700 : 600,
                  color: homeWin ? "#0f172a" : awayWin ? "#64748b" : "#1e293b",
                  lineHeight: 1.2,
                },
                m.home
              ),
            ]
          ),

          // Big bold score pill
          h(
            "div",
            {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 82,
              padding: "6px 12px",
              borderRadius: 10,
              backgroundColor: "#0f172a",
              color: "#ffffff",
              fontSize: 21,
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
              gap: 6,
            },
            [
              h(
                "div",
                {
                  display: "flex",
                  textAlign: "left",
                  justifyContent: "flex-start",
                  fontSize: 17.5,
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

function renderLiveRow(m, isLast) {
  const homeIsMu = isManUtdName(m.home);
  const awayIsMu = isManUtdName(m.away);

  return h(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      padding: "13px 14px",
      borderBottom: isLast ? "none" : "1px solid #fecaca",
      backgroundColor: "#fef2f2",
      gap: 10,
    },
    [
      h(
        "div",
        {
          display: "flex",
          width: 56,
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        },
        [
          h(
            "div",
            {
              display: "flex",
              padding: "4px 8px",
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
          gap: 10,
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
              gap: 6,
            },
            [
              homeIsMu ? muBadge() : null,
              h(
                "div",
                {
                  display: "flex",
                  textAlign: "right",
                  justifyContent: "flex-end",
                  fontSize: 17.5,
                  fontWeight: 700,
                  color: "#0f172a",
                },
                m.home
              ),
            ]
          ),
          h(
            "div",
            {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 82,
              padding: "6px 12px",
              borderRadius: 10,
              backgroundColor: "#dc2626",
              color: "#ffffff",
              fontSize: 21,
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
              gap: 6,
            },
            [
              h(
                "div",
                {
                  display: "flex",
                  textAlign: "left",
                  justifyContent: "flex-start",
                  fontSize: 17.5,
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

function renderUpcomingRow(m, idx, isLast) {
  const hasMu = isManUtdMatch(m);
  const rowBg = hasMu ? "#fff5f5" : idx % 2 === 1 ? "#f8fafc" : "#ffffff";
  const oddsChips = [];

  if (m.ahLabel) {
    oddsChips.push(
      h(
        "div",
        {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minWidth: 132,
          padding: "5px 12px",
          borderRadius: 8,
          backgroundColor: "#f1f5f9",
          border: "1.5px solid #cbd5e1",
          color: "#0f172a",
          fontSize: 14.5,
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
          minWidth: 108,
          padding: "5px 12px",
          borderRadius: 8,
          backgroundColor: "#ecfdf5",
          border: "1.5px solid #6ee7b7",
          color: "#065f46",
          fontSize: 14.5,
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
      padding: "13px 15px",
      borderBottom: isLast ? "none" : "1px solid #e2e8f0",
      backgroundColor: rowBg,
      gap: 8,
    },
    [
      // Top line: Big kickoff time badge + large bold matchup
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: 11,
        },
        [
          h(
            "div",
            {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 68,
              padding: "5px 10px",
              borderRadius: 8,
              backgroundColor: "#fff7ed",
              border: "1.5px solid #fdba74",
              color: "#c2410c",
              fontSize: 16,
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
              gap: 8,
              flexWrap: "wrap",
            },
            [
              h(
                "div",
                {
                  display: "flex",
                  fontSize: 18.5,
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
                  fontSize: 13.5,
                  fontWeight: 600,
                  color: "#94a3b8",
                },
                "vs"
              ),
              h(
                "div",
                {
                  display: "flex",
                  fontSize: 18.5,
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

      // Second line: Large high-contrast calibrated odds chips aligned under matchup
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          paddingLeft: 79,
          gap: 8,
        },
        oddsChips.length > 0
          ? oddsChips
          : [
              h(
                "div",
                {
                  display: "flex",
                  fontSize: 13.5,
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

function renderSectionCard(sec) {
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
          fontSize: 15.5,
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
            padding: "9px 15px",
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
                  height: 16,
                  borderRadius: 3,
                  backgroundColor: accentBar,
                }),
                h(
                  "div",
                  {
                    display: "flex",
                    fontSize: 14,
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
                fontSize: 13,
                fontWeight: 600,
                color: "#475569",
              },
              `${g.items.length} trận`
            ),
          ]
        )
      );

      g.items.forEach((m, idx) => {
        const isLast = idx === g.items.length - 1;
        if (m.isFinished) leagueBlocks.push(renderFinishedRow(m, idx, isLast));
        else if (m.isLive) leagueBlocks.push(renderLiveRow(m, isLast));
        else leagueBlocks.push(renderUpcomingRow(m, idx, isLast));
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
              fontSize: 18,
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
              padding: "4px 11px",
              borderRadius: 999,
              backgroundColor: "rgba(255, 255, 255, 0.2)",
              color: "#ffffff",
              fontSize: 13.5,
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
 * Render structured digest sections to a crisp 2x Retina mobile-first PNG Buffer (1160px wide).
 * @param {object} digest - Result from buildDailyDigest() containing `sections`
 * @returns {Promise<Buffer>}
 */
export async function renderDigestPng(digest) {
  const sections = Array.isArray(digest?.sections) ? digest.sections : [];
  const root = h(
    "div",
    {
      display: "flex",
      flexDirection: "column",
      width: 580,
      padding: 14,
      gap: 14,
      backgroundColor: "#dbe4ee",
      fontFamily: "Be Vietnam Pro",
    },
    sections.map((sec) => renderSectionCard(sec))
  );

  const svg = await satori(root, {
    width: 580,
    fonts: loadFonts(),
  });

  const resvg = new Resvg(svg, {
    fitTo: {
      mode: "width",
      value: 1160,
    },
  });
  const pngData = resvg.render();
  return pngData.asPng();
}
