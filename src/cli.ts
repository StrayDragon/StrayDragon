import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { loadProfileConfig } from "./config/load.ts";
import { createGraphqlClient } from "./github/client.ts";
import { resolveGitHubContext } from "./github/context.ts";
import { fetchContributionsGraphql, fetchPublicCalendarPage } from "./github/contributions.ts";
import { fetchPublicProfile } from "./github/profile.ts";
import { fetchRecentActivityGraphql } from "./github/recent-activity.ts";
import { fetchTrackedRepositories } from "./github/repositories.ts";
import {
  compareVisibleDiffWithHead,
  extractCurrentImageSha,
  listGeneratedFilesAtCommit,
} from "./readme/diff.ts";
import { generateReadme, IMAGE_SHA_PLACEHOLDER, validateReadmeOutput } from "./readme/generate.ts";
import { FontRegistry } from "./render/fonts.ts";
import { renderAllBlocks } from "./render/index.ts";
import { computeContributionStats } from "./stats/ignore.ts";
import { computeRecentActivityStats } from "./stats/recent-activity.ts";
import { computeRepositoryStats } from "./stats/repositories.ts";
import type {
  ContributionsStats,
  FetchMetaFile,
  RawContributionsFile,
  RawProfileData,
  RawRecentActivityFile,
  RawRepositoriesFile,
  RecentActivityStats,
  RepositoriesStats,
} from "./stats/types.ts";

interface CliArgs {
  command: string;
  configPath: string;
  owner?: string;
  repo?: string;
  sha?: string;
  offline: boolean;
  json: boolean;
  publicCalendar: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const command = argv[0] ?? "build";
  const args: CliArgs = {
    command,
    configPath: "data/profile.yml",
    offline: false,
    json: false,
    publicCalendar: false,
  };

  for (let i = 1; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--config" && argv[i + 1]) {
      args.configPath = argv[++i] ?? args.configPath;
    } else if (flag === "--owner" && argv[i + 1]) {
      args.owner = argv[++i];
    } else if (flag === "--repo" && argv[i + 1]) {
      args.repo = argv[++i];
    } else if (flag === "--sha" && argv[i + 1]) {
      args.sha = argv[++i];
    } else if (flag === "--offline") {
      args.offline = true;
    } else if (flag === "--json") {
      args.json = true;
    } else if (flag === "--public-calendar") {
      args.publicCalendar = true;
    }
  }

  return args;
}

function writeJson(filePath: string, data: unknown): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

async function runValidate(repoRoot: string, args: CliArgs) {
  const config = loadProfileConfig(resolve(repoRoot, args.configPath));
  console.log(
    `[validate] OK: ${args.configPath} (featured=${config.featured.items.length}, categories=${config.more_projects.categories.length})`,
  );
  return config;
}

async function runFetch(repoRoot: string, args: CliArgs) {
  const config = loadProfileConfig(resolve(repoRoot, args.configPath));
  const ctx = resolveGitHubContext({ owner: args.owner, repo: args.repo });
  const gql = createGraphqlClient(ctx.token);

  console.log(`[fetch] 开始抓取公开数据: owner=${ctx.owner}, repo=${ctx.repo}`);

  const profile = await fetchPublicProfile(gql, ctx.owner);
  const repositories = await fetchTrackedRepositories(gql, ctx.owner, config);

  let contributions: RawContributionsFile | null = null;
  let contribSource = "skipped";
  if (config.sections.year) {
    if (args.publicCalendar) {
      contributions = await fetchPublicCalendarPage(ctx.owner, config.auto.contributions.timezone);
      contribSource = "public-calendar";
    } else {
      contributions = await fetchContributionsGraphql(
        gql,
        ctx.owner,
        config.auto.contributions.timezone,
      );
      contribSource = "graphql";
    }
  }

  let recentActivity: RawRecentActivityFile | null = null;
  let recentActivitySource = "skipped";
  if (config.sections.recent_activity) {
    recentActivity = await fetchRecentActivityGraphql(
      gql,
      ctx.owner,
      config.recent_activity.window_days,
      config.auto.contributions.timezone,
    );
    recentActivitySource = "graphql";
  }

  const rawDir = join(repoRoot, "data/raw");
  writeJson(join(rawDir, "profile.json"), profile);
  writeJson(join(rawDir, "repositories.json"), repositories);
  if (contributions) {
    writeJson(join(rawDir, "contributions.json"), contributions);
  }
  if (recentActivity) {
    writeJson(join(rawDir, "recent-activity.json"), recentActivity);
  }

  const meta: FetchMetaFile = {
    fetchedAt: new Date().toISOString(),
    owner: ctx.owner,
    repo: ctx.repo,
    sources: {
      profile: "graphql",
      repositories: "graphql",
      contributions: contribSource,
      recentActivity: recentActivitySource,
      languagesFetched: config.sections.year && config.auto.languages.show,
      recentReposFetched: config.sections.year && config.auto.recent_repos.show,
    },
  };
  writeJson(join(rawDir, "fetch-meta.json"), meta);
  console.log(
    `[fetch] 完成: 已写入 data/raw/ (contributions=${contribSource}, recentActivity=${recentActivitySource})`,
  );
}

