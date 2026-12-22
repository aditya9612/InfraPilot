import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import ConfirmModal from "../../common/ConfirmModal";
import MaterialMasterMultiSelect from "../../inventory/MaterialMasterMultiSelect";
import { materialService } from "../../../services/materialService";
import type { Material, Supplier } from "../../../types/material";

interface ViewSupplierModalProps {
    isOpen: boolean;
    onClose: () => void;
    supplier: Supplier | null;
    masterMaterials?: any[];
}

const getCatalogMasterIds = (materials: Material[]) =>
    Array.from(new Set(
        materials
            .map(material => Number(material.material_master_id))
            .filter(id => Number.isInteger(id) && id > 0)
    )).sort((a, b) => a - b);

const ViewSupplierModal: React.FC<ViewSupplierModalProps> = ({ isOpen, onClose, supplier, masterMaterials = [] }) => {
    const [supplierMaterials, setSupplierMaterials] = useState<Material[]>([]);
    const [catalogIds, setCatalogIds] = useState<number[]>([]);
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [isLoadingCatalog, setIsLoadingCatalog] = useState(false);
    const [catalogError, setCatalogError] = useState("");
    const [isSavingCatalog, setIsSavingCatalog] = useState(false);
    const [pendingRemovalId, setPendingRemovalId] = useState<number | null>(null);
    const [isRemovingMaterial, setIsRemovingMaterial] = useState(false);

    const loadSupplierCatalog = useCallback(async (supplierId: number) => {
        setIsLoadingCatalog(true);
        setCatalogError("");
        try {
            const materials = await materialService.getSupplierMaterials(supplierId);
            const ids = getCatalogMasterIds(materials);
            setSupplierMaterials(materials);
            setCatalogIds(ids);
            setSelectedIds(ids);
        } catch (error) {
            console.error("Failed to load supplier material catalog:", error);
            setCatalogError("Could not load this supplier's material catalog.");
        } finally {
            setIsLoadingCatalog(false);
        }
    }, []);

    useEffect(() => {
        if (!isOpen || !supplier?.id) return;
        setSupplierMaterials([]);
        setCatalogIds([]);
        setSelectedIds([]);
        void loadSupplierCatalog(supplier.id);
    }, [isOpen, supplier?.id, loadSupplierCatalog]);

    if (!isOpen || !supplier) return null;

    const sortedCatalogIds = [...catalogIds].sort((a, b) => a - b);
    const sortedSelectedIds = [...selectedIds].sort((a, b) => a - b);
    const hasCatalogChanges = JSON.stringify(sortedCatalogIds) !== JSON.stringify(sortedSelectedIds);

    const getMaterialLabel = (id: number) => {
        const catalogMaterial = supplierMaterials.find(material => Number(material.material_master_id) === id);
        const master = masterMaterials.find((item: any) => Number(item.id) === id);
        return catalogMaterial?.material_master_name ||
            master?.title ||
            master?.name ||
            master?.material_name ||
            catalogMaterial?.material_name ||
            `Master #${id}`;
    };

    const handleSaveCatalog = async () => {
        if (isLoadingCatalog || catalogError || !hasCatalogChanges) return;
        const nextIds = Array.from(new Set(selectedIds.map(Number).filter(id => Number.isInteger(id) && id > 0)));
        setIsSavingCatalog(true);
        try {
            await materialService.assignSupplierMaterials(supplier.id, nextIds);
            setCatalogIds(nextIds);
            setSelectedIds(nextIds);
            setSupplierMaterials(current => current.filter(material => nextIds.includes(Number(material.material_master_id))));
            toast.success("Supplier material catalog updated.");
        } catch (error) {
            console.error("Failed to update supplier material catalog:", error);
            toast.error("Failed to update supplier material catalog.");
        } finally {
            setIsSavingCatalog(false);
        }
    };

    const handleRemoveMaterial = async () => {
        if (!supplier || pendingRemovalId === null) return;
        const materialMasterId = pendingRemovalId;
        setIsRemovingMaterial(true);
        try {
            await materialService.removeSupplierMaterial(supplier.id, materialMasterId);
            setCatalogIds(current => current.filter(id => id !== materialMasterId));
            setSelectedIds(current => current.filter(id => id !== materialMasterId));
            setSupplierMaterials(current => current.filter(
                material => Number(material.material_master_id) !== materialMasterId
            ));
            toast.success("Material removed from supplier catalog.");
        } catch (error) {
            console.error("Failed to remove material from supplier catalog:", error);
            toast.error("Failed to remove material from supplier catalog.");
        } finally {
            setIsRemovingMaterial(false);
            setPendingRemovalId(null);
        }
    };

    return (
        <>
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
                <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col font-inter animate-in fade-in zoom-in duration-200 max-h-[90vh]">
                    <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                        <h3 className="text-xl font-black text-slate-800 tracking-tight">Supplier Details</h3>
                        <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
                            ✕
                        </button>
                    </div>

                    <div className="p-6 space-y-6 overflow-y-auto">
                        <div className="bg-primary/5 p-4 rounded-xl border border-primary/10 flex justify-between items-center">
                            <div>
                                <p className="text-xs font-bold text-slate-500 uppercase">Supplier Name</p>
                                <h3 className="text-xl font-bold text-slate-800 mt-1">{supplier.name}</h3>
                            </div>
                            <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center shadow-sm border border-slate-100 font-black text-slate-400 text-xl">
                                {supplier.name.charAt(0).toUpperCase()}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Contact Person</p>
                                <p className="font-bold text-slate-700">{supplier.contactPerson || "N/A"}</p>
                            </div>
                            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">GST Number</p>
                                <p className="font-bold text-slate-700 uppercase">{supplier.gst || "N/A"}</p>
                            </div>
                        </div>

                        {(() => {
                            const rawContact = String(supplier.contact || (supplier as any).phone_email || "").trim();
                            const emailMatch = rawContact.match(/[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+/);
                            const withoutEmail = rawContact.replace(/[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+/g, " ").trim();
                            const resolvedPhone =
                                supplier.phone ||
                                withoutEmail.match(/\d{10,15}/)?.[0] ||
                                (!rawContact.includes("@") && rawContact ? rawContact : "");
                            const resolvedEmail = supplier.email || emailMatch?.[0] || "";
                            return (
                                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-3">
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Phone Number</p>
                                        <p className="font-semibold text-slate-700">{resolvedPhone || "N/A"}</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Email Address</p>
                                        <p className="font-semibold text-slate-700">{resolvedEmail || "N/A"}</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Address</p>
                                        <p className="font-semibold text-slate-700 whitespace-pre-wrap">{supplier.address || "N/A"}</p>
                                    </div>
                                </div>
                            );
                        })()}

                        <section className="bg-white p-4 rounded-xl border border-slate-200 space-y-4">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-sm font-bold text-slate-800">Supplier Material Catalog</p>
                                    <p className="text-xs text-slate-500 mt-1">
                                        Select the complete catalog and save to replace the current assignments.
                                    </p>
                                </div>
                                <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                                    {catalogIds.length}
                                </span>
                            </div>

                            {isLoadingCatalog ? (
                                <div className="flex items-center justify-center gap-2 py-6 text-sm font-medium text-slate-500">
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Loading supplier catalog...
                                </div>
                            ) : catalogError ? (
                                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                                    <p>{catalogError}</p>
                                    <button
                                        type="button"
                                        onClick={() => void loadSupplierCatalog(supplier.id)}
                                        className="mt-2 font-bold underline"
                                    >
                                        Retry
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <div className="space-y-2">
                                        {catalogIds.length === 0 ? (
                                            <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-xs font-medium text-slate-500">
                                                No materials are assigned to this supplier.
                                            </p>
                                        ) : (
                                            catalogIds.map(id => {
                                                const catalogMaterial = supplierMaterials.find(
                                                    material => Number(material.material_master_id) === id
                                                );
                                                return (
                                                    <div key={id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2">
                                                        <div className="min-w-0">
                                                            <p className="truncate text-sm font-semibold text-slate-800">{getMaterialLabel(id)}</p>
                                                            <p className="text-xs text-slate-500">
                                                                {[catalogMaterial?.category, catalogMaterial?.unit_name || catalogMaterial?.unit]
                                                                    .filter(Boolean)
                                                                    .join(" · ") || `Material Master #${id}`}
                                                            </p>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setPendingRemovalId(id)}
                                                            disabled={isRemovingMaterial || isSavingCatalog}
                                                            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                                            title={`Remove ${getMaterialLabel(id)} from this supplier`}
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                            Remove
                                                        </button>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>

                                    <div>
                                        <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-600">
                                            Assign or replace materials
                                        </label>
                                        <MaterialMasterMultiSelect
                                            masterMaterials={masterMaterials}
                                            selectedIds={selectedIds}
                                            onChange={setSelectedIds}
                                        />
                                    </div>

                                    <div className="flex justify-end">
                                        <button
                                            type="button"
                                            onClick={handleSaveCatalog}
                                            disabled={!hasCatalogChanges || isSavingCatalog}
                                            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            {isSavingCatalog && <Loader2 className="h-4 w-4 animate-spin" />}
                                            {isSavingCatalog ? "Saving..." : "Save Catalog"}
                                        </button>
                                    </div>
                                </>
                            )}
                        </section>
                    </div>

                    <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 bg-slate-50/50">
                        <button
                            onClick={onClose}
                            className="px-6 py-2.5 text-sm font-bold text-white bg-primary hover:bg-blue-600 rounded-xl shadow-lg shadow-primary/20 transition-all active:scale-95"
                        >
                            Close
                        </button>
                    </div>
                </div>
            </div>
            <ConfirmModal
                isOpen={pendingRemovalId !== null}
                onClose={() => {
                    if (!isRemovingMaterial) setPendingRemovalId(null);
                }}
                onConfirm={handleRemoveMaterial}
                title="Remove Supplier Material"
                message={`Remove ${pendingRemovalId === null ? "this material" : getMaterialLabel(pendingRemovalId)} from ${supplier.name}'s catalog? The material master itself will remain unchanged.`}
                confirmText="Remove Material"
                isLoading={isRemovingMaterial}
            />
        </>
    );
};

export default ViewSupplierModal;
