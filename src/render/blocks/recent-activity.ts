import type { RecentActivityStats, RecentPublicActivityItem } from "../../stats/types.ts";
import { r2, SvgDocument } from "../svg.ts";
import { drawText } from "../text.ts";
import { PALETTES, type Theme, type Viewport } from "../tokens.ts";
import { type GeneratedSvgAsset, type RenderContext, renderSectionHeading } from "./shared.ts";

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const CAPSULE_HEIGHT = 36;

const ACTIVITY_CAPSULE_STYLE =
  "@keyframes raPulse{0%,100%{opacity:.52}50%{opacity:1}}" +
  "@keyframes raIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}" +
  ".ra-pulse{animation:raPulse 3s ease-in-out infinite}";

export function slugifyActivityRepo(nameWithOwner: string): string {
  const normalized = nameWithOwner
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "repo";
}

function renderPublicActivityCapsule(
  ctx: RenderContext,
  item: RecentPublicActivityItem,
  theme: Theme,
  index = 0,
): string {
  const palette = PALETTES[theme];
  const fontSize = 14;
  const langSize = 13;
  const dotRadius = 3.6;
  const padLeft = 14;
  const padRight = 15;
  const dotGap = 9;

  const repoW = ctx.fonts.measureWidth(
    item.repo,
    "body",
    fontSize,
    `recent_activity.public[${item.nameWithOwner}].repo`,
  );

  const langText = item.primaryLanguage?.name ? `· ${item.primaryLanguage.name}` : "";
  const langGap = langText ? 7 : 0;
  const langW = langText
    ? ctx.fonts.measureWidth(
        langText,
        "mono",
        langSize,
        `recent_activity.public[${item.nameWithOwner}].lang`,
      )
    : 0;

  const width = Math.max(
    88,
    Math.ceil(padLeft + dotRadius * 2 + dotGap + repoW + langGap + langW + padRight),
  );
  const height = CAPSULE_HEIGHT;

  const dotColor =
    item.primaryLanguage?.color && HEX_COLOR_REGEX.test(item.primaryLanguage.color)
      ? item.primaryLanguage.color
      : palette.accentGraphic;

  const delay = r2(0.06 + index * 0.08);
  const doc = new SvgDocument(width, height);
  doc.addStyle(
    `${ACTIVITY_CAPSULE_STYLE}.ra-in{animation:raIn .48s cubic-bezier(.22,1,.36,1) ${delay}s both}`,
  );

  doc.add('<g class="ra-in">');
  doc.add(
    `<rect x="0.75" y="0.75" width="${r2(width - 1.5)}" height="${r2(height - 1.5)}" rx="18" fill="${palette.chipBg}" stroke="${palette.chipBorder}" stroke-width="1.2"/>`,
  );

  const dotCx = padLeft + dotRadius;
  const dotCy = height / 2;
  doc.add(
    `<circle class="ra-pulse" cx="${r2(dotCx)}" cy="${r2(dotCy)}" r="${r2(dotRadius + 2.2)}" fill="${dotColor}" opacity="0.22"/>`,
  );
  doc.add(`<circle cx="${r2(dotCx)}" cy="${r2(dotCy)}" r="${r2(dotRadius)}" fill="${dotColor}"/>`);

  const repoX = dotCx + dotRadius + dotGap;
  drawText(doc, ctx.fonts, {
    text: item.repo,
    role: "body",
    fontSize,
    x: repoX,
    y: height / 2 + 5,
    fill: palette.inkPrimary,
    strokeWeight: 0.22,
    contextLabel: `recent_activity.public[${item.nameWithOwner}].repo`,
  });

  if (langText) {
    drawText(doc, ctx.fonts, {
      text: langText,
      role: "mono",
      fontSize: langSize,
      x: repoX + repoW + langGap,
      y: height / 2 + 4.5,
      fill: palette.inkSecondary,
      strokeWeight: 0.28,
      contextLabel: `recent_activity.public[${item.nameWithOwner}].lang`,
    });
  }

  doc.add("</g>");
  return doc.toString();
}

function renderPrivateActivityCapsule(
  ctx: RenderContext,
  alias: string,
  theme: Theme,
  index = 0,
): string {
  const palette = PALETTES[theme];
  const fontSize = 14;
  const padLeft = 14;
  const padRight = 15;
  const iconWidth = 10;
  const iconGap = 8;

  const textW = ctx.fonts.measureWidth(alias, "body", fontSize, "recent_activity.private.alias");
  const width = Math.max(92, Math.ceil(padLeft + iconWidth + iconGap + textW + padRight));
  const height = CAPSULE_HEIGHT;

  const softBg = theme === "light" ? "#f4f7fe" : "#151e30";
  const softStroke = theme === "light" ? "#9ab5ee" : "#3a558c";

  const delay = r2(0.06 + index * 0.08);
  const doc = new SvgDocument(width, height);
  doc.addStyle(
    `${ACTIVITY_CAPSULE_STYLE}.ra-in{animation:raIn .48s cubic-bezier(.22,1,.36,1) ${delay}s both}`,
  );

  doc.add('<g class="ra-in">');
  doc.add(
    `<rect x="0.75" y="0.75" width="${r2(width - 1.5)}" height="${r2(height - 1.5)}" rx="18" fill="${softBg}" stroke="${softStroke}" stroke-width="1.2" stroke-dasharray="4 3"/>`,
  );

  // Subtle origami four-point spark icon
  const cx = padLeft + iconWidth / 2;
  const cy = height / 2;
  doc.add(
    `<polygon class="ra-pulse" points="${r2(cx)},${r2(cy - 5)} ${r2(cx + 4.2)},${r2(cy)} ${r2(cx)},${r2(cy + 5)} ${r2(cx - 4.2)},${r2(cy)}" fill="${palette.accentGraphic}"/>`,
  );

  drawText(doc, ctx.fonts, {
    text: alias,
    role: "body",
    fontSize,
    x: padLeft + iconWidth + iconGap,
    y: height / 2 + 5,
    fill: palette.accentText,
    contextLabel: "recent_activity.private.alias",
  });

  doc.add("</g>");
  return doc.toString();
}

export function renderRecentActivityBlock(
  ctx: RenderContext,
  stats: RecentActivityStats | null,
): GeneratedSvgAsset[] {
  if (!ctx.config.sections.recent_activity || !stats) return [];
  if (stats.publicItems.length === 0 && !stats.privateItem) return [];

  const assets: GeneratedSvgAsset[] = [];

  for (const theme of ["light", "dark"] as Theme[]) {
    for (const viewport of ["wide", "narrow"] as Viewport[]) {
      const suffix = viewport === "wide" ? `${theme}.svg` : `narrow-${theme}.svg`;
      assets.push({
        relPath: `assets/generated/recent-activity/heading/${suffix}`,
        content: renderSectionHeading(
          ctx,
          ctx.config.labels.recent_activity,
          "recent_activity",
          theme,
          viewport,
        ),
      });
    }

    stats.publicItems.forEach((item, index) => {
      const slug = slugifyActivityRepo(item.nameWithOwner);
      assets.push({
        relPath: `assets/generated/recent-activity/repo-${slug}/${theme}.svg`,
        content: renderPublicActivityCapsule(ctx, item, theme, index),
      });
    });

    if (stats.privateItem) {
      assets.push({
        relPath: `assets/generated/recent-activity/private/${theme}.svg`,
        content: renderPrivateActivityCapsule(
          ctx,
          stats.privateItem.alias,
          theme,
          stats.publicItems.length,
        ),
      });
    }
  }

  return assets;
}
