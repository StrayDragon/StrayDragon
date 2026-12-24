import { renderArtOrPlaceholder } from "../../art/placeholder.ts";
import { resolveArtSlot } from "../../art/slots.ts";
import { SvgDocument } from "../svg.ts";
import { LAYOUT, PALETTES, type Theme, type Viewport } from "../tokens.ts";
import type { GeneratedSvgAsset, RenderContext } from "./shared.ts";

export interface HeaderSceneResult {
  assets: GeneratedSvgAsset[];
  isPlaceholder: Record<Theme, boolean>;
}

export function renderHeaderSceneBlock(ctx: RenderContext): HeaderSceneResult {
  const isPlaceholder: Record<Theme, boolean> = { light: false, dark: false };
  if (!ctx.config.art.header_scene.enabled) {
    return { assets: [], isPlaceholder };
  }

  const assets: GeneratedSvgAsset[] = [];

  for (const theme of ["light", "dark"] as Theme[]) {
    for (const viewport of ["wide", "narrow"] as Viewport[]) {
      const palette = PALETTES[theme];
      const width = viewport === "wide" ? LAYOUT.wideWidth : LAYOUT.narrowWidth;
      // Aspect-ratio aligned with PRD 5.4: 1200x420 (wide -> 900x315), 720x420 (narrow -> 480x280)
      const height = viewport === "wide" ? 315 : 280;
      const padX = viewport === "wide" ? LAYOUT.padXWide : LAYOUT.padXNarrow;
      const padY = 16;

      const doc = new SvgDocument(width, height);
      doc.addDotCanvas(palette);

      const resolved = resolveArtSlot(ctx.artRootDir, "header_scene", theme, viewport);
      if (resolved.kind === "placeholder") {
        ctx.warnings.add(resolved.warning);
        isPlaceholder[theme] = true;
      }

      renderArtOrPlaceholder(doc, ctx.fonts, resolved, {
        x: padX,
        y: padY,
        width: width - padX * 2,
        height: height - padY * 2,
      });

      const fileName = viewport === "wide" ? `${theme}.svg` : `narrow-${theme}.svg`;
      assets.push({
        relPath: `assets/generated/header-scene/scene/${fileName}`,
        content: doc.toString(),
      });
    }
  }

  return { assets, isPlaceholder };
}
