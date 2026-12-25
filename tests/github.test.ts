import { describe, expect, test } from "bun:test";
import { loadProfileConfig } from "../src/config/load.ts";
import { withRetry } from "../src/github/client.ts";
import { GitHubFetchError, resolveGitHubContext } from "../src/github/context.ts";
import { parsePublicCalendarHtml } from "../src/github/contributions.ts";
import { fetchPublicProfile } from "../src/github/profile.ts";
import { fetchRecentActivityGraphql } from "../src/github/recent-activity.ts";
import { fetchTrackedRepositories } from "../src/github/repositories.ts";

describe("GitHub data layer (AC-07, AC-13, AC-17, AC-21)", () => {
  test("resolveGitHubContext reads GITHUB_REPOSITORY / GITHUB_REPOSITORY_OWNER and fails when missing", () => {
    const ctx = resolveGitHubContext({
      env: { GITHUB_REPOSITORY: "StrayDragon/StrayDragon", GITHUB_TOKEN: "tok" },
    });
    expect(ctx.owner).toBe("StrayDragon");
    expect(ctx.repo).toBe("StrayDragon");

    expect(() => resolveGitHubContext({ env: {} })).toThrow(GitHubFetchError);
  });

  test("fetchPublicProfile fails when blog is missing or non-HTTPS, omits optional name/location/bio", async () => {
    const okGql = async <T>() =>
      ({
        user: {
          login: "StrayDragon",
          name: null,
          location: "  ",
          bio: null,
          websiteUrl: "https://straydragon.github.io/",
        },
      }) as T;

    const profile = await fetchPublicProfile(okGql, "StrayDragon");
    expect(profile.blog).toBe("https://straydragon.github.io/");
    expect(profile.name).toBeNull();
    expect(profile.location).toBeNull();
    expect(profile.bio).toBeNull();

    const httpBlogGql = async <T>() =>
      ({
        user: {
          login: "StrayDragon",
          name: "L8ng",
          location: null,
          bio: null,
          websiteUrl: "http://straydragon.github.io/",
        },
      }) as T;
    await expect(fetchPublicProfile(httpBlogGql, "StrayDragon")).rejects.toThrow(GitHubFetchError);

    const missingBlogGql = async <T>() =>
      ({
        user: { login: "StrayDragon", name: "L8ng", location: null, bio: null, websiteUrl: "" },
      }) as T;
    await expect(fetchPublicProfile(missingBlogGql, "StrayDragon")).rejects.toThrow(
      GitHubFetchError,
    );
  });

  test("fetchTrackedRepositories fails fast on private, missing, or foreign-owner repositories", async () => {
    const cfg = loadProfileConfig("data/profile.yml");

    const privateRepoGql = async <T>() =>
      ({
        r0: {
          name: "xylitol",
          nameWithOwner: "StrayDragon/xylitol",
          owner: { login: "StrayDragon" },
          isPrivate: true,
          visibility: "PRIVATE",
          isArchived: false,
          stargazerCount: 1,
          pushedAt: "2026-12-20T00:00:00Z",
        },
      }) as T;

    await expect(fetchTrackedRepositories(privateRepoGql, "StrayDragon", cfg)).rejects.toThrow(
      GitHubFetchError,
    );

    const foreignOwnerGql = async <T>() =>
      ({
        r0: {
          name: "xylitol",
          nameWithOwner: "SomeoneElse/xylitol",
          owner: { login: "SomeoneElse" },
          isPrivate: false,
          visibility: "PUBLIC",
          isArchived: false,
          stargazerCount: 1,
          pushedAt: "2026-12-20T00:00:00Z",
        },
      }) as T;

    await expect(fetchTrackedRepositories(foreignOwnerGql, "StrayDragon", cfg)).rejects.toThrow(
      GitHubFetchError,
    );
  });

  test("withRetry retries transient 5xx/429 up to maxRetries and redacts tokens in errors", async () => {
    let attempts = 0;
    const res = await withRetry(
      async () => {
        attempts++;
        if (attempts < 3) {
          const err = new Error("upstream 502") as Error & { status: number };
          err.status = 502;
          throw err;
        }
        return "ok";
      },
      "test",
      { maxRetries: 3, baseDelayMs: 1, sleep: async () => {} },
    );
    expect(res).toBe("ok");
    expect(attempts).toBe(3);

    // 404 is NOT retried and token is redacted
    let fourOhFourAttempts = 0;
    try {
      await withRetry(
        async () => {
          fourOhFourAttempts++;
          const err = new Error("bad request with ghs_secretToken12345") as Error & {
            status: number;
          };
          err.status = 404;
          throw err;
        },
        "test",
        { maxRetries: 3, baseDelayMs: 1, sleep: async () => {} },
      );
      throw new Error("should have thrown");
    } catch (err) {
      expect(fourOhFourAttempts).toBe(1);
      expect((err as Error).message).not.toContain("ghs_secretToken12345");
      expect((err as Error).message).toContain("[REDACTED]");
    }
  });

  test("parsePublicCalendarHtml rejects truncated/changed HTML structures", () => {
    expect(() =>
      parsePublicCalendarHtml("<div>changed</div>", "StrayDragon", "Asia/Shanghai"),
    ).toThrow(GitHubFetchError);
  });

  test("fetchRecentActivityGraphql aggregates public activity, strips private/archived repos, and retains restrictedContributionsCount", async () => {
    const mockGql = async <T>() =>
      ({
        user: {
          contributionsCollection: {
            restrictedContributionsCount: 27,
            commitContributionsByRepository: [
              {
                repository: {
                  name: "super-secret-private-repo",
                  nameWithOwner: "StrayDragon/super-secret-private-repo",
                  owner: { login: "StrayDragon" },
                  url: "https://github.com/StrayDragon/super-secret-private-repo",
                  description: "secret",
                  isPrivate: true,
                  visibility: "PRIVATE",
                  isArchived: false,
                  pushedAt: "2026-12-24T00:00:00Z",
                  primaryLanguage: { name: "Rust", color: "#dea584" },
                },
                contributions: { totalCount: 99 },
              },
              {
                repository: {
                  name: "dify-openapi",
                  nameWithOwner: "StrayDragon/dify-openapi",
                  owner: { login: "StrayDragon" },
                  url: "https://github.com/StrayDragon/dify-openapi",
                  description: "archived",
                  isPrivate: false,
                  visibility: "PUBLIC",
                  isArchived: true,
                  pushedAt: "2026-12-23T00:00:00Z",
                  primaryLanguage: { name: "Python", color: "#3572A5" },
                },
                contributions: { totalCount: 15 },
              },
              {
                repository: {
                  name: "xylitol",
                  nameWithOwner: "StrayDragon/xylitol",
                  owner: { login: "StrayDragon" },
                  url: "https://github.com/StrayDragon/xylitol",
                  description: "agent",
                  isPrivate: false,
                  visibility: "PUBLIC",
                  isArchived: false,
                  pushedAt: "2026-12-24T10:00:00Z",
                  primaryLanguage: { name: "Rust", color: "#dea584" },
                },
                contributions: { totalCount: 10 },
              },
            ],
            pullRequestContributionsByRepository: [
              {
                repository: {
                  name: "xylitol",
                  nameWithOwner: "StrayDragon/xylitol",
                  owner: { login: "StrayDragon" },
                  url: "https://github.com/StrayDragon/xylitol",
                  description: "agent",
                  isPrivate: false,
                  visibility: "PUBLIC",
                  isArchived: false,
                  pushedAt: "2026-12-24T10:00:00Z",
                  primaryLanguage: { name: "Rust", color: "#dea584" },
                },
                contributions: { totalCount: 5 },
              },
            ],
            issueContributionsByRepository: [
              {
                repository: {
                  name: "llman",
                  nameWithOwner: "StrayDragon/llman",
                  owner: { login: "StrayDragon" },
                  url: "https://github.com/StrayDragon/llman",
                  description: "cli",
                  isPrivate: false,
                  visibility: "PUBLIC",
                  isArchived: false,
                  pushedAt: "2026-12-20T10:00:00Z",
                  primaryLanguage: { name: "Rust", color: "#dea584" },
                },
                contributions: { totalCount: 3 },
              },
            ],
          },
        },
      }) as T;

    const raw = await fetchRecentActivityGraphql(
      mockGql,
      "StrayDragon",
      30,
      "Asia/Shanghai",
      new Date("2026-12-25T00:00:00Z"),
    );

    expect(raw.restrictedContributionsCount).toBe(27);
    expect(raw.publicRepos).toHaveLength(2);
    expect(raw.publicRepos[0]?.name).toBe("xylitol");
    expect(raw.publicRepos[0]?.contributionsCount).toBe(15); // 10 commits + 5 PRs
    expect(raw.publicRepos[1]?.name).toBe("llman");
    expect(raw.publicRepos[1]?.contributionsCount).toBe(3);

    const serialized = JSON.stringify(raw);
    expect(serialized).not.toContain("super-secret-private-repo");
    expect(serialized).not.toContain("dify-openapi");
  });
});
