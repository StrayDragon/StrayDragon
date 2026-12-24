import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ArtValidationError, sanitizeArtSvg } from "../src/art/sanitize.ts";
import { resolveArtSlot } from "../src/art/slots.ts";
import { loadProfileConfig } from "../src/config/load.ts";
import { generateReadme, validateReadmeOutput } from "../src/readme/generate.ts";
import { FontRegistry } from "../src/render/fonts.ts";
import { renderAllBlocks } from "../src/render/index.ts";
import { computeContributionStats } from "../src/stats/ignore.ts";
import { computeRepositoryStats } from "../src/stats/repositories.ts";
import {
  makeBaselineContributionsFixture,
  makeFixtureProfile,
  makeFixtureRepositories,
} from "./fixtures.ts";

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

  test("placeholder-only art blocks auto-hide and restore with AC-09 isolation when single-theme art exists", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "art-autohide-test-"));
    const fonts = await FontRegistry.create("assets/fonts");
    try {
      const baseCfg = loadProfileConfig("data/profile.yml");
      const cfg = {
        ...baseCfg,
        art: {
          ...baseCfg.art,
          header_scene: { enabled: true },
          footer_landscape: { enabled: true },
          footer_mascot: { enabled: true },
          signature: { enabled: true },
        },
      };
      const profile = makeFixtureProfile();
      const contributionStats = computeContributionStats(
        makeBaselineContributionsFixture(),
        cfg.ignore,
      );
      const repoStats = computeRepositoryStats(makeFixtureRepositories(), cfg, "StrayDragon");
      const testSha = "0123456789abcdef0123456789abcdef01234567";

      // 1. Empty artRootDir -> header_scene, footer/visual, signature all auto-hidden
      const emptyRun = renderAllBlocks({
        config: cfg,
        profile,
        contributionStats,
        repoStats,
        fonts,
        artRootDir: tmp,
      });
      expect(emptyRun.artState.headerSceneEnabled).toBe(false);
      expect(emptyRun.artState.footerVisualEnabled).toBe(false);
      expect(emptyRun.artState.signatureEnabled).toBe(false);
      expect(
        emptyRun.assets.some(
          (a) =>
            a.relPath.startsWith("assets/generated/header-scene/") ||
            a.relPath.startsWith("assets/generated/footer/visual/") ||
            a.relPath.startsWith("assets/generated/footer/signature/"),
        ),
      ).toBe(false);

      const emptyReadme = generateReadme({
        owner: "StrayDragon",
        repo: "StrayDragon",
        imageSha: testSha,
        config: cfg,
        profile,
        contributionStats,
        repoStats,
        artState: emptyRun.artState,
      });
      validateReadmeOutput(emptyReadme, emptyRun.assets, "StrayDragon", "StrayDragon", testSha);
      expect(emptyReadme).not.toContain("assets/generated/header-scene/");
      expect(emptyReadme).not.toContain("assets/generated/footer/visual/");
      expect(emptyReadme).not.toContain("assets/generated/footer/signature/");

      // 2. Add ONLY light.svg to header-scene, footer-landscape, and signature
      const sceneSvg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 420"><rect id="hero-bg" width="1200" height="420" fill="#eef4fa"/></svg>';
      const landscapeSvg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 320"><rect id="land-bg" width="1200" height="320" fill="#f0f6fc"/></svg>';
      const sigSvg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 96"><path id="sig-stroke" d="M10 60 L200 40" stroke="#111" stroke-width="2" fill="none"/></svg>';

      mkdirSync(join(tmp, "header-scene"), { recursive: true });
      mkdirSync(join(tmp, "footer-landscape"), { recursive: true });
      mkdirSync(join(tmp, "signature"), { recursive: true });
      writeFileSync(join(tmp, "header-scene", "light.svg"), sceneSvg, "utf8");
      writeFileSync(join(tmp, "footer-landscape", "light.svg"), landscapeSvg, "utf8");
      writeFileSync(join(tmp, "signature", "light.svg"), sigSvg, "utf8");

      const partialRun = renderAllBlocks({
        config: cfg,
        profile,
        contributionStats,
        repoStats,
        fonts,
        artRootDir: tmp,
      });

      // Restored rendering for all three blocks
      expect(partialRun.artState.headerSceneEnabled).toBe(true);
      expect(partialRun.artState.headerScenePlaceholder).toEqual({ light: false, dark: true });
      expect(partialRun.artState.footerVisualEnabled).toBe(true);
      // footer_mascot is still missing in light, so light visual has placeholder for mascot; dark has placeholder for both
      expect(partialRun.artState.footerVisualPlaceholder).toEqual({ light: true, dark: true });
      expect(partialRun.artState.signatureEnabled).toBe(true);
      expect(partialRun.artState.signaturePlaceholder).toEqual({ light: false, dark: true });

      // AC-09: light uses real art; dark NEVER borrows light art and keeps same-theme placeholder
      const sceneLight = partialRun.assets.find(
        (a) => a.relPath === "assets/generated/header-scene/scene/light.svg",
      );
      const sceneDark = partialRun.assets.find(
        (a) => a.relPath === "assets/generated/header-scene/scene/dark.svg",
      );
      expect(sceneLight?.content).toContain('id="art-header-scene-light-wide-hero-bg"');
      expect(sceneDark?.content).not.toContain("hero-bg");
      expect(sceneDark?.content).toContain("stroke-dasharray");

      const footerLight = partialRun.assets.find(
        (a) => a.relPath === "assets/generated/footer/visual/light.svg",
      );
      const footerDark = partialRun.assets.find(
        (a) => a.relPath === "assets/generated/footer/visual/dark.svg",
      );
      expect(footerLight?.content).toContain('id="art-footer-landscape-light-wide-land-bg"');
      expect(footerDark?.content).not.toContain("land-bg");
      expect(footerDark?.content).toContain("stroke-dasharray");

      const sigLight = partialRun.assets.find(
        (a) => a.relPath === "assets/generated/footer/signature/light.svg",
      );
      const sigDark = partialRun.assets.find(
        (a) => a.relPath === "assets/generated/footer/signature/dark.svg",
      );
      expect(sigLight?.content).toContain('id="art-signature-light-wide-sig-stroke"');
      expect(sigDark?.content).not.toContain("sig-stroke");

      const partialReadme = generateReadme({
        owner: "StrayDragon",
        repo: "StrayDragon",
        imageSha: testSha,
        config: cfg,
        profile,
        contributionStats,
        repoStats,
        artState: partialRun.artState,
      });
      validateReadmeOutput(partialReadme, partialRun.assets, "StrayDragon", "StrayDragon", testSha);
      expect(partialReadme).toContain("assets/generated/header-scene/scene/light.svg");
      expect(partialReadme).toContain("assets/generated/footer/visual/light.svg");
      expect(partialReadme).toContain("assets/generated/footer/signature/light.svg");
    } finally {
      fonts.destroy();
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
