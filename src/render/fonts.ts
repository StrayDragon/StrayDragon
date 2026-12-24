import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import hbPromise, { type HarfBuzz, type HbBlob, type HbFace, type HbFont } from "harfbuzzjs";

export type FontRole = "display" | "body" | "mono";

export class RenderError extends Error {
  readonly stage = "render";
  constructor(message: string) {
    super(message);
    this.name = "RenderError";
  }
}

interface LoadedFont {
  role: FontRole;
  filePath: string;
  blob: HbBlob;
  face: HbFace;
  font: HbFont;
  upem: number;
  pathCache: Map<number, string>;
}

export interface ShapedGlyph {
  role: FontRole;
  gid: number;
  xAdvance: number;
  xOffset: number;
  yOffset: number;
  upem: number;
}

export interface ShapedRun {
  glyphs: ShapedGlyph[];
  widthPx: number;
}

const FONT_SLOT_CANDIDATES: Record<FontRole, string[]> = {
  display: ["display-italic.ttf", "display-italic.otf", "display.ttf", "display.otf"],
  body: ["body-regular.otf", "body-regular.ttf", "body.otf", "body.ttf"],
  mono: ["mono-regular.ttf", "mono-regular.otf", "mono.ttf", "mono.otf"],
};

const FALLBACK_CHAIN: Record<FontRole, FontRole[]> = {
  display: ["display", "body"],
  mono: ["mono", "body"],
  body: ["body"],
};

export class FontRegistry {
  private readonly hb: HarfBuzz;
  private readonly fonts: Map<FontRole, LoadedFont> = new Map();

  private constructor(hb: HarfBuzz) {
    this.hb = hb;
  }

  static async create(fontsDir: string): Promise<FontRegistry> {
    const hb = await hbPromise;
    const registry = new FontRegistry(hb);

    for (const role of ["display", "body", "mono"] as FontRole[]) {
      const candidates = FONT_SLOT_CANDIDATES[role];
      let resolved: string | null = null;
      for (const name of candidates) {
        const fullPath = join(fontsDir, name);
        if (existsSync(fullPath)) {
          resolved = fullPath;
          break;
        }
      }
      if (!resolved) {
        throw new RenderError(
          `[render/fonts] 缺少字体槽位 "${role}"：请在 ${fontsDir} 放入 ${candidates.join(" / ")}`,
        );
      }

      const bytes = readFileSync(resolved);
      const blob = hb.createBlob(bytes);
      const face = hb.createFace(blob, 0);
      const font = hb.createFont(face);
      registry.fonts.set(role, {
        role,
        filePath: resolved,
        blob,
        face,
        font,
        upem: face.upem,
        pathCache: new Map(),
      });
    }

    return registry;
  }

  getGlyphPath(role: FontRole, gid: number): string {
    const entry = this.fonts.get(role);
    if (!entry) {
      throw new RenderError(`[render/fonts] 未加载字体角色: ${role}`);
    }
    const cached = entry.pathCache.get(gid);
    if (cached !== undefined) return cached;
    const path = entry.font.glyphToPath(gid) || "";
    entry.pathCache.set(gid, path);
    return path;
  }

  private shapeSingleFont(role: FontRole, text: string) {
    const entry = this.fonts.get(role);
    if (!entry) {
      throw new RenderError(`[render/fonts] 未加载字体角色: ${role}`);
    }
    const buf = this.hb.createBuffer();
    try {
      buf.addText(text);
      buf.guessSegmentProperties();
      this.hb.shape(entry.font, buf);
      return { glyphs: buf.json(), upem: entry.upem };
    } finally {
      buf.destroy();
    }
  }

  /**
   * Shapes text with fallback chain and fail-fast .notdef (gid === 0) verification.
   */
  shape(text: string, role: FontRole, fontSize: number, contextLabel: string): ShapedRun {
    if (text.length === 0) {
      return { glyphs: [], widthPx: 0 };
    }

    const chain = FALLBACK_CHAIN[role];
    const primary = this.shapeSingleFont(role, text);
    const hasMissing = primary.glyphs.some((g) => g.g === 0);

    if (!hasMissing) {
      const scale = fontSize / primary.upem;
      let widthPx = 0;
      const glyphs: ShapedGlyph[] = primary.glyphs.map((g) => {
        widthPx += g.ax * scale;
        return {
          role,
          gid: g.g,
          xAdvance: g.ax * scale,
          xOffset: g.dx * scale,
          yOffset: g.dy * scale,
          upem: primary.upem,
        };
      });
      return { glyphs, widthPx };
    }

    // Fallback per codepoint when primary font lacks some glyphs (e.g. CJK in display/mono)
    const glyphs: ShapedGlyph[] = [];
    let widthPx = 0;
    for (const ch of text) {
      let matched = false;
      for (const candidateRole of chain) {
        const res = this.shapeSingleFont(candidateRole, ch);
        if (res.glyphs.length > 0 && res.glyphs.every((g) => g.g !== 0)) {
          const scale = fontSize / res.upem;
          for (const g of res.glyphs) {
            widthPx += g.ax * scale;
            glyphs.push({
              role: candidateRole,
              gid: g.g,
              xAdvance: g.ax * scale,
              xOffset: g.dx * scale,
              yOffset: g.dy * scale,
              upem: res.upem,
            });
          }
          matched = true;
          break;
        }
      }

      if (!matched) {
        const cp = ch.codePointAt(0);
        const hex =
          cp !== undefined ? `U+${cp.toString(16).toUpperCase().padStart(4, "0")}` : "UNKNOWN";
        throw new RenderError(
          `[render/fonts] 缺字校验失败 (${contextLabel}): 字符 "${ch}" (${hex}) 在字体槽位 [${chain.join(" -> ")}] 中均缺失，拒绝输出豆腐块`,
        );
      }
    }

    return { glyphs, widthPx };
  }

  measureWidth(text: string, role: FontRole, fontSize: number, contextLabel: string): number {
    return this.shape(text, role, fontSize, contextLabel).widthPx;
  }

  destroy(): void {
    for (const entry of this.fonts.values()) {
      entry.font.destroy();
      entry.face.destroy();
      entry.blob.destroy();
    }
    this.fonts.clear();
  }
}
