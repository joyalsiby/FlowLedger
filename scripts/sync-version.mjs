#!/usr/bin/env node
/**
 * Syncs FlowLedger's semantic version across:
 *   - package.json
 *   - src-tauri/tauri.conf.json
 *   - src-tauri/Cargo.toml
 *
 * Usage:
 *   node scripts/sync-version.mjs 1.0.14
 *   node scripts/sync-version.mjs --check
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const pkgPath = path.join(root, "package.json");
const pkgLockPath = path.join(root, "package-lock.json");
const tauriConfPath = path.join(root, "src-tauri", "tauri.conf.json");
const cargoTomlPath = path.join(root, "src-tauri", "Cargo.toml");

const arg = process.argv[2];

function readVersions() {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, "utf8"));
  const cargoRaw = fs.readFileSync(cargoTomlPath, "utf8");
  const cargoMatch = cargoRaw.match(/^version\s*=\s*"([^"]+)"/m);
  return {
    pkg: pkg.version,
    tauri: tauriConf.version,
    cargo: cargoMatch ? cargoMatch[1] : null,
  };
}

if (!arg || arg === "--check") {
  const v = readVersions();
  const ok = v.pkg === v.tauri && v.pkg === v.cargo;
  console.log(
    `Version check: package.json=${v.pkg}, tauri.conf.json=${v.tauri}, Cargo.toml=${v.cargo}`
  );
  if (!ok) {
    console.error(
      "ERROR: Version mismatch detected. Run `npm run version:sync -- <version>` to align all manifests."
    );
    process.exit(1);
  }
  console.log(`All manifests synchronized at v${v.pkg}`);
  process.exit(0);
}

const nextVersion = arg.replace(/^v/i, "").trim();
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(nextVersion)) {
  console.error(`Invalid semver version: "${arg}". Expected format like 1.0.14`);
  process.exit(1);
}

// 1. package.json
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
pkg.version = nextVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");

// 1b. package-lock.json (keep root version in sync for `npm ci`)
if (fs.existsSync(pkgLockPath)) {
  const pkgLock = JSON.parse(fs.readFileSync(pkgLockPath, "utf8"));
  pkgLock.version = nextVersion;
  if (pkgLock.packages && pkgLock.packages[""]) {
    pkgLock.packages[""].version = nextVersion;
  }
  fs.writeFileSync(pkgLockPath, JSON.stringify(pkgLock, null, 2) + "\n", "utf8");
}

// 2. src-tauri/tauri.conf.json
const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, "utf8"));
tauriConf.version = nextVersion;
fs.writeFileSync(tauriConfPath, JSON.stringify(tauriConf, null, 2) + "\n", "utf8");

// 3. src-tauri/Cargo.toml
const cargoRaw = fs.readFileSync(cargoTomlPath, "utf8");
const updatedCargo = cargoRaw.replace(
  /^(version\s*=\s*")[^"]+(")/m,
  `$1${nextVersion}$2`
);
fs.writeFileSync(cargoTomlPath, updatedCargo, "utf8");

console.log(`Synchronized FlowLedger manifests to v${nextVersion}`);
