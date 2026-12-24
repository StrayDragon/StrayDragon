import type { ContributionsStats } from "../stats/types.ts";
import type { FontRegistry } from "./fonts.ts";
import { r2, type SvgDocument } from "./svg.ts";
import { drawText } from "./text.ts";
import type { ThemePalette } from "./tokens.ts";

export interface ChartRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
}

/**
 * Generates a smooth Catmull-Rom-style cubic Bezier SVG path clamped within [minY, maxY].
 */
function buildSmoothLinePath(points: Point[], minY: number, maxY: number): string {
  if (points.length === 0) return "";
  const first = points[0];
  if (!first) return "";
  if (points.length === 1) return `M ${r2(first.x)} ${r2(first.y)}`;

  const clamp = (v: number) => Math.max(minY, Math.min(maxY, v));
  const parts: string[] = [`M ${r2(first.x)} ${r2(first.y)}`];

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)] ?? first;
    const p1 = points[i] ?? first;
    const p2 = points[i + 1] ?? first;
    const p3 = points[Math.min(points.length - 1, i + 2)] ?? p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clamp(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clamp(p2.y - (p3.y - p1.y) / 6);

    parts.push(`C ${r2(cp1x)} ${r2(cp1y)}, ${r2(cp2x)} ${r2(cp2y)}, ${r2(p2.x)} ${r2(p2.y)}`);
  }

  return parts.join(" ");
}

export function drawContributionChart(
  doc: SvgDocument,
  fonts: FontRegistry,
  stats: ContributionsStats,
  rect: ChartRect,
  palette: ThemePalette,
  isNarrow: boolean,
): void {
  const yAxisW = isNarrow ? 34 : 42;
  const xAxisH = 22;
  const plotX = rect.x + yAxisW;
  const plotY = rect.y + 8;
  const plotW = Math.max(40, rect.width - yAxisW - 10);
  const plotH = Math.max(40, rect.height - xAxisH - 12);
  const baseY = plotY + plotH;

  doc.addStyle(
    "@keyframes cDraw{from{stroke-dashoffset:1000}to{stroke-dashoffset:0}}" +
      "@keyframes cArea{from{opacity:0}to{opacity:1}}" +
      "@keyframes cHalo{0%,100%{opacity:.18}50%{opacity:.55}}" +
      ".c-line{stroke-dasharray:1000;stroke-dashoffset:1000;animation:cDraw 1.6s cubic-bezier(.22,1,.36,1) .15s forwards}" +
      ".c-area{opacity:0;animation:cArea .9s ease-out .5s forwards}" +
      ".c-halo{animation:cHalo 2.6s ease-in-out infinite}",
  );

  // Area gradient def (deterministic id)
  doc.addDef(
    "chart-area-grad",
    `<linearGradient id="chart-area-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${palette.chartAreaTop}" stop-opacity="0.72"/><stop offset="100%" stop-color="${palette.chartAreaBottom}" stop-opacity="0.12"/></linearGradient>`,
  );

  // Horizontal grid lines & Y-axis ticks (0, mid, yMax)
  const ticks = [0, Math.round(stats.yMax / 2), stats.yMax];
  for (const val of ticks) {
    const ratio = stats.yMax > 0 ? val / stats.yMax : 0;
    const ty = baseY - ratio * plotH;
    doc.add(
      `<line x1="${r2(plotX)}" y1="${r2(ty)}" x2="${r2(plotX + plotW)}" y2="${r2(ty)}" stroke="${palette.lineDivider}" stroke-width="1" stroke-dasharray="${val === 0 ? "none" : "3 4"}"/>`,
    );
    drawText(doc, fonts, {
      text: String(val),
      role: "mono",
      fontSize: 10,
      x: plotX - 6,
      y: ty + 3.5,
      fill: palette.inkMuted,
      align: "right",
      contextLabel: "year.chart.yaxis",
    });
  }

  const weeks = stats.weeks;
  if (weeks.length === 0) return;

  const stepX = weeks.length > 1 ? plotW / (weeks.length - 1) : 0;
  const points: Point[] = weeks.map((w, idx) => {
    const x = plotX + idx * stepX;
    const ratio = stats.yMax > 0 ? Math.min(1, w.total / stats.yMax) : 0;
    const y = baseY - ratio * plotH;
    return { x, y };
  });

  const linePath = buildSmoothLinePath(points, plotY, baseY);
  const firstPt = points[0];
  const lastPt = points[points.length - 1];

  if (linePath && firstPt && lastPt) {
    const areaPath = `${linePath} L ${r2(lastPt.x)} ${r2(baseY)} L ${r2(firstPt.x)} ${r2(baseY)} Z`;
    doc.add(`<path class="c-area" d="${areaPath}" fill="url(#chart-area-grad)"/>`);
    doc.add(
      `<path class="c-line" pathLength="1000" d="${linePath}" stroke="${palette.chartLine}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    );
  }

  // Highlight peak complete week marker with pulsing halo (only if peakWeek exists)
  if (stats.peakWeek) {
    const peakIdx = weeks.findIndex((w) => w.startDate === stats.peakWeek?.startDate);
    const peakPt = peakIdx >= 0 ? points[peakIdx] : undefined;
    if (peakPt) {
      doc.add(
        `<circle class="c-halo" cx="${r2(peakPt.x)}" cy="${r2(peakPt.y)}" r="9.5" fill="${palette.accentGraphic}"/>`,
      );
      doc.add(
        `<circle cx="${r2(peakPt.x)}" cy="${r2(peakPt.y)}" r="4.5" fill="${palette.canvasBg}" stroke="${palette.accentGraphic}" stroke-width="2.2"/>`,
      );
    }
  }

  // Month labels along X-axis
  const labelStride = isNarrow ? 3 : 2;
  let lastMonth = "";
  let monthCounter = 0;
  weeks.forEach((w, idx) => {
    const ym = w.startDate.slice(0, 7);
    if (ym !== lastMonth) {
      lastMonth = ym;
      if (monthCounter % labelStride === 0) {
        const pt = points[idx];
        if (pt && pt.x <= plotX + plotW - 18) {
          drawText(doc, fonts, {
            text: ym.slice(5),
            role: "mono",
            fontSize: 10,
            x: pt.x,
            y: baseY + 15,
            fill: palette.inkMuted,
            align: "center",
            contextLabel: "year.chart.xaxis",
          });
        }
      }
      monthCounter++;
    }
  });
}
