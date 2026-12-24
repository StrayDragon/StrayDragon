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
  const innerPadX = isWide ? 24 : 18;
  const cardX = padX;
  const cardW = width - padX * 2;
  const textX = cardX + innerPadX;
  const descMaxW = cardW - innerPadX * 2;

  const titleSize = isWide ? 19 : 17;
  const descSize = isWide ? 14 : 13;
  const lineH = descSize + 8;

  const descLines = wrapText(
    ctx.fonts,
    item.description,
    "body",
    descSize,
    descMaxW,
    `featured.items[${item.repo}].description`,
  );

  const cardTop = 6;
  const titleY = cardTop + 34;
  const descStartY = titleY + 26;
  const cardH = Math.max(isWide ? 92 : 112, descStartY - cardTop + descLines.length * lineH + 16);
  const height = cardH + cardTop * 2;

  const doc = new SvgDocument(width, height);
  doc.addDotCanvas(palette);

  // Card background
  doc.add(
    `<rect x="${r2(cardX)}" y="${r2(cardTop)}" width="${r2(cardW)}" height="${r2(cardH)}" rx="12" fill="${palette.chipBg}" stroke="${palette.chipBorder}" stroke-width="1.2"/>`,
  );

  // Accent dot + repo name
  doc.add(
    `<circle cx="${r2(textX + 4)}" cy="${r2(titleY - 6)}" r="4" fill="${palette.accentGraphic}"/>`,
  );
  drawText(doc, ctx.fonts, {
    text: item.repo,
    role: "body",
    fontSize: titleSize,
    x: textX + 16,
    y: titleY,
    fill: palette.accentText,
    contextLabel: `featured.items[${item.repo}].repo`,
  });

  // Real-time star count on the right (when showStars === true)
  if (item.showStars) {
    const starLabel = `★ ${item.stars.toLocaleString("en-US")}`;
    drawText(doc, ctx.fonts, {
      text: starLabel,
      role: "mono",
      fontSize: 13,
      x: cardX + cardW - innerPadX,
      y: titleY - 1,
      fill: palette.inkMuted,
      align: "right",
      contextLabel: `featured.items[${item.repo}].stars`,
    });
  }

  // Wrapped description
  descLines.forEach((line, idx) => {
    drawText(doc, ctx.fonts, {
      text: line,
      role: "body",
      fontSize: descSize,
      x: textX,
      y: descStartY + idx * lineH,
      fill: palette.inkSecondary,
      contextLabel: `featured.items[${item.repo}].description`,
    });
  });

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
