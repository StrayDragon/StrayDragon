import type { NormalizedCategory } from "../../stats/types.ts";
import { SvgDocument } from "../svg.ts";
import { drawText } from "../text.ts";
import { LAYOUT, PALETTES, type Theme, type Viewport } from "../tokens.ts";
import {
  type GeneratedSvgAsset,
  type RenderContext,
  renderPillLink,
  renderSectionHeading,
} from "./shared.ts";

function renderCategoryTitleSvg(ctx: RenderContext, title: string, theme: Theme): string {
  const palette = PALETTES[theme];
  const fontSize = 14;
  const textW = ctx.fonts.measureWidth(title, "body", fontSize, `more_projects.category[${title}]`);
  const padX = 12;
  const width = Math.max(52, Math.ceil(textW + padX * 2));
  const height = LAYOUT.chipHeight;

  const doc = new SvgDocument(width, height);
  doc.addPlainCanvas(palette.canvasBg);
  drawText(doc, ctx.fonts, {
    text: title,
    role: "body",
    fontSize,
    x: width / 2,
    y: height / 2 + 5,
    fill: palette.inkMuted,
    align: "center",
    contextLabel: `more_projects.category[${title}]`,
  });

  return doc.toString();
}

export function renderMoreProjectsBlock(
  ctx: RenderContext,
  categories: NormalizedCategory[],
): GeneratedSvgAsset[] {
  if (!ctx.config.sections.more_projects) return [];

  const assets: GeneratedSvgAsset[] = [];

  for (const theme of ["light", "dark"] as Theme[]) {
    for (const viewport of ["wide", "narrow"] as Viewport[]) {
      const suffix = viewport === "wide" ? `${theme}.svg` : `narrow-${theme}.svg`;
      assets.push({
        relPath: `assets/generated/more-projects/heading/${suffix}`,
        content: renderSectionHeading(
          ctx,
          ctx.config.labels.more_projects,
          "more_projects",
          theme,
          viewport,
        ),
      });
    }

    // Category titles & project chips: paired light/dark only (no narrow variant, scale proportionally)
    for (const cat of categories) {
      assets.push({
        relPath: `assets/generated/more-projects/cat-${cat.slug}/${theme}.svg`,
        content: renderCategoryTitleSvg(ctx, cat.title, theme),
      });

      for (const repo of cat.repos) {
        assets.push({
          relPath: `assets/generated/more-projects/chip-${repo.repo}/${theme}.svg`,
          content: renderPillLink(ctx, repo.repo, theme, `more_projects.chip[${repo.repo}]`, false),
        });
      }
    }
  }

  return assets;
}
