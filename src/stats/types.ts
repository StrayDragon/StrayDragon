export interface RawProfileData {
  login: string;
  name: string | null;
  location: string | null;
  bio: string | null;
  blog: string;
}

export interface RawLanguageEdge {
  name: string;
  color: string | null;
  size: number;
}

export interface RawRepoLogo {
  mediaType: "image/svg+xml" | "image/png" | "image/jpeg" | "image/webp";
  data: string;
  sourcePath: string;
}

export interface RawRepositoryData {
  name: string;
  nameWithOwner: string;
  owner: string;
  isPrivate: boolean;
  visibility: string;
  isArchived: boolean;
  stargazerCount: number;
  pushedAt: string | null;
  languages?: RawLanguageEdge[];
  logo?: RawRepoLogo;
}

export interface RawRepositoriesFile {
  owner: string;
  repositories: Record<string, RawRepositoryData>;
}

export interface RawContributionDay {
  date: string; // YYYY-MM-DD
  count: number;
  weekday: number; // 0 = Sunday .. 6 = Saturday
}

export interface RawContributionsFile {
  owner: string;
  source: "graphql" | "public-calendar" | "fixture";
  window: {
    from: string;
    to: string;
    timezone: string;
    weekStart: "sunday";
  };
  days: RawContributionDay[];
  /**
   * Optional per-day per-repository attribution (supported by test adapters only in Phase 1).
   * Map: date (YYYY-MM-DD) -> { [repoName]: contributionCount }
   */
  repoAttribution?: Record<string, Record<string, number>>;
}

export interface FetchMetaFile {
  fetchedAt: string;
  owner: string;
  repo: string;
  sources: {
    profile: string;
    repositories: string;
    contributions: string;
    recentActivity?: string;
    languagesFetched: boolean;
    recentReposFetched: boolean;
  };
}

export interface AdjustedContributionDay {
  date: string;
  rawCount: number;
  count: number;
  weekday: number;
  excluded: boolean;
}

export interface ContributionWeek {
  startDate: string;
  endDate: string;
  total: number;
  rawTotal: number;
  complete: boolean;
  dayCount: number;
  excludedByWeekThreshold: boolean;
}

export interface ContributionsStats {
  owner: string;
  window: RawContributionsFile["window"];
  rawTotal: number;
  total: number;
  excludedTotal: number;
  hasExclusions: boolean;
  peakWeek: {
    startDate: string;
    endDate: string;
    total: number;
  } | null;
  yMax: number;
  weeks: ContributionWeek[];
  days: AdjustedContributionDay[];
  warnings: string[];
}

export interface NormalizedFeaturedItem {
  repo: string;
  url: string;
  description: string;
  stars: number;
  showStars: boolean;
  logo?: RawRepoLogo;
}

export interface NormalizedCategory {
  title: string;
  slug: string;
  repos: Array<{
    repo: string;
    url: string;
  }>;
}

export interface LanguageStat {
  name: string;
  color: string | null;
  bytes: number;
  percent: number;
}

export interface RecentRepoStat {
  repo: string;
  url: string;
  pushedAt: string;
}

export interface HeroGreeting {
  zh: string;
  en: string;
}

export interface RepositoriesStats {
  owner: string;
  heroGreeting?: HeroGreeting;
  featured: NormalizedFeaturedItem[];
  moreProjects: NormalizedCategory[];
  languages: LanguageStat[];
  recentRepos: RecentRepoStat[];
  warnings: string[];
}

export interface RawRecentPublicRepoActivity {
  name: string;
  nameWithOwner: string;
  owner: string;
  url: string;
  description: string | null;
  isPrivate: false;
  visibility: "PUBLIC";
  isArchived: boolean;
  contributionsCount: number;
  primaryLanguage: {
    name: string;
    color: string | null;
  } | null;
  pushedAt: string | null;
}

export interface RawRecentActivityFile {
  owner: string;
  source: "graphql" | "fixture";
  window: {
    days: number;
    from: string;
    to: string;
    timezone: string;
  };
  publicRepos: RawRecentPublicRepoActivity[];
  restrictedContributionsCount: number;
}

export interface RecentPublicActivityItem {
  repo: string;
  nameWithOwner: string;
  url: string;
  contributionsCount: number;
  primaryLanguage: {
    name: string;
    color: string | null;
  } | null;
}

export interface RecentPrivateActivityItem {
  alias: string;
  hasPrivateContributions: true;
}

export interface RecentActivityStats {
  owner: string;
  window: RawRecentActivityFile["window"];
  publicItems: RecentPublicActivityItem[];
  privateItem: RecentPrivateActivityItem | null;
  warnings: string[];
}
