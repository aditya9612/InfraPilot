import React, { useState, useMemo, useEffect } from "react";
import type { Material, Supplier, POCreate, POLineItem } from "../../../types/material";
import { parseNonNegativeInput } from "../../../utils/numberInput";
import { boqService } from "../../../services/boqService";
import { materialService } from "../../../services/materialService";
import { masterService } from "../../../services/masterService";
import { siteRequestService, type SiteRequestResponse } from "../../../services/siteRequestService";
import { Plus, Trash2, X, AlertTriangle } from "lucide-react";
import { CustomSelect } from "../../common/CustomDropdown";

interface CreatePOModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: POCreate) => Promise<void>;
  suppliers: Supplier[];
  projects: any[];
  inventory: Material[];
  masterMaterials?: any[];
}

interface DraftPOItem {
  material_master_id: number;
  material_id: number;
  material_name: string;
  quantity: number | "";
  rate: number | "";
  unit: string;
}

const emptyItem = (): DraftPOItem => ({
  material_master_id: 0,
  material_id: 0,
  material_name: "",
  quantity: "",
  rate: "",
  unit: "",
});

const CreatePOModal: React.FC<CreatePOModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  suppliers,
  projects,
  inventory,
  masterMaterials = [],
}) => {
  const [companyId, setCompanyId] = useState<number>(0);
  const [companyOptions, setCompanyOptions] = useState<Array<{ id: number; name: string }>>([]);
  const [supplierId, setSupplierId] = useState<number>(0);
  const [projectId, setProjectId] = useState<number>(0);
  const [isCompanyWide, setIsCompanyWide] = useState<boolean>(false);
  const [boqItemId, setBoqItemId] = useState<number>(0);
  const [siteRequestId, setSiteRequestId] = useState<number>(0);
  const [poNumber, setPoNumber] = useState<string>("");
  const [overrunReason, setOverrunReason] = useState<string>("");
  const [overrunRequired, setOverrunRequired] = useState<boolean>(false);
  const [items, setItems] = useState<DraftPOItem[]>([emptyItem()]);

  const [boqItems, setBoqItems] = useState<any[]>([]);
  const [siteRequests, setSiteRequests] = useState<SiteRequestResponse[]>([]);
  const [localMasters, setLocalMasters] = useState<any[]>([]);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<{
    supplier?: string;
    project?: string;
    overrunReason?: string;
  }>({});
  const [itemErrors, setItemErrors] = useState<
    Record<number, { material_name?: string; quantity?: string; rate?: string; unit?: string }>
  >({});
  const [loading, setLoading] = useState<boolean>(false);

  const resetForm = () => {
    setSupplierId(0);
    setProjectId(0);
    setIsCompanyWide(false);
    setBoqItemId(0);
    setSiteRequestId(0);
    setPoNumber("");
    setOverrunReason("");
    setOverrunRequired(false);
    setItems([emptyItem()]);
    setErrorMsg("");
    setFieldErrors({});
    setItemErrors({});
  };

  useEffect(() => {
    if (!isOpen) return;
    resetForm();

    let active = true;
    materialService.getCompanyOptions().then((opts) => {
      if (!active) return;
      setCompanyOptions(opts);
      if (opts.length > 0) setCompanyId(opts[0].id);
    });

    if (masterMaterials.length === 0) {
      masterService
        .getEntities("materials")
        .then((res: any) => {
          const list = Array.isArray(res) ? res : res?.items || res?.data || [];
          if (active) setLocalMasters(list);
        })
        .catch(() => { if (active) setLocalMasters([]); });
    }
    return () => { active = false; };
  }, [isOpen, masterMaterials.length]);

  useEffect(() => {
    if (!isOpen) return;
    if (!isCompanyWide && projectId > 0) {
      let active = true;

      boqService
        .getBoqsByProject(projectId)
        .then((res: any) => {
          if (!active) return;
          const list = Array.isArray(res) ? res : res?.items || res?.boq_items || res?.data || [];
          setBoqItems(list);
        })
        .catch(() => {
          if (active) setBoqItems([]);
        });

      siteRequestService
        .getRequests(projectId)
        .then((res) => {
          if (!active) return;
          const list = (Array.isArray(res) ? res : []).filter(
            (r) => !r.request_type || r.request_type === "Material"
          );
          list.sort((a, b) => (a.status === "Approved" ? -1 : b.status === "Approved" ? 1 : 0));
          setSiteRequests(list);
        })
        .catch(() => {
          if (active) setSiteRequests([]);
        });

      return () => {
        active = false;
      };
    } else {
      setBoqItems([]);
      setSiteRequests([]);
      setBoqItemId(0);
      setSiteRequestId(0);
    }
  }, [isOpen, isCompanyWide, projectId]);

  const effectiveMasters = masterMaterials.length > 0 ? masterMaterials : localMasters;

  const projectMaterials = useMemo(() => {
    const filtered = inventory.filter((m) => {
      const matchProj = isCompanyWide || !projectId || m.project_id === projectId;
      const matchSup = !supplierId || !m.supplier_id || m.supplier_id === supplierId;
      return matchProj && matchSup;
    });
    return filtered.length > 0 ? filtered : inventory;
  }, [inventory, isCompanyWide, projectId, supplierId]);

  if (!isOpen) return null;

  const updateRow = (index: number, patch: Partial<DraftPOItem>) => {
    setItems((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const handleMasterPick = (index: number, masterId: number) => {
    const mm = effectiveMasters.find((m: any) => Number(m.id) === masterId);
    if (!mm) {
      updateRow(index, { material_master_id: 0 });
      return;
    }
    const masterName = mm.title || mm.name || mm.material_name || "";
    const matchedInv = projectMaterials.find(
      (inv) =>
        Number(inv.material_master_id || 0) === masterId ||
        (inv.material_name || "").toLowerCase() === masterName.toLowerCase()
    );
    updateRow(index, {
      material_master_id: masterId,
      material_id: matchedInv ? Number(matchedInv.id) : items[index]?.material_id || 0,
      material_name: masterName,
      unit: mm.unit_name || mm.unit || matchedInv?.unit_name || matchedInv?.unit || items[index]?.unit || "Units",
      rate: (() => {
        const r = Number(matchedInv?.purchase_rate || matchedInv?.avg_rate || mm.standard_rate || mm.rate || 0);
        return r > 0 ? r : (items[index]?.rate ?? "");
      })(),
    });
  };

  const handleInventoryMaterialPick = (index: number, matId: number) => {
    const mat = projectMaterials.find((m) => Number(m.id) === matId);
    if (!mat) {
      updateRow(index, { material_id: 0 });
      return;
    }
    let resolvedMasterId = Number(mat.material_master_id || 0);
    if (!resolvedMasterId && effectiveMasters.length > 0) {
      const matchedMaster = effectiveMasters.find(
        (mm: any) =>
          (mm.title || mm.name || mm.material_name || "").toLowerCase() ===
          (mat.material_name || "").toLowerCase()
      );
      if (matchedMaster) resolvedMasterId = Number(matchedMaster.id || 0);
    }
    updateRow(index, {
      material_id: Number(mat.id),
      material_master_id: resolvedMasterId || items[index]?.material_master_id || 0,
      material_name: mat.material_name || mat.material_master_name || "",
      unit: mat.unit_name || mat.unit || "Units",
      rate: (() => {
        const r = Number(mat.purchase_rate || mat.avg_rate || 0);
        return r > 0 ? r : (items[index]?.rate ?? "");
      })(),
    });
  };

  const handleSiteRequestSelect = (srId: number) => {
    setSiteRequestId(srId);
    const sr = siteRequests.find((r) => r.id === srId);
    if (!sr) return;
    if (sr.boq_item_id) setBoqItemId(Number(sr.boq_item_id));

    if (sr.items && sr.items.length > 0) {
      setItems(
        sr.items.map((it) => {
          const mm = effectiveMasters.find((m: any) => Number(m.id) === Number(it.material_master_id));
          const inv = projectMaterials.find(
            (m) =>
              Number(m.material_master_id || 0) === Number(it.material_master_id) ||
              (m.material_name || "").toLowerCase() === (it.description || "").toLowerCase()
          );
          return {
            material_master_id: Number(it.material_master_id || inv?.material_master_id || 0),
            material_id: Number(inv?.id || 0),
            material_name: mm?.title || mm?.name || inv?.material_name || it.description || "",
            quantity: Number(it.quantity) > 0 ? Number(it.quantity) : "",
            rate: Number(inv?.purchase_rate || inv?.avg_rate || 0) > 0 ? Number(inv?.purchase_rate || inv?.avg_rate) : "",
            unit: it.unit || mm?.unit || inv?.unit_name || inv?.unit || "Units",
          };
        })
      );
    } else {
      const mm = effectiveMasters.find((m: any) => Number(m.id) === Number(sr.material_master_id));
      const inv = projectMaterials.find(
        (m) =>
          Number(m.material_master_id || 0) === Number(sr.material_master_id) ||
          (m.material_name || "").toLowerCase() === (sr.description || "").toLowerCase()
      );
      setItems([
        {
          material_master_id: Number(sr.material_master_id || inv?.material_master_id || 0),
          material_id: Number(inv?.id || 0),
          material_name: mm?.title || mm?.name || inv?.material_name || sr.description || "",
          quantity: Number(sr.quantity) > 0 ? Number(sr.quantity) : "",
          rate: Number(inv?.purchase_rate || inv?.avg_rate || 0) > 0 ? Number(inv?.purchase_rate || inv?.avg_rate) : "",
          unit: sr.unit || mm?.unit || inv?.unit_name || inv?.unit || "Units",
        },
      ]);
    }
  };

  const clearRowFieldErrors = (index: number, keys: Array<"material_name" | "quantity" | "rate" | "unit">) => {
    setItemErrors((prev) => {
      const existing = prev[index];
      if (!existing) return prev;
      const updated = { ...existing };
      keys.forEach((k) => { delete updated[k]; });
      if (Object.keys(updated).length === 0) {
        const next = { ...prev };
        delete next[index];
        return next;
      }
      return { ...prev, [index]: updated };
    });
  };

  const addRow = () => setItems((prev) => [...prev, emptyItem()]);

  const removeRow = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
    setItemErrors((prev) => {
      const next: Record<number, { material_name?: string; quantity?: string; rate?: string; unit?: string }> = {};
      Object.entries(prev).forEach(([k, v]) => {
        const n = Number(k);
        if (n < index) next[n] = v;
        else if (n > index) next[n - 1] = v;
      });
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const nextFieldErrors: { supplier?: string; project?: string; overrunReason?: string } = {};
    if (!supplierId) {
      nextFieldErrors.supplier = "Please select a supplier.";
    }
    if (!isCompanyWide && !projectId) {
      nextFieldErrors.project = "Please select a project.";
    }
    if (overrunRequired && !overrunReason.trim()) {
      nextFieldErrors.overrunReason = "Overrun reason is required when exceeding BOQ budget / BOM limit.";
    }

    const nextItemErrors: Record<number, { material_name?: string; quantity?: string; rate?: string; unit?: string }> = {};
    items.forEach((row, idx) => {
      const rowErr: { material_name?: string; quantity?: string; rate?: string; unit?: string } = {};
      if (!row.material_name.trim()) {
        rowErr.material_name = "Material name is required.";
      }
      if (row.quantity === "" || Number(row.quantity) <= 0) {
        rowErr.quantity = "Qty > 0 required.";
      }
      if (row.rate === "" || Number(row.rate) < 0) {
        rowErr.rate = "Valid rate required.";
      }
      if (!row.unit.trim()) {
        rowErr.unit = "Unit is required.";
      }
      if (Object.keys(rowErr).length > 0) {
        nextItemErrors[idx] = rowErr;
      }
    });

    if (Object.keys(nextFieldErrors).length > 0 || Object.keys(nextItemErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setItemErrors(nextItemErrors);
      setErrorMsg("Please fill in all highlighted mandatory fields before submitting.");
      return;
    }

    setFieldErrors({});
    setItemErrors({});
    const validItems = items;

    setLoading(true);
    try {
      const formattedItems: Omit<POLineItem, "id" | "received_qty" | "pending_balance_qty">[] = validItems.map((r) => ({
        material_master_id: r.material_master_id ? Number(r.material_master_id) : null,
        material_id: r.material_id ? Number(r.material_id) : 0,
        material_name: r.material_name.trim(),
        unit: r.unit.trim() || "Units",
        ordered_qty: Number(r.quantity),
        rate: Number(r.rate),
        line_total: Number((Number(r.quantity) * Number(r.rate)).toFixed(2)),
      }));

      const primary = validItems[0];
      const payload: POCreate = {
        company_id: companyId || undefined,
        supplier_id: supplierId,
        project_id: isCompanyWide ? null : projectId,
        is_company_wide: isCompanyWide,
        po_type: isCompanyWide ? "COMMON" : "SITE_WISE",
        boq_item_id: !isCompanyWide && boqItemId ? boqItemId : null,
        site_request_id: !isCompanyWide && siteRequestId ? siteRequestId : null,
        po_number: poNumber.trim() || undefined,
        overrun_reason: overrunReason.trim() || null,
        material_id: primary.material_id || primary.material_master_id || 0,
        quantity: validItems.reduce((s, x) => s + Number(x.quantity), 0),
        rate: Number(primary.rate),
        items: formattedItems,
      };

      setErrorMsg("");
      await onSubmit(payload);
      resetForm();
      onClose();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      const msg =
        typeof detail === "string"
          ? detail
          : detail?.message
          ? detail.message
          : Array.isArray(detail)
          ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(", ")
          : err?.message || "Failed to create Purchase Order.";
      if (/exceeds remaining boq|boq budget|boq bom|overrun_reason|overrun reason/i.test(msg)) {
        setOverrunRequired(true);
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-indigo-50/50">
          <div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">Create Purchase Order (PO)</h2>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 rounded-xl transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Request Body Top-Level Fields in Exact Sequence */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* 1. company_id */}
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

            {/* 2. supplier_id */}
            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Supplier <span className="text-rose-500">*</span>
              </label>
              <CustomSelect
                value={supplierId ? String(supplierId) : ""}
                onChange={(val) => {
                  setSupplierId(val ? Number(val) : 0);
                  setFieldErrors((prev) => ({ ...prev, supplier: undefined }));
                  if (errorMsg) setErrorMsg("");
                }}
                options={[
                  { id: "", label: "Select Supplier" },
                  ...suppliers.map((s: any) => ({
                    id: String(s.id ?? s.supplier_id),
                    label: s.name || s.supplier_name || s.contactPerson || "Supplier",
                  })),
                ]}
                placeholder="Select Supplier"
                searchable={suppliers.length > 6}
                placement="bottom"
                maxHeight="max-h-44"
                error={Boolean(fieldErrors.supplier)}
              />
              {fieldErrors.supplier && (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">{fieldErrors.supplier}</p>
              )}
            </div>

            {/* 3. project_id */}
            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Project {!isCompanyWide && <span className="text-rose-500">*</span>}
              </label>
              <CustomSelect
                disabled={isCompanyWide}
                value={isCompanyWide ? "" : projectId ? String(projectId) : ""}
                onChange={(val) => {
                  setProjectId(val ? Number(val) : 0);
                  setBoqItemId(0);
                  setSiteRequestId(0);
                  setFieldErrors((prev) => ({ ...prev, project: undefined }));
                  if (errorMsg) setErrorMsg("");
                }}
                options={[
                  { id: "", label: isCompanyWide ? "Company-wide (All Projects)" : "Select Project" },
                  ...projects.map((p) => ({
                    id: String(p.id),
                    label: p.name || p.project_name || `Project #${p.id}`,
                  })),
                ]}
                placeholder={isCompanyWide ? "Company-wide (All Projects)" : "Select Project"}
                searchable={projects.length > 6}
                placement="bottom"
                maxHeight="max-h-44"
                error={!isCompanyWide && Boolean(fieldErrors.project)}
              />
              {!isCompanyWide && fieldErrors.project && (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">{fieldErrors.project}</p>
              )}
            </div>

            {/* 4. is_company_wide */}
            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Is Company Wide
              </label>
              <select
                value={isCompanyWide ? "true" : "false"}
                onChange={(e) => {
                  const wide = e.target.value === "true";
                  setIsCompanyWide(wide);
                  if (wide) {
                    setProjectId(0);
                    setBoqItemId(0);
                    setSiteRequestId(0);
                    setFieldErrors((prev) => ({ ...prev, project: undefined }));
                  }
                }}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
              >
                <option value="false">False (Site-wise PO)</option>
                <option value="true">True (Company-wide Common PO)</option>
              </select>
            </div>

            {/* 5. boq_item_id */}
            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                BOQ Item
              </label>
              <CustomSelect
                disabled={isCompanyWide || !projectId}
                value={boqItemId ? String(boqItemId) : ""}
                onChange={(val) => setBoqItemId(val ? Number(val) : 0)}
                options={[
                  {
                    id: "",
                    label: !projectId
                      ? "Select Project First"
                      : boqItems.length === 0
                      ? "No BOQ Items Found"
                      : "Select BOQ Item",
                  },
                  ...boqItems.map((b: any) => ({
                    id: String(b.id),
                    label: `${b.item_name || b.item_description || b.description || b.name}${b.unit ? ` (${b.unit})` : ""}`,
                  })),
                ]}
                placeholder={!projectId ? "Select Project First" : boqItems.length === 0 ? "No BOQ Items Found" : "Select BOQ Item"}
                searchable={boqItems.length > 6}
                placement="bottom"
                maxHeight="max-h-36"
              />
            </div>

            {/* 6. site_request_id */}
            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Site Request
              </label>
              <CustomSelect
                disabled={isCompanyWide || !projectId}
                value={siteRequestId ? String(siteRequestId) : ""}
                onChange={(val) => {
                  const id = val ? Number(val) : 0;
                  handleSiteRequestSelect(id);
                  if (id > 0) setItemErrors({});
                }}
                options={[
                  {
                    id: "",
                    label: !projectId
                      ? "Select Project First"
                      : siteRequests.length === 0
                      ? "No Site Requests Found"
                      : "Select Site Request",
                  },
                  ...siteRequests.map((sr) => {
                    const cleanDesc = (sr.description || "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
                    return {
                      id: String(sr.id),
                      label: `${cleanDesc || `Request #${sr.id}`} (${sr.quantity || 0} ${sr.unit || "Units"})`,
                    };
                  }),
                ]}
                placeholder={!projectId ? "Select Project First" : siteRequests.length === 0 ? "No Site Requests Found" : "Select Site Request"}
                searchable={siteRequests.length > 5}
                placement="bottom"
                maxHeight="max-h-28"
              />
            </div>

            {/* 7. po_number */}
            <div className="md:col-span-1">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                PO Number
              </label>
              <input
                type="text"
                value={poNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                placeholder="Enter PO Number"
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
              />
            </div>

            {/* 8. overrun_reason */}
            <div className="md:col-span-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Overrun Reason {overrunRequired ? <span className="text-rose-500">* (Required for BOQ Overrun)</span> : <span className="text-slate-400 font-normal normal-case">(Optional)</span>}
              </label>
              <input
                type="text"
                maxLength={500}
                value={overrunReason}
                onChange={(e) => {
                  setOverrunReason(e.target.value);
                  if (fieldErrors.overrunReason && e.target.value.trim()) {
                    setFieldErrors((prev) => ({ ...prev, overrunReason: undefined }));
                  }
                }}
                placeholder={overrunRequired ? "Enter reason for exceeding BOQ budget / BOM limit (max 500 chars)..." : "Optional reason if exceeding BOQ budget / BOM limit"}
                className={`w-full px-3 py-2.5 border rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary ${
                  fieldErrors.overrunReason
                    ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15"
                    : overrunRequired
                    ? "bg-amber-50 border-amber-400 ring-2 ring-amber-200"
                    : "bg-slate-50 border-slate-200"
                }`}
              />
              {fieldErrors.overrunReason && (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">{fieldErrors.overrunReason}</p>
              )}
            </div>
          </div>

          {/* 8. items[] in Exact Sequence */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">Items</h3>
              <button
                type="button"
                onClick={addRow}
                className="px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary hover:text-white rounded-xl text-xs font-bold flex items-center gap-1 transition-all"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-3 whitespace-nowrap">Material Master</th>
                    <th className="px-3 py-3 whitespace-nowrap">Material</th>
                    <th className="px-3 py-3 min-w-[170px] whitespace-nowrap">Material Name <span className="text-rose-500">*</span></th>
                    <th className="px-3 py-3 min-w-[115px] whitespace-nowrap">Quantity <span className="text-rose-500">*</span></th>
                    <th className="px-3 py-3 min-w-[110px] whitespace-nowrap">Rate <span className="text-rose-500">*</span></th>
                    <th className="px-3 py-3 min-w-[110px] whitespace-nowrap">Unit <span className="text-rose-500">*</span></th>
                    <th className="px-3 py-3 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((row, idx) => {
                    const rowErr = itemErrors[idx] || {};
                    return (
                    <tr key={idx}>
                      {/* 1. material_master_id */}
                      <td className="px-3 py-2.5 align-top min-w-[200px]">
                        <CustomSelect
                          value={row.material_master_id || ""}
                          onChange={(val) => {
                            handleMasterPick(idx, Number(val) || 0);
                            clearRowFieldErrors(idx, ["material_name", "rate", "unit"]);
                          }}
                          options={[
                            { id: "", label: "Select Material Master" },
                            ...effectiveMasters.map((mm: any) => ({
                              id: mm.id,
                              label: mm.title || mm.name || mm.material_name || `Master #${mm.id}`,
                            })),
                          ]}
                          placeholder="Select Material Master"
                          searchable
                          placement="bottom"
                          maxHeight="max-h-48"
                          portal
                        />
                      </td>

                      {/* 2. material_id */}
                      <td className="px-3 py-2.5 align-top min-w-[200px]">
                        <CustomSelect
                          value={row.material_id || ""}
                          onChange={(val) => {
                            handleInventoryMaterialPick(idx, Number(val) || 0);
                            clearRowFieldErrors(idx, ["material_name", "rate", "unit"]);
                          }}
                          options={[
                            { id: "", label: "Select Material" },
                            ...projectMaterials.map((m) => ({
                              id: m.id,
                              label: m.material_name || (m as any).material_master_name || `Material #${m.id}`,
                              badge: m.material_code || undefined,
                            })),
                          ]}
                          placeholder="Select Material"
                          searchable
                          placement="bottom"
                          maxHeight="max-h-48"
                          portal
                        />
                      </td>

                      {/* 3. material_name */}
                      <td className="px-3 py-2.5 align-top min-w-[170px]">
                        <input
                          type="text"
                          value={row.material_name}
                          onChange={(e) => {
                            updateRow(idx, { material_name: e.target.value });
                            if (e.target.value.trim()) clearRowFieldErrors(idx, ["material_name"]);
                          }}
                          placeholder="Material Name"
                          className={`w-full px-2.5 py-2 border rounded-lg font-bold text-slate-800 outline-none ${
                            rowErr.material_name
                              ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15 focus:border-rose-500"
                              : "bg-slate-50 border-slate-200 focus:border-primary"
                          }`}
                        />
                        {rowErr.material_name && (
                          <p className="mt-1 text-[10px] font-semibold text-rose-600 leading-tight">{rowErr.material_name}</p>
                        )}
                      </td>

                      {/* 4. quantity */}
                      <td className="px-3 py-2.5 align-top min-w-[115px]">
                        <input
                          type="number"
                          min={0.01}
                          step="any"
                          placeholder="Qty"
                          value={row.quantity}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => {
                            const nextVal = parseNonNegativeInput(e);
                            updateRow(idx, { quantity: nextVal });
                            if (nextVal !== "" && Number(nextVal) > 0) clearRowFieldErrors(idx, ["quantity"]);
                          }}
                          className={`w-full px-2.5 py-2 border rounded-lg font-bold text-slate-800 outline-none ${
                            rowErr.quantity
                              ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15 focus:border-rose-500"
                              : "bg-slate-50 border-slate-200 focus:border-primary"
                          }`}
                        />
                        {rowErr.quantity && (
                          <p className="mt-1 text-[10px] font-semibold text-rose-600 leading-tight">{rowErr.quantity}</p>
                        )}
                      </td>

                      {/* 5. rate */}
                      <td className="px-3 py-2.5 align-top min-w-[110px]">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder="Rate"
                          value={row.rate}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => {
                            const nextVal = parseNonNegativeInput(e);
                            updateRow(idx, { rate: nextVal });
                            if (nextVal !== "" && Number(nextVal) >= 0) clearRowFieldErrors(idx, ["rate"]);
                          }}
                          className={`w-full px-2.5 py-2 border rounded-lg font-bold text-slate-800 outline-none ${
                            rowErr.rate
                              ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15 focus:border-rose-500"
                              : "bg-slate-50 border-slate-200 focus:border-primary"
                          }`}
                        />
                        {rowErr.rate && (
                          <p className="mt-1 text-[10px] font-semibold text-rose-600 leading-tight">{rowErr.rate}</p>
                        )}
                      </td>

                      {/* 6. unit */}
                      <td className="px-3 py-2.5 align-top min-w-[110px]">
                        <input
                          type="text"
                          value={row.unit}
                          onChange={(e) => {
                            updateRow(idx, { unit: e.target.value });
                            if (e.target.value.trim()) clearRowFieldErrors(idx, ["unit"]);
                          }}
                          placeholder="Unit"
                          className={`w-full px-2.5 py-2 border rounded-lg font-bold text-slate-800 outline-none ${
                            rowErr.unit
                              ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15 focus:border-rose-500"
                              : "bg-slate-50 border-slate-200 focus:border-primary"
                          }`}
                        />
                        {rowErr.unit && (
                          <p className="mt-1 text-[10px] font-semibold text-rose-600 leading-tight">{rowErr.unit}</p>
                        )}
                      </td>

                      <td className="px-3 py-2.5 align-top text-right">
                        <button
                          type="button"
                          disabled={items.length <= 1}
                          onClick={() => removeRow(idx)}
                          className="p-1.5 text-slate-400 hover:text-rose-500 disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 disabled:opacity-50"
            >
              {loading ? "Submitting..." : "Submit Purchase Order"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreatePOModal;
