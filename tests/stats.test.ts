import { describe, expect, test } from "bun:test";
import { loadProfileConfig } from "../src/config/load.ts";
import { computeContributionStats, StatsError } from "../src/stats/ignore.ts";
import { computeRecentActivityStats } from "../src/stats/recent-activity.ts";
import { computeRepositoryStats } from "../src/stats/repositories.ts";
import type { RawContributionsFile } from "../src/stats/types.ts";
import {
  makeBaselineContributionsFixture,
  makeFixtureRecentActivity,
  makeFixtureRepositories,
} from "./fixtures.ts";

describe("Contribution ignore engine (AC-10, AC-11, AC-12)", () => {
  test("AC-10: disabled or empty ignore returns raw 19,991 total and 1,613 peak week unchanged", () => {
    const raw = makeBaselineContributionsFixture();
    const stats = computeContributionStats(raw, {
      enabled: false,
      dates: [],
      ranges: [{ from: "2026-07-12", to: "2026-07-18" }],
      repositories: [],
      thresholds: [],
      show_note: false,
    });

    expect(stats.rawTotal).toBe(19_991);
    expect(stats.total).toBe(19_991);
    expect(stats.excludedTotal).toBe(0);
    expect(stats.hasExclusions).toBe(false);
    expect(stats.peakWeek?.startDate).toBe("2026-07-12");
    expect(stats.peakWeek?.total).toBe(1_613);
    expect(stats.yMax).toBeGreaterThanOrEqual(1_613);
  });

  test("AC-11: default YAML thresholds (day > 200, week > 1000) filter baseline anomaly week to 18,378 with lower yMax", () => {
    const cfg = loadProfileConfig("data/profile.yml");
    const raw = makeBaselineContributionsFixture();
    const rawBefore = JSON.stringify(raw);

    const stats = computeContributionStats(raw, cfg.ignore);

    expect(JSON.stringify(raw)).toBe(rawBefore); // raw is never mutated
    expect(stats.rawTotal).toBe(19_991);
    expect(stats.total).toBe(18_378);
    expect(stats.excludedTotal).toBe(1_613);
    expect(stats.hasExclusions).toBe(true);
    expect(stats.peakWeek?.startDate).toBe("2026-03-01");
    expect(stats.peakWeek?.total).toBe(628);
    expect(stats.yMax).toBe(700); // recomputed from 628, NOT from raw 1613
  });

  test("AC-11: overlapping dates & ranges apply as union without double subtraction", () => {
    const raw = makeBaselineContributionsFixture();
    const stats = computeContributionStats(raw, {
      enabled: true,
      dates: [{ date: "2026-07-12" }, { date: "2026-07-15" }],
      ranges: [
        { from: "2026-07-12", to: "2026-07-16" },
        { from: "2026-07-14", to: "2026-07-18" },
      ],
      repositories: [],
      thresholds: [],
      show_note: false,
    });
    expect(stats.total).toBe(18_378);
  });

  test("AC-11: day threshold (strictly >) runs before week threshold; incomplete week excluded from week threshold & peak", () => {
    const raw: RawContributionsFile = {
      owner: "StrayDragon",
      source: "fixture",
      window: {
        from: "2026-12-06",
        to: "2026-12-24",
        timezone: "Asia/Shanghai",
        weekStart: "sunday",
      },
      days: [
        // Complete week 1 (Sun 12-06 .. Sat 12-12): one huge day (100) + six days of 10 => raw 160
        { date: "2026-12-06", count: 100, weekday: 0 },
        { date: "2026-12-07", count: 10, weekday: 1 },
        { date: "2026-12-08", count: 10, weekday: 2 },
        { date: "2026-12-09", count: 10, weekday: 3 },
        { date: "2026-12-10", count: 10, weekday: 4 },
        { date: "2026-12-11", count: 10, weekday: 5 },
        { date: "2026-12-12", count: 10, weekday: 6 },
        // Complete week 2 (Sun 12-13 .. Sat 12-19): seven days of 15 => 105 (strictly > 100 triggers week threshold)
        { date: "2026-12-13", count: 15, weekday: 0 },
        { date: "2026-12-14", count: 15, weekday: 1 },
        { date: "2026-12-15", count: 15, weekday: 2 },
        { date: "2026-12-16", count: 15, weekday: 3 },
        { date: "2026-12-17", count: 15, weekday: 4 },
        { date: "2026-12-18", count: 15, weekday: 5 },
        { date: "2026-12-19", count: 15, weekday: 6 },
        // Incomplete trailing week (Sun 12-20 .. Thu 12-24): 5 days of 30 => 150 (> 100, but incomplete!)
        { date: "2026-12-20", count: 30, weekday: 0 },
        { date: "2026-12-21", count: 30, weekday: 1 },
        { date: "2026-12-22", count: 30, weekday: 2 },
        { date: "2026-12-23", count: 30, weekday: 3 },
        { date: "2026-12-24", count: 30, weekday: 4 },
      ],
    };

    const stats = computeContributionStats(raw, {
      enabled: true,
      dates: [],
      ranges: [],
      repositories: [],
      thresholds: [
        { unit: "day", gt: 50 }, // zeroes 2026-12-06 (100 > 50); week 1 drops to 60 (<= 100, survives!)
        { unit: "week", gt: 100 }, // zeroes complete week 2 (105 > 100), does NOT touch incomplete week 3 (150)
      ],
      show_note: false,
    });

    expect(stats.weeks[0]?.total).toBe(60);
    expect(stats.weeks[1]?.total).toBe(0);
    expect(stats.weeks[1]?.excludedByWeekThreshold).toBe(true);
    expect(stats.weeks[2]?.complete).toBe(false);
    expect(stats.weeks[2]?.total).toBe(150);
    expect(stats.total).toBe(210);
    // Peak week MUST be from complete weeks only => week 1 (60), NOT incomplete week 3 (150)
    expect(stats.peakWeek?.startDate).toBe("2026-12-06");
    expect(stats.peakWeek?.total).toBe(60);
  });

  test("AC-11: default YAML thresholds filter multi-week July burst & isolated daily spikes without creating a 0-trough", () => {
    const cfg = loadProfileConfig("data/profile.yml");
    const raw: RawContributionsFile = {
      owner: "StrayDragon",
      source: "fixture",
      window: {
        from: "2026-07-05",
        to: "2026-07-25",
        timezone: "Asia/Shanghai",
        weekStart: "sunday",
      },
      days: [
        // Week 1 (2026-07-05..07-11): raw 1228, 3 spike days (>200) + 4 normal days = 484 remaining
        { date: "2026-07-05", count: 26, weekday: 0 },
        { date: "2026-07-06", count: 100, weekday: 1 },
        { date: "2026-07-07", count: 180, weekday: 2 },
        { date: "2026-07-08", count: 178, weekday: 3 },
        { date: "2026-07-09", count: 238, weekday: 4 },
        { date: "2026-07-10", count: 280, weekday: 5 },
        { date: "2026-07-11", count: 226, weekday: 6 },
        // Week 2 (2026-07-12..07-18): raw 1613, 5 spike days (>200) + 2 normal days = 358 remaining
        { date: "2026-07-12", count: 183, weekday: 0 },
        { date: "2026-07-13", count: 203, weekday: 1 },
        { date: "2026-07-14", count: 247, weekday: 2 },
        { date: "2026-07-15", count: 175, weekday: 3 },
        { date: "2026-07-16", count: 331, weekday: 4 },
        { date: "2026-07-17", count: 209, weekday: 5 },
        { date: "2026-07-18", count: 265, weekday: 6 },
        // Week 3 (2026-07-19..07-25): raw 1543, 4 spike days (>200) + 3 normal days = 256 remaining
        { date: "2026-07-19", count: 368, weekday: 0 },
        { date: "2026-07-20", count: 252, weekday: 1 },
        { date: "2026-07-21", count: 436, weekday: 2 },
        { date: "2026-07-22", count: 77, weekday: 3 },
        { date: "2026-07-23", count: 178, weekday: 4 },
        { date: "2026-07-24", count: 231, weekday: 5 },
        { date: "2026-07-25", count: 1, weekday: 6 },
      ],
    };

    const stats = computeContributionStats(raw, cfg.ignore);
    expect(stats.weeks).toHaveLength(3);
    expect(stats.weeks[0]?.total).toBe(484);
    expect(stats.weeks[1]?.total).toBe(358);
    expect(stats.weeks[2]?.total).toBe(256);
    expect(stats.peakWeek?.startDate).toBe("2026-07-05");
    expect(stats.peakWeek?.total).toBe(484);
    expect(stats.yMax).toBe(500);
  });

  test("AC-11: out-of-window date produces warning without failing; all-excluded gives total 0 & minimal yMax", () => {
    const raw = makeBaselineContributionsFixture();
    const outStats = computeContributionStats(raw, {
      enabled: true,
      dates: [{ date: "2020-01-01" }],
      ranges: [],
      repositories: [],
      thresholds: [],
      show_note: false,
    });
    expect(outStats.warnings.length).toBeGreaterThan(0);
    expect(outStats.total).toBe(19_991);

    const allZero = computeContributionStats(raw, {
      enabled: true,
      dates: [],
      ranges: [{ from: "2025-12-21", to: "2026-12-24" }],
      repositories: [],
      thresholds: [],
      show_note: false,
    });
    expect(allZero.total).toBe(0);
    expect(allZero.peakWeek).toBeNull();
    expect(allZero.yMax).toBe(10);
  });

  test("AC-12: public calendar fails when ignore.repositories is enabled; test adapter subtracts & reconciles", () => {
    const raw = makeBaselineContributionsFixture();
    expect(() =>
      computeContributionStats(raw, {
        enabled: true,
        dates: [],
        ranges: [],
        repositories: [{ repo: "StrayDragon" }],
        thresholds: [],
        show_note: false,
      }),
    ).toThrow(StatsError);

    const withAttr: RawContributionsFile = {
      owner: "StrayDragon",
      source: "fixture",
      window: {
        from: "2026-12-20",
        to: "2026-12-21",
        timezone: "Asia/Shanghai",
        weekStart: "sunday",
      },
      days: [
        { date: "2026-12-20", count: 10, weekday: 0 },
        { date: "2026-12-21", count: 5, weekday: 1 },
      ],
      repoAttribution: {
        "2026-12-20": { StrayDragon: 4, xylitol: 6 },
        "2026-12-21": { xylitol: 5 },
      },
    };

    const stats = computeContributionStats(withAttr, {
      enabled: true,
      dates: [],
      ranges: [],
      repositories: [{ repo: "StrayDragon" }],
      thresholds: [],
      show_note: false,
    });
    expect(stats.total).toBe(11);
    expect(stats.excludedTotal).toBe(4);

    // Mismatched reconciliation must fail without partial application
    const brokenAttr: RawContributionsFile = {
      ...withAttr,
      repoAttribution: {
        "2026-12-20": { StrayDragon: 99 },
      },
    };
    expect(() =>
      computeContributionStats(brokenAttr, {
        enabled: true,
        dates: [],
        ranges: [],
        repositories: [{ repo: "StrayDragon" }],
        thresholds: [],
        show_note: false,
      }),
    ).toThrow(StatsError);
  });
});

