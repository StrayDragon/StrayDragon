import { r2, type SvgDocument } from "./svg.ts";
import type { Theme } from "./tokens.ts";

interface MotifColors {
  wave: string;
  leafLight: string;
  leafMid: string;
  leafDark: string;
  botLight: string;
  botMid: string;
  botDark: string;
  botVisor: string;
  accentGlow: string;
  accentSoft: string;
  foxLight: string;
  foxMid: string;
  foxDark: string;
  foxCream: string;
  mountainLight: string;
  mountainDark: string;
}

const MOTIF_PALETTES: Record<Theme, MotifColors> = {
  light: {
    wave: "#8aa8ec",
    leafLight: "#7ead94",
    leafMid: "#53826b",
    leafDark: "#3a614e",
    botLight: "#eef3fa",
    botMid: "#cedaf0",
    botDark: "#9eb4dc",
    botVisor: "#25344f",
    accentGlow: "#3f6fe0",
    accentSoft: "#b6caf7",
    foxLight: "#eab8a2",
    foxMid: "#d69278",
    foxDark: "#b56e56",
    foxCream: "#f6ece6",
    mountainLight: "#c8d7f4",
    mountainDark: "#8da6db",
  },
  dark: {
    wave: "#6489e0",
    leafLight: "#6eb394",
    leafMid: "#47856b",
    leafDark: "#2d5948",
    botLight: "#3b4d6e",
    botMid: "#2a3852",
    botDark: "#1c263b",
    botVisor: "#0d1424",
    accentGlow: "#7aa2ff",
    accentSoft: "#3a548f",
    foxLight: "#e3ab93",
    foxMid: "#c78066",
    foxDark: "#965842",
    foxCream: "#e6dcd6",
    mountainLight: "#32456b",
    mountainDark: "#22304d",
  },
};

const MOTIF_STYLE =
  "@keyframes artWaveDraw{from{stroke-dashoffset:1200}to{stroke-dashoffset:0}}" +
  "@keyframes artFloat{0%,100%{transform:translateY(0px)}50%{transform:translateY(-2.4px)}}" +
  "@keyframes artPulse{0%,100%{opacity:.45}50%{opacity:1}}" +
  ".art-wave{stroke-dasharray:1200;stroke-dashoffset:1200;animation:artWaveDraw 1.25s cubic-bezier(.22,1,.36,1) .1s forwards}" +
  ".art-float{animation:artFloat 4.8s ease-in-out infinite}" +
  ".art-pulse{animation:artPulse 2.8s ease-in-out infinite}";

/**
 * Builds a delicate sinusoidal quadratic Bezier wave from startX to endX.
 */
export function buildSineWavePath(
  startX: number,
  endX: number,
  baseY: number,
  amp = 3.2,
  halfWave = 14,
): string {
  if (endX <= startX + 8) return "";
  const parts: string[] = [`M ${r2(startX)} ${r2(baseY)}`];
  let x = startX;
  let dir = -1;
  let first = true;

  while (x < endX) {
    const nextX = Math.min(endX, x + halfWave);
    const segW = nextX - x;
    const midX = x + segW / 2;
    const ctrlY = baseY + dir * amp * (segW / halfWave);
    if (first) {
      parts.push(`Q ${r2(midX)} ${r2(ctrlY)} ${r2(nextX)} ${r2(baseY)}`);
      first = false;
    } else {
      parts.push(`T ${r2(nextX)} ${r2(baseY)}`);
    }
    x = nextX;
    dir = -dir;
  }

  return parts.join(" ");
}

/**
 * Draws a full-width editorial wave divider line across the middle of a section heading.
 */
export function drawEditorialWave(
  doc: SvgDocument,
  theme: Theme,
  startX: number,
  endX: number,
  waveY: number,
): void {
  const c = MOTIF_PALETTES[theme];
  doc.addStyle(MOTIF_STYLE);
  const wavePath = buildSineWavePath(startX, endX, waveY, 3.1, 14);
  if (wavePath) {
    doc.add(
      `<path class="art-wave" pathLength="1200" d="${wavePath}" stroke="${c.wave}" stroke-width="1.65" stroke-opacity="0.78" stroke-linecap="round" fill="none"/>`,
    );
  }
}

