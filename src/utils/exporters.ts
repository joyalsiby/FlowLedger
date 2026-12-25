import {
  CardDueSummary,
  FullDatabaseSnapshot,
  Transaction,
} from "../types";
import { backendService, FileDialogFilter } from "../services/backend";
import {
  computeSummaryMetrics,
  formatCurrency,
  formatDateTimeDisplay,
  getTodayDateString,
} from "./formatters";
import { extractPlainNoteAndLinks } from "./markdown";

export type StatementExportFormat = "csv" | "xlsx" | "pdf";

async function saveWithNativeDialog(options: {
  title: string;
  defaultFileName: string;
  filters: FileDialogFilter[];
  mimeType: string;
  data: Uint8Array | string;
  initialDir?: string;
}): Promise<string | null> {
  // 1. Native Windows Save As dialog (Tauri v2 or Vite local desktop bridge)
  const picked = await backendService.openNativeSaveFileDialog({
    title: options.title,
    defaultFileName: options.defaultFileName,
    initialDir: options.initialDir,
    filters: options.filters,
  });

  if (picked.supported) {
    if (!picked.path) return null; // User cancelled
    return backendService.writeExportFile(picked.path, options.data);
  }

  // 2. Browser File System Access API fallback (if running standalone in Chromium)
  const win = window as unknown as {
    showSaveFilePicker?: (opts: {
      suggestedName?: string;
      types?: { description: string; accept: Record<string, string[]> }[];
    }) => Promise<{
      name: string;
      createWritable: () => Promise<{
        write: (d: Blob) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
  };
  if (typeof win.showSaveFilePicker === "function") {
    try {
      const primary = options.filters[0];
      const handle = await win.showSaveFilePicker({
        suggestedName: options.defaultFileName,
        types: primary
          ? [
              {
                description: primary.name,
                accept: {
                  [options.mimeType]: primary.extensions.map((e) =>
                    e.startsWith(".") ? e : `.${e}`
                  ),
                },
              },
            ]
          : undefined,
      });
      const writable = await handle.createWritable();
      const blobPart: BlobPart =
        typeof options.data === "string"
          ? options.data
          : new Uint8Array(options.data);
      await writable.write(new Blob([blobPart], { type: options.mimeType }));
      await writable.close();
      return handle.name || options.defaultFileName;
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        return null;
      }
    }
  }

  // 3. Final fallback: standard browser download
  const blobPart: BlobPart =
    typeof options.data === "string"
      ? options.data
      : new Uint8Array(options.data);
  downloadBlob(
    new Blob([blobPart], { type: options.mimeType }),
    options.defaultFileName
  );
  return options.defaultFileName;
}

/**
 * Prevents CSV / Excel formula injection (DDE & spreadsheet macro triggers)
 * while maintaining standard RFC 4180 quoting.
 */
export function sanitizeCsvCell(v: unknown): string {
  let s = String(v ?? "");
  const trimmedStart = s.trimStart();
  if (
    trimmedStart.startsWith("=") ||
    trimmedStart.startsWith("+") ||
    trimmedStart.startsWith("-") ||
    trimmedStart.startsWith("@") ||
    s.startsWith("\t") ||
    s.startsWith("\r")
  ) {
    s = `'${s}`;
  }
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * 1. UTF-8 with BOM CSV Exporter (Excel compatible for ₹ symbol)
 */
export async function exportTransactionsToCsv(
  transactions: Transaction[],
  filenamePrefix: string = "flowledger_expenses",
  initialDir?: string
): Promise<string | null> {
  const esc = sanitizeCsvCell;

  const headers = [
    "Date & Time",
    "Type",
    "Source",
    "Category",
    "Amount",
    "Currency",
    "Math Expression",
    "Payment Method",
    "Settles Card/Account",
    "Notes",
    "Attachment Links",
    "Logged By",
  ];

  const rows = transactions.map((tx) => {
    const { plainText, links } = extractPlainNoteAndLinks(tx.notes || "");
    const linksText = links
      .map((l) => (l.label && l.label !== l.url ? `${l.label}: ${l.url}` : l.url))
      .join(" | ");
    return [
      esc(tx.timestamp.replace("T", " ")),
      esc(tx.txType),
      esc(tx.sourceName),
      esc(tx.categoryName),
      tx.amount.toFixed(2),
      esc(tx.currency),
      esc(tx.rawExpression || ""),
      esc(tx.paymentMethodName),
      esc(tx.settlesMethodName || ""),
      esc(plainText),
      esc(linksText),
      esc(tx.createdBy),
    ];
  });

  const csvContent =
    "\uFEFF" +
    [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");

  return saveWithNativeDialog({
    title: "Export Transactions as CSV",
    defaultFileName: `${filenamePrefix}_${getTodayDateString()}.csv`,
    filters: [{ name: "CSV Spreadsheet", extensions: ["csv"] }],
    mimeType: "text/csv;charset=utf-8",
    data: csvContent,
    initialDir,
  });
}

/**
 * 2. Formatted Excel (.xlsx) Exporter with auto-sized columns & Summary Totals block
 *    Dynamically loads `xlsx` on demand so initial bundle stays lean.
 */
export async function exportTransactionsToExcel(
  transactions: Transaction[],
  cardDues: CardDueSummary[],
  currency: string = "INR",
  filterLabel: string = "All Transactions",
  initialDir?: string
): Promise<string | null> {
  const XLSX = await import("xlsx");
  const metrics = computeSummaryMetrics(transactions);

  const parsedTxLinks: ({ label: string; url: string }[])[] = [];
  const txRows = transactions.map((tx) => {
    const { plainText, links } = extractPlainNoteAndLinks(tx.notes || "");
    parsedTxLinks.push(links);
    const linksCell = links
      .map((l) => (l.label && l.label !== l.url ? `${l.label} (${l.url})` : l.url))
      .join("  |  ");
    return {
      "Date & Time": tx.timestamp.replace("T", " "),
      Type: tx.txType,
      Source: tx.sourceName,
      Category: tx.categoryName,
      Amount: Number(tx.amount.toFixed(2)),
      Currency: tx.currency,
      "Payment Method": tx.paymentMethodName,
      "Settles Account": tx.settlesMethodName || "-",
      "Math Formula": tx.rawExpression || "-",
      Notes: plainText,
      "Attachment Links": linksCell,
      "Created By": tx.createdBy,
    };
  });

  // Append blank separator and Summary Totals block at the bottom
  const summaryBlock = [
    {},
    {
      "Date & Time": "SUMMARY TOTALS",
      Type: filterLabel,
      Source: "",
      Category: "",
      Amount: "",
    },
    {
      "Date & Time": "Total Income",
      Type: "Income",
      Amount: Number(metrics.totalIncome.toFixed(2)),
      Currency: currency,
    },
    {
      "Date & Time": "Total Expenses (Excl. Settlements)",
      Type: "Expense",
      Amount: Number(metrics.totalExpenses.toFixed(2)),
      Currency: currency,
    },
    {
      "Date & Time": "Net Cash Flow (Income - Expenses)",
      Type: "Net Balance",
      Amount: Number(metrics.netBalance.toFixed(2)),
      Currency: currency,
    },
    {
      "Date & Time": "Other In / Out (Net Refunds & Splits)",
      Type: "Other In/Out",
      Amount: Number(metrics.otherNet.toFixed(2)),
      Currency: currency,
    },
    {
      "Date & Time": "Credit Card & Pay Later Spend",
      Type: "Card/PayLater Spend",
      Amount: Number(metrics.creditAndPayLaterSpend.toFixed(2)),
      Currency: currency,
    },
    {
      "Date & Time": "Bill Settlements Paid",
      Type: "BillSettlement",
      Amount: Number(metrics.billSettlements.toFixed(2)),
      Currency: currency,
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet([...txRows, ...summaryBlock]);

  // Attach native clickable Excel hyperlinks to the Attachment Links column (col index 10 = K)
  parsedTxLinks.forEach((links, rowIdx) => {
    if (links.length > 0) {
      const cellRef = XLSX.utils.encode_cell({ r: rowIdx + 1, c: 10 });
      const cell = worksheet[cellRef];
      if (cell) {
        cell.l = {
          Target: links[0].url,
          Tooltip: links[0].label || links[0].url,
        };
      }
    }
  });

  // Auto-size columns
  const colWidths = [
    { wch: 20 }, // Date & Time
    { wch: 16 }, // Type
    { wch: 24 }, // Source
    { wch: 20 }, // Category
    { wch: 15 }, // Amount
    { wch: 10 }, // Currency
    { wch: 22 }, // Payment Method
    { wch: 20 }, // Settles Account
    { wch: 16 }, // Math Formula
    { wch: 30 }, // Notes
    { wch: 38 }, // Attachment Links
    { wch: 16 }, // Created By
  ];
  worksheet["!cols"] = colWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Transactions");

  // Second sheet for Credit Card & Pay Later Dues
  if (cardDues.length > 0) {
    const dueRows = cardDues.map((d) => ({
      "Account / Card Name": d.paymentMethodName,
      Group: d.methodGroup,
      "Total Spent": Number(d.totalSpent.toFixed(2)),
      "Total Bill Settlements": Number(d.totalSettled.toFixed(2)),
      "Total Refunds (Other In)": Number(d.totalRefunded.toFixed(2)),
      "Current Outstanding Due": Number(d.outstandingDue.toFixed(2)),
    }));
    const dueSheet = XLSX.utils.json_to_sheet(dueRows);
    dueSheet["!cols"] = [
      { wch: 26 },
      { wch: 14 },
      { wch: 16 },
      { wch: 22 },
      { wch: 22 },
      { wch: 24 },
    ];
    XLSX.utils.book_append_sheet(workbook, dueSheet, "Card & PayLater Dues");
  }

  const wbArray = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  }) as ArrayBuffer;

  return saveWithNativeDialog({
    title: "Export Statement as Excel Workbook",
    defaultFileName: `flowledger_statement_${getTodayDateString()}.xlsx`,
    filters: [{ name: "Excel Workbook", extensions: ["xlsx"] }],
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    data: new Uint8Array(wbArray),
    initialDir,
  });
}

/**
 * 3. Printable A4 PDF Summary Statement (.pdf)
 *    Dynamically loads `jspdf` + `jspdf-autotable` on demand.
 */
export async function exportTransactionsToPdf(
  transactions: Transaction[],
  cardDues: CardDueSummary[],
  currency: string = "INR",
  filterDescription: string = "All Transactions",
  initialDir?: string
): Promise<string | null> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const metrics = computeSummaryMetrics(transactions);
  // Use "Rs. " in standard PDF font to guarantee crisp rendering across all PDF readers
  const pdfFmt = (n: number) =>
    formatCurrency(n, currency).replace("₹", "Rs. ");

  // Title Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text("FlowLedger — Personal Expense & Cash-Flow Statement", 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Generated: ${new Date().toLocaleString("en-IN")}   |   Filter: ${filterDescription}   |   Entries: ${
      transactions.length
    }`,
    14,
    24
  );

  // Summary Totals Table
  autoTable(doc, {
    startY: 29,
    head: [
      [
        "Total Income",
        "Total Expenses",
        "Net Balance",
        "Other In / Out",
        "Card & PayLater Spend",
        "Bill Settlements",
      ],
    ],
    body: [
      [
        pdfFmt(metrics.totalIncome),
        pdfFmt(metrics.totalExpenses),
        pdfFmt(metrics.netBalance),
        pdfFmt(metrics.otherNet),
        pdfFmt(metrics.creditAndPayLaterSpend),
        pdfFmt(metrics.billSettlements),
      ],
    ],
    theme: "grid",
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 9,
      fontStyle: "bold",
      textColor: [15, 23, 42],
    },
  });

  // Main Transactions Table (clean Notes + dedicated prominent clickable Links column)
  const txLinkMap: ({ label: string; url: string }[])[] = [];
  const allReferenceLinks: {
    date: string;
    source: string;
    label: string;
    url: string;
  }[] = [];

  const tableRows = transactions.map((tx) => {
    const dt = formatDateTimeDisplay(tx.timestamp);
    const dateStr = `${dt.dateLabel} ${dt.timeLabel}`;
    const { plainText, links } = extractPlainNoteAndLinks(tx.notes || "");
    txLinkMap.push(links);
    for (const lnk of links) {
      allReferenceLinks.push({
        date: dateStr,
        source: tx.sourceName,
        label: lnk.label || lnk.url,
        url: lnk.url,
      });
    }
    return [
      dateStr,
      tx.txType,
      tx.sourceName,
      tx.categoryName,
      tx.settlesMethodName
        ? `${tx.paymentMethodName} -> ${tx.settlesMethodName}`
        : tx.paymentMethodName,
      pdfFmt(tx.amount),
      plainText || "-",
      links.length > 0 ? links.map((l) => l.label).join("\n") : "-",
    ];
  });

  let nextY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY || 48;

  // Card & Pay Later Unsettled Dues Table (when applicable)
  const relevantDues = cardDues.filter(
    (d) => d.outstandingDue > 0 || d.totalSpent > 0
  );
  if (relevantDues.length > 0) {
    autoTable(doc, {
      startY: nextY + 5,
      head: [
        [
          "Card / Pay Later Account",
          "Group",
          "Total Spent",
          "Settled",
          "Refunded",
          "Outstanding Due",
        ],
      ],
      body: relevantDues.map((d) => [
        d.paymentMethodName,
        d.methodGroup,
        pdfFmt(d.totalSpent),
        pdfFmt(d.totalSettled),
        pdfFmt(d.totalRefunded),
        pdfFmt(d.outstandingDue),
      ]),
      theme: "grid",
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontSize: 8,
      },
      bodyStyles: {
        fontSize: 8,
        textColor: [15, 23, 42],
      },
      columnStyles: {
        2: { halign: "right" },
        3: { halign: "right" },
        4: { halign: "right" },
        5: { halign: "right", fontStyle: "bold" },
      },
    });
    nextY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY || nextY + 20;
  }

  const hasAnyLinks = allReferenceLinks.length > 0;
  autoTable(doc, {
    startY: nextY + 6,
    head: [
      hasAnyLinks
        ? [
            "Date & Time",
            "Type",
            "Source",
            "Category",
            "Payment Method",
            "Amount",
            "Notes",
            "Links",
          ]
        : [
            "Date & Time",
            "Type",
            "Source",
            "Category",
            "Payment Method",
            "Amount",
            "Notes",
          ],
    ],
    body: hasAnyLinks ? tableRows : tableRows.map((r) => r.slice(0, 7)),
    theme: "striped",
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 41, 59],
      cellPadding: 2.6,
    },
    columnStyles: hasAnyLinks
      ? {
          5: { halign: "right", fontStyle: "bold" },
          7: {
            fontStyle: "bold",
            textColor: [5, 150, 105],
          },
        }
      : {
          5: { halign: "right", fontStyle: "bold" },
        },
    didDrawCell: (data) => {
      if (hasAnyLinks && data.section === "body" && data.column.index === 7) {
        const links = txLinkMap[data.row.index];
        if (links && links.length > 0) {
          doc.link(
            data.cell.x,
            data.cell.y,
            data.cell.width,
            data.cell.height,
            { url: links[0].url }
          );
        }
      }
    },
  });

  // Dedicated Prominent Attached Links & References Table (when any links exist)
  if (hasAnyLinks) {
    const afterMainY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
        ?.finalY || nextY + 30;
    autoTable(doc, {
      startY: afterMainY + 7,
      head: [["Date & Time", "Source", "Attachment / Reference", "Link URL"]],
      body: allReferenceLinks.map((item) => [
        item.date,
        item.source,
        item.label,
        item.url,
      ]),
      theme: "grid",
      headStyles: {
        fillColor: [5, 150, 105],
        textColor: [255, 255, 255],
        fontSize: 9,
        fontStyle: "bold",
      },
      bodyStyles: {
        fontSize: 9,
        textColor: [15, 23, 42],
        cellPadding: 3,
      },
      columnStyles: {
        2: { fontStyle: "bold", textColor: [15, 23, 42] },
        3: { fontStyle: "bold", textColor: [5, 150, 105] },
      },
      didDrawCell: (data) => {
        if (data.section === "body" && data.column.index === 3) {
          const item = allReferenceLinks[data.row.index];
          if (item) {
            doc.link(
              data.cell.x,
              data.cell.y,
              data.cell.width,
              data.cell.height,
              { url: item.url }
            );
          }
        }
      },
    });
  }

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"));

  return saveWithNativeDialog({
    title: "Export Printable A4 PDF Statement",
    defaultFileName: `flowledger_statement_${getTodayDateString()}.pdf`,
    filters: [{ name: "PDF Document", extensions: ["pdf"] }],
    mimeType: "application/pdf",
    data: pdfBytes,
    initialDir,
  });
}

/**
 * 4. Full JSON Backup Exporter (redacts the live local API bearer token)
 */
export async function exportFullJsonBackup(
  snapshot: FullDatabaseSnapshot,
  initialDir?: string
): Promise<string | null> {
  const sanitized: FullDatabaseSnapshot = {
    ...snapshot,
    settings: {
      ...snapshot.settings,
      agentApiToken: "",
    },
  };
  const jsonString = JSON.stringify(sanitized, null, 2);
  return saveWithNativeDialog({
    title: "Save Full FlowLedger JSON Backup",
    defaultFileName: `flowledger_full_backup_${getTodayDateString()}.json`,
    filters: [{ name: "JSON Backup", extensions: ["json"] }],
    mimeType: "application/json",
    data: jsonString,
    initialDir,
  });
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
