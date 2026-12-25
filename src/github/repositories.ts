import { getAllTrackedRepos } from "../config/load.ts";
import type { ProfileConfig } from "../config/schema.ts";
import type { RawRepositoriesFile, RawRepositoryData } from "../stats/types.ts";
import { type GraphqlFn, type RetryOptions, withRetry } from "./client.ts";
import { GitHubFetchError } from "./context.ts";
import { fetchRepoLogo } from "./logos.ts";

interface GraphqlRepoNode {
  name: string;
  nameWithOwner: string;
  owner: { login: string };
  isPrivate: boolean;
  visibility: string;
  isArchived: boolean;
  stargazerCount: number;
  pushedAt: string | null;
  defaultBranchRef?: { name: string } | null;
  languages?: {
    edges: Array<{
      size: number;
      node: { name: string; color: string | null };
    } | null> | null;
  };
}

const CHUNK_SIZE = 25;

function buildBatchRepoQuery(repos: string[], includeLanguages: boolean): string {
  const langBlock = includeLanguages
    ? `
      languages(first: 100, orderBy: { field: SIZE, direction: DESC }) {
        edges {
          size
          node {
            name
            color
          }
        }
      }`
    : "";

  const fields = repos
    .map(
      (repo, idx) => `
    r${idx}: repository(owner: $owner, name: ${JSON.stringify(repo)}) {
      name
      nameWithOwner
      owner { login }
      isPrivate
      visibility
      isArchived
      stargazerCount
      pushedAt
      defaultBranchRef { name }${langBlock}
    }`,
    )
    .join("\n");

  return `query FetchBatchRepositories($owner: String!) {
${fields}
}`;
}

export async function fetchTrackedRepositories(
  gql: GraphqlFn,
  owner: string,
  config: ProfileConfig,
  retryOptions?: RetryOptions,
): Promise<RawRepositoriesFile> {
  const trackedRepos = getAllTrackedRepos(config);
  const includeLanguages = config.sections.year && config.auto.languages.show;
  const repositories: Record<string, RawRepositoryData> = {};
  const defaultBranches = new Map<string, string>();

  for (let i = 0; i < trackedRepos.length; i += CHUNK_SIZE) {
    const chunk = trackedRepos.slice(i, i + CHUNK_SIZE);
    const query = buildBatchRepoQuery(chunk, includeLanguages);
    const response = await withRetry(
      () => gql<Record<string, GraphqlRepoNode | null>>(query, { owner }),
      "repositories",
      retryOptions,
    );

    chunk.forEach((expectedRepo, idx) => {
      const node = response?.[`r${idx}`];
      if (!node) {
        throw new GitHubFetchError(
          `[fetch/repositories] 仓库 ${owner}/${expectedRepo} 不存在、已删除或不可访问（严禁静默跳过）`,
          { source: "repositories", repo: expectedRepo },
        );
      }
      if (node.isPrivate || node.visibility.toUpperCase() !== "PUBLIC") {
        throw new GitHubFetchError(
          `[fetch/repositories] 仓库 ${node.nameWithOwner} 不是公开仓库 (isPrivate=${node.isPrivate}, visibility=${node.visibility})，禁止上页`,
          { source: "repositories", repo: expectedRepo },
        );
      }
      if (node.owner.login.toLowerCase() !== owner.toLowerCase()) {
        throw new GitHubFetchError(
          `[fetch/repositories] 仓库 ${node.nameWithOwner} 不属于当前所有者 ${owner}`,
          { source: "repositories", repo: expectedRepo },
        );
      }

      const languages = includeLanguages
        ? (node.languages?.edges ?? [])
            .filter((e): e is NonNullable<typeof e> => e !== null && e.size > 0)
            .map((e) => ({
              name: e.node.name,
              color: e.node.color,
              size: e.size,
            }))
        : undefined;

      if (node.defaultBranchRef?.name) {
        defaultBranches.set(expectedRepo, node.defaultBranchRef.name);
      }

      repositories[expectedRepo] = {
        name: node.name,
        nameWithOwner: node.nameWithOwner,
        owner: node.owner.login,
        isPrivate: node.isPrivate,
        visibility: node.visibility,
        isArchived: node.isArchived,
        stargazerCount: node.stargazerCount,
        pushedAt: node.pushedAt,
        ...(languages !== undefined ? { languages } : {}),
      };
    });
  }

  // Dynamically fetch project logos for featured items when defaultBranchRef is available
  if (config.sections.featured && config.featured.items.length > 0) {
    await Promise.all(
      config.featured.items.map(async (item) => {
        const repoData = repositories[item.repo];
        const branch = defaultBranches.get(item.repo);
        if (!repoData || !branch || item.logo === false) return;
        const logo = await fetchRepoLogo(owner, repoData.name, branch, item.logo);
        if (logo) {
          repoData.logo = logo;
        }
      }),
    );
  }

  return { owner, repositories };
}
