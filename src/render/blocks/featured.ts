import type { NormalizedFeaturedItem } from "../../stats/types.ts";
import { r2, SvgDocument } from "../svg.ts";
import { drawText, wrapText } from "../text.ts";
import { LAYOUT, PALETTES, type Theme, type Viewport } from "../tokens.ts";
import { type GeneratedSvgAsset, type RenderContext, renderSectionHeading } from "./shared.ts";

function renderFeaturedItemSvg(
  ctx: RenderContext,
  item: NormalizedFeaturedItem,
  theme: Theme,
  viewport: Viewport,
): string {
  const palette = PALETTES[theme];
  const isWide = viewport === "wide";
  const width = isWide ? LAYOUT.wideWidth : LAYOUT.narrowWidth;
  const padX = isWide ? LAYOUT.padXWide : LAYOUT.padXNarrow;
  const contentW = width - padX * 2;

  const titleSize = isWide ? 19 : 17;
  const descSize = isWide ? 14 : 13;
  const lineH = descSize + 8;

  const descLines = wrapText(
    ctx.fonts,
    item.description,
    "body",
    descSize,
    contentW - 18,
    `featured.items[${item.repo}].description`,
  );

  const titleY = isWide ? 32 : 30;
  const descStartY = titleY + 25;
  const height = Math.max(isWide ? 82 : 94, Math.ceil(descStartY + descLines.length * lineH + 10));

  const doc = new SvgDocument(width, height);
  doc.addDotCanvas(palette);
  doc.addStyle(
    "@keyframes fPulse{0%,100%{opacity:.55}50%{opacity:1}}.f-dot{animation:fPulse 3.2s ease-in-out infinite}",
  );

  // Pulsing accent dot + repo name
  doc.add(
    `<circle class="f-dot" cx="${r2(padX + 4)}" cy="${r2(titleY - 6)}" r="3.8" fill="${palette.accentGraphic}"/>`,
  );
  const titleX = padX + 18;
  const titleW = drawText(doc, ctx.fonts, {
    text: item.repo,
    role: "body",
    fontSize: titleSize,
    x: titleX,
    y: titleY,
    fill: palette.accentText,
    contextLabel: `featured.items[${item.repo}].repo`,
  });

  // Editorial dotted leader line + right-aligned star count
  if (item.showStars) {
    const starLabel = `★ ${item.stars.toLocaleString("en-US")}`;
    const starW = ctx.fonts.measureWidth(
      starLabel,
      "mono",
      13,
      `featured.items[${item.repo}].stars`,
    );
    const leaderStartX = titleX + titleW + 14;
    const leaderEndX = width - padX - starW - 14;
    if (leaderEndX - leaderStartX > 24) {
      doc.add(
        `<line x1="${r2(leaderStartX)}" y1="${r2(titleY - 5)}" x2="${r2(leaderEndX)}" y2="${r2(titleY - 5)}" stroke="${palette.lineDivider}" stroke-width="1.2" stroke-dasharray="1.5 5" stroke-linecap="round"/>`,
      );
    }
    drawText(doc, ctx.fonts, {
      text: starLabel,
      role: "mono",
      fontSize: 13,
      x: width - padX,
      y: titleY - 1,
      fill: palette.inkMuted,
      align: "right",
      contextLabel: `featured.items[${item.repo}].stars`,
    });
  }

  // Wrapped description aligned with repo title
  descLines.forEach((line, idx) => {
    drawText(doc, ctx.fonts, {
      text: line,
      role: "body",
      fontSize: descSize,
      x: titleX,
      y: descStartY + idx * lineH,
      fill: palette.inkSecondary,
      contextLabel: `featured.items[${item.repo}].description`,
    });
  });

  // Subtle editorial hairline separator at bottom
  doc.add(
    `<line x1="${r2(padX)}" y1="${r2(height - 1)}" x2="${r2(width - padX)}" y2="${r2(height - 1)}" stroke="${palette.lineDivider}" stroke-width="1" stroke-opacity="0.7"/>`,
  );

  return doc.toString();
}

export function renderFeaturedBlock(
  ctx: RenderContext,
  items: NormalizedFeaturedItem[],
): GeneratedSvgAsset[] {
  if (!ctx.config.sections.featured) return [];

  const assets: GeneratedSvgAsset[] = [];

  for (const theme of ["light", "dark"] as Theme[]) {
    for (const viewport of ["wide", "narrow"] as Viewport[]) {
      const suffix = viewport === "wide" ? `${theme}.svg` : `narrow-${theme}.svg`;
      assets.push({
        relPath: `assets/generated/featured/heading/${suffix}`,
        content: renderSectionHeading(ctx, ctx.config.labels.featured, "featured", theme, viewport),
      });

      for (const item of items) {
        assets.push({
          relPath: `assets/generated/featured/item-${item.repo}/${suffix}`,
          content: renderFeaturedItemSvg(ctx, item, theme, viewport),
        });
      }
    }
  }

  return assets;
}
