import { renderArtOrPlaceholder } from "../../art/placeholder.ts";
import { type ResolvedArtSlot, resolveArtSlot } from "../../art/slots.ts";
import { SvgDocument } from "../svg.ts";
import { LAYOUT, PALETTES, type Theme, type Viewport } from "../tokens.ts";
import { type GeneratedSvgAsset, type RenderContext, renderPillLink } from "./shared.ts";

export interface FooterRenderResult {
  assets: GeneratedSvgAsset[];
  hasVisual: boolean;
  visualIsPlaceholder: Record<Theme, boolean>;
  hasSignature: boolean;
  signatureIsPlaceholder: Record<Theme, boolean>;
}

export function renderFooterBlock(ctx: RenderContext): FooterRenderResult {
  const assets: GeneratedSvgAsset[] = [];
  const visualIsPlaceholder: Record<Theme, boolean> = { light: false, dark: false };
  const signatureIsPlaceholder: Record<Theme, boolean> = { light: false, dark: false };
  const themes: Theme[] = ["light", "dark"];
  const viewports: Viewport[] = ["wide", "narrow"];

  // 1. Clickable footer links (paired light/dark, no narrow variants; all optional & off by default)
  for (const theme of themes) {
    if (ctx.config.links.blog.show) {
      assets.push({
        relPath: `assets/generated/footer/link-blog/${theme}.svg`,
        content: renderPillLink(ctx, ctx.config.links.blog.label, theme, "links.blog.label", true),
      });
    }
    if (ctx.config.links.email.show) {
      assets.push({
        relPath: `assets/generated/footer/link-email/${theme}.svg`,
        content: renderPillLink(
          ctx,
          ctx.config.links.email.label,
          theme,
          "links.email.label",
          true,
        ),
      });
    }
    if (ctx.config.links.awesome_stars.show) {
      assets.push({
        relPath: `assets/generated/footer/link-awesome-stars/${theme}.svg`,
        content: renderPillLink(
          ctx,
          ctx.config.links.awesome_stars.label,
          theme,
          "links.awesome_stars.label",
          true,
        ),
      });
    }
  }

  // 2. Footer hero visual (footer_landscape and/or footer_mascot)
  const hasLandscape = ctx.config.art.footer_landscape.enabled;
  const hasMascot = ctx.config.art.footer_mascot.enabled;
  let hasVisual = false;

  if (hasLandscape || hasMascot) {
    const landscapeMap = new Map<string, ResolvedArtSlot>();
    const mascotMap = new Map<string, ResolvedArtSlot>();
    let hasAnyVisualArt = false;

    for (const theme of themes) {
      for (const viewport of viewports) {
        const key = `${theme}:${viewport}`;
        if (hasLandscape) {
          const res = resolveArtSlot(ctx.artRootDir, "footer_landscape", theme, viewport);
          landscapeMap.set(key, res);
          if (res.kind === "art") hasAnyVisualArt = true;
        }
        if (hasMascot) {
          const res = resolveArtSlot(ctx.artRootDir, "footer_mascot", theme, viewport);
          mascotMap.set(key, res);
          if (res.kind === "art") hasAnyVisualArt = true;
        }
      }
    }

    // Auto-hide when all enabled visual slots are placeholder-only across both themes
    if (!hasAnyVisualArt) {
      visualIsPlaceholder.light = true;
      visualIsPlaceholder.dark = true;
    } else {
      hasVisual = true;
      for (const theme of themes) {
        for (const viewport of viewports) {
          const key = `${theme}:${viewport}`;
          const palette = PALETTES[theme];
          const isWide = viewport === "wide";
          const width = isWide ? LAYOUT.wideWidth : LAYOUT.narrowWidth;
          const height = isWide ? 300 : 330;
          const padX = isWide ? LAYOUT.padXWide : LAYOUT.padXNarrow;
          const padY = 16;

          const doc = new SvgDocument(width, height);
          doc.addDotCanvas(palette);

          const innerW = width - padX * 2;
          const innerH = height - padY * 2;

          if (hasLandscape && hasMascot) {
            const landscapeRes = landscapeMap.get(key);
            const mascotRes = mascotMap.get(key);
            if (!landscapeRes || !mascotRes) continue;
            if (landscapeRes.kind === "placeholder") {
              ctx.warnings.add(landscapeRes.warning);
              visualIsPlaceholder[theme] = true;
            }
            if (mascotRes.kind === "placeholder") {
              ctx.warnings.add(mascotRes.warning);
              visualIsPlaceholder[theme] = true;
            }

            if (isWide) {
              const mascotSize = 180;
              const gap = 16;
              const landW = innerW - mascotSize - gap;
              renderArtOrPlaceholder(doc, ctx.fonts, landscapeRes, {
                x: padX,
                y: padY,
                width: landW,
                height: innerH,
              });
              renderArtOrPlaceholder(doc, ctx.fonts, mascotRes, {
                x: padX + landW + gap,
                y: padY + (innerH - mascotSize) / 2,
                width: mascotSize,
                height: mascotSize,
              });
            } else {
              const mascotSize = 110;
              const gap = 12;
              const landH = innerH - mascotSize - gap;
              renderArtOrPlaceholder(doc, ctx.fonts, landscapeRes, {
                x: padX,
                y: padY,
                width: innerW,
                height: landH,
              });
              renderArtOrPlaceholder(doc, ctx.fonts, mascotRes, {
                x: padX + (innerW - mascotSize) / 2,
                y: padY + landH + gap,
                width: mascotSize,
                height: mascotSize,
              });
            }
          } else if (hasLandscape) {
            const landscapeRes = landscapeMap.get(key);
            if (!landscapeRes) continue;
            if (landscapeRes.kind === "placeholder") {
              ctx.warnings.add(landscapeRes.warning);
              visualIsPlaceholder[theme] = true;
            }
            renderArtOrPlaceholder(doc, ctx.fonts, landscapeRes, {
              x: padX,
              y: padY,
              width: innerW,
              height: innerH,
            });
          } else if (hasMascot) {
            const mascotRes = mascotMap.get(key);
            if (!mascotRes) continue;
            if (mascotRes.kind === "placeholder") {
              ctx.warnings.add(mascotRes.warning);
              visualIsPlaceholder[theme] = true;
            }
            const size = Math.min(220, innerH);
            renderArtOrPlaceholder(doc, ctx.fonts, mascotRes, {
              x: (width - size) / 2,
              y: (height - size) / 2,
              width: size,
              height: size,
            });
          }

          const suffix = isWide ? `${theme}.svg` : `narrow-${theme}.svg`;
          assets.push({
            relPath: `assets/generated/footer/visual/${suffix}`,
            content: doc.toString(),
          });
        }
      }
    }
  }

  // 3. Optional signature (default disabled; paired light/dark only; auto-hidden when placeholder-only)
  let hasSignature = false;
  if (ctx.config.art.signature.enabled) {
    const sigMap = new Map<Theme, ResolvedArtSlot>();
    let hasAnySigArt = false;

    for (const theme of themes) {
      const sigRes = resolveArtSlot(ctx.artRootDir, "signature", theme, "wide");
      sigMap.set(theme, sigRes);
      if (sigRes.kind === "art") hasAnySigArt = true;
    }

    if (!hasAnySigArt) {
      signatureIsPlaceholder.light = true;
      signatureIsPlaceholder.dark = true;
    } else {
      hasSignature = true;
      for (const theme of themes) {
        const sigRes = sigMap.get(theme);
        if (!sigRes) continue;
        const palette = PALETTES[theme];
        const doc = new SvgDocument(320, 96);
        doc.addPlainCanvas(palette.canvasBg);
        if (sigRes.kind === "placeholder") {
          ctx.warnings.add(sigRes.warning);
          signatureIsPlaceholder[theme] = true;
        }
        renderArtOrPlaceholder(doc, ctx.fonts, sigRes, {
          x: 0,
          y: 0,
          width: 320,
          height: 96,
        });
        assets.push({
          relPath: `assets/generated/footer/signature/${theme}.svg`,
          content: doc.toString(),
        });
      }
    }
  }

  return {
    assets,
    hasVisual,
    visualIsPlaceholder,
    hasSignature,
    signatureIsPlaceholder,
  };
}
