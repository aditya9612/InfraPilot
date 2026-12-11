import { useState } from "react";
import { CheckCircle2, FileJson, FileSpreadsheet, Loader2, Upload, X } from "lucide-react";
import toast from "react-hot-toast";
import {
  masterService,
  type MaterialMasterBulkItem,
  type MaterialMasterBulkResult,
} from "../../../services/masterService";

interface BulkMaterialMasterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => Promise<void>;
  mode: "file" | "json";
}

const errorMessage = (error: unknown, fallback: string) => {
  const candidate = error as {
    response?: { data?: { detail?: unknown } };
    message?: string;
  } | null;
  const detail = candidate?.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => item && typeof item === "object" ? (item as { msg?: string; message?: string }).msg || (item as { message?: string }).message : "")
      .filter(Boolean);
    return messages.join("; ") || fallback;
  }
  return candidate?.message || fallback;
};

const getResultMessage = (result: MaterialMasterBulkResult) => {
  if (result.message) return result.message;
  const created = Number(result.created_count ?? result.created_items?.length ?? result.materials?.length ?? 0);
  const skipped = Number(result.skipped_count ?? 0);
  return `Imported ${created} material${created === 1 ? "" : "s"}${skipped ? `; skipped ${skipped} duplicate${skipped === 1 ? "" : "s"}` : ""}.`;
};

const BulkMaterialMasterModal = ({ isOpen, onClose, onImported, mode }: BulkMaterialMasterModalProps) => {
  const [file, setFile] = useState<File | null>(null);
  const [jsonRows, setJsonRows] = useState("");
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const parseRows = (): MaterialMasterBulkItem[] => {
    const parsed: unknown = JSON.parse(jsonRows);
    const rows = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object"
        ? ("items" in parsed ? parsed.items : "materials" in parsed ? parsed.materials : undefined)
        : undefined;
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new Error("Enter a non-empty JSON array of materials or an object with an items/materials array.");
    }
    return rows as MaterialMasterBulkItem[];
  };

  const handleSubmit = async () => {
    if (mode === "file" && !file) {
      toast.error("Choose an XLSX or CSV file to upload.");
      return;
    }

    let rows: MaterialMasterBulkItem[] | undefined;
    if (mode === "json") {
      try {
        rows = parseRows();
      } catch (error: unknown) {
        toast.error(errorMessage(error, "Enter valid material JSON."));
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const result = mode === "file"
        ? await masterService.bulkUploadMaterialFile(file as File, skipDuplicates)
        : await masterService.bulkCreateMaterials({
            items: rows as MaterialMasterBulkItem[],
            skip_duplicates: skipDuplicates,
          });
      toast.success(getResultMessage(result));
      await onImported();
      setFile(null);
      setJsonRows("");
      onClose();
    } catch (error: unknown) {
      toast.error(errorMessage(error, "Material Master bulk import failed."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">
                {mode === "file" ? "Upload Material Master File" : "Bulk Create Material Master"}
              </h2>
              <p className="text-xs text-slate-500">
                {mode === "file" ? "Upload an XLSX or CSV file." : "Create multiple catalog materials from JSON."}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close bulk upload" className="rounded-xl p-2 text-slate-400 hover:bg-slate-200/50 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {mode === "file" ? (
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 p-8 text-center transition-colors hover:border-primary">
              {isSubmitting ? <Loader2 className="mb-2 h-8 w-8 animate-spin text-primary" /> : <Upload className="mb-2 h-8 w-8 text-primary" />}
              <span className="text-sm font-bold text-slate-800">{file ? file.name : "Choose an XLSX or CSV file"}</span>
              <span className="mt-1 text-xs text-slate-500">The selected file is sent directly to the Material Master bulk-upload API.</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
                disabled={isSubmitting}
              />
            </label>
          ) : (
            <div className="space-y-2">
              <label htmlFor="material-master-bulk-json" className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Material rows JSON
              </label>
              <textarea
                id="material-master-bulk-json"
                value={jsonRows}
                onChange={(event) => setJsonRows(event.target.value)}
                disabled={isSubmitting}
                rows={11}
                placeholder={'[\n  {\n    "name": "Portland Cement",\n    "category": "Cement",\n    "unit_id": 1,\n    "brand": "Example",\n    "specification": "OPC 53 grade",\n    "hsn_code": "252329",\n    "default_rate": 380,\n    "minimum_stock_level": 50,\n    "is_active": true\n  }\n]'}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
              />
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <FileJson className="h-3.5 w-3.5" />
                Provide a JSON array, or an object containing an <code>items</code> (or <code>materials</code>) array.
              </p>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={skipDuplicates}
              onChange={(event) => setSkipDuplicates(event.target.checked)}
              disabled={isSubmitting}
              className="rounded border-slate-300 text-primary focus:ring-primary"
            />
            Skip duplicate materials
          </label>

          <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs text-blue-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Bulk import updates the reusable Material Master catalog; project inventory and stock-upload actions remain unchanged.</span>
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
          <button type="button" onClick={onClose} disabled={isSubmitting} className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
            Cancel
          </button>
          <button type="button" onClick={handleSubmit} disabled={isSubmitting} className="flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-white shadow-md shadow-primary/20 hover:bg-blue-600 disabled:opacity-50">
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isSubmitting ? "Importing..." : "Import materials"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default BulkMaterialMasterModal;
