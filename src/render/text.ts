import type { FontRegistry, FontRole } from "./fonts.ts";
import { r2, r6, type SvgDocument } from "./svg.ts";

export interface DrawTextOptions {
  text: string;
  role: FontRole;
  fontSize: number;
  x: number;
  y: number; // baseline y
  fill: string;
  align?: "left" | "center" | "right";
  className?: string;
  /** Optional optical stroke reinforcement in CSS px (useful for thin italic/mono English text). */
  strokeWeight?: number;
  contextLabel: string;
}

/**
 * Renders text as pure vector paths using <defs> + <use> glyph reuse (zero <text> elements).
 * Uses 6-decimal precision on scale (fontSize / upem) so small font sizes never distort.
 */
export function drawText(doc: SvgDocument, fonts: FontRegistry, opts: DrawTextOptions): number {
  const run = fonts.shape(opts.text, opts.role, opts.fontSize, opts.contextLabel);
  if (run.glyphs.length === 0) return 0;

  let cursorX = opts.x;
  if (opts.align === "center") {
    cursorX = opts.x - run.widthPx / 2;
  } else if (opts.align === "right") {
    cursorX = opts.x - run.widthPx;
  }

  const uses: string[] = [];
  for (const glyph of run.glyphs) {
    const pathData = fonts.getGlyphPath(glyph.role, glyph.gid);
    if (pathData.length > 0) {
      const defId = `g-${glyph.role}-${glyph.gid}`;
      doc.addDef(defId, `<path id="${defId}" d="${pathData}"/>`);
      const scale = opts.fontSize / glyph.upem;
      const gx = cursorX + glyph.xOffset;
      const gy = opts.y - glyph.yOffset;
      const swAttr =
        opts.strokeWeight && opts.strokeWeight > 0 && scale > 0
          ? ` stroke-width="${r2(opts.strokeWeight / scale)}"`
          : "";
      uses.push(
        `<use href="#${defId}" transform="translate(${r2(gx)},${r2(gy)}) scale(${r6(scale)},${r6(-scale)})"${swAttr}/>`,
      );
    }
    cursorX += glyph.xAdvance;
  }

  if (uses.length > 0) {
    const cls = opts.className ? ` class="${opts.className}"` : "";
    const strokeGroupAttrs =
      opts.strokeWeight && opts.strokeWeight > 0
        ? ` stroke="${opts.fill}" stroke-linejoin="round" paint-order="stroke fill"`
        : "";
    doc.add(`<g${cls} fill="${opts.fill}"${strokeGroupAttrs}>${uses.join("")}</g>`);
  }

  return run.widthPx;
}

const CJK_OR_PUNCT_REGEX = /[\u3000-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uFF00-\uFFEF—…·]/;

function tokenizeForWrap(text: string): string[] {
  const tokens: string[] = [];
  let buf = "";

  const flush = () => {
    if (buf.length > 0) {
      tokens.push(buf);
      buf = "";
    }
  };

  for (const ch of text) {
    if (ch === " ") {
      flush();
      tokens.push(" ");
    } else if (CJK_OR_PUNCT_REGEX.test(ch)) {
      flush();
      tokens.push(ch);
    } else {
      buf += ch;
    }
  }
  flush();
  return tokens;
}

/**
 * Wraps mixed CJK/Latin text so no line exceeds maxWidth, preventing clipping or overlap.
 */
export function wrapText(
  fonts: FontRegistry,
  text: string,
  role: FontRole,
  fontSize: number,
  maxWidth: number,
  contextLabel: string,
): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (fonts.measureWidth(trimmed, role, fontSize, contextLabel) <= maxWidth) {
    return [trimmed];
  }

  const tokens = tokenizeForWrap(trimmed);
  const lines: string[] = [];
  let current = "";

  for (const token of tokens) {
    if (token === " " && current.length === 0) continue;
    const candidate = current + token;
    if (fonts.measureWidth(candidate, role, fontSize, contextLabel) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current.trim().length > 0) {
      lines.push(current.trimEnd());
      current = "";
    }

    if (token === " ") continue;

    if (fonts.measureWidth(token, role, fontSize, contextLabel) > maxWidth) {
      let piece = "";
      for (const ch of token) {
        if (
          piece.length > 0 &&
          fonts.measureWidth(piece + ch, role, fontSize, contextLabel) > maxWidth
        ) {
          lines.push(piece);
          piece = ch;
        } else {
          piece += ch;
        }
      }
      current = piece;
    } else {
      current = token;
    }
  }

  if (current.trim().length > 0) {
    lines.push(current.trimEnd());
  }

  return lines;
}
