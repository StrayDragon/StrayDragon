import type { RawRecentActivityFile, RawRecentPublicRepoActivity } from "../stats/types.ts";
import { type GraphqlFn, type RetryOptions, withRetry } from "./client.ts";
import { GitHubFetchError } from "./context.ts";
import { formatDateInTimeZone } from "./contributions.ts";

interface GraphqlRecentRepoEntry {
  repository: {
    name: string;
    nameWithOwner: string;
    owner: { login: string };
    url: string;
    description: string | null;
    isPrivate: boolean;
    visibility: string;
    isArchived: boolean;
    pushedAt: string | null;
    primaryLanguage: {
      name: string;
      color: string | null;
    } | null;
  } | null;
  contributions: {
    totalCount: number;
  } | null;
}

interface GraphqlRecentActivityResponse {
  user: {
    contributionsCollection: {
      restrictedContributionsCount: number;
      commitContributionsByRepository: GraphqlRecentRepoEntry[];
      pullRequestContributionsByRepository?: GraphqlRecentRepoEntry[];
      issueContributionsByRepository?: GraphqlRecentRepoEntry[];
    } | null;
  } | null;
}

const RECENT_ACTIVITY_QUERY = `
  query FetchRecentActivity($owner: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $owner) {
      contributionsCollection(from: $from, to: $to) {
        restrictedContributionsCount
        commitContributionsByRepository(maxRepositories: 25) {
          repository {
            name
            nameWithOwner
            owner { login }
            url
            description
            isPrivate
            visibility
            isArchived
            pushedAt
            primaryLanguage {
              name
              color
            }
          }
          contributions {
            totalCount
          }
        }
        pullRequestContributionsByRepository(maxRepositories: 25) {
          repository {
            name
            nameWithOwner
            owner { login }
            url
            description
            isPrivate
            visibility
            isArchived
            pushedAt
            primaryLanguage {
              name
              color
            }
          }
          contributions {
            totalCount
          }
        }
        issueContributionsByRepository(maxRepositories: 25) {
          repository {
            name
            nameWithOwner
            owner { login }
            url
            description
            isPrivate
            visibility
            isArchived
            pushedAt
            primaryLanguage {
              name
              color
            }
          }
          contributions {
            totalCount
          }
        }
      }
    }
  }
`;

/**
 * Computes a trailing N-day window ending on today in the configured timezone.
 */
export function computeRecentDaysWindow(
  now: Date,
  days: number,
  timeZone: string,
): {
  fromDate: string;
  toDate: string;
  fromIso: string;
  toIso: string;
} {
  const safeDays = Math.max(1, Math.min(365, Math.floor(days)));
  const toDate = formatDateInTimeZone(now, timeZone);
  const [y, m, d] = toDate.split("-").map(Number);
  const utcToday = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  const utcStart = new Date(utcToday.getTime() - (safeDays - 1) * 86_400_000);
  const fromDate = utcStart.toISOString().slice(0, 10);

  return {
    fromDate,
    toDate,
    fromIso: `${fromDate}T00:00:00Z`,
    toIso: `${toDate}T23:59:59Z`,
  };
}

/**
 * Fetches recent public repository contribution activity + restrictedContributionsCount via GraphQL.
 * Private repositories are strictly discarded and never persisted; only the integer
 * restrictedContributionsCount is retained for downstream fun-alias sanitization.
 */
export async function fetchRecentActivityGraphql(
  gql: GraphqlFn,
  owner: string,
  windowDays: number,
  timezone: string,
  now: Date = new Date(),
  retryOptions?: RetryOptions,
): Promise<RawRecentActivityFile> {
  const win = computeRecentDaysWindow(now, windowDays, timezone);

  const data = await withRetry(
    () =>
      gql<GraphqlRecentActivityResponse>(RECENT_ACTIVITY_QUERY, {
        owner,
        from: win.fromIso,
        to: win.toIso,
      }),
    "recent-activity",
    retryOptions,
  );

  const collection = data?.user?.contributionsCollection;
  if (!collection) {
    throw new GitHubFetchError(
      `[fetch/recent-activity] GraphQL 返回的近期动态结构缺失 (${owner})`,
      { source: "recent-activity" },
    );
  }

  const allEntries: GraphqlRecentRepoEntry[] = [
    ...(collection.commitContributionsByRepository ?? []),
    ...(collection.pullRequestContributionsByRepository ?? []),
    ...(collection.issueContributionsByRepository ?? []),
  ];

  const byRepo = new Map<string, RawRecentPublicRepoActivity>();
  for (const entry of allEntries) {
    const repo = entry.repository;
    const count = entry.contributions?.totalCount ?? 0;
    if (!repo || count <= 0) continue;

    // Strict privacy & archive guard: never retain private, non-PUBLIC, or archived repositories
    if (repo.isPrivate || repo.visibility.toUpperCase() !== "PUBLIC" || repo.isArchived) {
      continue;
    }

    const key = repo.nameWithOwner.toLowerCase();
    const existing = byRepo.get(key);
    if (existing) {
      existing.contributionsCount += count;
    } else {
      byRepo.set(key, {
        name: repo.name,
        nameWithOwner: repo.nameWithOwner,
        owner: repo.owner.login,
        url: repo.url || `https://github.com/${repo.nameWithOwner}`,
        description: repo.description?.trim() ? repo.description.trim() : null,
        isPrivate: false,
        visibility: "PUBLIC",
        isArchived: false,
        contributionsCount: count,
        primaryLanguage: repo.primaryLanguage
          ? {
              name: repo.primaryLanguage.name,
              color: repo.primaryLanguage.color ?? null,
            }
          : null,
        pushedAt: repo.pushedAt ?? null,
      });
    }
  }

  const publicRepos = [...byRepo.values()].sort((a, b) => {
    if (b.contributionsCount !== a.contributionsCount) {
      return b.contributionsCount - a.contributionsCount;
    }
    const pushCmp = (b.pushedAt ?? "").localeCompare(a.pushedAt ?? "");
    if (pushCmp !== 0) return pushCmp;
    return a.nameWithOwner.localeCompare(b.nameWithOwner);
  });

  const restrictedContributionsCount = Math.max(
    0,
    Math.floor(collection.restrictedContributionsCount ?? 0),
  );

  return {
    owner,
    source: "graphql",
    window: {
      days: windowDays,
      from: win.fromDate,
      to: win.toDate,
      timezone,
    },
    publicRepos,
    restrictedContributionsCount,
  };
}
