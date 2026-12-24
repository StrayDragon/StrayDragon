import type { IgnoreConfig } from "../config/schema.ts";
import type {
  AdjustedContributionDay,
  ContributionsStats,
  ContributionWeek,
  RawContributionsFile,
} from "./types.ts";

export class StatsError extends Error {
  readonly stage = "compute";
  constructor(message: string) {
    super(message);
    this.name = "StatsError";
  }
}

export function computeNiceYMax(maxWeekTotal: number): number {
  if (maxWeekTotal <= 0) return 10;
  if (maxWeekTotal <= 10) return 10;
  if (maxWeekTotal <= 50) return Math.ceil(maxWeekTotal / 10) * 10;
  if (maxWeekTotal <= 200) return Math.ceil(maxWeekTotal / 25) * 25;
  if (maxWeekTotal <= 500) return Math.ceil(maxWeekTotal / 50) * 50;
  if (maxWeekTotal <= 2000) return Math.ceil(maxWeekTotal / 100) * 100;
  return Math.ceil(maxWeekTotal / 500) * 500;
}

function groupDaysIntoWeeks(days: AdjustedContributionDay[]): AdjustedContributionDay[][] {
  const groups: AdjustedContributionDay[][] = [];
  let current: AdjustedContributionDay[] = [];

  for (const day of days) {
    if (current.length > 0 && (day.weekday === 0 || current.length === 7)) {
      groups.push(current);
      current = [];
    }
    current.push(day);
  }
  if (current.length > 0) {
    groups.push(current);
  }
  return groups;
}

