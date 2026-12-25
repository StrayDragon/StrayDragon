import { renderArtOrPlaceholder } from "../../art/placeholder.ts";
import { resolveArtSlot } from "../../art/slots.ts";
import type { ProfileConfig } from "../../config/schema.ts";
import type { FontRegistry } from "../fonts.ts";
import { r2, SvgDocument } from "../svg.ts";
import { drawText } from "../text.ts";
import { LAYOUT, PALETTES, type Theme, type Viewport } from "../tokens.ts";

export interface GeneratedSvgAsset {
  /** Path relative to repo root, e.g. assets/generated/header/main/light.svg */
  relPath: string;
  content: string;
}

export interface RenderContext {
  config: ProfileConfig;
  fonts: FontRegistry;
  artRootDir: string;
  warnings: Set<string>;
}

export function drawSectionHeading(
  doc: SvgDocument,
  ctx: RenderContext,
  title: string,
  sectionKey: string,
  theme: Theme,
  viewport: Viewport,
  offsetY = 0,
): void {
  const palette = PALETTES[theme];
  const width = viewport === "wide" ? LAYOUT.wideWidth : LAYOUT.narrowWidth;
  const padX = viewport === "wide" ? LAYOUT.padXWide : LAYOUT.padXNarrow;

  doc.addStyle(
    "@keyframes sDot{0%,100%{opacity:.55}50%{opacity:1}}.s-dot{animation:sDot 3.4s ease-in-out infinite}",
  );

  // Optional divider art slot across top
  if (ctx.config.art.divider.enabled) {
    const resolved = resolveArtSlot(ctx.artRootDir, "divider", theme, viewport);
    if (resolved.kind === "placeholder") {
      ctx.warnings.add(resolved.warning);
    }
    if (resolved.kind === "art") {
      renderArtOrPlaceholder(doc, ctx.fonts, resolved, {
        x: padX,
        y: offsetY + 6,
        width: width - padX * 2,
        height: 14,
      });
    } else {
      doc.add(
        `<line x1="${r2(padX)}" y1="${r2(offsetY + 14)}" x2="${r2(width - padX)}" y2="${r2(offsetY + 14)}" stroke="${palette.lineDivider}" stroke-width="1"/>`,
      );
    }
  } else {
    doc.add(
      `<line x1="${r2(padX)}" y1="${r2(offsetY + 14)}" x2="${r2(width - padX)}" y2="${r2(offsetY + 14)}" stroke="${palette.lineDivider}" stroke-width="1"/>`,
    );
  }

  // Pulsing accent dot + section title
  const dotY = offsetY + 44;
  doc.add(
    `<circle class="s-dot" cx="${r2(padX + 5)}" cy="${r2(dotY)}" r="4.5" fill="${palette.accentGraphic}"/>`,
  );
  drawText(doc, ctx.fonts, {
    text: title,
    role: "body",
    fontSize: viewport === "wide" ? 20 : 18,
    x: padX + 18,
    y: dotY + 6,
    fill: palette.inkPrimary,
    contextLabel: `labels.${sectionKey}`,
  });
}

export function renderSectionHeading(
  ctx: RenderContext,
  title: string,
  sectionKey: string,
  theme: Theme,
  viewport: Viewport,
): string {
  const palette = PALETTES[theme];
  const width = viewport === "wide" ? LAYOUT.wideWidth : LAYOUT.narrowWidth;
  const height = LAYOUT.headingHeight;

  const doc = new SvgDocument(width, height);
  doc.addDotCanvas(palette);
  drawSectionHeading(doc, ctx, title, sectionKey, theme, viewport, 0);

  return doc.toString();
}

export function renderPillLink(
  ctx: RenderContext,
  label: string,
  theme: Theme,
  contextLabel: string,
  accent: boolean,
): string {
  const palette = PALETTES[theme];
  const fontSize = 14;
  const textWidth = ctx.fonts.measureWidth(label, "body", fontSize, contextLabel);
  const padX = 16;
  const width = Math.max(64, Math.ceil(textWidth + padX * 2));
  const height = LAYOUT.chipHeight;

  const doc = new SvgDocument(width, height);
  doc.add(
    `<rect x="0.75" y="0.75" width="${r2(width - 1.5)}" height="${r2(height - 1.5)}" rx="16" fill="${palette.chipBg}" stroke="${palette.chipBorder}" stroke-width="1.2"/>`,
  );
  drawText(doc, ctx.fonts, {
    text: label,
    role: "body",
    fontSize,
    x: width / 2,
    y: height / 2 + 5,
    fill: accent ? palette.accentText : palette.inkPrimary,
    align: "center",
    contextLabel,
  });

  return doc.toString();
}