/**
 * Draws a nature + little animal + tech robot origami/geometric vignette perched on the wave.
 * Anchored so (anchorX, waveY) is the right edge on the wave baseline; vignette occupies ~112x64px.
 */
export function drawSectionArtMotif(
  doc: SvgDocument,
  sectionKey: string,
  theme: Theme,
  anchorX: number,
  waveY: number,
): void {
  const c = MOTIF_PALETTES[theme];
  doc.addStyle(MOTIF_STYLE);

  // Local coordinate space: origin (0, 0) = top-left of 116x66 vignette box; wave is at y = 52
  const tx = anchorX - 116;
  const ty = waveY - 52;

  if (sectionKey === "featured") {
    // Companion Origami Bot + Botanical Sprout on Mossy Leaf Pad
    doc.add(`<g transform="translate(${r2(tx)},${r2(ty)})">`);
    // Soft water reflection below wave (y > 52)
    doc.add(
      `<g opacity="0.16" transform="translate(0,104) scale(1,-0.34)">` +
        `<polygon points="36,52 54,28 74,52" fill="${c.botMid}"/>` +
        `<polygon points="18,52 28,34 38,52" fill="${c.leafMid}"/>` +
        `</g>`,
    );
    // Floating leaf pads resting on wave
    doc.add(
      `<path d="M 10 53 Q 36 47 64 53 Q 38 58 10 53 Z" fill="${c.leafDark}" opacity="0.88"/>`,
    );
    doc.add(
      `<path d="M 60 52 Q 86 46 108 52 Q 86 56 60 52 Z" fill="${c.leafMid}" opacity="0.82"/>`,
    );
    // Botanical origami sprout on the left
    doc.add(
      `<path d="M 28 51 Q 27 37 22 25" stroke="${c.leafDark}" stroke-width="1.5" stroke-linecap="round" fill="none"/>`,
    );
    doc.add(`<polygon points="22,25 11,19 16,31 24,33" fill="${c.leafLight}"/>`);
    doc.add(`<polygon points="22,25 24,33 16,31" fill="${c.leafMid}"/>`);
    doc.add(`<polygon points="26,38 37,30 34,40 27,42" fill="${c.leafLight}"/>`);
    // Cute faceted companion robot (gently floating)
    doc.add(`<g class="art-float">`);
    // Antenna + glowing diamond spark
    doc.add(
      `<line x1="60" y1="21" x2="60" y2="12" stroke="${c.botDark}" stroke-width="1.4" stroke-linecap="round"/>`,
    );
    doc.add(`<polygon class="art-pulse" points="60,6 64,11 60,15 56,11" fill="${c.accentGlow}"/>`);
    // Faceted robot torso
    doc.add(`<polygon points="46,50 49,38 71,38 74,50" fill="${c.botMid}"/>`);
    doc.add(`<polygon points="60,38 71,38 74,50 60,50" fill="${c.botDark}" opacity="0.55"/>`);
    // Glowing chest core dot
    doc.add(`<circle cx="60" cy="44" r="2.2" fill="${c.accentGlow}" opacity="0.85"/>`);
    // Faceted rounded-hex robot head
    doc.add(`<polygon points="44,27 50,20 70,20 76,27 73,37 47,37" fill="${c.botLight}"/>`);
    doc.add(`<polygon points="60,20 70,20 76,27 73,37 60,37" fill="${c.botMid}" opacity="0.65"/>`);
    // Ear pods
    doc.add(`<rect x="41" y="26" width="3.5" height="7" rx="1.6" fill="${c.botDark}"/>`);
    doc.add(`<rect x="75.5" y="26" width="3.5" height="7" rx="1.6" fill="${c.botDark}"/>`);
    // Visor + friendly glowing eyes
    doc.add(`<rect x="49" y="24" width="22" height="10" rx="4.5" fill="${c.botVisor}"/>`);
    doc.add(`<circle cx="55.5" cy="29" r="2.1" fill="${c.accentGlow}"/>`);
    doc.add(`<circle cx="64.5" cy="29" r="2.1" fill="${c.accentGlow}"/>`);
    doc.add(`</g>`);
    // Small geometric bud on the right
    doc.add(`<polygon points="90,51 94,39 98,51" fill="${c.foxLight}"/>`);
    doc.add(`<polygon points="94,39 98,51 95,51" fill="${c.foxMid}"/>`);
    doc.add(`</g>`);
    return;
  }

  if (sectionKey === "more_projects") {
    // Origami Little Fox + Floating Tech Orb among Botanical Leaves
    doc.add(`<g transform="translate(${r2(tx)},${r2(ty)})">`);
    // Soft water reflection
    doc.add(
      `<g opacity="0.16" transform="translate(0,104) scale(1,-0.34)">` +
        `<polygon points="30,52 56,28 84,52" fill="${c.foxMid}"/>` +
        `</g>`,
    );
    // Botanical moss & leaves along wave
    doc.add(
      `<path d="M 14 53 Q 48 47 92 53 Q 54 57 14 53 Z" fill="${c.leafDark}" opacity="0.84"/>`,
    );
    doc.add(`<polygon points="18,51 12,38 24,44 26,51" fill="${c.leafLight}"/>`);
    doc.add(`<polygon points="88,51 98,40 94,51" fill="${c.leafMid}"/>`);
    // Faceted Origami Little Fox curled calmly
    // Tail (sweeping right)
    doc.add(`<polygon points="68,50 86,39 94,45 84,52" fill="${c.foxMid}"/>`);
    doc.add(`<polygon points="86,39 94,45 89,47 84,42" fill="${c.foxCream}"/>`);
    // Fox body
    doc.add(`<polygon points="34,51 48,32 70,36 74,51" fill="${c.foxLight}"/>`);
    doc.add(`<polygon points="48,32 70,36 74,51 54,51" fill="${c.foxMid}"/>`);
    // Fox chest fluff
    doc.add(`<polygon points="38,51 45,39 54,51" fill="${c.foxCream}"/>`);
    // Fox ears
    doc.add(`<polygon points="38,29 36,16 45,25" fill="${c.foxDark}"/>`);
    doc.add(`<polygon points="49,25 56,16 55,29" fill="${c.foxMid}"/>`);
    // Fox faceted head
    doc.add(`<polygon points="35,29 46,23 56,29 51,38 39,38" fill="${c.foxLight}"/>`);
    doc.add(`<polygon points="46,23 56,29 51,38 46,35" fill="${c.foxMid}"/>`);
    // Cheeks + snout
    doc.add(`<polygon points="35,29 41,38 46,35" fill="${c.foxCream}"/>`);
    doc.add(`<polygon points="56,29 51,38 46,35" fill="${c.foxCream}"/>`);
    doc.add(`<circle cx="46" cy="36.5" r="1.4" fill="${c.botVisor}"/>`);
    // Tiny closed serene eyes
    doc.add(
      `<path d="M 40.5 31.5 Q 42.5 30 44 31.5" stroke="${c.botVisor}" stroke-width="1.2" stroke-linecap="round" fill="none"/>`,
    );
    doc.add(
      `<path d="M 48 31.5 Q 49.5 30 51.5 31.5" stroke="${c.botVisor}" stroke-width="1.2" stroke-linecap="round" fill="none"/>`,
    );
    // Floating geometric tech drone/orb above fox
    doc.add(`<g class="art-float">`);
    doc.add(
      `<ellipse cx="82" cy="18" rx="11" ry="4" transform="rotate(-14 82 18)" stroke="${c.wave}" stroke-width="1.1" stroke-opacity="0.7" fill="none"/>`,
    );
    doc.add(`<polygon points="82,11 88,17 82,23 76,17" fill="${c.botLight}"/>`);
    doc.add(`<polygon points="82,11 88,17 82,23" fill="${c.accentSoft}"/>`);
    doc.add(`<circle class="art-pulse" cx="82" cy="17" r="2.2" fill="${c.accentGlow}"/>`);
    doc.add(`</g>`);
    doc.add(`</g>`);
    return;
  }

  if (sectionKey === "recent_activity") {
    // Origami Little Owl perched on a botanical twig + floating holographic spark
    doc.add(`<g transform="translate(${r2(tx)},${r2(ty)})">`);
    // Soft water reflection below wave
    doc.add(
      `<g opacity="0.16" transform="translate(0,104) scale(1,-0.34)">` +
        `<polygon points="36,52 58,24 80,52" fill="${c.botMid}"/>` +
        `</g>`,
    );
    // Mossy branch + origami leaves resting along wave
    doc.add(
      `<path d="M 12 52 Q 56 47 104 52" stroke="${c.leafDark}" stroke-width="2.1" stroke-linecap="round" fill="none"/>`,
    );
    doc.add(`<polygon points="22,50 14,39 27,44 29,50" fill="${c.leafLight}"/>`);
    doc.add(`<polygon points="22,50 27,44 29,50" fill="${c.leafMid}"/>`);
    doc.add(`<polygon points="88,50 98,38 102,48 92,51" fill="${c.leafLight}"/>`);
    doc.add(`<polygon points="88,50 98,38 92,51" fill="${c.leafMid}"/>`);
    // Faceted Origami Little Owl perched calmly
    // Body & folded wing
    doc.add(`<polygon points="44,50 48,30 68,30 72,50" fill="${c.botLight}"/>`);
    doc.add(`<polygon points="58,30 68,30 72,50 58,50" fill="${c.botMid}" opacity="0.8"/>`);
    doc.add(`<polygon points="44,50 48,34 56,43 52,50" fill="${c.mountainDark}" opacity="0.55"/>`);
    doc.add(`<polygon points="72,50 68,34 60,43 64,50" fill="${c.mountainDark}" opacity="0.65"/>`);
    // Chest diamond plumage
    doc.add(`<polygon points="58,36 62,43 58,49 54,43" fill="${c.foxCream}" opacity="0.9"/>`);
    // Owl ear tufts
    doc.add(`<polygon points="47,26 44,17 53,23" fill="${c.botDark}"/>`);
    doc.add(`<polygon points="69,26 72,17 63,23" fill="${c.botDark}"/>`);
    // Faceted owl head
    doc.add(`<polygon points="46,28 52,21 64,21 70,28 66,35 50,35" fill="${c.botLight}"/>`);
    doc.add(`<polygon points="58,21 64,21 70,28 66,35 58,35" fill="${c.botMid}" opacity="0.6"/>`);
    // Expressive bright eyes + tiny warm beak
    doc.add(`<circle cx="53.5" cy="27.5" r="3.4" fill="${c.botVisor}"/>`);
    doc.add(`<circle cx="62.5" cy="27.5" r="3.4" fill="${c.botVisor}"/>`);
    doc.add(`<circle cx="53.5" cy="27.5" r="1.5" fill="${c.accentGlow}"/>`);
    doc.add(`<circle cx="62.5" cy="27.5" r="1.5" fill="${c.accentGlow}"/>`);
    doc.add(`<polygon points="58,29.5 60.2,32 58,34 55.8,32" fill="${c.foxMid}"/>`);
    // Floating geometric tech radar/spark above right
    doc.add(`<g class="art-float">`);
    doc.add(
      `<circle cx="86" cy="20" r="8.5" stroke="${c.wave}" stroke-width="1.1" stroke-dasharray="3 3" stroke-opacity="0.72" fill="none"/>`,
    );
    doc.add(`<polygon class="art-pulse" points="86,14 90,20 86,26 82,20" fill="${c.accentGlow}"/>`);
    doc.add(`</g>`);
    // Tiny secondary twinkle on left
    doc.add(`<polygon class="art-pulse" points="32,21 34,24 32,27 30,24" fill="${c.foxLight}"/>`);
    doc.add(`</g>`);
    return;
  }

  // Default / "year": Origami Little Sky-Dragon & Misty Mountain Peaks
  doc.add(`<g transform="translate(${r2(tx)},${r2(ty)})">`);
  // Layered low-poly misty mountains
  doc.add(`<polygon points="16,52 44,24 72,52" fill="${c.mountainLight}" opacity="0.72"/>`);
  doc.add(`<polygon points="44,24 72,52 54,52" fill="${c.mountainDark}" opacity="0.5"/>`);
  doc.add(`<polygon points="54,52 80,30 104,52" fill="${c.mountainLight}" opacity="0.82"/>`);
  doc.add(`<polygon points="80,30 104,52 88,52" fill="${c.mountainDark}" opacity="0.58"/>`);
  // Minimalist origami gliding little dragon
  doc.add(`<g class="art-float">`);
  doc.add(`<polygon points="36,24 52,18 66,22 50,28" fill="${c.accentGlow}" opacity="0.85"/>`);
  doc.add(`<polygon points="48,21 60,9 66,21" fill="${c.accentSoft}"/>`);
  doc.add(`<polygon points="66,22 76,18 72,25" fill="${c.foxLight}"/>`);
  doc.add(`</g>`);
  // Twinkling geometric stars
  doc.add(`<polygon class="art-pulse" points="28,16 30,19 28,22 26,19" fill="${c.accentGlow}"/>`);
  doc.add(`<polygon class="art-pulse" points="92,14 93.8,17 92,20 90.2,17" fill="${c.foxLight}"/>`);
  doc.add(`</g>`);
}