async function runCompute(repoRoot: string, args: CliArgs) {
  const config = loadProfileConfig(resolve(repoRoot, args.configPath));
  const rawDir = join(repoRoot, "data/raw");
  const statsDir = join(repoRoot, "data/stats");

  const profile = readJson<RawProfileData>(join(rawDir, "profile.json"));
  const owner = args.owner ?? profile.login;
  const rawRepos = readJson<RawRepositoriesFile>(join(rawDir, "repositories.json"));
  const repoStats = computeRepositoryStats(rawRepos, config, owner);
  writeJson(join(statsDir, "repositories.json"), repoStats);

  let contribStats: ContributionsStats | null = null;
  if (config.sections.year) {
    const rawContribs = readJson<RawContributionsFile>(join(rawDir, "contributions.json"));
    contribStats = computeContributionStats(rawContribs, config.ignore);
    writeJson(join(statsDir, "contributions.json"), contribStats);
    for (const w of contribStats.warnings) {
      console.warn(`[compute/warn] ${w}`);
    }
  }

  let recentActivityStats: RecentActivityStats | null = null;
  if (config.sections.recent_activity && existsSync(join(rawDir, "recent-activity.json"))) {
    const rawRecent = readJson<RawRecentActivityFile>(join(rawDir, "recent-activity.json"));
    recentActivityStats = computeRecentActivityStats(rawRecent, config);
    writeJson(join(statsDir, "recent-activity.json"), recentActivityStats);
    for (const w of recentActivityStats.warnings) {
      console.warn(`[compute/warn] ${w}`);
    }
  }

  for (const w of repoStats.warnings) {
    console.warn(`[compute/warn] ${w}`);
  }

  console.log(
    `[compute] 完成: featured=${repoStats.featured.length}, recent_activity=${recentActivityStats ? `${recentActivityStats.publicItems.length} public${recentActivityStats.privateItem ? " + private" : ""}` : "skipped"}, total_contributions=${contribStats?.total ?? "skipped"}`,
  );
}

