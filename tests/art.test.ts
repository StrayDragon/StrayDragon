import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ArtValidationError, sanitizeArtSvg } from "../src/art/sanitize.ts";
import { resolveArtSlot } from "../src/art/slots.ts";

describe("Art slot contract & security (AC-08, AC-09, AC-13)", () => {
  test("AC-08 & AC-09: missing art uses placeholder; single-theme art NEVER leaks into opposite theme", () => {
    const tmp = mkdtempSync(join(tmpdir(), "art-slot-test-"));
    try {
      const sceneDir = join(tmp, "header-scene");
      mkdirSync(sceneDir, { recursive: true });

      // Both missing -> placeholder for both themes
      expect(resolveArtSlot(tmp, "header_scene", "light", "wide").kind).toBe("placeholder");
      expect(resolveArtSlot(tmp, "header_scene", "dark", "wide").kind).toBe("placeholder");

      // Provide ONLY light.svg -> light uses art, narrow-light falls back to light.svg, dark MUST stay placeholder
      const validSvg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420"><defs><linearGradient id="bg"><stop offset="0%" stop-color="#fff"/></linearGradient></defs><rect width="1200" height="420" fill="url(#bg)"/></svg>';
      writeFileSync(join(sceneDir, "light.svg"), validSvg, "utf8");

      const lightWide = resolveArtSlot(tmp, "header_scene", "light", "wide");
      expect(lightWide.kind).toBe("art");
      if (lightWide.kind === "art") {
        // Deterministic ID prefix rewrite
        expect(lightWide.svg.innerMarkup).toContain('id="art-header-scene-light-wide-bg"');
        expect(lightWide.svg.innerMarkup).toContain("url(#art-header-scene-light-wide-bg)");
      }

      const lightNarrow = resolveArtSlot(tmp, "header_scene", "light", "narrow");
      expect(lightNarrow.kind).toBe("art");

      const darkWide = resolveArtSlot(tmp, "header_scene", "dark", "wide");
      expect(darkWide.kind).toBe("placeholder");

      const darkNarrow = resolveArtSlot(tmp, "header_scene", "dark", "narrow");
      expect(darkNarrow.kind).toBe("placeholder");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test("AC-13: rejects scripts, foreignObject, event handlers, external href/url, and malformed XML", () => {
    const cases = [
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div>hi</div></foreignObject></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><rect onclick="alert(1)" width="10" height="10"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/a.png" width="10" height="10"/></svg>',
      '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="url(https://evil.example/a.svg#x)" width="10" height="10"/></svg>',
      "<svg><unclosed>",
      "<div>not an svg</div>",
    ];

    for (const bad of cases) {
      expect(() =>
        sanitizeArtSvg(bad, {
          slotKey: "header_scene",
          filePath: "assets/art/header-scene/light.svg",
          idPrefix: "art-test-",
        }),
      ).toThrow(ArtValidationError);
    }
  });
});
