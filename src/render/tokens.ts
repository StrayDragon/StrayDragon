export type Theme = "light" | "dark";
export type Viewport = "wide" | "narrow";

export interface ThemePalette {
  canvasBg: string;
  canvasDot: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  accentText: string;
  accentGraphic: string;
  chipBg: string;
  chipBorder: string;
  lineDivider: string;
  chartLine: string;
  chartAreaTop: string;
  chartAreaBottom: string;
  placeholderBg: string;
  placeholderBorder: string;
}

export const PALETTES: Record<Theme, ThemePalette> = {
  light: {
    canvasBg: "#ffffff",
    canvasDot: "#e3e6ec",
    inkPrimary: "#1f2328",
    inkSecondary: "#4b5260",
    inkMuted: "#5c6370",
    accentText: "#325fd1",
    accentGraphic: "#3f6fe0",
    chipBg: "#ffffff",
    chipBorder: "#d6dbe5",
    lineDivider: "#d9dde6",
    chartLine: "#5b84e6",
    chartAreaTop: "#c3d4f8",
    chartAreaBottom: "#dbe5fb",
    placeholderBg: "#f2f4f8",
    placeholderBorder: "#c5ccd8",
  },
  dark: {
    canvasBg: "#0d1117",
    canvasDot: "#1b212b",
    inkPrimary: "#e6e9ef",
    inkSecondary: "#b3bac6",
    inkMuted: "#8b93a1",
    accentText: "#7aa2ff",
    accentGraphic: "#7aa2ff",
    chipBg: "#161c26",
    chipBorder: "#2c3543",
    lineDivider: "#262d38",
    chartLine: "#7d9ff0",
    chartAreaTop: "#243763",
    chartAreaBottom: "#1c2a4a",
    placeholderBg: "#161c26",
    placeholderBorder: "#30394a",
  },
};

export const LAYOUT = {
  wideWidth: 900,
  narrowWidth: 480,
  padXWide: 48,
  padXNarrow: 24,
  dotGridSpacing: 22,
  dotGridRadius: 0.9,
  chipHeight: 32,
  headingHeight: 84,
  breakpointMaxWidth: 600,
} as const;
