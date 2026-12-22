import { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { ownerService } from "../../../services/ownerService";
import type { Owner, OwnerLedgerResponse } from "../../../types/owner";
import toast from "react-hot-toast";
import { formatCurrency } from "../../../utils/currencyUtils";
import { useProject } from "../../../context/ProjectContext";
import Pagination from "../../common/Pagination";

export default function OwnerLedger() {
  const [owners, setOwners] = useState<Owner[]>([]);
  const [selectedOwnerId, setSelectedOwnerId] = useState<string>("");
  const [ledgerData, setLedgerData] = useState<OwnerLedgerResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const { assignedProjects } = useProject();
  const [selectedFilterProjectId, setSelectedFilterProjectId] = useState<number | "ALL">("ALL");

  // Fetch owners to populate dropdown
  useEffect(() => {
    const fetchOwners = async () => {
      try {
        const data = await ownerService.getOwners();
        setOwners(data);

        // Support direct navigation via query param
        const urlParams = new URLSearchParams(window.location.search);
        const ownerIdParam = urlParams.get("owner_id");

        if (ownerIdParam && data.find(o => o.id === ownerIdParam)) {
          setSelectedOwnerId(ownerIdParam);
        } else if (data.length > 0) {
          setSelectedOwnerId(data[0].id);
        }
      } catch (error) {
        console.error("Failed to fetch owners", error);
        toast.error("Failed to load owners list");
      }
    };
    fetchOwners();
  }, []);

  // Fetch ledger data when selected owner changes
  useEffect(() => {
    if (!selectedOwnerId) return;

    const fetchLedger = async () => {
      setLoading(true);
      try {
        const data = await ownerService.getOwnerLedger(selectedOwnerId);
        setLedgerData(data);
        setCurrentPage(1);
      } catch (error) {
        console.error("Failed to fetch ledger", error);
        toast.error("Failed to load ledger data");
      } finally {
        setLoading(false);
      }
    };
    fetchLedger();
  }, [selectedOwnerId]);

  const handleExport = async (format: "PDF" | "Excel") => {
    if (!selectedOwnerId) return;

    const toastId = toast.loading(`Generating ${format} report...`);
    setLoading(true);
    try {
      let blob: Blob;
      if (format === "PDF") {
        blob = await ownerService.exportLedgerPdf(selectedOwnerId);
      } else {
        blob = await ownerService.exportLedgerExcel(selectedOwnerId);
      }

      // Robust check for binary (xlsx/pdf) or text data (csv)
      const isSpreadsheet = blob.type.includes("spreadsheet") || blob.type.includes("excel") || blob.type.includes("officedocument.spreadsheetml");
      const isPdf = blob.type.includes("pdf");
      const isCsv = blob.type.includes("csv") || (blob.type.includes("text") && (await blob.text()).startsWith("Date,"));
      const isValidFormat = isSpreadsheet || isPdf || isCsv;

      console.log(`[OwnerLedger] Export ${format}: type="${blob.type}", size=${blob.size}, isValidFormat=${isValidFormat}`);

      if (!isValidFormat || blob.size < 50) {
        // Almost certainly a server error if it's too small or unknown format
        const text = await blob.text();
        console.error(`[OwnerLedger] Export failed. Response snippet: ${text.substring(0, 200)}`);

        let errorMsg = `Server error: Could not generate ${format} report.`;
        if (text.includes("<!DOCTYPE html>") || text.includes("<html")) {
          errorMsg = "Server returned an error page (HTML). Financial service might be down.";
        } else {
          try {
            const parsed = JSON.parse(text);
            errorMsg = parsed.detail || parsed.message || errorMsg;
          } catch {
            if (text.length > 0 && text.length < 300) errorMsg = text;
          }
        }
        toast.error(errorMsg, { id: toastId });
        return;
      }

      let downloadBlob = blob;
      if (format === "Excel" && (isSpreadsheet || isCsv)) {
        try {
          const wb = isCsv
            ? XLSX.read(await blob.text(), { type: "string" })
            : XLSX.read(await blob.arrayBuffer(), { type: "array" });

          let modified = false;
          wb.SheetNames.forEach((sheetName) => {
            const sheet = wb.Sheets[sheetName];
            if (!sheet) return;
            const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
            const headerRowIdx = rows.findIndex(
              (r) =>
                Array.isArray(r) &&
                r.some((cell) => /^reference[\s_]*id$/i.test(String(cell ?? "").trim()))
            );
            if (headerRowIdx !== -1) {
              const refColIdx = rows[headerRowIdx].findIndex((cell) =>
                /^reference[\s_]*id$/i.test(String(cell ?? "").trim())
              );
              if (refColIdx !== -1) {
                const cleanedRows = rows.map((r) =>
                  Array.isArray(r) ? r.filter((_, cIdx) => cIdx !== refColIdx) : r
                );
                const prevCols = sheet["!cols"];
                const nextSheet = XLSX.utils.aoa_to_sheet(cleanedRows);
                if (Array.isArray(prevCols)) {
                  nextSheet["!cols"] = prevCols.filter((_, cIdx) => cIdx !== refColIdx);
                }
                wb.Sheets[sheetName] = nextSheet;
                modified = true;
              }
            }
          });

          if (modified) {
            const outData = XLSX.write(wb, {
              bookType: isCsv ? "csv" : "xlsx",
              type: "array",
            });
            downloadBlob = new Blob([outData], {
              type: isCsv
                ? "text/csv;charset=utf-8;"
                : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            });
          }
        } catch (stripErr) {
          console.warn("[OwnerLedger] Failed to strip Reference ID column:", stripErr);
        }
      }

      const url = window.URL.createObjectURL(downloadBlob);
      const link = document.createElement("a");
      link.href = url;

      // Determine extension based on actual content
      let extension = "xlsx";
      if (isPdf) extension = "pdf";
      else if (isCsv) extension = "csv";
      else if (isSpreadsheet) extension = "xlsx";

      link.setAttribute("download", `Owner_Ledger_${selectedOwnerId}.${extension}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success(`${format} report exported successfully`, { id: toastId });
    } catch (error) {
      console.error(`Export ${format} failed`, error);
      toast.error(`Error generating ${format} report. Please try again later.`, { id: toastId });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-100 flex flex-col h-full overflow-hidden font-inter">
      {/* Header & Controls */}
      <div className="p-6 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div>
            <h3 className="text-lg font-black text-slate-800 tracking-tight">Owner Ledger</h3>
            <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">
              Live Financial Records
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-2xl border border-slate-200">
            <label htmlFor="projectSelect" className="text-[10px] font-black text-slate-400 uppercase tracking-tighter ml-2">Project Site:</label>
            <select
              id="projectSelect"
              value={selectedFilterProjectId}
              onChange={(e) => {
                setSelectedFilterProjectId(e.target.value === "ALL" ? "ALL" : Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-transparent text-sm font-bold text-slate-700 focus:outline-none pr-4 min-w-[140px] cursor-pointer"
            >
              <option value="ALL">All Projects</option>
              {assignedProjects.map((p: any) => (
                <option key={p.id} value={p.id}>{p.project_name || p.name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-2xl border border-slate-200">
            <label htmlFor="ownerSelect" className="text-[10px] font-black text-slate-400 uppercase tracking-tighter ml-2">Select Account:</label>
            <select
              id="ownerSelect"
              value={selectedOwnerId}
              onChange={(e) => setSelectedOwnerId(e.target.value)}
              className="bg-transparent text-sm font-bold text-slate-700 focus:outline-none pr-4 min-w-[160px] cursor-pointer"
            >
              {owners.map(o => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => handleExport("PDF")}
            disabled={loading}
            className="flex items-center gap-2 px-5 py-2.5 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-50 rounded-2xl text-xs font-black transition-all border border-rose-100 shadow-sm"
          >
            PDF Report
          </button>
          <button
            onClick={() => handleExport("Excel")}
            disabled={loading}
            className="flex items-center gap-2 px-5 py-2.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 rounded-2xl text-xs font-black transition-all border border-emerald-100 shadow-sm"
          >
            Excel Sheet
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {/* Computed Filter Summaries */}
      {(() => {
        const filteredTransactions = ledgerData ? ledgerData.transactions.filter((t: any) =>
          selectedFilterProjectId === "ALL" || Number(t.project_id) === Number(selectedFilterProjectId)
        ) : [];

        const displayCredit = selectedFilterProjectId === "ALL"
          ? (ledgerData?.total_credit || 0)
          : filteredTransactions.reduce((acc, t: any) => t.type.toLowerCase() === "credit" ? acc + Number(t.amount) : acc, 0);

        const displayDebit = selectedFilterProjectId === "ALL"
          ? (ledgerData?.total_debit || 0)
          : filteredTransactions.reduce((acc, t: any) => t.type.toLowerCase() === "debit" ? acc + Number(t.amount) : acc, 0);

        const displayBalance = displayCredit - displayDebit;

        return (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-6 bg-slate-50/30 border-b border-slate-100">
              <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Total Credit</p>
                <p className="text-xl font-black text-emerald-600">{formatCurrency(displayCredit)}</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Total Debit</p>
                <p className="text-xl font-black text-rose-600">{formatCurrency(displayDebit)}</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Closing Balance</p>
                <p className={`text-xl font-black ${displayBalance >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                  {formatCurrency(displayBalance)}
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-black text-slate-400 uppercase tracking-widest sticky top-0 backdrop-blur-md z-10">
                    <th className="p-4 pl-6">Description</th>
                    <th className="p-4">Project Site</th>
                    <th className="p-4">Type</th>
                    <th className="p-4 pr-6 text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/50">
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="p-16 text-center">
                        <div className="flex flex-col items-center justify-center gap-4">
                          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                          <p className="text-slate-400 text-xs font-black uppercase tracking-widest">Loading Records...</p>
                        </div>
                      </td>
                    </tr>
                  ) : filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-16 text-center text-slate-400 italic text-sm font-medium">
                        Zero transactions found for the specified account and/or project.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage).map((txn) => (
                      <tr key={txn.id} className="hover:bg-slate-50/50 transition-all group cursor-default">
                        <td className="p-4 pl-6 text-sm font-bold text-slate-700">
                          {txn.description}
                        </td>
                        <td className="p-4 min-w-[120px]">
                          <p className="text-[11px] font-bold text-slate-600 uppercase tracking-tighter truncate">
                            {assignedProjects.find((p: any) => Number(p.id) === Number(txn.project_id))?.project_name || (txn.project_id ? `ID: ${txn.project_id}` : "N/A")}
                          </p>
                        </td>
                        <td className="p-4">
                          <span
                            className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${txn.type.toLowerCase() === "credit"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                              : "bg-rose-50 text-rose-700 border-rose-100"
                              }`}
                          >
                            {txn.type}
                          </span>
                        </td>
                        <td
                          className={`p-4 pr-6 text-sm font-black text-right ${txn.type.toLowerCase() === "credit" ? "text-emerald-700" : "text-rose-700"}`}
                        >
                          {txn.type.toLowerCase() === "credit" ? "▲" : "▼"} {formatCurrency(txn.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={Math.max(0, currentPage - 1)}
              totalItems={filteredTransactions.length}
              pageSize={itemsPerPage}
              onPageChange={(page) => setCurrentPage(page + 1)}
              label="entries"
            />
          </>
        );
      })()}


    </div>
  );
}