async function runRender(repoRoot: string, args: CliArgs) {
  const config = loadProfileConfig(resolve(repoRoot, args.configPath));
  const rawDir = join(repoRoot, "data/raw");
  const statsDir = join(repoRoot, "data/stats");

  const profile = readJson<RawProfileData>(join(rawDir, "profile.json"));
  const owner = args.owner ?? process.env.GITHUB_REPOSITORY_OWNER ?? profile.login;
  const envRepo = process.env.GITHUB_REPOSITORY?.split("/")[1];
  const repo = args.repo ?? envRepo ?? owner;

  const repoStats = readJson<RepositoriesStats>(join(statsDir, "repositories.json"));
  const contribStats =
    config.sections.year && existsSync(join(statsDir, "contributions.json"))
      ? readJson<ContributionsStats>(join(statsDir, "contributions.json"))
      : null;
  const recentActivityStats =
    config.sections.recent_activity && existsSync(join(statsDir, "recent-activity.json"))
      ? readJson<RecentActivityStats>(join(statsDir, "recent-activity.json"))
      : null;

  const fonts = await FontRegistry.create(join(repoRoot, "assets/fonts"));
  try {
    const rendered = renderAllBlocks({
      config,
      profile,
      contributionStats: contribStats,
      recentActivityStats,
      repoStats,
      fonts,
      artRootDir: join(repoRoot, "assets/art"),
    });

    // Clean and write assets/generated deterministically
    const genDir = join(repoRoot, "assets/generated");
    rmSync(genDir, { recursive: true, force: true });
    for (const asset of rendered.assets) {
      const fullPath = join(repoRoot, asset.relPath);
      mkdirSync(dirname(fullPath), { recursive: true });
      writeFileSync(fullPath, asset.content, "utf8");
    }

    for (const w of rendered.warnings) {
      console.warn(`[render/warn] ${w}`);
    }

    // Determine SHA for README pre-render: explicit --sha, else existing HEAD image sha, else placeholder
    let targetSha = args.sha;
    if (!targetSha) {
      const readmePath = join(repoRoot, "README.md");
      if (existsSync(readmePath)) {
        const existing = readFileSync(readmePath, "utf8");
        targetSha = extractCurrentImageSha(existing, owner, repo) ?? undefined;
      }
    }
    const effectiveSha = targetSha ?? IMAGE_SHA_PLACEHOLDER;

    const readme = generateReadme({
      owner,
      repo,
      imageSha: effectiveSha,
      config,
      profile,
      contributionStats: contribStats,
      recentActivityStats,
      repoStats,
      artState: rendered.artState,
    });

    validateReadmeOutput(readme, rendered.assets, owner, repo, effectiveSha, {
      allowPlaceholder: effectiveSha === IMAGE_SHA_PLACEHOLDER,
    });
    if (args.sha) {
      const committedFiles = listGeneratedFilesAtCommit(repoRoot, args.sha);
      if (!committedFiles) {
        throw new Error(
          `[pin] 无法在 Git 提交 ${args.sha} 中读取 assets/generated，已中止写入 README.md`,
        );
      }
      const committedSet = new Set(committedFiles);
      const missing = rendered.assets
        .map((a) => a.relPath)
        .filter((relPath) => !committedSet.has(relPath));
      if (missing.length > 0) {
        throw new Error(
          `[pin] 提交 ${args.sha} 缺少 ${missing.length} 个 README 引用的资源（如 ${missing[0]}），已中止写入 README.md`,
        );
      }
    }
    writeFileSync(join(repoRoot, "README.md"), readme, "utf8");

    const maxBytes = Math.max(...rendered.assets.map((a) => Buffer.byteLength(a.content, "utf8")));
    console.log(
      `[render] 完成: 生成 ${rendered.assets.length} 张 SVG (单图最大 ${(maxBytes / 1024).toFixed(1)} KB)，README 已预校验 (sha=${effectiveSha})`,
    );
  } finally {
    fonts.destroy();
  }
}

async function runPin(repoRoot: string, args: CliArgs) {
  if (!args.sha || !/^[0-9a-f]{7,40}$/i.test(args.sha)) {
    throw new Error(`[pin] 必须传入合法的 --sha <commit-sha>，收到: ${args.sha ?? "(空)"}`);
  }
  await runRender(repoRoot, { ...args, sha: args.sha });
  console.log(`[pin] README.md 已锁定并校验图片提交号: ${args.sha}`);
}

async function runCheckDiff(repoRoot: string, args: CliArgs) {
  const rawProfilePath = join(repoRoot, "data/raw/profile.json");
  const profile = existsSync(rawProfilePath) ? readJson<RawProfileData>(rawProfilePath) : null;
  const owner =
    args.owner ?? process.env.GITHUB_REPOSITORY_OWNER ?? profile?.login ?? "StrayDragon";
  const envRepo = process.env.GITHUB_REPOSITORY?.split("/")[1];
  const repo = args.repo ?? envRepo ?? owner;

  const diff = compareVisibleDiffWithHead(repoRoot, owner, repo);
  if (args.json) {
    console.log(JSON.stringify(diff));
  } else {
    console.log(
      `[check-diff] imagesChanged=${diff.imagesChanged} (${diff.changedImageFiles.length} files), readmeChanged=${diff.readmeChanged}, headImageSha=${diff.headImageSha ?? "none"}`,
    );
  }
}

async function main() {
  const repoRoot = process.cwd();
  const args = parseArgs(process.argv.slice(2));

  switch (args.command) {
    case "validate":
      await runValidate(repoRoot, args);
      break;
    case "fetch":
      await runFetch(repoRoot, args);
      break;
    case "compute":
      await runCompute(repoRoot, args);
      break;
    case "render":
      await runRender(repoRoot, args);
      break;
    case "build":
      await runValidate(repoRoot, args);
      if (!args.offline) {
        await runFetch(repoRoot, args);
      }
      await runCompute(repoRoot, args);
      await runRender(repoRoot, args);
      break;
    case "pin":
      await runPin(repoRoot, args);
      break;
    case "check-diff":
      await runCheckDiff(repoRoot, args);
      break;
    default:
      throw new Error(`未知子命令: ${args.command}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
