import React, { useState, useMemo, useEffect } from "react";
import type { Material, Supplier, POCreate, POLineItem } from "../../../types/material";
import { boqService } from "../../../services/boqService";
import { materialService } from "../../../services/materialService";
import { masterService } from "../../../services/masterService";
import { siteRequestService, type SiteRequestResponse } from "../../../services/siteRequestService";
import { Plus, Trash2, X, AlertTriangle } from "lucide-react";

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

  const addRow = () => setItems((prev) => [...prev, emptyItem()]);

  const removeRow = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      setErrorMsg("Please select Supplier.");
      return;
    }
    if (!isCompanyWide && !projectId) {
      setErrorMsg("Please select Project.");
      return;
    }

    const validItems = items.filter((r) => r.material_name.trim() !== "" && r.quantity !== "" && Number(r.quantity) > 0 && r.rate !== "" && Number(r.rate) >= 0);
    if (validItems.length === 0) {
      setErrorMsg("Please select/enter at least one item with material name, quantity > 0, and rate.");
      return;
    }
    if (overrunRequired && !overrunReason.trim()) {
      setErrorMsg("BOQ budget / BOM limit exceeded. Please enter Overrun Reason before submitting.");
      return;
    }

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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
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
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Supplier <span className="text-rose-500">*</span>
              </label>
              <select
                required
                value={supplierId || ""}
                onChange={(e) => setSupplierId(Number(e.target.value))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
              >
                <option value="" disabled>Select Supplier</option>
                {suppliers.map((s: any) => (
                  <option key={s.id ?? s.supplier_id} value={s.id ?? s.supplier_id}>
                    {s.name || s.supplier_name || s.contactPerson}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. project_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Project {!isCompanyWide && <span className="text-rose-500">*</span>}
              </label>
              <select
                required={!isCompanyWide}
                disabled={isCompanyWide}
                value={isCompanyWide ? "" : projectId || ""}
                onChange={(e) => {
                  setProjectId(Number(e.target.value));
                  setBoqItemId(0);
                  setSiteRequestId(0);
                }}
                className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary ${
                  isCompanyWide ? "opacity-60 cursor-not-allowed" : ""
                }`}
              >
                <option value="">{isCompanyWide ? "Company-wide (All Projects)" : "Select Project"}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || p.project_name}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. is_company_wide */}
            <div>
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
                  }
                }}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
              >
                <option value="false">False (Site-wise PO)</option>
                <option value="true">True (Company-wide Common PO)</option>
              </select>
            </div>

            {/* 5. boq_item_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                BOQ Item
              </label>
              <select
                disabled={isCompanyWide || !projectId}
                value={boqItemId || ""}
                onChange={(e) => setBoqItemId(Number(e.target.value))}
                className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary ${
                  isCompanyWide || !projectId ? "opacity-60 cursor-not-allowed" : ""
                }`}
              >
                <option value="">
                  {!projectId ? "Select Project First" : boqItems.length === 0 ? "No BOQ Items Found" : "Select BOQ Item"}
                </option>
                {boqItems.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.item_name || b.description || b.name}{b.unit ? ` (${b.unit})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* 6. site_request_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Site Request
              </label>
              <select
                disabled={isCompanyWide || !projectId}
                value={siteRequestId || ""}
                onChange={(e) => handleSiteRequestSelect(Number(e.target.value))}
                className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary ${
                  isCompanyWide || !projectId ? "opacity-60 cursor-not-allowed" : ""
                }`}
              >
                <option value="">
                  {!projectId ? "Select Project First" : siteRequests.length === 0 ? "No Site Requests Found" : "Select Site Request"}
                </option>
                {siteRequests.map((sr) => (
                  <option key={sr.id} value={sr.id}>
                    {sr.description} ({sr.quantity || 0} {sr.unit || "Units"})
                  </option>
                ))}
              </select>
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
                required={overrunRequired}
                value={overrunReason}
                onChange={(e) => setOverrunReason(e.target.value)}
                placeholder={overrunRequired ? "Enter reason for exceeding BOQ budget / BOM limit (max 500 chars)..." : "Optional reason if exceeding BOQ budget / BOM limit"}
                className={`w-full px-3 py-2.5 border rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary ${overrunRequired ? "bg-amber-50 border-amber-400 ring-2 ring-amber-200" : "bg-slate-50 border-slate-200"}`}
              />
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
                    <th className="px-3 py-3">Material Master</th>
                    <th className="px-3 py-3">Material</th>
                    <th className="px-3 py-3">Material Name *</th>
                    <th className="px-3 py-3 w-24">Quantity *</th>
                    <th className="px-3 py-3 w-28">Rate *</th>
                    <th className="px-3 py-3 w-28">Unit *</th>
                    <th className="px-3 py-3 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((row, idx) => (
                    <tr key={idx}>
                      {/* 1. material_master_id */}
                      <td className="px-3 py-2.5 min-w-[180px]">
                        <select
                          value={row.material_master_id || ""}
                          onChange={(e) => handleMasterPick(idx, Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none focus:border-primary"
                        >
                          <option value="">Select Material Master</option>
                          {effectiveMasters.map((mm: any) => (
                            <option key={mm.id} value={mm.id}>
                              {mm.title || mm.name || mm.material_name}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* 2. material_id */}
                      <td className="px-3 py-2.5 min-w-[180px]">
                        <select
                          value={row.material_id || ""}
                          onChange={(e) => handleInventoryMaterialPick(idx, Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none focus:border-primary"
                        >
                          <option value="">Select Material</option>
                          {projectMaterials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.material_name || m.material_master_name}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* 3. material_name */}
                      <td className="px-3 py-2.5 min-w-[170px]">
                        <input
                          type="text"
                          required
                          value={row.material_name}
                          onChange={(e) => updateRow(idx, { material_name: e.target.value })}
                          placeholder="Material Name"
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none focus:border-primary"
                        />
                      </td>

                      {/* 4. quantity */}
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min={0.01}
                          step="any"
                          required
                          placeholder="Qty"
                          value={row.quantity}
                          onChange={(e) => updateRow(idx, { quantity: e.target.value === "" ? "" : Math.max(0, Number(e.target.value)) })}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none focus:border-primary"
                        />
                      </td>

                      {/* 5. rate */}
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          required
                          placeholder="Rate"
                          value={row.rate}
                          onChange={(e) => updateRow(idx, { rate: e.target.value === "" ? "" : Math.max(0, Number(e.target.value)) })}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none focus:border-primary"
                        />
                      </td>

                      {/* 6. unit */}
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          required
                          value={row.unit}
                          onChange={(e) => updateRow(idx, { unit: e.target.value })}
                          placeholder="Unit"
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none focus:border-primary"
                        />
                      </td>

                      <td className="px-3 py-2.5 text-right">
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
                  ))}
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
