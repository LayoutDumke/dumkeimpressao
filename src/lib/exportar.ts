import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { EMPRESA } from "@/lib/dominio";

export function exportarPDF(opts: {
  titulo: string;
  subtitulo: string;
  colunas: string[];
  linhas: (string | number)[][];
  resumo?: string[];
  secoes?: { titulo: string; colunas: string[]; linhas: (string | number)[][] }[];
  arquivo: string;
}) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(EMPRESA, 40, 40);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(opts.titulo, 40, 58);
  doc.setFontSize(9);
  doc.text(opts.subtitulo, 40, 72);

  autoTable(doc, {
    startY: 88,
    head: [opts.colunas],
    body: opts.linhas.map((l) => l.map((c) => String(c))),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [24, 24, 27], textColor: 255 },
    alternateRowStyles: { fillColor: [245, 245, 245] },
  });

  const fimY = () => (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 88;
  if (opts.resumo?.length) {
    const y = fimY();
    doc.setFontSize(9);
    opts.resumo.forEach((linha, i) => doc.text(linha, 40, y + 20 + i * 14));
  }
  (opts.secoes ?? []).forEach((sec) => {
    doc.addPage();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(sec.titulo, 40, 40);
    doc.setFont("helvetica", "normal");
    autoTable(doc, {
      startY: 52,
      head: [sec.colunas],
      body: sec.linhas.map((l) => l.map((c) => String(c))),
      styles: { fontSize: 8, cellPadding: 4 },
      headStyles: { fillColor: [24, 24, 27], textColor: 255 },
    });
  });

  doc.save(`${opts.arquivo}.pdf`);
}

export function exportarExcelAbas(arquivo: string, abas: { nome: string; linhas: Record<string, unknown>[] }[]) {
  const wb = XLSX.utils.book_new();
  abas.forEach((a) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(a.linhas), a.nome.slice(0, 30)));
  XLSX.writeFile(wb, `${arquivo}.xlsx`);
}

export function exportarExcel(arquivo: string, planilha: string, linhas: Record<string, unknown>[]) {
  const ws = XLSX.utils.json_to_sheet(linhas);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, planilha.slice(0, 30));
  XLSX.writeFile(wb, `${arquivo}.xlsx`);
}
