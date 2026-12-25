import type { ProfileConfig } from "../config/schema.ts";
import { slugifyActivityRepo } from "../render/blocks/recent-activity.ts";
import type { GeneratedSvgAsset } from "../render/blocks/shared.ts";
import type { RenderAllResult } from "../render/index.ts";
import { escapeXml } from "../render/svg.ts";
import type {
  ContributionsStats,
  HeroGreeting,
  RawProfileData,
  RecentActivityStats,
  RepositoriesStats,
} from "../stats/types.ts";

export const IMAGE_SHA_PLACEHOLDER = "__IMAGE_SHA__";

export class ReadmeError extends Error {
  readonly stage = "readme";
  constructor(message: string) {
    super(message);
    this.name = "ReadmeError";
  }
}

export interface GenerateReadmeParams {
  owner: string;
  repo: string;
  imageSha: string;
  config: ProfileConfig;
  profile: RawProfileData;
  contributionStats: ContributionsStats | null;
  recentActivityStats?: RecentActivityStats | null;
  repoStats: RepositoriesStats;
  artState: RenderAllResult["artState"];
}

function rawAssetUrl(owner: string, repo: string, sha: string, relPath: string): string {
  return `https://raw.githubusercontent.com/${owner}/${repo}/${sha}/${relPath}`;
}

/**
 * Renders a full-width themed unit as a 2-layer <picture> with width="100%".
 * Uses ONLY pure (prefers-color-scheme: dark) without (max-width: ...) compound queries,
 * because GitHub's <themed-picture> rewrites compound dark media queries to "all" in Dark
 * theme, which would otherwise stretch 480px narrow-dark SVGs to desktop width (1.73x).
 * Always emitted on ONE single line (zero internal newlines) so GFM never splits outer <a> links.
 */
function renderResponsiveUnit(
  owner: string,
  repo: string,
  sha: string,
  unitDir: string,
  alt: string,
  href?: string,
): string {
  const escapedAlt = escapeXml(alt);
  const d = rawAssetUrl(owner, repo, sha, `${unitDir}/dark.svg`);
  const l = rawAssetUrl(owner, repo, sha, `${unitDir}/light.svg`);

  const pic = `<picture><source media="(prefers-color-scheme: dark)" srcset="${d}"><img src="${l}" alt="${escapedAlt}" width="100%"></picture>`;

  if (href) {
    const escapedHref = escapeXml(href);
    return `<a href="${escapedHref}">${pic}</a>`;
  }
  return pic;
}

/**
 * Renders a non-responsive paired dark/light unit (pills, chips, category headings, signature)
 * as a single 2-layer <picture> on ONE single line with zero internal whitespace so inline links
 * never show blue underline dots.
 */
function renderPairedUnit(
  owner: string,
  repo: string,
  sha: string,
  unitDir: string,
  alt: string,
  href?: string,
): string {
  const escapedAlt = escapeXml(alt);
  const d = rawAssetUrl(owner, repo, sha, `${unitDir}/dark.svg`);
  const l = rawAssetUrl(owner, repo, sha, `${unitDir}/light.svg`);

  const pic = `<picture><source media="(prefers-color-scheme: dark)" srcset="${d}"><img src="${l}" alt="${escapedAlt}"></picture>`;

  if (href) {
    const escapedHref = escapeXml(href);
    return `<a href="${escapedHref}">${pic}</a>`;
  }
  return pic;
}

function formatHeroGreeting(heroGreeting?: HeroGreeting): string | null {
  const zh = heroGreeting?.zh.trim() ?? "";
  const en = heroGreeting?.en.trim() ?? "";
  if (zh && en) return `${zh} / ${en}`;
  return zh || en || null;
}