export function computeContributionStats(
  raw: RawContributionsFile,
  ignore: IgnoreConfig,
): ContributionsStats {
  const warnings: string[] = [];

  // Sort chronologically without mutating caller's raw data
  const sortedDays = [...raw.days].sort((a, b) => a.date.localeCompare(b.date));
  for (const d of sortedDays) {
    if (!Number.isInteger(d.count) || d.count < 0) {
      throw new StatsError(`[compute] 原始贡献计数非法 (${d.date}: ${d.count})`);
    }
  }

  const windowFrom = sortedDays[0]?.date ?? raw.window.from;
  const windowTo = sortedDays[sortedDays.length - 1]?.date ?? raw.window.to;

  const working: AdjustedContributionDay[] = sortedDays.map((d) => ({
    date: d.date,
    rawCount: d.count,
    count: d.count,
    weekday: d.weekday,
    excluded: false,
  }));

  const hasAnyRule =
    ignore.dates.length > 0 ||
    ignore.ranges.length > 0 ||
    ignore.repositories.length > 0 ||
    ignore.thresholds.length > 0;

  if (ignore.enabled && hasAnyRule) {
    // Step 3: Dates & Ranges (union, inclusive)
    const excludedDateSet = new Set<string>();

    for (const rule of ignore.dates) {
      if (sortedDays.length > 0 && (rule.date < windowFrom || rule.date > windowTo)) {
        warnings.push(
          `忽略日期 ${rule.date} 超出当前统计窗口 [${windowFrom}, ${windowTo}]，已跳过`,
        );
      } else {
        excludedDateSet.add(rule.date);
      }
    }

    for (const range of ignore.ranges) {
      if (sortedDays.length > 0 && (range.to < windowFrom || range.from > windowTo)) {
        warnings.push(
          `忽略区间 [${range.from}, ${range.to}] 超出当前统计窗口 [${windowFrom}, ${windowTo}]，已跳过`,
        );
      } else {
        for (const day of working) {
          if (day.date >= range.from && day.date <= range.to) {
            excludedDateSet.add(day.date);
          }
        }
      }
    }

    for (const day of working) {
      if (excludedDateSet.has(day.date)) {
        day.count = 0;
        day.excluded = true;
      }
    }

    // Step 4: Repository attribution
    if (ignore.repositories.length > 0) {
      if (!raw.repoAttribution) {
        throw new StatsError(
          "[compute] 当前公开贡献日历不提供逐日分仓库归因，第一期启用 ignore.repositories 必须失败；请改用 ignore.dates 或 ignore.ranges 规则",
        );
      }

      const ignoredRepoSet = new Set(ignore.repositories.map((r) => r.repo.toLowerCase()));

      // First pass: validate reconciliation across all days before applying (atomic, no partial application)
      for (const day of working) {
        const attr = raw.repoAttribution[day.date];
        if (!attr) continue;
        let attrSum = 0;
        for (const [repoName, cnt] of Object.entries(attr)) {
          if (!Number.isInteger(cnt) || cnt < 0) {
            throw new StatsError(`[compute] 仓库归因数据非法 (${day.date} / ${repoName}: ${cnt})`);
          }
          attrSum += cnt;
        }
        if (attrSum !== day.rawCount) {
          throw new StatsError(
            `[compute] 仓库归因对账失败 (${day.date}): 分仓库之和 ${attrSum} 与日历原始总数 ${day.rawCount} 不一致`,
          );
        }
      }

      // Second pass: subtract ignored repositories from remaining counts
      for (const day of working) {
        if (day.excluded || day.count === 0) continue;
        const attr = raw.repoAttribution[day.date];
        if (!attr) continue;

        let subtract = 0;
        for (const [repoName, cnt] of Object.entries(attr)) {
          if (ignoredRepoSet.has(repoName.toLowerCase())) {
            subtract += cnt;
          }
        }
        if (subtract > 0) {
          const next = day.count - subtract;
          if (next < 0) {
            throw new StatsError(
              `[compute] 仓库归因扣减后计数为负 (${day.date}: ${day.count} - ${subtract})`,
            );
          }
          day.count = next;
          day.excluded = true;
        }
      }
    }

    // Step 5: Daily thresholds (strictly greater than gt)
    const dayThresholds = ignore.thresholds.filter((t) => t.unit === "day");
    if (dayThresholds.length > 0) {
      const minDayGt = Math.min(...dayThresholds.map((t) => t.gt));
      for (const day of working) {
        if (day.count > minDayGt) {
          day.count = 0;
          day.excluded = true;
        }
      }
    }
  }

  // Step 6: Group into Sunday-to-Saturday weeks & apply weekly thresholds ONLY to complete weeks
  const weekGroups = groupDaysIntoWeeks(working);
  const weekThresholds =
    ignore.enabled && hasAnyRule ? ignore.thresholds.filter((t) => t.unit === "week") : [];
  const minWeekGt = weekThresholds.length > 0 ? Math.min(...weekThresholds.map((t) => t.gt)) : null;

  const weeks: ContributionWeek[] = weekGroups.map((group) => {
    const startDate = group[0]?.date ?? "";
    const endDate = group[group.length - 1]?.date ?? "";
    const complete = group.length === 7 && group[0]?.weekday === 0 && group[6]?.weekday === 6;
    const rawTotal = group.reduce((sum, d) => sum + d.rawCount, 0);
    let total = group.reduce((sum, d) => sum + d.count, 0);
    let excludedByWeekThreshold = false;

    if (complete && minWeekGt !== null && total > minWeekGt) {
      for (const d of group) {
        if (d.count > 0) {
          d.count = 0;
          d.excluded = true;
        }
      }
      total = 0;
      excludedByWeekThreshold = true;
    }

    return {
      startDate,
      endDate,
      total,
      rawTotal,
      complete,
      dayCount: group.length,
      excludedByWeekThreshold,
    };
  });

  // Step 7: Recompute totals, peak complete week, and yMax
  const rawTotal = working.reduce((sum, d) => sum + d.rawCount, 0);
  const total = working.reduce((sum, d) => sum + d.count, 0);
  const weekSum = weeks.reduce((sum, w) => sum + w.total, 0);

  if (total < 0 || weekSum !== total) {
    throw new StatsError(
      `[compute] 统计一致性校验失败: 日合计 ${total} 与周合计 ${weekSum} 不一致`,
    );
  }

  let peakWeek: ContributionsStats["peakWeek"] = null;
  for (const w of weeks) {
    if (!w.complete || w.total <= 0) continue;
    if (peakWeek === null || w.total > peakWeek.total) {
      peakWeek = {
        startDate: w.startDate,
        endDate: w.endDate,
        total: w.total,
      };
    }
  }

  const maxWeekTotal = weeks.reduce((m, w) => Math.max(m, w.total), 0);
  const yMax = computeNiceYMax(maxWeekTotal);
  const excludedTotal = rawTotal - total;

  return {
    owner: raw.owner,
    window: {
      ...raw.window,
      from: windowFrom,
      to: windowTo,
    },
    rawTotal,
    total,
    excludedTotal,
    hasExclusions: excludedTotal > 0,
    peakWeek,
    yMax,
    weeks,
    days: working,
    warnings,
  };
}
