declare module "harfbuzzjs" {
  export interface HbGlyphInfo {
    g: number;
    cl: number;
    ax: number;
    ay: number;
    dx: number;
    dy: number;
  }

  export interface HbBlob {
    destroy(): void;
  }

  export interface HbFace {
    readonly upem: number;
    destroy(): void;
  }

  export interface HbFont {
    setScale(xScale: number, yScale: number): void;
    glyphToPath(glyphId: number): string;
    destroy(): void;
  }

  export interface HbBuffer {
    addText(text: string): void;
    guessSegmentProperties(): void;
    setDirection(direction: "ltr" | "rtl" | "ttb" | "btt"): void;
    json(): HbGlyphInfo[];
    destroy(): void;
  }

  export interface HarfBuzz {
    createBlob(bytes: Uint8Array): HbBlob;
    createFace(blob: HbBlob, index: number): HbFace;
    createFont(face: HbFace): HbFont;
    createBuffer(): HbBuffer;
    shape(font: HbFont, buffer: HbBuffer, features?: string): void;
  }

  const hbPromise: Promise<HarfBuzz>;
  export default hbPromise;
}
