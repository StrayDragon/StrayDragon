import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { loadProfileConfig } from "../src/config/load.ts";
import { generateReadme, validateReadmeOutput } from "../src/readme/generate.ts";
import { FontRegistry, RenderError } from "../src/render/fonts.ts";
import { renderAllBlocks } from "../src/render/index.ts";
import { computeContributionStats } from "../src/stats/ignore.ts";
import { computeRepositoryStats } from "../src/stats/repositories.ts";
import {
  makeBaselineContributionsFixture,
  makeFixtureProfile,
  makeFixtureRepositories,
  UNPUBLISHED_COMMENTED_REPOS,
} from "./fixtures.ts";

let fonts: FontRegistry;

beforeAll(async () => {
  fonts = await FontRegistry.create("assets/fonts");
});

afterAll(() => {
  fonts.destroy();
});

describe("Vector rendering, determinism, size budgets, README & workflow (AC-04~08, AC-14~20)", () => {
  test("renders all 6 blocks deterministically, zero <text>, zero internal media queries, within size budgets", () => {
    const config = loadProfileConfig("data/profile.yml");
    const profile = makeFixtureProfile();
    const rawContribs = makeBaselineContributionsFixture();
    const rawRepos = makeFixtureRepositories();
    const contributionStats = computeContributionStats(rawContribs, config.ignore);
    const repoStats = computeRepositoryStats(rawRepos, config, "StrayDragon");

    const run1 = renderAllBlocks({
      config,
      profile,
      contributionStats,
      repoStats,
      fonts,
      artRootDir: "assets/art",
    });
    const run2 = renderAllBlocks({
      config,
      profile,
      contributionStats,
      repoStats,
      fonts,
      artRootDir: "assets/art",
    });

    // Byte-for-byte determinism (AC-18)
    expect(run1.assets.length).toBe(run2.assets.length);
    for (let i = 0; i < run1.assets.length; i++) {
      expect(run1.assets[i]?.relPath).toBe(run2.assets[i]?.relPath);
      expect(run1.assets[i]?.content).toBe(run2.assets[i]?.content);
    }

    // Per-image budget <= 500 KB and single-theme wide page total <= 5 MB (PRD 11.3 / AC-18)
    let lightWideTotalBytes = 0;
    let darkWideTotalBytes = 0;
    for (const asset of run1.assets) {
      const bytes = Buffer.byteLength(asset.content, "utf8");
      expect(bytes).toBeLessThanOrEqual(500 * 1024);

      // Zero <text> elements (100% text-to-path)
      expect(asset.content).not.toContain("<text");
      // Zero internal CSS media queries (fixed theme colors)
      expect(asset.content).not.toContain("prefers-color-scheme");

      if (asset.relPath.endsWith("/light.svg")) lightWideTotalBytes += bytes;
      if (asset.relPath.endsWith("/dark.svg")) darkWideTotalBytes += bytes;
    }

    expect(lightWideTotalBytes).toBeLessThanOrEqual(5 * 1024 * 1024);
    expect(darkWideTotalBytes).toBeLessThanOrEqual(5 * 1024 * 1024);

    // Validate README structure (AC-05, AC-06, AC-07, AC-14, AC-16, AC-20)
    const testSha = "0123456789abcdef0123456789abcdef01234567";
    const readme = generateReadme({
      owner: "StrayDragon",
      repo: "StrayDragon",
      imageSha: testSha,
      config,
      profile,
      contributionStats,
      repoStats,
      artState: run1.artState,
    });

    validateReadmeOutput(readme, run1.assets, "StrayDragon", "StrayDragon", testSha);

    // 4-layer responsive <picture> with max-width: 600px
    expect(readme).toContain("(max-width: 600px) and (prefers-color-scheme: dark)");
    expect(readme).toContain("(max-width: 600px) and (prefers-color-scheme: light)");
    expect(readme).toContain("由配置文件自动生成");
    expect(readme).not.toContain("github-metrics.svg");

    // AC-14: show_note is false by default -> no exclusion wording in README alt
    expect(readme).not.toContain("已排除部分统计");
    expect(readme).not.toContain("排除该异常高峰周");

    // AC-07: none of the unpublished repos appear in README
    for (const priv of UNPUBLISHED_COMMENTED_REPOS) {
      expect(readme).not.toContain(priv);
    }
  });

  test("AC-14: ignore.show_note = true emits ONLY generic note without dates/reasons/counts", () => {
    const baseCfg = loadProfileConfig("data/profile.yml");
    const cfg = {
      ...baseCfg,
      ignore: {
        ...baseCfg.ignore,
        show_note: true,
      },
    };
    const profile = makeFixtureProfile();
    const contributionStats = computeContributionStats(
      makeBaselineContributionsFixture(),
      cfg.ignore,
    );
    const repoStats = computeRepositoryStats(makeFixtureRepositories(), cfg, "StrayDragon");

    const rendered = renderAllBlocks({
      config: cfg,
      profile,
      contributionStats,
      repoStats,
      fonts,
      artRootDir: "assets/art",
    });
    const readme = generateReadme({
      owner: "StrayDragon",
      repo: "StrayDragon",
      imageSha: "abcdef1234567890",
      config: cfg,
      profile,
      contributionStats,
      repoStats,
      artState: rendered.artState,
    });

    expect(readme).toContain("已排除部分统计");
    expect(readme).not.toContain("2026-07-12");
    expect(readme).not.toContain("排除该异常高峰周");
  });

  test("AC-18: missing glyph (.notdef) fails fast with character & codepoint diagnostics", () => {
    // Private Use Area U+E000 is not present in Liberation or SourceHanSansCN
    expect(() => fonts.shape("Test \uE000", "body", 16, "header.tagline_zh")).toThrow(RenderError);
  });

  test("AC-15 & AC-20: workflow has minimal permissions, concurrency, no METRICS_TOKEN, no --force, legacy files untouched", () => {
    const wf = readFileSync(".github/workflows/profile-readme.yml", "utf8");
    expect(wf).toContain("contents: write");
    expect(wf).toContain("GITHUB_TOKEN");
    expect(wf).toContain("concurrency:");
    expect(wf).toContain("timeout-minutes: 10");
    expect(wf).not.toContain("METRICS_TOKEN");
    expect(wf).not.toContain("--force");
    const pathsBlock = wf.split("permissions:")[0] ?? "";
    expect(pathsBlock).not.toContain("README.md");
    expect(pathsBlock).not.toContain("assets/generated");
    expect(pathsBlock).not.toContain("data/raw");
    expect(pathsBlock).not.toContain("data/stats");
  });
});
