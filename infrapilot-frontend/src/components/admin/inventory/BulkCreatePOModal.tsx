import React, { useState, useMemo, useEffect } from "react";
import type {
  Material,
  Supplier,
  BulkPOItemPayload,
  PurchaseOrderBulkCreatePayload,
  PurchaseOrderBulkResult,
} from "../../../types/material";
import { parseNonNegativeInput } from "../../../utils/numberInput";
import { boqService } from "../../../services/boqService";
import { materialService } from "../../../services/materialService";
import { masterService } from "../../../services/masterService";
import { siteRequestService, type SiteRequestResponse } from "../../../services/siteRequestService";
import { Plus, Trash2, X, AlertTriangle, Layers, Users } from "lucide-react";
import { CustomSelect, CustomMultiSelect } from "../../common/CustomDropdown";

interface BulkCreatePOModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: PurchaseOrderBulkCreatePayload) => Promise<PurchaseOrderBulkResult>;
  suppliers: Supplier[];
  projects: any[];
  inventory: Material[];
  masterMaterials?: any[];
}

type BulkPOMode = "per_supplier" | "broadcast_items";

interface DraftBulkItem {
  material_master_id: number;
  material_id: number;
  material_name: string;
  quantity: number | "";
  rate: number | "";
  unit: string;
}

interface DraftSupplierGroup {
  supplier_id: number;
  po_number: string;
  overrun_reason: string;
  items: DraftBulkItem[];
}

interface ItemFieldError {
  material_name?: string;
  quantity?: string;
  rate?: string;
  unit?: string;
}

interface GroupFieldError {
  supplier_id?: string;
  po_number?: string;
  overrun_reason?: string;
  items?: Record<number, ItemFieldError>;
}

const emptyItem = (): DraftBulkItem => ({
  material_master_id: 0,
  material_id: 0,
  material_name: "",
  quantity: "",
  rate: "",
  unit: "",
});

const emptySupplierGroup = (): DraftSupplierGroup => ({
  supplier_id: 0,
  po_number: "",
  overrun_reason: "",
  items: [emptyItem()],
});

