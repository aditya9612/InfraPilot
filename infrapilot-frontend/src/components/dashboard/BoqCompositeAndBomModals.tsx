import React, { useEffect, useState } from "react";
import { X, Plus, Trash2, Layers, BarChart3, CheckCircle2, AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";
import { boqService } from "../../services/boqService";
import { masterService, type MasterEntity } from "../../services/masterService";
import { materialService } from "../../services/materialService";
import { BOQ_CATEGORIES } from "../../config/constants";
import { CustomSelect } from "../common/CustomDropdown";
import type { BoqItem } from "../../types/boq";
import type { Material } from "../../types/material";

interface CompositeMaterialDraft {
  material_name: string;
  unit: string;
  estimated_qty: number;
  quantity_per_unit: number;
  estimated_rate: number;
  material_id: number;
  material_master_id: number;
  category: string;
  notes: string;
}

interface CompositeItemDraft {
  item_code: string;
  item_name: string;
  description: string;
  category: string;
  quantity: number | "";
  unit: string;
  unit_cost: number | "";
  rate_per_unit: number | "";
  activity_type_id: number;
  materials: CompositeMaterialDraft[];
}

interface BomDraftRow {
  material_master_id: number;
  material_name?: string;
  quantity_per_unit: number;
  total_estimated_quantity: number;
  unit: string;
  estimated_rate: number;
  notes: string;
}

const createEmptyCompositeMaterial = (): CompositeMaterialDraft => ({
  material_name: "",
  unit: "Bags",
  estimated_qty: 0,
  quantity_per_unit: 0,
  estimated_rate: 0,
  material_id: 0,
  material_master_id: 0,
  category: "",
  notes: "",
});

const createEmptyCompositeItem = (index = 1): CompositeItemDraft => ({
  item_code: `BOQ-${String(index).padStart(3, "0")}`,
  item_name: "",
  description: "",
  category: BOQ_CATEGORIES?.[0] || "Civil",
  quantity: "",
  unit: "",
  unit_cost: "",
  rate_per_unit: "",
  activity_type_id: 0,
  materials: [createEmptyCompositeMaterial()],
});

/* ═══════════════════════════════════════════════════════════════
   1. COMPOSITE CREATE BOQ + BOM MODAL (POST /api/v1/boq/composite-create)
   ═══════════════════════════════════════════════════════════════ */
export const CompositeCreateBOQModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  projectId: number | null;
  projects: Array<{
    id: number;
    name?: string;
    project_name?: string;
    client_name?: string;
    owner_name?: string;
    client?: { name?: string };
    owner?: { name?: string };
  }>;
  onSuccess: () => Promise<void> | void;
}> = ({ isOpen, onClose, projectId, projects, onSuccess }) => {
  const [selectedProjId, setSelectedProjId] = useState<number>(projectId || 0);
  const [projectName, setProjectName] = useState<string>("");
  const [clientName, setClientName] = useState<string>("");
  const [boqGroupName, setBoqGroupName] = useState<string>("");
  const [items, setItems] = useState<CompositeItemDraft[]>([createEmptyCompositeItem(1)]);

  const [activityTypes, setActivityTypes] = useState<MasterEntity[]>([]);
  const [masterMaterials, setMasterMaterials] = useState<MasterEntity[]>([]);
  const [siteMaterials, setSiteMaterials] = useState<Material[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const syncProjectFields = (projId: number) => {
    const matched = projects.find((p) => Number(p.id) === Number(projId));
    setProjectName(matched?.project_name || matched?.name || "");
    const resolvedClient =
      matched?.client_name || matched?.owner_name || matched?.client?.name || matched?.owner?.name || "";
    setClientName(resolvedClient || "");
  };

  useEffect(() => {
    if (!isOpen) return;
    const initialProj = projectId || projects[0]?.id || 0;
    setSelectedProjId(initialProj);
    syncProjectFields(initialProj);
    setBoqGroupName("");
    setItems([createEmptyCompositeItem(1)]);

    Promise.all([
      masterService.getEntities("materials").catch(() => []),
      masterService.getEntities("activity-types").catch(() => []),
    ]).then(([mats, actTypes]) => {
      const mList = Array.isArray(mats) ? mats : (mats as any)?.items || (mats as any)?.data || [];
      const aList = Array.isArray(actTypes) ? actTypes : (actTypes as any)?.items || (actTypes as any)?.data || [];
      setMasterMaterials(mList);
      setActivityTypes(aList);
      if (aList.length > 0) {
        setItems((prev) =>
          prev.map((it) => (it.activity_type_id ? it : { ...it, activity_type_id: Number(aList[0].id) }))
        );
      }
    });
  }, [isOpen, projectId]);

  useEffect(() => {
    if (!isOpen || !selectedProjId) {
      setSiteMaterials([]);
      return;
    }
    materialService
      .listMaterials(selectedProjId)
      .then((res) => setSiteMaterials(Array.isArray(res) ? res : []))
      .catch(() => setSiteMaterials([]));
  }, [isOpen, selectedProjId]);

  if (!isOpen) return null;

  const updateItemField = <K extends keyof CompositeItemDraft>(
    itemIdx: number,
    field: K,
    value: CompositeItemDraft[K]
  ) => {
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== itemIdx) return it;
        const next: CompositeItemDraft = { ...it, [field]: value };
        if (field === "quantity") {
          const boqQty = Number(value) || 0;
          next.materials = it.materials.map((m) => ({
            ...m,
            estimated_qty: m.quantity_per_unit > 0 ? Number((m.quantity_per_unit * boqQty).toFixed(2)) : m.estimated_qty,
          }));
        }
        return next;
      })
    );
  };

  const updateMaterialField = <K extends keyof CompositeMaterialDraft>(
    itemIdx: number,
    matIdx: number,
    field: K,
    value: CompositeMaterialDraft[K]
  ) => {
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== itemIdx) return it;
        const boqQty = Number(it.quantity) || 0;
        const nextMaterials = it.materials.map((m, mIdx) => {
          if (mIdx !== matIdx) return m;
          const updated = { ...m, [field]: value };
          if (field === "quantity_per_unit") {
            updated.estimated_qty = Number(((Number(value) || 0) * boqQty).toFixed(2));
          }
          return updated;
        });
        return { ...it, materials: nextMaterials };
      })
    );
  };

  const handleSelectSiteMaterial = (itemIdx: number, matIdx: number, matId: number) => {
    const foundSite = siteMaterials.find((m) => Number(m.id) === matId);
    const linkedMaster = foundSite?.material_master_id
      ? masterMaterials.find((mm) => Number(mm.id) === Number(foundSite.material_master_id))
      : undefined;

    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== itemIdx) return it;
        return {
          ...it,
          materials: it.materials.map((m, mIdx) => {
            if (mIdx !== matIdx) return m;
            return {
              ...m,
              material_id: matId,
              material_master_id: foundSite?.material_master_id ? Number(foundSite.material_master_id) : m.material_master_id,
              material_name: foundSite?.material_name || linkedMaster?.name || m.material_name,
              unit: foundSite?.unit_name || foundSite?.unit || linkedMaster?.unit || m.unit,
              estimated_rate: Number(foundSite?.purchase_rate ?? foundSite?.avg_rate ?? linkedMaster?.default_rate ?? m.estimated_rate ?? 0),
              category: foundSite?.category || linkedMaster?.category || m.category,
            };
          }),
        };
      })
    );
  };

  const handleSelectMasterMaterial = (itemIdx: number, matIdx: number, masterId: number) => {
    const foundMaster = masterMaterials.find((mm) => Number(mm.id) === masterId);
    const matchingSite = siteMaterials.find((sm) => Number(sm.material_master_id) === masterId);

    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== itemIdx) return it;
        return {
          ...it,
          materials: it.materials.map((m, mIdx) => {
            if (mIdx !== matIdx) return m;
            return {
              ...m,
              material_master_id: masterId,
              material_id: matchingSite ? Number(matchingSite.id) : m.material_id,
              material_name: foundMaster?.name || matchingSite?.material_name || m.material_name,
              unit: foundMaster?.unit || matchingSite?.unit_name || matchingSite?.unit || m.unit,
              estimated_rate: Number(foundMaster?.default_rate ?? matchingSite?.purchase_rate ?? m.estimated_rate ?? 0),
              category: foundMaster?.category || matchingSite?.category || m.category,
            };
          }),
        };
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjId) {
      toast.error("Please select a Project.");
      return;
    }
    if (!boqGroupName.trim()) {
      toast.error("Please enter a BOQ Group Name.");
      return;
    }
    if (items.some((it) => !it.item_name.trim())) {
      toast.error("Every BOQ item requires an Item Name.");
      return;
    }
    if (items.some((it) => it.quantity === "" || Number(it.quantity) <= 0)) {
      toast.error("Every BOQ item requires a Quantity greater than 0.");
      return;
    }
    if (items.some((it) => !it.unit.trim())) {
      toast.error("Every BOQ item requires a Unit.");
      return;
    }
    if (items.some((it) => it.unit_cost === "" || isNaN(Number(it.unit_cost)) || Number(it.unit_cost) < 0)) {
      toast.error("Every BOQ item requires a valid Unit Cost.");
      return;
    }

    const payload = {
      project_id: Number(selectedProjId),
      project_name: projectName.trim(),
      client_name: clientName.trim(),
      boq_group_name: boqGroupName.trim(),
      items: items.map((it) => ({
        item_code: it.item_code.trim(),
        item_name: it.item_name.trim(),
        description: it.description.trim() || it.item_name.trim(),
        category: it.category,
        quantity: Number(it.quantity),
        unit: it.unit.trim(),
        unit_cost: Number(it.unit_cost),
        rate_per_unit: Number(it.rate_per_unit === "" ? it.unit_cost : it.rate_per_unit),
        activity_type_id: it.activity_type_id ? Number(it.activity_type_id) : undefined,
        materials: it.materials
          .filter((m) => m.material_name.trim() || m.material_master_id > 0 || m.material_id > 0)
          .map((m) => ({
            material_name: m.material_name.trim(),
            unit: m.unit.trim(),
            estimated_qty: Number(m.estimated_qty),
            quantity_per_unit: Number(m.quantity_per_unit),
            estimated_rate: Number(m.estimated_rate),
            material_id: m.material_id ? Number(m.material_id) : undefined,
            material_master_id: m.material_master_id ? Number(m.material_master_id) : undefined,
            category: m.category.trim(),
            notes: m.notes.trim(),
          })),
      })),
    };

    setSubmitting(true);
    try {
      const res = await boqService.compositeCreateBoq(payload);
      toast.success(
        res?.message ||
          `Composite BOQ created (${res?.quotation_no || res?.boq_group_name || `${items.length} item(s)`})`
      );
      await onSuccess();
      onClose();
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast.error(
        typeof detail === "string"
          ? detail
          : Array.isArray(detail)
          ? detail.map((d: any) => d?.msg || JSON.stringify(d)).join(", ")
          : "Failed to create composite BOQ."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const fieldLabelClass = "text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-1.5";
  const fieldInputClass =
    "w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all placeholder:text-slate-300";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4.5 border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 to-blue-50/50 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shadow-sm">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 leading-tight">Composite BOQ &amp; BOM Create</h2>
              <p className="text-xs text-slate-500 mt-0.5">Create BOQ items with standard material BOM &amp; auto quotation draft</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form id="composite-boq-form" onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* Top-level Project & Group Info */}
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
            <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider border-l-4 border-indigo-600 pl-2.5">
              Project &amp; BOQ Group Details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className={fieldLabelClass}>
                  Project <span className="text-rose-500">*</span>
                </label>
                <CustomSelect
                  portal={true}
                  placement="auto"
                  maxHeight="max-h-48"
                  searchable={false}
                  value={selectedProjId || ""}
                  onChange={(val) => {
                    const id = Number(val);
                    setSelectedProjId(id);
                    syncProjectFields(id);
                  }}
                  options={[
                    { id: "", label: "Select Project" },
                    ...projects.map((p) => ({
                      id: Number(p.id),
                      label: p.project_name || p.name || `Project #${p.id}`,
                    })),
                  ]}
                  placeholder="Select Project"
                  triggerClassName="h-10 px-3.5 py-2 bg-white text-xs font-bold rounded-xl"
                />
              </div>

              <div>
                <label className={fieldLabelClass}>
                  Client Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Rajesh Sharma"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className={fieldInputClass}
                />
              </div>

              <div>
                <label className={fieldLabelClass}>
                  BOQ Group Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Main Civil BOQ"
                  value={boqGroupName}
                  onChange={(e) => setBoqGroupName(e.target.value)}
                  className={fieldInputClass}
                />
              </div>
            </div>
          </div>

          {/* Items Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider border-l-4 border-primary pl-2.5">
                BOQ Items ({items.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setItems((prev) => [
                    ...prev,
                    {
                      ...createEmptyCompositeItem(prev.length + 1),
                      activity_type_id: activityTypes[0]?.id ? Number(activityTypes[0].id) : 0,
                    },
                  ])
                }
                className="px-3.5 py-2 bg-indigo-50 text-indigo-700 hover:bg-indigo-600 hover:text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
              >
                <Plus className="w-3.5 h-3.5" /> Add BOQ Item
              </button>
            </div>

            {items.map((item, itemIdx) => (
              <div key={itemIdx} className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white shadow-sm space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <span className="inline-flex items-center gap-2 text-xs font-black text-indigo-700 uppercase tracking-wider">
                    <span className="w-2 h-2 rounded-full bg-indigo-600" />
                    Item #{itemIdx + 1}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== itemIdx))}
                      className="text-xs font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove Item
                    </button>
                  )}
                </div>

                {/* Exact Item Fields Sequence: item_code, item_name, description, category, quantity, unit, unit_cost, rate_per_unit, activity_type_id */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className={fieldLabelClass}>Item Code</label>
                    <input
                      type="text"
                      placeholder="BOQ-001"
                      value={item.item_code}
                      onChange={(e) => updateItemField(itemIdx, "item_code", e.target.value)}
                      className={fieldInputClass}
                    />
                  </div>
                  <div>
                    <label className={fieldLabelClass}>
                      Item Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. M25 RCC Slab Casting"
                      value={item.item_name}
                      onChange={(e) => updateItemField(itemIdx, "item_name", e.target.value)}
                      className={fieldInputClass}
                    />
                  </div>
                  <div>
                    <label className={fieldLabelClass}>Description</label>
                    <input
                      type="text"
                      placeholder="Work specification / scope"
                      value={item.description}
                      onChange={(e) => updateItemField(itemIdx, "description", e.target.value)}
                      className={fieldInputClass}
                    />
                  </div>
                  <div>
                    <label className={fieldLabelClass}>Category</label>
                    <CustomSelect
                      portal={true}
                      placement="auto"
                      maxHeight="max-h-48"
                      searchable={false}
                      value={item.category}
                      onChange={(val) => updateItemField(itemIdx, "category", String(val || "Civil"))}
                      options={(BOQ_CATEGORIES || ["Civil", "Electrical", "Plumbing", "Finishing"]).map((c) => ({
                        id: c,
                        label: c,
                      }))}
                      placeholder="Select Category"
                      triggerClassName="h-10 px-3.5 py-2 bg-white text-xs font-semibold rounded-xl"
                    />
                  </div>
                  <div>
                    <label className={fieldLabelClass}>
                      Quantity <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={0.01}
                      step="any"
                      required
                      placeholder="Enter quantity"
                      value={item.quantity}
                      onChange={(e) =>
                        updateItemField(itemIdx, "quantity", e.target.value === "" ? "" : Math.max(0, Number(e.target.value)))
                      }
                      className={fieldInputClass}
                    />
                  </div>
                  <div>
                    <label className={fieldLabelClass}>
                      Unit <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Enter unit"
                      value={item.unit}
                      onChange={(e) => updateItemField(itemIdx, "unit", e.target.value)}
                      className={fieldInputClass}
                    />
                  </div>
                  <div>
                    <label className={fieldLabelClass}>
                      Unit Cost (₹) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      required
                      placeholder="Enter unit cost"
                      value={item.unit_cost}
                      onChange={(e) =>
                        updateItemField(itemIdx, "unit_cost", e.target.value === "" ? "" : Math.max(0, Number(e.target.value)))
                      }
                      className={fieldInputClass}
                    />
                  </div>
                  <div>
                    <label className={fieldLabelClass}>
                      Rate Per Unit (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="Enter rate per unit"
                      value={item.rate_per_unit}
                      onChange={(e) =>
                        updateItemField(itemIdx, "rate_per_unit", e.target.value === "" ? "" : Math.max(0, Number(e.target.value)))
                      }
                      className={fieldInputClass}
                    />
                  </div>
                  <div>
                    <label className={fieldLabelClass}>
                      Activity Type
                    </label>
                    <CustomSelect
                      portal={true}
                      placement="auto"
                      maxHeight="max-h-48"
                      searchable={false}
                      value={item.activity_type_id ? String(item.activity_type_id) : ""}
                      onChange={(val) => updateItemField(itemIdx, "activity_type_id", val ? Number(val) : 0)}
                      options={[
                        { id: "", label: "Select Activity Type..." },
                        ...activityTypes.map((at) => ({
                          id: String(at.id),
                          label: at.name,
                        })),
                      ]}
                      placeholder="Select Activity Type..."
                      triggerClassName="h-10 px-3.5 py-2 bg-white text-xs font-semibold rounded-xl"
                    />
                  </div>
                </div>

                {/* Materials Section inside each BOQ item */}
                <div className="space-y-3 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-black text-slate-700 uppercase tracking-wider">
                      Materials BOM ({item.materials.length})
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        setItems((prev) =>
                          prev.map((it, i) =>
                            i === itemIdx
                              ? { ...it, materials: [...it.materials, createEmptyCompositeMaterial()] }
                              : it
                          )
                        )
                      }
                      className="px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary hover:text-white rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Material
                    </button>
                  </div>

                  {/* Exact Material Sequence */}
                  <div className="space-y-3">
                    {item.materials.map((mat, matIdx) => (
                      <div key={matIdx} className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-3.5">
                        <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                          <span className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider">
                            Material #{matIdx + 1}
                          </span>
                          {item.materials.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setItems((prev) =>
                                  prev.map((it, i) =>
                                    i === itemIdx
                                      ? { ...it, materials: it.materials.filter((_, mi) => mi !== matIdx) }
                                      : it
                                  )
                                )
                              }
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Remove Material"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 text-xs">
                          <div className="lg:col-span-4">
                            <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                              Site Material
                            </label>
                            <CustomSelect
                              portal={true}
                              placement="auto"
                              maxHeight="max-h-48"
                              searchable={false}
                              value={mat.material_id ? String(mat.material_id) : ""}
                              onChange={(val) => handleSelectSiteMaterial(itemIdx, matIdx, val ? Number(val) : 0)}
                              options={[
                                { id: "", label: "Select Site Material..." },
                                ...siteMaterials.map((sm) => ({
                                  id: String(sm.id),
                                  label: `${sm.material_name} (${sm.unit_name || sm.unit || "Units"})`,
                                })),
                              ]}
                              placeholder="Select Site Material..."
                              triggerClassName="h-9 px-3 py-1.5 bg-white text-xs font-semibold rounded-lg"
                            />
                          </div>

                          <div className="lg:col-span-4">
                            <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                              Material Master
                            </label>
                            <CustomSelect
                              portal={true}
                              placement="auto"
                              maxHeight="max-h-48"
                              searchable={false}
                              value={mat.material_master_id ? String(mat.material_master_id) : ""}
                              onChange={(val) => handleSelectMasterMaterial(itemIdx, matIdx, val ? Number(val) : 0)}
                              options={[
                                { id: "", label: "Select Master Material..." },
                                ...masterMaterials.map((mm) => ({
                                  id: String(mm.id),
                                  label: `${mm.name} (${mm.unit || "Units"})`,
                                })),
                              ]}
                              placeholder="Select Master Material..."
                              triggerClassName="h-9 px-3 py-1.5 bg-white text-xs font-semibold rounded-lg"
                            />
                          </div>

                          <div className="lg:col-span-4">
                            <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                              Material Name
                            </label>
                            <input
                              type="text"
                              placeholder="OPC 53 Grade Cement"
                              value={mat.material_name}
                              onChange={(e) => updateMaterialField(itemIdx, matIdx, "material_name", e.target.value)}
                              className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            />
                          </div>

                          <div className="lg:col-span-2">
                            <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                              Unit
                            </label>
                            <input
                              type="text"
                              placeholder="Bags"
                              value={mat.unit}
                              onChange={(e) => updateMaterialField(itemIdx, matIdx, "unit", e.target.value)}
                              className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            />
                          </div>

                          <div className="lg:col-span-2">
                            <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                              Estimated Qty
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={mat.estimated_qty}
                              onChange={(e) => updateMaterialField(itemIdx, matIdx, "estimated_qty", Math.max(0, Number(e.target.value)))}
                              className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            />
                          </div>

                          <div className="lg:col-span-2">
                            <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                              Qty Per Unit
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={mat.quantity_per_unit}
                              onChange={(e) => updateMaterialField(itemIdx, matIdx, "quantity_per_unit", Math.max(0, Number(e.target.value)))}
                              className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            />
                          </div>

                          <div className="lg:col-span-3">
                            <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                              Estimated Rate (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={mat.estimated_rate}
                              onChange={(e) => updateMaterialField(itemIdx, matIdx, "estimated_rate", Math.max(0, Number(e.target.value)))}
                              className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            />
                          </div>

                          <div className="lg:col-span-3">
                            <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                              Category
                            </label>
                            <input
                              type="text"
                              placeholder="Cement"
                              value={mat.category}
                              onChange={(e) => updateMaterialField(itemIdx, matIdx, "category", e.target.value)}
                              className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            />
                          </div>

                          <div className="sm:col-span-2 lg:col-span-12">
                            <label className="text-[10px] font-bold text-slate-700 uppercase tracking-wider block mb-1">
                              Notes
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. IS 12269 standard cement"
                              value={mat.notes}
                              onChange={(e) => updateMaterialField(itemIdx, matIdx, "notes", e.target.value)}
                              className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </form>

        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-white shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-6 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-bold hover:bg-slate-50 transition-all"
          >
            Cancel
          </button>
          <button
            form="composite-boq-form"
            type="submit"
            disabled={submitting}
            className="h-10 px-6 rounded-xl bg-indigo-600 text-white text-sm font-bold shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-50 transition-all"
          >
            {submitting ? "Creating..." : "Create Composite BOQ"}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ═══════════════════════════════════════════════════════════════
   2. BOQ BOM & YIELD ANALYSIS MODAL
      (GET/POST /api/v1/boq/{id}/bom & GET /api/v1/boq/{id}/yield-analysis)
   ═══════════════════════════════════════════════════════════════ */
export const BoqBomYieldModal: React.FC<{
  isOpen: boolean;
  boqItem: BoqItem | null;
  onClose: () => void;
}> = ({ isOpen, boqItem, onClose }) => {
  const [activeSubTab, setActiveSubTab] = useState<"bom" | "yield">("bom");
  const [materials, setMaterials] = useState<MasterEntity[]>([]);
  const [bomRows, setBomRows] = useState<BomDraftRow[]>([]);
  const [yieldData, setYieldData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [savingBom, setSavingBom] = useState(false);

  const mapBomResponseToDrafts = (bomRes: any, boqQty: number): BomDraftRow[] => {
    const rawBom = Array.isArray(bomRes) ? bomRes : bomRes?.items || bomRes?.bom_items || bomRes?.materials || [];
    if (rawBom.length === 0) {
      return [
        {
          material_master_id: 0,
          quantity_per_unit: 0,
          total_estimated_quantity: 0,
          unit: "Bags",
          estimated_rate: 0,
          notes: "",
        },
      ];
    }
    return rawBom.map((b: any) => {
      const qpu = Number(b.quantity_per_unit ?? b.standard_quantity ?? 0);
      const totalEst = Number(b.total_estimated_quantity ?? (qpu > 0 ? Number((qpu * boqQty).toFixed(2)) : b.quantity ?? 0));
      return {
        material_master_id: Number(b.material_master_id || b.material_id || 0),
        material_name: b.material_name || b.name || "",
        quantity_per_unit: qpu,
        total_estimated_quantity: totalEst,
        unit: b.unit || b.unit_name || "Units",
        estimated_rate: Number(b.estimated_rate ?? b.rate ?? 0),
        notes: b.notes || "",
      };
    });
  };

  useEffect(() => {
    if (!isOpen || !boqItem) return;
    setActiveSubTab("bom");
    setLoading(true);
    Promise.all([
      masterService.getEntities("materials").catch(() => []),
      boqService.getBoqBom(boqItem.id).catch(() => []),
      boqService.getBoqYieldAnalysis(boqItem.id).catch(() => null),
    ])
      .then(([matRes, bomRes, yieldRes]: [any, any, any]) => {
        const matList = Array.isArray(matRes) ? matRes : matRes?.items || matRes?.data || [];
        setMaterials(matList);
        setBomRows(mapBomResponseToDrafts(bomRes, Number(boqItem.quantity || 1)));
        setYieldData(yieldRes);
      })
      .finally(() => setLoading(false));
  }, [isOpen, boqItem]);

  if (!isOpen || !boqItem) return null;

  const boqQty = Number(boqItem.quantity || 1);

  const handleSaveBom = async (e: React.FormEvent) => {
    e.preventDefault();
    // Exact Sequence of POST /api/v1/boq/{boq_id}/bom items:
    // material_master_id, quantity_per_unit, total_estimated_quantity, unit, estimated_rate, notes
    const valid = bomRows
      .filter((r) => r.material_master_id > 0)
      .map((r) => ({
        material_master_id: Number(r.material_master_id),
        quantity_per_unit: Number(r.quantity_per_unit),
        total_estimated_quantity: Number(r.total_estimated_quantity),
        unit: r.unit.trim(),
        estimated_rate: Number(r.estimated_rate),
        notes: r.notes.trim(),
      }));

    if (valid.length === 0) {
      toast.error("Select at least one Material Master row.");
      return;
    }

    setSavingBom(true);
    try {
      const savedRes = await boqService.setBoqBom(boqItem.id, { items: valid });
      if (savedRes) {
        setBomRows(mapBomResponseToDrafts(savedRes, boqQty));
      }
      toast.success("Material BOM saved successfully!");
      const refreshedYield = await boqService.getBoqYieldAnalysis(boqItem.id).catch(() => null);
      if (refreshedYield) setYieldData(refreshedYield);
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      toast.error(typeof detail === "string" ? detail : "Failed to save BOQ BOM.");
    } finally {
      setSavingBom(false);
    }
  };

  const yieldMaterials: any[] = Array.isArray(yieldData)
    ? yieldData
    : yieldData?.materials || yieldData?.items || yieldData?.analysis || yieldData?.breakdown || [];
  const unbudgetedIssues: any[] = Array.isArray(yieldData?.unbudgeted_issues) ? yieldData.unbudgeted_issues : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm font-inter">
      <div className="bg-white rounded-[28px] shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-900">BOQ Material BOM &amp; Yield Analysis</h2>
            <p className="text-xs text-slate-500">
              BOQ #{boqItem.id}: {boqItem.item_name} ({boqItem.quantity} {boqItem.unit})
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-200/50">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4 flex gap-2 border-b border-slate-100">
          <button
            type="button"
            onClick={() => setActiveSubTab("bom")}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition-all flex items-center gap-1.5 ${
              activeSubTab === "bom"
                ? "border-primary text-primary bg-primary/5"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Material BOM / Rate Analysis
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("yield")}
            className={`px-4 py-2.5 text-xs font-bold rounded-t-xl border-b-2 transition-all flex items-center gap-1.5 ${
              activeSubTab === "yield"
                ? "border-primary text-primary bg-primary/5"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" /> Standard vs Actual Yield
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-16 text-center text-xs font-bold text-slate-400">Loading BOM &amp; yield analysis...</div>
          ) : activeSubTab === "bom" ? (
            <form onSubmit={handleSaveBom} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-600 font-medium">
                  Configure material BOM &amp; estimated rates for <strong>{boqItem.item_name}</strong> ({boqQty} {boqItem.unit})
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setBomRows((prev) => [
                      ...prev,
                      {
                        material_master_id: 0,
                        quantity_per_unit: 0,
                        total_estimated_quantity: 0,
                        unit: "Bags",
                        estimated_rate: 0,
                        notes: "",
                      },
                    ])
                  }
                  className="px-3 py-1.5 bg-primary/10 text-primary hover:bg-primary hover:text-white rounded-xl text-xs font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add BOM Row
                </button>
              </div>

              {/* Exact Field Sequence of POST /boq/{boq_id}/bom:
                  material_master_id (Material Name), quantity_per_unit, total_estimated_quantity, unit, estimated_rate, notes */}
              <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold uppercase border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2.5 min-w-[200px]">Material Master</th>
                      <th className="px-3 py-2.5 w-28">Qty / Unit</th>
                      <th className="px-3 py-2.5 w-32">Total Est. Qty</th>
                      <th className="px-3 py-2.5 w-24">Unit</th>
                      <th className="px-3 py-2.5 w-28">Est. Rate (₹)</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Est. Amount</th>
                      <th className="px-3 py-2.5 min-w-[160px]">Notes</th>
                      <th className="px-3 py-2.5 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bomRows.map((row, idx) => {
                      const estAmount = Number(row.total_estimated_quantity || 0) * Number(row.estimated_rate || 0);
                      return (
                        <tr key={idx}>
                          <td className="px-3 py-2">
                            <select
                              value={row.material_master_id || ""}
                              onChange={(e) => {
                                const matId = Number(e.target.value);
                                const found = materials.find((m) => Number(m.id) === matId);
                                setBomRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          material_master_id: matId,
                                          material_name: found?.name || "",
                                          unit: found?.unit || r.unit,
                                          estimated_rate: Number(found?.default_rate ?? r.estimated_rate ?? 0),
                                        }
                                      : r
                                  )
                                );
                              }}
                              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800"
                            >
                              <option value="">Select Material...</option>
                              {materials.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name} ({m.unit || "Units"})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={row.quantity_per_unit}
                              onChange={(e) => {
                                const qpu = Math.max(0, Number(e.target.value));
                                setBomRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? {
                                          ...r,
                                          quantity_per_unit: qpu,
                                          total_estimated_quantity: Number((qpu * boqQty).toFixed(2)),
                                        }
                                      : r
                                  )
                                );
                              }}
                              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={row.total_estimated_quantity}
                              onChange={(e) =>
                                setBomRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, total_estimated_quantity: Math.max(0, Number(e.target.value)) } : r
                                  )
                                )
                              }
                              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={row.unit}
                              onChange={(e) =>
                                setBomRows((prev) => prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)))
                              }
                              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={row.estimated_rate}
                              onChange={(e) =>
                                setBomRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, estimated_rate: Math.max(0, Number(e.target.value)) } : r))
                                )
                              }
                              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-black text-slate-900 whitespace-nowrap">
                            ₹{estAmount.toLocaleString("en-IN")}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              placeholder="Notes..."
                              value={row.notes}
                              onChange={(e) =>
                                setBomRows((prev) => prev.map((r, i) => (i === idx ? { ...r, notes: e.target.value } : r)))
                              }
                              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => setBomRows((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1.5 text-slate-400 hover:text-rose-500"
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

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button type="button" onClick={onClose} className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingBom}
                  className="px-5 py-2.5 rounded-xl bg-primary text-white text-xs font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 disabled:opacity-50"
                >
                  {savingBom ? "Saving BOM..." : "Save / Update BOM"}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {yieldData && typeof yieldData === "object" && !Array.isArray(yieldData) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Item Name</p>
                    <p className="text-sm font-black text-slate-900 mt-1 truncate">
                      {yieldData.item_name || boqItem.item_name}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-100">
                    <p className="text-[10px] font-bold text-blue-600 uppercase">BOQ Planned Qty</p>
                    <p className="text-sm font-black text-slate-900 mt-1">
                      {yieldData.boq_planned_quantity ?? yieldData.total_standard_quantity ?? boqItem.quantity} {boqItem.unit}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100">
                    <p className="text-[10px] font-bold text-emerald-700 uppercase">Work Completed Qty</p>
                    <p className="text-sm font-black text-slate-900 mt-1">
                      {yieldData.work_completed_quantity ?? "—"} {boqItem.unit}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-100">
                    <p className="text-[10px] font-bold text-indigo-700 uppercase">Completion %</p>
                    <p className="text-sm font-black text-slate-900 mt-1">
                      {yieldData.completion_percentage ?? 0}%
                    </p>
                  </div>
                </div>
              )}

              {yieldMaterials.length > 0 ? (
                <div className="border border-slate-200 rounded-2xl overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 font-bold uppercase border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2.5">Material</th>
                        <th className="px-3 py-2.5 text-right">Qty / Unit</th>
                        <th className="px-3 py-2.5 text-right">Total BOM</th>
                        <th className="px-3 py-2.5 text-right">Theoretical Expected</th>
                        <th className="px-3 py-2.5 text-right">Actual Issued</th>
                        <th className="px-3 py-2.5 text-right">PO Ordered</th>
                        <th className="px-3 py-2.5 text-right">Variance</th>
                        <th className="px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {yieldMaterials.map((row: any, i: number) => {
                        const variance = Number(row.variance_quantity ?? row.variance ?? 0);
                        const rowStatus = String(row.status || "WITHIN_LIMIT");
                        return (
                          <tr key={i}>
                            <td className="px-3 py-2.5 font-bold text-slate-800">
                              {row.material_name || row.name || `Material #${row.material_master_id || row.material_id || i + 1}`}
                              {row.unit && <span className="text-slate-400 font-normal ml-1">({row.unit})</span>}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold">{row.quantity_per_unit ?? "—"}</td>
                            <td className="px-3 py-2.5 text-right font-semibold">{row.total_bom_quantity ?? row.standard_quantity ?? "—"}</td>
                            <td className="px-3 py-2.5 text-right font-semibold">{row.theoretical_expected_quantity ?? "—"}</td>
                            <td className="px-3 py-2.5 text-right font-bold text-slate-900">{row.actual_issued_quantity ?? row.actual_quantity ?? 0}</td>
                            <td className="px-3 py-2.5 text-right font-semibold text-blue-700">{row.total_po_ordered_quantity ?? "—"}</td>
                            <td className={`px-3 py-2.5 text-right font-black ${variance > 0 ? "text-rose-600" : "text-emerald-600"}`}>
                              {variance > 0 ? `+${variance}` : variance}
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  rowStatus === "WITHIN_LIMIT"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-rose-50 text-rose-700"
                                }`}
                              >
                                {rowStatus === "WITHIN_LIMIT" ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                                {rowStatus.replace(/_/g, " ")}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-10 text-center text-xs font-bold text-slate-400 border border-dashed border-slate-200 rounded-2xl">
                  No material yield variance data recorded yet. Ensure a BOM is set and outward material issues are linked.
                </div>
              )}

              {unbudgetedIssues.length > 0 && (
                <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2">
                  <p className="text-xs font-black text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> Unbudgeted Material Issues
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {unbudgetedIssues.map((u: any, idx: number) => (
                      <div key={idx} className="bg-white px-3 py-2 rounded-xl border border-amber-100 flex items-center justify-between">
                        <span className="font-bold text-slate-800">{u.material_name || "Material"}</span>
                        <span className="font-black text-amber-700">Issued: {u.actual_issued_quantity}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
