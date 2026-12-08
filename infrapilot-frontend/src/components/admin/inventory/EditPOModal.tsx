import React, { useState, useMemo, useEffect } from "react";
import type { PurchaseOrder, Supplier, Material } from "../../../types/material";
import { parseNonNegativeInput } from "../../../utils/numberInput";
import { boqService } from "../../../services/boqService";
import { masterService } from "../../../services/masterService";
import { Plus, Trash2, X, AlertTriangle } from "lucide-react";

interface EditPOModalProps {
  isOpen: boolean;
  po: PurchaseOrder | null;
  onClose: () => void;
  onSubmit: (id: number, data: any) => Promise<void>;
  suppliers: Supplier[];
  projects: any[];
  inventory: Material[];
  masterMaterials?: any[];
}

interface DraftEditPOItem {
  material_master_id: number;
  material_id: number;
  material_name: string;
  quantity: number;
  rate: number;
  unit: string;
}

const emptyItem = (): DraftEditPOItem => ({
  material_master_id: 0,
  material_id: 0,
  material_name: "",
  quantity: 1,
  rate: 0,
  unit: "Units",
});

const EditPOModal: React.FC<EditPOModalProps> = ({
  isOpen,
  po,
  onClose,
  onSubmit,
  suppliers,
  projects,
  inventory,
  masterMaterials = [],
}) => {
  const [supplierId, setSupplierId] = useState<number>(0);
  const [projectId, setProjectId] = useState<number>(0);
  const [isCompanyWide, setIsCompanyWide] = useState<boolean>(false);
  const [boqItemId, setBoqItemId] = useState<number>(0);
  const [poNumber, setPoNumber] = useState<string>("");
  const [overrunReason, setOverrunReason] = useState<string>("");
  const [overrunRequired, setOverrunRequired] = useState<boolean>(false);
  const [items, setItems] = useState<DraftEditPOItem[]>([emptyItem()]);

  const [boqItems, setBoqItems] = useState<any[]>([]);
  const [localMasters, setLocalMasters] = useState<any[]>([]);
  const [loadingBoqs, setLoadingBoqs] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg("");
    if (masterMaterials.length === 0) {
      masterService
        .getEntities("materials")
        .then((res: any) => {
          const list = Array.isArray(res) ? res : res?.items || res?.data || [];
          setLocalMasters(list);
        })
        .catch(() => setLocalMasters([]));
    }
  }, [isOpen, masterMaterials.length]);

  useEffect(() => {
    if (!isOpen || !po) return;
    setSupplierId(po.supplier_id || 0);
    setProjectId(po.project_id || 0);
    setIsCompanyWide(Boolean(po.is_company_wide ?? (po.po_type === "COMMON" || !po.project_id)));
    setBoqItemId(po.boq_item_id || 0);
    setPoNumber(po.po_number || "");
    setOverrunReason(po.overrun_reason || "");
    setOverrunRequired(false);

    if (po.items && po.items.length > 0) {
      setItems(
        po.items.map((it: any) => ({
          material_master_id: Number(it.material_master_id || 0),
          material_id: Number(it.material_id || 0),
          material_name: it.material_name || po.material_name || "",
          quantity: Number(it.ordered_qty ?? it.quantity ?? 1),
          rate: Number(it.rate ?? po.rate ?? 0),
          unit: it.unit || "Units",
        }))
      );
    } else {
      const matchedInv = inventory.find(
        (m) => m.id === po.material_id || m.material_id === po.material_id
      );
      setItems([
        {
          material_master_id: Number(po.material_master_id || matchedInv?.material_master_id || 0),
          material_id: Number(po.material_id || 0),
          material_name: po.material_name || matchedInv?.material_name || "",
          quantity: Number(po.quantity || 1),
          rate: Number(po.rate || matchedInv?.purchase_rate || 0),
          unit: po.unit || matchedInv?.unit_name || matchedInv?.unit || "Units",
        },
      ]);
    }
  }, [isOpen, po, inventory]);

  useEffect(() => {
    if (!isOpen) return;
    if (!isCompanyWide && projectId > 0) {
      let active = true;
      setLoadingBoqs(true);
      boqService
        .getBoqsByProject(projectId)
        .then((res: any) => {
          if (!active) return;
          const list = Array.isArray(res) ? res : res?.items || res?.boq_items || res?.data || [];
          setBoqItems(list);
        })
        .catch(() => {
          if (active) setBoqItems([]);
        })
        .finally(() => {
          if (active) setLoadingBoqs(false);
        });
      return () => {
        active = false;
      };
    } else {
      setBoqItems([]);
      setBoqItemId(0);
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

  if (!isOpen || !po) return null;

  const updateRow = (index: number, patch: Partial<DraftEditPOItem>) => {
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
      rate: Number(matchedInv?.purchase_rate || matchedInv?.avg_rate || mm.standard_rate || mm.rate || items[index]?.rate || 0),
    });
  };

  const handleInventoryMaterialPick = (index: number, matId: number) => {
    const mat = projectMaterials.find((m) => Number(m.id) === matId || Number(m.material_id) === matId);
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
      rate: Number(mat.purchase_rate || mat.avg_rate || 0),
    });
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

    const validItems = items.filter((r) => r.material_name.trim() !== "" && Number(r.quantity) > 0);
    if (validItems.length === 0) {
      setErrorMsg("Please enter at least one item with material_name and quantity > 0.");
      return;
    }
    if (overrunRequired && !overrunReason.trim()) {
      setErrorMsg("BOQ budget / BOM limit exceeded. Please enter Overrun Reason before saving.");
      return;
    }

    const primary = validItems[0];
    setLoading(true);
    try {
      const payload = {
        supplier_id: supplierId,
        project_id: isCompanyWide ? null : projectId,
        is_company_wide: isCompanyWide,
        boq_item_id: !isCompanyWide && boqItemId ? boqItemId : null,
        po_number: poNumber.trim() || null,
        overrun_reason: overrunReason.trim() || null,
        items: validItems.map((r) => ({
          material_master_id: r.material_master_id ? Number(r.material_master_id) : null,
          material_id: r.material_id ? Number(r.material_id) : null,
          material_name: r.material_name.trim(),
          quantity: Number(r.quantity),
          rate: Number(r.rate),
          unit: r.unit.trim() || "Units",
        })),
        material_id: primary.material_id ? Number(primary.material_id) : null,
        material_master_id: primary.material_master_id ? Number(primary.material_master_id) : null,
        material_name: primary.material_name.trim(),
        quantity: validItems.reduce((s, x) => s + Number(x.quantity), 0),
        rate: Number(primary.rate),
        unit: primary.unit.trim() || "Units",
      };

      setErrorMsg("");
      await onSubmit(po.id, payload);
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
          : err?.message || "Failed to update Purchase Order.";
      if (/exceeds remaining boq|boq budget|boq bom|overrun_reason|overrun reason/i.test(msg)) {
        setOverrunRequired(true);
      }
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm transition-opacity font-inter">
      <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-indigo-50/50">
          <div>
            <h2 className="text-xl font-black text-indigo-900 tracking-tight">Edit Purchase Order</h2>
            <p className="text-xs text-indigo-400 mt-0.5 font-bold uppercase tracking-widest">
              {po.po_number || `PO-${po.id.toString().padStart(4, "0")}`} · {po.material_name}
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors">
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

          {/* Header Fields in Exact Sequence of PUT /purchase-orders/{po_id} */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* 1. supplier_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Supplier <span className="text-red-600 font-black">*</span>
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

            {/* 2. project_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Project {!isCompanyWide && <span className="text-red-600 font-black">*</span>}
              </label>
              <select
                required={!isCompanyWide}
                disabled={isCompanyWide}
                value={isCompanyWide ? "" : projectId || ""}
                onChange={(e) => {
                  setProjectId(Number(e.target.value));
                  setBoqItemId(0);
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

            {/* 3. is_company_wide */}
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
                  }
                }}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
              >
                <option value="false">False (Site-wise PO)</option>
                <option value="true">True (Company-wide Common PO)</option>
              </select>
            </div>

            {/* 4. boq_item_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                BOQ Item
              </label>
              <select
                disabled={isCompanyWide || !projectId || loadingBoqs}
                value={boqItemId || ""}
                onChange={(e) => setBoqItemId(Number(e.target.value))}
                className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary ${
                  isCompanyWide || !projectId || loadingBoqs ? "opacity-60 cursor-not-allowed" : ""
                }`}
              >
                <option value="">
                  {!projectId ? "Select Project First" : loadingBoqs ? "Loading BOQ items..." : boqItems.length === 0 ? "No BOQ Items Found" : "Select BOQ Item"}
                </option>
                {boqItems.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.item_name || b.description || b.name}{b.unit ? ` (${b.unit})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* 5. po_number */}
            <div>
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

            {/* 6. overrun_reason */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Overrun Reason {overrunRequired ? <span className="text-rose-500">* (Required for BOQ Overrun)</span> : <span className="text-slate-400 font-normal normal-case">(Optional)</span>}
              </label>
              <input
                type="text"
                maxLength={500}
                required={overrunRequired}
                value={overrunReason}
                onChange={(e) => setOverrunReason(e.target.value)}
                placeholder={overrunRequired ? "Enter reason for exceeding BOQ budget / BOM limit..." : "Optional reason if exceeding BOQ budget / BOM limit"}
                className={`w-full px-3 py-2.5 border rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary ${overrunRequired ? "bg-amber-50 border-amber-400 ring-2 ring-amber-200" : "bg-slate-50 border-slate-200"}`}
              />
            </div>
          </div>

          {/* 6. items[] in Exact Sequence */}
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
              <table className="w-full min-w-[1100px] table-fixed text-left text-xs">
                <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
                  <tr>
                    <th className="w-[18%] px-3 py-3 whitespace-nowrap">Material Master</th>
                    <th className="w-[18%] px-3 py-3 whitespace-nowrap">Material</th>
                    <th className="w-[20%] px-3 py-3 whitespace-nowrap">Material Name <span className="text-red-600 font-black">*</span></th>
                    <th className="w-[12%] px-3 py-3 whitespace-nowrap">Quantity <span className="text-red-600 font-black">*</span></th>
                    <th className="w-[12%] px-3 py-3 whitespace-nowrap">Rate <span className="text-red-600 font-black">*</span></th>
                    <th className="w-[12%] px-3 py-3 whitespace-nowrap">Unit <span className="text-red-600 font-black">*</span></th>
                    <th className="w-[8%] px-3 py-3"></th>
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
                          value={row.quantity}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => updateRow(idx, { quantity: parseNonNegativeInput(e) as any })}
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
                          value={row.rate}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => updateRow(idx, { rate: parseNonNegativeInput(e) as any })}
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

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-6 py-2.5 text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-8 py-2.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-lg shadow-indigo-600/20 transition-all active:scale-95 disabled:opacity-50"
            >
              {loading ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditPOModal;
