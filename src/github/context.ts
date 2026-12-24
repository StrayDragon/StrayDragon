export interface GitHubContext {
  owner: string;
  repo: string;
  token?: string;
}

export class GitHubFetchError extends Error {
  readonly stage = "fetch";
  readonly source: string;
  readonly status?: number;
  readonly repo?: string;

  constructor(message: string, options: { source: string; status?: number; repo?: string }) {
    super(message);
    this.name = "GitHubFetchError";
    this.source = options.source;
    this.status = options.status;
    this.repo = options.repo;
  }
}

export function resolveGitHubContext(overrides?: {
  owner?: string;
  repo?: string;
  token?: string;
  env?: Record<string, string | undefined>;
}): GitHubContext {
  const env = overrides?.env ?? process.env;
  const ghRepo = env.GITHUB_REPOSITORY; // e.g. "StrayDragon/StrayDragon"
  const [envOwner, envRepo] = ghRepo?.includes("/") ? ghRepo.split("/", 2) : [undefined, undefined];

  const owner = (overrides?.owner ?? env.GITHUB_REPOSITORY_OWNER ?? envOwner ?? "").trim();
  if (!owner) {
    throw new GitHubFetchError(
      "[fetch] 无法确定仓库所有者登录名：请设置 GITHUB_REPOSITORY / GITHUB_REPOSITORY_OWNER，或在本地传入 --owner <login>",
      { source: "context" },
    );
  }

  const repo = (overrides?.repo ?? envRepo ?? owner).trim();
  const token = (overrides?.token ?? env.GITHUB_TOKEN)?.trim() || undefined;

  return { owner, repo, token };
}
