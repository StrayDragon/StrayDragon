import type { RawContributionDay, RawContributionsFile } from "../stats/types.ts";
import { type GraphqlFn, type RetryOptions, withRetry } from "./client.ts";
import { GitHubFetchError } from "./context.ts";

interface GraphqlContributionsResponse {
  user: {
    contributionsCollection: {
      contributionCalendar: {
        totalContributions: number;
        weeks: Array<{
          contributionDays: Array<{
            date: string;
            contributionCount: number;
            weekday: number;
          }>;
        }>;
      };
    };
  } | null;
}

const CONTRIBUTIONS_QUERY = `
  query FetchContributions($owner: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $owner) {
      contributionsCollection(from: $from, to: $to) {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              weekday
            }
          }
        }
      }
    }
  }
`;

/**
 * Formats a Date into YYYY-MM-DD in the requested IANA timezone.
 */
export function formatDateInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  if (!year || !month || !day) {
    throw new GitHubFetchError(`[fetch/contributions] 无法按时区 ${timeZone} 格式化日期`, {
      source: "contributions",
    });
  }
  return `${year}-${month}-${day}`;
}

/**
 * Computes the Sunday-aligned 53-week window ending on today (in the configured timezone).
 */
export function compute53WeekWindow(
  now: Date,
  timeZone: string,
): {
  fromDate: string;
  toDate: string;
  fromIso: string;
  toIso: string;
} {
  const toDate = formatDateInTimeZone(now, timeZone);
  const [y, m, d] = toDate.split("-").map(Number);
  const utcToday = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  const weekday = utcToday.getUTCDay(); // 0 = Sun .. 6 = Sat
  // 52 full weeks prior to the current week's Sunday = 53 Sunday-start weeks total
  const daysBack = 52 * 7 + weekday;
  const utcStart = new Date(utcToday.getTime() - daysBack * 86_400_000);
  const fromDate = utcStart.toISOString().slice(0, 10);

  return {
    fromDate,
    toDate,
    fromIso: `${fromDate}T00:00:00Z`,
    toIso: `${toDate}T23:59:59Z`,
  };
}

export async function fetchContributionsGraphql(
  gql: GraphqlFn,
  owner: string,
  timezone: string,
  now: Date = new Date(),
  retryOptions?: RetryOptions,
): Promise<RawContributionsFile> {
  const win = compute53WeekWindow(now, timezone);

  const data = await withRetry(
    () =>
      gql<GraphqlContributionsResponse>(CONTRIBUTIONS_QUERY, {
        owner,
        from: win.fromIso,
        to: win.toIso,
      }),
    "contributions",
    retryOptions,
  );

  const calendar = data?.user?.contributionsCollection?.contributionCalendar;
  if (!calendar || !Array.isArray(calendar.weeks)) {
    throw new GitHubFetchError(
      `[fetch/contributions] GraphQL 返回的贡献日历结构缺失或非法 (${owner})`,
      { source: "contributions" },
    );
  }

  const days: RawContributionDay[] = [];
  for (const week of calendar.weeks) {
    for (const day of week.contributionDays) {
      if (day.date < win.fromDate || day.date > win.toDate) continue;
      days.push({
        date: day.date,
        count: day.contributionCount,
        weekday: day.weekday,
      });
    }
  }

  days.sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 300) {
    throw new GitHubFetchError(
      `[fetch/contributions] 贡献日历天数异常不足 (${days.length} 天)，拒绝静默降级`,
      { source: "contributions" },
    );
  }

  return {
    owner,
    source: "graphql",
    window: {
      from: days[0]?.date ?? win.fromDate,
      to: days[days.length - 1]?.date ?? win.toDate,
      timezone,
      weekStart: "sunday",
    },
    days,
  };
}

/**
 * Parses GitHub's public contributions HTML fragment (https://github.com/users/<owner>/contributions)
 * as a verified adapter / fallback option when GraphQL contributionsCollection is unavailable.
 */
export function parsePublicCalendarHtml(
  html: string,
  owner: string,
  timezone: string,
): RawContributionsFile {
  // Match <td ... data-date="YYYY-MM-DD" id="contribution-day-component-W-D" ...> and matching <tool-tip for="...">
  const cellRegex =
    /<td[^>]*id="(contribution-day-component-\d+-\d+)"[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*>|<td[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*id="(contribution-day-component-\d+-\d+)"[^>]*>/g;
  const idToDate = new Map<string, string>();
  for (const match of html.matchAll(cellRegex)) {
    const id = match[1] ?? match[4];
    const date = match[2] ?? match[3];
    if (id && date) {
      idToDate.set(id, date);
    }
  }

  const tooltipRegex =
    /<tool-tip[^>]*for="(contribution-day-component-\d+-\d+)"[^>]*>([^<]+)<\/tool-tip>/g;
  const days: RawContributionDay[] = [];
  for (const match of html.matchAll(tooltipRegex)) {
    const id = match[1];
    const text = match[2]?.trim() ?? "";
    if (!id) continue;
    const date = idToDate.get(id);
    if (!date) continue;

    let count = 0;
    const numMatch = text.match(/^([\d,]+)\s+contribution/i);
    if (numMatch?.[1]) {
      count = Number.parseInt(numMatch[1].replace(/,/g, ""), 10);
    } else if (/^No contributions/i.test(text)) {
      count = 0;
    } else {
      throw new GitHubFetchError(`[fetch/contributions] 无法解析公开贡献页 tooltip: "${text}"`, {
        source: "contributions",
      });
    }

    const [y, m, d] = date.split("-").map(Number);
    const weekday = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)).getUTCDay();
    days.push({ date, count, weekday });
  }

  days.sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 300) {
    throw new GitHubFetchError(
      `[fetch/contributions] 公开贡献页解析天数异常 (${days.length} 天)，可能页面结构已变化`,
      { source: "contributions" },
    );
  }

  // Verify contiguous calendar dates
  for (let i = 1; i < days.length; i++) {
    const prev = Date.parse(`${days[i - 1]?.date}T00:00:00Z`);
    const curr = Date.parse(`${days[i]?.date}T00:00:00Z`);
    if (curr - prev !== 86_400_000) {
      throw new GitHubFetchError(
        `[fetch/contributions] 公开贡献页日期不连续: ${days[i - 1]?.date} -> ${days[i]?.date}`,
        { source: "contributions" },
      );
    }
  }

  return {
    owner,
    source: "public-calendar",
    window: {
      from: days[0]?.date ?? "",
      to: days[days.length - 1]?.date ?? "",
      timezone,
      weekStart: "sunday",
    },
    days,
  };
}

export async function fetchPublicCalendarPage(
  owner: string,
  timezone: string,
  fetchFn: typeof fetch = fetch,
  retryOptions?: RetryOptions,
): Promise<RawContributionsFile> {
  const url = `https://github.com/users/${encodeURIComponent(owner)}/contributions`;
  const html = await withRetry(
    async () => {
      const resp = await fetchFn(url, {
        headers: { "user-agent": "straydragon-profile-readme-generator" },
      });
      if (!resp.ok) {
        const err = new Error(`HTTP ${resp.status}`) as Error & { status?: number };
        err.status = resp.status;
        throw err;
      }
      return resp.text();
    },
    "contributions",
    retryOptions,
  );
  return parsePublicCalendarHtml(html, owner, timezone);
}