/**
 * Draws a subtle, airy origami bird + floating tech spark constellation on the right side
 * of the wide header so the hero feels crafted and alive without competing with typography.
 */
export function drawHeaderConstellation(
  doc: SvgDocument,
  theme: Theme,
  width: number,
  padX: number,
): void {
  const c = MOTIF_PALETTES[theme];
  doc.addStyle(MOTIF_STYLE);

  const tx = width - padX - 156;
  const ty = 28;

  doc.add(`<g transform="translate(${r2(tx)},${r2(ty)})" opacity="0.92">`);
  // Delicate orbital arc
  doc.add(
    `<path d="M 16 118 Q 78 134 140 104" stroke="${c.wave}" stroke-width="1.3" stroke-dasharray="3 5" stroke-opacity="0.55" fill="none"/>`,
  );
  // Floating origami crane / dragon-bird + botanical twig
  doc.add(`<g class="art-float">`);
  // Upper wing
  doc.add(`<polygon points="74,56 44,20 96,42" fill="${c.botLight}"/>`);
  doc.add(`<polygon points="74,56 96,42 84,58" fill="${c.botMid}"/>`);
  // Lower body
  doc.add(`<polygon points="48,66 74,56 112,50 86,74" fill="${c.accentSoft}"/>`);
  doc.add(`<polygon points="74,56 112,50 86,74" fill="${c.wave}" opacity="0.65"/>`);
  // Head + beak
  doc.add(`<polygon points="112,50 128,44 118,56" fill="${c.foxLight}"/>`);
  // Tail facet
  doc.add(`<polygon points="48,66 26,58 44,74" fill="${c.botDark}" opacity="0.7"/>`);
  // Tiny glowing tech core & trailing sparks
  doc.add(`<circle class="art-pulse" cx="106" cy="49" r="2.2" fill="${c.accentGlow}"/>`);
  doc.add(
    `<polygon class="art-pulse" points="134,30 137,34 134,38 131,34" fill="${c.accentGlow}"/>`,
  );
  doc.add(`<circle class="art-pulse" cx="22" cy="44" r="2" fill="${c.leafLight}"/>`);
  doc.add(`</g>`);
  // Minimal botanical sprig anchored at bottom-right
  doc.add(
    `<path d="M 96 118 Q 108 100 124 88" stroke="${c.leafDark}" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.75"/>`,
  );
  doc.add(`<polygon points="112,99 102,91 106,102" fill="${c.leafLight}" opacity="0.88"/>`);
  doc.add(`<polygon points="124,88 134,82 130,93" fill="${c.leafMid}" opacity="0.85"/>`);
  doc.add(`</g>`);
}
