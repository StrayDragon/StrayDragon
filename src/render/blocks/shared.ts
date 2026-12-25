import { renderArtOrPlaceholder } from "../../art/placeholder.ts";
import { resolveArtSlot } from "../../art/slots.ts";
import type { ProfileConfig } from "../../config/schema.ts";
import { drawEditorialWave, drawSectionArtMotif } from "../art-motifs.ts";
import type { FontRegistry } from "../fonts.ts";
import { r2, SvgDocument } from "../svg.ts";
import { drawText } from "../text.ts";
import { LAYOUT, PALETTES, type Theme, type Viewport } from "../tokens.ts";

const SECTION_SUBTITLES: Record<string, string> = {
  featured: "some of my work",
  more_projects: "more projects",
  recent_activity: "what i'm up to",
  year: "recent year",
};

function formatTrackedTitle(title: string): string {
  const trimmed = title.trim();
  if (/^[\u4e00-\u9fff]{2,6}$/.test(trimmed)) {
    return trimmed.split("").join(" ");
  }
  return trimmed;
}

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
  const isWide = viewport === "wide";
  const width = isWide ? LAYOUT.wideWidth : LAYOUT.narrowWidth;
  const padX = isWide ? LAYOUT.padXWide : LAYOUT.padXNarrow;

  // Optional custom divider art slot override
  if (ctx.config.art.divider.enabled) {
    const resolved = resolveArtSlot(ctx.artRootDir, "divider", theme, viewport);
    if (resolved.kind === "art") {
      renderArtOrPlaceholder(doc, ctx.fonts, resolved, {
        x: padX,
        y: offsetY + 6,
        width: width - padX * 2,
        height: 14,
      });
    }
  }

  // Editorial tracked Chinese title + delicate italic English subtitle
  const baselineY = offsetY + 62;
  const waveY = offsetY + 57;
  const displayTitle = formatTrackedTitle(title);
  const titleW = drawText(doc, ctx.fonts, {
    text: displayTitle,
    role: "body",
    fontSize: isWide ? 22 : 18,
    x: padX,
    y: baselineY,
    fill: palette.inkPrimary,
    contextLabel: `labels.${sectionKey}`,
  });

  const subtitle = SECTION_SUBTITLES[sectionKey];
  let subtitleEndX = padX + titleW;
  if (subtitle) {
    const subX = padX + titleW + (isWide ? 16 : 10);
    const subW = drawText(doc, ctx.fonts, {
      text: subtitle,
      role: "display",
      fontSize: isWide ? 15 : 13,
      x: subX,
      y: baselineY,
      fill: palette.inkSecondary,
      strokeWeight: 0.38,
      contextLabel: `labels.${sectionKey}.subtitle`,
    });
    subtitleEndX = subX + subW;
  }

  // Flowing blue sine wave + right-side nature/animal/tech origami vignette
  const waveStartX = subtitleEndX + (isWide ? 24 : 14);
  const waveEndX = width - padX;
  if (waveEndX - waveStartX > 28) {
    drawEditorialWave(doc, theme, waveStartX, waveEndX, waveY);
  }
  if (waveEndX - waveStartX >= 118) {
    drawSectionArtMotif(doc, sectionKey, theme, waveEndX, waveY);
  }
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
    strokeWeight: 0.22,
    contextLabel,
  });

  return doc.toString();
}
