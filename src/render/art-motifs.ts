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
  pandaWhite: string;
  pandaShade: string;
  pandaInk: string;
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
    pandaWhite: "#f7f9fc",
    pandaShade: "#dce4f2",
    pandaInk: "#263144",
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
    pandaWhite: "#e4eaf5",
    pandaShade: "#bac6dc",
    pandaInk: "#131c2e",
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

const HEADER_BIRD_STYLE =
  "@keyframes birdEnter{from{opacity:0;transform:translate(16px,8px)}to{opacity:1;transform:translate(0,0)}}" +
  "@keyframes birdFlap{0%,82%,86%,100%{transform:rotate(0deg) scaleY(1)}83%{transform:rotate(-11deg) scaleY(.86)}84%{transform:rotate(2deg) scaleY(1)}85%{transform:rotate(-9deg) scaleY(.88)}}" +
  ".bird-enter{animation:birdEnter .9s ease-out .12s both}" +
  ".bird-wing{transform-box:fill-box;transform-origin:68% 92%;animation:birdFlap 9s ease-in-out infinite}";

const PANDA_STYLE =
  "@keyframes bubblePop{from{opacity:0;transform:translateY(3px) scale(.82)}to{opacity:1;transform:translateY(0) scale(1)}}" +
  "@keyframes bambooSway{0%,100%{transform:rotate(0deg)}45%{transform:rotate(1.6deg)}75%{transform:rotate(-.8deg)}}" +
  "@keyframes pandaBlink{0%,88%,90.5%,100%{transform:scaleY(1)}89.25%{transform:scaleY(.12)}}" +
  "@keyframes pandaEar{0%,62%,65%,100%{transform:rotate(0deg)}63%{transform:rotate(-8deg)}64%{transform:rotate(2deg)}}" +
  ".panda-bub-1{transform-box:fill-box;transform-origin:center;animation:bubblePop .45s ease-out .35s both}" +
  ".panda-bub-2{transform-box:fill-box;transform-origin:center;animation:bubblePop .45s ease-out .55s both}" +
  ".panda-bub-3{transform-box:fill-box;transform-origin:center;animation:bubblePop .55s ease-out .75s both}" +
  ".panda-bamboo{transform-box:fill-box;transform-origin:60% 100%;animation:bambooSway 6.8s ease-in-out infinite}" +
  ".panda-eye{transform-box:fill-box;transform-origin:center;animation:pandaBlink 8s ease-in-out infinite}" +
  ".panda-ear-l{transform-box:fill-box;transform-origin:75% 95%;animation:pandaEar 11s ease-in-out infinite}";

const ELK_STYLE =
  "@keyframes elkBlink{0%,74%,76.3%,100%{transform:scaleY(1)}75.15%{transform:scaleY(.1)}}" +
  "@keyframes elkMeteor{0%,79.9%{opacity:0;stroke-dashoffset:32}80.6%{opacity:.85;stroke-dashoffset:12}83.2%{opacity:.75;stroke-dashoffset:-72}84.3%,100%{opacity:0;stroke-dashoffset:-104}}" +
  ".elk-eye{transform-box:fill-box;transform-origin:center;animation:elkBlink 9.5s ease-in-out infinite}" +
  ".elk-meteor{stroke-dasharray:28 104;stroke-dashoffset:32;opacity:0;animation:elkMeteor 14s ease-out infinite}" +
  "@media(prefers-reduced-motion:reduce){.elk-meteor{opacity:0!important}}";

