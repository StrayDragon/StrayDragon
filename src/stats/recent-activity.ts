import type { ProfileConfig } from "../config/schema.ts";
import type {
  RawRecentActivityFile,
  RecentActivityStats,
  RecentPublicActivityItem,
} from "./types.ts";

export interface ComputeRecentActivityOptions {
  /** Optional deterministic seed for reproducible alias selection in tests. */
  seed?: string | number;
  /** Optional random generator [0, 1) override for tests. */
  random?: () => number;
}

function hashSeed(seed: string | number): number {
  const str = String(seed);
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

export function pickFromPool<T>(
  pool: readonly T[],
  fallback: T,
  options?: ComputeRecentActivityOptions,
): T {
  if (pool.length === 0) return fallback;

  if (options?.seed !== undefined) {
    const idx = hashSeed(options.seed) % pool.length;
    return pool[idx] ?? pool[0] ?? fallback;
  }

  const randVal = options?.random ? options.random() : Math.random();
  const clamped = Number.isFinite(randVal) ? Math.min(0.999999999, Math.max(0, randVal)) : 0;
  const idx = Math.floor(clamped * pool.length);
  return pool[idx] ?? pool[0] ?? fallback;
}

export function pickPrivateActivityAlias(
  aliases: readonly string[],
  options?: ComputeRecentActivityOptions,
): string {
  const pool = aliases.map((s) => s.trim()).filter(Boolean);
  return pickFromPool(pool, "一些小点子", options);
}

function normalizeGitHubUrl(url: string, nameWithOwner: string): string {
  if (url.startsWith("https://github.com/")) return url;
  return `https://github.com/${nameWithOwner}`;
}

/**
 * Computes recent activity stats from raw GraphQL data:
 * - Defense-in-depth filtering of public, non-archived repos with contributions > 0
 * - Sorted by recent contribution activity descending, truncated to public_limit
 * - When restrictedContributionsCount > 0, selects a fun sanitized alias from private_aliases
 *   (never exposes private repo names, paths, or raw counts)
 */
export function computeRecentActivityStats(
  raw: RawRecentActivityFile,
  config: ProfileConfig,
  options?: ComputeRecentActivityOptions,
): RecentActivityStats {
  const warnings: string[] = [];
  const ownerLower = raw.owner.toLowerCase();

  const eligible = raw.publicRepos
    .filter(
      (repo) =>
        !repo.isPrivate &&
        repo.visibility.toUpperCase() === "PUBLIC" &&
        !repo.isArchived &&
        repo.contributionsCount > 0,
    )
    .sort((a, b) => {
      if (b.contributionsCount !== a.contributionsCount) {
        return b.contributionsCount - a.contributionsCount;
      }
      const pushCmp = (b.pushedAt ?? "").localeCompare(a.pushedAt ?? "");
      if (pushCmp !== 0) return pushCmp;
      return a.nameWithOwner.localeCompare(b.nameWithOwner);
    })
    .slice(0, config.recent_activity.public_limit);

  const publicItems: RecentPublicActivityItem[] = eligible.map((repo) => ({
    repo: repo.owner.toLowerCase() === ownerLower ? repo.name : repo.nameWithOwner,
    nameWithOwner: repo.nameWithOwner,
    url: normalizeGitHubUrl(repo.url, repo.nameWithOwner),
    contributionsCount: repo.contributionsCount,
    primaryLanguage: repo.primaryLanguage,
  }));

  const hasPrivate = raw.restrictedContributionsCount > 0;
  const privateItem = hasPrivate
    ? {
        alias: pickPrivateActivityAlias(config.recent_activity.private_aliases, options),
        hasPrivateContributions: true as const,
      }
    : null;

  return {
    owner: raw.owner,
    window: { ...raw.window },
    publicItems,
    privateItem,
    warnings,
  };
}
