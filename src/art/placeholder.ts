import type { FontRegistry, FontRole } from "../render/fonts.ts";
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

function fitFontSize(
  fonts: FontRegistry,
  text: string,
  role: FontRole,
  preferred: number,
  minSize: number,
  maxWidth: number,
  contextLabel: string,
): number {
  const measured = fonts.measureWidth(text, role, preferred, contextLabel);
  if (measured <= maxWidth || measured === 0) return preferred;
  const scaled = (preferred * maxWidth) / measured;
  return Math.max(minSize, Math.floor(scaled * 10) / 10);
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
  doc.addStyle(
    "@keyframes phPulse{0%,100%{opacity:.45}50%{opacity:1}}.ph-dot{animation:phPulse 3s ease-in-out infinite}",
  );

  const rx = 12;
  doc.add(
    `<rect x="${r2(rect.x)}" y="${r2(rect.y)}" width="${r2(rect.width)}" height="${r2(rect.height)}" rx="${rx}" fill="${palette.placeholderBg}" stroke="${palette.placeholderBorder}" stroke-width="1.5" stroke-dasharray="6 6"/>`,
  );

  doc.add(
    `<circle class="ph-dot" cx="${r2(rect.x + 18)}" cy="${r2(rect.y + 18)}" r="4" fill="${palette.accentGraphic}"/>`,
  );

  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;
  const maxInnerW = Math.max(60, rect.width - 28);

  const titleText = `素材占位 · ${slot.label}`;
  const pathText = `assets/art/${slot.dir}/${theme}.svg`;
  const titleSize = fitFontSize(
    fonts,
    titleText,
    "body",
    rect.width < 260 ? 14 : 17,
    10,
    maxInnerW,
    `art.${slot.key}.placeholder`,
  );
  const subSize = fitFontSize(
    fonts,
    pathText,
    "mono",
    rect.width < 260 ? 11 : 12.5,
    8.5,
    maxInnerW,
    `art.${slot.key}.placeholder_path`,
  );

  drawText(doc, fonts, {
    text: titleText,
    role: "body",
    fontSize: titleSize,
    x: centerX,
    y: centerY - 5,
    fill: palette.inkSecondary,
    align: "center",
    contextLabel: `art.${slot.key}.placeholder`,
  });

  drawText(doc, fonts, {
    text: pathText,
    role: "mono",
    fontSize: subSize,
    x: centerX,
    y: centerY + 17,
    fill: palette.inkMuted,
    align: "center",
    contextLabel: `art.${slot.key}.placeholder_path`,
  });
}
