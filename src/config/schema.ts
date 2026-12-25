import { z } from "zod";

const REPO_NAME_REGEX = /^[A-Za-z0-9._-]+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidRepoName(value: string): boolean {
  if (!value || value === "." || value === "..") return false;
  if (value.includes("/") || value.includes("\\") || value.includes(":")) return false;
  return REPO_NAME_REGEX.test(value);
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const parts = value.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (year === undefined || month === undefined || day === undefined) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function slugifyCategory(title: string): string {
  const normalized = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9一-鿿]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "category";
}

const repoNameSchema = z.string().min(1, "仓库名不能为空").refine(isValidRepoName, {
  message: "项目字段仅接受仓库名本身，禁止包含 owner/ 前缀、路径分隔符或完整 URL",
});

const repoRelativePathSchema = z
  .string()
  .trim()
  .min(1, "Logo 路径不能为空")
  .refine(
    (val) =>
      !val.includes("://") && !val.startsWith("/") && !val.includes("..") && !val.includes("\\"),
    { message: "Logo 路径仅支持仓库内相对路径（如 assets/logo.svg），禁止 URL 或上级目录跳转" },
  );

const isoDateSchema = z
  .string()
  .refine(isValidIsoDate, { message: "日期必须为合法的 YYYY-MM-DD 格式" });

const artSlotToggleSchema = z.strictObject({
  enabled: z.boolean(),
});

const ignoreDateRuleSchema = z.strictObject({
  date: isoDateSchema,
  reason: z.string().optional(),
});

const ignoreRangeRuleSchema = z
  .strictObject({
    from: isoDateSchema,
    to: isoDateSchema,
    reason: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.to < val.from) {
      ctx.addIssue({
        code: "custom",
        path: ["to"],
        message: `忽略区间结束日期 (${val.to}) 不能早于开始日期 (${val.from})`,
      });
    }
  });

const ignoreRepoRuleSchema = z.strictObject({
  repo: repoNameSchema,
  reason: z.string().optional(),
});

const ignoreThresholdRuleSchema = z.strictObject({
  unit: z.enum(["day", "week"]),
  gt: z.number().int().positive("阈值 gt 必须为正整数"),
  reason: z.string().optional(),
});

const defaultIgnoreConfig = {
  enabled: false,
  dates: [] as Array<{ date: string; reason?: string }>,
  ranges: [] as Array<{ from: string; to: string; reason?: string }>,
  repositories: [] as Array<{ repo: string; reason?: string }>,
  thresholds: [] as Array<{ unit: "day" | "week"; gt: number; reason?: string }>,
  show_note: false,
};

const defaultAutoSubConfig = {
  show: false,
  limit: 3,
};

const headerGreetingSchema = z.strictObject({
  zh: z.string().trim().min(1, "页头中文问候语不能为空"),
  en: z.string().trim().min(1, "页头英文问候语不能为空"),
});

export type HeaderGreeting = z.infer<typeof headerGreetingSchema>;

export const DEFAULT_HEADER_GREETINGS: readonly HeaderGreeting[] = [
  { zh: "很高兴你路过这里", en: "Glad you stopped by" },
  { zh: "嗨，随便逛逛", en: "Hey, feel free to look around" },
  { zh: "愿你今天有好心情", en: "Have a good one today" },
  { zh: "少点 Bug，早点下班", en: "Fewer bugs, earlier evenings" },
  { zh: "随手做点趁手的东西", en: "Making small, useful things" },
] as const;

export const DEFAULT_PRIVATE_ACTIVITY_ALIASES = [
  "一些小点子",
  "小记录",
  "闭关造轮子",
  "灵感草稿箱",
  "秘密实验中",
  "暗中打磨中",
] as const;

const defaultRecentActivityConfig = {
  window_days: 30,
  public_limit: 4,
  private_aliases: [...DEFAULT_PRIVATE_ACTIVITY_ALIASES],
};

