import { invoke } from "@tauri-apps/api/core";
import changelogRaw from "../../CHANGELOG.md?raw";
import { isTauriRuntime } from "../services/backend";

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "1.0.300";
export const APP_REPO: string =
  typeof __APP_REPO__ !== "undefined" ? __APP_REPO__ : "joyalsiby/FlowLedger";
export const GITHUB_RELEASES_URL = `https://github.com/${APP_REPO}/releases`;

const LAST_SEEN_VERSION_KEY = "flowledger_last_seen_version_v1";
const UPDATE_CHECK_CACHE_KEY = "flowledger_update_check_cache_v1";
const UPDATE_CHECK_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes for silent checks

export interface LocalReleaseEntry {
  version: string;
  date: string;
  title: string;
  bodyMarkdown: string;
}

export interface GithubReleaseAsset {
  name: string;
  downloadUrl: string;
  size: number;
}

export interface GithubReleaseInfo {
  tagName: string;
  version: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
  body: string;
  setupExeAsset: GithubReleaseAsset | null;
  msiAsset: GithubReleaseAsset | null;
  checksumAsset: GithubReleaseAsset | null;
  assets: GithubReleaseAsset[];
}

export interface UpdateCheckState {
  status: "idle" | "checking" | "up-to-date" | "update-available" | "offline";
  checkedAt: string | null;
  latestRelease: GithubReleaseInfo | null;
  errorMessage: string | null;
}

export interface UpdateDownloadProgress {
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  phase: "downloading" | "verifying" | "ready";
}

export interface UpdateInstallState {
  phase: "idle" | "downloading" | "verifying" | "ready" | "installing" | "error";
  version: string | null;
  assetName: string | null;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  installerPath: string | null;
  errorMessage: string | null;
}

export const INITIAL_UPDATE_INSTALL_STATE: UpdateInstallState = {
  phase: "idle",
  version: null,
  assetName: null,
  downloadedBytes: 0,
  totalBytes: 0,
  percent: 0,
  installerPath: null,
  errorMessage: null,
};

/**
 * Strips any local `file:///` links that may appear in CHANGELOG.md so notes
 * render cleanly inside the app and in GitHub Releases.
 */
