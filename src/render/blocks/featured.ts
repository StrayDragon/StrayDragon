import { sanitizeArtSvg } from "../../art/sanitize.ts";
import type { NormalizedFeaturedItem } from "../../stats/types.ts";
import { escapeXml, r2, SvgDocument } from "../svg.ts";
import { drawText, wrapText } from "../text.ts";
import { LAYOUT, PALETTES, type Theme, type Viewport } from "../tokens.ts";
import { type GeneratedSvgAsset, type RenderContext, renderSectionHeading } from "./shared.ts";

const LOGO_BOX_SIZE = 38;
const LOGO_INNER_SIZE = 26;
const LOGO_GAP = 14;

const MONOGRAM_TINTS: Record<Theme, ReadonlyArray<{ bg: string; fg: string; dot: string }>> = {
  light: [
    { bg: "#eef3fe", fg: "#325fd1", dot: "#7da2f0" },
    { bg: "#edf5f0", fg: "#356b54", dot: "#7ead94" },
    { bg: "#faf1ec", fg: "#a85f46", dot: "#e0a58d" },
    { bg: "#f1f0fa", fg: "#594db8", dot: "#9a91e0" },
  ],
  dark: [
    { bg: "#172238", fg: "#82a8ff", dot: "#4f74cc" },
    { bg: "#152620", fg: "#79c2a0", dot: "#417a62" },
    { bg: "#291d19", fg: "#e3a48c", dot: "#9c624d" },
    { bg: "#1e1c33", fg: "#a79ef2", dot: "#665db0" },
  ],
};

function pickMonogramTint(repo: string, theme: Theme): { bg: string; fg: string; dot: string } {
  let hash = 0;
  for (let i = 0; i < repo.length; i++) {
    hash = (hash * 31 + repo.charCodeAt(i)) >>> 0;
  }
  const list = MONOGRAM_TINTS[theme];
  const fallback = { bg: "#eef3fe", fg: "#325fd1", dot: "#7da2f0" };
  return list[hash % list.length] ?? list[0] ?? fallback;
}

function getRepoMonogram(repo: string): string {
  const parts = repo
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const first = parts[0];
  const second = parts[1];
  if (first && second) {
    return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
  }
  const clean = first ?? repo;
  return clean.slice(0, 2).toUpperCase();
}

function drawNormalizedProjectLogo(
  doc: SvgDocument,
  ctx: RenderContext,
  item: NormalizedFeaturedItem,
  theme: Theme,
  boxX: number,
  boxY: number,
): void {
  const palette = PALETTES[theme];
  const innerX = boxX + (LOGO_BOX_SIZE - LOGO_INNER_SIZE) / 2;
  const innerY = boxY + (LOGO_BOX_SIZE - LOGO_INNER_SIZE) / 2;

  if (item.logo) {
    // Standardized rounded icon container
    doc.add(
      `<rect x="${r2(boxX)}" y="${r2(boxY)}" width="${LOGO_BOX_SIZE}" height="${LOGO_BOX_SIZE}" rx="10" fill="${palette.chipBg}" stroke="${palette.chipBorder}" stroke-width="1.2"/>`,
    );

    if (item.logo.mediaType === "image/svg+xml") {
      try {
        const sanitized = sanitizeArtSvg(item.logo.data, {
          slotKey: `logo-${item.repo}`,
          filePath: item.logo.sourcePath,
          idPrefix: `lg-${item.repo.toLowerCase().replace(/[^a-z0-9-]/g, "-")}-`,
        });
        doc.add(
          `<svg x="${r2(innerX)}" y="${r2(innerY)}" width="${LOGO_INNER_SIZE}" height="${LOGO_INNER_SIZE}" viewBox="${escapeXml(sanitized.viewBox)}" preserveAspectRatio="xMidYMid meet">${sanitized.innerMarkup}</svg>`,
        );
        return;
      } catch {
        // Fall through to geometric monogram if cached SVG fails sanitization
      }
    } else {
      const clipId = `lc-${item.repo.toLowerCase().replace(/[^a-z0-9-]/g, "-")}`;
      doc.addDef(
        clipId,
        `<clipPath id="${clipId}"><rect x="${r2(innerX)}" y="${r2(innerY)}" width="${LOGO_INNER_SIZE}" height="${LOGO_INNER_SIZE}" rx="6"/></clipPath>`,
      );
      doc.add(
        `<image x="${r2(innerX)}" y="${r2(innerY)}" width="${LOGO_INNER_SIZE}" height="${LOGO_INNER_SIZE}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${clipId})" href="data:${item.logo.mediaType};base64,${item.logo.data}"/>`,
      );
      return;
    }
  }

  // Cohesive geometric monogram badge fallback (100% vector, zero <text>)
  const tint = pickMonogramTint(item.repo, theme);
  doc.add(
    `<rect x="${r2(boxX)}" y="${r2(boxY)}" width="${LOGO_BOX_SIZE}" height="${LOGO_BOX_SIZE}" rx="10" fill="${tint.bg}" stroke="${palette.chipBorder}" stroke-width="1.1"/>`,
  );
  // Subtle origami corner facet + pulsing tech dot
  doc.add(
    `<polygon points="${r2(boxX + LOGO_BOX_SIZE - 10)},${r2(boxY + 1)} ${r2(boxX + LOGO_BOX_SIZE - 1)},${r2(boxY + 1)} ${r2(boxX + LOGO_BOX_SIZE - 1)},${r2(boxY + 10)}" fill="${tint.dot}" opacity="0.28"/>`,
  );
  doc.add(
    `<circle class="f-dot" cx="${r2(boxX + LOGO_BOX_SIZE - 6.5)}" cy="${r2(boxY + 6.5)}" r="2.1" fill="${tint.dot}"/>`,
  );
  drawText(doc, ctx.fonts, {
    text: getRepoMonogram(item.repo),
    role: "mono",
    fontSize: 13.5,
    x: boxX + LOGO_BOX_SIZE / 2,
    y: boxY + LOGO_BOX_SIZE / 2 + 5,
    fill: tint.fg,
    align: "center",
    contextLabel: `featured.items[${item.repo}].monogram`,
  });
}

