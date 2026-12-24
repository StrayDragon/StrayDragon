import { LAYOUT, type ThemePalette } from "./tokens.ts";

export function r2(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  if (Object.is(rounded, -0)) return "0";
  return String(rounded);
}

export function r6(n: number): string {
  const rounded = Math.round(n * 1_000_000) / 1_000_000;
  if (Object.is(rounded, -0)) return "0";
  return String(rounded);
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export class SvgDocument {
  readonly width: number;
  readonly height: number;
  private readonly defs: Map<string, string> = new Map();
  private readonly styles: string[] = [];
  private readonly elements: string[] = [];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  addDef(id: string, markup: string): void {
    if (!this.defs.has(id)) {
      this.defs.set(id, markup);
    }
  }

  /**
   * Appends deterministic internal CSS rules (e.g. pure-CSS @keyframes animations).
   * Never uses prefers-color-scheme or external resources; automatically honors prefers-reduced-motion.
   */
  addStyle(css: string): void {
    const trimmed = css.trim();
    if (trimmed.length > 0 && !this.styles.includes(trimmed)) {
      this.styles.push(trimmed);
    }
  }

  add(markup: string): void {
    this.elements.push(markup);
  }

  addDotCanvas(palette: ThemePalette): void {
    this.addDef(
      "dot-grid",
      `<pattern id="dot-grid" width="${LAYOUT.dotGridSpacing}" height="${LAYOUT.dotGridSpacing}" patternUnits="userSpaceOnUse"><circle cx="${LAYOUT.dotGridSpacing / 2}" cy="${LAYOUT.dotGridSpacing / 2}" r="${LAYOUT.dotGridRadius}" fill="${palette.canvasDot}"/></pattern>`,
    );
    this.add(
      `<rect x="0" y="0" width="${r2(this.width)}" height="${r2(this.height)}" fill="${palette.canvasBg}"/>`,
    );
    this.add(
      `<rect x="0" y="0" width="${r2(this.width)}" height="${r2(this.height)}" fill="url(#dot-grid)"/>`,
    );
  }

  addPlainCanvas(fill: string): void {
    this.add(
      `<rect x="0" y="0" width="${r2(this.width)}" height="${r2(this.height)}" fill="${fill}"/>`,
    );
  }

  toString(): string {
    const sortedDefs = [...this.defs.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([, markup]) => markup);

    const defsBlock = sortedDefs.length > 0 ? `<defs>${sortedDefs.join("")}</defs>` : "";
    const styleBlock =
      this.styles.length > 0
        ? `<style>${this.styles.join("")}@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;opacity:1!important;stroke-dashoffset:0!important;}}</style>`
        : "";
    const w = r2(this.width);
    const h = r2(this.height);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none">${defsBlock}${styleBlock}${this.elements.join("")}</svg>\n`;
  }
}
