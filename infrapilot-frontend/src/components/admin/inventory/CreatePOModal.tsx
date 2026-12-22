import React, { useState, useMemo, useEffect } from "react";
import type { Material, Supplier, POCreate, POCreateItem } from "../../../types/material";
import { parseNonNegativeInput } from "../../../utils/numberInput";
import { boqService } from "../../../services/boqService";
import { materialService } from "../../../services/materialService";
import { masterService } from "../../../services/masterService";
import { siteRequestService, type SiteRequestResponse } from "../../../services/siteRequestService";
import { Plus, Trash2, X, AlertTriangle } from "lucide-react";
import { CustomSelect } from "../../common/CustomDropdown";
import { formatApiError } from "../../../utils/apiError";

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
  quantity: number | "";
  rate: number | "";
}

const emptyItem = (): DraftPOItem => ({
  material_master_id: 0,
  quantity: "",
  rate: "",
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
  const [supplierMaterialsMap, setSupplierMaterialsMap] = useState<Record<number, Material[]>>({});
  const [loadingSupplierMaterials, setLoadingSupplierMaterials] = useState<Record<number, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<{
    supplier?: string;
    project?: string;
    overrunReason?: string;
  }>({});
  const [itemErrors, setItemErrors] = useState<
    Record<number, { material_master_id?: string; quantity?: string; rate?: string }>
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
    setSupplierMaterialsMap({});
    setLoadingSupplierMaterials({});
    setErrorMsg("");
    setFieldErrors({});
    setItemErrors({});
  };

  useEffect(() => {
    if (!isOpen) return;
    resetForm();

    let active = true;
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
            (r) =>
              (!r.request_type || r.request_type === "Material") &&
              String(r.status || "").trim().toLowerCase() === "approved"
          );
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

  const loadSupplierMaterials = (supId: number) => {
    if (!supId || supId <= 0) return;
    if (supplierMaterialsMap[supId] !== undefined || loadingSupplierMaterials[supId]) return;

    setLoadingSupplierMaterials((prev) => ({ ...prev, [supId]: true }));
    materialService
      .getSupplierMaterials(supId)
      .then((list) => {
        setSupplierMaterialsMap((prev) => ({ ...prev, [supId]: Array.isArray(list) ? list : [] }));
      })
      .catch(() => {
        setSupplierMaterialsMap((prev) => ({
          ...prev,
          [supId]: inventory.filter((m) => Number(m.supplier_id) === Number(supId)),
        }));
      })
      .finally(() => {
        setLoadingSupplierMaterials((prev) => ({ ...prev, [supId]: false }));
      });
  };

  useEffect(() => {
    if (!isOpen || !supplierId) return;
    loadSupplierMaterials(supplierId);
  }, [isOpen, supplierId]);

  const rawMasters = masterMaterials.length > 0 ? masterMaterials : localMasters;
  const effectiveMasters = useMemo(() => {
    const activeOnly = rawMasters.filter((mm: any) => mm?.is_active !== false);
    return activeOnly.length > 0 ? activeOnly : rawMasters;
  }, [rawMasters]);

  const getSupplierAssignedMaterials = (supId: number): Material[] => {
    if (!supId || supId <= 0) return [];
    const fromApi = supplierMaterialsMap[supId] || [];
    const fromInventory = inventory.filter((m) => Number(m.supplier_id) === Number(supId));
    const byId = new Map<number, Material>();
    [...fromApi, ...fromInventory].forEach((m) => {
      if (m && m.id) byId.set(Number(m.id), m);
    });
    const combined = Array.from(byId.values());
    if (!isCompanyWide && projectId > 0) {
      // Prefer materials matching the selected project first for rate lookup, keeping all supplier items available
      return [...combined].sort((a, b) => {
        const aMatch = Number(a.project_id) === Number(projectId) ? 0 : 1;
        const bMatch = Number(b.project_id) === Number(projectId) ? 0 : 1;
        return aMatch - bMatch;
      });
    }
    return combined;
  };

  const supplierAssignedMaterials = useMemo(
    () => getSupplierAssignedMaterials(supplierId),
    [supplierId, supplierMaterialsMap, inventory, projectId, isCompanyWide]
  );

  const getMatchedSupplierMaterialsForMaster = (rowMasterId?: number, supMats: Material[] = supplierAssignedMaterials): Material[] => {
    if (!rowMasterId || rowMasterId <= 0) return [];
    const mm =
      effectiveMasters.find((m: any) => Number(m.id) === Number(rowMasterId)) ||
      rawMasters.find((m: any) => Number(m.id) === Number(rowMasterId));
    const masterName = String(mm?.title || mm?.name || mm?.material_name || "")
      .trim()
      .toLowerCase();

    return supMats.filter(
      (m) =>
        Number(m.material_master_id || 0) === Number(rowMasterId) ||
        (masterName !== "" &&
          String(m.material_name || m.material_master_name || "")
            .trim()
            .toLowerCase() === masterName)
    );
  };

  const buildAssignedMasterOptions = (supMats: Material[]) => {
    const assignedOptions: Array<{ id: string | number; label: string; badge?: string }> = [];
    const seenMasterIds = new Set<number>();

    effectiveMasters.forEach((mm: any) => {
      const mmId = Number(mm.id);
      const mmTitle = mm.title || mm.name || mm.material_name || `Master #${mm.id}`;
      const mmNameNorm = String(mmTitle).trim().toLowerCase();
      const matchedMat = supMats.find(
        (m) =>
          Number(m.material_master_id || 0) === mmId ||
          (mmNameNorm !== "" &&
            String(m.material_name || m.material_master_name || "")
              .trim()
              .toLowerCase() === mmNameNorm)
      );

      if (matchedMat) {
        seenMasterIds.add(mmId);
        const unitLabel = mm.unit || mm.unit_name || matchedMat.unit_name || matchedMat.unit;
        assignedOptions.push({
          id: mm.id,
          label: mmTitle,
          badge: unitLabel ? String(unitLabel) : (matchedMat.material_code || "Assigned"),
        });
      }
    });

    supMats.forEach((m) => {
      const mMasterId = Number(m.material_master_id || 0);
      if (mMasterId > 0 && !seenMasterIds.has(mMasterId)) {
        const rawMm = rawMasters.find((rm: any) => Number(rm.id) === mMasterId);
        const label =
          rawMm?.title ||
          rawMm?.name ||
          rawMm?.material_name ||
          m.material_master_name ||
          m.material_name ||
          `Master #${mMasterId}`;
        const unitLabel = rawMm?.unit || rawMm?.unit_name || m.unit_name || m.unit;
        seenMasterIds.add(mMasterId);
        assignedOptions.push({
          id: mMasterId,
          label,
          badge: unitLabel ? String(unitLabel) : (m.material_code || "Assigned"),
        });
      }
    });

    return assignedOptions;
  };

  const getMasterOptionsForSupplier = () => {
    if (!supplierId || supplierId <= 0) {
      return [{ id: "", label: "Select Supplier First" }];
    }

    const isLoading = Boolean(loadingSupplierMaterials[supplierId]);
    const assignedOptions = buildAssignedMasterOptions(supplierAssignedMaterials);

    if (isLoading && assignedOptions.length === 0) {
      return [{ id: "", label: "Loading materials..." }];
    }

    if (assignedOptions.length > 0) {
      return [{ id: "", label: "Select Material Master" }, ...assignedOptions];
    }

    // If the selected supplier has no prior inventory assignments, allow selecting from active Material Masters
    const fallbackOptions = effectiveMasters.map((mm: any) => ({
      id: mm.id,
      label: mm.title || mm.name || mm.material_name || `Master #${mm.id}`,
      badge: mm.unit ? String(mm.unit) : (mm.unique_code || undefined),
    }));

    return [
      {
        id: "",
        label: fallbackOptions.length === 0 ? "No material masters available" : "Select Material Master",
      },
      ...fallbackOptions,
    ];
  };

  const resolveMasterRate = (masterId: number, supMats: Material[] = supplierAssignedMaterials): number => {
    const mm =
      effectiveMasters.find((m: any) => Number(m.id) === masterId) ||
      rawMasters.find((m: any) => Number(m.id) === masterId);
    const matchedInv = getMatchedSupplierMaterialsForMaster(masterId, supMats)[0];
    return Number(
      matchedInv?.purchase_rate ||
        matchedInv?.avg_rate ||
        mm?.default_rate ||
        mm?.standard_rate ||
        mm?.rate ||
        0
    );
  };

  useEffect(() => {
    if (!isOpen || !supplierId) return;
    const isSupLoaded = supplierMaterialsMap[supplierId] !== undefined && !loadingSupplierMaterials[supplierId];
    if (!isSupLoaded) return;

    const assignedOptions = buildAssignedMasterOptions(supplierAssignedMaterials);
    const assignedMasterSet = new Set<number>(assignedOptions.map((o) => Number(o.id)));

    setItems((prev) => {
      let changed = false;
      const next = prev.map((it): DraftPOItem => {
        if (!it.material_master_id || it.material_master_id <= 0) return it;
        if (assignedMasterSet.size > 0 && !assignedMasterSet.has(Number(it.material_master_id))) {
          changed = true;
          return { material_master_id: 0, quantity: it.quantity, rate: "" };
        }
        if (it.rate === "") {
          const r = resolveMasterRate(it.material_master_id, supplierAssignedMaterials);
          if (r > 0) {
            changed = true;
            return { ...it, rate: r };
          }
        }
        return it;
      });
      return changed ? next : prev;
    });
  }, [isOpen, supplierId, supplierMaterialsMap, inventory, projectId, isCompanyWide]);

  if (!isOpen) return null;

  const updateRow = (index: number, patch: Partial<DraftPOItem>) => {
    setItems((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const handleMasterPick = (index: number, masterId: number) => {
    if (!masterId) {
      updateRow(index, { material_master_id: 0, rate: "" });
      return;
    }
    const resolvedRate = resolveMasterRate(masterId);
    updateRow(index, {
      material_master_id: masterId,
      rate: resolvedRate > 0 ? resolvedRate : "",
    });
    if (resolvedRate > 0) {
      clearRowFieldErrors(index, ["material_master_id", "rate"]);
    } else {
      clearRowFieldErrors(index, ["material_master_id"]);
    }
  };

  const handleSiteRequestSelect = (srId: number) => {
    setSiteRequestId(srId);
    const sr = siteRequests.find((r) => r.id === srId);
    if (!sr) return;
    if (sr.boq_item_id) setBoqItemId(Number(sr.boq_item_id));

    const resolveSrMasterId = (rawMasterId?: number | null, description?: string): number => {
      if (rawMasterId && Number(rawMasterId) > 0) return Number(rawMasterId);
      const descNorm = String(description || "").trim().toLowerCase();
      if (!descNorm) return 0;
      const byMaster = effectiveMasters.find(
        (m: any) => String(m.title || m.name || m.material_name || "").trim().toLowerCase() === descNorm
      );
      if (byMaster) return Number(byMaster.id);
      const byInv = supplierAssignedMaterials.find(
        (m) => String(m.material_name || "").trim().toLowerCase() === descNorm
      );
      return Number(byInv?.material_master_id || 0);
    };

    if (sr.items && sr.items.length > 0) {
      setItems(
        sr.items.map((it) => {
          const masterId = resolveSrMasterId(it.material_master_id, it.description);
          const resolvedRate = masterId > 0 ? resolveMasterRate(masterId) : 0;
          return {
            material_master_id: masterId,
            quantity: Number(it.quantity) > 0 ? Number(it.quantity) : "",
            rate: resolvedRate > 0 ? resolvedRate : "",
          };
        })
      );
    } else {
      const masterId = resolveSrMasterId(sr.material_master_id, sr.description);
      const resolvedRate = masterId > 0 ? resolveMasterRate(masterId) : 0;
      setItems([
        {
          material_master_id: masterId,
          quantity: Number(sr.quantity) > 0 ? Number(sr.quantity) : "",
          rate: resolvedRate > 0 ? resolvedRate : "",
        },
      ]);
    }
  };

  const clearRowFieldErrors = (index: number, keys: Array<"material_master_id" | "quantity" | "rate">) => {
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
      const next: Record<number, { material_master_id?: string; quantity?: string; rate?: string }> = {};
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

    const nextItemErrors: Record<number, { material_master_id?: string; quantity?: string; rate?: string }> = {};
    items.forEach((row, idx) => {
      const rowErr: { material_master_id?: string; quantity?: string; rate?: string } = {};
      if (!row.material_master_id || Number(row.material_master_id) <= 0) {
        rowErr.material_master_id = "Material Master is required.";
      }
      if (row.quantity === "" || Number(row.quantity) <= 0) {
        rowErr.quantity = "Qty > 0 required.";
      }
      if (row.rate === "" || Number(row.rate) <= 0) {
        rowErr.rate = "Rate > 0 required.";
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

    setLoading(true);
    try {
      const formattedItems: POCreateItem[] = items.map((r) => ({
        material_master_id: Number(r.material_master_id),
        quantity: Number(r.quantity),
        rate: Number(r.rate),
      }));

      const payload: POCreate = {
        supplier_id: supplierId,
        project_id: isCompanyWide ? null : projectId,
        is_company_wide: isCompanyWide,
        boq_item_id: !isCompanyWide && boqItemId ? boqItemId : null,
        site_request_id: !isCompanyWide && siteRequestId ? siteRequestId : null,
        po_number: poNumber.trim() ? poNumber.trim() : null,
        overrun_reason: overrunReason.trim() ? overrunReason.trim() : null,
        items: formattedItems,
      };

      setErrorMsg("");
      await onSubmit(payload);
      resetForm();
      onClose();
    } catch (err: any) {
      const msg = formatApiError(err, "Failed to create Purchase Order.");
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
      <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-indigo-50/50">
          <div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">Create Purchase Order (PO)</h2>
          </div>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 rounded-xl transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="flex-1 overflow-y-auto overflow-x-hidden p-6 space-y-6">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Request Body Top-Level Fields in Exact Sequence */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* 1. supplier_id */}
            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Supplier <span className="text-rose-500">*</span>
              </label>
              <CustomSelect
                value={supplierId ? String(supplierId) : ""}
                onChange={(val) => {
                  const nextSupId = val ? Number(val) : 0;
                  setSupplierId(nextSupId);
                  if (nextSupId > 0) loadSupplierMaterials(nextSupId);
                  const nextSupMats = getSupplierAssignedMaterials(nextSupId);
                  const isSupLoaded = supplierMaterialsMap[nextSupId] !== undefined;
                  const nextAssignedIds = new Set<number>(
                    buildAssignedMasterOptions(nextSupMats).map((o) => Number(o.id))
                  );
                  setItems((prev) =>
                    prev.map((it): DraftPOItem => {
                      if (!nextSupId) {
                        return { ...it, material_master_id: 0, rate: "" };
                      }
                      if (nextAssignedIds.size > 0 && it.material_master_id > 0) {
                        if (nextAssignedIds.has(Number(it.material_master_id))) {
                          const r = resolveMasterRate(it.material_master_id, nextSupMats);
                          return { ...it, rate: r > 0 ? r : it.rate };
                        }
                        if (isSupLoaded || nextSupMats.length > 0) {
                          return { ...it, material_master_id: 0, rate: "" };
                        }
                      }
                      return it;
                    })
                  );
                  setFieldErrors((prev) => ({ ...prev, supplier: undefined }));
                  if (errorMsg) setErrorMsg("");
                }}
                options={[
                  { id: "", label: "Select Supplier" },
                  ...suppliers
                    .filter((s: any) => s?.is_active !== false)
                    .map((s: any) => ({
                      id: String(s.id ?? s.supplier_id),
                      label: s.name || s.supplier_name || s.contactPerson || "Supplier",
                    })),
                ]}
                placeholder="Select Supplier"
                searchable={false}
                placement="auto"
                maxHeight="max-h-48"
                portal
                error={Boolean(fieldErrors.supplier)}
              />
              {fieldErrors.supplier && (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">{fieldErrors.supplier}</p>
              )}
            </div>

            {/* 2. project_id */}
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
                searchable={false}
                placement="auto"
                maxHeight="max-h-48"
                portal
                error={!isCompanyWide && Boolean(fieldErrors.project)}
              />
              {!isCompanyWide && fieldErrors.project && (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">{fieldErrors.project}</p>
              )}
            </div>

            {/* 3. is_company_wide */}
            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Is Company Wide
              </label>
              <CustomSelect
                value={isCompanyWide ? "true" : "false"}
                onChange={(val) => {
                  const wide = String(val) === "true";
                  setIsCompanyWide(wide);
                  if (wide) {
                    setProjectId(0);
                    setBoqItemId(0);
                    setSiteRequestId(0);
                    setFieldErrors((prev) => ({ ...prev, project: undefined }));
                  }
                }}
                options={[
                  { id: "false", label: "False (Site-wise PO)" },
                  { id: "true", label: "True (Company-wide Common PO)" },
                ]}
                searchable={false}
                placement="auto"
                maxHeight="max-h-44"
                portal
              />
            </div>

            {/* 4. boq_item_id */}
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
                searchable={false}
                placement="auto"
                maxHeight="max-h-44"
                portal
              />
            </div>

            {/* 5. site_request_id */}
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
                searchable={false}
                placement="auto"
                maxHeight="max-h-44"
                portal
              />
            </div>

            {/* 6. po_number */}
            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                PO Number <span className="text-slate-400 font-normal normal-case">(Optional)</span>
              </label>
              <input
                type="text"
                value={poNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                placeholder="Auto-generated if left blank"
                className="w-full h-[42px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-primary"
              />
            </div>

            {/* 7. overrun_reason */}
            <div className="md:col-span-2 lg:col-span-3 min-w-0">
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
                className={`w-full px-3 py-2.5 border rounded-xl text-sm font-medium text-slate-800 placeholder:text-slate-400 outline-none focus:border-primary ${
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

          {/* Items (Exact Sequence: material_master_id, quantity, rate) */}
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

            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <table className="w-full table-fixed text-left text-xs">
                <colgroup>
                  <col className="w-[52%]" />
                  <col className="w-[21%]" />
                  <col className="w-[20%]" />
                  <col className="w-[7%]" />
                </colgroup>
                <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">Material Master <span className="text-rose-500">*</span></th>
                    <th className="px-3 py-3 whitespace-nowrap">Quantity <span className="text-rose-500">*</span></th>
                    <th className="px-3 py-3 whitespace-nowrap">Rate <span className="text-rose-500">*</span></th>
                    <th className="px-2 py-3 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((row, idx) => {
                    const rowErr = itemErrors[idx] || {};
                    return (
                      <tr key={idx} className="hover:bg-slate-50/40">
                        {/* 1. material_master_id */}
                        <td className="px-4 py-2.5 align-top">
                          <CustomSelect
                            disabled={!supplierId}
                            value={row.material_master_id || ""}
                            onChange={(val) => handleMasterPick(idx, Number(val) || 0)}
                            options={getMasterOptionsForSupplier()}
                            placeholder={!supplierId ? "Select Supplier First" : "Select Material Master"}
                            searchable={false}
                            placement="auto"
                            maxHeight="max-h-48"
                            portal
                            error={Boolean(rowErr.material_master_id)}
                          />
                          {rowErr.material_master_id && (
                            <p className="mt-1 text-[10px] font-semibold text-rose-600 leading-tight">{rowErr.material_master_id}</p>
                          )}
                        </td>

                        {/* 2. quantity */}
                        <td className="px-3 py-2.5 align-top">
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
                            className={`w-full h-[42px] px-3 border rounded-xl text-sm font-bold text-slate-800 outline-none ${
                              rowErr.quantity
                                ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15 focus:border-rose-500"
                                : "bg-slate-50 border-slate-200 focus:border-primary"
                            }`}
                          />
                          {rowErr.quantity && (
                            <p className="mt-1 text-[10px] font-semibold text-rose-600 leading-tight">{rowErr.quantity}</p>
                          )}
                        </td>

                        {/* 3. rate */}
                        <td className="px-3 py-2.5 align-top">
                          <input
                            type="number"
                            min={0.01}
                            step="any"
                            placeholder="Rate"
                            value={row.rate}
                            onWheel={(e) => e.currentTarget.blur()}
                            onChange={(e) => {
                              const nextVal = parseNonNegativeInput(e);
                              updateRow(idx, { rate: nextVal });
                              if (nextVal !== "" && Number(nextVal) > 0) clearRowFieldErrors(idx, ["rate"]);
                            }}
                            className={`w-full h-[42px] px-3 border rounded-xl text-sm font-bold text-slate-800 outline-none ${
                              rowErr.rate
                                ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15 focus:border-rose-500"
                                : "bg-slate-50 border-slate-200 focus:border-primary"
                            }`}
                          />
                          {rowErr.rate && (
                            <p className="mt-1 text-[10px] font-semibold text-rose-600 leading-tight">{rowErr.rate}</p>
                          )}
                        </td>

                        <td className="px-2 py-2.5 align-top text-center">
                          <button
                            type="button"
                            disabled={items.length <= 1}
                            onClick={() => removeRow(idx)}
                            title="Remove row"
                            className="mt-1.5 p-2 text-slate-400 hover:text-rose-500 disabled:opacity-30 rounded-lg hover:bg-rose-50 transition-colors"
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