function buildHeaderAlt(
  config: ProfileConfig,
  profile: RawProfileData,
  heroGreeting?: HeroGreeting,
): string {
  const parts: string[] = [formatHeroGreeting(heroGreeting) ?? profile.login];
  const identity = [
    config.header.show_name ? profile.name : undefined,
    config.header.show_location ? profile.location : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  if (identity) parts.push(identity);
  parts.push(config.header.tagline_zh);
  parts.push(config.header.tagline_en);
  if (config.header.show_bio && profile.bio) parts.push(profile.bio);
  parts.push(config.header.motto);
  return parts.join(" — ");
}

function buildYearAlt(config: ProfileConfig, stats: ContributionsStats): string {
  const parts: string[] = [
    `${config.labels.year}按周贡献曲线`,
    `统计区间 ${stats.window.from} 至 ${stats.window.to}`,
    `共 ${stats.total.toLocaleString("en-US")} 次贡献`,
  ];
  if (stats.peakWeek) {
    parts.push(
      `最高完整周 ${stats.peakWeek.total.toLocaleString("en-US")} 次（${stats.peakWeek.startDate} 起）`,
    );
  }
  // PRD 6.4 & AC-14: ONLY include generic note when show_note === true AND exclusions occurred
  if (config.ignore.show_note && stats.hasExclusions) {
    parts.push("已排除部分统计");
  }
  return parts.join("，");
}

/**
 * Builds a collapsed, text-only semantic index at the bottom of README.md for
 * search engines and AI/LLM crawlers (GEO), without adding visual clutter or images.
 */
function buildGeoTextIndex(params: GenerateReadmeParams): string {
  const { owner, config, profile, contributionStats, recentActivityStats, repoStats } = params;
  const lines: string[] = [];

  lines.push("<details>");
  lines.push("<summary>Text version / 纯文本索引</summary>");
  lines.push("");
  lines.push(`### ${profile.login}`);
  lines.push("");

  const formattedGreeting = formatHeroGreeting(repoStats.heroGreeting);
  if (formattedGreeting) {
    lines.push(formattedGreeting);
    lines.push("");
  }

  const identity = [
    config.header.show_name ? profile.name : undefined,
    config.header.show_location ? profile.location : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  if (identity) {
    lines.push(identity);
    lines.push("");
  }

  lines.push(config.header.tagline_zh);
  lines.push("");
  lines.push(config.header.tagline_en);
  lines.push("");

  if (config.header.show_bio && profile.bio) {
    lines.push(profile.bio);
    lines.push("");
  }

  lines.push(`> ${config.header.motto}`);

  if (config.sections.featured && repoStats.featured.length > 0) {
    lines.push("");
    lines.push(`#### ${config.labels.featured}`);
    lines.push("");
    for (const item of repoStats.featured) {
      const starPart = item.showStars ? ` (${item.stars.toLocaleString("en-US")} stars)` : "";
      lines.push(`- [${item.repo}](${item.url}) — ${item.description}${starPart}`);
    }
  }

  if (config.sections.more_projects && repoStats.moreProjects.length > 0) {
    lines.push("");
    lines.push(`#### ${config.labels.more_projects}`);
    lines.push("");
    for (const cat of repoStats.moreProjects) {
      const repoLinks = cat.repos.map((r) => `[${r.repo}](${r.url})`).join(", ");
      lines.push(`- **${cat.title}**: ${repoLinks}`);
    }
  }

  if (
    config.sections.recent_activity &&
    recentActivityStats &&
    (recentActivityStats.publicItems.length > 0 || recentActivityStats.privateItem)
  ) {
    lines.push("");
    lines.push(`#### ${config.labels.recent_activity}`);
    lines.push("");
    for (const item of recentActivityStats.publicItems) {
      const langPart = item.primaryLanguage?.name ? ` (${item.primaryLanguage.name})` : "";
      lines.push(`- [${item.repo}](${item.url})${langPart}`);
    }
    if (recentActivityStats.privateItem) {
      lines.push(`- ${recentActivityStats.privateItem.alias}`);
    }
  }

  if (config.sections.year && contributionStats) {
    lines.push("");
    lines.push(`#### ${config.labels.year}`);
    lines.push("");
    const yearParts: string[] = [
      `${contributionStats.window.from} ~ ${contributionStats.window.to}`,
      `共 ${contributionStats.total.toLocaleString("en-US")} 次贡献`,
    ];
    if (contributionStats.peakWeek) {
      yearParts.push(
        `最高完整周 ${contributionStats.peakWeek.total.toLocaleString("en-US")} 次（${contributionStats.peakWeek.startDate} 起）`,
      );
    }
    if (config.ignore.show_note && contributionStats.hasExclusions) {
      yearParts.push("已排除部分统计");
    }
    lines.push(yearParts.join("，"));
  }

  const geoLinks: string[] = [];
  if (config.links.blog.show) {
    geoLinks.push(`- ${config.links.blog.label}: ${profile.blog}`);
  }
  if (config.links.email.show) {
    geoLinks.push(`- ${config.links.email.label}: ${config.links.email.address}`);
  }
  if (config.links.awesome_stars.show) {
    const awesomeUrl = `https://github.com/${owner}/${config.links.awesome_stars.repo}`;
    geoLinks.push(`- [${config.links.awesome_stars.label}](${awesomeUrl})`);
  }
  if (geoLinks.length > 0) {
    lines.push("");
    lines.push("#### Links");
    lines.push("");
    lines.push(...geoLinks);
  }
  lines.push("");
  lines.push("</details>");

  return lines.join("\n");
}

export function generateReadme(params: GenerateReadmeParams): string {
  const {
    owner,
    repo,
    imageSha,
    config,
    profile,
    contributionStats,
    recentActivityStats,
    repoStats,
    artState,
  } = params;
  const blocks: string[] = [];

  // Internal generated marker (PRD 第 7 节)
  blocks.push("<!-- 由配置文件自动生成，请勿手改；如需修改定制内容请编辑 data/profile.yml -->");
  blocks.push('<div align="center">');

  // 1. Header + Optional Header Scene (stitched tightly inside <p> blocks)
  const headerAlt = buildHeaderAlt(config, profile, repoStats.heroGreeting);
  const headerRows: string[] = [
    renderResponsiveUnit(owner, repo, imageSha, "assets/generated/header/main", headerAlt),
  ];
  if (artState.headerSceneEnabled) {
    const anyPlaceholder =
      artState.headerScenePlaceholder.light || artState.headerScenePlaceholder.dark;
    const sceneAlt = anyPlaceholder
      ? `${profile.login} 页头场景（素材占位）`
      : `${profile.login} 页头场景`;
    headerRows.push(
      renderResponsiveUnit(owner, repo, imageSha, "assets/generated/header-scene/scene", sceneAlt),
    );
  }
  blocks.push(`<p>${headerRows.join("<br>\n")}</p>`);

  if (config.links.blog.show) {
    const blogAlt = `${config.links.blog.label}（${profile.blog}）`;
    blocks.push(
      `<p>${renderPairedUnit(owner, repo, imageSha, "assets/generated/header/blog-link", blogAlt, profile.blog)}</p>`,
    );
  }

  // 2. Featured (heading + clickable items stitched seamlessly in a single <p>)
  if (config.sections.featured) {
    const featuredRows: string[] = [
      renderResponsiveUnit(
        owner,
        repo,
        imageSha,
        "assets/generated/featured/heading",
        config.labels.featured,
      ),
    ];

    for (const item of repoStats.featured) {
      const starPart = item.showStars ? `（${item.stars.toLocaleString("en-US")} stars）` : "";
      const itemAlt = `${item.repo}：${item.description}${starPart}，点击访问仓库`;
      featuredRows.push(
        renderResponsiveUnit(
          owner,
          repo,
          imageSha,
          `assets/generated/featured/item-${item.repo}`,
          itemAlt,
          item.url,
        ),
      );
    }
    blocks.push(`<p>${featuredRows.join("<br>\n")}</p>`);
  }

  // 3. More Projects
  if (config.sections.more_projects) {
    blocks.push(
      `<p>${renderResponsiveUnit(owner, repo, imageSha, "assets/generated/more-projects/heading", config.labels.more_projects)}</p>`,
    );

    for (const cat of repoStats.moreProjects) {
      const catTitlePic = renderPairedUnit(
        owner,
        repo,
        imageSha,
        `assets/generated/more-projects/cat-${cat.slug}`,
        `分类：${cat.title}`,
      );
      const chipLinks = cat.repos.map((r) =>
        renderPairedUnit(
          owner,
          repo,
          imageSha,
          `assets/generated/more-projects/chip-${r.repo}`,
          `${r.repo}（点击访问仓库）`,
          r.url,
        ),
      );
      blocks.push(`<p>${catTitlePic}<br>\n${chipLinks.join("&nbsp;")}</p>`);
    }
  }

  // 4. Recent Activity ("最近在干什么": active public repos + fun sanitized private status)
  if (
    config.sections.recent_activity &&
    recentActivityStats &&
    (recentActivityStats.publicItems.length > 0 || recentActivityStats.privateItem)
  ) {
    const headingPic = renderResponsiveUnit(
      owner,
      repo,
      imageSha,
      "assets/generated/recent-activity/heading",
      config.labels.recent_activity,
    );
    const activityCapsules: string[] = recentActivityStats.publicItems.map((item) => {
      const slug = slugifyActivityRepo(item.nameWithOwner);
      const langPart = item.primaryLanguage?.name ? `（${item.primaryLanguage.name}）` : "";
      return renderPairedUnit(
        owner,
        repo,
        imageSha,
        `assets/generated/recent-activity/repo-${slug}`,
        `${item.repo}${langPart}，近期活跃项目，点击访问仓库`,
        item.url,
      );
    });
    if (recentActivityStats.privateItem) {
      activityCapsules.push(
        renderPairedUnit(
          owner,
          repo,
          imageSha,
          "assets/generated/recent-activity/private",
          `${recentActivityStats.privateItem.alias}（近期状态）`,
        ),
      );
    }
    blocks.push(`<p>${headingPic}<br>\n${activityCapsules.join("&nbsp;")}</p>`);
  }

  // 5. Year (merged heading + chart in a single responsive SVG; default off)
  if (config.sections.year && contributionStats) {
    const yearAlt = buildYearAlt(config, contributionStats);
    blocks.push(
      `<p>${renderResponsiveUnit(owner, repo, imageSha, "assets/generated/year/contributions", yearAlt)}</p>`,
    );
  }

  // 6. Footer (optional clickable links + optional visual + optional signature; links default off)
  const footerLinks: string[] = [];
  if (config.links.blog.show) {
    footerLinks.push(
      renderPairedUnit(
        owner,
        repo,
        imageSha,
        "assets/generated/footer/link-blog",
        `${config.links.blog.label}（${profile.blog}）`,
        profile.blog,
      ),
    );
  }
  if (config.links.email.show) {
    footerLinks.push(
      renderPairedUnit(
        owner,
        repo,
        imageSha,
        "assets/generated/footer/link-email",
        `${config.links.email.label}（${config.links.email.address}）`,
        `mailto:${config.links.email.address}`,
      ),
    );
  }
  if (config.links.awesome_stars.show) {
    const awesomeUrl = `https://github.com/${owner}/${config.links.awesome_stars.repo}`;
    footerLinks.push(
      renderPairedUnit(
        owner,
        repo,
        imageSha,
        "assets/generated/footer/link-awesome-stars",
        `${config.links.awesome_stars.label}（${awesomeUrl}）`,
        awesomeUrl,
      ),
    );
  }
  if (footerLinks.length > 0) {
    blocks.push(`<p>${footerLinks.join("&nbsp;&nbsp;")}</p>`);
  }

  if (artState.footerVisualEnabled) {
    const anyPlaceholder =
      artState.footerVisualPlaceholder.light || artState.footerVisualPlaceholder.dark;
    const footerAlt = anyPlaceholder
      ? `${profile.login} 页脚主视觉（素材占位）`
      : `${profile.login} 页脚主视觉`;
    blocks.push(
      `<p>${renderResponsiveUnit(owner, repo, imageSha, "assets/generated/footer/visual", footerAlt)}</p>`,
    );
  }

  if (artState.signatureEnabled) {
    const anyPlaceholder =
      artState.signaturePlaceholder.light || artState.signaturePlaceholder.dark;
    const sigAlt = anyPlaceholder ? `${profile.login} 签名（素材占位）` : `${profile.login} 签名`;
    blocks.push(
      `<p>${renderPairedUnit(owner, repo, imageSha, "assets/generated/footer/signature", sigAlt)}</p>`,
    );
  }

  blocks.push("</div>");
  blocks.push(buildGeoTextIndex(params));
  return `${blocks.join("\n\n")}\n`;
}

export function pinReadmeImageSha(readme: string, imageSha: string): string {
  if (!/^[0-9a-f]{7,40}$/i.test(imageSha)) {
    throw new ReadmeError(`[readme] 无效的图片提交号 SHA: ${imageSha}`);
  }
  return readme.replaceAll(IMAGE_SHA_PLACEHOLDER, imageSha);
}

export function validateReadmeOutput(
  readme: string,
  assets: GeneratedSvgAsset[],
  owner: string,
  repo: string,
  imageSha: string,
  options?: { allowPlaceholder?: boolean },
): void {
  if (readme.includes("github-metrics.svg")) {
    throw new ReadmeError("[readme] 新 README 禁止嵌入旧的 github-metrics.svg");
  }

  const allowPlaceholder = options?.allowPlaceholder ?? false;
  if (!allowPlaceholder) {
    if (imageSha === IMAGE_SHA_PLACEHOLDER || !/^[0-9a-f]{7,40}$/i.test(imageSha)) {
      throw new ReadmeError(`[readme] 无效或未锁定的图片提交号 SHA: ${imageSha}`);
    }
    if (readme.includes(IMAGE_SHA_PLACEHOLDER)) {
      throw new ReadmeError("[readme] README 中残留未替换的 __IMAGE_SHA__ 占位符");
    }
  }

  const assetSet = new Set(assets.map((a) => a.relPath));
  const prefix = `https://raw.githubusercontent.com/${owner}/${repo}/${imageSha}/`;

  const imgSrcMatches = [...readme.matchAll(/(?:src|srcset)="([^"]+)"/g)];
  if (imgSrcMatches.length === 0) {
    throw new ReadmeError("[readme] 生成的 README 未包含任何图片引用");
  }

  for (const m of imgSrcMatches) {
    const url = m[1] ?? "";
    if (!url.startsWith(prefix)) {
      throw new ReadmeError(`[readme] 图片地址未绑定到预期提交号前缀: ${url}`);
    }
    const relPath = url.slice(prefix.length);
    if (!assetSet.has(relPath)) {
      throw new ReadmeError(`[readme] README 引用了不存在的生成图片: ${relPath}`);
    }
  }

  // Verify every <img> has a non-empty alt
  for (const m of readme.matchAll(/<img\b([^>]*)>/g)) {
    const attrs = m[1] ?? "";
    const altMatch = attrs.match(/\balt="([^"]*)"/);
    if (!altMatch || !(altMatch[1] ?? "").trim()) {
      throw new ReadmeError(`[readme] 存在缺少 alt 文本的 <img> 标签: <img${attrs}>`);
    }
  }

  // Verify every <a>...</a> is single-line so GFM never breaks clickable image links
  for (const m of readme.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)) {
    if (m[0].includes("\n")) {
      throw new ReadmeError(`[readme] <a> 链接内部禁止换行，否则 GitHub 会破坏点击跳转`);
    }
  }
}
