[← Analytics & Budgets](analytics-and-budgets.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: AI & Agents →](ai-agents.md)

# Import, Export & Backup

Your financial history belongs strictly to you. FlowLedger makes it easy to bring in bank statements, generate clean reports for Excel or printing, and back up or restore your entire database in one click.

---

## 1. Filtered Statement & Report Exporter

![Import, Export & Backup View](./images/import-export-view.png)

Open **Import, Export & Backup** in the sidebar — or click the **Export** button in the top-right header from any view to open the same unified Export modal pre-filled with your current filters:

1. **Choose Export Filters:** Combine `Period` (`1D`, `7D`, `1M`, `1Y`, `Lifetime`, or `Custom`), `Type`, `Category`, `Source`, and `Instrument`.
2. **Verify the Live Totals Preview:** Check the 4-card summary bar (`Income`, `Expenses`, `Net Cash Flow`, `Card & Pay Later`) before exporting.
3. **Pick Your Format from the Dropdown & Save:** Choose your format and click **Export**, then pick the exact destination folder and filename in the native Windows **Save As** dialog:

| Format | What You Get | Best For |
| :--- | :--- | :--- |
| **CSV Spreadsheet (`.csv`)** | UTF-8 with BOM (`\uFEFF`) so `₹` symbols open cleanly in Microsoft Excel without garbled characters. Clean plain-text `Notes` plus a dedicated **`Attachment Links`** column, protected against CSV spreadsheet formula injection. | Quick spreadsheet analysis, sharing with an accountant |
| **Excel Workbook (`.xlsx`)** | Formatted multi-sheet workbook with auto-sized columns, a dedicated **`Attachment Links`** column with native clickable Excel hyperlinks, a bottom **Summary Totals** block, and a dedicated second sheet for **Card & PayLater Dues**. | Deep pivot tables, monthly archiving in Excel |
| **Printable A4 PDF (`.pdf`)** | Clean printable **A4 Financial Statement** with filter header, summary totals block, **Card & PayLater Dues** table, paginated transaction ledger (12-hour timestamps) with a bold emerald clickable **`Links`** column, and a dedicated **Attached Links & References** table whenever links are present. | Printing, record-keeping, visa/reimbursement packets |

![Markdown Description & Notes to Clean Separated Export Links](./images/diagram-markdown-notes-exports.svg)

> [!TIP]
> You can also open the Export modal anytime via the top-bar **Export** button, the workspace right-click menu (**Export Statement...**), or `Ctrl+K` → **Export Statement (CSV / Excel / PDF)...**.

![Top-Bar Export Statement & Reports Modal](./images/export-modal.png)

---

## 2. Bulk CSV / Excel Statement Importer

Already have past expenses in a bank export, Google Sheet, or Excel file?

1. Under **Bulk CSV / Excel Statement Importer**, click **Upload CSV / XLSX** and choose your `.csv` or `.xlsx` file.
2. FlowLedger reads the first sheet and **auto-detects common column headers** (`date`, `amount`, `source/merchant/narration`, `category`, `type`, `method/card`, `notes`).
3. Review or adjust the **Column Mapping** dropdowns:
   - **`Amount *`** *(required)* — Currency symbols and commas are stripped automatically; positive numeric rows are imported.
   - **`Source / Payee`** — Defaults to `Imported` if unmapped.
   - **`Date`** — Recognizes `YYYY-MM-DD` (and `YYYY-MM-DD HH:mm` / ISO timestamps); defaults to current local time if missing.
   - **`Category`** — Matches existing categories by name or falls back cleanly.
   - **`Type`** — Recognizes `Income`/`Cr`, `BillSettlement`/`Settle`, `OtherIn`/`Refund`, `OtherOut`, and defaults to `Expense`.
   - **`Method`** — Matches your active payment instruments (defaults to `UPI`).
   - **`Notes`** — Optional memo column (defaults to `CSV Import`).
4. Click **Import Rows** — all valid rows are written atomically in a single SQLite transaction, and your mirror files update immediately.

> [!TIP]
> Before importing a large bank statement for the first time, take a quick **Full Vault Backup** (`Full Vault Folder`, `.db`, or `.json`) below so you can roll back effortlessly if you want to tweak your column mapping.

---

## 3. Full Vault Backup & Multi-Format Restore

Every backup and restore format carries **100% of your vault data**:
- All **Categories** & monthly targets
- All **Payment Methods**, Credit Cards & Pay Later accounts
- All **Saved Sources**, archived states & auto-fill defaults
- All **Subscriptions** & schedules
- All **Transactions** (including inline math formulas, notes, timestamps, and preserved deleted-source/instrument names)
- Complete **Agent Audit Log** history & safe app settings *(your local AI Bearer token is automatically redacted from JSON exports and mirror files)*

### Creating a Backup (3 Complete Formats)
Choose your preferred format from the **Backup Format** dropdown and pick the destination folder or filename in the native Windows dialog:

| Backup Format | What Is Saved |
| :--- | :--- |
| **Full Vault Folder** *(Default)* | Creates a timestamped `FlowLedger-Backup-YYYY-MM-DD_HHMMSS/` folder containing all 3 synced vault files together: standalone `expenses.db`, `expenses_mirror.json`, and `expenses_mirror.csv`. |
| **SQLite Database Only (`.db`)** | Saves a single defragmented, WAL-checkpointed standalone `.db` file (`VACUUM INTO`) containing all 7 tables. |
| **Full JSON Backup (`.json`)** | Saves a complete, human-readable 7-table `.json` snapshot carrying all vault data. |

### Restoring a Backup (`Merge` vs `Replace` — `.db`, `.json`, or Full Vault Folder)
1. Choose your restore mode using the segmented toggle:
   - **`Merge`** *(Default — safest)*: Keeps your existing data and inserts/updates records from the backup.
   - **`Replace`**: Replaces your current vault with the exact contents of the backup (asks for confirmation first).
2. Click either:
   - **`Restore File (.db / .json)`** to pick a standalone SQLite `.db` or Full `.json` backup file, or
   - **`Restore Vault Folder`** to pick a Full Vault Backup folder containing `expenses.db` and/or `expenses_mirror.json`.

> [!IMPORTANT]
> Before running any restore (`.db`, `.json`, or folder), FlowLedger validates the backup, flushes SQLite WAL checkpoints, and saves an automatic safety copy (`pre_restore_backup_<timestamp>.db`) inside your active storage folder — so you can never lose your pre-restore database by accident.

---

## 4. Automatic Live Cloud-Safe Mirrors

You don't even have to remember to export manually for day-to-day safety. Whenever any change happens in FlowLedger, the app automatically writes two atomic mirror files into your storage folder (~1.5 seconds after the change):

- **`expenses_mirror.json`** — Clean full JSON snapshot (with `agentApiToken` redacted)
- **`expenses_mirror.csv`** — Excel-ready UTF-8 BOM CSV of all transactions (with CSV formula-injection neutralization)

Because mirrors are written to a temporary file first and atomically renamed, cloud sync clients like **Google Drive**, **OneDrive**, and **Dropbox** always see a complete, uncorrupted file.

---

[← Analytics & Budgets](analytics-and-budgets.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: AI & Agents →](ai-agents.md)
