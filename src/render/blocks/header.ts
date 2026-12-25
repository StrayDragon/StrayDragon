import { renderArtOrPlaceholder } from "../../art/placeholder.ts";
import { resolveArtSlot } from "../../art/slots.ts";
import type { HeroGreeting, RawProfileData } from "../../stats/types.ts";
import { drawHeaderConstellation } from "../art-motifs.ts";
import { r2, SvgDocument } from "../svg.ts";
import { drawText, wrapText } from "../text.ts";
import { LAYOUT, PALETTES, type Theme, type Viewport } from "../tokens.ts";
import { type GeneratedSvgAsset, type RenderContext, renderPillLink } from "./shared.ts";

function renderHeaderMainSvg(
  ctx: RenderContext,
  profile: RawProfileData,
  theme: Theme,
  viewport: Viewport,
  heroGreeting?: HeroGreeting,
): string {
  const palette = PALETTES[theme];
  const isWide = viewport === "wide";
  const width = isWide ? LAYOUT.wideWidth : LAYOUT.narrowWidth;
  const padX = isWide ? LAYOUT.padXWide : LAYOUT.padXNarrow;
  const maxTextW = isWide ? width - padX * 2 - 165 : width - padX * 2;

  const zhGreeting = heroGreeting?.zh.trim() ?? "";
  const enGreeting = heroGreeting?.en.trim() ?? "";
  const hasBilingualGreeting = zhGreeting.length > 0 && enGreeting.length > 0;

  let zhTitleSize = isWide ? 34 : 24;
  let enTitleSize = isWide ? 16 : 13;
  let greetingGap = isWide ? 16 : 10;
  let fallbackTitleSize = isWide ? 46 : 32;

  if (hasBilingualGreeting) {
    const measuredZhW = ctx.fonts.measureWidth(
      zhGreeting,
      "body",
      zhTitleSize,
      "header.greeting.zh",
    );
    const measuredEnW = ctx.fonts.measureWidth(
      enGreeting,
      "display",
      enTitleSize,
      "header.greeting.en",
    );
    const totalGreetingW = measuredZhW + greetingGap + measuredEnW;
    if (totalGreetingW > maxTextW && totalGreetingW > 0) {
      const scale = maxTextW / totalGreetingW;
      zhTitleSize = Math.max(18, Math.floor(zhTitleSize * scale));
      enTitleSize = Math.max(11, Math.floor(enTitleSize * scale));
      greetingGap = Math.max(8, Math.floor(greetingGap * scale));
    }
  } else {
    const measuredFallbackW = ctx.fonts.measureWidth(
      profile.login,
      "display",
      fallbackTitleSize,
      "header.greeting",
    );
    if (measuredFallbackW > maxTextW && measuredFallbackW > 0) {
      fallbackTitleSize = Math.max(
        22,
        Math.floor((fallbackTitleSize * maxTextW) / measuredFallbackW),
      );
    }
  }
  const identitySize = isWide ? 15 : 14;
  const zhSize = isWide ? 20 : 17;
  const enSize = isWide ? 15 : 14;
  const bioSize = isWide ? 14 : 13;
  const mottoSize = isWide ? 15 : 14;

  const identityParts = [
    ctx.config.header.show_name ? profile.name : undefined,
    ctx.config.header.show_location ? profile.location : undefined,
  ].filter((v): v is string => Boolean(v && v.trim().length > 0));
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
  const bioLines =
    ctx.config.header.show_bio && profile.bio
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

  let cursorY = isWide ? 82 : 64;
  const titleY = cursorY;
  cursorY += 16;
  const underlineY = cursorY;
  cursorY += ctx.config.art.header_underline.enabled ? 22 : 12;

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
  cursorY = mottoStartY + (mottoLines.length - 1) * (mottoSize + 8) + 28;

  const height = Math.max(isWide ? 248 : 240, Math.ceil(cursorY));
  const doc = new SvgDocument(width, height);
  doc.addDotCanvas(palette);
  doc.addStyle(
    "@keyframes hFade{from{opacity:0}to{opacity:1}}" +
      "@keyframes hDraw{from{stroke-dashoffset:1000}to{stroke-dashoffset:0}}" +
      ".h-in{animation:hFade .7s ease-out both}" +
      ".h-in-2{animation:hFade .7s ease-out .18s both}" +
      ".h-in-3{animation:hFade .7s ease-out .34s both}" +
      ".h-ul{stroke-dasharray:1000;stroke-dashoffset:1000;animation:hDraw 1.2s cubic-bezier(.22,1,.36,1) .15s forwards}",
  );

  // Warm bilingual hero greeting (Plan A: Chinese primary + italic English on same baseline)
  let underlineSpanWidth: number;
  if (hasBilingualGreeting) {
    const zhTitleWidth = drawText(doc, ctx.fonts, {
      text: zhGreeting,
      role: "body",
      fontSize: zhTitleSize,
      x: padX,
      y: titleY,
      fill: palette.inkPrimary,
      strokeWeight: 0.32,
      className: "h-in",
      contextLabel: "header.greeting.zh",
    });
    const enTitleWidth = drawText(doc, ctx.fonts, {
      text: enGreeting,
      role: "display",
      fontSize: enTitleSize,
      x: padX + zhTitleWidth + greetingGap,
      y: titleY,
      fill: palette.inkSecondary,
      strokeWeight: 0.38,
      className: "h-in",
      contextLabel: "header.greeting.en",
    });
    // Include subtle +3px italic overhang allowance so the underline reaches the last English glyph cleanly
    underlineSpanWidth = zhTitleWidth + greetingGap + enTitleWidth + 3;
  } else {
    underlineSpanWidth = drawText(doc, ctx.fonts, {
      text: profile.login,
      role: "display",
      fontSize: fallbackTitleSize,
      x: padX,
      y: titleY,
      fill: palette.inkPrimary,
      strokeWeight: 0.45,
      className: "h-in",
      contextLabel: "header.greeting",
    });
  }

  // Optional header_underline art slot (or hand-drawn curved accent stroke spanning full bilingual greeting)
  if (ctx.config.art.header_underline.enabled) {
    const resolved = resolveArtSlot(ctx.artRootDir, "header_underline", theme, viewport);
    if (resolved.kind === "placeholder") {
      ctx.warnings.add(resolved.warning);
    }
    const ulWidth = Math.min(maxTextW, Math.max(120, underlineSpanWidth));
    if (resolved.kind === "art") {
      renderArtOrPlaceholder(doc, ctx.fonts, resolved, {
        x: padX,
        y: underlineY - 4,
        width: ulWidth,
        height: 18,
      });
    } else {
      const strokeW = ulWidth;
      const midX = padX + strokeW * 0.48;
      const endX = padX + strokeW;
      doc.add(
        `<path class="h-ul" pathLength="1000" d="M ${r2(padX)} ${r2(underlineY + 5)} Q ${r2(midX)} ${r2(underlineY - 2)} ${r2(endX)} ${r2(underlineY + 4)}" stroke="${palette.accentGraphic}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`,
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
      className: "h-in-2",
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
      className: "h-in-2",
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
      strokeWeight: 0.22,
      className: "h-in-2",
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
        className: "h-in-3",
        contextLabel: "profile.bio",
      });
    });
  }

  // Subtle right-side origami bird + botanical constellation on wide header
  if (isWide) {
    drawHeaderConstellation(doc, theme, width, padX);
  }

  // Motto
  mottoLines.forEach((line, idx) => {
    drawText(doc, ctx.fonts, {
      text: line,
      role: "display",
      fontSize: mottoSize,
      x: padX,
      y: mottoStartY + idx * (mottoSize + 8),
      fill: palette.inkSecondary,
      strokeWeight: 0.38,
      className: "h-in-3",
      contextLabel: "header.motto",
    });
  });

  return doc.toString();
}

export function renderHeaderBlock(
  ctx: RenderContext,
  profile: RawProfileData,
  heroGreeting?: HeroGreeting,
): GeneratedSvgAsset[] {
  const assets: GeneratedSvgAsset[] = [];

  for (const theme of ["light", "dark"] as Theme[]) {
    assets.push({
      relPath: `assets/generated/header/main/${theme}.svg`,
      content: renderHeaderMainSvg(ctx, profile, theme, "wide", heroGreeting),
    });
    assets.push({
      relPath: `assets/generated/header/main/narrow-${theme}.svg`,
      content: renderHeaderMainSvg(ctx, profile, theme, "narrow", heroGreeting),
    });

    // Optional clickable blog link pill (disabled by default to avoid duplicating GitHub sidebar)
    if (ctx.config.links.blog.show) {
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
  }

  return assets;
}
