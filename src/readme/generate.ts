import type { ProfileConfig } from "../config/schema.ts";
import type { GeneratedSvgAsset } from "../render/blocks/shared.ts";
import type { RenderAllResult } from "../render/index.ts";
import { escapeXml } from "../render/svg.ts";
import { LAYOUT } from "../render/tokens.ts";
import type { ContributionsStats, RawProfileData, RepositoriesStats } from "../stats/types.ts";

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
  repoStats: RepositoriesStats;
  artState: RenderAllResult["artState"];
}

function rawAssetUrl(owner: string, repo: string, sha: string, relPath: string): string {
  return `https://raw.githubusercontent.com/${owner}/${repo}/${sha}/${relPath}`;
}

function renderResponsivePicture(
  owner: string,
  repo: string,
  sha: string,
  unitDir: string,
  alt: string,
): string {
  const bp = LAYOUT.breakpointMaxWidth;
  const nd = rawAssetUrl(owner, repo, sha, `${unitDir}/narrow-dark.svg`);
  const nl = rawAssetUrl(owner, repo, sha, `${unitDir}/narrow-light.svg`);
  const d = rawAssetUrl(owner, repo, sha, `${unitDir}/dark.svg`);
  const l = rawAssetUrl(owner, repo, sha, `${unitDir}/light.svg`);

  return [
    "<picture>",
    `  <source media="(max-width: ${bp}px) and (prefers-color-scheme: dark)" srcset="${nd}">`,
    `  <source media="(max-width: ${bp}px) and (prefers-color-scheme: light)" srcset="${nl}">`,
    `  <source media="(prefers-color-scheme: dark)" srcset="${d}">`,
    `  <img src="${l}" alt="${escapeXml(alt)}" width="100%">`,
    "</picture>",
  ].join("\n");
}

function renderPairedPicture(
  owner: string,
  repo: string,
  sha: string,
  unitDir: string,
  alt: string,
): string {
  const d = rawAssetUrl(owner, repo, sha, `${unitDir}/dark.svg`);
  const l = rawAssetUrl(owner, repo, sha, `${unitDir}/light.svg`);

  return [
    "<picture>",
    `  <source media="(prefers-color-scheme: dark)" srcset="${d}">`,
    `  <img src="${l}" alt="${escapeXml(alt)}">`,
    "</picture>",
  ].join("\n");
}

function wrapLink(href: string, innerHtml: string): string {
  return `<a href="${escapeXml(href)}">${innerHtml}</a>`;
}

