import type { RawProfileData } from "../stats/types.ts";
import { type GraphqlFn, type RetryOptions, withRetry } from "./client.ts";
import { GitHubFetchError } from "./context.ts";

interface GraphqlProfileResponse {
  user: {
    login: string;
    name: string | null;
    location: string | null;
    bio: string | null;
    websiteUrl: string | null;
  } | null;
}

const PROFILE_QUERY = `
  query FetchPublicProfile($owner: String!) {
    user(login: $owner) {
      login
      name
      location
      bio
      websiteUrl
    }
  }
`;

export function validateHttpsBlogUrl(rawBlog: string | null | undefined, owner: string): string {
  const trimmed = (rawBlog ?? "").trim();
  if (!trimmed) {
    throw new GitHubFetchError(
      `[fetch/profile] 公开 Profile (${owner}) 缺少 blog (websiteUrl) 字段；博客链接为必填公开信息，请在 GitHub Profile 中补全 HTTPS 博客地址`,
      { source: "profile" },
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new GitHubFetchError(
      `[fetch/profile] 公开 Profile (${owner}) 的 blog 不是合法 URL: ${trimmed}`,
      { source: "profile" },
    );
  }
  if (parsed.protocol !== "https:") {
    throw new GitHubFetchError(
      `[fetch/profile] 公开 Profile (${owner}) 的 blog 必须使用 https:// 协议，当前为: ${parsed.protocol}`,
      { source: "profile" },
    );
  }
  return parsed.toString();
}

export function normalizeOptionalText(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function fetchPublicProfile(
  gql: GraphqlFn,
  owner: string,
  retryOptions?: RetryOptions,
): Promise<RawProfileData> {
  const data = await withRetry(
    () => gql<GraphqlProfileResponse>(PROFILE_QUERY, { owner }),
    "profile",
    retryOptions,
  );

  if (!data?.user) {
    throw new GitHubFetchError(`[fetch/profile] 未找到 GitHub 公开用户: ${owner}`, {
      source: "profile",
    });
  }

  const blog = validateHttpsBlogUrl(data.user.websiteUrl, owner);

  return {
    login: data.user.login,
    name: normalizeOptionalText(data.user.name),
    location: normalizeOptionalText(data.user.location),
    bio: normalizeOptionalText(data.user.bio),
    blog,
  };
}
