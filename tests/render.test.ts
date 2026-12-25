import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { loadProfileConfig } from "../src/config/load.ts";
import { listGeneratedFilesAtCommit } from "../src/readme/diff.ts";
import {
  generateReadme,
  IMAGE_SHA_PLACEHOLDER,
  ReadmeError,
  validateReadmeOutput,
} from "../src/readme/generate.ts";
import { FontRegistry, RenderError } from "../src/render/fonts.ts";
import { renderAllBlocks } from "../src/render/index.ts";
import { computeContributionStats } from "../src/stats/ignore.ts";
import { computeRecentActivityStats } from "../src/stats/recent-activity.ts";
import { computeRepositoryStats } from "../src/stats/repositories.ts";
import {
  makeBaselineContributionsFixture,
  makeFixtureProfile,
  makeFixtureRecentActivity,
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
    const rawRecent = makeFixtureRecentActivity();
    const contributionStats = computeContributionStats(rawContribs, config.ignore);
    const repoStats = computeRepositoryStats(rawRepos, config, "StrayDragon", {
      seed: "render-hero-seed",
    });
    const recentActivityStats = computeRecentActivityStats(rawRecent, config, {
      seed: "render-test-seed",
    });

    const run1 = renderAllBlocks({
      config,
      profile,
      contributionStats,
      recentActivityStats,
      repoStats,
      fonts,
      artRootDir: "assets/art",
    });
    const run2 = renderAllBlocks({
      config,
      profile,
      contributionStats,
      recentActivityStats,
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
      // Zero internal prefers-color-scheme media queries (fixed theme colors)
      expect(asset.content).not.toContain("prefers-color-scheme");
      // Zero inline scripts
      expect(asset.content).not.toContain("<script");

      if (asset.relPath.endsWith("/light.svg")) lightWideTotalBytes += bytes;
      if (asset.relPath.endsWith("/dark.svg")) darkWideTotalBytes += bytes;
    }

    expect(lightWideTotalBytes).toBeLessThanOrEqual(5 * 1024 * 1024);
    expect(darkWideTotalBytes).toBeLessThanOrEqual(5 * 1024 * 1024);

    // Typography precision: never truncate fontSize/upem to 0.01
    const headerLight = run1.assets.find(
      (a) => a.relPath === "assets/generated/header/main/light.svg",
    );
    expect(headerLight?.content).toBeDefined();
    expect(headerLight?.content).not.toContain("scale(0.01,-0.01)");
    expect(headerLight?.content).toContain("@keyframes hDraw");
    expect(headerLight?.content).toContain("prefers-reduced-motion:reduce");
    // Curved blue underline spans across both Chinese and English greeting (not truncated to Chinese only)
    const ulMatch = headerLight?.content.match(
      /class="h-ul"[^>]*d="M ([0-9.]+) [0-9.]+ Q [0-9.]+ [0-9.]+ ([0-9.]+) /,
    );
    expect(ulMatch).not.toBeNull();
    const ulSpan = Number(ulMatch?.[2] ?? 0) - Number(ulMatch?.[1] ?? 0);
    const zhOnlyW = fonts.measureWidth(repoStats.heroGreeting?.zh ?? "", "body", 34, "test.zh");
    expect(ulSpan).toBeGreaterThan(zhOnlyW + 80);

    // Editorial art dividers + header constellation with one-time entrance & low-frequency egg CSS animations
    expect(headerLight?.content).toContain("art-float");
    expect(headerLight?.content).toContain("@keyframes birdEnter");
    expect(headerLight?.content).toContain("@keyframes birdFlap");
    expect(headerLight?.content).toContain("bird-enter");
    expect(headerLight?.content).toContain("bird-wing");
    expect(headerLight?.content).toContain("transform-box:fill-box");

    const featuredHeading = run1.assets.find(
      (a) => a.relPath === "assets/generated/featured/heading/light.svg",
    );
    expect(featuredHeading?.content).toContain("@keyframes artWaveDraw");
    expect(featuredHeading?.content).toContain("@keyframes bubblePop");
    expect(featuredHeading?.content).toContain("@keyframes bambooSway");
    expect(featuredHeading?.content).toContain("@keyframes pandaBlink");
    expect(featuredHeading?.content).toContain("@keyframes pandaEar");
    expect(featuredHeading?.content).toContain("panda-bamboo");
    expect(featuredHeading?.content).toContain("panda-eye");
    expect(featuredHeading?.content).toContain("panda-ear-l");
    expect(featuredHeading?.content).toContain("panda-bub-1");
    expect(featuredHeading?.content).toContain("panda-bub-2");
    expect(featuredHeading?.content).toContain("panda-bub-3");
    expect(featuredHeading?.content).toContain("transform-box:fill-box");
    expect(featuredHeading?.content).toContain("art-wave");
    expect(featuredHeading?.content).toContain("art-float");
    expect(featuredHeading?.content).toContain("prefers-reduced-motion:reduce");
    expect(featuredHeading?.content).toContain('stroke-linejoin="round" paint-order="stroke fill"');
    expect(headerLight?.content).toContain('stroke-linejoin="round" paint-order="stroke fill"');

    const moreHeading = run1.assets.find(
      (a) => a.relPath === "assets/generated/more-projects/heading/light.svg",
    );
    expect(moreHeading?.content).toContain("@keyframes artWaveDraw");
    expect(moreHeading?.content).toContain("@keyframes elkBlink");
    expect(moreHeading?.content).toContain("@keyframes elkMeteor");
    expect(moreHeading?.content).toContain("elk-eye");
    expect(moreHeading?.content).toContain("elk-meteor");
    expect(moreHeading?.content).toContain("transform-box:fill-box");
    expect(moreHeading?.content).toContain("prefers-reduced-motion:reduce");

    // Default config disables sections.year (GitHub native graph suffices)
    expect(run1.assets.some((a) => a.relPath.startsWith("assets/generated/year/"))).toBe(false);

    // Default config hides blog, email, and awesome-stars footer pills (awesome-stars lives in "其他")
    expect(
      run1.assets.some((a) => a.relPath.startsWith("assets/generated/header/blog-link/")),
    ).toBe(false);
    expect(
      run1.assets.some((a) => a.relPath.startsWith("assets/generated/footer/link-blog/")),
    ).toBe(false);
    expect(
      run1.assets.some((a) => a.relPath.startsWith("assets/generated/footer/link-email/")),
    ).toBe(false);
    expect(
      run1.assets.some((a) => a.relPath.startsWith("assets/generated/footer/link-awesome-stars/")),
    ).toBe(false);
    expect(
      run1.assets.some(
        (a) => a.relPath === "assets/generated/more-projects/chip-awesome-stars/light.svg",
      ),
    ).toBe(true);

    // Recent activity ("最近在干什么") heading + origami art + public capsules + private fun capsule
    const recentHeading = run1.assets.find(
      (a) => a.relPath === "assets/generated/recent-activity/heading/light.svg",
    );
    expect(recentHeading?.content).toContain("@keyframes artWaveDraw");
    expect(recentHeading?.content).toContain("@keyframes owlBlink");
    expect(recentHeading?.content).toContain("@keyframes owlTilt");
    expect(recentHeading?.content).toContain("owl-eye");
    expect(recentHeading?.content).toContain("owl-head");
    expect(recentHeading?.content).toContain("transform-box:fill-box");
    expect(recentHeading?.content).toContain("art-wave");
    expect(recentHeading?.content).toContain("art-float");
    expect(recentHeading?.content).toContain("art-pulse");
    expect(recentHeading?.content).toContain("prefers-reduced-motion:reduce");
    expect(
      run1.assets.some(
        (a) => a.relPath === "assets/generated/recent-activity/repo-straydragon-xylitol/light.svg",
      ),
    ).toBe(true);
    // Featured project cards have staggered progressive entrance animations
    const featuredCard0 = run1.assets.find(
      (a) => a.relPath === "assets/generated/featured/item-xylitol/light.svg",
    );
    const featuredCard2 = run1.assets.find(
      (a) => a.relPath === "assets/generated/featured/item-crystalith/light.svg",
    );
    expect(featuredCard0?.content).toContain("@keyframes fRise");
    expect(featuredCard0?.content).toContain("@keyframes fLogo");
    expect(featuredCard0?.content).toContain("@keyframes fLineDraw");
    expect(featuredCard0?.content).toContain("f-card");
    expect(featuredCard0?.content).toContain("f-line");
    expect(featuredCard0?.content).toContain("0.08s both");
    expect(featuredCard2?.content).toContain("0.3s both");

    const privateCapsule = run1.assets.find(
      (a) => a.relPath === "assets/generated/recent-activity/private/dark.svg",
    );
    expect(privateCapsule?.content).toContain("ra-pulse");
    expect(privateCapsule?.content).toContain("@keyframes raIn");
    expect(privateCapsule?.content).toContain("ra-in");
    expect(privateCapsule?.content).toContain("prefers-reduced-motion:reduce");

    // Every configured private alias must shape cleanly with zero missing (.notdef) glyphs
    for (const alias of config.recent_activity.private_aliases) {
      expect(
        fonts.measureWidth(alias, "body", 14, "recent_activity.private_aliases"),
      ).toBeGreaterThan(0);
    }

    // Every configured bilingual header greeting must shape cleanly (zero .notdef) and fit wide layout without crowding the right bird
    for (const greeting of config.header.greetings) {
      const zhW = fonts.measureWidth(greeting.zh, "body", 34, "header.greetings.zh");
      const enW = fonts.measureWidth(greeting.en, "display", 16, "header.greetings.en");
      expect(zhW).toBeGreaterThan(0);
      expect(enW).toBeGreaterThan(0);
      expect(zhW + 16 + enW + 3).toBeLessThanOrEqual(639);
    }

    // Short Chinese category title ("其他") is compact and horizontally centered
    const otherCatSvg = run1.assets.find(
      (a) => a.relPath === "assets/generated/more-projects/cat-其他/light.svg",
    );
    expect(otherCatSvg?.content).toBeDefined();
    const otherWidthMatch = otherCatSvg?.content.match(/width="(\d+)"/);
    const otherWidth = Number(otherWidthMatch?.[1] ?? 0);
    expect(otherWidth).toBeGreaterThanOrEqual(52);
    expect(otherWidth).toBeLessThanOrEqual(64);

    // Validate README structure (AC-05, AC-06, AC-07, AC-14, AC-16, AC-20)
    const testSha = "0123456789abcdef0123456789abcdef01234567";
    const readme = generateReadme({
      owner: "StrayDragon",
      repo: "StrayDragon",
      imageSha: testSha,
      config,
      profile,
      contributionStats,
      recentActivityStats,
      repoStats,
      artState: run1.artState,
    });

    validateReadmeOutput(readme, run1.assets, "StrayDragon", "StrayDragon", testSha);

    // Pure 2-layer <picture> per unit (no compound max-width media queries that break GitHub <themed-picture> in Dark mode)
    expect(readme).not.toContain("#gh-dark-mode-only");
    expect(readme).not.toContain("#gh-light-mode-only");
    expect(readme).not.toContain("max-width: 600px");
    expect(readme).toContain('media="(prefers-color-scheme: dark)"');

    // Seamless transparent SVG canvas (no off-white #fbfbf8 or full-bleed dot-grid box)
    expect(headerLight?.content).not.toContain("#fbfbf8");
    expect(headerLight?.content).not.toContain("dot-grid");

    // Default config hides star counts
    expect(readme).not.toContain(" stars）");
    expect(readme).not.toContain(" stars)");

    // Bilingual hero greeting appears in both header alt and collapsed GEO index
    const expectedGreeting = `${repoStats.heroGreeting?.zh} / ${repoStats.heroGreeting?.en}`;
    expect(readme).toContain(`alt="${expectedGreeting} — `);
    // Collapsed pure-text GEO / crawler index at bottom
    expect(readme).toContain("<details>");
    expect(readme).toContain("<summary>Text version / 纯文本索引</summary>");
    expect(readme).toContain(`\n${expectedGreeting}\n`);
    expect(readme).toContain("- [xylitol](https://github.com/StrayDragon/xylitol)");
    // Single-line clickable project links (GFM preserves <a> around single-line <picture>)
    expect(readme).toContain('<a href="https://github.com/StrayDragon/xylitol"><picture>');
    // Non-responsive 2-layer <picture> for chips/pills (no max-width media query)
    expect(readme).toMatch(
      /<a href="https:\/\/github\.com\/StrayDragon\/[^"]+"><picture><source media="\(prefers-color-scheme: dark\)" srcset="[^"]+\/chip-[^"]+\/dark\.svg"><img src="[^"]+\/chip-[^"]+\/light\.svg" alt="[^"]+"><\/picture><\/a>/,
    );
    expect(readme).toContain("由配置文件自动生成");
    expect(readme).not.toContain("github-metrics.svg");

    // Auto-hide placeholder-only art slot blocks when assets/art has no real SVGs
    expect(run1.artState.headerSceneEnabled).toBe(false);
    expect(run1.artState.footerVisualEnabled).toBe(false);
    expect(run1.artState.signatureEnabled).toBe(false);
    expect(run1.assets.some((a) => a.relPath.startsWith("assets/generated/header-scene/"))).toBe(
      false,
    );
    expect(run1.assets.some((a) => a.relPath.startsWith("assets/generated/footer/visual/"))).toBe(
      false,
    );
    expect(
      run1.assets.some((a) => a.relPath.startsWith("assets/generated/footer/signature/")),
    ).toBe(false);
    expect(readme).not.toContain("assets/generated/header-scene/");
    expect(readme).not.toContain("assets/generated/footer/visual/");
    expect(readme).not.toContain("assets/generated/footer/signature/");
    expect(readme).not.toContain("assets/generated/year/heading/");
    expect(readme).not.toContain("assets/generated/header/blog-link/");
    expect(readme).not.toContain("assets/generated/footer/link-blog/");
    expect(readme).not.toContain("assets/generated/footer/link-email/");
    expect(readme).not.toContain("assets/generated/footer/link-awesome-stars/");
    expect(readme).not.toContain("<p></p>");
    expect(readme).not.toContain("#### Links");
    expect(readme).toContain("[awesome-stars](https://github.com/StrayDragon/awesome-stars)");
    expect(readme).toContain("assets/generated/recent-activity/heading/");
    expect(readme).toContain(
      '<a href="https://github.com/StrayDragon/xylitol"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/StrayDragon/StrayDragon/0123456789abcdef0123456789abcdef01234567/assets/generated/recent-activity/repo-straydragon-xylitol/dark.svg">',
    );
    expect(readme).toContain("assets/generated/recent-activity/private/");
    expect(readme).toContain("#### 最近在干什么");
    expect(readme).toContain(`- ${recentActivityStats.privateItem?.alias}`);
    expect(readme).not.toContain(profile.name ?? "");
    expect(readme).not.toContain(profile.location ?? "");
    expect(readme).not.toContain(profile.bio ?? "");

    // AC-14: show_note is false by default -> no exclusion wording in README alt
    expect(readme).not.toContain("已排除部分统计");
    expect(readme).not.toContain("排除该异常高峰周");

    // AC-07: none of the unpublished repos appear in README
    for (const priv of UNPUBLISHED_COMMENTED_REPOS) {
      expect(readme).not.toContain(priv);
    }
  });

  test("optional header profile fields and blog links can be explicitly enabled via config", () => {
    const baseCfg = loadProfileConfig("data/profile.yml");
    const cfg = {
      ...baseCfg,
      header: {
        ...baseCfg.header,
        show_name: true,
        show_location: true,
        show_bio: true,
      },
      links: {
        ...baseCfg.links,
        blog: {
          ...baseCfg.links.blog,
          show: true,
        },
        email: {
          ...baseCfg.links.email,
          show: true,
        },
        awesome_stars: {
          ...baseCfg.links.awesome_stars,
          show: true,
        },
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
    const testSha = "0123456789abcdef0123456789abcdef01234567";
    const readme = generateReadme({
      owner: "StrayDragon",
      repo: "StrayDragon",
      imageSha: testSha,
      config: cfg,
      profile,
      contributionStats,
      repoStats,
      artState: rendered.artState,
    });

    validateReadmeOutput(readme, rendered.assets, "StrayDragon", "StrayDragon", testSha);
    expect(
      rendered.assets.some((a) => a.relPath === "assets/generated/header/blog-link/light.svg"),
    ).toBe(true);
    expect(
      rendered.assets.some((a) => a.relPath === "assets/generated/footer/link-blog/light.svg"),
    ).toBe(true);
    expect(readme).toContain("assets/generated/header/blog-link/");
    expect(readme).toContain("assets/generated/footer/link-blog/");
    expect(readme).toContain("assets/generated/footer/link-email/");
    expect(readme).toContain("assets/generated/footer/link-awesome-stars/");
    expect(readme).toContain("#### Links");
    expect(readme).toContain("L8ng · Beijing, China");
    expect(readme).toContain("Building practical AI Agent");
  });

  test("AC-14: ignore.show_note = true emits ONLY generic note without dates/reasons/counts", () => {
    const baseCfg = loadProfileConfig("data/profile.yml");
    const cfg = {
      ...baseCfg,
      sections: {
        ...baseCfg.sections,
        year: true,
      },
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
    expect(readme).toContain("近一年");
    expect(readme).not.toContain("2026-07-12");
    expect(readme).not.toContain("排除该异常高峰周");

    // Merged "近一年" heading + wave + chart SVG when sections.year is enabled
    expect(
      rendered.assets.some((a) => a.relPath.startsWith("assets/generated/year/heading/")),
    ).toBe(false);
    const yearChart = rendered.assets.find(
      (a) => a.relPath === "assets/generated/year/contributions/dark.svg",
    );
    expect(yearChart?.content).toContain("@keyframes artWaveDraw");
    expect(yearChart?.content).toContain("@keyframes cDraw");
    expect(yearChart?.content).toContain("c-halo");
  });

  test("featured cards normalize dynamic SVG/PNG project logos and monogram fallbacks to 38x38", () => {
    const cfg = loadProfileConfig("data/profile.yml");
    const profile = makeFixtureProfile();
    const rawContribs = makeBaselineContributionsFixture();
    const rawRepos = makeFixtureRepositories();
    const xylitolMeta = rawRepos.repositories.xylitol;
    const crystalithMeta = rawRepos.repositories.crystalith;
    if (!xylitolMeta || !crystalithMeta) throw new Error("missing fixture repos");
    rawRepos.repositories.xylitol = {
      ...xylitolMeta,
      logo: {
        mediaType: "image/svg+xml",
        data: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#3f6fe0"/></svg>',
        sourcePath: "assets/logo.svg",
      },
    };
    rawRepos.repositories.crystalith = {
      ...crystalithMeta,
      logo: {
        mediaType: "image/png",
        data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        sourcePath: "apps/web/public/logo192.png",
      },
    };

    const contributionStats = computeContributionStats(rawContribs, cfg.ignore);
    const repoStats = computeRepositoryStats(rawRepos, cfg, "StrayDragon");
    const rendered = renderAllBlocks({
      config: cfg,
      profile,
      contributionStats,
      repoStats,
      fonts,
      artRootDir: "assets/art",
    });

    const xylitolSvg = rendered.assets.find(
      (a) => a.relPath === "assets/generated/featured/item-xylitol/light.svg",
    )?.content;
    const crystalithSvg = rendered.assets.find(
      (a) => a.relPath === "assets/generated/featured/item-crystalith/dark.svg",
    )?.content;
    const scalimSvg = rendered.assets.find(
      (a) => a.relPath === "assets/generated/featured/item-scalim/light.svg",
    )?.content;

    // Standardized 38x38 container + 26x26 inner SVG / base64 PNG / geometric monogram
    expect(xylitolSvg).toContain('width="38" height="38" rx="10"');
    expect(xylitolSvg).toContain('width="26" height="26" viewBox="0 0 24 24"');
    expect(crystalithSvg).toContain('width="38" height="38" rx="10"');
    expect(crystalithSvg).toContain('href="data:image/png;base64,');
    expect(scalimSvg).toContain('width="38" height="38" rx="10"');
    expect(scalimSvg).not.toContain("<text");
  });

  test("AC-18: missing glyph (.notdef) fails fast with character & codepoint diagnostics", () => {
    // Private Use Area U+E000 is not present in Liberation or SourceHanSansCN
    expect(() => fonts.shape("Test \uE000", "body", 16, "header.tagline_zh")).toThrow(RenderError);
  });

  test("validateReadmeOutput rejects unpinned __IMAGE_SHA__ placeholder by default", () => {
    const config = loadProfileConfig("data/profile.yml");
    const profile = makeFixtureProfile();
    const rawContribs = makeBaselineContributionsFixture();
    const rawRepos = makeFixtureRepositories();
    const contributionStats = computeContributionStats(rawContribs, config.ignore);
    const repoStats = computeRepositoryStats(rawRepos, config, "StrayDragon", {
      seed: "placeholder-guard-seed",
    });
    const rendered = renderAllBlocks({
      config,
      profile,
      contributionStats,
      repoStats,
      fonts,
      artRootDir: "assets/art",
    });
    const unpinnedReadme = generateReadme({
      owner: "StrayDragon",
      repo: "StrayDragon",
      imageSha: IMAGE_SHA_PLACEHOLDER,
      config,
      profile,
      contributionStats,
      repoStats,
      artState: rendered.artState,
    });
    expect(() =>
      validateReadmeOutput(
        unpinnedReadme,
        rendered.assets,
        "StrayDragon",
        "StrayDragon",
        IMAGE_SHA_PLACEHOLDER,
      ),
    ).toThrow(ReadmeError);
  });

  test("AC-15 & AC-20: workflow has minimal permissions, concurrency, idempotent SHA guard, no METRICS_TOKEN, no --force, legacy main.yml removed", () => {
    const wf = readFileSync(".github/workflows/profile-readme.yml", "utf8");
    expect(wf).toContain("contents: write");
    expect(wf).toContain("GITHUB_TOKEN");
    expect(wf).toContain("concurrency:");
    expect(wf).toContain("timeout-minutes: 10");
    expect(wf).toContain("fetch-depth: 0");
    expect(wf).toContain("head_readme_sha_valid");
    expect(wf).toContain("latest_assets_sha");
    expect(wf).toContain("git checkout -- README.md");
    expect(wf).toContain('bun run pin --sha "$TARGET_SHA"');
    expect(wf).not.toContain("METRICS_TOKEN");
    expect(wf).not.toContain("--force");
    expect(existsSync(".github/workflows/main.yml")).toBe(false);
    const pathsBlock = wf.split("permissions:")[0] ?? "";
    expect(pathsBlock).not.toContain("README.md");
    expect(pathsBlock).not.toContain("assets/generated");
    expect(pathsBlock).not.toContain("data/raw");
    expect(pathsBlock).not.toContain("data/stats");
  });

  test("listGeneratedFilesAtCommit preserves UTF-8 Chinese paths without Git octal escaping", () => {
    const files = listGeneratedFilesAtCommit(process.cwd(), "HEAD");
    expect(files).not.toBeNull();
    expect(files).toContain("assets/generated/more-projects/cat-其他/light.svg");
    expect(files?.some((f) => f.includes("\\345"))).toBe(false);
  });
});
