import { readFileSync } from "node:fs";
import type { ZodError } from "zod";
import { type ProfileConfig, profileConfigSchema } from "./schema.ts";

export class ConfigValidationError extends Error {
  readonly stage = "validate";
  readonly issues: Array<{ path: string; message: string }>;

  constructor(message: string, issues: Array<{ path: string; message: string }>) {
    super(message);
    this.name = "ConfigValidationError";
    this.issues = issues;
  }
}

function formatZodIssues(error: ZodError): Array<{ path: string; message: string }> {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.map(String).join(".") : "<root>",
    message: issue.message,
  }));
}

export function parseProfileYaml(yamlText: string): ProfileConfig {
  let raw: unknown;
  try {
    raw = Bun.YAML.parse(yamlText);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new ConfigValidationError(`[validate] YAML 解析失败: ${detail}`, [
      { path: "<yaml>", message: detail },
    ]);
  }

  const parsed = profileConfigSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = formatZodIssues(parsed.error);
    const lines = issues.map((i) => `  - ${i.path}: ${i.message}`).join("\n");
    throw new ConfigValidationError(`[validate] data/profile.yml 校验失败:\n${lines}`, issues);
  }

  return parsed.data;
}

export function loadProfileConfig(filePath: string): ProfileConfig {
  let text: string;
  try {
    text = readFileSync(filePath, "utf8");
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new ConfigValidationError(`[validate] 无法读取配置文件 ${filePath}: ${detail}`, [
      { path: filePath, message: detail },
    ]);
  }
  return parseProfileYaml(text);
}

/**
 * Returns all visible project repo names listed in YAML (featured + more_projects, respecting section switches).
 */
export function getVisibleProjectRepos(config: ProfileConfig): string[] {
  const repos: string[] = [];
  if (config.sections.featured) {
    for (const item of config.featured.items) {
      repos.push(item.repo);
    }
  }
  if (config.sections.more_projects) {
    for (const cat of config.more_projects.categories) {
      for (const repo of cat.repos) {
        repos.push(repo);
      }
    }
  }
  return repos;
}

/**
 * Returns all repos that must be validated against GitHub (visible projects + links.awesome_stars.repo).
 */
export function getAllTrackedRepos(config: ProfileConfig): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const repo of [...getVisibleProjectRepos(config), config.links.awesome_stars.repo]) {
    const key = repo.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(repo);
    }
  }
  return result;
}