describe("Repository stats & AC-02 hiding public repos", () => {
  test("AC-02: removing a repo from YAML excludes it from featured, more, languages, and recent repos", () => {
    const cfg = loadProfileConfig("data/profile.yml");
    const rawRepos = makeFixtureRepositories();

    // Hide "xylitol" from featured and enable year + languages + recent_repos
    const modifiedCfg = {
      ...cfg,
      sections: {
        ...cfg.sections,
        year: true,
      },
      featured: {
        ...cfg.featured,
        items: cfg.featured.items.filter((i) => i.repo !== "xylitol"),
      },
      auto: {
        ...cfg.auto,
        languages: { show: true, limit: 3 },
        recent_repos: { show: true, limit: 5 },
      },
    };

    const stats = computeRepositoryStats(rawRepos, modifiedCfg, "StrayDragon");
    expect(stats.featured.some((i) => i.repo === "xylitol")).toBe(false);
    expect(stats.recentRepos.some((r) => r.repo === "xylitol")).toBe(false);
    // Archived repo (dify-openapi) must be excluded from recentRepos
    expect(stats.recentRepos.some((r) => r.repo === "dify-openapi")).toBe(false);
    expect(stats.languages.length).toBeGreaterThan(0);
  });

  test("scalim logo: false suppresses cached repo logo and header.greetings selects heroGreeting", () => {
    const cfg = loadProfileConfig("data/profile.yml");
    const rawRepos = makeFixtureRepositories();
    const scalim = rawRepos.repositories.scalim;
    if (!scalim) throw new Error("missing scalim");
    rawRepos.repositories.scalim = {
      ...scalim,
      logo: {
        mediaType: "image/svg+xml",
        data: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>',
        sourcePath: "docs/assets/logo.svg",
      },
    };

    const statsA = computeRepositoryStats(rawRepos, cfg, "StrayDragon", { seed: "greet-1" });
    const statsB = computeRepositoryStats(rawRepos, cfg, "StrayDragon", { seed: "greet-1" });
    expect(statsA.featured.find((i) => i.repo === "scalim")?.logo).toBeUndefined();
    expect(statsA.heroGreeting).toEqual(statsB.heroGreeting);
    if (!statsA.heroGreeting) throw new Error("missing heroGreeting");
    expect(statsA.heroGreeting.zh.length).toBeGreaterThan(0);
    expect(statsA.heroGreeting.en.length).toBeGreaterThan(0);
    expect(cfg.header.greetings).toContainEqual(statsA.heroGreeting);

    const firstGreeting = computeRepositoryStats(rawRepos, cfg, "StrayDragon", {
      random: () => 0,
    });
    const lastGreeting = computeRepositoryStats(rawRepos, cfg, "StrayDragon", {
      random: () => 0.99,
    });
    expect(firstGreeting.heroGreeting).toEqual(cfg.header.greetings[0]);
    expect(lastGreeting.heroGreeting).toEqual(
      cfg.header.greetings[cfg.header.greetings.length - 1],
    );
  });
});

