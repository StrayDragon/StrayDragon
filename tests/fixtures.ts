import { getAllTrackedRepos, loadProfileConfig } from "../src/config/load.ts";
import type {
  RawContributionDay,
  RawContributionsFile,
  RawProfileData,
  RawRecentActivityFile,
  RawRepositoriesFile,
} from "../src/stats/types.ts";

export const UNPUBLISHED_COMMENTED_REPOS = [
  "pi-x-agents",
  "synode",
  "tokenizerhub",
  "dsh-llm-commandcode",
  "xiaozhi-esp32-server-lite",
  "exhaust-minimax",
] as const;

export function makeFixtureProfile(overrides?: Partial<RawProfileData>): RawProfileData {
  return {
    login: "StrayDragon",
    name: "L8ng",
    location: "Beijing, China",
    bio: "Building practical AI Agent & backend tooling.",
    blog: "https://straydragon.github.io/",
    ...overrides,
  };
}

/**
 * Generates a deterministic 53-week raw contributions fixture matching PRD 1.1 & 6.5:
 * - Window: 2025-12-21 (Sunday) .. 2026-12-24 (Thursday) => 369 days (52 complete weeks + 1 incomplete week of 5 days)
 * - Total raw contributions: 19,991
 * - Anomaly week 2026-07-12..2026-07-18: 1,613
 * - After default ignore rule (2026-07-12..2026-07-18): 18,378
 */
export function makeBaselineContributionsFixture(): RawContributionsFile {
  const start = Date.UTC(2025, 11, 21); // 2025-12-21 (Sun)
  const end = Date.UTC(2026, 11, 24); // 2026-12-24 (Thu)
  const days: RawContributionDay[] = [];

  for (let t = start; t <= end; t += 86_400_000) {
    const d = new Date(t);
    const iso = d.toISOString().slice(0, 10);
    const weekday = d.getUTCDay();
    days.push({ date: iso, count: 0, weekday });
  }

  // Fill anomaly week 2026-07-12..2026-07-18 to sum exactly to 1,613
  const anomalyCounts = [230, 230, 230, 230, 231, 231, 231]; // sum = 1613
  let anomalyIdx = 0;
  for (const day of days) {
    if (day.date >= "2026-07-12" && day.date <= "2026-07-18") {
      day.count = anomalyCounts[anomalyIdx++] ?? 0;
    }
  }

  // Distribute remaining 18,378 deterministically across the other 362 days
  // Base 50 per day => 362 * 50 = 18,100; remaining 278 added to a clean non-anomaly week (2026-03-01..2026-03-07)
  // so 2026-03-01..2026-03-07 becomes the clear second-highest complete week (350 + 278 = 628)
  let remaining = 18_378;
  for (const day of days) {
    if (day.date >= "2026-07-12" && day.date <= "2026-07-18") continue;
    day.count = 50;
    remaining -= 50;
  }

  // Add remaining 278 to 2026-03-01..2026-03-07
  const bonusWeekDays = days.filter((d) => d.date >= "2026-03-01" && d.date <= "2026-03-07");
  let idx = 0;
  while (remaining > 0 && bonusWeekDays.length > 0) {
    const target = bonusWeekDays[idx % bonusWeekDays.length];
    if (target) target.count += 1;
    remaining -= 1;
    idx += 1;
  }

  return {
    owner: "StrayDragon",
    source: "fixture",
    window: {
      from: "2025-12-21",
      to: "2026-12-24",
      timezone: "Asia/Shanghai",
      weekStart: "sunday",
    },
    days,
  };
}

export function makeFixtureRepositories(configPath = "data/profile.yml"): RawRepositoriesFile {
  const config = loadProfileConfig(configPath);
  const repos = getAllTrackedRepos(config);
  const repositories: RawRepositoriesFile["repositories"] = {};

  repos.forEach((repo, i) => {
    const day = String((i % 24) + 1).padStart(2, "0");
    repositories[repo] = {
      name: repo,
      nameWithOwner: `StrayDragon/${repo}`,
      owner: "StrayDragon",
      isPrivate: false,
      visibility: "PUBLIC",
      isArchived: repo === "dify-openapi",
      stargazerCount: (i + 1) * 7,
      pushedAt: `2026-12-${day}T10:00:00Z`,
      languages: [
        {
          name: i % 2 === 0 ? "Rust" : "Python",
          color: i % 2 === 0 ? "#dea584" : "#3572A5",
          size: (i + 1) * 10000,
        },
        { name: "TypeScript", color: "#3178c6", size: (i + 1) * 3000 },
      ],
    };
  });

  return {
    owner: "StrayDragon",
    repositories,
  };
}

export function makeFixtureRecentActivity(
  overrides?: Partial<RawRecentActivityFile>,
): RawRecentActivityFile {
  return {
    owner: "StrayDragon",
    source: "fixture",
    window: {
      days: 30,
      from: "2026-11-26",
      to: "2026-12-25",
      timezone: "Asia/Shanghai",
    },
    publicRepos: [
      {
        name: "xylitol",
        nameWithOwner: "StrayDragon/xylitol",
        owner: "StrayDragon",
        url: "https://github.com/StrayDragon/xylitol",
        description: "Personal coding agent",
        isPrivate: false,
        visibility: "PUBLIC",
        isArchived: false,
        contributionsCount: 42,
        primaryLanguage: { name: "Rust", color: "#dea584" },
        pushedAt: "2026-12-24T12:00:00Z",
      },
      {
        name: "llman-sdd",
        nameWithOwner: "StrayDragon/llman-sdd",
        owner: "StrayDragon",
        url: "https://github.com/StrayDragon/llman-sdd",
        description: "Spec-driven workflow CLI",
        isPrivate: false,
        visibility: "PUBLIC",
        isArchived: false,
        contributionsCount: 19,
        primaryLanguage: { name: "Rust", color: "#dea584" },
        pushedAt: "2026-12-22T09:30:00Z",
      },
      {
        name: "scalim",
        nameWithOwner: "StrayDragon/scalim",
        owner: "StrayDragon",
        url: "https://github.com/StrayDragon/scalim",
        description: "Memory-efficient dataflow orchestration",
        isPrivate: false,
        visibility: "PUBLIC",
        isArchived: false,
        contributionsCount: 8,
        primaryLanguage: { name: "Python", color: "#3572A5" },
        pushedAt: "2026-12-18T08:00:00Z",
      },
    ],
    restrictedContributionsCount: 18,
    ...overrides,
  };
}