export const profileConfigSchema = z
  .strictObject({
    version: z.literal(1),
    header: z.strictObject({
      greetings: z
        .array(headerGreetingSchema)
        .min(1, "页头问候语池至少需要 1 组")
        .optional()
        .default(DEFAULT_HEADER_GREETINGS.map((g) => ({ ...g }))),
      tagline_zh: z.string().trim().min(1, "中文介绍不能为空"),
      tagline_en: z.string().trim().min(1, "英文介绍不能为空"),
      motto: z.string().trim().min(1, "座右铭不能为空"),
      show_name: z.boolean().optional().default(false),
      show_location: z.boolean().optional().default(false),
      show_bio: z.boolean().optional().default(false),
    }),
    links: z.strictObject({
      blog: z.strictObject({
        label: z.string().trim().min(1, "博客链接标签不能为空"),
        show: z.boolean().optional().default(false),
      }),
      email: z.strictObject({
        label: z.string().trim().min(1, "邮箱链接标签不能为空"),
        address: z.email("邮箱地址格式非法"),
        show: z.boolean().optional().default(false),
      }),
      awesome_stars: z.strictObject({
        label: z.string().trim().min(1, "awesome-stars 标签不能为空"),
        repo: repoNameSchema,
        show: z.boolean().optional().default(false),
      }),
    }),
    labels: z.strictObject({
      featured: z.string().trim().min(1, "主推作品栏目标题不能为空"),
      more_projects: z.string().trim().min(1, "更多项目栏目标题不能为空"),
      recent_activity: z
        .string()
        .trim()
        .min(1, "近期动态栏目标题不能为空")
        .optional()
        .default("最近在干什么"),
      year: z.string().trim().min(1, "年度统计栏目标题不能为空"),
    }),
    sections: z.strictObject({
      featured: z.boolean(),
      more_projects: z.boolean(),
      recent_activity: z.boolean().optional().default(true),
      year: z.boolean(),
    }),
    recent_activity: z
      .strictObject({
        window_days: z
          .number()
          .int()
          .min(1, "统计窗口天数必须 >= 1")
          .max(365, "统计窗口天数不能超过 365"),
        public_limit: z
          .number()
          .int()
          .min(1, "公开项目展示上限必须 >= 1")
          .max(10, "公开项目展示上限不能超过 10"),
        private_aliases: z
          .array(z.string().trim().min(1, "私有趣味词条不能为空"))
          .min(1, "私有趣味词池至少需要 1 个词条"),
      })
      .optional()
      .default(defaultRecentActivityConfig),
    featured: z.strictObject({
      show_stars: z.boolean(),
      items: z.array(
        z.strictObject({
          repo: repoNameSchema,
          description: z.string().trim().min(1, "主推项目简介不能为空"),
          logo: z.union([repoRelativePathSchema, z.literal(false)]).optional(),
        }),
      ),
    }),
    more_projects: z.strictObject({
      categories: z.array(
        z.strictObject({
          title: z.string().trim().min(1, "分类标题不能为空"),
          repos: z.array(repoNameSchema),
        }),
      ),
    }),
    auto: z.strictObject({
      contributions: z.strictObject({
        window: z.literal("last_53_weeks"),
        week_start: z.literal("sunday"),
        timezone: z.string().refine(isValidTimeZone, { message: "无效的 IANA 时区名称" }),
      }),
      languages: z
        .strictObject({
          show: z.boolean(),
          limit: z.number().int().min(1).max(20),
        })
        .optional()
        .default(defaultAutoSubConfig),
      recent_repos: z
        .strictObject({
          show: z.boolean(),
          limit: z.number().int().min(1).max(20),
        })
        .optional()
        .default(defaultAutoSubConfig),
    }),
    ignore: z
      .strictObject({
        enabled: z.boolean(),
        dates: z.array(ignoreDateRuleSchema),
        ranges: z.array(ignoreRangeRuleSchema),
        repositories: z.array(ignoreRepoRuleSchema),
        thresholds: z.array(ignoreThresholdRuleSchema),
        show_note: z.boolean(),
      })
      .optional()
      .default(defaultIgnoreConfig),
    art: z.strictObject({
      header_scene: artSlotToggleSchema,
      header_underline: artSlotToggleSchema,
      divider: artSlotToggleSchema,
      footer_landscape: artSlotToggleSchema,
      footer_mascot: artSlotToggleSchema,
      signature: artSlotToggleSchema,
    }),
  })
  .superRefine((cfg, ctx) => {
    // 1. Sections enabled => content must be non-empty
    if (cfg.sections.featured && cfg.featured.items.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["featured", "items"],
        message: "sections.featured 为 true 时，featured.items 不能为空",
      });
    }

    if (cfg.sections.more_projects) {
      if (cfg.more_projects.categories.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["more_projects", "categories"],
          message: "sections.more_projects 为 true 时，more_projects.categories 不能为空",
        });
      }
      cfg.more_projects.categories.forEach((cat, idx) => {
        if (cat.repos.length === 0) {
          ctx.addIssue({
            code: "custom",
            path: ["more_projects", "categories", idx, "repos"],
            message: `分类 "${cat.title}" 下 repos 不能为空`,
          });
        }
      });
    }

    // 2. auto.languages / auto.recent_repos require sections.year
    if (!cfg.sections.year && cfg.auto.languages.show) {
      ctx.addIssue({
        code: "custom",
        path: ["auto", "languages", "show"],
        message: "sections.year 为 false 时不能开启 auto.languages.show",
      });
    }
    if (!cfg.sections.year && cfg.auto.recent_repos.show) {
      ctx.addIssue({
        code: "custom",
        path: ["auto", "recent_repos", "show"],
        message: "sections.year 为 false 时不能开启 auto.recent_repos.show",
      });
    }

    // 3. Unique repos across featured and more_projects
    const seenFeatured = new Map<string, number>();
    cfg.featured.items.forEach((item, idx) => {
      const key = item.repo.toLowerCase();
      if (seenFeatured.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["featured", "items", idx, "repo"],
          message: `主推项目重复: ${item.repo}`,
        });
      } else {
        seenFeatured.set(key, idx);
      }
    });

    const seenCategoryTitle = new Set<string>();
    const seenCategorySlug = new Set<string>();
    const seenMoreRepos = new Set<string>();

    cfg.more_projects.categories.forEach((cat, cIdx) => {
      const titleKey = cat.title.toLowerCase();
      if (seenCategoryTitle.has(titleKey)) {
        ctx.addIssue({
          code: "custom",
          path: ["more_projects", "categories", cIdx, "title"],
          message: `分类标题重复: ${cat.title}`,
        });
      }
      seenCategoryTitle.add(titleKey);

      const slug = slugifyCategory(cat.title);
      if (seenCategorySlug.has(slug)) {
        ctx.addIssue({
          code: "custom",
          path: ["more_projects", "categories", cIdx, "title"],
          message: `分类 slug 冲突: ${cat.title} (${slug})`,
        });
      }
      seenCategorySlug.add(slug);

      cat.repos.forEach((repo, rIdx) => {
        const key = repo.toLowerCase();
        if (seenFeatured.has(key)) {
          ctx.addIssue({
            code: "custom",
            path: ["more_projects", "categories", cIdx, "repos", rIdx],
            message: `项目 "${repo}" 已在 featured.items 中出现，不能重复列在 more_projects 中`,
          });
        }
        if (seenMoreRepos.has(key)) {
          ctx.addIssue({
            code: "custom",
            path: ["more_projects", "categories", cIdx, "repos", rIdx],
            message: `更多项目中存在重复仓库: ${repo}`,
          });
        }
        seenMoreRepos.add(key);
      });
    });
  });

export type ProfileConfig = z.infer<typeof profileConfigSchema>;
export type IgnoreConfig = ProfileConfig["ignore"];
