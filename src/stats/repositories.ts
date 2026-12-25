import { getVisibleProjectRepos } from "../config/load.ts";
import { type ProfileConfig, slugifyCategory } from "../config/schema.ts";
import { StatsError } from "./ignore.ts";
import { type ComputeRecentActivityOptions, pickFromPool } from "./recent-activity.ts";
import type {
  LanguageStat,
  NormalizedCategory,
  NormalizedFeaturedItem,
  RawRepositoriesFile,
  RecentRepoStat,
  RepositoriesStats,
} from "./types.ts";

function findRepo(raw: RawRepositoriesFile, repoName: string) {
  const direct = raw.repositories[repoName];
  if (direct) return direct;
  const lower = repoName.toLowerCase();
  for (const [k, v] of Object.entries(raw.repositories)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

export function computeRepositoryStats(
  raw: RawRepositoriesFile,
  config: ProfileConfig,
  owner: string,
  options?: ComputeRecentActivityOptions,
): RepositoriesStats {
  const warnings: string[] = [];

  // Validate awesome-stars repo exists & is public & owned by owner
  const awesomeRepo = findRepo(raw, config.links.awesome_stars.repo);
  if (!awesomeRepo) {
    throw new StatsError(
      `[compute] 缺少 links.awesome_stars.repo (${config.links.awesome_stars.repo}) 的仓库元数据`,
    );
  }
  if (
    awesomeRepo.isPrivate ||
    awesomeRepo.visibility.toUpperCase() !== "PUBLIC" ||
    awesomeRepo.owner.toLowerCase() !== owner.toLowerCase()
  ) {
    throw new StatsError(
      `[compute] links.awesome_stars.repo (${config.links.awesome_stars.repo}) 不是当前所有者 ${owner} 的公开仓库`,
    );
  }

  // Featured items
  const featured: NormalizedFeaturedItem[] = [];
  if (config.sections.featured) {
    for (const item of config.featured.items) {
      const meta = findRepo(raw, item.repo);
      if (!meta) {
        throw new StatsError(`[compute] 缺少主推项目仓库元数据: ${item.repo}`);
      }
      if (
        meta.isPrivate ||
        meta.visibility.toUpperCase() !== "PUBLIC" ||
        meta.owner.toLowerCase() !== owner.toLowerCase()
      ) {
        throw new StatsError(`[compute] 主推项目 ${item.repo} 非公开或不属于当前所有者 ${owner}`);
      }
      featured.push({
        repo: item.repo,
        url: `https://github.com/${owner}/${item.repo}`,
        description: item.description,
        stars: meta.stargazerCount,
        showStars: config.featured.show_stars,
        ...(item.logo !== false && meta.logo ? { logo: meta.logo } : {}),
      });
    }
  }

  // More projects
  const moreProjects: NormalizedCategory[] = [];
  if (config.sections.more_projects) {
    for (const cat of config.more_projects.categories) {
      const repos = cat.repos.map((repo) => {
        const meta = findRepo(raw, repo);
        if (!meta) {
          throw new StatsError(`[compute] 缺少更多项目仓库元数据: ${repo}`);
        }
        if (
          meta.isPrivate ||
          meta.visibility.toUpperCase() !== "PUBLIC" ||
          meta.owner.toLowerCase() !== owner.toLowerCase()
        ) {
          throw new StatsError(`[compute] 更多项目 ${repo} 非公开或不属于当前所有者 ${owner}`);
        }
        return {
          repo,
          url: `https://github.com/${owner}/${repo}`,
        };
      });
      moreProjects.push({
        title: cat.title,
        slug: slugifyCategory(cat.title),
        repos,
      });
    }
  }

  // Visible projects only (never awesome-stars, never homepage repo, never unlisted repos)
  const visibleRepoNames = getVisibleProjectRepos(config);

  // Optional languages (only when sections.year && auto.languages.show)
  let languages: LanguageStat[] = [];
  if (config.sections.year && config.auto.languages.show) {
    const langMap = new Map<string, { bytes: number; color: string | null }>();
    for (const repoName of visibleRepoNames) {
      const meta = findRepo(raw, repoName);
      if (!meta?.languages) continue;
      for (const edge of meta.languages) {
        if (edge.size <= 0) continue;
        const existing = langMap.get(edge.name);
        if (existing) {
          existing.bytes += edge.size;
        } else {
          langMap.set(edge.name, { bytes: edge.size, color: edge.color });
        }
      }
    }
    const totalBytes = [...langMap.values()].reduce((sum, v) => sum + v.bytes, 0);
    if (totalBytes === 0) {
      warnings.push(
        "auto.languages.show 已开启，但 YAML 可见项目中没有可用语言字节数据，将省略语言副信息",
      );
    } else {
      languages = [...langMap.entries()]
        .sort((a, b) => b[1].bytes - a[1].bytes || a[0].localeCompare(b[0]))
        .slice(0, config.auto.languages.limit)
        .map(([name, info]) => ({
          name,
          color: info.color,
          bytes: info.bytes,
          percent: Math.round((info.bytes / totalBytes) * 1000) / 10,
        }));
    }
  }

  // Optional recent repos (only YAML visible repos, excluding archived)
  let recentRepos: RecentRepoStat[] = [];
  if (config.sections.year && config.auto.recent_repos.show) {
    const candidates: RecentRepoStat[] = [];
    for (const repoName of visibleRepoNames) {
      const meta = findRepo(raw, repoName);
      if (!meta || meta.isArchived || !meta.pushedAt) continue;
      candidates.push({
        repo: repoName,
        url: `https://github.com/${owner}/${repoName}`,
        pushedAt: meta.pushedAt,
      });
    }
    recentRepos = candidates
      .sort((a, b) => b.pushedAt.localeCompare(a.pushedAt) || a.repo.localeCompare(b.repo))
      .slice(0, config.auto.recent_repos.limit);
  }

  const fallbackGreeting = { zh: "很高兴你路过这里", en: "Good to see you here" };
  const pickedGreeting = pickFromPool(config.header.greetings, fallbackGreeting, options);
  const heroGreeting = { zh: pickedGreeting.zh.trim(), en: pickedGreeting.en.trim() };

  return {
    owner,
    heroGreeting,
    featured,
    moreProjects,
    languages,
    recentRepos,
    warnings,
  };
}
