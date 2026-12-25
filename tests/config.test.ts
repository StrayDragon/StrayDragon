import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  ConfigValidationError,
  getVisibleProjectRepos,
  loadProfileConfig,
  parseProfileYaml,
} from "../src/config/load.ts";
import { UNPUBLISHED_COMMENTED_REPOS } from "./fixtures.ts";

const defaultYaml = readFileSync("data/profile.yml", "utf8");

describe("Config validation (AC-01, AC-07, AC-13, AC-21)", () => {
  test("default data/profile.yml passes strict validation with exactly 32 public projects & 5 categories", () => {
    const cfg = loadProfileConfig("data/profile.yml");
    expect(cfg.version).toBe(1);
    expect(cfg.header.show_name).toBe(false);
    expect(cfg.header.show_location).toBe(false);
    expect(cfg.header.show_bio).toBe(false);
    expect(cfg.links.blog.show).toBe(false);
    expect(cfg.links.email.show).toBe(false);
    expect(cfg.links.awesome_stars.show).toBe(false);
    expect(cfg.ignore.enabled).toBe(true);
    expect(cfg.ignore.thresholds).toEqual([
      { unit: "day", gt: 200, reason: "排除单日异常提交尖峰（> 200）" },
      { unit: "week", gt: 1000, reason: "排除单周异常提交尖峰（> 1000）" },
    ]);
    expect(cfg.labels.recent_activity).toBe("最近在干什么");
    expect(cfg.labels.year).toBe("近一年");
    expect(cfg.sections.recent_activity).toBe(true);
    expect(cfg.sections.year).toBe(false);
    expect(cfg.recent_activity.window_days).toBe(30);
    expect(cfg.recent_activity.public_limit).toBe(4);
    expect(cfg.recent_activity.private_aliases.length).toBeGreaterThanOrEqual(6);
    expect(cfg.featured.show_stars).toBe(false);
    expect(cfg.featured.items).toHaveLength(5);
    expect(cfg.featured.items.some((i) => i.repo === "llman")).toBe(false);
    expect(cfg.featured.items.find((i) => i.repo === "crystalith")?.logo).toBe(
      "apps/web/public/logo192.png",
    );
    expect(cfg.header.greetings).toEqual([
      { zh: "很高兴你路过这里", en: "Glad you stopped by" },
      { zh: "嗨，随便逛逛", en: "Hey, feel free to look around" },
      { zh: "愿你今天有好心情", en: "Have a good one today" },
      { zh: "少点 Bug，早点下班", en: "Fewer bugs, earlier evenings" },
      { zh: "随手做点趁手的东西", en: "Making small, useful things" },
    ]);
    expect(cfg.featured.items.find((i) => i.repo === "scalim")?.logo).toBe(false);
    expect(cfg.featured.items.find((i) => i.repo === "lush-collections")?.logo).toBe(
      "docs/assets/logo.svg",
    );
    expect(cfg.more_projects.categories).toHaveLength(5);

    const otherCat = cfg.more_projects.categories.find((c) => c.title === "其他");
    expect(otherCat?.repos).toContain("awesome-stars");

    const visible = getVisibleProjectRepos(cfg);
    expect(visible).toHaveLength(32);
    expect(new Set(visible).size).toBe(32);

    for (const privateRepo of UNPUBLISHED_COMMENTED_REPOS) {
      expect(visible).not.toContain(privateRepo);
      expect(defaultYaml).not.toContain(privateRepo);
    }

    expect(defaultYaml).not.toContain("https://straydragon.github.io");
    expect(defaultYaml).not.toContain("Beijing");
    expect(defaultYaml).not.toContain("L8ng");
    expect(defaultYaml).not.toContain("StrayDragon/");
  });

  test("rejects unknown fields with exact field path (AC-13 / AC-21)", () => {
    const withUnknown = `${defaultYaml}\nusername: StrayDragon\n`;
    expect(() => parseProfileYaml(withUnknown)).toThrow(ConfigValidationError);

    const withNestedUnknown = defaultYaml.replace(
      'motto: "Stay hungry, stay foolish"',
      'motto: "Stay hungry, stay foolish"\n  display_name: "L8ng"',
    );
    try {
      parseProfileYaml(withNestedUnknown);
      throw new Error("should have failed");
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigValidationError);
      expect((err as ConfigValidationError).message).toContain("header");
    }
  });

  test("rejects owner/repo prefix or full URL in project repo fields (AC-13 / AC-21)", () => {
    const withOwnerPrefix = defaultYaml.replace('repo: "xylitol"', 'repo: "StrayDragon/xylitol"');
    expect(() => parseProfileYaml(withOwnerPrefix)).toThrow(ConfigValidationError);

    const withUrl = defaultYaml.replace(
      'repo: "awesome-stars"',
      'repo: "https://github.com/StrayDragon/awesome-stars"',
    );
    expect(() => parseProfileYaml(withUrl)).toThrow(ConfigValidationError);
  });

  test("rejects duplicate repos across featured and more_projects", () => {
    const dup = defaultYaml.replace('- "lspz"', '- "xylitol"');
    expect(() => parseProfileYaml(dup)).toThrow(ConfigValidationError);
  });

  test("rejects invalid email and unsupported version", () => {
    const badEmail = defaultYaml.replace(
      'address: "straydragonl@foxmail.com"',
      'address: "not-an-email"',
    );
    expect(() => parseProfileYaml(badEmail)).toThrow(ConfigValidationError);

    const badVersion = defaultYaml.replace("version: 1", "version: 2");
    expect(() => parseProfileYaml(badVersion)).toThrow(ConfigValidationError);
  });

  test("rejects auto.languages.show or auto.recent_repos.show when sections.year is false", () => {
    const conflict = defaultYaml.replace(
      "  languages:\n    # 默认关闭，保持草稿页序；打开后作为“这一年”块内副信息\n    show: false",
      "  languages:\n    show: true",
    );
    expect(() => parseProfileYaml(conflict)).toThrow(ConfigValidationError);
  });

  test("validates optional featured.items[].logo as safe repo-relative path", () => {
    const withLogo = defaultYaml.replace(
      'repo: "xylitol"',
      'repo: "xylitol"\n      logo: "assets/logo.svg"',
    );
    const parsed = parseProfileYaml(withLogo);
    expect(parsed.featured.items[0]?.logo).toBe("assets/logo.svg");

    const withUrlLogo = defaultYaml.replace(
      'repo: "xylitol"',
      'repo: "xylitol"\n      logo: "https://example.com/logo.svg"',
    );
    expect(() => parseProfileYaml(withUrlLogo)).toThrow(ConfigValidationError);

    const withTraversalLogo = defaultYaml.replace(
      'repo: "xylitol"',
      'repo: "xylitol"\n      logo: "../secret.svg"',
    );
    expect(() => parseProfileYaml(withTraversalLogo)).toThrow(ConfigValidationError);
  });

  test("rejects invalid ignore date, reversed range, or non-positive threshold", () => {
    const badRange = defaultYaml.replace(
      "  ranges: []",
      '  ranges:\n    - from: "2026-07-18"\n      to: "2026-07-10"',
    );
    expect(() => parseProfileYaml(badRange)).toThrow(ConfigValidationError);

    const badThreshold = defaultYaml.replace("gt: 200", "gt: 0");
    expect(() => parseProfileYaml(badThreshold)).toThrow(ConfigValidationError);
  });

  test("allows documented optional defaults (omitted ignore / languages / recent_repos)", () => {
    const minimal = [
      "version: 1",
      "header:",
      '  tagline_zh: "测试中文"',
      '  tagline_en: "Test EN"',
      '  motto: "Stay curious"',
      "links:",
      "  blog:",
      '    label: "Blog"',
      "  email:",
      '    label: "Email"',
      '    address: "a@example.com"',
      "  awesome_stars:",
      '    label: "Stars"',
      '    repo: "awesome-stars"',
      "labels:",
      '  featured: "Featured"',
      '  more_projects: "More"',
      '  year: "Year"',
      "sections:",
      "  featured: false",
      "  more_projects: false",
      "  year: false",
      "featured:",
      "  show_stars: false",
      "  items: []",
      "more_projects:",
      "  categories: []",
      "auto:",
      "  contributions:",
      "    window: last_53_weeks",
      "    week_start: sunday",
      "    timezone: Asia/Shanghai",
      "art:",
      "  header_scene: { enabled: false }",
      "  header_underline: { enabled: false }",
      "  divider: { enabled: false }",
      "  footer_landscape: { enabled: false }",
      "  footer_mascot: { enabled: false }",
      "  signature: { enabled: false }",
    ].join("\n");
    const parsed = parseProfileYaml(minimal);
    expect(parsed.header.greetings).toHaveLength(5);
    expect(parsed.header.greetings[0]).toEqual({
      zh: "很高兴你路过这里",
      en: "Glad you stopped by",
    });
    expect(parsed.header.show_name).toBe(false);
    expect(parsed.header.show_location).toBe(false);
    expect(parsed.header.show_bio).toBe(false);
    expect(parsed.links.blog.show).toBe(false);
    expect(parsed.links.email.show).toBe(false);
    expect(parsed.links.awesome_stars.show).toBe(false);
    expect(parsed.sections.recent_activity).toBe(true);
    expect(parsed.labels.recent_activity).toBe("最近在干什么");
    expect(parsed.recent_activity.window_days).toBe(30);
    expect(parsed.recent_activity.public_limit).toBe(4);
    expect(parsed.recent_activity.private_aliases.length).toBeGreaterThanOrEqual(6);
    expect(parsed.ignore.enabled).toBe(false);
    expect(parsed.auto.languages.show).toBe(false);
    expect(parsed.auto.recent_repos.show).toBe(false);
  });

  test("rejects invalid recent_activity config (empty alias pool or out-of-range limits)", () => {
    const emptyPool = defaultYaml.replace(
      /private_aliases:[\s\S]*?(?=\nfeatured:)/,
      "private_aliases: []",
    );
    expect(() => parseProfileYaml(emptyPool)).toThrow(ConfigValidationError);

    const badWindow = defaultYaml.replace("window_days: 30", "window_days: 0");
    expect(() => parseProfileYaml(badWindow)).toThrow(ConfigValidationError);

    const badLimit = defaultYaml.replace("public_limit: 4", "public_limit: 0");
    expect(() => parseProfileYaml(badLimit)).toThrow(ConfigValidationError);
  });

  test("rejects malformed header.greetings entries (missing en/zh or legacy string)", () => {
    const legacyString = defaultYaml.replace(
      '    - zh: "很高兴你路过这里"\n      en: "Glad you stopped by"',
      '    - "Glad you stopped by"',
    );
    expect(() => parseProfileYaml(legacyString)).toThrow(ConfigValidationError);

    const emptyEn = defaultYaml.replace('en: "Glad you stopped by"', 'en: "   "');
    expect(() => parseProfileYaml(emptyEn)).toThrow(ConfigValidationError);
  });
});
