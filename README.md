<div align="center">

<a href="https://ownpenny.com/">
  <img src=".github/social-preview.png" width="100%" alt="OwnPenny — Offline Personal Cash-Flow & Credit Card Ledger for PC" />
</a>

<br /><br />

[![Download for Windows](https://img.shields.io/github/v/release/joyalsiby/OwnPenny?style=for-the-badge&logo=windows11&logoColor=white&label=Download%20Windows&color=10B981)](https://github.com/joyalsiby/OwnPenny/releases/latest)
&nbsp;
[![Visit Official Website](https://img.shields.io/badge/Website-ownpenny.com-181717?style=for-the-badge&logo=googlechrome&logoColor=white)](https://ownpenny.com/)
&nbsp;
[![User Handbook](https://img.shields.io/badge/Handbook-Read%20Docs-0EA5E9?style=for-the-badge&logo=bookstack&logoColor=white)](https://ownpenny.com/docs)

<br />

[![Downloads](https://img.shields.io/github/downloads/joyalsiby/OwnPenny/total?style=flat-square&logo=github&label=downloads&color=111111)](https://github.com/joyalsiby/OwnPenny/releases)
[![Platform](https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0078D4?style=flat-square&logo=windows11&logoColor=white)](https://ownpenny.com/download)
[![Storage](https://img.shields.io/badge/Storage-100%25%20Local%20SQLite%20WAL-10B981?style=flat-square&logo=sqlite&logoColor=white)](https://ownpenny.com/privacy)
[![Pricing](https://img.shields.io/badge/Model-Free%20%2B%20One--Time%20Pro-F59E0B?style=flat-square)](https://ownpenny.com/pricing)

[**Official Website**](https://ownpenny.com/) &nbsp;·&nbsp; [**Download Center**](https://ownpenny.com/download) &nbsp;·&nbsp; [**User Handbook**](https://ownpenny.com/docs) &nbsp;·&nbsp; [**Pricing**](https://ownpenny.com/pricing) &nbsp;·&nbsp; [**Changelog**](https://ownpenny.com/changelog) &nbsp;·&nbsp; [**Report an Issue**](https://github.com/joyalsiby/OwnPenny/issues)

</div>

---

> **Official Releases & Issue Tracker Hub**
>
> This public repository hosts compiled **OwnPenny** *(formerly FlowLedger)* Windows installers (`.exe`, `.msi`), `SHA256SUMS.txt` checksums, in-app update manifests (`latest.json`), and community bug reports / feature requests.
> Active application development and commercial releases are maintained privately, and all product documentation lives at **[ownpenny.com](https://ownpenny.com/)**.

---

## Download & Install

| Resource | Link |
| :--- | :--- |
| **Windows Installer (Recommended)** | Download the latest `OwnPenny-v*-x64-setup.exe` or `.msi` from the **[Download Center](https://ownpenny.com/download)** or **[GitHub Releases](https://github.com/joyalsiby/OwnPenny/releases/latest)**. |
| **SHA-256 Verification** | Every release includes a static manifest and `SHA256SUMS.txt` so you can verify downloads locally via PowerShell `Get-FileHash`. |
| **In-App Updates & Seamless Upgrade** | Already using OwnPenny (or FlowLedger `v1.0.511`)? Open **Settings → About & Updates** or press `Ctrl+K` → **Release Notes** to download, SHA-256 verify, and install updates in place without touching your local SQLite vault. |

---

## Why OwnPenny?

Most expense trackers force clunky double-entry accounting or double-count your spending the moment you pay off a credit card bill. **OwnPenny keeps a flat, honest ledger — fast to enter, completely offline, and always accurate.**

<table>
<tr>
<td align="center" width="33%">
<h3>⚡</h3>
<b>Log in seconds</b><br />
<sub>Evaluate inline math like <code>250 + 120 * 2</code>, press <code>Ctrl+K</code> to quick-log, and let <code>Source → Category</code> auto-fill the rest.</sub>
</td>
<td align="center" width="33%">
<h3>💳</h3>
<b>Zero double-counting</b><br />
<sub>Purchases count on the day you spend. <code>Bill Settlement</code> clears Credit Card &amp; Pay Later dues without recounting expenses.</sub>
</td>
<td align="center" width="33%">
<h3>🔒</h3>
<b>100% local SQLite vault</b><br />
<sub>Your ledger stays on your PC in bundled SQLite WAL with automatic atomic JSON &amp; UTF-8 CSV mirrors. Zero cloud lock-in.</sub>
</td>
</tr>
</table>

---

## Interface Preview

<table>
<tr>
<td width="50%" valign="top">
<a href="https://ownpenny.com/docs/dashboard-and-ledger"><img src="https://ownpenny.com/images/dashboard-overview.png" alt="OwnPenny Dashboard and Ledger (Dark Obsidian)" /></a>
<p align="center"><sub><b>Dashboard &amp; Ledger</b> — KPIs, Credit Card dues, inline-math Quick-Add &amp; zero-overflow adaptive ledger</sub></p>
</td>
<td width="50%" valign="top">
<a href="https://ownpenny.com/docs/analytics-and-budgets"><img src="https://ownpenny.com/images/analytics-budgets-view.png" alt="OwnPenny Analytics and Budgets" /></a>
<p align="center"><sub><b>Analytics &amp; Budgets</b> — Cash-Flow Health pacing, velocity KPIs, charts &amp; spending rhythm</sub></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="https://ownpenny.com/docs/ai-agents"><img src="https://ownpenny.com/images/ai-agents-view.png" alt="OwnPenny AI and Agents Bridge" /></a>
<p align="center"><sub><b>AI &amp; Agents Bridge (Pro)</b> — Local MCP &amp; Bearer-protected HTTP bridge with audit log and 1-click Undo</sub></p>
</td>
<td width="50%" valign="top">
<a href="https://ownpenny.com/docs/settings-and-shortcuts"><img src="https://ownpenny.com/images/theme-light-dashboard.png" alt="OwnPenny Alabaster Light Theme" /></a>
<p align="center"><sub><b>Dark Obsidian &amp; Alabaster Light</b> — Switch themes with Comfortable/Compact density &amp; 75%–150% UI Zoom</sub></p>
</td>
</tr>
</table>

---

## OwnPenny Free & OwnPenny Pro

- **OwnPenny Free:** Full offline daily ledger, inline math, `Ctrl+K` quick-log, Credit Card & Pay Later chronological dues with 1-click Settle, recurring subscriptions, core analytics & budgets, single-vault relocation, CSV export, and full Vault Folder / `.db` / `.json` backups.
- **OwnPenny Pro (One-Time Purchase):** Unlocks **Multi-Vault Workspaces**, **formatted Excel (`.xlsx`) & printable A4 PDF statements**, **Bulk Bank CSV/Excel Statement Importer**, and the **Built-in AI Agent Bridge (MCP + local HTTP API)** across up to 3 personal PCs, working 100% offline after one-time activation.

See full pricing, regional India PPP options, and the 14-day refund policy at **[ownpenny.com/pricing](https://ownpenny.com/pricing)**.

---

## Support, Bug Reports & Legal

- **Bug Reports & Feature Requests:** Open an issue in **[GitHub Issues](https://github.com/joyalsiby/OwnPenny/issues)** with your OwnPenny version (`Settings → About`) and steps to reproduce.
- **Direct Support & Licensing Help:** Email **[support@ownpenny.com](mailto:support@ownpenny.com)** or visit **[ownpenny.com/contact](https://ownpenny.com/contact)**.
- **Policies:** [Privacy Policy](https://ownpenny.com/privacy) · [Terms of Service](https://ownpenny.com/terms) · [14-Day Refund Policy](https://ownpenny.com/refund)

---

<div align="center">

### Made by [Joyal Siby](https://joyalsiby.com)

[![Website](https://img.shields.io/badge/ownpenny.com-10B981?style=for-the-badge&logo=googlechrome&logoColor=white)](https://ownpenny.com/)
[![Portfolio](https://img.shields.io/badge/joyalsiby.com-181717?style=for-the-badge&logo=github&logoColor=white)](https://joyalsiby.com)

</div>
