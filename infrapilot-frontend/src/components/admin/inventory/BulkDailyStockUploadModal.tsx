import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import toast from "react-hot-toast";
import { Upload, AlertTriangle, CheckCircle2, FileSpreadsheet, X, Loader2 } from "lucide-react";
import type { Material, DailyStockRecord, DailyStockBulkPreviewRow } from "../../../types/material";
import { materialService } from "../../../services/materialService";

interface BulkDailyStockUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Array<{ id: number; name?: string; project_name?: string }>;
  inventory: Material[];
  masterMaterials?: any[];
  existingRecords?: DailyStockRecord[];
  initialStep?: "preview" | "commit";
  sharedImportToken?: string;
  onImportTokenGenerated?: (token: string) => void;
  onBulkCommitted?: () => Promise<void>;
  onImport?: (rows: any[], importToken?: string | null) => Promise<void>;
}

const normalizeHeaderKey = (k: string): string =>
  String(k || "")
    .trim()
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

const extractRowField = (row: Record<string, any>, aliases: string[]): any => {
  for (const [rawKey, val] of Object.entries(row)) {
    const norm = normalizeHeaderKey(rawKey);
    if (aliases.includes(norm) && val !== undefined && val !== null && String(val).trim() !== "") {
      return val;
    }
  }
  return "";
};

