[← Analytics & Budgets](analytics-and-budgets.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: AI & Agents →](ai-agents.md)

# Import, Export & Backup

Your financial history belongs strictly to you. FlowLedger makes it easy to bring in bank statements, generate clean reports for Excel or printing, and back up or restore your entire database in one click.

---

## 1. Filtered Statement & Report Exporter

![Import, Export & Backup View](./images/import-export-view.png)

Open **Import, Export & Backup** in the sidebar to filter and export any slice of your ledger:

1. **Choose Export Filters:** Combine `Period` (`1D`, `7D`, `1M`, `1Y`, `Lifetime`, or `Custom`), `Type`, `Category`, `Source`, and `Instrument`.
2. **Verify the Live Totals Preview:** Check the 4-card summary bar (`Entries`, `Income`, `Expenses`, `Net Cash Flow`) before exporting.
3. **Pick Your Format:**

| Format | What You Get | Best For |
| :--- | :--- | :--- |
| **CSV (`.csv`)** | UTF-8 with BOM (`\uFEFF`) so `₹` symbols open cleanly in Microsoft Excel without garbled characters. Protected against CSV spreadsheet formula injection. | Quick spreadsheet analysis, sharing with an accountant |
| **Excel (`.xlsx`)** | Formatted multi-sheet workbook with auto-sized columns, a bottom **Summary Totals** block, and a dedicated second sheet for **Card & PayLater Dues**. | Deep pivot tables, monthly archiving in Excel |
| **PDF (`.pdf`)** | Clean printable **A4 Financial Statement** with filter header, summary totals block, **Card & PayLater Dues** table, and paginated transaction ledger. | Printing, record-keeping, visa/reimbursement packets |

> [!TIP]
> Clicking the **Export** button in the top-right header jumps straight to this view — and if you're already on **Import, Export & Backup** (or press `Ctrl+K` → **Quick-Export Filtered CSV**), it immediately downloads a CSV of your currently filtered entries.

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
> Before importing a large bank statement for the first time, take a quick **Download Full JSON Backup** below so you can roll back effortlessly if you want to tweak your column mapping.

---

## 3. Full JSON Database Backup & One-Click Restore

Unlike filtered CSV/Excel reports, a **Full JSON Backup** captures your entire vault:
- All **Categories** & monthly targets
- All **Payment Methods**, Credit Cards & Pay Later accounts
- All **Saved Sources** & auto-fill defaults
- All **Subscriptions** & schedules
- All **Transactions** (including formulas, notes, and timestamps)
- **Agent Audit Log** history & safe app settings *(your local AI Bearer token is automatically redacted from exported JSON backups for security)*

### Creating a Backup
Click **Download Full JSON Backup** to save a timestamped `flowledger-backup-YYYY-MM-DD.json` file anywhere you like (external drive, USB stick, or cloud folder).

### Restoring a Backup (`Merge` vs `Replace`)
1. Choose your restore mode using the segmented toggle:
   - **`Merge`** *(Default — safest)*: Keeps your existing data and inserts/updates records from the backup file.
   - **`Replace`**: Replaces your current vault with the exact contents of the backup file (asks for confirmation first).
2. Click **Restore from Backup JSON** and select your `.json` backup file.

> [!IMPORTANT]
> Before running a restore, FlowLedger flushes SQLite WAL checkpoints and automatically saves an automatic safety copy (`pre_restore_backup_<timestamp>.db`) inside your storage folder — so you can never lose your pre-restore database by accident.

---

## 4. Automatic Live Cloud-Safe Mirrors

You don't even have to remember to export manually for day-to-day safety. Whenever any change happens in FlowLedger, the app automatically writes two atomic mirror files into your storage folder (~1.5 seconds after the change):

- **`expenses_mirror.json`** — Clean full JSON snapshot (with `agentApiToken` redacted)
- **`expenses_mirror.csv`** — Excel-ready UTF-8 BOM CSV of all transactions (with CSV formula-injection neutralization)

Because mirrors are written to a temporary file first and atomically renamed, cloud sync clients like **Google Drive**, **OneDrive**, and **Dropbox** always see a complete, uncorrupted file.

---

[← Analytics & Budgets](analytics-and-budgets.md) &nbsp;·&nbsp; [Docs Home](README.md) &nbsp;·&nbsp; [Next: AI & Agents →](ai-agents.md)
