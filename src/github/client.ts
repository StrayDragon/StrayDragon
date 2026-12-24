import { graphql } from "@octokit/graphql";
import { GitHubFetchError } from "./context.ts";

export type GraphqlFn = <T>(query: string, variables?: Record<string, unknown>) => Promise<T>;

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractStatus(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null) return undefined;
  const record = err as Record<string, unknown>;
  if (typeof record.status === "number") return record.status;
  if (typeof record.response === "object" && record.response !== null) {
    const resp = record.response as Record<string, unknown>;
    if (typeof resp.status === "number") return resp.status;
  }
  return undefined;
}

function isRetryableError(err: unknown): boolean {
  const status = extractStatus(err);
  if (status !== undefined) {
    return status === 429 || status >= 500;
  }
  // Network / timeout / socket errors have no HTTP status
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (
      msg.includes("fetch failed") ||
      msg.includes("network") ||
      msg.includes("econnreset") ||
      msg.includes("etimedout") ||
      msg.includes("eai_again") ||
      msg.includes("socket") ||
      msg.includes("timeout")
    ) {
      return true;
    }
  }
  return false;
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  source: string,
  options?: RetryOptions,
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 3;
  const baseDelayMs = options?.baseDelayMs ?? 500;
  const sleep = options?.sleep ?? defaultSleep;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (err instanceof GitHubFetchError) {
        throw err;
      }
      const status = extractStatus(err);
      if (attempt < maxRetries && isRetryableError(err)) {
        const delay = baseDelayMs * 2 ** attempt;
        await sleep(delay);
        continue;
      }
      const rawMsg = err instanceof Error ? err.message : String(err);
      // Redact any accidental token-like strings
      const safeMsg = rawMsg.replace(/gh[pousr]_[A-Za-z0-9_]+/g, "[REDACTED]");
      throw new GitHubFetchError(
        `[fetch/${source}] 请求失败${status ? ` (HTTP ${status})` : ""}: ${safeMsg}`,
        { source, status },
      );
    }
  }

  throw new GitHubFetchError(
    `[fetch/${source}] 请求重试耗尽: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
    { source, status: extractStatus(lastError) },
  );
}

export function createGraphqlClient(token: string | undefined): GraphqlFn {
  if (!token) {
    throw new GitHubFetchError(
      "[fetch/graphql] 缺少 GITHUB_TOKEN：请通过环境变量 GITHUB_TOKEN 提供仓库令牌（不新增个人令牌）",
      { source: "graphql" },
    );
  }
  const client = graphql.defaults({
    headers: {
      authorization: `token ${token}`,
      "user-agent": "straydragon-profile-readme-generator",
    },
  });
  return <T>(query: string, variables?: Record<string, unknown>) => client<T>(query, variables);
}
