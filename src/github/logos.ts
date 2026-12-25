import { sanitizeArtSvg } from "../art/sanitize.ts";
import type { RawRepoLogo } from "../stats/types.ts";

const MAX_LOGO_BYTES = 80 * 1024;

export const DEFAULT_LOGO_CANDIDATES = [
  "assets/logo.svg",
  "docs/assets/logo.svg",
  "assets/icon.svg",
  "logo.svg",
  "docs/logo.svg",
  ".github/logo.svg",
  "assets/logo.png",
  "docs/assets/logo.png",
  "assets/icon.png",
  "logo.png",
  "docs/logo.png",
  ".github/logo.png",
  "assets/logo.webp",
  "docs/assets/logo.webp",
] as const;

function detectMediaType(
  path: string,
  contentType: string | null,
): RawRepoLogo["mediaType"] | null {
  const lowerPath = path.toLowerCase();
  const lowerCt = (contentType ?? "").toLowerCase();
  if (lowerPath.endsWith(".svg") || lowerCt.includes("image/svg+xml")) return "image/svg+xml";
  if (lowerPath.endsWith(".png") || lowerCt.includes("image/png")) return "image/png";
  if (lowerPath.endsWith(".jpg") || lowerPath.endsWith(".jpeg") || lowerCt.includes("image/jpeg")) {
    return "image/jpeg";
  }
  if (lowerPath.endsWith(".webp") || lowerCt.includes("image/webp")) return "image/webp";
  return null;
}

/**
 * Fetches and validates a project logo from a public GitHub repository's default branch.
 * Gracefully returns undefined if no valid logo is found (never fails the profile build).
 */
export async function fetchRepoLogo(
  owner: string,
  repo: string,
  defaultBranch: string,
  explicitPath?: string,
  fetchFn: typeof fetch = fetch,
): Promise<RawRepoLogo | undefined> {
  const candidates = explicitPath
    ? [explicitPath.replace(/^\/+/, "")]
    : [...DEFAULT_LOGO_CANDIDATES];

  for (const relPath of candidates) {
    const url = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(defaultBranch)}/${relPath}`;
    try {
      const res = await fetchFn(url, {
        headers: { "User-Agent": "straydragon-profile-readme-bot/1.0" },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;

      const mediaType = detectMediaType(relPath, res.headers.get("content-type"));
      if (!mediaType) continue;

      const buf = new Uint8Array(await res.arrayBuffer());
      if (buf.byteLength === 0 || buf.byteLength > MAX_LOGO_BYTES) continue;

      if (mediaType === "image/svg+xml") {
        const text = new TextDecoder("utf-8").decode(buf);
        // Validate through our strict SVG sanitizer before accepting
        sanitizeArtSvg(text, {
          slotKey: `logo-${repo}`,
          filePath: `${owner}/${repo}/${relPath}`,
          idPrefix: `logo-${repo.toLowerCase().replace(/[^a-z0-9-]/g, "-")}-`,
        });
        return { mediaType, data: text, sourcePath: relPath };
      }

      return {
        mediaType,
        data: Buffer.from(buf).toString("base64"),
        sourcePath: relPath,
      };
    } catch {
      // Try next candidate path
    }
  }

  return undefined;
}
