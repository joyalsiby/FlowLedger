import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  CardDueSummary,
  FullDatabaseSnapshot,
  Transaction,
} from "../types";
import {
  computeSummaryMetrics,
  formatCurrency,
  formatDateTimeDisplay,
} from "./formatters";

/**
 * 1. UTF-8 with BOM CSV Exporter (Excel compatible for ₹ symbol)
 */
export function exportTransactionsToCsv(
  transactions: Transaction[],
  filenamePrefix: string = "flowledger_expenses"
) {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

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
    "Logged By",
  ];

  const rows = transactions.map((tx) => [
    esc(tx.timestamp.replace("T", " ")),
    esc(tx.txType),
    esc(tx.sourceName),
    esc(tx.categoryName),
    tx.amount.toFixed(2),
    esc(tx.currency),
    esc(tx.rawExpression || ""),
    esc(tx.paymentMethodName),
    esc(tx.settlesMethodName || ""),
    esc(tx.notes),
    esc(tx.createdBy),
  ]);

  const csvContent =
    "\uFEFF" +
    [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");

  downloadBlob(
    new Blob([csvContent], { type: "text/csv;charset=utf-8;" }),
    `${filenamePrefix}_${new Date().toISOString().slice(0, 10)}.csv`
  );
}

/**
 * 2. Formatted Excel (.xlsx) Exporter with auto-sized columns & Summary Totals block
 */
export function exportTransactionsToExcel(
  transactions: Transaction[],
  cardDues: CardDueSummary[],
  currency: string = "INR",
  filterLabel: string = "All Transactions"
) {
  const metrics = computeSummaryMetrics(transactions);

  const txRows = transactions.map((tx) => ({
    "Date & Time": tx.timestamp.replace("T", " "),
    Type: tx.txType,
    Source: tx.sourceName,
    Category: tx.categoryName,
    Amount: Number(tx.amount.toFixed(2)),
    Currency: tx.currency,
    "Payment Method": tx.paymentMethodName,
    "Settles Account": tx.settlesMethodName || "-",
    "Math Formula": tx.rawExpression || "-",
    Notes: tx.notes || "",
    "Created By": tx.createdBy,
  }));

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
    { wch: 32 }, // Notes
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

  XLSX.writeFile(
    workbook,
    `flowledger_statement_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

/**
 * 3. Printable A4 PDF Summary Statement (.pdf)
 */
export function exportTransactionsToPdf(
  transactions: Transaction[],
  cardDues: CardDueSummary[],
  currency: string = "INR",
  filterDescription: string = "All Transactions"
) {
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

  // Main Transactions Table
  const tableRows = transactions.map((tx) => {
    const dt = formatDateTimeDisplay(tx.timestamp);
    return [
      `${dt.dateLabel} ${dt.timeLabel}`,
      tx.txType,
      tx.sourceName,
      tx.categoryName,
      tx.settlesMethodName
        ? `${tx.paymentMethodName} -> ${tx.settlesMethodName}`
        : tx.paymentMethodName,
      pdfFmt(tx.amount),
      tx.notes || "-",
    ];
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } })
    .lastAutoTable?.finalY || 48;

  autoTable(doc, {
    startY: lastY + 6,
    head: [
      [
        "Date & Time",
        "Type",
        "Source",
        "Category",
        "Payment Method",
        "Amount",
        "Notes",
      ],
    ],
    body: tableRows,
    theme: "striped",
    headStyles: {
      fillColor: [79, 70, 229],
      textColor: [255, 255, 255],
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      5: { halign: "right", fontStyle: "bold" },
    },
  });

  doc.save(
    `flowledger_statement_${new Date().toISOString().slice(0, 10)}.pdf`
  );
}

/**
 * 4. Full JSON Backup Exporter
 */
export function exportFullJsonBackup(snapshot: FullDatabaseSnapshot) {
  const jsonString = JSON.stringify(snapshot, null, 2);
  downloadBlob(
    new Blob([jsonString], { type: "application/json" }),
    `flowledger_full_backup_${new Date().toISOString().slice(0, 10)}.json`
  );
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
