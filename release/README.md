# FlowLedger Release Management (`X.X.XXX` Versioning)

This folder is the single source of truth for FlowLedger releases, version numbering, release notes, and locally built installer outputs.

---

## Folder Contents

| Path | Purpose |
| :--- | :--- |
| `release/version.json` | Single source of truth for the active `X.X.XXX` display version, Cargo/Tauri/npm SemVer, Git tag, and active release notes file. |
| `release/vX.X.XXX.md` | Curated release notes for each version. Used directly by GitHub Actions when creating or updating a GitHub Release (with automatic fallback to `CHANGELOG.md`). |
| `release/builds/` | Local staging folder for built Windows installers (`FlowLedger-vX.X.XXX-x64-setup.exe`, `FlowLedger-vX.X.XXX-x64.msi`, and `SHA256SUMS.txt`). Binary installers are git-ignored so the repo stays lightweight. |

---

## Importance-Based Versioning Scheme (`X.X.XXX`)

FlowLedger uses an importance-weighted **`MAJOR.MINOR.XXX`** version format where the last segment is always 3 digits (`000`–`999`), scaling up from **1s → 10s → 100s**, then the **2nd value (minor)**, and finally the **main version value (major)**:

| Tier | CLI Command | Increment | When to Use | Example |
| :--- | :--- | :---: | :--- | :--- |
| **1s** *(Patch)* | `npm run version:bump -- 1s` | `+0.0.001` | Bug fixes, typo/copy fixes, minor UI tweaks, dependency patches | `1.0.100` → `1.0.101` |
| **10s** *(Enhancement)* | `npm run version:bump -- 10s` | `+0.0.010` | Noticeable UX polish, workflow/chart refinements, medium improvements | `1.0.100` → `1.0.110` |
| **100s** *(Feature)* | `npm run version:bump -- 100s` | `+0.0.100` | New features, new views/modals, new integrations or subsystems | `1.0.100` → `1.0.200` |
| **2nd Value** *(Minor)* | `npm run version:bump -- minor` | `+0.1.000` | Major multi-feature milestone (resets last 3 digits to `000`) | `1.0.200` → `1.1.000` |
| **Main Value** *(Major)* | `npm run version:bump -- major` | `+1.0.000` | Breaking architectural overhaul / generational release (resets to `.0.000`) | `1.1.000` → `2.0.000` |

> **SemVer Compatibility Note:** Rust (`Cargo.toml`), Tauri (`tauri.conf.json`), WiX MSI, and npm require strict numeric SemVer without leading zeros (e.g., `1.0.14` instead of `1.0.014`). `scripts/sync-version.mjs` automatically preserves your exact `X.X.XXX` display version in `release/version.json`, the app UI, Git tags, installer filenames, and GitHub Releases while writing valid numeric SemVer into build manifests.

---

## How to Cut a New Release

1. **Bump the version by importance** (or set an explicit `X.X.XXX` version):
   ```powershell
   npm run version:bump -- 1s      # or 10s | 100s | minor | major
   # or set explicitly:
   npm run version:sync -- 1.0.110
   ```
2. **Add release notes** in `release/v<version>.md` (and record the matching entry in `CHANGELOG.md`).
3. **Preview the generated GitHub Release body:**
   ```powershell
   npm run release:notes
   ```
4. **Commit, push to `dev` and `main`, and push the tag** to trigger GitHub Actions:
   ```powershell
   git add -A
   git commit -m "Release v1.0.110"
   git branch -f dev main
   git tag -a v1.0.110 -m "FlowLedger v1.0.110"
   git push origin main dev v1.0.110
   ```
5. GitHub Actions (`.github/workflows/build-release.yml`) automatically builds the Windows x64 **NSIS `.exe`** and **WiX `.msi`** installers, computes `SHA256SUMS.txt`, and publishes the GitHub Release using your release notes.
