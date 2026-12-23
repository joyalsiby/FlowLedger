#!/usr/bin/env node
/**
 * Importance-based `X.X.XXX` version manager & manifest synchronizer for FlowLedger.
 *
 * Single source of truth: `release/version.json`
 * Synchronized manifests:
 *   - release/version.json      (exact `X.X.XXX` display version + semver + tag)
 *   - package.json              (valid numeric SemVer for npm/Vite)
 *   - package-lock.json         (valid numeric SemVer for `npm ci`)
 *   - src-tauri/tauri.conf.json (valid numeric SemVer for Tauri/WiX/NSIS)
 *   - src-tauri/Cargo.toml      (valid numeric SemVer for Rust/Cargo)
 *
 * Importance tiers (from last 3 digits 1s -> 10s -> 100s -> 2nd value -> main value):
 *   1s    (+0.0.001) : bug fixes, typos, tiny tweaks
 *   10s   (+0.0.010) : medium polish, UX/workflow enhancements
 *   100s  (+0.0.100) : notable new features / subsystems
 *   minor (+0.1.000) : major multi-feature milestone (resets last 3 digits to 000)
 *   major (+1.0.000) : breaking overhaul / generational release (resets to .0.000)
 *
 * Usage:
 *   node scripts/sync-version.mjs --check
 *   node scripts/sync-version.mjs 1.0.100
 *   node scripts/sync-version.mjs --bump 1s | 10s | 100s | minor | major
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const releaseDir = path.join(root, "release");
const releaseVersionPath = path.join(releaseDir, "version.json");
const pkgPath = path.join(root, "package.json");
const pkgLockPath = path.join(root, "package-lock.json");
const tauriConfPath = path.join(root, "src-tauri", "tauri.conf.json");
const cargoTomlPath = path.join(root, "src-tauri", "Cargo.toml");
const cargoLockPath = path.join(root, "src-tauri", "Cargo.lock");

function parseDisplayVersion(raw) {
  const cleaned = String(raw || "")
    .replace(/^v/i, "")
    .trim();
  const match = cleaned.match(/^(\d+)\.(\d+)\.(\d{3})$/);
  if (!match) return null;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  return {
    major,
    minor,
    patch,
    display: `${major}.${minor}.${String(patch).padStart(3, "0")}`,
    semver: `${major}.${minor}.${patch}`,
  };
}

function readReleaseMeta() {
  if (!fs.existsSync(releaseVersionPath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(releaseVersionPath, "utf8"));
}

function readManifestVersions() {
  const releaseMeta = readReleaseMeta();
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, "utf8"));
  const cargoRaw = fs.readFileSync(cargoTomlPath, "utf8");
  const cargoMatch = cargoRaw.match(/^version\s*=\s*"([^"]+)"/m);
  let lockVer = null;
  if (fs.existsSync(pkgLockPath)) {
    const pkgLock = JSON.parse(fs.readFileSync(pkgLockPath, "utf8"));
    lockVer = pkgLock.version || null;
  }
  return {
    releaseVersion: releaseMeta?.version || null,
    releaseSemver: releaseMeta?.semver || null,
    pkg: pkg.version,
    pkgLock: lockVer,
    tauri: tauriConf.version,
    cargo: cargoMatch ? cargoMatch[1] : null,
  };
}

function computeBump(currentDisplay, tier) {
  const parsed = parseDisplayVersion(currentDisplay);
  if (!parsed) {
    throw new Error(
      `Current release/version.json version "${currentDisplay}" is not valid X.X.XXX format.`
    );
  }
  let { major, minor, patch } = parsed;
  const normalizedTier = String(tier || "").toLowerCase();

  switch (normalizedTier) {
    case "1":
    case "1s":
    case "patch":
    case "patch1":
      patch += 1;
      break;
    case "10":
    case "10s":
    case "patch10":
      patch += 10;
      break;
    case "100":
    case "100s":
    case "patch100":
      patch += 100;
      break;
    case "minor":
    case "2nd":
      minor += 1;
      patch = 0;
      break;
    case "major":
    case "main":
      major += 1;
      minor = 0;
      patch = 0;
      break;
    default:
      throw new Error(
        `Unknown bump tier "${tier}". Use one of: 1s, 10s, 100s, minor, major`
      );
  }

  if (patch >= 1000) {
    minor += Math.floor(patch / 1000);
    patch = patch % 1000;
  }

  return {
    major,
    minor,
    patch,
    display: `${major}.${minor}.${String(patch).padStart(3, "0")}`,
    semver: `${major}.${minor}.${patch}`,
    importance: normalizedTier,
  };
}

function writeAllManifests({ display, semver, importance }) {
  fs.mkdirSync(releaseDir, { recursive: true });
  const today = new Date().toISOString().slice(0, 10);
  const notesRelPath = `release/v${display}.md`;

  const existingMeta = readReleaseMeta() || {};
  const nextMeta = {
    version: display,
    semver,
    tag: `v${display}`,
    importance: importance || existingMeta.importance || "1s",
    releaseNotesFile: notesRelPath,
    updatedAt: today,
  };
  fs.writeFileSync(
    releaseVersionPath,
    JSON.stringify(nextMeta, null, 2) + "\n",
    "utf8"
  );

  // Scaffold per-version release notes file if missing
  const notesFullPath = path.join(root, notesRelPath);
  if (!fs.existsSync(notesFullPath)) {
    fs.writeFileSync(
      notesFullPath,
      `- Describe the key changes included in FlowLedger v${display}.\n`,
      "utf8"
    );
    console.log(`Created release notes template: ${notesRelPath}`);
  }

  // 1. package.json
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  pkg.version = semver;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");

  // 2. package-lock.json
  if (fs.existsSync(pkgLockPath)) {
    const pkgLock = JSON.parse(fs.readFileSync(pkgLockPath, "utf8"));
    pkgLock.version = semver;
    if (pkgLock.packages && pkgLock.packages[""]) {
      pkgLock.packages[""].version = semver;
    }
    fs.writeFileSync(
      pkgLockPath,
      JSON.stringify(pkgLock, null, 2) + "\n",
      "utf8"
    );
  }

  // 3. src-tauri/tauri.conf.json
  const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, "utf8"));
  tauriConf.version = semver;
  fs.writeFileSync(
    tauriConfPath,
    JSON.stringify(tauriConf, null, 2) + "\n",
    "utf8"
  );

  // 4. src-tauri/Cargo.toml
  const cargoRaw = fs.readFileSync(cargoTomlPath, "utf8");
  const updatedCargo = cargoRaw.replace(
    /^(version\s*=\s*")[^"]+(")/m,
    `$1${semver}$2`
  );
  fs.writeFileSync(cargoTomlPath, updatedCargo, "utf8");

  // 5. src-tauri/Cargo.lock (root flowledger package entry)
  if (fs.existsSync(cargoLockPath)) {
    const cargoLockRaw = fs.readFileSync(cargoLockPath, "utf8");
    const updatedCargoLock = cargoLockRaw.replace(
      /(name\s*=\s*"flowledger"\r?\nversion\s*=\s*")[^"]+(")/,
      `$1${semver}$2`
    );
    fs.writeFileSync(cargoLockPath, updatedCargoLock, "utf8");
  }

  console.log(
    `Synchronized FlowLedger to v${display} (manifests SemVer: ${semver})`
  );
}

const args = process.argv.slice(2);
const first = args[0];

if (!first || first === "--check") {
  const v = readManifestVersions();
  const parsed = parseDisplayVersion(v.releaseVersion);
  const ok =
    Boolean(parsed) &&
    v.releaseSemver === parsed.semver &&
    v.pkg === parsed.semver &&
    (!v.pkgLock || v.pkgLock === parsed.semver) &&
    v.tauri === parsed.semver &&
    v.cargo === parsed.semver;

  console.log(
    `Version check: release/version.json=${v.releaseVersion} (semver=${v.releaseSemver}), package.json=${v.pkg}, package-lock.json=${v.pkgLock}, tauri.conf.json=${v.tauri}, Cargo.toml=${v.cargo}`
  );
  if (!ok) {
    console.error(
      "ERROR: Version format (X.X.XXX) or manifest mismatch detected. Run `npm run version:sync -- <X.X.XXX>`."
    );
    process.exit(1);
  }
  console.log(`All manifests synchronized at v${parsed.display}`);
  process.exit(0);
}

if (first === "--bump") {
  const tier = args[1];
  if (!tier) {
    console.error(
      "Specify an importance tier: `npm run version:bump -- 1s|10s|100s|minor|major`"
    );
    process.exit(1);
  }
  const meta = readReleaseMeta();
  if (!meta?.version) {
    console.error("Missing release/version.json. Run `npm run version:sync -- 1.0.100` first.");
    process.exit(1);
  }
  const next = computeBump(meta.version, tier);
  writeAllManifests(next);
  process.exit(0);
}

const explicit = parseDisplayVersion(first);
if (!explicit) {
  console.error(
    `Invalid version "${first}". FlowLedger requires X.X.XXX format (3-digit last segment, e.g. 1.0.001, 1.0.100, 1.1.000).`
  );
  process.exit(1);
}
writeAllManifests({ ...explicit, importance: args[1] || undefined });