const BulkCreatePOModal: React.FC<BulkCreatePOModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  suppliers,
  projects,
  inventory,
  masterMaterials = [],
}) => {
  const [mode, setMode] = useState<BulkPOMode>("per_supplier");
  const [companyId, setCompanyId] = useState<number>(0);
  const [companyOptions, setCompanyOptions] = useState<Array<{ id: number; name: string }>>([]);
  const [projectId, setProjectId] = useState<number>(0);
  const [isCompanyWide, setIsCompanyWide] = useState<boolean>(false);
  const [boqItemId, setBoqItemId] = useState<number>(0);
  const [siteRequestId, setSiteRequestId] = useState<number>(0);
  const [overrunReason, setOverrunReason] = useState<string>("");
  const [overrunRequired, setOverrunRequired] = useState<boolean>(false);

  // Mode 1: supplier_orders
  const [supplierGroups, setSupplierGroups] = useState<DraftSupplierGroup[]>([
    emptySupplierGroup(),
    emptySupplierGroup(),
  ]);

  // Mode 2: supplier_ids + shared items
  const [broadcastSupplierIds, setBroadcastSupplierIds] = useState<number[]>([]);
  const [broadcastItems, setBroadcastItems] = useState<DraftBulkItem[]>([emptyItem()]);

  const [boqItems, setBoqItems] = useState<any[]>([]);
  const [siteRequests, setSiteRequests] = useState<SiteRequestResponse[]>([]);
  const [localMasters, setLocalMasters] = useState<any[]>([]);
  const [supplierMaterialsMap, setSupplierMaterialsMap] = useState<Record<number, Material[]>>({});
  const [loadingSupplierMaterials, setLoadingSupplierMaterials] = useState<Record<number, boolean>>({});

  const [errorMsg, setErrorMsg] = useState<string>("");
  const [topErrors, setTopErrors] = useState<{
    project?: string;
    overrunReason?: string;
    supplierIds?: string;
  }>({});
  const [groupErrors, setGroupErrors] = useState<Record<number, GroupFieldError>>({});
  const [broadcastItemErrors, setBroadcastItemErrors] = useState<Record<number, ItemFieldError>>({});
  const [loading, setLoading] = useState<boolean>(false);

  const resetForm = () => {
    setMode("per_supplier");
    setProjectId(0);
    setIsCompanyWide(false);
    setBoqItemId(0);
    setSiteRequestId(0);
    setOverrunReason("");
    setOverrunRequired(false);
    setSupplierGroups([emptySupplierGroup(), emptySupplierGroup()]);
    setBroadcastSupplierIds([]);
    setBroadcastItems([emptyItem()]);
    setErrorMsg("");
    setTopErrors({});
    setGroupErrors({});
    setBroadcastItemErrors({});
    setSupplierMaterialsMap({});
    setLoadingSupplierMaterials({});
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
        .catch(() => {
          if (active) setLocalMasters([]);
        });
    }

    return () => {
      active = false;
    };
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
    if (!isOpen) return;
    const activeSupplierIds =
      mode === "per_supplier"
        ? supplierGroups.map((g) => g.supplier_id).filter((id) => id > 0)
        : broadcastSupplierIds.filter((id) => id > 0);
    activeSupplierIds.forEach((id) => loadSupplierMaterials(id));
  }, [isOpen, mode, supplierGroups, broadcastSupplierIds]);

  const rawMasters = masterMaterials.length > 0 ? masterMaterials : localMasters;
  const effectiveMasters = useMemo(() => {
    const activeOnly = rawMasters.filter((mm: any) => mm?.is_active !== false);
    return activeOnly.length > 0 ? activeOnly : rawMasters;
  }, [rawMasters]);

  const getSupplierAssignedMaterials = (supId?: number): Material[] => {
    if (!supId || supId <= 0) return [];
    const fromApi = supplierMaterialsMap[supId] || [];
    const fromInventory = inventory.filter((m) => Number(m.supplier_id) === Number(supId));
    const byId = new Map<number, Material>();
    [...fromApi, ...fromInventory].forEach((m) => {
      if (m && m.id) byId.set(Number(m.id), m);
    });
    const combined = Array.from(byId.values());
    if (!isCompanyWide && projectId > 0) {
      const inProject = combined.filter((m) => Number(m.project_id) === Number(projectId));
      if (inProject.length > 0) {
        return inProject;
      }
      return combined;
    }
    return combined;
  };

  const getMaterialsForRow = (rowMasterId?: number, scopeSupplierId?: number, isBroadcastMulti?: boolean) => {
    if (isBroadcastMulti) return [];
    if (!scopeSupplierId || scopeSupplierId <= 0) return [];

    const supplierMats = getSupplierAssignedMaterials(scopeSupplierId);
    if (!rowMasterId || rowMasterId <= 0) {
      return supplierMats;
    }

    const mm = effectiveMasters.find((m: any) => Number(m.id) === Number(rowMasterId));
    const masterName = String(mm?.title || mm?.name || mm?.material_name || "")
      .trim()
      .toLowerCase();

    return supplierMats.filter(
      (m) =>
        Number(m.material_master_id || 0) === Number(rowMasterId) ||
        (masterName !== "" &&
          String(m.material_name || m.material_master_name || "")
            .trim()
            .toLowerCase() === masterName)
    );
  };

  useEffect(() => {
    if (!isOpen) return;
    setSupplierGroups((prev) => {
      let changed = false;
      const next = prev.map((g) => {
        if (!g.supplier_id) return g;
        let groupChanged = false;
        const supMats = getSupplierAssignedMaterials(g.supplier_id);
        const supMatIds = new Set(supMats.map((m) => Number(m.id)));
        const nextItems = g.items.map((it) => {
          if (it.material_id > 0 && !supMatIds.has(Number(it.material_id))) {
            const rematched = it.material_master_id
              ? getMaterialsForRow(it.material_master_id, g.supplier_id)[0]
              : undefined;
            groupChanged = true;
            changed = true;
            return {
              ...it,
              material_id: rematched ? Number(rematched.id) : 0,
            };
          }
          if (it.material_id === 0 && it.material_master_id > 0) {
            const rematched = getMaterialsForRow(it.material_master_id, g.supplier_id)[0];
            if (rematched) {
              const rateNum = Number(rematched.purchase_rate || rematched.avg_rate || 0);
              groupChanged = true;
              changed = true;
              return {
                ...it,
                material_id: Number(rematched.id),
                rate: it.rate === "" && rateNum > 0 ? rateNum : it.rate,
              };
            }
          }
          return it;
        });
        return groupChanged ? { ...g, items: nextItems } : g;
      });
      return changed ? next : prev;
    });
  }, [isOpen, supplierMaterialsMap, inventory, projectId, isCompanyWide]);

  const supplierOptions = useMemo(
    () =>
      suppliers.map((s: any) => ({
        id: Number(s.id ?? s.supplier_id),
        label: s.name || s.supplier_name || s.contactPerson || `Supplier #${s.id ?? s.supplier_id}`,
        badge: s.gst || s.phone || undefined,
      })),
    [suppliers]
  );

  const summaryStats = useMemo(() => {
    if (mode === "per_supplier") {
      const poCount = supplierGroups.length;
      const itemCount = supplierGroups.reduce((s, g) => s + g.items.length, 0);
      const grandTotal = supplierGroups.reduce(
        (s, g) =>
          s +
          g.items.reduce(
            (gs, it) => gs + (Number(it.quantity) || 0) * (Number(it.rate) || 0),
            0
          ),
        0
      );
      return { poCount, itemCount, grandTotal };
    }
    const perPoTotal = broadcastItems.reduce(
      (s, it) => s + (Number(it.quantity) || 0) * (Number(it.rate) || 0),
      0
    );
    const poCount = broadcastSupplierIds.length;
    return {
      poCount,
      itemCount: broadcastItems.length * Math.max(1, poCount),
      grandTotal: perPoTotal * poCount,
    };
  }, [mode, supplierGroups, broadcastSupplierIds, broadcastItems]);

  if (!isOpen) return null;

  const resolveMasterSelection = (
    masterId: number,
    currentRow: DraftBulkItem,
    scopeSupplierId?: number,
    isBroadcastMulti?: boolean
  ): DraftBulkItem => {
    const mm =
      effectiveMasters.find((m: any) => Number(m.id) === masterId) ||
      rawMasters.find((m: any) => Number(m.id) === masterId);
    const rowMatchedMats = getMaterialsForRow(masterId, scopeSupplierId, isBroadcastMulti);
    const matchedInv = rowMatchedMats[0];
    if (!mm && !matchedInv) {
      return {
        ...currentRow,
        material_master_id: 0,
        material_id: 0,
        material_name: "",
        unit: "",
        rate: "",
      };
    }
    const masterName =
      mm?.title ||
      mm?.name ||
      mm?.material_name ||
      matchedInv?.material_master_name ||
      matchedInv?.material_name ||
      "";
    const resolvedRate = Number(
      matchedInv?.purchase_rate || matchedInv?.avg_rate || mm?.default_rate || mm?.standard_rate || mm?.rate || 0
    );
    return {
      ...currentRow,
      material_master_id: masterId,
      material_id: matchedInv ? Number(matchedInv.id) : 0,
      material_name: masterName,
      unit: mm?.unit_name || mm?.unit || matchedInv?.unit_name || matchedInv?.unit || currentRow.unit || "Units",
      rate: resolvedRate > 0 ? resolvedRate : "",
    };
  };

  const resolveInventorySelection = (
    matId: number,
    currentRow: DraftBulkItem,
    scopeSupplierId?: number
  ): DraftBulkItem => {
    if (!matId) {
      return { ...currentRow, material_id: 0 };
    }
    const supplierMats = getSupplierAssignedMaterials(scopeSupplierId);
    const mat = supplierMats.find((m) => Number(m.id) === matId);
    if (!mat) {
      return { ...currentRow, material_id: 0 };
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
    const matchedMasterObj = effectiveMasters.find((mm: any) => Number(mm.id) === resolvedMasterId);
    const resolvedRate = Number(
      mat.purchase_rate ||
      mat.avg_rate ||
      matchedMasterObj?.default_rate ||
      matchedMasterObj?.standard_rate ||
      matchedMasterObj?.rate ||
      0
    );
    return {
      ...currentRow,
      material_id: Number(mat.id),
      material_master_id: resolvedMasterId || currentRow.material_master_id || 0,
      material_name: mat.material_name || mat.material_master_name || matchedMasterObj?.name || "",
      unit: mat.unit_name || mat.unit || matchedMasterObj?.unit_name || matchedMasterObj?.unit || "Units",
      rate: resolvedRate > 0 ? resolvedRate : currentRow.rate,
    };
  };

  const handleSiteRequestSelect = (srId: number) => {
    setSiteRequestId(srId);
    const sr = siteRequests.find((r) => r.id === srId);
    if (!sr) return;
    if (sr.boq_item_id) setBoqItemId(Number(sr.boq_item_id));

    const firstSupplierId =
      mode === "per_supplier"
        ? supplierGroups[0]?.supplier_id || 0
        : broadcastSupplierIds.length === 1
          ? broadcastSupplierIds[0]
          : 0;
    const scoped = getSupplierAssignedMaterials(firstSupplierId);
    const mappedItems: DraftBulkItem[] =
      sr.items && sr.items.length > 0
        ? sr.items.map((it) => {
          const mm = effectiveMasters.find((m: any) => Number(m.id) === Number(it.material_master_id));
          const inv = scoped.find(
            (m) =>
              Number(m.material_master_id || 0) === Number(it.material_master_id) ||
              (m.material_name || "").toLowerCase() === (it.description || "").toLowerCase()
          );
          const invRate = Number(inv?.purchase_rate || inv?.avg_rate || 0);
          return {
            material_master_id: Number(it.material_master_id || inv?.material_master_id || 0),
            material_id: Number(inv?.id || 0),
            material_name: mm?.title || mm?.name || inv?.material_name || it.description || "",
            quantity: Number(it.quantity) > 0 ? Number(it.quantity) : "",
            rate: invRate > 0 ? invRate : "",
            unit: it.unit || mm?.unit || inv?.unit_name || inv?.unit || "Units",
          };
        })
        : (() => {
          const mm = effectiveMasters.find((m: any) => Number(m.id) === Number(sr.material_master_id));
          const inv = scoped.find(
            (m) =>
              Number(m.material_master_id || 0) === Number(sr.material_master_id) ||
              (m.material_name || "").toLowerCase() === (sr.description || "").toLowerCase()
          );
          const invRate = Number(inv?.purchase_rate || inv?.avg_rate || 0);
          return [
            {
              material_master_id: Number(sr.material_master_id || inv?.material_master_id || 0),
              material_id: Number(inv?.id || 0),
              material_name: mm?.title || mm?.name || inv?.material_name || sr.description || "",
              quantity: Number(sr.quantity) > 0 ? Number(sr.quantity) : "",
              rate: invRate > 0 ? invRate : "",
              unit: sr.unit || mm?.unit || inv?.unit_name || inv?.unit || "Units",
            },
          ];
        })();

    if (mode === "per_supplier") {
      setSupplierGroups((prev) =>
        prev.map((g, gIdx) =>
          gIdx === 0 ? { ...g, items: mappedItems.map((it) => ({ ...it })) } : g
        )
      );
      setGroupErrors({});
    } else {
      setBroadcastItems(mappedItems);
      setBroadcastItemErrors({});
    }
  };

  // Mode 1 helpers
  const updateSupplierGroup = (gIdx: number, patch: Partial<DraftSupplierGroup>) => {
    if (patch.supplier_id !== undefined) {
      const nextSupplierId = patch.supplier_id;
      loadSupplierMaterials(nextSupplierId);
      const nextSupMats = getSupplierAssignedMaterials(nextSupplierId);
      const isSupLoaded = supplierMaterialsMap[nextSupplierId] !== undefined;
      setSupplierGroups((prev) =>
        prev.map((g, idx) => {
          if (idx !== gIdx) return g;
          const reconciledItems: DraftBulkItem[] = g.items.map((it): DraftBulkItem => {
            if (!nextSupplierId) {
              return {
                ...it,
                material_master_id: 0,
                material_id: 0,
                material_name: "",
                rate: "",
                unit: "",
              };
            }
            const matchedForMaster = it.material_master_id
              ? getMaterialsForRow(it.material_master_id, nextSupplierId)[0]
              : undefined;
            if (matchedForMaster) {
              const matchedRate = Number(matchedForMaster.purchase_rate || matchedForMaster.avg_rate || 0);
              return {
                ...it,
                material_id: Number(matchedForMaster.id),
                rate: matchedRate > 0 ? matchedRate : it.rate,
                unit: matchedForMaster.unit_name || matchedForMaster.unit || it.unit,
              };
            }
            if (it.material_master_id > 0 && (isSupLoaded || nextSupMats.length > 0 || it.material_id > 0)) {
              return {
                ...it,
                material_master_id: 0,
                material_id: 0,
                material_name: "",
                rate: "",
                unit: "",
              };
            }
            return { ...it, material_id: 0 };
          });
          return { ...g, ...patch, items: reconciledItems };
        })
      );
      return;
    }
    setSupplierGroups((prev) => prev.map((g, idx) => (idx === gIdx ? { ...g, ...patch } : g)));
  };

  const updateGroupItem = (gIdx: number, rIdx: number, nextRow: DraftBulkItem) => {
    setSupplierGroups((prev) =>
      prev.map((g, idx) =>
        idx === gIdx
          ? { ...g, items: g.items.map((row, i) => (i === rIdx ? nextRow : row)) }
          : g
      )
    );
  };

  const clearGroupItemErrors = (
    gIdx: number,
    rIdx: number,
    keys: Array<keyof ItemFieldError>
  ) => {
    setGroupErrors((prev) => {
      const gErr = prev[gIdx];
      const rErr = gErr?.items?.[rIdx];
      if (!gErr || !rErr) return prev;
      const nextRowErr = { ...rErr };
      keys.forEach((k) => {
        delete nextRowErr[k];
      });
      const nextItemsErr = { ...(gErr.items || {}) };
      if (Object.keys(nextRowErr).length === 0) {
        delete nextItemsErr[rIdx];
      } else {
        nextItemsErr[rIdx] = nextRowErr;
      }
      return { ...prev, [gIdx]: { ...gErr, items: nextItemsErr } };
    });
  };

  // Mode 2 helpers
  const updateBroadcastItem = (rIdx: number, nextRow: DraftBulkItem) => {
    setBroadcastItems((prev) => prev.map((row, i) => (i === rIdx ? nextRow : row)));
  };

  const clearBroadcastItemErrors = (rIdx: number, keys: Array<keyof ItemFieldError>) => {
    setBroadcastItemErrors((prev) => {
      const existing = prev[rIdx];
      if (!existing) return prev;
      const updated = { ...existing };
      keys.forEach((k) => {
        delete updated[k];
      });
      if (Object.keys(updated).length === 0) {
        const next = { ...prev };
        delete next[rIdx];
        return next;
      }
      return { ...prev, [rIdx]: updated };
    });
  };

  const validateItemsList = (rows: DraftBulkItem[]): Record<number, ItemFieldError> => {
    const errs: Record<number, ItemFieldError> = {};
    rows.forEach((row, idx) => {
      const rowErr: ItemFieldError = {};
      if (!row.material_name.trim() && !row.material_master_id && !row.material_id) {
        rowErr.material_name = "Select or enter material name.";
      } else if (!row.material_name.trim()) {
        rowErr.material_name = "Material name is required.";
      }
      if (row.quantity === "" || Number(row.quantity) <= 0) {
        rowErr.quantity = "Qty > 0 required.";
      }
      if (row.rate === "" || Number(row.rate) <= 0) {
        rowErr.rate = "Rate > 0 required.";
      }
      if (!row.unit.trim()) {
        rowErr.unit = "Unit required.";
      }
      if (Object.keys(rowErr).length > 0) {
        errs[idx] = rowErr;
      }
    });
    return errs;
  };

  const formatApiItems = (rows: DraftBulkItem[]): BulkPOItemPayload[] =>
    rows.map((r) => ({
      material_master_id: r.material_master_id ? Number(r.material_master_id) : null,
      material_id: r.material_id ? Number(r.material_id) : null,
      material_name: r.material_name.trim() || null,
      quantity: Number(r.quantity),
      rate: Number(r.rate),
      unit: r.unit.trim() || "Units",
    }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const nextTopErrors: { project?: string; overrunReason?: string; supplierIds?: string } = {};
    if (!isCompanyWide && !projectId) {
      nextTopErrors.project = "Please select a project.";
    }
    if (overrunRequired && !overrunReason.trim()) {
      nextTopErrors.overrunReason = "Overrun reason is required when exceeding BOQ budget / BOM limit.";
    }

    let hasErrors = Object.keys(nextTopErrors).length > 0;

    if (mode === "per_supplier") {
      const nextGroupErrors: Record<number, GroupFieldError> = {};
      const seenSuppliers = new Set<number>();
      const seenPoNumbers = new Map<string, number>();

      supplierGroups.forEach((g, gIdx) => {
        const gErr: GroupFieldError = {};
        if (!g.supplier_id) {
          gErr.supplier_id = "Please select a supplier.";
          hasErrors = true;
        } else if (seenSuppliers.has(g.supplier_id)) {
          gErr.supplier_id = "Duplicate supplier selected. Combine items into one supplier order.";
          hasErrors = true;
        } else {
          seenSuppliers.add(g.supplier_id);
        }

        const trimmedPo = g.po_number.trim();
        if (trimmedPo) {
          const poKey = trimmedPo.toLowerCase();
          if (seenPoNumbers.has(poKey)) {
            gErr.po_number = "Duplicate PO Number. Use unique values or leave blank to auto-generate.";
            hasErrors = true;
          } else {
            seenPoNumbers.set(poKey, gIdx);
          }
        }

        const itemErrs = validateItemsList(g.items);
        if (Object.keys(itemErrs).length > 0) {
          gErr.items = itemErrs;
          hasErrors = true;
        }

        if (
          gErr.supplier_id ||
          gErr.po_number ||
          gErr.overrun_reason ||
          (gErr.items && Object.keys(gErr.items).length > 0)
        ) {
          nextGroupErrors[gIdx] = gErr;
        }
      });

      setGroupErrors(nextGroupErrors);
      setBroadcastItemErrors({});
    } else {
      if (broadcastSupplierIds.length === 0) {
        nextTopErrors.supplierIds = "Select at least one supplier.";
        hasErrors = true;
      }
      const nextBroadcastErrs = validateItemsList(broadcastItems);
      if (Object.keys(nextBroadcastErrs).length > 0) {
        hasErrors = true;
      }
      setBroadcastItemErrors(nextBroadcastErrs);
      setGroupErrors({});
    }

    setTopErrors(nextTopErrors);

    if (hasErrors) {
      setErrorMsg("Please fill in all highlighted mandatory fields before creating bulk POs.");
      return;
    }

    setLoading(true);
    setErrorMsg("");

    try {
      const basePayload: PurchaseOrderBulkCreatePayload = {
        company_id: companyId || null,
        project_id: isCompanyWide ? null : projectId,
        is_company_wide: isCompanyWide,
        boq_item_id: !isCompanyWide && boqItemId ? boqItemId : null,
        site_request_id: !isCompanyWide && siteRequestId ? siteRequestId : null,
        overrun_reason: overrunReason.trim() || null,
      };

      const payload: PurchaseOrderBulkCreatePayload =
        mode === "per_supplier"
          ? {
            ...basePayload,
            supplier_orders: supplierGroups.map((g) => ({
              supplier_id: g.supplier_id,
              po_number: g.po_number.trim() || null,
              overrun_reason: g.overrun_reason.trim() || null,
              items: formatApiItems(g.items),
            })),
            supplier_ids: null,
            items: null,
          }
          : {
            ...basePayload,
            supplier_orders: null,
            supplier_ids: broadcastSupplierIds.map((id) => Number(id)),
            items: formatApiItems(broadcastItems),
          };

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
              : err?.message || "Failed to create Bulk Purchase Orders.";
      if (/exceeds remaining boq|boq budget|boq bom|overrun_reason|overrun reason/i.test(msg)) {
        setOverrunRequired(true);
      }

      const hasUnassignedItems =
        mode === "per_supplier"
          ? supplierGroups.some((g) => g.items.some((it) => !it.material_id))
          : broadcastItems.some((it) => !it.material_id);
      const isDbOrServerError =
        Number(err?.response?.status) >= 500 || /database error/i.test(msg);

      if (isDbOrServerError && hasUnassignedItems) {
        setErrorMsg(
          `${msg}: One or more selected items have no assigned Material record for that supplier (material_id: null). Try selecting a Material Master marked "Assigned" for the supplier, or verify backend create-bulk handling.`
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const getMasterOptionsForScope = (scopeSupplierId?: number, isBroadcastMulti?: boolean) => {
    if (isBroadcastMulti) {
      return [
        { id: "", label: "Select Material Master" },
        ...effectiveMasters.map((mm: any) => ({
          id: mm.id,
          label: mm.title || mm.name || mm.material_name || `Master #${mm.id}`,
        })),
      ];
    }

    if (!scopeSupplierId || scopeSupplierId <= 0) {
      return [{ id: "", label: "Select Supplier First" }];
    }

    const isLoading = Boolean(loadingSupplierMaterials[scopeSupplierId]);
    const assignedMats = getSupplierAssignedMaterials(scopeSupplierId);
    const assignedOptions: Array<{ id: string | number; label: string; badge?: string }> = [];
    const seenMasterIds = new Set<number>();

    effectiveMasters.forEach((mm: any) => {
      const mmId = Number(mm.id);
      const mmTitle = mm.title || mm.name || mm.material_name || `Master #${mm.id}`;
      const mmNameNorm = String(mmTitle).trim().toLowerCase();
      const matchedMat = assignedMats.find(
        (m) =>
          Number(m.material_master_id || 0) === mmId ||
          (mmNameNorm !== "" &&
            String(m.material_name || m.material_master_name || "")
              .trim()
              .toLowerCase() === mmNameNorm)
      );

      if (matchedMat) {
        seenMasterIds.add(mmId);
        assignedOptions.push({
          id: mm.id,
          label: mmTitle,
          badge: matchedMat.material_code ? `Assigned • ${matchedMat.material_code}` : "Assigned",
        });
      }
    });

    // Include any assigned material with a master ID not already matched in effectiveMasters
    assignedMats.forEach((m) => {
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
        seenMasterIds.add(mMasterId);
        assignedOptions.push({
          id: mMasterId,
          label,
          badge: m.material_code ? `Assigned • ${m.material_code}` : "Assigned",
        });
      }
    });

    const emptyLabel = isLoading
      ? "Loading supplier materials..."
      : assignedOptions.length === 0
        ? "No assigned material master for supplier"
        : "Select Material Master";

    return [{ id: "", label: emptyLabel }, ...assignedOptions];
  };

  const renderItemsTable = ({
    rows,
    scopeSupplierId,
    isBroadcastMulti,
    rowErrors,
    onChangeRow,
    onAddRow,
    onRemoveRow,
    onClearError,
  }: {
    rows: DraftBulkItem[];
    scopeSupplierId?: number;
    isBroadcastMulti?: boolean;
    rowErrors: Record<number, ItemFieldError>;
    onChangeRow: (idx: number, next: DraftBulkItem) => void;
    onAddRow: () => void;
    onRemoveRow: (idx: number) => void;
    onClearError: (idx: number, keys: Array<keyof ItemFieldError>) => void;
  }) => {
    const isLoadingSupplier = Boolean(scopeSupplierId && loadingSupplierMaterials[scopeSupplierId]);
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black text-slate-700 uppercase tracking-wider">
            Line Items <span className="text-rose-500">*</span>
          </span>
          <button
            type="button"
            onClick={onAddRow}
            className="px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary hover:text-white rounded-xl text-xs font-bold flex items-center gap-1 transition-all"
          >
            <Plus className="w-3.5 h-3.5" /> Add Row
          </button>
        </div>

        <div className="border border-slate-200 rounded-2xl overflow-x-auto bg-white">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
              <tr>
                <th className="px-2.5 py-2.5 whitespace-nowrap">Material Master</th>
                <th className="px-2.5 py-2.5 whitespace-nowrap">Material</th>
                <th className="px-2.5 py-2.5 min-w-[140px] whitespace-nowrap">
                  Material Name <span className="text-rose-500">*</span>
                </th>
                <th className="px-2.5 py-2.5 min-w-[90px] whitespace-nowrap">
                  Quantity <span className="text-rose-500">*</span>
                </th>
                <th className="px-2.5 py-2.5 min-w-[90px] whitespace-nowrap">
                  Rate <span className="text-rose-500">*</span>
                </th>
                <th className="px-2.5 py-2.5 min-w-[85px] whitespace-nowrap">
                  Unit <span className="text-rose-500">*</span>
                </th>
                <th className="px-2.5 py-2.5 text-right whitespace-nowrap">Line Total</th>
                <th className="px-2 py-2.5 w-9"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, idx) => {
                const rowErr = rowErrors[idx] || {};
                const lineTotal = (Number(row.quantity) || 0) * (Number(row.rate) || 0);
                return (
                  <tr key={idx}>
                    {/* 1. material_master_id */}
                    <td className="px-2.5 py-2 align-top min-w-[160px]">
                      <CustomSelect
                        disabled={Boolean(!isBroadcastMulti && !scopeSupplierId)}
                        value={row.material_master_id || ""}
                        onChange={(val) => {
                          onChangeRow(
                            idx,
                            resolveMasterSelection(Number(val) || 0, row, scopeSupplierId, isBroadcastMulti)
                          );
                          onClearError(idx, ["material_name", "rate", "unit"]);
                        }}
                        options={getMasterOptionsForScope(scopeSupplierId, isBroadcastMulti)}
                        placeholder={
                          !isBroadcastMulti && !scopeSupplierId
                            ? "Select Supplier First"
                            : "Select Material Master"
                        }
                        searchable={false}
                        placement="bottom"
                        maxHeight="max-h-48"
                        portal
                      />
                    </td>

                    {/* 2. material_id */}
                    <td className="px-2.5 py-2 align-top min-w-[160px]">
                      {(() => {
                        const rowMaterials = getMaterialsForRow(
                          row.material_master_id,
                          scopeSupplierId,
                          isBroadcastMulti
                        );
                        const emptyLabel = isBroadcastMulti
                          ? "Multi-supplier (Master only)"
                          : !scopeSupplierId
                            ? "Select Supplier First"
                            : isLoadingSupplier
                              ? "Loading supplier materials..."
                              : rowMaterials.length === 0
                                ? "No assigned material for supplier"
                                : "Select Material";
                        return (
                          <CustomSelect
                            disabled={Boolean(isBroadcastMulti || !scopeSupplierId)}
                            value={isBroadcastMulti ? "" : row.material_id || ""}
                            onChange={(val) => {
                              onChangeRow(idx, resolveInventorySelection(Number(val) || 0, row, scopeSupplierId));
                              onClearError(idx, ["material_name", "rate", "unit"]);
                            }}
                            options={[
                              { id: "", label: emptyLabel },
                              ...rowMaterials.map((m) => ({
                                id: m.id,
                                label: m.material_name || (m as any).material_master_name || `Material #${m.id}`,
                                badge: m.material_code || undefined,
                              })),
                            ]}
                            placeholder={emptyLabel}
                            searchable={false}
                            placement="bottom"
                            maxHeight="max-h-48"
                            portal
                          />
                        );
                      })()}
                    </td>

                    {/* 3. material_name */}
                    <td className="px-2.5 py-2 align-top min-w-[140px]">
                      <input
                        type="text"
                        value={row.material_name}
                        onChange={(e) => {
                          onChangeRow(idx, { ...row, material_name: e.target.value });
                          if (e.target.value.trim()) onClearError(idx, ["material_name"]);
                        }}
                        placeholder="Material Name"
                        className={`w-full px-2.5 py-2 border rounded-lg font-bold text-slate-800 outline-none ${rowErr.material_name
                          ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15 focus:border-rose-500"
                          : "bg-slate-50 border-slate-200 focus:border-primary"
                          }`}
                      />
                      {rowErr.material_name && (
                        <p className="mt-1 text-[10px] font-semibold text-rose-600 leading-tight">
                          {rowErr.material_name}
                        </p>
                      )}
                    </td>

                    {/* 4. quantity */}
                    <td className="px-2.5 py-2 align-top min-w-[90px]">
                      <input
                        type="number"
                        min={0.01}
                        step="any"
                        placeholder="Qty"
                        value={row.quantity}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) => {
                          const nextVal = parseNonNegativeInput(e);
                          onChangeRow(idx, { ...row, quantity: nextVal });
                          if (nextVal !== "" && Number(nextVal) > 0) onClearError(idx, ["quantity"]);
                        }}
                        className={`w-full px-2.5 py-2 border rounded-lg font-bold text-slate-800 outline-none ${rowErr.quantity
                          ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15 focus:border-rose-500"
                          : "bg-slate-50 border-slate-200 focus:border-primary"
                          }`}
                      />
                      {rowErr.quantity && (
                        <p className="mt-1 text-[10px] font-semibold text-rose-600 leading-tight">
                          {rowErr.quantity}
                        </p>
                      )}
                    </td>

                    {/* 5. rate */}
                    <td className="px-2.5 py-2 align-top min-w-[90px]">
                      <input
                        type="number"
                        min={0.01}
                        step="any"
                        placeholder="Rate"
                        value={row.rate}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) => {
                          const nextVal = parseNonNegativeInput(e);
                          onChangeRow(idx, { ...row, rate: nextVal });
                          if (nextVal !== "" && Number(nextVal) > 0) onClearError(idx, ["rate"]);
                        }}
                        className={`w-full px-2.5 py-2 border rounded-lg font-bold text-slate-800 outline-none ${rowErr.rate
                          ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15 focus:border-rose-500"
                          : "bg-slate-50 border-slate-200 focus:border-primary"
                          }`}
                      />
                      {rowErr.rate && (
                        <p className="mt-1 text-[10px] font-semibold text-rose-600 leading-tight">
                          {rowErr.rate}
                        </p>
                      )}
                    </td>

                    {/* 6. unit */}
                    <td className="px-2.5 py-2 align-top min-w-[85px]">
                      <input
                        type="text"
                        value={row.unit}
                        onChange={(e) => {
                          onChangeRow(idx, { ...row, unit: e.target.value });
                          if (e.target.value.trim()) onClearError(idx, ["unit"]);
                        }}
                        placeholder="Unit"
                        className={`w-full px-2.5 py-2 border rounded-lg font-bold text-slate-800 outline-none ${rowErr.unit
                          ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15 focus:border-rose-500"
                          : "bg-slate-50 border-slate-200 focus:border-primary"
                          }`}
                      />
                      {rowErr.unit && (
                        <p className="mt-1 text-[10px] font-semibold text-rose-600 leading-tight">
                          {rowErr.unit}
                        </p>
                      )}
                    </td>

                    {/* Line Total */}
                    <td className="px-3 py-3 align-top text-right font-black text-slate-800 whitespace-nowrap">
                      ₹{lineTotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                    </td>

                    <td className="px-3 py-2 align-top text-right">
                      <button
                        type="button"
                        disabled={rows.length <= 1}
                        onClick={() => onRemoveRow(idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 disabled:opacity-30"
                        title="Remove item row"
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
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-indigo-50/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-900 tracking-tight">
                Create Bulk Purchase Orders (Multi-Supplier)
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Creates one atomic Purchase Order per supplier across multiple suppliers
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 rounded-xl transition-colors"
          >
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

          {/* Top-Level Shared Context Fields in Schema Sequence */}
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
                  setTopErrors((prev) => ({ ...prev, project: undefined }));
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
                error={!isCompanyWide && Boolean(topErrors.project)}
              />
              {!isCompanyWide && topErrors.project && (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">{topErrors.project}</p>
              )}
            </div>

            {/* 3. is_company_wide */}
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
                    setTopErrors((prev) => ({ ...prev, project: undefined }));
                  }
                }}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
              >
                <option value="false">False (Site-wise POs)</option>
                <option value="true">True (Company-wide Common POs)</option>
              </select>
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
                placement="bottom"
                maxHeight="max-h-36"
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
                placement="bottom"
                maxHeight="max-h-28"
              />
            </div>

            {/* 6. overrun_reason */}
            <div className="min-w-0">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                Overrun Reason{" "}
                {overrunRequired ? (
                  <span className="text-rose-500">* (Required)</span>
                ) : (
                  <span className="text-slate-400 font-normal normal-case">(Optional)</span>
                )}
              </label>
              <input
                type="text"
                maxLength={500}
                value={overrunReason}
                onChange={(e) => {
                  setOverrunReason(e.target.value);
                  if (topErrors.overrunReason && e.target.value.trim()) {
                    setTopErrors((prev) => ({ ...prev, overrunReason: undefined }));
                  }
                }}
                placeholder={
                  overrunRequired
                    ? "Enter reason for exceeding BOQ budget / BOM limit..."
                    : "Optional global reason if exceeding BOQ budget"
                }
                className={`w-full px-3 py-2.5 border rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary ${topErrors.overrunReason
                  ? "bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/15"
                  : overrunRequired
                    ? "bg-amber-50 border-amber-400 ring-2 ring-amber-200"
                    : "bg-slate-50 border-slate-200"
                  }`}
              />
              {topErrors.overrunReason && (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">{topErrors.overrunReason}</p>
              )}
            </div>
          </div>

          {/* Bulk Order Structure Switcher */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                Multi-Supplier Mode
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode("per_supplier");
                  setErrorMsg("");
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${mode === "per_supplier"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
              >
                Per-Supplier Orders (`supplier_orders`)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("broadcast_items");
                  setErrorMsg("");
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${mode === "broadcast_items"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
              >
                Same Items to Multiple Suppliers (`supplier_ids` + `items`)
              </button>
            </div>
          </div>

          {/* Mode 1: supplier_orders */}
          {mode === "per_supplier" ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                    Supplier Order Groups ({supplierGroups.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Each supplier group generates its own atomic Purchase Order with custom PO number & line items.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSupplierGroups((prev) => [...prev, emptySupplierGroup()])}
                  className="px-3.5 py-2 bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
                >
                  <Plus className="w-4 h-4" /> Add Supplier Order
                </button>
              </div>

              {supplierGroups.map((group, gIdx) => {
                const gErr = groupErrors[gIdx] || {};
                const groupTotal = group.items.reduce(
                  (s, it) => s + (Number(it.quantity) || 0) * (Number(it.rate) || 0),
                  0
                );
                return (
                  <div
                    key={gIdx}
                    className="border border-slate-200 rounded-2xl p-4 bg-slate-50/60 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-700 text-xs font-black">
                          Supplier PO #{gIdx + 1}
                        </span>
                        <span className="text-xs font-bold text-slate-600">
                          Subtotal:{" "}
                          <span className="text-slate-900 font-black">
                            ₹{groupTotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </span>
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={supplierGroups.length <= 1}
                        onClick={() => {
                          if (supplierGroups.length <= 1) return;
                          setSupplierGroups((prev) => prev.filter((_, idx) => idx !== gIdx));
                          setGroupErrors({});
                        }}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-35 flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove Supplier
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* supplier_id */}
                      <div className="min-w-0">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                          Supplier <span className="text-rose-500">*</span>
                        </label>
                        <CustomSelect
                          value={group.supplier_id ? String(group.supplier_id) : ""}
                          onChange={(val) => {
                            updateSupplierGroup(gIdx, { supplier_id: val ? Number(val) : 0 });
                            setGroupErrors((prev) => ({
                              ...prev,
                              [gIdx]: { ...prev[gIdx], supplier_id: undefined },
                            }));
                            if (errorMsg) setErrorMsg("");
                          }}
                          options={[
                            { id: "", label: "Select Supplier" },
                            ...supplierOptions.map((s) => ({
                              id: String(s.id),
                              label: s.label,
                              badge: s.badge,
                            })),
                          ]}
                          placeholder="Select Supplier"
                          searchable={false}
                          placement="bottom"
                          maxHeight="max-h-44"
                          portal
                          error={Boolean(gErr.supplier_id)}
                        />
                        {gErr.supplier_id && (
                          <p className="mt-1 text-[11px] font-semibold text-rose-600">
                            {gErr.supplier_id}
                          </p>
                        )}
                      </div>

                      {/* po_number */}
                      <div className="min-w-0">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                          PO Number <span className="text-slate-400 font-normal normal-case">(Optional)</span>
                        </label>
                        <input
                          type="text"
                          value={group.po_number}
                          onChange={(e) => {
                            updateSupplierGroup(gIdx, { po_number: e.target.value });
                            if (gErr.po_number) {
                              setGroupErrors((prev) => ({
                                ...prev,
                                [gIdx]: { ...prev[gIdx], po_number: undefined },
                              }));
                            }
                          }}
                          placeholder="Auto-generated if left blank"
                          className={`w-full px-3 py-2.5 bg-white border ${gErr.po_number ? "border-rose-400" : "border-slate-200"
                            } rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary`}
                        />
                        {gErr.po_number && (
                          <p className="mt-1 text-[11px] font-semibold text-rose-600">
                            {gErr.po_number}
                          </p>
                        )}
                      </div>

                      {/* overrun_reason (group) */}
                      <div className="min-w-0">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1">
                          Supplier Overrun Reason <span className="text-slate-400 font-normal normal-case">(Optional)</span>
                        </label>
                        <input
                          type="text"
                          maxLength={500}
                          value={group.overrun_reason}
                          onChange={(e) =>
                            updateSupplierGroup(gIdx, { overrun_reason: e.target.value })
                          }
                          placeholder="Optional supplier-specific overrun reason"
                          className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800 outline-none focus:border-primary"
                        />
                      </div>
                    </div>

                    {renderItemsTable({
                      rows: group.items,
                      scopeSupplierId: group.supplier_id || undefined,
                      rowErrors: gErr.items || {},
                      onChangeRow: (rIdx, nextRow) => updateGroupItem(gIdx, rIdx, nextRow),
                      onAddRow: () =>
                        updateSupplierGroup(gIdx, { items: [...group.items, emptyItem()] }),
                      onRemoveRow: (rIdx) => {
                        if (group.items.length <= 1) return;
                        updateSupplierGroup(gIdx, {
                          items: group.items.filter((_, idx) => idx !== rIdx),
                        });
                        setGroupErrors((prev) => {
                          const existing = prev[gIdx];
                          if (!existing) return prev;
                          return { ...prev, [gIdx]: { ...existing, items: {} } };
                        });
                      },
                      onClearError: (rIdx, keys) => clearGroupItemErrors(gIdx, rIdx, keys),
                    })}
                  </div>
                );
              })}
            </div>
          ) : (
            /* Mode 2: supplier_ids + items */
            <div className="space-y-4">
              <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50/60 space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1.5">
                    Select Multiple Suppliers <span className="text-rose-500">*</span>
                  </label>
                  <CustomMultiSelect
                    values={broadcastSupplierIds}
                    onChange={(vals) => {
                      const nextIds = vals.map((v) => Number(v));
                      setBroadcastSupplierIds(nextIds);
                      nextIds.forEach((id) => loadSupplierMaterials(id));
                      if (nextIds.length > 1) {
                        setBroadcastItems((prev) => prev.map((it) => ({ ...it, material_id: 0 })));
                      }
                      setTopErrors((prev) => ({ ...prev, supplierIds: undefined }));
                      if (errorMsg) setErrorMsg("");
                    }}
                    options={supplierOptions}
                    placeholder="Choose two or more suppliers..."
                    searchable={false}
                  />
                  {topErrors.supplierIds && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">
                      {topErrors.supplierIds}
                    </p>
                  )}
                  <p className="mt-1.5 text-xs text-slate-500">
                    The item list below will be cloned to create 1 atomic Purchase Order for each selected supplier.
                  </p>
                </div>

                {renderItemsTable({
                  rows: broadcastItems,
                  scopeSupplierId: broadcastSupplierIds.length === 1 ? broadcastSupplierIds[0] : undefined,
                  isBroadcastMulti: broadcastSupplierIds.length > 1,
                  rowErrors: broadcastItemErrors,
                  onChangeRow: (rIdx, nextRow) => updateBroadcastItem(rIdx, nextRow),
                  onAddRow: () => setBroadcastItems((prev) => [...prev, emptyItem()]),
                  onRemoveRow: (rIdx) => {
                    if (broadcastItems.length <= 1) return;
                    setBroadcastItems((prev) => prev.filter((_, idx) => idx !== rIdx));
                    setBroadcastItemErrors({});
                  },
                  onClearError: clearBroadcastItemErrors,
                })}
              </div>
            </div>
          )}

          {/* Atomic Summary Strip */}
          <div className="bg-indigo-50/70 border border-indigo-100 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-indigo-900">
              Batch Output:{" "}
              <span className="font-black">
                {summaryStats.poCount} Atomic Purchase Order{summaryStats.poCount === 1 ? "" : "s"}
              </span>{" "}
              • {summaryStats.itemCount} Line Item{summaryStats.itemCount === 1 ? "" : "s"}
            </div>
            <div className="text-xs font-black text-indigo-900">
              Estimated Total Valuation: ₹
              {summaryStats.grandTotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </div>
          </div>

          {/* Sticky Footer Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-50"
            >
              {loading ? "Saving Bulk Purchase Order..." : "Save Bulk Purchase Order"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default BulkCreatePOModal;
