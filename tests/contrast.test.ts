import { describe, expect, test } from "bun:test";
import { PALETTES } from "../src/render/tokens.ts";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, "");
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("WCAG 2.1 contrast audit (AC-05, PRD.tech 4.1)", () => {
  test("Light theme text tokens >= 4.5:1 and graphic tokens >= 3.0:1", () => {
    const p = PALETTES.light;
    expect(contrastRatio(p.inkPrimary, p.canvasBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkSecondary, p.canvasBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkMuted, p.canvasBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.accentText, p.canvasBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkPrimary, p.chipBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkSecondary, p.chipBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkMuted, p.chipBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.accentText, p.chipBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkSecondary, p.placeholderBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkMuted, p.placeholderBg)).toBeGreaterThanOrEqual(4.5);

    // Graphic tokens >= 3.0:1
    expect(contrastRatio(p.accentGraphic, p.canvasBg)).toBeGreaterThanOrEqual(3.0);
    expect(contrastRatio(p.chartLine, p.chipBg)).toBeGreaterThanOrEqual(3.0);
  });

  test("Dark theme text tokens >= 4.5:1 and graphic tokens >= 3.0:1", () => {
    const p = PALETTES.dark;
    expect(contrastRatio(p.inkPrimary, p.canvasBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkSecondary, p.canvasBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkMuted, p.canvasBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.accentText, p.canvasBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkPrimary, p.chipBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkSecondary, p.chipBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkMuted, p.chipBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.accentText, p.chipBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkSecondary, p.placeholderBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(p.inkMuted, p.placeholderBg)).toBeGreaterThanOrEqual(4.5);

    // Graphic tokens >= 3.0:1
    expect(contrastRatio(p.accentGraphic, p.canvasBg)).toBeGreaterThanOrEqual(3.0);
    expect(contrastRatio(p.chartLine, p.chipBg)).toBeGreaterThanOrEqual(3.0);
  });
});
