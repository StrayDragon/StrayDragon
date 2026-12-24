import type { ContributionsStats, RepositoriesStats } from "../../stats/types.ts";
import { drawContributionChart } from "../chart.ts";
import { r2, SvgDocument } from "../svg.ts";
import { drawText, wrapText } from "../text.ts";
import { LAYOUT, PALETTES, type Theme, type Viewport } from "../tokens.ts";
import { type GeneratedSvgAsset, type RenderContext, renderSectionHeading } from "./shared.ts";

function renderYearContributionsSvg(
  ctx: RenderContext,
  stats: ContributionsStats,
  repoStats: RepositoriesStats,
  theme: Theme,
  viewport: Viewport,
): string {
  const palette = PALETTES[theme];
  const isWide = viewport === "wide";
  const width = isWide ? LAYOUT.wideWidth : LAYOUT.narrowWidth;
  const padX = isWide ? LAYOUT.padXWide : LAYOUT.padXNarrow;
  const cardX = padX;
  const cardW = width - padX * 2;
  const innerPadX = isWide ? 24 : 16;

  const showNote = ctx.config.ignore.show_note && stats.hasExclusions;
  const showLangs = ctx.config.auto.languages.show && repoStats.languages.length > 0;
  const showRecent = ctx.config.auto.recent_repos.show && repoStats.recentRepos.length > 0;

  let extraH = 0;
  if (showNote) extraH += 22;
  if (showLangs) extraH += 28;
  if (showRecent) extraH += 28;

  const baseH = isWide ? 300 : 330;
  const height = baseH + extraH;
  const cardTop = 6;
  const cardH = height - cardTop * 2;

  const doc = new SvgDocument(width, height);
  doc.addDotCanvas(palette);

  doc.add(
    `<rect x="${r2(cardX)}" y="${r2(cardTop)}" width="${r2(cardW)}" height="${r2(cardH)}" rx="12" fill="${palette.chipBg}" stroke="${palette.chipBorder}" stroke-width="1.2"/>`,
  );

  // Header metrics row
  const headerY = cardTop + 32;
  const totalText = `共 ${stats.total.toLocaleString("en-US")} 次贡献`;
  drawText(doc, ctx.fonts, {
    text: totalText,
    role: "body",
    fontSize: isWide ? 20 : 17,
    x: cardX + innerPadX,
    y: headerY,
    fill: palette.inkPrimary,
    contextLabel: "year.total",
  });

  const windowText = `${stats.window.from} ~ ${stats.window.to}`;
  if (isWide) {
    drawText(doc, ctx.fonts, {
      text: windowText,
      role: "mono",
      fontSize: 12,
      x: cardX + cardW - innerPadX,
      y: headerY - 2,
      fill: palette.inkMuted,
      align: "right",
      contextLabel: "year.window",
    });
  } else {
    drawText(doc, ctx.fonts, {
      text: windowText,
      role: "mono",
      fontSize: 11,
      x: cardX + innerPadX,
      y: headerY + 20,
      fill: palette.inkMuted,
      contextLabel: "year.window",
    });
  }

  // Peak complete week sub-line
  const subY = isWide ? headerY + 22 : headerY + 40;
  const peakLabel = stats.peakWeek
    ? `最高完整周 ${stats.peakWeek.total.toLocaleString("en-US")} 次 (${stats.peakWeek.startDate})`
    : "无有效完整周峰值";
  drawText(doc, ctx.fonts, {
    text: peakLabel,
    role: "body",
    fontSize: isWide ? 13 : 12,
    x: cardX + innerPadX,
    y: subY,
    fill: palette.inkSecondary,
    contextLabel: "year.peak_week",
  });

  // Chart area
  const chartTop = subY + 14;
  const chartH = isWide ? 195 : 195;
  drawContributionChart(
    doc,
    ctx.fonts,
    stats,
    {
      x: cardX + innerPadX,
      y: chartTop,
      width: cardW - innerPadX * 2,
      height: chartH,
    },
    palette,
    !isWide,
  );

  // Optional bottom metadata lines inside the card
  let footerY = chartTop + chartH + 16;

  if (showNote) {
    // PRD 6.4 & AC-14: ONLY generic note "已排除部分统计", never dates/thresholds/reasons/counts
    drawText(doc, ctx.fonts, {
      text: "已排除部分统计",
      role: "body",
      fontSize: 12,
      x: cardX + innerPadX,
      y: footerY,
      fill: palette.inkMuted,
      contextLabel: "year.ignore_note",
    });
    footerY += 22;
  }

  if (showLangs) {
    const langSummary = `常用语言：${repoStats.languages.map((l) => `${l.name} ${l.percent}%`).join(" · ")}`;
    const wrapped = wrapText(
      ctx.fonts,
      langSummary,
      "body",
      12,
      cardW - innerPadX * 2,
      "year.languages",
    );
    drawText(doc, ctx.fonts, {
      text: wrapped[0] ?? langSummary,
      role: "body",
      fontSize: 12,
      x: cardX + innerPadX,
      y: footerY,
      fill: palette.inkSecondary,
      contextLabel: "year.languages",
    });
    footerY += 26;
  }

  if (showRecent) {
    const recentSummary = `最近活跃：${repoStats.recentRepos.map((r) => r.repo).join(" · ")}`;
    const wrapped = wrapText(
      ctx.fonts,
      recentSummary,
      "body",
      12,
      cardW - innerPadX * 2,
      "year.recent_repos",
    );
    drawText(doc, ctx.fonts, {
      text: wrapped[0] ?? recentSummary,
      role: "body",
      fontSize: 12,
      x: cardX + innerPadX,
      y: footerY,
      fill: palette.inkSecondary,
      contextLabel: "year.recent_repos",
    });
  }

  return doc.toString();
}

export function renderYearBlock(
  ctx: RenderContext,
  stats: ContributionsStats | null,
  repoStats: RepositoriesStats,
): GeneratedSvgAsset[] {
  if (!ctx.config.sections.year || !stats) return [];

  const assets: GeneratedSvgAsset[] = [];

  for (const theme of ["light", "dark"] as Theme[]) {
    for (const viewport of ["wide", "narrow"] as Viewport[]) {
      const suffix = viewport === "wide" ? `${theme}.svg` : `narrow-${theme}.svg`;
      assets.push({
        relPath: `assets/generated/year/heading/${suffix}`,
        content: renderSectionHeading(ctx, ctx.config.labels.year, "year", theme, viewport),
      });
      assets.push({
        relPath: `assets/generated/year/contributions/${suffix}`,
        content: renderYearContributionsSvg(ctx, stats, repoStats, theme, viewport),
      });
    }
  }

  return assets;
}
