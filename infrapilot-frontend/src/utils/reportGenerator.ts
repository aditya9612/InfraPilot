import type { Project, ProjectMember, Milestone, ProjectExpense, Task } from "../types/project";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";

const colToNum = (col: string): number => {
  let num = 0;
  for (let i = 0; i < col.length; i++) {
    num = num * 26 + (col.charCodeAt(i) - 64);
  }
  return num;
};

const numToCol = (num: number): string => {
  let s = "";
  let n = num;
  while (n > 0) {
    const mod = (n - 1) % 26;
    s = String.fromCharCode(65 + mod) + s;
    n = Math.floor((n - mod) / 26);
  }
  return s;
};

/**
 * Injects Paid Invoice and Pending Invoice rows under "3. FINANCIAL OVERVIEW"
 * into backend-exported Project Report Excel workbooks when missing.
 */
export const enrichProjectReportExcelBlob = async (
  rawBlob: Blob,
  financial?: { paid_invoice?: number; pending_invoice?: number } | null
): Promise<Blob> => {
  try {
    const buffer = await rawBlob.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const ws = wb.worksheets[0];
    if (!ws) return rawBlob;

    let finSectionRow = -1;
    let totalExpensesRow = -1;
    let totalInvoicedRow = -1;
    let netRow = -1;
    let hasPaid = false;
    let hasPending = false;

    ws.eachRow((row, rowNumber) => {
      const firstCellText = String(row.getCell(1).text || row.getCell(1).value || "").trim().toLowerCase();
      if (firstCellText.includes("financial overview")) {
        finSectionRow = rowNumber;
        return;
      }
      if (finSectionRow > 0 && rowNumber > finSectionRow) {
        if (/^\d+\.\s/.test(firstCellText)) {
          return;
        }
        if (firstCellText === "total invoiced") totalInvoicedRow = rowNumber;
        if (firstCellText === "total expenses") totalExpensesRow = rowNumber;
        if (firstCellText.startsWith("net ")) netRow = rowNumber;
        if (firstCellText === "paid invoice") hasPaid = true;
        if (firstCellText === "pending invoice") hasPending = true;
      }
    });

    if (finSectionRow === -1 || (hasPaid && hasPending)) {
      return rawBlob;
    }

    const insertAt =
      totalExpensesRow > 0
        ? totalExpensesRow + 1
        : totalInvoicedRow > 0
        ? totalInvoicedRow + 1
        : netRow > 0
        ? netRow
        : finSectionRow + 1;

    const sampleRowNum =
      totalExpensesRow > 0 ? totalExpensesRow : totalInvoicedRow > 0 ? totalInvoicedRow : finSectionRow + 1;
    const sampleRow = ws.getRow(sampleRowNum);

    const rowsToAdd: Array<[string, number]> = [];
    if (!hasPaid) rowsToAdd.push(["Paid Invoice", Number(financial?.paid_invoice ?? 0)]);
    if (!hasPending) rowsToAdd.push(["Pending Invoice", Number(financial?.pending_invoice ?? 0)]);

    // Shift merged cells at or below insertAt before splicing rows
    const existingMerges: string[] = Array.isArray((ws as any).model?.merges)
      ? [...(ws as any).model.merges]
      : [];
    const shiftedMerges: string[] = [];
    for (const m of existingMerges) {
      const match = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(m);
      if (!match) continue;
      const startRow = Number(match[2]);
      const endRow = Number(match[4]);
      if (startRow >= insertAt) {
        try {
          ws.unMergeCells(m);
        } catch { /* ignore */ }
        shiftedMerges.push(`${match[1]}${startRow + rowsToAdd.length}:${match[3]}${endRow + rowsToAdd.length}`);
      }
    }

    ws.spliceRows(insertAt, 0, ...rowsToAdd.map(([label, val]) => [label, val]));

    rowsToAdd.forEach((_, idx) => {
      const newRow = ws.getRow(insertAt + idx);
      newRow.height = sampleRow.height;
      sampleRow.eachCell({ includeEmpty: true }, (srcCell, colNum) => {
        const destCell = newRow.getCell(colNum);
        destCell.font = srcCell.font ? { ...srcCell.font } : destCell.font;
        destCell.alignment = srcCell.alignment ? { ...srcCell.alignment } : destCell.alignment;
        destCell.border = srcCell.border ? { ...srcCell.border } : destCell.border;
        destCell.fill = srcCell.fill ? { ...srcCell.fill } : destCell.fill;
        if (colNum === 2 && srcCell.numFmt) {
          destCell.numFmt = srcCell.numFmt;
        }
      });
    });

    for (const sm of shiftedMerges) {
      try {
        const mm = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(sm);
        if (mm) {
          ws.mergeCells(Number(mm[2]), colToNum(mm[1]), Number(mm[4]), colToNum(mm[3]));
        }
      } catch { /* ignore */ }
    }
    void numToCol;

    const outBuffer = await wb.xlsx.writeBuffer();
    return new Blob([outBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  } catch (err) {
    console.warn("enrichProjectReportExcelBlob failed, returning original blob:", err);
    return rawBlob;
  }
};

/**
 * Generates and downloads a comprehensive Project Site Report in CSV/Excel format.
 */
export const generateProjectReport = (
  project: Project,
  members: ProjectMember[],
  milestones: Milestone[],
  expenses: ProjectExpense[],
  tasks: Task[],
  financial?: { total_boq_value?: number; total_invoice?: number; total_expense?: number; paid_invoice?: number; pending_invoice?: number; profit?: number } | null
) => {
  const sections: string[] = [];

  // 1. Project Overview Section
  sections.push("--- PROJECT OVERVIEW ---");
  sections.push("Project Name,ID,Status,Progress,Start Date,End Date,Budget");
  sections.push(
    `"${project.project_name}","PRJ-${project.id}","${project.status}","${project.completion_percentage}%","${project.start_date}","${project.end_date}","₹${project.budget?.toLocaleString() || 0}"`
  );
  sections.push("");

  // 2. Team Members Section
  sections.push("--- TEAM MEMBERS ---");
  sections.push("Sr. No.,Name,Email,Role");
  members.forEach((m, idx) => {
    sections.push(`"${idx + 1}","${m.full_name}","${m.email}","${m.role}"`);
  });
  sections.push("");

  // 3. Milestones Section
  sections.push("--- MILESTONES ---");
  sections.push("Sr. No.,Title,Status,Target Date");
  milestones.forEach((m, idx) => {
    sections.push(`"${idx + 1}","${m.title}","${m.status || 'Pending'}","${m.end_date}"`);
  });
  sections.push("");

  // 4. Work Items (Tasks) Section
  sections.push("--- WORK ITEMS (TASKS) ---");
  sections.push("Sr. No.,Title,Status,Completion %,Deadline");
  tasks.forEach((t, idx) => {
    sections.push(`"${idx + 1}","${t.title}","${t.status}","${t.completion_percentage}%","${t.end_date}"`);
  });
  sections.push("");

  // 5. Financial Status Section
  const totalExpense = financial?.total_expense ?? expenses.reduce((acc, curr) => acc + curr.amount, 0);
  sections.push("--- FINANCIAL SUMMARY ---");
  sections.push(`Total BOQ Value,"₹${Number(financial?.total_boq_value ?? 0).toLocaleString()}"`);
  sections.push(`Total Invoiced,"₹${Number(financial?.total_invoice ?? 0).toLocaleString()}"`);
  sections.push(`Total Site Expenses,"₹${Number(totalExpense).toLocaleString()}"`);
  sections.push(`Paid Invoice,"₹${Number(financial?.paid_invoice ?? 0).toLocaleString()}"`);
  sections.push(`Pending Invoice,"₹${Number(financial?.pending_invoice ?? 0).toLocaleString()}"`);
  sections.push(`Net Profit / Loss,"₹${Number(financial?.profit ?? 0).toLocaleString()}"`);
  sections.push("");
  sections.push("Sr. No.,Date,Description,Category,Status,Amount");
  expenses.forEach((e, idx) => {
    sections.push(`"${idx + 1}","${e.date}","${e.description}","${e.category}","${e.status}","₹${e.amount.toLocaleString()}"`);
  });

  const csvContent = sections.join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  
  const date = new Date().toISOString().split('T')[0];
  link.setAttribute("href", url);
  link.setAttribute("download", `SiteReport_${project.project_name.replace(/\s+/g, '_')}_${date}.csv`);
  link.style.visibility = "hidden";
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

/**
 * Generates and downloads a Project Site Report as Excel (CSV).
 */
export const generateProjectReportExcel = generateProjectReport;

/**
 * Generates and downloads a Project Site Report as PDF.
 */
export const generateProjectReportPDF = (
  project: Project,
  members: ProjectMember[],
  milestones: Milestone[],
  expenses: ProjectExpense[],
  tasks: Task[]
) => {
  const doc = new jsPDF();
  const date = new Date().toISOString().split('T')[0];
  const totalExpense = expenses.reduce((acc, curr) => acc + curr.amount, 0);

  // Header
  doc.setFontSize(18);
  doc.setTextColor(37, 99, 235);
  doc.text("Site Report", 14, 18);
  doc.setFontSize(11);
  doc.setTextColor(100, 116, 139);
  doc.text(`${project.project_name}  |  PRJ-${project.id}  |  ${date}`, 14, 26);
  doc.setDrawColor(226, 232, 240);
  doc.line(14, 29, 196, 29);

  let y = 36;

  // Project Overview
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.setFont("helvetica", "bold");
  doc.text("Project Overview", 14, y);
  y += 4;
  autoTable(doc, {
    startY: y,
    head: [["Status", "Progress", "Start Date", "End Date", "Budget"]],
    body: [[
      project.status,
      `${project.completion_percentage}%`,
      project.start_date,
      project.end_date,
      `₹${(project.budget || 0).toLocaleString()}`,
    ]],
    headStyles: { fillColor: [37, 99, 235], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 14, right: 14 },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  // Team Members
  doc.setFont("helvetica", "bold");
  doc.text("Team Members", 14, y);
  y += 4;
  autoTable(doc, {
    startY: y,
    head: [["Name", "Email", "Role"]],
    body: members.map(m => [m.full_name, m.email, m.role]),
    headStyles: { fillColor: [99, 102, 241], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 14, right: 14 },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  // Milestones
  doc.setFont("helvetica", "bold");
  doc.text("Milestones", 14, y);
  y += 4;
  autoTable(doc, {
    startY: y,
    head: [["Title", "Status", "Target Date"]],
    body: milestones.map(m => [m.title, m.status || "Pending", m.end_date]),
    headStyles: { fillColor: [16, 185, 129], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 14, right: 14 },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  // Tasks
  doc.setFont("helvetica", "bold");
  doc.text("Work Items (Tasks)", 14, y);
  y += 4;
  autoTable(doc, {
    startY: y,
    head: [["Title", "Status", "Completion %", "Deadline"]],
    body: tasks.map(t => [t.title, t.status, `${t.completion_percentage}%`, t.end_date]),
    headStyles: { fillColor: [245, 158, 11], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 14, right: 14 },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  // Financial Summary
  doc.setFont("helvetica", "bold");
  doc.text(`Financial Summary  —  Total: ₹${totalExpense.toLocaleString()}`, 14, y);
  y += 4;
  autoTable(doc, {
    startY: y,
    head: [["Date", "Description", "Category", "Status", "Amount"]],
    body: expenses.map(e => [e.date, e.description, e.category, e.status, `₹${e.amount.toLocaleString()}`]),
    headStyles: { fillColor: [239, 68, 68], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 14, right: 14 },
  });

  doc.save(`SiteReport_${project.project_name.replace(/\s+/g, '_')}_${date}.pdf`);
};