describe("Recent activity stats & private contribution sanitization", () => {
  test("sorts public active repos by contribution count, respects public_limit, and sanitizes private contributions", () => {
    const cfg = loadProfileConfig("data/profile.yml");
    const raw = makeFixtureRecentActivity({
      publicRepos: [
        {
          name: "scalim",
          nameWithOwner: "StrayDragon/scalim",
          owner: "StrayDragon",
          url: "https://github.com/StrayDragon/scalim",
          description: null,
          isPrivate: false,
          visibility: "PUBLIC",
          isArchived: false,
          contributionsCount: 8,
          primaryLanguage: { name: "Python", color: "#3572A5" },
          pushedAt: "2026-12-18T08:00:00Z",
        },
        {
          name: "archived-repo",
          nameWithOwner: "StrayDragon/archived-repo",
          owner: "StrayDragon",
          url: "https://github.com/StrayDragon/archived-repo",
          description: null,
          isPrivate: false,
          visibility: "PUBLIC",
          isArchived: true,
          contributionsCount: 99,
          primaryLanguage: null,
          pushedAt: "2026-12-24T08:00:00Z",
        },
        {
          name: "xylitol",
          nameWithOwner: "StrayDragon/xylitol",
          owner: "StrayDragon",
          url: "https://github.com/StrayDragon/xylitol",
          description: null,
          isPrivate: false,
          visibility: "PUBLIC",
          isArchived: false,
          contributionsCount: 42,
          primaryLanguage: { name: "Rust", color: "#dea584" },
          pushedAt: "2026-12-24T12:00:00Z",
        },
        {
          name: "awesome-tool",
          nameWithOwner: "other-org/awesome-tool",
          owner: "other-org",
          url: "https://github.com/other-org/awesome-tool",
          description: null,
          isPrivate: false,
          visibility: "PUBLIC",
          isArchived: false,
          contributionsCount: 25,
          primaryLanguage: { name: "TypeScript", color: "#3178c6" },
          pushedAt: "2026-12-23T10:00:00Z",
        },
      ],
      restrictedContributionsCount: 14,
    });

    const limitedCfg = {
      ...cfg,
      recent_activity: {
        ...cfg.recent_activity,
        public_limit: 2,
      },
    };

    const stats1 = computeRecentActivityStats(raw, limitedCfg, { seed: "test-seed-1" });
    const stats2 = computeRecentActivityStats(raw, limitedCfg, { seed: "test-seed-1" });

    // Top 2 by contributionsCount, excluding archived
    expect(stats1.publicItems).toHaveLength(2);
    expect(stats1.publicItems[0]?.repo).toBe("xylitol");
    expect(stats1.publicItems[1]?.repo).toBe("other-org/awesome-tool");

    // Deterministic alias selection with seed
    expect(stats1.privateItem).not.toBeNull();
    expect(stats1.privateItem?.alias).toBe(stats2.privateItem?.alias);
    expect(cfg.recent_activity.private_aliases).toContain(stats1.privateItem?.alias ?? "");

    // Random generator override can pick different entries from the pool
    const firstPick = computeRecentActivityStats(raw, limitedCfg, { random: () => 0.0 });
    const lastPick = computeRecentActivityStats(raw, limitedCfg, { random: () => 0.99 });
    expect(firstPick.privateItem?.alias).toBe(cfg.recent_activity.private_aliases[0]);
    expect(lastPick.privateItem?.alias).toBe(
      cfg.recent_activity.private_aliases[cfg.recent_activity.private_aliases.length - 1],
    );

    // Zero restricted contributions => no private item
    const noPrivate = computeRecentActivityStats(
      { ...raw, restrictedContributionsCount: 0 },
      limitedCfg,
    );
    expect(noPrivate.privateItem).toBeNull();
  });
});
