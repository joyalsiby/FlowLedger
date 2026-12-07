#!/usr/bin/env node
/**
 * Generates GitHub Release notes from `release/v<X.X.XXX>.md` (primary source)
 * with automatic fallback to `CHANGELOG.md`, stripping any local `file:///` links
 * and appending direct Windows installer download links + FlowLedger highlights.
 *
 * Usage:
 *   node scripts/generate-release-notes.mjs
 *   node scripts/generate-release-notes.mjs --version 1.0.100 --repo joyalsiby/FlowLedger --out release/builds/release_notes.md
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const args = process.argv.slice(2);

function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

const releaseMetaPath = path.join(root, "release", "version.json");
const releaseMeta = fs.existsSync(releaseMetaPath)
  ? JSON.parse(fs.readFileSync(releaseMetaPath, "utf8"))
  : null;
const pkg = JSON.parse(
  fs.readFileSync(path.join(root, "package.json"), "utf8")
);

const version = getArg("--version", releaseMeta?.version || pkg.version)
  .replace(/^v/i, "")
  .trim();
const repo = getArg(
  "--repo",
  process.env.GITHUB_REPOSITORY || "joyalsiby/FlowLedger"
);
const outPath = getArg("--out", "");

function cleanLinks(md) {
  return md
    .trim()
    .replace(/\[`([^`]+)`\]\(file:\/\/[^)]+\)/g, "`$1`")
    .replace(/\[([^\]]+)\]\(file:\/\/[^)]+\)/g, "$1");
}

function readCuratedReleaseFile(ver) {
  const candidate = path.join(root, "release", `v${ver}.md`);
  if (fs.existsSync(candidate)) {
    const text = cleanLinks(fs.readFileSync(candidate, "utf8"));
    if (text) return { text, source: `release/v${ver}.md` };
  }
  return null;
}

function readFromChangelog(ver) {
  const changelogRaw = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
  const lines = changelogRaw.split(/\r?\n/);
  const escapedVersion = ver.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const headerPattern = new RegExp(`^##\\s+\\[?v${escapedVersion}\\]?\\b`);

  let capturing = false;
  const sectionLines = [];

  for (const line of lines) {
    if (!capturing) {
      if (headerPattern.test(line)) {
        capturing = true;
      }
      continue;
    }
    if (/^##\s+/.test(line) || /^---\s*$/.test(line)) {
      break;
    }
    sectionLines.push(line);
  }

  const text = cleanLinks(sectionLines.join("\n"));
  return text ? { text, source: "CHANGELOG.md" } : null;
}

const extracted = readCuratedReleaseFile(version) || readFromChangelog(version);

const setupExe = `FlowLedger-v${version}-x64-setup.exe`;
const msiFile = `FlowLedger-v${version}-x64.msi`;
const checksumFile = `SHA256SUMS.txt`;
const baseDownloadUrl = `https://github.com/${repo}/releases/download/v${version}`;

const parts = [];

if (extracted) {
  parts.push(`### ✨ What's New in v${version}\n\n${extracted.text}`);
} else {
  parts.push(
    `### ✨ What's New in v${version}\n\n- Maintenance build and refinements for FlowLedger v${version}.`
  );
}

parts.push(
  `### 📦 Windows Desktop Downloads

- ⬇️ **[Download ${setupExe}](${baseDownloadUrl}/${setupExe})** *(Recommended — NSIS Installer, Windows 10/11 x64)*
- 📦 **[Download ${msiFile}](${baseDownloadUrl}/${msiFile})** *(Windows MSI Installer, x64)*
- 🔐 **[${checksumFile}](${baseDownloadUrl}/${checksumFile})** *(SHA-256 verification checksums)*
- 🔄 **In-Place Upgrade Ready:** Install directly over your existing FlowLedger version without losing transactions, budgets, or settings (your SQLite WAL vault in \`%APPDATA%\\ExpenseCalculator\\expenses.db\` or your custom storage folder stays untouched).`
);

parts.push(`---

### 🌟 Complete FlowLedger Highlights
- ⚡ **Keyboard-First Quick-Add & \`Ctrl+K\` Command Palette:** Evaluate inline math expressions (\`250 + 120 * 2\`), auto-fill \`Source → Category + Method\`, or press \`Ctrl+K\` to log expenses, switch periods, and settle cards.
- 💳 **Zero Double-Counting Credit Card & Pay Later Dues:** Purchases count on the day you spend; \`Bill Settlement\` and card refunds maintain a chronological running balance per card with 1-click **Settle**.
- 📊 **Rolling Analytics & Budget Pacing Diagnostics:** Switch across \`1D / 7D / 1M / 1Y / Lifetime / Custom\` rolling windows with trajectory charts, distribution rings, 7-day spending rhythm, and prorated budget health.
- 🗂️ **Power Ledger & Subscriptions:** Date-grouped rows, double-click & right-click single-cell editing, on-demand bulk selection with live sum, and recurring subscriptions (\`Auto-log\` or \`Remind & confirm\`).
- 🤖 **Built-In AI Agent Bridge (MCP + HTTP):** Connect **Antigravity**, **Claude Code**, or **Hermes** via stdio MCP or the Bearer-protected local HTTP API (\`127.0.0.1:7420\`) with audit timeline, 1-click Undo, and deletion confirmation guardrails.
- 💾 **Offline-First SQLite WAL + Cloud-Safe Mirrors:** 1.5s atomic JSON & UTF-8 BOM CSV mirrors, bulk CSV/XLSX import, and formatted CSV, Excel, A4 PDF, and JSON backup exports.
- 📰 **In-App Release Notes & Update Checker:** Browse version history offline or check GitHub Releases directly from **Settings → About & Updates** or the \`Ctrl+K\` Command Palette.

---
**Designed & Built by [Joyal Siby](https://joyalsiby.com)** · [GitHub (@joyalsiby)](https://github.com/joyalsiby) · [Release Notes (${extracted ? extracted.source : "CHANGELOG.md"})](https://github.com/${repo}/blob/main/${extracted ? extracted.source : "CHANGELOG.md"}) · [Full Changelog](https://github.com/${repo}/blob/main/CHANGELOG.md)`);

const output = parts.join("\n\n") + "\n";

if (outPath) {
  const fullOut = path.resolve(root, outPath);
  fs.mkdirSync(path.dirname(fullOut), { recursive: true });
  fs.writeFileSync(fullOut, output, "utf8");
  console.log(
    `Generated release notes for v${version} (${extracted ? extracted.source : "default"}) -> ${outPath}`
  );
} else {
  process.stdout.write(output);
}