function renderFeaturedItemSvg(
  ctx: RenderContext,
  item: NormalizedFeaturedItem,
  theme: Theme,
  viewport: Viewport,
  index = 0,
): string {
  const palette = PALETTES[theme];
  const isWide = viewport === "wide";
  const width = isWide ? LAYOUT.wideWidth : LAYOUT.narrowWidth;
  const padX = isWide ? LAYOUT.padXWide : LAYOUT.padXNarrow;
  const contentW = width - padX * 2;
  const textOffset = LOGO_BOX_SIZE + LOGO_GAP;

  const titleSize = isWide ? 19 : 17;
  const descSize = isWide ? 14 : 13;
  const lineH = descSize + 8;

  const descLines = wrapText(
    ctx.fonts,
    item.description,
    "body",
    descSize,
    contentW - textOffset,
    `featured.items[${item.repo}].description`,
  );

  const titleY = isWide ? 31 : 29;
  const descStartY = titleY + 25;
  const height = Math.max(isWide ? 84 : 96, Math.ceil(descStartY + descLines.length * lineH + 10));

  const cardDelay = r2(0.08 + index * 0.11);
  const descDelay = r2(0.16 + index * 0.11);
  const lineDelay = r2(0.18 + index * 0.11);

  const doc = new SvgDocument(width, height);
  doc.addDotCanvas(palette);
  doc.addStyle(
    "@keyframes fPulse{0%,100%{opacity:.5}50%{opacity:1}}" +
      "@keyframes fRise{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:translateY(0)}}" +
      "@keyframes fLogo{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:scale(1)}}" +
      "@keyframes fFade{from{opacity:0}to{opacity:1}}" +
      "@keyframes fLineDraw{from{stroke-dashoffset:1000}to{stroke-dashoffset:0}}" +
      ".f-dot{animation:fPulse 3.2s ease-in-out infinite}" +
      `.f-card{animation:fRise .62s cubic-bezier(.22,1,.36,1) ${cardDelay}s both}` +
      `.f-logo{transform-box:fill-box;transform-origin:center;animation:fLogo .52s cubic-bezier(.22,1,.36,1) ${cardDelay}s both}` +
      `.f-desc{animation:fFade .5s ease-out ${descDelay}s both}` +
      `.f-line{stroke-dasharray:1000;stroke-dashoffset:1000;animation:fLineDraw .72s cubic-bezier(.22,1,.36,1) ${lineDelay}s forwards}`,
  );

  doc.add('<g class="f-card">');

  // Standardized 38x38 project logo (dynamic SVG/raster or cohesive geometric monogram)
  const logoY = Math.round((height - LOGO_BOX_SIZE) / 2) - 1;
  doc.add('<g class="f-logo">');
  drawNormalizedProjectLogo(doc, ctx, item, theme, padX, Math.max(14, logoY));
  doc.add("</g>");

  const titleX = padX + textOffset;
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
      className: "f-desc",
      contextLabel: `featured.items[${item.repo}].description`,
    });
  });

  doc.add("</g>");

  // Subtle editorial hairline separator at bottom (progressive left-to-right draw)
  doc.add(
    `<path class="f-line" pathLength="1000" d="M ${r2(padX)} ${r2(height - 1)} L ${r2(width - padX)} ${r2(height - 1)}" stroke="${palette.lineDivider}" stroke-width="1" stroke-opacity="0.7" fill="none"/>`,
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

      items.forEach((item, index) => {
        assets.push({
          relPath: `assets/generated/featured/item-${item.repo}/${suffix}`,
          content: renderFeaturedItemSvg(ctx, item, theme, viewport, index),
        });
      });
    }
  }

  return assets;
}
