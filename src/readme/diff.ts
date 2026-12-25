import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export interface HeadDiffReport {
  headImageSha: string | null;
  latestAssetsSha: string | null;
  headReadmeShaValid: boolean;
  imagesChanged: boolean;
  readmeChanged: boolean;
  changedImageFiles: string[];
}

export function extractCurrentImageSha(
  readmeText: string,
  owner: string,
  repo: string,
): string | null {
  const escapedOwner = owner.replace(/[.*+?^$()|[]\{}]/g, "\\$&");
  const escapedRepo = repo.replace(/[.*+?^$()|[]\{}]/g, "\\$&");
  const regex = new RegExp(
    `https://raw\\.githubusercontent\\.com/${escapedOwner}/${escapedRepo}/([0-9a-f]{7,40})/assets/generated/`,
    "i",
  );
  const match = readmeText.match(regex);
  return match?.[1] ?? null;
}

function runGit(repoRoot: string, args: string[]): { ok: boolean; stdout: string } {
  const proc = Bun.spawnSync(["git", ...args], {
    cwd: repoRoot,
    stdout: "pipe",
    stderr: "pipe",
  });
  return {
    ok: proc.exitCode === 0,
    stdout: new TextDecoder().decode(proc.stdout),
  };
}

function walkFiles(dir: string, baseDir: string): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      results.push(...walkFiles(full, baseDir));
    } else {
      results.push(relative(baseDir, full).replace(/\\/g, "/"));
    }
  }
  return results.sort();
}

function readHeadFile(repoRoot: string, relPath: string): string | null {
  const res = runGit(repoRoot, ["show", `HEAD:${relPath}`]);
  return res.ok ? res.stdout : null;
}

export function listGeneratedFilesAtCommit(repoRoot: string, commitSha: string): string[] | null {
  const res = runGit(repoRoot, [
    "-c",
    "core.quotepath=false",
    "ls-tree",
    "-r",
    "--name-only",
    "-z",
    commitSha,
    "assets/generated",
  ]);
  if (!res.ok) return null;
  return res.stdout
    .split("\0")
    .map((s) => s.trim())
    .filter(Boolean)
    .sort();
}

function listHeadGeneratedFiles(repoRoot: string): string[] {
  return listGeneratedFilesAtCommit(repoRoot, "HEAD") ?? [];
}

function getLatestAssetsCommitSha(repoRoot: string): string | null {
  const res = runGit(repoRoot, ["log", "-n", "1", "--format=%H", "--", "assets/generated"]);
  const sha = res.ok ? res.stdout.trim() : "";
  return /^[0-9a-f]{7,40}$/i.test(sha) ? sha : null;
}

function isAssetsTreeEqual(repoRoot: string, shaA: string, shaB: string): boolean {
  const treeA = runGit(repoRoot, ["rev-parse", "--verify", `${shaA}:assets/generated`]);
  const treeB = runGit(repoRoot, ["rev-parse", "--verify", `${shaB}:assets/generated`]);
  if (!treeA.ok || !treeB.ok) return false;
  return treeA.stdout.trim() === treeB.stdout.trim();
}

/**
 * Compares working tree assets/generated/** and README.md byte-for-byte against HEAD.
 * Ignores data/raw/fetch-meta.json timestamp-only changes (PRD 9.2 & AC-04).
 */
export function compareVisibleDiffWithHead(
  repoRoot: string,
  owner: string,
  repo: string,
): HeadDiffReport {
  const headReadme = readHeadFile(repoRoot, "README.md");
  const headImageSha = headReadme ? extractCurrentImageSha(headReadme, owner, repo) : null;
  const latestAssetsSha = getLatestAssetsCommitSha(repoRoot);
  const headReadmeShaValid = Boolean(
    headImageSha &&
      headReadme &&
      !headReadme.includes("__IMAGE_SHA__") &&
      isAssetsTreeEqual(repoRoot, headImageSha, "HEAD"),
  );

  const headImages = new Set(listHeadGeneratedFiles(repoRoot));
  const diskImages = new Set(walkFiles(join(repoRoot, "assets/generated"), repoRoot));
  const allImagePaths = new Set([...headImages, ...diskImages]);

  const changedImageFiles: string[] = [];
  for (const relPath of [...allImagePaths].sort()) {
    const inHead = headImages.has(relPath);
    const onDisk = diskImages.has(relPath);
    if (inHead !== onDisk) {
      changedImageFiles.push(relPath);
      continue;
    }
    const headBytes = readHeadFile(repoRoot, relPath);
    const diskBytes = readFileSync(join(repoRoot, relPath), "utf8");
    if (headBytes !== diskBytes) {
      changedImageFiles.push(relPath);
    }
  }

  const diskReadmePath = join(repoRoot, "README.md");
  const diskReadme = existsSync(diskReadmePath) ? readFileSync(diskReadmePath, "utf8") : null;
  const readmeChanged = headReadme !== diskReadme;

  return {
    headImageSha,
    latestAssetsSha,
    headReadmeShaValid,
    imagesChanged: changedImageFiles.length > 0,
    readmeChanged,
    changedImageFiles,
  };
}
