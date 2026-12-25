[← AI & Agents](ai-agents.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Troubleshooting & FAQ →](troubleshooting-and-faq.md)

# Settings, Customization & Shortcuts

Configure where your data lives, manage custom cards and payment methods, personalize themes and UI zoom, install updates in-app, and master every keyboard shortcut.

---

## 1. Switching Your Storage Folder (Multi-Vault & Cloud Sync Ready)

![FlowLedger Settings — Storage Folder, Payment Instruments & Preferences](./images/settings-view.png)

By default, FlowLedger stores `expenses.db`, `expenses_mirror.json`, and `expenses_mirror.csv` in `%APPDATA%\FlowLedger`.

To point FlowLedger at another folder (for example, a **Google Drive / OneDrive / Proton Drive / Dropbox** folder, an existing vault, or an empty folder for a demo):

1. Open **Settings → Storage Folder**.
2. Click **Browse** to pick a folder using the native Windows 11 folder picker — or paste a path directly (quotes from Explorer's *"Copy as path"* are stripped automatically).
3. Click **Apply**.

What happens safely under the hood (**non-destructive switching — never migrates or overwrites**):
- FlowLedger flushes WAL checkpoints and mirrors on your **previous** folder so all prior data stays completely intact in the old folder.
- If the newly selected folder is **empty**, FlowLedger initializes a fresh empty vault (`expenses.db` + mirrors) there without copying your old data into it.
- If the newly selected folder **already contains a FlowLedger `expenses.db`**, FlowLedger verifies `PRAGMA integrity_check` and opens that folder's data directly without overwriting it.
- `bootstrap_config.json` is updated to remember the active folder.

> [!TIP]
> Want to copy your existing vault into a brand-new folder? Use **Import, Export & Backup → Full Vault Backup (`Full Vault Folder`)** or copy the files manually, then point **Storage Folder** at that folder.

> [!WARNING]
> If you place your storage folder inside OneDrive, Google Drive, Proton Drive, or Dropbox, avoid editing `expenses.db` simultaneously on two computers at the exact same time to prevent cloud sync conflicts. Close FlowLedger on Machine A and let sync finish before opening it on Machine B.

---

## 2. Payment Instruments, Credit Cards & Pay Later Accounts

In **Settings → Payment Instruments, Credit Cards & Pay Later Accounts**:
- **Add a new instrument:** Enter a name (e.g., `Rewards Credit Card`, `Store Pay Later`, `Travel Card`), select its group:
  - **`Credit Card (Tracks Unsettled Dues)`**
  - **`Pay Later Account (Tracks Unsettled Dues)`**
  - **`Standard Method (UPI / Bank / Cash / Debit)`**
  and click **+ Add Account**.
- **Edit or Toggle Active:** Click the edit pencil to rename or change an instrument's group, or click its **Active / Inactive** status pill to hide retired methods from Quick-Add without deleting them.
- **Delete:** Removes the instrument from the list while preserving its historical name on past transactions.

---

## 3. Currency, Monthly Budget Target, Theme, Density & UI Zoom

In **Settings → Preferences**:

| Setting | Options & Behavior |
| :--- | :--- |
| **Default Currency** | `INR (₹)`, `USD ($)`, `EUR (€)`, `GBP (£)`, or `AED`. Applies globally across KPIs, charts, and exports (you can still override currency per entry in Quick-Add). |
| **Overall Monthly Budget Target** | Your global 30-day expense cap (default `₹50,000`). Automatically prorates to `1D`, `7D`, `1M`, `1Y`, `Lifetime`, and `Custom` windows across Dashboard & Analytics. |
| **Theme** | **Orven Obsidian (Dark)**, **Alabaster (Light)**, or **System Default** (reacts live when Windows switches between Dark and Light mode). You can also toggle Dark/Light anytime from the **Sun / Moon** icon in the top header. |
| **Layout Density** | **Comfortable (Spacious)** or **Compact (High-Density)**. Toggle anytime with **`Ctrl + Shift + D`**. |
| **UI Zoom & Display Scale** | **`75%` to `150%`** in `5%` increments via the dropdown, keyboard (`Ctrl + +` / `Ctrl + -` / `Ctrl + 0`), `Ctrl + Scroll Wheel`, `Ctrl+K`, or right-click **View ▸**. All controls, icons, and text scale uniformly. |

![Alabaster Light Theme Preview](./images/theme-light-dashboard.png)

---

## 4. In-App Updates & Release Notes

FlowLedger checks GitHub Releases automatically in the background (and on demand) so you never have to hunt for installers manually:

1. Open **Settings → About & Updates** (or press `Ctrl+K` → **Release Notes & What's New** / **Check for Updates**).
2. When a newer release is available, a live **Update** badge appears on **Settings**.
3. Click **Update to vX.X.XXX** / **Update Now**:
   - Downloads the official Windows `.exe` / `.msi` installer over HTTPS with a live segmented progress bar.
   - Verifies the file's **SHA-256 checksum** against `SHA256SUMS.txt` automatically.
   - Flushes SQLite WAL mirrors, stops the local HTTP bridge, launches the installer, and exits cleanly for an in-place upgrade.
4. Click **Release Notes** anytime to read the bundled offline changelog and version history.

---

## 5. Complete Keyboard Shortcuts Reference

| Shortcut | Action |
| :--- | :--- |
| `Ctrl + Alt + E` | **Global Windows Hotkey** *(Tauri desktop build)* — bring FlowLedger to front & focus Quick-Add from any app |
| `Ctrl + K` | Open the **Command Palette** (quick-log `340 coffee upi`, navigate, settle cards, zoom, release notes) |
| `Ctrl + N` or `/` | Jump to Dashboard & focus the Quick-Add **Amount** input |
| `Enter` *(in Quick-Add)* | Evaluate inline math, save transaction, and refocus **Amount** for fast batch entry |
| `Ctrl + F` | Jump to Dashboard & focus the **Ledger Search** input |
| `Ctrl + B` | Collapse or expand the left sidebar (outside text inputs/modals) — or **Bold** selected text inside Description & Notes |
| `Ctrl + I` | **Italic** selected text inside Description & Notes |
| `Ctrl + Shift + X` | **Strikethrough** selected text inside Description & Notes |
| `Ctrl + \`` | **Inline Code** selected text inside Description & Notes |
| `Ctrl + Shift + K` | **Insert / Edit Hyperlink** inside Description & Notes (or paste any URL directly onto selected text) |
| `Ctrl + Shift + D` | Toggle between **Comfortable** and **Compact** row density |
| `Ctrl + +` / `Ctrl + =` | Zoom In UI (`+5%`, up to `150%`) |
| `Ctrl + -` | Zoom Out UI (`-5%`, down to `75%`) |
| `Ctrl + 0` | Reset UI Zoom to `100%` |
| `Ctrl + Scroll Wheel` | Smoothly zoom UI in or out (`75%–150%`) |
| `Double-Click` *(ledger cell)* | Open fast single-field inline editing for that cell (`Enter` to save, `Esc` to cancel) |
| `Shift + Click` *(Selection Mode)* | Select a contiguous range of ledger rows |
| `Esc` | Cancel inline edit, exit Selection Mode, close Command Palette, or dismiss dialogs/drawers |

---

## 6. Native Right-Click Context Menus

FlowLedger replaces the default browser right-click menu with native desktop context menus across the app:
- **Ledger cells:** Edit specific field, Edit Full Row, Select, Log Again, Filter by Source/Category/Instrument, Copy Amount/Summary, Delete.
- **KPI cards:** Filter ledger, Copy Value, Open Analytics.
- **Credit / Pay Later chips:** Settle Full Due, Filter in Ledger, Copy Due, Manage Cards.
- **Subscriptions rows:** Log Now, Edit, Pause/Resume, Toggle Mode, Copy Amount, Delete.
- **Saved Sources & Categories:** Filter Ledger, Edit, Archive/Restore, Delete.
- **Sidebar & empty workspace:** Quick **View ▸** zoom/density/theme toggles, Sync Now, and Release Notes.
- **Text inputs:** Cut, Copy, Paste, and Select All.

---

[← AI & Agents](ai-agents.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: Troubleshooting & FAQ →](troubleshooting-and-faq.md)