const BulkDailyStockUploadModal: React.FC<BulkDailyStockUploadModalProps> = ({
  isOpen,
  onClose,
  projects,
  inventory,
  masterMaterials = [],
  initialStep = "preview",
  sharedImportToken = "",
  onImportTokenGenerated,
  onBulkCommitted,
}) => {
  const [step, setStep] = useState<"preview" | "commit">(initialStep);
  const [companyId, setCompanyId] = useState<number>(0);
  const [companyOptions, setCompanyOptions] = useState<Array<{ id: number; name: string }>>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<DailyStockBulkPreviewRow[]>([]);
  const [resolvedRowMeta, setResolvedRowMeta] = useState<
    Record<number, { material_name?: string; project_name?: string; remarks?: string; resolved_material_id?: number }>
  >({});
  const [importToken, setImportToken] = useState<string>(sharedImportToken || "");
  const [serverPreviewErrors, setServerPreviewErrors] = useState<string[]>([]);
  const [isPreviewing, setIsPreviewing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  useEffect(() => {
    if (!isOpen) return;
    setStep(initialStep);
    setErrorMsg("");
    setSelectedFile(null);
    setPreviewRows([]);
    setResolvedRowMeta({});
    setServerPreviewErrors([]);
    setImportToken(sharedImportToken || "");

    let active = true;
    materialService.getCompanyOptions().then((opts) => {
      if (!active) return;
      setCompanyOptions(opts);
      if (opts.length > 0) setCompanyId(opts[0].id);
    });
    return () => { active = false; };
  }, [isOpen, initialStep]);

  useEffect(() => {
    if (isOpen && sharedImportToken) {
      setImportToken(sharedImportToken);
    }
  }, [isOpen, sharedImportToken]);

  if (!isOpen) return null;

  const prepareBulkUploadFile = async (
    rawFile: File
  ): Promise<{
    uploadFile: File;
    metaByRow: Record<number, { material_name?: string; project_name?: string; remarks?: string; resolved_material_id?: number }>;
  }> => {
    const metaByRow: Record<number, { material_name?: string; project_name?: string; remarks?: string; resolved_material_id?: number }> = {};
    try {
      const buffer = await rawFile.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) return { uploadFile: rawFile, metaByRow };
      const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[firstSheetName], { defval: "" });
      if (!Array.isArray(rawRows) || rawRows.length === 0) return { uploadFile: rawFile, metaByRow };

      const normalizedRows = rawRows.map((row, idx) => {
        const rawProjName = extractRowField(row, ["project_name", "project", "site_name", "site"]);
        const rawProjId = extractRowField(row, ["project_id", "site_id"]);
        const rawMatName = extractRowField(row, ["material_name", "material", "item_name"]);
        const rawMatId = extractRowField(row, ["material_id", "material_master_id", "item_id"]);
        const physCount = extractRowField(row, ["physical_count", "physical_stock", "closing_stock", "count", "quantity", "qty"]);
        const reconDate = extractRowField(row, ["reconciliation_date", "date", "stock_date"]);
        const remarks = extractRowField(row, ["remarks", "notes", "remark", "comment"]);

        // 1. Resolve Project ID & Project Name
        let resolvedPid: any = rawProjId;
        let resolvedProjName = String(rawProjName || "").trim();
        if (resolvedProjName) {
          const lowerProj = resolvedProjName.toLowerCase();
          const projMatch =
            projects.find((p) => (p.name || p.project_name || "").trim().toLowerCase() === lowerProj) ||
            projects.find((p) => (p.name || p.project_name || "").trim().toLowerCase().includes(lowerProj));
          if (projMatch) {
            resolvedPid = projMatch.id;
            resolvedProjName = projMatch.name || projMatch.project_name || resolvedProjName;
          }
        } else if (rawProjId !== "" && !Number.isNaN(Number(rawProjId))) {
          resolvedPid = Number(rawProjId);
          const projMatch = projects.find((p) => Number(p.id) === Number(rawProjId));
          if (projMatch) resolvedProjName = projMatch.name || projMatch.project_name || "";
        }

        const pidNum = Number(resolvedPid || 0);
        const scopedInventory = pidNum > 0 ? inventory.filter((m) => Number(m.project_id) === pidNum) : inventory;

        // 2. Resolve Material ID & Name (Prioritizing Material Name or Master Material ID strictly!)
        let resolvedMid: any = rawMatId;
        let resolvedMatName = String(rawMatName || "").trim();

        if (resolvedMatName) {
          const lowerMat = resolvedMatName.toLowerCase();
          const invByName =
            scopedInventory.find((m) => (m.material_name || "").trim().toLowerCase() === lowerMat) ||
            inventory.find((m) => (m.material_name || "").trim().toLowerCase() === lowerMat);
          if (invByName) {
            resolvedMid = invByName.id;
            resolvedMatName = invByName.material_name;
          } else {
            const masterMatch = masterMaterials.find(
              (mm: any) => ((mm.title || mm.name || mm.material_name || "").trim().toLowerCase()) === lowerMat
            );
            if (masterMatch) {
              const invByMaster =
                scopedInventory.find((m) => Number(m.material_master_id) === Number(masterMatch.id)) ||
                inventory.find((m) => Number(m.material_master_id) === Number(masterMatch.id));
              if (invByMaster) {
                resolvedMid = invByMaster.id;
                resolvedMatName = invByMaster.material_name;
              } else {
                resolvedMid = Number(masterMatch.id);
                resolvedMatName = masterMatch.title || masterMatch.name || masterMatch.material_name || resolvedMatName;
              }
            }
          }
        } else if (rawMatId !== "" && !Number.isNaN(Number(rawMatId))) {
          const numId = Number(rawMatId);
          const masterRec = masterMaterials.find((mm: any) => Number(mm.id) === numId);
          const masterTitle = String(masterRec?.title || masterRec?.name || masterRec?.material_name || "").trim();

          // Check master mapping first so e.g. Master Material ID 9 ("Portland Cement") resolves to "Portland Cement", NOT unrelated Inventory ID 9 ("Binding Wire")
          const invByMaster =
            scopedInventory.find((m) => Number(m.material_master_id) === numId) ||
            (masterTitle
              ? scopedInventory.find((m) => (m.material_name || "").trim().toLowerCase() === masterTitle.toLowerCase())
              : undefined) ||
            inventory.find((m) => Number(m.material_master_id) === numId) ||
            (masterTitle
              ? inventory.find((m) => (m.material_name || "").trim().toLowerCase() === masterTitle.toLowerCase())
              : undefined);

          if (invByMaster) {
            resolvedMid = invByMaster.id;
            resolvedMatName = invByMaster.material_name || masterTitle;
          } else if (masterTitle) {
            resolvedMid = numId;
            resolvedMatName = masterTitle;
          } else {
            const invDirect = scopedInventory.find((m) => Number(m.id) === numId) || inventory.find((m) => Number(m.id) === numId);
            if (invDirect) {
              resolvedMid = invDirect.id;
              resolvedMatName = invDirect.material_name;
            }
          }
        }

        const formattedDate =
          typeof reconDate === "number"
            ? (() => {
                const parsed = XLSX.SSF.parse_date_code(reconDate);
                return parsed
                  ? `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`
                  : reconDate;
              })()
            : String(reconDate || "").trim();

        metaByRow[idx + 1] = {
          material_name: resolvedMatName || undefined,
          project_name: resolvedProjName || undefined,
          remarks: String(remarks || "").trim() || undefined,
          resolved_material_id: !Number.isNaN(Number(resolvedMid)) ? Number(resolvedMid) : undefined,
        };

        return {
          project_id: pidNum || resolvedPid,
          material_id: !Number.isNaN(Number(resolvedMid)) ? Number(resolvedMid) : resolvedMid,
          physical_count: physCount,
          reconciliation_date: formattedDate,
          remarks: String(remarks || ""),
        };
      });

      const outWb = XLSX.utils.book_new();
      const outSheet = XLSX.utils.json_to_sheet(normalizedRows);
      XLSX.utils.book_append_sheet(outWb, outSheet, "Sheet1");
      const wbArray = XLSX.write(outWb, { bookType: "xlsx", type: "array" });
      const outName = rawFile.name.replace(/\.[^/.]+$/, "") + ".xlsx";
      const normalizedFile = new File([wbArray], outName, {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      return { uploadFile: normalizedFile, metaByRow };
    } catch {
      return { uploadFile: rawFile, metaByRow };
    }
  };

  // POST /api/v1/daily-stock/bulk-upload/preview?company_id=... (file)
  const handlePreview = async (e?: React.FormEvent, fileOverride?: File) => {
    if (e) e.preventDefault();
    const file = fileOverride || selectedFile;
    if (!file) {
      setErrorMsg("File is required.");
      return;
    }
    setServerPreviewErrors([]);
    setErrorMsg("");
    setIsPreviewing(true);

    try {
      const { uploadFile, metaByRow } = await prepareBulkUploadFile(file);
      setResolvedRowMeta(metaByRow);
      const preview = await materialService.previewDailyStockBulk(uploadFile, companyId || undefined);
      const token = preview.import_token || "";
      setImportToken(token);
      if (token && onImportTokenGenerated) onImportTokenGenerated(token);
      const enrichedRows = (Array.isArray(preview.preview_rows) ? preview.preview_rows : []).map((row) => {
        const meta = metaByRow[row.row_number];
        return {
          ...row,
          material_name: meta?.material_name || row.material_name,
        };
      });
      setPreviewRows(enrichedRows);
      setServerPreviewErrors(Array.isArray(preview.errors) ? preview.errors : []);

      if (preview.valid_rows > 0) {
        toast.success(`Validated ${preview.valid_rows} of ${preview.total_rows} daily stock rows.`);
      } else if (preview.invalid_rows > 0) {
        toast.error(`${preview.invalid_rows} invalid rows found in uploaded file.`);
      }
    } catch (err: any) {
      const msg = err?.message || "Failed to validate daily stock file.";
      setErrorMsg(msg);
      toast.error(msg);
      setPreviewRows([]);
    } finally {
      setIsPreviewing(false);
    }
  };

  // POST /api/v1/daily-stock/bulk-upload/commit ({ import_token, company_id })
  const handleCommit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importToken.trim()) {
      setErrorMsg("Import Token is required.");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await materialService.commitDailyStockBulk(importToken.trim(), companyId || undefined);
      toast.success(res.message || `Committed ${res.committed_count} daily stock entries!`);
      if (onImportTokenGenerated) onImportTokenGenerated("");
      if (onBulkCommitted) await onBulkCommitted();
      onClose();
    } catch (err: any) {
      const msg = err?.message || "Failed to commit bulk daily stock upload.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const validPreviewCount = previewRows.filter((r) => r.is_valid).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">
                {step === "preview" ? "Preview Bulk Daily Stock" : "Commit Bulk Daily Stock"}
              </h2>
              <p className="text-xs text-slate-500">
                {step === "preview"
                  ? "Validates bulk daily stock file and returns preview with single-use commit token"
                  : "Commits validated bulk daily stock entries using single-use import token"}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200/50">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {step === "preview" ? (
            <form onSubmit={(e) => handlePreview(e)} className="space-y-4">
              {/* Exact Preview Fields (Image 4): company_id (query), file (required) */}
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                    Company
                  </label>
                  <select
                    value={companyId || ""}
                    onChange={(e) => setCompanyId(Number(e.target.value))}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
                  >
                    <option value="">Select Company</option>
                    {companyOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                    File <span className="text-rose-500">*</span>
                  </label>
                  <label className="w-full px-4 py-4 bg-slate-50 border-2 border-dashed border-slate-200 hover:border-indigo-500 rounded-2xl text-sm font-bold text-slate-700 flex items-center justify-center gap-2.5 cursor-pointer">
                    {isPreviewing ? (
                      <Loader2 className="w-5 h-5 text-indigo-600 shrink-0 animate-spin" />
                    ) : (
                      <Upload className="w-5 h-5 text-indigo-600 shrink-0" />
                    )}
                    <span className="truncate">
                      {isPreviewing ? "Validating on server..." : selectedFile?.name || "Choose .xlsx / .csv file..."}
                    </span>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setSelectedFile(f);
                        handlePreview(undefined, f);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {serverPreviewErrors.length > 0 && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs space-y-1">
                  {serverPreviewErrors.map((err, i) => (
                    <p key={i} className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{err}</span>
                    </p>
                  ))}
                </div>
              )}

              {importToken && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-1">
                  <div className="font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Validated ({validPreviewCount} valid rows) — Import Token generated:</span>
                  </div>
                  <p className="font-mono font-black text-slate-900 break-all bg-white px-2.5 py-1.5 rounded-lg border border-emerald-200">
                    {importToken}
                  </p>
                </div>
              )}

              {previewRows.length > 0 && (
                <div className="border border-slate-200 rounded-2xl overflow-hidden max-h-56 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-800 font-bold uppercase sticky top-0">
                      <tr>
                        <th className="px-3 py-2.5">#</th>
                        <th className="px-3 py-2.5">Material</th>
                        <th className="px-3 py-2.5 text-right">Physical Count</th>
                        <th className="px-3 py-2.5">Date</th>
                        <th className="px-3 py-2.5">Remarks</th>
                        <th className="px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewRows.map((r) => {
                        const rowMeta = resolvedRowMeta[r.row_number];
                        const mat = inventory.find((m) => m.id === (rowMeta?.resolved_material_id ?? r.material_id));
                        return (
                          <tr key={r.row_number} className={r.is_valid ? "bg-emerald-50/30" : "bg-rose-50/50"}>
                            <td className="px-3 py-2 font-bold">{r.row_number}</td>
                            <td className="px-3 py-2 font-bold text-slate-900">
                              {rowMeta?.material_name || r.material_name || mat?.material_name || `Material #${r.material_id}`}
                            </td>
                            <td className="px-3 py-2 text-right font-black">{r.physical_count}</td>
                            <td className="px-3 py-2 text-slate-600">{r.reconciliation_date}</td>
                            <td className="px-3 py-2 text-slate-500 max-w-[160px] truncate" title={rowMeta?.remarks || (r as any).remarks || ""}>
                              {rowMeta?.remarks || (r as any).remarks || "—"}
                            </td>
                            <td className="px-3 py-2">
                              {r.is_valid ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                                </span>
                              ) : (
                                <span className="text-rose-700 font-bold">{r.errors?.join("; ") || "Invalid row"}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedFile || isPreviewing}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-50"
                >
                  {isPreviewing ? "Previewing..." : "Preview File"}
                </button>
                {importToken && (
                  <button
                    type="button"
                    onClick={() => setStep("commit")}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700"
                  >
                    Proceed to Commit →
                  </button>
                )}
              </div>
            </form>
          ) : (
            <form onSubmit={handleCommit} className="space-y-4">
              {/* Exact Commit Request Body Fields (Image 5): import_token, company_id */}
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                    Import Token <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={importToken}
                    onChange={(e) => setImportToken(e.target.value)}
                    placeholder="Enter import_token from Preview..."
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-800 outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                    Company
                  </label>
                  <select
                    value={companyId || ""}
                    onChange={(e) => setCompanyId(Number(e.target.value))}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
                  >
                    <option value="">Select Company</option>
                    {companyOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!importToken.trim() || submitting}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submitting ? "Committing..." : "Commit Bulk Daily Stock"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default BulkDailyStockUploadModal;
