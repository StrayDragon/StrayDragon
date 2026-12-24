import { renderArtOrPlaceholder } from "../../art/placeholder.ts";
import { resolveArtSlot } from "../../art/slots.ts";
import type { RawProfileData } from "../../stats/types.ts";
import { r2, SvgDocument } from "../svg.ts";
import { drawText, wrapText } from "../text.ts";
import { LAYOUT, PALETTES, type Theme, type Viewport } from "../tokens.ts";
import { type GeneratedSvgAsset, type RenderContext, renderPillLink } from "./shared.ts";

function renderHeaderMainSvg(
  ctx: RenderContext,
  profile: RawProfileData,
  theme: Theme,
  viewport: Viewport,
): string {
  const palette = PALETTES[theme];
  const isWide = viewport === "wide";
  const width = isWide ? LAYOUT.wideWidth : LAYOUT.narrowWidth;
  const padX = isWide ? LAYOUT.padXWide : LAYOUT.padXNarrow;
  const maxTextW = width - padX * 2;

  const titleSize = isWide ? 56 : 40;
  const identitySize = isWide ? 15 : 14;
  const zhSize = isWide ? 20 : 17;
  const enSize = isWide ? 15 : 14;
  const bioSize = isWide ? 14 : 13;
  const mottoSize = isWide ? 14 : 13;

  const identityParts = [profile.name, profile.location].filter((v): v is string =>
    Boolean(v && v.trim().length > 0),
  );
  const identityLine = identityParts.length > 0 ? identityParts.join(" · ") : null;

  const zhLines = wrapText(
    ctx.fonts,
    ctx.config.header.tagline_zh,
    "body",
    zhSize,
    maxTextW,
    "header.tagline_zh",
  );
  const enLines = wrapText(
    ctx.fonts,
    ctx.config.header.tagline_en,
    "body",
    enSize,
    maxTextW,
    "header.tagline_en",
  );
  const bioLines = profile.bio
    ? wrapText(ctx.fonts, profile.bio, "body", bioSize, maxTextW, "profile.bio")
    : [];
  const mottoLines = wrapText(
    ctx.fonts,
    ctx.config.header.motto,
    "display",
    mottoSize,
    maxTextW,
    "header.motto",
  );

  // Calculate dynamic height to guarantee zero clipping or overlap
  let cursorY = isWide ? 86 : 68;
  const titleY = cursorY;
  cursorY += 16; // underline slot area
  const underlineY = cursorY;
  cursorY += ctx.config.art.header_underline.enabled ? 24 : 12;

  let identityY: number | null = null;
  if (identityLine) {
    cursorY += 18;
    identityY = cursorY;
    cursorY += 14;
  }

  const zhStartY = cursorY + 24;
  cursorY = zhStartY + (zhLines.length - 1) * (zhSize + 10) + 18;

  const enStartY = cursorY + 14;
  cursorY = enStartY + (enLines.length - 1) * (enSize + 8) + 14;

  let bioStartY: number | null = null;
  if (bioLines.length > 0) {
    bioStartY = cursorY + 16;
    cursorY = bioStartY + (bioLines.length - 1) * (bioSize + 8) + 14;
  }

  const mottoStartY = cursorY + 16;
  cursorY = mottoStartY + (mottoLines.length - 1) * (mottoSize + 8) + 34;

  const height = Math.max(isWide ? 260 : 250, Math.ceil(cursorY));
  const doc = new SvgDocument(width, height);
  doc.addDotCanvas(palette);

  // Big italic owner login
  const titleWidth = drawText(doc, ctx.fonts, {
    text: profile.login,
    role: "display",
    fontSize: titleSize,
    x: padX,
    y: titleY,
    fill: palette.inkPrimary,
    contextLabel: "profile.login",
  });

  // Optional header_underline art slot
  if (ctx.config.art.header_underline.enabled) {
    const resolved = resolveArtSlot(ctx.artRootDir, "header_underline", theme, viewport);
    if (resolved.kind === "placeholder") {
      ctx.warnings.add(resolved.warning);
    }
    const ulWidth = Math.min(maxTextW, Math.max(180, titleWidth));
    if (resolved.kind === "art") {
      renderArtOrPlaceholder(doc, ctx.fonts, resolved, {
        x: padX,
        y: underlineY - 4,
        width: ulWidth,
        height: 18,
      });
    } else {
      // Clean theme accent underline token
      doc.add(
        `<line x1="${r2(padX)}" y1="${r2(underlineY + 4)}" x2="${r2(padX + Math.min(ulWidth, 240))}" y2="${r2(underlineY + 4)}" stroke="${palette.accentGraphic}" stroke-width="2.5" stroke-linecap="round"/>`,
      );
    }
  }

  // Optional "name · location" line
  if (identityLine && identityY !== null) {
    drawText(doc, ctx.fonts, {
      text: identityLine,
      role: "body",
      fontSize: identitySize,
      x: padX,
      y: identityY,
      fill: palette.inkMuted,
      contextLabel: "profile.identity",
    });
  }

  // Bilingual taglines
  zhLines.forEach((line, idx) => {
    drawText(doc, ctx.fonts, {
      text: line,
      role: "body",
      fontSize: zhSize,
      x: padX,
      y: zhStartY + idx * (zhSize + 10),
      fill: palette.inkPrimary,
      contextLabel: "header.tagline_zh",
    });
  });

  enLines.forEach((line, idx) => {
    drawText(doc, ctx.fonts, {
      text: line,
      role: "body",
      fontSize: enSize,
      x: padX,
      y: enStartY + idx * (enSize + 8),
      fill: palette.inkSecondary,
      contextLabel: "header.tagline_en",
    });
  });

  // Optional bio
  if (bioStartY !== null) {
    bioLines.forEach((line, idx) => {
      drawText(doc, ctx.fonts, {
        text: line,
        role: "body",
        fontSize: bioSize,
        x: padX,
        y: bioStartY + idx * (bioSize + 8),
        fill: palette.inkMuted,
        contextLabel: "profile.bio",
      });
    });
  }

  // Motto
  mottoLines.forEach((line, idx) => {
    drawText(doc, ctx.fonts, {
      text: line,
      role: "display",
      fontSize: mottoSize,
      x: padX,
      y: mottoStartY + idx * (mottoSize + 8),
      fill: palette.inkMuted,
      contextLabel: "header.motto",
    });
  });

  return doc.toString();
}

export function renderHeaderBlock(
  ctx: RenderContext,
  profile: RawProfileData,
): GeneratedSvgAsset[] {
  const assets: GeneratedSvgAsset[] = [];

  for (const theme of ["light", "dark"] as Theme[]) {
    assets.push({
      relPath: `assets/generated/header/main/${theme}.svg`,
      content: renderHeaderMainSvg(ctx, profile, theme, "wide"),
    });
    assets.push({
      relPath: `assets/generated/header/main/narrow-${theme}.svg`,
      content: renderHeaderMainSvg(ctx, profile, theme, "narrow"),
    });

    // Clickable blog link pill (no narrow variant, scales proportionally)
    assets.push({
      relPath: `assets/generated/header/blog-link/${theme}.svg`,
      content: renderPillLink(
        ctx,
        `${ctx.config.links.blog.label} →`,
        theme,
        "links.blog.label",
        true,
      ),
    });
  }

  return assets;
}