const OWL_STYLE =
  "@keyframes owlBlink{0%,68%,71.8%,100%{transform:scaleY(1)}69.9%{transform:scaleY(.08)}}" +
  "@keyframes owlTilt{0%,78%,91%,100%{transform:rotate(0deg)}81%,88%{transform:rotate(5deg)}}" +
  ".owl-eye{transform-box:fill-box;transform-origin:center;animation:owlBlink 7.5s ease-in-out infinite}" +
  ".owl-head{transform-box:fill-box;transform-origin:50% 100%;animation:owlTilt 12s ease-in-out infinite}";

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
    doc.addStyle(PANDA_STYLE);
    // Origami Little Panda + Bamboo Stalk + Floating Tech Spark on Mossy Leaf Pad
    doc.add(`<g transform="translate(${r2(tx)},${r2(ty)})">`);
    // Soft water reflection below wave (y > 52)
    doc.add(
      `<g opacity="0.15" transform="translate(0,104) scale(1,-0.34)">` +
        `<polygon points="38,52 58,28 78,52" fill="${c.botMid}"/>` +
        `<polygon points="18,52 26,30 34,52" fill="${c.leafMid}"/>` +
        `</g>`,
    );
    // Floating leaf pads resting on wave
    doc.add(
      `<path d="M 10 53 Q 42 47 76 53 Q 44 58 10 53 Z" fill="${c.leafDark}" opacity="0.86"/>`,
    );
    doc.add(`<path d="M 68 52 Q 89 47 108 52 Q 89 56 68 52 Z" fill="${c.leafMid}" opacity="0.8"/>`);
    // Origami Bamboo stalk & leaves on the left (gentle root-anchored breeze sway)
    doc.add(`<g class="panda-bamboo">`);
    doc.add(
      `<path d="M 24 51 L 23 36 L 21 20 L 20 12" stroke="${c.leafDark}" stroke-width="2.1" stroke-linecap="round" fill="none"/>`,
    );
    doc.add(
      `<line x1="19.5" y1="36" x2="25.5" y2="36" stroke="${c.leafLight}" stroke-width="1.2"/>`,
    );
    doc.add(
      `<line x1="18.5" y1="22" x2="23.5" y2="22" stroke="${c.leafLight}" stroke-width="1.2"/>`,
    );
    doc.add(`<polygon points="21,21 9,16 14,25 22,26" fill="${c.leafLight}"/>`);
    doc.add(`<polygon points="21,21 22,26 14,25" fill="${c.leafMid}"/>`);
    doc.add(`<polygon points="23,34 34,26 32,35 24,37" fill="${c.leafLight}"/>`);
    doc.add(`<polygon points="23,34 32,35 24,37" fill="${c.leafMid}"/>`);
    doc.add(`</g>`);
    // Faceted Origami Little Panda sitting calmly
    // Dark lower paws
    doc.add(`<polygon points="43,51 47,44 54,47 52,52" fill="${c.pandaInk}"/>`);
    doc.add(`<polygon points="75,51 71,44 64,47 66,52" fill="${c.pandaInk}"/>`);
    // Chubby faceted white belly
    doc.add(
      `<polygon points="47,50 49,36 69,36 71,50" fill="${c.pandaWhite}" stroke="${c.botDark}" stroke-width="0.6"/>`,
    );
    doc.add(`<polygon points="59,36 69,36 71,50 59,50" fill="${c.pandaShade}" opacity="0.65"/>`);
    // Iconic dark panda shoulder saddle & folded arms
    doc.add(`<polygon points="45,42 48,34 70,34 73,42 66,43 59,39 52,43" fill="${c.pandaInk}"/>`);
    // Tiny bamboo sprig held by panda's left paw
    doc.add(
      `<line x1="47" y1="42" x2="39" y2="33" stroke="${c.leafDark}" stroke-width="1.3" stroke-linecap="round"/>`,
    );
    doc.add(`<polygon points="40,34 33,31 36,37 41,37" fill="${c.leafLight}"/>`);
    // Panda ears (distinctive dark rounded-hex facets; left ear twitches lightly every 11s)
    doc.add(`<polygon class="panda-ear-l" points="44,21 45,14 52,15 53,21" fill="${c.pandaInk}"/>`);
    doc.add(`<polygon points="65,21 66,15 73,14 74,21" fill="${c.pandaInk}"/>`);
    // Faceted white panda head
    doc.add(
      `<polygon points="45,26 51,18 67,18 73,26 69,35 49,35" fill="${c.pandaWhite}" stroke="${c.botDark}" stroke-width="0.6"/>`,
    );
    doc.add(
      `<polygon points="59,18 67,18 73,26 69,35 59,35" fill="${c.pandaShade}" opacity="0.5"/>`,
    );
    // Iconic tilted dark eye patches + bright eyes (natural blink every 8s)
    doc.add(`<polygon points="49,25 54,22.5 57,26.5 52.5,29" fill="${c.pandaInk}"/>`);
    doc.add(`<polygon points="69,25 64,22.5 61,26.5 65.5,29" fill="${c.pandaInk}"/>`);
    doc.add(`<circle class="panda-eye" cx="53.8" cy="25.6" r="1.15" fill="${c.pandaWhite}"/>`);
    doc.add(`<circle class="panda-eye" cx="64.2" cy="25.6" r="1.15" fill="${c.pandaWhite}"/>`);
    // Cute nose & gentle cheeks
    doc.add(`<polygon points="57.2,28.8 60.8,28.8 59,31" fill="${c.pandaInk}"/>`);
    doc.add(`<circle cx="50.5" cy="30.8" r="1.8" fill="${c.foxLight}" opacity="0.45"/>`);
    doc.add(`<circle cx="67.5" cy="30.8" r="1.8" fill="${c.foxLight}" opacity="0.45"/>`);
    // Cute origami daydream thought bubble on upper right (staggered entrance + gentle float)
    doc.add(`<g class="art-float">`);
    doc.add(
      `<circle class="panda-bub-1" cx="78.5" cy="27.5" r="1.7" fill="${c.pandaWhite}" stroke="${c.botDark}" stroke-width="0.9"/>`,
    );
    doc.add(
      `<circle class="panda-bub-2" cx="83" cy="23.5" r="2.5" fill="${c.pandaWhite}" stroke="${c.botDark}" stroke-width="0.9"/>`,
    );
    doc.add(`<g class="panda-bub-3">`);
    doc.add(
      `<polygon points="85,17 90,11 99,10 106,15 104,22 90,23" fill="${c.pandaWhite}" stroke="${c.botDark}" stroke-width="1"/>`,
    );
    doc.add(
      `<polygon points="96,10.5 106,15 104,22 95,22.5" fill="${c.pandaShade}" opacity="0.45"/>`,
    );
    // Tiny dreaming bamboo leaf + warm peach star inside cloud
    doc.add(`<polygon points="92,19 94.5,13.5 97.5,18.5 94.5,20" fill="${c.leafLight}"/>`);
    doc.add(
      `<polygon class="art-pulse" points="100.5,14.5 102,16.8 100.5,19 99,16.8" fill="${c.foxMid}"/>`,
    );
    doc.add(`</g>`);
    doc.add(`</g>`);
    doc.add(`</g>`);
    return;
  }

  if (sectionKey === "more_projects") {
    doc.addStyle(ELK_STYLE);
    // Origami Little Elk / Deer (麋鹿 - playful pun on "迷路的龙") + Floating Tech Orb
    doc.add(`<g transform="translate(${r2(tx)},${r2(ty)})">`);
    // Soft water reflection
    doc.add(
      `<g opacity="0.16" transform="translate(0,104) scale(1,-0.34)">` +
        `<polygon points="28,52 54,26 78,52" fill="${c.foxMid}"/>` +
        `</g>`,
    );
    // Botanical moss & leaves along wave
    doc.add(
      `<path d="M 12 53 Q 50 47 96 53 Q 54 57 12 53 Z" fill="${c.leafDark}" opacity="0.84"/>`,
    );
    doc.add(`<polygon points="18,51 11,39 23,44 25,51" fill="${c.leafLight}"/>`);
    doc.add(`<polygon points="90,51 99,40 95,51" fill="${c.leafMid}"/>`);
    // Faceted Origami Little Elk (麋鹿) resting gracefully
    // Upturned little deer tail
    doc.add(`<polygon points="70,41 79,36 77,43 72,45" fill="${c.foxCream}"/>`);
    doc.add(`<polygon points="70,41 79,36 74,41" fill="${c.foxMid}"/>`);
    // Deer body & folded legs
    doc.add(`<polygon points="36,50 46,35 71,37 74,50" fill="${c.foxLight}"/>`);
    doc.add(`<polygon points="46,35 71,37 74,50 56,50" fill="${c.foxMid}"/>`);
    // Warm cream chest & spotted back accent
    doc.add(`<polygon points="36,50 43,38 51,50" fill="${c.foxCream}"/>`);
    doc.add(`<polygon points="56,41 59,39 61,41 58,43" fill="${c.foxCream}" opacity="0.78"/>`);
    doc.add(
      `<polygon points="63,43 65.5,41.5 67,43.5 64.5,45" fill="${c.foxCream}" opacity="0.7"/>`,
    );
    // Graceful upright neck
    doc.add(`<polygon points="37,43 40,26 49,28 47,42" fill="${c.foxLight}"/>`);
    doc.add(`<polygon points="44,27 49,28 47,42 43,39" fill="${c.foxMid}"/>`);
    // Branching Origami Elk Antlers (sweeping above crown)
    doc.add(
      `<path d="M 41 22 L 38 12 L 33 8 M 38 14 L 42 10" stroke="${c.foxDark}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    );
    doc.add(
      `<path d="M 46 22 L 51 11 L 57 8 M 50 15 L 55 14 M 51 11 L 48 6" stroke="${c.foxDark}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    );
    // Tiny guiding star spark nestled in antlers ("迷路" compass star)
    doc.add(
      `<polygon class="art-pulse" points="45,10 46.8,12.8 45,15.6 43.2,12.8" fill="${c.accentGlow}"/>`,
    );
    // Pointed deer ears
    doc.add(`<polygon points="45,23 53,19 50,26" fill="${c.foxMid}"/>`);
    doc.add(`<polygon points="37,23 32,19 36,26" fill="${c.foxDark}"/>`);
    // Faceted deer head facing left
    doc.add(`<polygon points="25,28 36,22 46,23 44,31 32,32" fill="${c.foxLight}"/>`);
    doc.add(`<polygon points="36,22 46,23 44,31 37,29" fill="${c.foxMid}" opacity="0.7"/>`);
    // Cream muzzle & dark nose tip + calm bright eye (blinks gently every 9.5s)
    doc.add(`<polygon points="25,28 31,26 32,32 26,30.5" fill="${c.foxCream}"/>`);
    doc.add(`<circle cx="25.5" cy="28.6" r="1.45" fill="${c.botVisor}"/>`);
    doc.add(`<g class="elk-eye">`);
    doc.add(`<circle cx="36.2" cy="26.4" r="1.5" fill="${c.botVisor}"/>`);
    doc.add(`<circle cx="35.8" cy="26" r="0.55" fill="${c.foxCream}"/>`);
    doc.add(`</g>`);
    // Delicate shooting star streaking across upper-right sky every 14s
    doc.add(
      `<path class="elk-meteor" pathLength="100" d="M 111 4 L 93 13" stroke="${c.wave}" stroke-width="1.15" stroke-linecap="round" fill="none"/>`,
    );
    // Floating geometric tech orb on upper right
    doc.add(`<g class="art-float">`);
    doc.add(
      `<ellipse cx="86" cy="20" rx="10.5" ry="3.8" transform="rotate(-14 86 20)" stroke="${c.wave}" stroke-width="1.1" stroke-opacity="0.7" fill="none"/>`,
    );
    doc.add(`<polygon points="86,13 92,19 86,25 80,19" fill="${c.botLight}"/>`);
    doc.add(`<polygon points="86,13 92,19 86,25" fill="${c.accentSoft}"/>`);
    doc.add(`<circle class="art-pulse" cx="86" cy="19" r="2.1" fill="${c.accentGlow}"/>`);
    doc.add(`</g>`);
    doc.add(`</g>`);
    return;
  }

  if (sectionKey === "recent_activity") {
    doc.addStyle(OWL_STYLE);
    // Cozy Round-Faceted Origami Little Owl perched on a mossy branch + crescent moon
    doc.add(`<g transform="translate(${r2(tx)},${r2(ty)})">`);
    // Soft water reflection below wave
    doc.add(
      `<g opacity="0.15" transform="translate(0,104) scale(1,-0.34)">` +
        `<polygon points="38,52 58,26 78,52" fill="${c.foxMid}"/>` +
        `</g>`,
    );
    // Mossy branch + origami leaves resting along wave
    doc.add(
      `<path d="M 12 52 Q 56 47 104 52" stroke="${c.leafDark}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`,
    );
    doc.add(`<polygon points="22,50 13,39 27,44 29,50" fill="${c.leafLight}"/>`);
    doc.add(`<polygon points="22,50 27,44 29,50" fill="${c.leafMid}"/>`);
    doc.add(`<polygon points="88,50 98,38 102,48 92,51" fill="${c.leafLight}"/>`);
    doc.add(`<polygon points="88,50 98,38 92,51" fill="${c.leafMid}"/>`);
    // Warm cozy round-faceted Little Owl (high contrast & adorable in both light & dark themes)
    // Plump oval-faceted body
    doc.add(`<polygon points="43,48 45,30 58,27 71,30 73,48 65,51 51,51" fill="${c.foxLight}"/>`);
    doc.add(`<polygon points="58,27 71,30 73,48 65,51 58,51" fill="${c.foxMid}" opacity="0.72"/>`);
    // Folded cozy origami wings hugging both sides
    doc.add(`<polygon points="41,45 45,32 51,38 48,49" fill="${c.foxDark}" opacity="0.88"/>`);
    doc.add(`<polygon points="75,45 71,32 65,38 68,49" fill="${c.foxDark}" opacity="0.92"/>`);
    // Soft cream belly with delicate feather chevron marks
    doc.add(`<polygon points="49,49 52,35 64,35 67,49 58,51" fill="${c.foxCream}"/>`);
    doc.add(
      `<path d="M 54 41 L 56 43 L 58 41 M 58 41 L 60 43 L 62 41 M 55.5 45.5 L 58 47.5 L 60.5 45.5" stroke="${c.foxMid}" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    );
    // Tiny cute golden feet gripping the branch
    doc.add(`<polygon points="52,50 54,52.8 56,50" fill="${c.foxMid}"/>`);
    doc.add(`<polygon points="60,50 62,52.8 64,50" fill="${c.foxMid}"/>`);
    // Owl head group (curious 5deg head tilt every 12s, pivoted at neck)
    doc.add(`<g class="owl-head">`);
    // Cute tilted origami ear tufts
    doc.add(`<polygon points="45,25 41,16 51,21" fill="${c.foxDark}"/>`);
    doc.add(`<polygon points="71,25 75,16 65,21" fill="${c.foxDark}"/>`);
    // Wide, friendly faceted owl head
    doc.add(`<polygon points="44,27 50,19 66,19 72,27 68,35 48,35" fill="${c.foxLight}"/>`);
    doc.add(`<polygon points="58,19 66,19 72,27 68,35 58,35" fill="${c.foxMid}" opacity="0.55"/>`);
    // Iconic warm cream heart-shaped facial discs (super readable on dark #0d1117!)
    doc.add(`<circle cx="53" cy="27.2" r="5.3" fill="${c.foxCream}"/>`);
    doc.add(`<circle cx="63" cy="27.2" r="5.3" fill="${c.foxCream}"/>`);
    // Big expressive dark eyes with crisp white catchlights (lazy slow blink every 7.5s)
    doc.add(`<g class="owl-eye">`);
    doc.add(`<circle cx="53" cy="27.2" r="2.8" fill="${c.pandaInk}"/>`);
    doc.add(`<circle cx="52.1" cy="26.2" r="1.05" fill="${c.pandaWhite}"/>`);
    doc.add(`</g>`);
    doc.add(`<g class="owl-eye">`);
    doc.add(`<circle cx="63" cy="27.2" r="2.8" fill="${c.pandaInk}"/>`);
    doc.add(`<circle cx="62.1" cy="26.2" r="1.05" fill="${c.pandaWhite}"/>`);
    doc.add(`</g>`);
    // Cute golden diamond beak
    doc.add(`<polygon points="58,28.8 60.4,31.2 58,33.4 55.6,31.2" fill="${c.foxDark}"/>`);
    doc.add(`</g>`);
    // Gentle floating crescent moon & twinkling star above right (distinct night-owl motif)
    doc.add(`<g class="art-float">`);
    doc.add(
      `<path d="M 90 12 A 6.5 6.5 0 1 0 94 23 A 5.2 5.2 0 1 1 90 12 Z" fill="${c.accentGlow}" opacity="0.92"/>`,
    );
    doc.add(
      `<polygon class="art-pulse" points="98,13 99.6,15.5 98,18 96.4,15.5" fill="${c.foxLight}"/>`,
    );
    doc.add(`</g>`);
    doc.add(
      `<polygon class="art-pulse" points="31,21 32.8,23.8 31,26.6 29.2,23.8" fill="${c.accentGlow}"/>`,
    );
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
  doc.addStyle(HEADER_BIRD_STYLE);

  const tx = width - padX - 156;
  const ty = 28;

  doc.add(`<g transform="translate(${r2(tx)},${r2(ty)})" opacity="0.92">`);
  // Delicate orbital arc
  doc.add(
    `<path d="M 16 118 Q 78 134 140 104" stroke="${c.wave}" stroke-width="1.3" stroke-dasharray="3 5" stroke-opacity="0.55" fill="none"/>`,
  );
  // Floating origami crane / dragon-bird (gentle slide-in entrance + 9s double wing-flap egg)
  doc.add(`<g class="bird-enter">`);
  doc.add(`<g class="art-float">`);
  // Upper wing (pivoted at wing root)
  doc.add(`<g class="bird-wing">`);
  doc.add(`<polygon points="74,56 44,20 96,42" fill="${c.botLight}"/>`);
  doc.add(`<polygon points="74,56 96,42 84,58" fill="${c.botMid}"/>`);
  doc.add(`</g>`);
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
  doc.add(`</g>`);
  // Minimal botanical sprig anchored at bottom-right
  doc.add(
    `<path d="M 96 118 Q 108 100 124 88" stroke="${c.leafDark}" stroke-width="1.3" stroke-linecap="round" fill="none" opacity="0.75"/>`,
  );
  doc.add(`<polygon points="112,99 102,91 106,102" fill="${c.leafLight}" opacity="0.88"/>`);
  doc.add(`<polygon points="124,88 134,82 130,93" fill="${c.leafMid}" opacity="0.85"/>`);
  doc.add(`</g>`);
}
