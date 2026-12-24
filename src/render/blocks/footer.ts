import { renderArtOrPlaceholder } from "../../art/placeholder.ts";
import { resolveArtSlot } from "../../art/slots.ts";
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

  // 1. Mandatory 3 clickable footer links (paired light/dark, no narrow variants)
  for (const theme of ["light", "dark"] as Theme[]) {
    assets.push({
      relPath: `assets/generated/footer/link-blog/${theme}.svg`,
      content: renderPillLink(ctx, ctx.config.links.blog.label, theme, "links.blog.label", true),
    });
    assets.push({
      relPath: `assets/generated/footer/link-email/${theme}.svg`,
      content: renderPillLink(ctx, ctx.config.links.email.label, theme, "links.email.label", true),
    });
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

  // 2. Footer hero visual (footer_landscape and/or footer_mascot)
  const hasLandscape = ctx.config.art.footer_landscape.enabled;
  const hasMascot = ctx.config.art.footer_mascot.enabled;
  const hasVisual = hasLandscape || hasMascot;

  if (hasVisual) {
    for (const theme of ["light", "dark"] as Theme[]) {
      for (const viewport of ["wide", "narrow"] as Viewport[]) {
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
          const landscapeRes = resolveArtSlot(ctx.artRootDir, "footer_landscape", theme, viewport);
          const mascotRes = resolveArtSlot(ctx.artRootDir, "footer_mascot", theme, viewport);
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
          const landscapeRes = resolveArtSlot(ctx.artRootDir, "footer_landscape", theme, viewport);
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
          const mascotRes = resolveArtSlot(ctx.artRootDir, "footer_mascot", theme, viewport);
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

  // 3. Optional signature (default disabled; paired light/dark only)
  const hasSignature = ctx.config.art.signature.enabled;
  if (hasSignature) {
    for (const theme of ["light", "dark"] as Theme[]) {
      const palette = PALETTES[theme];
      const doc = new SvgDocument(320, 96);
      doc.addPlainCanvas(palette.canvasBg);
      const sigRes = resolveArtSlot(ctx.artRootDir, "signature", theme, "wide");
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

  return {
    assets,
    hasVisual,
    visualIsPlaceholder,
    hasSignature,
    signatureIsPlaceholder,
  };
}
