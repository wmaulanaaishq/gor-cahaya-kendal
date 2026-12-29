import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { getFinancialSummary } from "@/modules/finance-analytics/service";
import { formatRupiah } from "@/shared/utils/format";

export async function exportFinanceCsv(fromDate: string, toDate: string): Promise<string> {
  const summary = await getFinancialSummary(fromDate, toDate);
  const headers = ["Tanggal", "Jenis", "Kategori", "Metode", "Nominal (IDR)", "Keterangan"];
  const rows = summary.ledgerEntries.map((e) => [
    e.entryDate,
    e.direction,
    e.category,
    e.paymentMethod,
    String(e.amount),
    `"${e.description.replace(/"/g, '""')}"`,
  ]);

  const footer = [
    [],
    ["RINGKASAN LAPORAN LABA / RUGI", `${fromDate} s.d. ${toDate}`],
    ["Total Pemasukan", String(summary.totalIncome)],
    ["Pemasukan QRIS", String(summary.incomeQris)],
    ["Pemasukan Tunai", String(summary.incomeCash)],
    ["Total Pengeluaran", String(summary.totalExpense)],
    ["Laba Bersih (Net Profit)", String(summary.netProfit)],
  ];

  return [headers.join(","), ...rows.map((r) => r.join(",")), ...footer.map((r) => r.join(","))].join(
    "\r\n"
  );
}

export async function exportFinanceExcel(fromDate: string, toDate: string): Promise<Buffer> {
  const summary = await getFinancialSummary(fromDate, toDate);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "GOR Cahaya Kendal System";
  workbook.created = new Date();

  const sheetSummary = workbook.addWorksheet("Ringkasan Laba Rugi");
  sheetSummary.columns = [
    { header: "Indikator Keuangan", key: "label", width: 36 },
    { header: "Nominal (IDR)", key: "value", width: 22 },
  ];

  sheetSummary.addRows([
    { label: `Periode Laporan`, value: `${fromDate} s.d. ${toDate}` },
    { label: "Total Pemasukan", value: summary.totalIncome },
    { label: "  - Pembayaran QRIS", value: summary.incomeQris },
    { label: "  - Pembayaran Tunai", value: summary.incomeCash },
    { label: "  - Pendapatan DP Hangus", value: summary.incomeByCategory.DP_FORFEITED ?? 0 },
    { label: "  - Sewa Raket", value: summary.incomeByCategory.RACKET_RENTAL ?? 0 },
    { label: "  - Penjualan Shuttlecock", value: summary.incomeByCategory.SHUTTLECOCK_SALE ?? 0 },
    { label: "Total Pengeluaran Operasional", value: summary.totalExpense },
    { label: "LABA BERSIH (NET PROFIT)", value: summary.netProfit },
  ]);

  sheetSummary.getRow(1).font = { bold: true };
  sheetSummary.getRow(10).font = { bold: true };

  const sheetLedger = workbook.addWorksheet("Buku Kas Rinci");
  sheetLedger.columns = [
    { header: "Tanggal", key: "date", width: 14 },
    { header: "Arah", key: "direction", width: 12 },
    { header: "Kategori", key: "category", width: 22 },
    { header: "Metode", key: "method", width: 10 },
    { header: "Nominal (IDR)", key: "amount", width: 16 },
    { header: "Keterangan", key: "desc", width: 48 },
  ];
  sheetLedger.getRow(1).font = { bold: true };

  for (const e of summary.ledgerEntries) {
    sheetLedger.addRow({
      date: e.entryDate,
      direction: e.direction === "INCOME" ? "Pemasukan" : "Pengeluaran",
      category: e.category,
      method: e.paymentMethod,
      amount: e.amount,
      desc: e.description,
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function exportFinancePdf(fromDate: string, toDate: string): Promise<Buffer> {
  const summary = await getFinancialSummary(fromDate, toDate);
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("GOR CAHAYA KENDAL", 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Laporan Laba / Rugi Operasional — Periode ${fromDate} s.d. ${toDate}`, 14, 24);

  autoTable(doc, {
    startY: 30,
    head: [["Ringkasan Keuangan", "Nominal"]],
    body: [
      ["Total Pemasukan", formatRupiah(summary.totalIncome)],
      ["Pemasukan via QRIS", formatRupiah(summary.incomeQris)],
      ["Pemasukan via Tunai", formatRupiah(summary.incomeCash)],
      ["Pendapatan DP Hangus", formatRupiah(summary.incomeByCategory.DP_FORFEITED ?? 0)],
      ["Total Pengeluaran Operasional", formatRupiah(summary.totalExpense)],
      ["LABA BERSIH (NET PROFIT)", formatRupiah(summary.netProfit)],
    ],
    theme: "grid",
    headStyles: { fillColor: [24, 24, 27] },
  });

  const nextY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 85;

  autoTable(doc, {
    startY: nextY + 8,
    head: [["Tanggal", "Jenis", "Kategori", "Metode", "Nominal", "Keterangan"]],
    body: summary.ledgerEntries.map((e) => [
      e.entryDate,
      e.direction === "INCOME" ? "Masuk" : "Keluar",
      e.category,
      e.paymentMethod,
      formatRupiah(e.amount),
      e.description,
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [4, 120, 87] },
  });

  const arrBuf = doc.output("arraybuffer");
  return Buffer.from(arrBuf);
}
