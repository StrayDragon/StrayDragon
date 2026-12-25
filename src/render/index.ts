import type { ProfileConfig } from "../config/schema.ts";
import type {
  ContributionsStats,
  RawProfileData,
  RecentActivityStats,
  RepositoriesStats,
} from "../stats/types.ts";
import { renderFeaturedBlock } from "./blocks/featured.ts";
import { renderFooterBlock } from "./blocks/footer.ts";
import { renderHeaderBlock } from "./blocks/header.ts";
import { renderHeaderSceneBlock } from "./blocks/header-scene.ts";
import { renderMoreProjectsBlock } from "./blocks/more-projects.ts";
import { renderRecentActivityBlock } from "./blocks/recent-activity.ts";
import type { GeneratedSvgAsset, RenderContext } from "./blocks/shared.ts";
import { renderYearBlock } from "./blocks/year.ts";
import type { FontRegistry } from "./fonts.ts";
import type { Theme } from "./tokens.ts";

export interface RenderAllResult {
  assets: GeneratedSvgAsset[];
  warnings: string[];
  artState: {
    headerSceneEnabled: boolean;
    headerScenePlaceholder: Record<Theme, boolean>;
    footerVisualEnabled: boolean;
    footerVisualPlaceholder: Record<Theme, boolean>;
    signatureEnabled: boolean;
    signaturePlaceholder: Record<Theme, boolean>;
  };
}

export function renderAllBlocks(params: {
  config: ProfileConfig;
  profile: RawProfileData;
  contributionStats: ContributionsStats | null;
  recentActivityStats?: RecentActivityStats | null;
  repoStats: RepositoriesStats;
  fonts: FontRegistry;
  artRootDir: string;
}): RenderAllResult {
  const warnings = new Set<string>();
  const ctx: RenderContext = {
    config: params.config,
    fonts: params.fonts,
    artRootDir: params.artRootDir,
    warnings,
  };

  const assets: GeneratedSvgAsset[] = [];

  assets.push(...renderHeaderBlock(ctx, params.profile, params.repoStats.heroGreeting));

  const headerScene = renderHeaderSceneBlock(ctx);
  assets.push(...headerScene.assets);

  assets.push(...renderFeaturedBlock(ctx, params.repoStats.featured));
  assets.push(...renderMoreProjectsBlock(ctx, params.repoStats.moreProjects));
  assets.push(...renderRecentActivityBlock(ctx, params.recentActivityStats ?? null));
  assets.push(...renderYearBlock(ctx, params.contributionStats, params.repoStats));

  const footer = renderFooterBlock(ctx);
  assets.push(...footer.assets);

  // Deterministic ordering by relPath
  assets.sort((a, b) => a.relPath.localeCompare(b.relPath));

  return {
    assets,
    warnings: [...warnings].sort(),
    artState: {
      headerSceneEnabled: headerScene.hasScene,
      headerScenePlaceholder: headerScene.isPlaceholder,
      footerVisualEnabled: footer.hasVisual,
      footerVisualPlaceholder: footer.visualIsPlaceholder,
      signatureEnabled: footer.hasSignature,
      signaturePlaceholder: footer.signatureIsPlaceholder,
    },
  };
}
