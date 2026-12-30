/**
 * Server-side PNG Schedule & Results Card Renderer for Zalo Bot (sendPhoto)
 *
 * Uses Satori (Flexbox -> SVG) + @resvg/resvg-js (SVG -> 1.5x crisp PNG)
 * with bundled Be Vietnam Pro TTF fonts for 100% Vietnamese diacritic rendering.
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
    props.children = Array.isArray(children) ? children.filter((c) => c !== null && c !== undefined && c !== false) : children;
  }
  return { type, props };
}

function formatVnTime(isoStr) {
  const ts = Date.parse(isoStr);
  if (!Number.isFinite(ts)) return "--:--";
  const vn = new Date(ts + VN_OFFSET_MS);
  return `${String(vn.getUTCHours()).padStart(2, "0")}:${String(vn.getUTCMinutes()).padStart(2, "0")}`;
}

function formatVnDateLabel(dateStr) {
  const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateStr;
  const utc = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${VN_WEEKDAYS[utc.getUTCDay()]}, ${m[3]}/${m[2]}/${m[1]}`;
}

function isManUtdMatch(m) {
  return /man utd|manchester united/i.test(`${m.home} ${m.away}`);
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
      border: "1px solid #fca5a5",
      color: "#b91c1c",
      fontSize: 10.5,
      fontWeight: 700,
      letterSpacing: "0.02em",
      flexShrink: 0,
    },
    "MU"
  );
}

function renderFinishedRow(m, isLast) {
  const hs = Number(m.homeScore);
  const as = Number(m.awayScore);
  const homeWin = Number.isFinite(hs) && Number.isFinite(as) && hs > as;
  const awayWin = Number.isFinite(hs) && Number.isFinite(as) && as > hs;
  const hasMu = isManUtdMatch(m);

  return h(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      padding: "11px 16px",
      borderBottom: isLast ? "none" : "1px solid #f1f5f9",
      backgroundColor: hasMu ? "#fffbfb" : "#ffffff",
    },
    [
      // Left: Time + FT badge
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          width: 98,
          gap: 7,
          flexShrink: 0,
        },
        [
          h(
            "div",
            {
              display: "flex",
              fontSize: 13,
              fontWeight: 600,
              color: "#64748b",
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
            },
            "FT"
          ),
        ]
      ),

      // Center: Home [score] Away
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          flex: 1,
          gap: 12,
        },
        [
          h(
            "div",
            {
              display: "flex",
              flex: 1,
              justifyContent: "flex-end",
              textAlign: "right",
              fontSize: 15,
              fontWeight: homeWin ? 700 : 600,
              color: homeWin ? "#0f172a" : awayWin ? "#64748b" : "#1e293b",
            },
            m.home
          ),
          h(
            "div",
            {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 66,
              padding: "4px 12px",
              borderRadius: 8,
              backgroundColor: "#0f172a",
              color: "#ffffff",
              fontSize: 15,
              fontWeight: 700,
              letterSpacing: "0.03em",
            },
            `${m.homeScore ?? 0} - ${m.awayScore ?? 0}`
          ),
          h(
            "div",
            {
              display: "flex",
              flex: 1,
              justifyContent: "flex-start",
              textAlign: "left",
              fontSize: 15,
              fontWeight: awayWin ? 700 : 600,
              color: awayWin ? "#0f172a" : homeWin ? "#64748b" : "#1e293b",
            },
            m.away
          ),
        ]
      ),

      // Right balanced slot matching left 98px column so score pill is centered
      h(
        "div",
        {
          display: "flex",
          width: 98,
          justifyContent: "flex-end",
          flexShrink: 0,
        },
        hasMu ? [muBadge()] : []
      ),
    ]
  );
}

function renderLiveRow(m, isLast) {
  const hasMu = isManUtdMatch(m);
  return h(
    "div",
    {
      display: "flex",
      flexDirection: "row",
      alignItems: "center",
      padding: "11px 16px",
      borderBottom: isLast ? "none" : "1px solid #f1f5f9",
      backgroundColor: "#fef2f2",
    },
    [
      h(
        "div",
        {
          display: "flex",
          width: 98,
          alignItems: "center",
          flexShrink: 0,
        },
        [
          h(
            "div",
            {
              display: "flex",
              padding: "3px 8px",
              borderRadius: 6,
              backgroundColor: "#dc2626",
              color: "#ffffff",
              fontSize: 11,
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
          gap: 12,
        },
        [
          h(
            "div",
            {
              display: "flex",
              flex: 1,
              justifyContent: "flex-end",
              fontSize: 15,
              fontWeight: 700,
              color: "#0f172a",
            },
            m.home
          ),
          h(
            "div",
            {
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: 66,
              padding: "4px 12px",
              borderRadius: 8,
              backgroundColor: "#dc2626",
              color: "#ffffff",
              fontSize: 15,
              fontWeight: 700,
            },
            `${m.homeScore ?? 0} - ${m.awayScore ?? 0}`
          ),
          h(
            "div",
            {
              display: "flex",
              flex: 1,
              justifyContent: "flex-start",
              fontSize: 15,
              fontWeight: 700,
              color: "#0f172a",
            },
            m.away
          ),
        ]
      ),
      h(
        "div",
        {
          display: "flex",
          width: 98,
          justifyContent: "flex-end",
          flexShrink: 0,
        },
        hasMu ? [muBadge()] : []
      ),
    ]
  );
}

function renderUpcomingRow(m, isLast) {
  const hasMu = isManUtdMatch(m);
  const oddsChips = [];

  if (m.ahLabel) {
    oddsChips.push(
      h(
        "div",
        {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minWidth: 108,
          padding: "5px 9px",
          borderRadius: 7,
          backgroundColor: "#f1f5f9",
          border: "1px solid #cbd5e1",
          color: "#0f172a",
          fontSize: 12.5,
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
          minWidth: 88,
          padding: "5px 9px",
          borderRadius: 7,
          backgroundColor: "#ecfdf5",
          border: "1px solid #a7f3d0",
          color: "#065f46",
          fontSize: 12.5,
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
      flexDirection: "row",
      alignItems: "center",
      padding: "11px 16px",
      borderBottom: isLast ? "none" : "1px solid #f1f5f9",
      backgroundColor: hasMu ? "#fffbfb" : "#ffffff",
      gap: 12,
    },
    [
      // Kickoff time pill
      h(
        "div",
        {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 62,
          padding: "5px 0",
          borderRadius: 8,
          backgroundColor: "#fff7ed",
          border: "1px solid #fed7aa",
          color: "#c2410c",
          fontSize: 13.5,
          fontWeight: 700,
          flexShrink: 0,
        },
        formatVnTime(m.dateIso)
      ),

      // Match pairing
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
          h(
            "div",
            {
              display: "flex",
              fontSize: 15,
              fontWeight: 700,
              color: "#0f172a",
            },
            m.home
          ),
          h(
            "div",
            {
              display: "flex",
              fontSize: 12,
              fontWeight: 600,
              color: "#94a3b8",
            },
            "vs"
          ),
          h(
            "div",
            {
              display: "flex",
              fontSize: 15,
              fontWeight: 700,
              color: "#0f172a",
            },
            m.away
          ),
          hasMu ? muBadge() : null,
        ]
      ),

      // Right: Calibrated AH & O/U odds chips
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: 6,
          flexShrink: 0,
        },
        oddsChips.length > 0
          ? oddsChips
          : [
              h(
                "div",
                {
                  display: "flex",
                  fontSize: 12,
                  color: "#94a3b8",
                  fontWeight: 600,
                },
                "Đang cập nhật kèo"
              ),
            ]
      ),
    ]
  );
}

function renderSectionCard(sec) {
  const isResultsOnly = sec.matches.length > 0 && sec.matches.every((m) => m.isFinished);
  const accentBg = isResultsOnly ? "#15803d" : "#0f766e";
  const badgeBg = isResultsOnly ? "#dcfce7" : "#ccfbf1";
  const badgeText = isResultsOnly ? "#166534" : "#115e59";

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
          padding: "20px 16px",
          justifyContent: "center",
          color: "#64748b",
          fontSize: 14,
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
            padding: "8px 16px",
            backgroundColor: "#f8fafc",
            borderTop: "1px solid #e2e8f0",
            borderBottom: "1px solid #e2e8f0",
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
                  width: 4,
                  height: 14,
                  borderRadius: 2,
                  backgroundColor: accentBg,
                }),
                h(
                  "div",
                  {
                    display: "flex",
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: "#334155",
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
                fontSize: 12,
                fontWeight: 600,
                color: "#64748b",
              },
              `${g.items.length} trận`
            ),
          ]
        )
      );

      g.items.forEach((m, idx) => {
        const isLast = idx === g.items.length - 1;
        if (m.isFinished) leagueBlocks.push(renderFinishedRow(m, isLast));
        else if (m.isLive) leagueBlocks.push(renderLiveRow(m, isLast));
        else leagueBlocks.push(renderUpcomingRow(m, isLast));
      });
    });
  }

  return h(
    "div",
    {
      display: "flex",
      flexDirection: "column",
      backgroundColor: "#ffffff",
      borderRadius: 14,
      border: "1px solid #cbd5e1",
      overflow: "hidden",
    },
    [
      // Section header
      h(
        "div",
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "13px 16px",
          backgroundColor: "#ffffff",
        },
        [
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
                  padding: "4px 10px",
                  borderRadius: 7,
                  backgroundColor: accentBg,
                  color: "#ffffff",
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: "0.04em",
                },
                sec.badge || (isResultsOnly ? "KẾT QUẢ" : "LỊCH THI ĐẤU")
              ),
              h(
                "div",
                {
                  display: "flex",
                  fontSize: 16.5,
                  fontWeight: 700,
                  color: "#0f172a",
                },
                `${sec.label} · ${formatVnDateLabel(sec.dateStr)}`
              ),
            ]
          ),
          h(
            "div",
            {
              display: "flex",
              padding: "4px 10px",
              borderRadius: 999,
              backgroundColor: badgeBg,
              color: badgeText,
              fontSize: 12.5,
              fontWeight: 700,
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
 * Render structured digest sections to a high-DPI PNG Buffer.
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
      width: 760,
      padding: 18,
      gap: 14,
      backgroundColor: "#e2e8f0",
      fontFamily: "Be Vietnam Pro",
    },
    sections.map((sec) => renderSectionCard(sec))
  );

  const svg = await satori(root, {
    width: 760,
    fonts: loadFonts(),
  });

  const resvg = new Resvg(svg, {
    fitTo: {
      mode: "width",
      value: 1140,
    },
  });
  const pngData = resvg.render();
  return pngData.asPng();
}
