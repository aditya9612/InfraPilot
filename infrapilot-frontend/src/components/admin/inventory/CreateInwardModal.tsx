import React, { useState, useEffect, useMemo } from "react";
import { PackagePlus, Plus, Trash2, X, AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";
import { masterService } from "../../../services/masterService";
import { materialService } from "../../../services/materialService";
import type { PurchaseOrder, Supplier, Material, CreateInwardPayload, InwardReceiptItem, InwardReceipt } from "../../../types/material";
import { parseNonNegativeInput } from "../../../utils/numberInput";

interface CreateInwardModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialPO?: PurchaseOrder | null;
  pos: PurchaseOrder[];
  suppliers: Supplier[];
  projects: Array<{ id: number; name?: string; project_name?: string }>;
  inventory: Material[];
  masterMaterials?: any[];
  existingInwards?: InwardReceipt[];
  onSubmit: (payload: CreateInwardPayload) => Promise<void>;
}

const emptyGrnItem = (): InwardReceiptItem => ({
  po_item_id: null,
  material_master_id: 0,
  material_id: 0,
  material_name: "",
  unit: "Units",
  received_qty: "" as any,
  rate: "" as any,
  batch_number: "",
  qc_remarks: "",
  total: 0,
});

const generateIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `grn-${crypto.randomUUID()}`;
  }
  return `grn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const CreateInwardModal: React.FC<CreateInwardModalProps> = ({
  isOpen,
  onClose,
  initialPO = null,
  pos,
  suppliers,
  projects,
  inventory,
  masterMaterials = [],
  existingInwards = [],
  onSubmit,
}) => {
  const [companyId, setCompanyId] = useState<number>(0);
  const [companyOptions, setCompanyOptions] = useState<Array<{ id: number; name: string }>>([]);
  const [projectId, setProjectId] = useState<number>(0);
  const [supplierId, setSupplierId] = useState<number>(0);
  const [purchaseOrderId, setPurchaseOrderId] = useState<number>(0);
  const [challanNumber, setChallanNumber] = useState<string>("");
  const [challanDate, setChallanDate] = useState<string>("");
  const [vehicleNumber, setVehicleNumber] = useState<string>("");
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");
  const [remarks, setRemarks] = useState<string>("");
  const [items, setItems] = useState<InwardReceiptItem[]>([emptyGrnItem()]);

  const [localMasters, setLocalMasters] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  const activePOs = useMemo(
    () =>
      pos.filter((p) => {
        const st = String(p.status || "").toUpperCase();
        return st === "CREATED" || st === "APPROVED" || st === "PARTIALLY_RECEIVED";
      }),
    [pos]
  );

  const selectedPO = useMemo(
    () => pos.find((p) => p.id === purchaseOrderId) || null,
    [pos, purchaseOrderId]
  );

  const effectiveMasters = masterMaterials.length > 0 ? masterMaterials : localMasters;

  const projectMaterials = useMemo(() => {
    const filtered = inventory.filter((m) => !projectId || m.project_id === projectId);
    return filtered.length > 0 ? filtered : inventory;
  }, [inventory, projectId]);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg("");
    setChallanNumber("");
    setChallanDate("");
    setVehicleNumber("");
    setIdempotencyKey(generateIdempotencyKey());
    setRemarks("");

    materialService.getCompanyOptions().then((opts) => {
      setCompanyOptions(opts);
      if (opts.length > 0) setCompanyId(opts[0].id);
    });

    if (masterMaterials.length === 0) {
      masterService
        .getEntities("materials")
        .then((res: any) => {
          const list = Array.isArray(res) ? res : res?.items || res?.data || [];
          setLocalMasters(list);
        })
        .catch(() => setLocalMasters([]));
    }

    if (initialPO) {
      setPurchaseOrderId(initialPO.id);
      setProjectId(initialPO.project_id || projects[0]?.id || 0);
      setSupplierId(initialPO.supplier_id || suppliers[0]?.id || 0);
    } else {
      setPurchaseOrderId(0);
      setProjectId(projects[0]?.id || 0);
      setSupplierId(suppliers[0]?.id || 0);
      setItems([emptyGrnItem()]);
    }
  }, [isOpen, initialPO]);

  useEffect(() => {
    if (!isOpen || !selectedPO) return;
    if (selectedPO.supplier_id) setSupplierId(selectedPO.supplier_id);
    if (selectedPO.po_type !== "COMMON" && selectedPO.project_id) {
      setProjectId(selectedPO.project_id);
    }

    const poItems =
      selectedPO.items && selectedPO.items.length > 0
        ? selectedPO.items
        : [
            {
              id: undefined,
              material_master_id: (selectedPO as any).material_master_id || 0,
              material_id: selectedPO.material_id,
              material_name: selectedPO.material_name,
              unit: "Units",
              ordered_qty: selectedPO.quantity,
              received_qty: 0,
              pending_balance_qty: selectedPO.quantity,
              rate: selectedPO.rate,
            },
          ];

    setItems(
      poItems.map((li: any) => {
        const matchedInv = inventory.find(
          (m) => m.id === li.material_id || m.material_id === li.material_id
        );
        const masterId = Number(
          li.material_master_id || matchedInv?.material_master_id || 0
        );
        const qty = Number(li.pending_balance_qty ?? li.ordered_qty ?? 0);
        const rate = Number(li.rate || 0);
        return {
          po_item_id: li.id || null,
          material_master_id: masterId,
          material_id: Number(li.material_id || 0),
          material_name: li.material_name || matchedInv?.material_name || "",
          unit: li.unit || matchedInv?.unit_name || matchedInv?.unit || "Units",
          ordered_qty: li.ordered_qty,
          pending_qty: li.pending_balance_qty ?? li.ordered_qty,
          received_qty: qty,
          rate,
          batch_number: "",
          qc_remarks: "",
          total: Number((qty * rate).toFixed(2)),
        };
      })
    );
  }, [selectedPO, isOpen]);

  if (!isOpen) return null;

  const updateRow = (index: number, patch: Partial<InwardReceiptItem>) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const next = { ...row, ...patch };
        next.total = Number(((Number(next.received_qty) || 0) * (Number(next.rate) || 0)).toFixed(2));
        return next;
      })
    );
  };

  const handlePOItemPick = (index: number, poItemId: number) => {
    const li = selectedPO?.items?.find((x) => Number(x.id) === poItemId);
    if (!li) {
      updateRow(index, { po_item_id: poItemId || null });
      return;
    }
    const matchedInv = inventory.find((m) => m.id === li.material_id || m.material_id === li.material_id);
    updateRow(index, {
      po_item_id: Number(li.id || poItemId),
      material_master_id: Number(li.material_master_id || matchedInv?.material_master_id || 0),
      material_id: Number(li.material_id || 0),
      material_name: li.material_name || matchedInv?.material_name || "",
      unit: li.unit || matchedInv?.unit || "Units",
      received_qty: Number(li.pending_balance_qty ?? li.ordered_qty ?? 0) > 0 ? Number(li.pending_balance_qty ?? li.ordered_qty) : ("" as any),
      rate: Number(li.rate || 0) > 0 ? Number(li.rate) : ("" as any),
    });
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
      unit: mm.unit_name || mm.unit || matchedInv?.unit_name || matchedInv?.unit || "Units",
      rate: (() => {
        const r = Number(matchedInv?.purchase_rate || matchedInv?.avg_rate || mm.standard_rate || mm.rate || 0);
        return r > 0 ? r : (items[index]?.rate ?? ("" as any));
      })(),
    });
  };

  const handleInventoryPick = (index: number, matId: number) => {
    const mat = projectMaterials.find((m) => Number(m.id) === matId);
    if (!mat) {
      updateRow(index, { material_id: 0 });
      return;
    }
    let resolvedMasterId = Number(mat.material_master_id || 0);
    if (!resolvedMasterId && effectiveMasters.length > 0) {
      const mm = effectiveMasters.find(
        (m: any) => (m.title || m.name || m.material_name || "").toLowerCase() === (mat.material_name || "").toLowerCase()
      );
      if (mm) resolvedMasterId = Number(mm.id || 0);
    }
    updateRow(index, {
      material_id: Number(mat.id),
      material_master_id: resolvedMasterId || items[index]?.material_master_id || 0,
      material_name: mat.material_name || "",
      unit: mat.unit_name || mat.unit || "Units",
      rate: (() => {
        const r = Number(mat.purchase_rate || mat.avg_rate || 0);
        return r > 0 ? r : (items[index]?.rate ?? ("" as any));
      })(),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!projectId) {
      setErrorMsg("Please select a Receiving Site.");
      return;
    }
    if (!supplierId) {
      setErrorMsg("Please select a Supplier.");
      return;
    }
    const cleanChallan = challanNumber.trim().toLowerCase();
    if (cleanChallan && existingInwards.length > 0) {
      const dupChallan = existingInwards.find(
        (rec) =>
          String(rec.status || "").toUpperCase() !== "CANCELLED" &&
          Number(rec.supplier_id) === Number(supplierId) &&
          String(rec.challan_no || "").trim().toLowerCase() === cleanChallan
      );
      if (dupChallan) {
        setErrorMsg(`Duplicate Challan/Invoice Number "${challanNumber.trim()}" already exists for this supplier (${dupChallan.receipt_no}).`);
        return;
      }
    }
    const excessItem = selectedPO
      ? items.find((it) => {
          const limit = (it as any).pending_qty ?? (it as any).ordered_qty;
          return limit !== undefined && limit !== null && Number(it.received_qty) > Number(limit);
        })
      : undefined;
    if (excessItem && !remarks.trim()) {
      const limit = (excessItem as any).pending_qty ?? (excessItem as any).ordered_qty;
      setErrorMsg(
        `Inward quantity for "${excessItem.material_name || "item"}" exceeds PO balance (${limit}). Remarks are mandatory to explain why extra quantity is being inwarded.`
      );
      return;
    }
    const rowIssueIndex = items.findIndex(
      (it) =>
        !(it.material_id > 0 || (it.material_master_id || 0) > 0) ||
        (it.received_qty as any) === "" ||
        isNaN(Number(it.received_qty)) ||
        Number(it.received_qty) <= 0 ||
        (it.rate as any) === "" ||
        isNaN(Number(it.rate)) ||
        Number(it.rate) < 0
    );
    if (rowIssueIndex !== -1) {
      const badRow = items[rowIssueIndex];
      const rowPrefix = `Item #${rowIssueIndex + 1}${badRow.material_name ? ` (${badRow.material_name})` : ""}`;
      if (!(badRow.material_id > 0 || (badRow.material_master_id || 0) > 0)) {
        setErrorMsg(`${rowPrefix}: Please select a Material or Material Master.`);
        return;
      }
      if ((badRow.received_qty as any) === "" || isNaN(Number(badRow.received_qty)) || Number(badRow.received_qty) <= 0) {
        setErrorMsg(`${rowPrefix}: Please enter a Received Quantity greater than 0.`);
        return;
      }
      if ((badRow.rate as any) === "" || isNaN(Number(badRow.rate)) || Number(badRow.rate) < 0) {
        setErrorMsg(`${rowPrefix}: Please enter a valid Unit Rate.`);
        return;
      }
    }
    const validItems = items
      .filter(
        (it) =>
          (it.material_id > 0 || (it.material_master_id || 0) > 0) &&
          (it.received_qty as any) !== "" &&
          Number(it.received_qty) > 0 &&
          (it.rate as any) !== "" &&
          Number(it.rate) >= 0
      )
      .map((it) => ({
        ...it,
        received_qty: Number(it.received_qty),
        rate: Number(it.rate),
        total: Number((Number(it.received_qty) * Number(it.rate)).toFixed(2)),
      }));
    if (validItems.length === 0) {
      setErrorMsg("Please add at least one item with Material, Received Quantity > 0, and Unit Rate.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        company_id: companyId || undefined,
        receiving_project_id: projectId,
        supplier_id: supplierId,
        po_id: purchaseOrderId ? purchaseOrderId : null,
        challan_no: challanNumber.trim() || undefined,
        delivery_date: challanDate || undefined,
        vehicle_no: vehicleNumber.trim() || undefined,
        idempotency_key: idempotencyKey.trim() || undefined,
        remarks: remarks.trim() || undefined,
        inspection_status: "PENDING",
        is_direct_inward: !purchaseOrderId,
        items: validItems,
      });
      onClose();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      let friendly = "Unable to create Goods Inward Receipt. Please verify all entered details and try again.";
      if (typeof detail === "string" && detail.trim()) {
        friendly = detail.trim().replace(/^Value error,\s*/i, "");
      } else if (Array.isArray(detail) && detail.length > 0) {
        friendly = detail
          .map((d: any) => {
            const loc = Array.isArray(d?.loc) ? d.loc[d.loc.length - 1] : "";
            const label = loc ? String(loc).replace(/_/g, " ") : "Field";
            const msg = String(d?.msg || "invalid value")
              .replace(/^Value error,\s*/i, "")
              .replace(/Input should be a valid (number|integer)/i, "must be a valid number")
              .replace(/Field required/i, "is required");
            return `${label}: ${msg}`;
          })
          .join(" • ");
      } else if (err?.response?.data?.message) {
        friendly = String(err.response.data.message).trim();
      } else if (typeof err?.message === "string" && err.message.trim()) {
        friendly = err.message.trim();
      }
      setErrorMsg(friendly);
      toast.error(friendly);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 bg-emerald-50/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">Record Goods Inward Receipt (GRN)</h2>
              <p className="text-xs text-slate-500">Creates a Goods Receipt Note in DRAFT status</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200/50">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 overflow-y-auto flex-1 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Header Fields in Exact Sequence of POST /inward/grn/create */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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

            {/* 2. project_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Receiving Site <span className="text-rose-500">*</span>
                {selectedPO && selectedPO.po_type !== "COMMON" && selectedPO.project_id && (
                  <span className="ml-1.5 text-[10px] font-bold text-indigo-600 normal-case">(Locked by Site-wise PO)</span>
                )}
              </label>
              <select
                required
                disabled={Boolean(selectedPO && selectedPO.po_type !== "COMMON" && selectedPO.project_id)}
                value={projectId || ""}
                onChange={(e) => setProjectId(Number(e.target.value))}
                className={`w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary ${
                  selectedPO && selectedPO.po_type !== "COMMON" && selectedPO.project_id ? "opacity-70 cursor-not-allowed" : ""
                }`}
              >
                <option value="">Select Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || p.project_name}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. supplier_id */}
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
                <option value="">Select Supplier</option>
                {suppliers.map((s: any) => (
                  <option key={s.id ?? s.supplier_id} value={s.id ?? s.supplier_id}>
                    {s.name || s.supplier_name || s.contactPerson}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. purchase_order_id */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Purchase Order
              </label>
              <select
                value={purchaseOrderId || ""}
                onChange={(e) => setPurchaseOrderId(Number(e.target.value))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
              >
                <option value="">Direct Inward (No Purchase Order)</option>
                {activePOs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.po_number && p.po_number !== "null" ? `${p.po_number} — ${p.material_name || "Material"}` : p.material_name || "Purchase Order"}
                  </option>
                ))}
              </select>
            </div>

            {/* 5. challan_number */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Challan Number
              </label>
              <input
                type="text"
                placeholder="e.g. CHL-2026-001 (Optional)"
                value={challanNumber}
                onChange={(e) => setChallanNumber(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
              />
            </div>

            {/* 6. challan_date */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Challan Date
              </label>
              <input
                type="date"
                value={challanDate}
                onChange={(e) => setChallanDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
              />
            </div>

            {/* 7. vehicle_number */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Vehicle Number
              </label>
              <input
                type="text"
                placeholder="e.g. MH-12-AB-1234"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
              />
            </div>

            {/* 8. idempotency_key */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Idempotency Key
              </label>
              <input
                type="text"
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                placeholder="Auto-generated unique key"
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-700 outline-none focus:border-primary"
              />
            </div>

            {/* 9. remarks */}
            {(() => {
              const hasExcessQty = Boolean(
                selectedPO &&
                  items.some((it) => {
                    const limit = (it as any).pending_qty ?? (it as any).ordered_qty;
                    return limit !== undefined && limit !== null && Number(it.received_qty) > Number(limit);
                  })
              );
              const missingExcessRemark = hasExcessQty && !remarks.trim();
              return (
                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                    Remarks {hasExcessQty && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    type="text"
                    required={hasExcessQty}
                    placeholder={
                      hasExcessQty
                        ? "Mandatory: explain why extra quantity is inwarded..."
                        : "Delivery / inward remarks (Optional)..."
                    }
                    value={remarks}
                    onChange={(e) => {
                      setRemarks(e.target.value);
                      if (errorMsg) setErrorMsg("");
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl text-sm font-bold outline-none transition-colors border ${
                      missingExcessRemark
                        ? "bg-rose-50/40 border-rose-400 text-slate-800 focus:border-rose-500"
                        : "bg-slate-50 border-slate-200 text-slate-800 focus:border-primary"
                    }`}
                  />
                  {hasExcessQty && (
                    <p className="text-[10px] font-bold text-amber-700 mt-1">
                      Excess quantity over PO balance detected — reason required in remarks.
                    </p>
                  )}
                </div>
              );
            })()}
          </div>

          {/* 10. items[] in Exact Column Sequence */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Items</h3>
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, emptyGrnItem()])}
                className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white rounded-xl text-xs font-bold flex items-center gap-1 transition-all"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
            </div>

            <div className="border border-slate-200 rounded-2xl overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-xs">
                <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-3 min-w-[140px] whitespace-nowrap align-middle">PO Item</th>
                    <th className="px-3 py-3 min-w-[175px] whitespace-nowrap align-middle">Material Master</th>
                    <th className="px-3 py-3 min-w-[175px] whitespace-nowrap align-middle">Material</th>
                    <th className="px-3 py-3 min-w-[140px] whitespace-nowrap text-right align-middle">Received Qty <span className="text-rose-500">*</span></th>
                    <th className="px-3 py-3 min-w-[120px] whitespace-nowrap text-right align-middle">Unit Rate <span className="text-rose-500">*</span></th>
                    <th className="px-3 py-3 min-w-[125px] whitespace-nowrap align-middle">Batch Number</th>
                    <th className="px-3 py-3 min-w-[155px] whitespace-nowrap align-middle">QC Remarks</th>
                    <th className="px-3 py-3 w-11 align-middle"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((it, idx) => (
                    <tr key={idx}>
                      {/* 1. po_item_id */}
                      <td className="px-3 py-2.5 min-w-[140px] align-top">
                        <select
                          disabled={!selectedPO}
                          value={it.po_item_id || ""}
                          onChange={(e) => handlePOItemPick(idx, Number(e.target.value))}
                          className={`w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-700 ${
                            !selectedPO ? "opacity-50 cursor-not-allowed" : ""
                          }`}
                        >
                          <option value="">{selectedPO ? "Select PO Item" : "No PO"}</option>
                          {(selectedPO?.items || []).map((li: any) => (
                            <option key={li.id || li.material_id} value={li.id || ""}>
                              {li.material_name} ({li.ordered_qty} {li.unit || ""})
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* 2. material_master_id */}
                      <td className="px-3 py-2.5 min-w-[175px] align-top">
                        <select
                          value={it.material_master_id || ""}
                          onChange={(e) => handleMasterPick(idx, Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800"
                        >
                          <option value="">Select Material Master</option>
                          {effectiveMasters.map((mm: any) => (
                            <option key={mm.id} value={mm.id}>
                              {mm.title || mm.name || mm.material_name}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* 3. material_id */}
                      <td className="px-3 py-2.5 min-w-[175px] align-top">
                        <select
                          value={it.material_id || ""}
                          onChange={(e) => handleInventoryPick(idx, Number(e.target.value))}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800"
                        >
                          <option value="">Select Material</option>
                          {projectMaterials.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.material_name}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* 4. received_quantity */}
                      <td className="px-3 py-2.5 min-w-[140px] align-top">
                        <input
                          type="number"
                          min={0.01}
                          step="any"
                          required
                          placeholder="Qty"
                          value={it.received_qty}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => updateRow(idx, { received_qty: parseNonNegativeInput(e) as any })}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-right"
                        />
                        {selectedPO && (it as any).ordered_qty !== undefined && (
                          <p className="text-[10px] text-slate-500 mt-1 text-right font-semibold">
                            Ord: {(it as any).ordered_qty} | Bal: {(it as any).pending_qty ?? (it as any).ordered_qty}
                          </p>
                        )}
                      </td>

                      {/* 5. unit_rate */}
                      <td className="px-3 py-2.5 min-w-[120px] align-top">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          required
                          placeholder="Rate"
                          value={it.rate}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => updateRow(idx, { rate: parseNonNegativeInput(e) as any })}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-right"
                        />
                      </td>

                      {/* 6. batch_number */}
                      <td className="px-3 py-2.5 min-w-[125px] align-top">
                        <input
                          type="text"
                          placeholder="Batch #"
                          value={it.batch_number || ""}
                          onChange={(e) => updateRow(idx, { batch_number: e.target.value })}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                        />
                      </td>

                      {/* 7. qc_remarks */}
                      <td className="px-3 py-2.5 min-w-[155px] align-top">
                        <input
                          type="text"
                          placeholder="QC remarks..."
                          value={it.qc_remarks || ""}
                          onChange={(e) => updateRow(idx, { qc_remarks: e.target.value })}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
                        />
                      </td>

                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          disabled={items.length <= 1}
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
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
            <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? "Creating GRN..." : "Create GRN (DRAFT)"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateInwardModal;
