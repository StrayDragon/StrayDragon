import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Theme, Viewport } from "../render/tokens.ts";
import { type SanitizedArtSvg, sanitizeArtSvg } from "./sanitize.ts";

export type ArtSlotKey =
  | "header_scene"
  | "header_underline"
  | "divider"
  | "footer_landscape"
  | "footer_mascot"
  | "signature";

export interface ArtSlotSpec {
  key: ArtSlotKey;
  dir: string;
  label: string;
  wideWidth: number;
  wideHeight: number;
  narrowWidth?: number;
  narrowHeight?: number;
  supportsNarrow: boolean;
  placeholderMode: "box" | "blank";
}

export const ART_SLOTS: Record<ArtSlotKey, ArtSlotSpec> = {
  header_scene: {
    key: "header_scene",
    dir: "header-scene",
    label: "页头场景",
    wideWidth: 1200,
    wideHeight: 420,
    narrowWidth: 720,
    narrowHeight: 420,
    supportsNarrow: true,
    placeholderMode: "box",
  },
  header_underline: {
    key: "header_underline",
    dir: "header-underline",
    label: "页头手绘下划线",
    wideWidth: 360,
    wideHeight: 24,
    supportsNarrow: false,
    placeholderMode: "blank",
  },
  divider: {
    key: "divider",
    dir: "divider",
    label: "栏目标题分隔装饰",
    wideWidth: 1200,
    wideHeight: 24,
    supportsNarrow: false,
    placeholderMode: "blank",
  },
  footer_landscape: {
    key: "footer_landscape",
    dir: "footer-landscape",
    label: "页脚风景",
    wideWidth: 1200,
    wideHeight: 320,
    narrowWidth: 720,
    narrowHeight: 320,
    supportsNarrow: true,
    placeholderMode: "box",
  },
  footer_mascot: {
    key: "footer_mascot",
    dir: "footer-mascot",
    label: "页脚小龙",
    wideWidth: 240,
    wideHeight: 240,
    supportsNarrow: false,
    placeholderMode: "box",
  },
  signature: {
    key: "signature",
    dir: "signature",
    label: "页脚签名",
    wideWidth: 320,
    wideHeight: 96,
    supportsNarrow: false,
    placeholderMode: "blank",
  },
};

export type ResolvedArtSlot =
  | {
      kind: "art";
      slot: ArtSlotSpec;
      theme: Theme;
      viewport: Viewport;
      filePath: string;
      svg: SanitizedArtSvg;
    }
  | {
      kind: "placeholder";
      slot: ArtSlotSpec;
      theme: Theme;
      viewport: Viewport;
      warning: string;
    };

/**
 * Resolves an art slot for a specific theme & viewport.
 * Strictly enforces theme isolation: NEVER borrows the opposite theme file.
 * Narrow viewport falls back ONLY to the same theme's base file.
 */
export function resolveArtSlot(
  artRootDir: string,
  slotKey: ArtSlotKey,
  theme: Theme,
  viewport: Viewport,
): ResolvedArtSlot {
  const slot = ART_SLOTS[slotKey];
  const slotDir = join(artRootDir, slot.dir);

  const candidates: string[] = [];
  if (viewport === "narrow" && slot.supportsNarrow) {
    candidates.push(join(slotDir, `narrow-${theme}.svg`));
  }
  candidates.push(join(slotDir, `${theme}.svg`));

  for (const filePath of candidates) {
    if (existsSync(filePath)) {
      const raw = readFileSync(filePath, "utf8");
      const prefix = `art-${slot.dir}-${theme}-${viewport}-`;
      const svg = sanitizeArtSvg(raw, {
        slotKey,
        filePath,
        idPrefix: prefix,
      });
      return {
        kind: "art",
        slot,
        theme,
        viewport,
        filePath,
        svg,
      };
    }
  }

  return {
    kind: "placeholder",
    slot,
    theme,
    viewport,
    warning: `艺术插槽 ${slot.dir} 缺少 ${theme} 主题素材 (${slot.dir}/${theme}.svg)，已使用当前主题占位`,
  };
}
