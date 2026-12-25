import type { ContributionsStats, RepositoriesStats } from "../../stats/types.ts";
import { drawContributionChart } from "../chart.ts";
import { SvgDocument } from "../svg.ts";
import { drawText, wrapText } from "../text.ts";
import { LAYOUT, PALETTES, type Theme, type Viewport } from "../tokens.ts";
import { drawSectionHeading, type GeneratedSvgAsset, type RenderContext } from "./shared.ts";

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
  const contentW = width - padX * 2;

  const showNote = ctx.config.ignore.show_note && stats.hasExclusions;
  const showLangs = ctx.config.auto.languages.show && repoStats.languages.length > 0;
  const showRecent = ctx.config.auto.recent_repos.show && repoStats.recentRepos.length > 0;

  let extraH = 0;
  if (showNote) extraH += 22;
  if (showLangs) extraH += 28;
  if (showRecent) extraH += 28;

  const headingOffsetY = 80;
  const baseH = (isWide ? 286 : 316) + headingOffsetY;
  const height = baseH + extraH;

  const doc = new SvgDocument(width, height);
  doc.addDotCanvas(palette);

  // Merged section heading ("• 这一年") inside the same dot-grid canvas
  drawSectionHeading(doc, ctx, ctx.config.labels.year, "year", theme, viewport, 0);

  // Header metrics row directly on editorial dot-grid paper
  const headerY = headingOffsetY + 28;
  const totalText = `共 ${stats.total.toLocaleString("en-US")} 次贡献`;
  drawText(doc, ctx.fonts, {
    text: totalText,
    role: "body",
    fontSize: isWide ? 21 : 18,
    x: padX,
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
      x: width - padX,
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
      x: padX,
      y: headerY + 20,
      fill: palette.inkMuted,
      contextLabel: "year.window",
    });
  }

  // Peak complete week sub-line
  const subY = isWide ? headerY + 23 : headerY + 41;
  const peakLabel = stats.peakWeek
    ? `最高完整周 ${stats.peakWeek.total.toLocaleString("en-US")} 次 (${stats.peakWeek.startDate})`
    : "无有效完整周峰值";
  drawText(doc, ctx.fonts, {
    text: peakLabel,
    role: "body",
    fontSize: isWide ? 13 : 12,
    x: padX,
    y: subY,
    fill: palette.inkSecondary,
    contextLabel: "year.peak_week",
  });

  // Chart area
  const chartTop = subY + 14;
  const chartH = 195;
  drawContributionChart(
    doc,
    ctx.fonts,
    stats,
    {
      x: padX,
      y: chartTop,
      width: contentW,
      height: chartH,
    },
    palette,
    !isWide,
  );

  // Optional bottom metadata lines
  let footerY = chartTop + chartH + 16;

  if (showNote) {
    drawText(doc, ctx.fonts, {
      text: "已排除部分统计",
      role: "body",
      fontSize: 12,
      x: padX,
      y: footerY,
      fill: palette.inkMuted,
      contextLabel: "year.ignore_note",
    });
    footerY += 22;
  }

  if (showLangs) {
    const langSummary = `常用语言：${repoStats.languages.map((l) => `${l.name} ${l.percent}%`).join(" · ")}`;
    const wrapped = wrapText(ctx.fonts, langSummary, "body", 12, contentW, "year.languages");
    drawText(doc, ctx.fonts, {
      text: wrapped[0] ?? langSummary,
      role: "body",
      fontSize: 12,
      x: padX,
      y: footerY,
      fill: palette.inkSecondary,
      contextLabel: "year.languages",
    });
    footerY += 26;
  }

  if (showRecent) {
    const recentSummary = `最近活跃：${repoStats.recentRepos.map((r) => r.repo).join(" · ")}`;
    const wrapped = wrapText(ctx.fonts, recentSummary, "body", 12, contentW, "year.recent_repos");
    drawText(doc, ctx.fonts, {
      text: wrapped[0] ?? recentSummary,
      role: "body",
      fontSize: 12,
      x: padX,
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
        relPath: `assets/generated/year/contributions/${suffix}`,
        content: renderYearContributionsSvg(ctx, stats, repoStats, theme, viewport),
      });
    }
  }

  return assets;
}