function cleanChangelogMarkdown(md: string): string {
  return md
    .replace(/\[`([^`]+)`\]\(file:\/\/[^)]+\)/g, "`$1`")
    .replace(/\[([^\]]+)\]\(file:\/\/[^)]+\)/g, "$1")
    .trim();
}

/**
 * Parses `CHANGELOG.md` bundled at build time into structured release entries
 * (newest first). Works 100% offline.
 */
export function parseLocalChangelog(): LocalReleaseEntry[] {
  const lines = changelogRaw.split(/\r?\n/);
  const entries: LocalReleaseEntry[] = [];
  let current: {
    version: string;
    date: string;
    title: string;
    lines: string[];
  } | null = null;

  const headerRegex =
    /^##\s+\[?v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\]?\s*[—–-]\s*(\d{4}-\d{2}-\d{2})(?::\s*(.*))?$/;

  for (const line of lines) {
    const match = line.match(headerRegex);
    if (match) {
      if (current) {
        entries.push({
          version: current.version,
          date: current.date,
          title: current.title,
          bodyMarkdown: cleanChangelogMarkdown(current.lines.join("\n")),
        });
      }
      current = {
        version: match[1].trim(),
        date: match[2].trim(),
        title: (match[3] || `FlowLedger v${match[1].trim()}`).trim(),
        lines: [],
      };
      continue;
    }

    if (current) {
      if (/^---\s*$/.test(line)) {
        continue;
      }
      current.lines.push(line);
    }
  }

  if (current) {
    entries.push({
      version: current.version,
      date: current.date,
      title: current.title,
      bodyMarkdown: cleanChangelogMarkdown(current.lines.join("\n")),
    });
  }

  return entries;
}

export const LOCAL_RELEASES: LocalReleaseEntry[] = parseLocalChangelog();

/**
 * Compares two semantic version strings (e.g. "1.0.13" vs "1.0.12").
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, "")
      .split("-")[0]
      .split(".")
      .map((n) => parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function parseReleasePayload(data: Record<string, unknown>): GithubReleaseInfo {
  const rawAssets: GithubReleaseAsset[] = Array.isArray(data.assets)
    ? data.assets.map((a: Record<string, unknown>) => ({
        name: String(a.name || ""),
        downloadUrl: String(a.browser_download_url || a.downloadUrl || ""),
        size: Number(a.size || 0),
      }))
    : [];

  const setupExeAsset =
    rawAssets.find((a) => /\.exe$/i.test(a.name)) || null;
  const msiAsset = rawAssets.find((a) => /\.msi$/i.test(a.name)) || null;
  const checksumAsset =
    rawAssets.find((a) => /sha256/i.test(a.name)) || null;

  const tagName = String(data.tag_name || data.tagName || "");
  const version =
    tagName.replace(/^v/i, "").trim() ||
    String(data.version || "").trim() ||
    APP_VERSION;

  return {
    tagName: tagName || `v${version}`,
    version,
    name: String(data.name || `FlowLedger v${version}`),
    publishedAt: String(data.published_at || data.publishedAt || ""),
    htmlUrl: String(data.html_url || data.htmlUrl || GITHUB_RELEASES_URL),
    body: String(data.body || ""),
    setupExeAsset,
    msiAsset,
    checksumAsset,
    assets: rawAssets,
  };
}

function readCachedRelease(): GithubReleaseInfo | null {
  try {
    const raw = localStorage.getItem(UPDATE_CHECK_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      cachedAt?: number;
      release?: GithubReleaseInfo;
    };
    if (
      !parsed?.release ||
      typeof parsed.cachedAt !== "number" ||
      Date.now() - parsed.cachedAt > UPDATE_CHECK_CACHE_TTL_MS
    ) {
      return null;
    }
    return parsed.release;
  } catch {
    return null;
  }
}

function writeCachedRelease(release: GithubReleaseInfo): void {
  try {
    localStorage.setItem(
      UPDATE_CHECK_CACHE_KEY,
      JSON.stringify({ cachedAt: Date.now(), release })
    );
  } catch {
    // Ignore storage errors
  }
}

function formatGithubApiError(res: Response): string {
  if (res.status === 404) {
    return "No GitHub release published yet.";
  }
  const remaining = res.headers.get("x-ratelimit-remaining");
  if (res.status === 429 || (res.status === 403 && remaining === "0")) {
    const resetEpoch = Number(res.headers.get("x-ratelimit-reset") || 0);
    if (resetEpoch > 0) {
      const resetTime = new Date(resetEpoch * 1000).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
      return `GitHub API rate limit reached — resets at ${resetTime}. Open GitHub Releases directly to download.`;
    }
    return "GitHub API rate limit reached — try again later or open GitHub Releases directly.";
  }
  if (res.status === 403) {
    return "GitHub API rate limit reached (HTTP 403). Try again later or open GitHub Releases directly.";
  }
  return `GitHub API returned HTTP ${res.status}.`;
}

async function fetchFromGithubRestApi(
  repo: string
): Promise<GithubReleaseInfo> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/releases/latest`,
      {
        headers: {
          Accept: "application/vnd.github+json",
        },
        signal: controller.signal,
      }
    );
    if (!res.ok) {
      throw new Error(formatGithubApiError(res));
    }
    const data = (await res.json()) as Record<string, unknown>;
    return parseReleasePayload(data);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLatestGithubRelease(
  repo: string = APP_REPO,
  options?: { bypassCache?: boolean }
): Promise<GithubReleaseInfo> {
  if (!options?.bypassCache) {
    const cached = readCachedRelease();
    if (cached) return cached;
  }

  // 1. In Tauri desktop builds, check GitHub Release CDN (`latest.json`) & web redirect
  // first via Rust so update checks never hit the 60 req/hr `api.github.com` rate limit.
  if (isTauriRuntime() && repo === APP_REPO) {
    try {
      const rawJson = await invoke<string>("check_latest_github_release");
      const parsedObj = JSON.parse(rawJson) as Record<string, unknown>;
      const release = parseReleasePayload(parsedObj);

      // If we got full release metadata from `latest.json`, cache and return immediately
      // without touching `api.github.com` at all.
      if (release.body.trim().length > 0) {
        writeCachedRelease(release);
        return release;
      }

      // If an older release didn't ship `latest.json` yet, opportunistically enrich
      // release notes/sizes from REST API, silently falling back to the redirect result
      // if the REST API is rate-limited (HTTP 403).
      try {
        const enriched = await fetchFromGithubRestApi(repo);
        writeCachedRelease(enriched);
        return enriched;
      } catch {
        writeCachedRelease(release);
        return release;
      }
    } catch {
      // Fall through to REST API fallback below
    }
  }

  // 2. Browser / Vite dev fallback (with friendly rate-limit messaging & caching)
  const release = await fetchFromGithubRestApi(repo);
  writeCachedRelease(release);
  return release;
}

export async function openExternalUrl(url: string): Promise<void> {
  if (!/^https:\/\//i.test(url)) return;
  if (isTauriRuntime()) {
    try {
      await invoke("open_external_url", { url });
      return;
    } catch {
      // Fallback to browser window.open if command fails
    }
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function downloadAppUpdate(
  asset: GithubReleaseAsset,
  onProgress?: (progress: UpdateDownloadProgress) => void,
  checksumAsset?: GithubReleaseAsset | null
): Promise<string> {
  if (!isTauriRuntime()) {
    const a = document.createElement("a");
    a.href = asset.downloadUrl;
    a.download = asset.name;
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return "";
  }

  let unlisten: (() => void) | undefined;
  try {
    const { listen } = await import("@tauri-apps/api/event");
    unlisten = await listen<UpdateDownloadProgress>(
      "update-download-progress",
      (event) => {
        if (event.payload) {
          onProgress?.(event.payload);
        }
      }
    );

    const installerPath = await invoke<string>("download_app_update", {
      url: asset.downloadUrl,
      fileName: asset.name,
      expectedSize: asset.size || null,
      checksumUrl: checksumAsset?.downloadUrl || null,
    });
    return installerPath;
  } finally {
    unlisten?.();
  }
}

export async function installDownloadedUpdate(
  installerPath: string
): Promise<void> {
  if (!isTauriRuntime()) {
    throw new Error("In-app installation is available in the FlowLedger desktop app.");
  }
  await invoke("install_downloaded_update", { installerPath });
}

export function getLastSeenVersion(): string | null {
  try {
    return localStorage.getItem(LAST_SEEN_VERSION_KEY);
  } catch {
    return null;
  }
}

export function markCurrentVersionSeen(version: string = APP_VERSION): void {
  try {
    localStorage.setItem(LAST_SEEN_VERSION_KEY, version);
  } catch {
    // Ignore storage errors
  }
}