function buildHeaderAlt(config: ProfileConfig, profile: RawProfileData): string {
  const parts: string[] = [profile.login];
  const identity = [profile.name, profile.location].filter(Boolean).join(" · ");
  if (identity) parts.push(identity);
  parts.push(config.header.tagline_zh);
  parts.push(config.header.tagline_en);
  if (profile.bio) parts.push(profile.bio);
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

export function generateReadme(params: GenerateReadmeParams): string {
  const { owner, repo, imageSha, config, profile, contributionStats, repoStats, artState } = params;
  const blocks: string[] = [];

  // Internal generated marker (PRD 第 7 节)
  blocks.push("<!-- 由配置文件自动生成，请勿手改；如需修改定制内容请编辑 data/profile.yml -->");
  blocks.push('<div align="center">');

  // 1. Header
  const headerAlt = buildHeaderAlt(config, profile);
  blocks.push(
    renderResponsivePicture(owner, repo, imageSha, "assets/generated/header/main", headerAlt),
  );

  const blogAlt = `${config.links.blog.label}（${profile.blog}）`;
  blocks.push(
    `<p>${wrapLink(profile.blog, renderPairedPicture(owner, repo, imageSha, "assets/generated/header/blog-link", blogAlt))}</p>`,
  );

  // 2. Header Scene (optional via art.header_scene.enabled)
  if (artState.headerSceneEnabled) {
    const anyPlaceholder =
      artState.headerScenePlaceholder.light || artState.headerScenePlaceholder.dark;
    const sceneAlt = anyPlaceholder
      ? `${profile.login} 页头场景（素材占位）`
      : `${profile.login} 页头场景`;
    blocks.push(
      renderResponsivePicture(
        owner,
        repo,
        imageSha,
        "assets/generated/header-scene/scene",
        sceneAlt,
      ),
    );
  }

  // 3. Featured
  if (config.sections.featured) {
    blocks.push(
      renderResponsivePicture(
        owner,
        repo,
        imageSha,
        "assets/generated/featured/heading",
        config.labels.featured,
      ),
    );

    for (const item of repoStats.featured) {
      const starPart = item.showStars ? `（${item.stars.toLocaleString("en-US")} stars）` : "";
      const itemAlt = `${item.repo}：${item.description}${starPart}，点击访问仓库`;
      blocks.push(
        wrapLink(
          item.url,
          renderResponsivePicture(
            owner,
            repo,
            imageSha,
            `assets/generated/featured/item-${item.repo}`,
            itemAlt,
          ),
        ),
      );
    }
  }

  // 4. More Projects
  if (config.sections.more_projects) {
    blocks.push(
      renderResponsivePicture(
        owner,
        repo,
        imageSha,
        "assets/generated/more-projects/heading",
        config.labels.more_projects,
      ),
    );

    for (const cat of repoStats.moreProjects) {
      const catTitlePic = renderPairedPicture(
        owner,
        repo,
        imageSha,
        `assets/generated/more-projects/cat-${cat.slug}`,
        `分类：${cat.title}`,
      );
      const chipLinks = cat.repos.map((r) =>
        wrapLink(
          r.url,
          renderPairedPicture(
            owner,
            repo,
            imageSha,
            `assets/generated/more-projects/chip-${r.repo}`,
            `${r.repo}（点击访问仓库）`,
          ),
        ),
      );
      blocks.push(`<p>${catTitlePic}<br>\n${chipLinks.join(" ")}\n</p>`);
    }
  }

  // 5. Year
  if (config.sections.year && contributionStats) {
    blocks.push(
      renderResponsivePicture(
        owner,
        repo,
        imageSha,
        "assets/generated/year/heading",
        config.labels.year,
      ),
    );
    const yearAlt = buildYearAlt(config, contributionStats);
    blocks.push(
      renderResponsivePicture(
        owner,
        repo,
        imageSha,
        "assets/generated/year/contributions",
        yearAlt,
      ),
    );
  }

  // 6. Footer (mandatory 3 links + optional visual + optional signature)
  const awesomeUrl = `https://github.com/${owner}/${config.links.awesome_stars.repo}`;
  const footerLinks = [
    wrapLink(
      profile.blog,
      renderPairedPicture(
        owner,
        repo,
        imageSha,
        "assets/generated/footer/link-blog",
        `${config.links.blog.label}（${profile.blog}）`,
      ),
    ),
    wrapLink(
      `mailto:${config.links.email.address}`,
      renderPairedPicture(
        owner,
        repo,
        imageSha,
        "assets/generated/footer/link-email",
        `${config.links.email.label}（${config.links.email.address}）`,
      ),
    ),
    wrapLink(
      awesomeUrl,
      renderPairedPicture(
        owner,
        repo,
        imageSha,
        "assets/generated/footer/link-awesome-stars",
        `${config.links.awesome_stars.label}（${awesomeUrl}）`,
      ),
    ),
  ];
  blocks.push(`<p>${footerLinks.join(" ")}\n</p>`);

  if (artState.footerVisualEnabled) {
    const anyPlaceholder =
      artState.footerVisualPlaceholder.light || artState.footerVisualPlaceholder.dark;
    const footerAlt = anyPlaceholder
      ? `${profile.login} 页脚主视觉（素材占位）`
      : `${profile.login} 页脚主视觉`;
    blocks.push(
      renderResponsivePicture(owner, repo, imageSha, "assets/generated/footer/visual", footerAlt),
    );
  }

  if (artState.signatureEnabled) {
    const anyPlaceholder =
      artState.signaturePlaceholder.light || artState.signaturePlaceholder.dark;
    const sigAlt = anyPlaceholder ? `${profile.login} 签名（素材占位）` : `${profile.login} 签名`;
    blocks.push(
      renderPairedPicture(owner, repo, imageSha, "assets/generated/footer/signature", sigAlt),
    );
  }

  blocks.push("</div>");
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
): void {
  if (readme.includes("github-metrics.svg")) {
    throw new ReadmeError("[readme] 新 README 禁止嵌入旧的 github-metrics.svg");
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
}
