import type { FontRegistry } from "../render/fonts.ts";
import { r2, type SvgDocument } from "../render/svg.ts";
import { drawText } from "../render/text.ts";
import { PALETTES, type Theme } from "../render/tokens.ts";
import type { ArtSlotSpec, ResolvedArtSlot } from "./slots.ts";

export interface EmbedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Renders either the validated art SVG (aspect-ratio preserved, never stretched)
 * or a current-theme placeholder matching PRD 5.4.
 */
export function renderArtOrPlaceholder(
  doc: SvgDocument,
  fonts: FontRegistry,
  resolved: ResolvedArtSlot,
  rect: EmbedRect,
): void {
  if (resolved.kind === "art") {
    doc.add(
      `<svg x="${r2(rect.x)}" y="${r2(rect.y)}" width="${r2(rect.width)}" height="${r2(rect.height)}" viewBox="${resolved.svg.viewBox}" preserveAspectRatio="xMidYMid meet">${resolved.svg.innerMarkup}</svg>`,
    );
    return;
  }

  const palette = PALETTES[resolved.theme];
  if (resolved.slot.placeholderMode === "blank") {
    return;
  }

  drawBoxPlaceholder(doc, fonts, resolved.slot, resolved.theme, rect, palette);
}

function drawBoxPlaceholder(
  doc: SvgDocument,
  fonts: FontRegistry,
  slot: ArtSlotSpec,
  theme: Theme,
  rect: EmbedRect,
  palette: (typeof PALETTES)[Theme],
): void {
  const rx = 12;
  doc.add(
    `<rect x="${r2(rect.x)}" y="${r2(rect.y)}" width="${r2(rect.width)}" height="${r2(rect.height)}" rx="${rx}" fill="${palette.placeholderBg}" stroke="${palette.placeholderBorder}" stroke-width="1.5" stroke-dasharray="6 6"/>`,
  );

  doc.add(
    `<circle cx="${r2(rect.x + 18)}" cy="${r2(rect.y + 18)}" r="4" fill="${palette.accentGraphic}"/>`,
  );

  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;
  const titleSize = rect.width < 260 ? 14 : 18;
  const subSize = rect.width < 260 ? 11 : 13;

  drawText(doc, fonts, {
    text: `素材占位 · ${slot.label}`,
    role: "body",
    fontSize: titleSize,
    x: centerX,
    y: centerY - 6,
    fill: palette.inkSecondary,
    align: "center",
    contextLabel: `art.${slot.key}.placeholder`,
  });

  drawText(doc, fonts, {
    text: `assets/art/${slot.dir}/${theme}.svg`,
    role: "mono",
    fontSize: subSize,
    x: centerX,
    y: centerY + 18,
    fill: palette.inkMuted,
    align: "center",
    contextLabel: `art.${slot.key}.placeholder_path`,
  });
}
