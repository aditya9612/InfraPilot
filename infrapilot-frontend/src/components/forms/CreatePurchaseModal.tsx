import React, { useState, useEffect, useMemo } from "react";
import { ShoppingCart } from "lucide-react";
import toast from "react-hot-toast";
import Modal from "../common/Modal";
import { CustomSelect } from "../common/CustomDropdown";
import { equipmentService } from "../../services/equipmentService";
import { boqService } from "../../services/boqService";
import { projectService } from "../../services/projectService";
import { materialService } from "../../services/materialService";
import { useProject } from "../../context/ProjectContext";
import { parseNonNegativeInput } from "../../utils/numberInput";

interface CreatePurchaseModalProps {
    isOpen: boolean;
    onClose: () => void;
    projectId: number;
    projectName: string;
    projects?: any[];
    defaultPurchaseType?: string;
    onSuccess: () => void;
}

const CreatePurchaseModal: React.FC<CreatePurchaseModalProps> = ({
    isOpen,
    onClose,
    projectId,
    projectName,
    projects,
    defaultPurchaseType,
    onSuccess,
}) => {
    const { assignedProjects } = useProject();
    const [loadedProjects, setLoadedProjects] = useState<any[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [assets, setAssets] = useState<any[]>([]);
    const [suppliers, setSuppliers] = useState<any[]>([]);
    const [boqItems, setBoqItems] = useState<any[]>([]);
    const [formData, setFormData] = useState({
        purchase_type: defaultPurchaseType || "",
        asset_id: 0,
        purchase_date: new Date().toISOString().split('T')[0],
        supplier_id: 0,
        vendor_name: "",
        invoice_number: "",
        quantity: "" as any,
        unit_price: "" as any,
        warranty_end_date: "",
        start_date: "",
        expected_end_date: "",
        notes: "",
        boq_item_id: 0,
        project_id: 0
    });

    const resetForm = () => {
        const initialProjId = (projectId && projectId > 0)
            ? projectId
            : (availableProjects.length > 0 ? availableProjects[0].id : 0);
        const initType = defaultPurchaseType || "";
        const today = new Date().toISOString().split('T')[0];
        setFormData({
            purchase_type: initType,
            asset_id: 0,
            purchase_date: today,
            supplier_id: 0,
            vendor_name: "",
            invoice_number: "",
            quantity: "" as any,
            unit_price: "" as any,
            warranty_end_date: "",
            start_date: initType === "RENT" ? today : "",
            expected_end_date: "",
            notes: "",
            boq_item_id: 0,
            project_id: initialProjId
        });
        setFieldErrors({});
        setFormError(null);
    };

    const handleClose = () => {
        resetForm();
        onClose();
    };

    useEffect(() => {
        if (!isOpen) {
            resetForm();
        }
    }, [isOpen]);

    useEffect(() => {
        if (isOpen) {
            projectService.getProjects(100).then((res: any) => {
                const list = Array.isArray(res) ? res : (res?.items || res?.data || []);
                if (list.length > 0) setLoadedProjects(list);
            }).catch(() => {
                if (assignedProjects && assignedProjects.length > 0) {
                    setLoadedProjects(assignedProjects);
                }
            });
        }
    }, [isOpen, assignedProjects]);

    const availableProjects = useMemo(() => {
        if (projects && projects.length > 0) return projects;
        if (loadedProjects && loadedProjects.length > 0) return loadedProjects;
        if (assignedProjects && assignedProjects.length > 0) return assignedProjects;
        return [];
    }, [projects, loadedProjects, assignedProjects]);

    useEffect(() => {
        if (isOpen) {
            resetForm();

            // Load equipment with clean single-batch fetch
            const fetchAssetsAndSuppliers = async () => {
                const [res, supRes] = await Promise.all([
                    equipmentService.listEquipment({ limit: 100, offset: 0 }).catch(() => ({ items: [] })),
                    materialService.getSuppliers().catch(() => [])
                ]);
                setAssets(res.items || []);
                setSuppliers(Array.isArray(supRes) ? supRes : []);
            };
            fetchAssetsAndSuppliers();
        }
    }, [isOpen, projectId, defaultPurchaseType]);

    useEffect(() => {
        if (isOpen && (!formData.project_id || formData.project_id === 0) && availableProjects.length > 0) {
            setFormData(prev => (prev.project_id ? prev : { ...prev, project_id: availableProjects[0].id }));
        }
    }, [isOpen, availableProjects, formData.project_id]);

    useEffect(() => {
        if (isOpen) {
            if (formData.project_id && formData.project_id > 0) {
                boqService.getBoqsByProject(formData.project_id).then(res => setBoqItems(res || [])).catch(() => setBoqItems([]));
            } else {
                setBoqItems([]);
            }
        }
    }, [isOpen, formData.project_id]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        if (fieldErrors[name]) setFieldErrors(prev => ({ ...prev, [name]: "" }));
        setFormData(prev => ({
            ...prev,
            [name]: ["asset_id", "boq_item_id", "project_id"].includes(name) ? Number(value) : value
        } as any));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const isRent = formData.purchase_type === "RENT";
        const newErrors: Record<string, string> = {};
        if (!formData.purchase_type) {
            newErrors.purchase_type = "Please select a purchase type.";
        }
        if (!isRent && (!formData.asset_id || formData.asset_id === 0)) {
            newErrors.asset_id = "Please select an asset.";
        }
        if (!formData.vendor_name || formData.vendor_name.length < 2) {
            newErrors.vendor_name = "Vendor name must be at least 2 characters.";
        }
        if (!formData.invoice_number || formData.invoice_number.trim().length < 2) {
            newErrors.invoice_number = "Invoice number is required and must be at least 2 characters.";
        }
        if (!formData.unit_price || Number(formData.unit_price) <= 0) {
            newErrors.unit_price = "Unit price must be greater than 0.";
        }
        if (!formData.quantity || Number(formData.quantity) <= 0) {
            newErrors.quantity = "Quantity must be greater than 0.";
        }
        if (!formData.purchase_date) {
            newErrors.purchase_date = "Purchase date is required.";
        }
        if (!isRent && !formData.warranty_end_date) {
            newErrors.warranty_end_date = "Warranty end date is required.";
        }
        if (!formData.project_id || formData.project_id === 0) {
            newErrors.project_id = "Project selection is required.";
        }

        if (Object.keys(newErrors).length > 0) {
            setFieldErrors(newErrors);
            const firstMsgs = Object.values(newErrors).join(" ");
            setFormError(firstMsgs || "Please fill all required fields.");
            toast.error("Please fill all required fields.");
            return;
        }
        setFormError(null);

        setIsSubmitting(true);
        try {
            await equipmentService.createPurchase({
                ...formData,
                asset_id: formData.asset_id && formData.asset_id > 0 ? formData.asset_id : null,
                supplier_id: formData.supplier_id && Number(formData.supplier_id) > 0 ? Number(formData.supplier_id) : undefined,
                invoice_number: formData.invoice_number || ("INV-" + Date.now()),
                project_id: formData.project_id && formData.project_id > 0 ? formData.project_id : 0,
                boq_item_id: formData.boq_item_id && formData.boq_item_id > 0 ? formData.boq_item_id : null,
                warranty_end_date: formData.warranty_end_date || undefined,
                start_date: isRent && formData.start_date ? formData.start_date : undefined,
                expected_end_date: isRent && formData.expected_end_date ? formData.expected_end_date : undefined,
                quantity: formData.quantity ? Number(formData.quantity) : 0,
                unit_price: formData.unit_price ? Number(formData.unit_price) : 0,
                total_amount: (formData.quantity ? Number(formData.quantity) : 0) * (formData.unit_price ? Number(formData.unit_price) : 0),
            });
            toast.success("Purchase created successfully!");
            resetForm();
            onSuccess();
            onClose();
        } catch (error: any) {
            let errorMessage = "Failed to create purchase. Please try again.";
            const detail = error.response?.data?.detail;
            if (typeof detail === 'string') {
                errorMessage = detail;
            } else if (Array.isArray(detail)) {
                errorMessage = "Please fix the errors below.";
                const backendErrors: Record<string, string> = {};
                detail.forEach(d => {
                    const field = d.loc[d.loc.length - 1];
                    backendErrors[field] = d.msg;
                });
                setFieldErrors(backendErrors);
            } else if (error.response?.data?.message) {
                errorMessage = error.response?.data?.message;
            }
            setFormError(errorMessage);
            toast.error(errorMessage);
            console.error(error);
        } finally {
            setIsSubmitting(false);
        }
    };

    const modalFooter = (
        <div className="flex items-center justify-end gap-3 w-full">
            <button
                type="button"
                onClick={handleClose}
                disabled={isSubmitting}
                className="px-6 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
            >
                Cancel
            </button>
            <button
                form="create-purchase-form"
                type="submit"
                disabled={isSubmitting}
                className="px-8 py-2.5 bg-primary text-white text-sm font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all active:scale-95 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
            >
                {isSubmitting ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                    <ShoppingCart className="w-4 h-4" />
                )}
                {isSubmitting ? "Saving..." : "Save Purchase"}
            </button>
        </div>
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={handleClose}
            title="Create Purchase"
            footer={modalFooter}
            maxWidth="max-w-3xl"
        >
            <form id="create-purchase-form" onSubmit={handleSubmit} className="space-y-6" noValidate>
                {formError && (
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                        {formError}
                    </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* Purchase Type */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            Purchase Type <span className="text-rose-500">*</span>
                        </label>
                        <CustomSelect
                            value={formData.purchase_type}
                            onChange={(val) => {
                                const today = new Date().toISOString().split('T')[0];
                                setFormData(prev => ({
                                    ...prev,
                                    purchase_type: val,
                                    start_date: val === "RENT" && !prev.start_date ? today : prev.start_date
                                }));
                                if (fieldErrors.purchase_type) setFieldErrors(prev => ({ ...prev, purchase_type: "" }));
                                if (val === "RENT" && fieldErrors.asset_id) setFieldErrors(prev => ({ ...prev, asset_id: "" }));
                            }}
                            options={[
                                { id: "", label: "Select Type..." },
                                { id: "NEW", label: "NEW" },
                                { id: "USED", label: "USED" },
                                { id: "RENT", label: "RENT" },
                                { id: "SPARE_PART", label: "SPARE_PART" }
                            ]}
                            placeholder="Select Type..."
                            maxHeight="max-h-52"
                            error={!!fieldErrors.purchase_type}
                        />
                        {fieldErrors.purchase_type && (
                            <p className="text-rose-500 text-[10px] font-bold ml-1 mt-1">{fieldErrors.purchase_type}</p>
                        )}
                    </div>

                    {/* Asset */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            {formData.purchase_type === "RENT" ? "Asset (Optional for Rental-In)" : "Asset"} {formData.purchase_type !== "RENT" && <span className="text-rose-500">*</span>}
                        </label>
                        <CustomSelect
                            value={formData.asset_id || 0}
                            onChange={(val) => {
                                setFormData(prev => ({ ...prev, asset_id: Number(val) }));
                                if (fieldErrors.asset_id) setFieldErrors(prev => ({ ...prev, asset_id: "" }));
                            }}
                            options={[
                                { id: 0, label: formData.purchase_type === "RENT" ? "None (Create on Receive)" : "Select Asset..." },
                                ...assets.map((asset) => ({
                                    id: asset.id,
                                    label: asset.equipment_name || asset.equipment_code || `Asset #${asset.id}`
                                }))
                            ]}
                            placeholder={formData.purchase_type === "RENT" ? "None (Create on Receive)" : "Select Asset..."}
                            searchable={false}
                            maxHeight="max-h-52"
                            error={!!fieldErrors.asset_id}
                        />
                        {fieldErrors.asset_id && (
                            <p className="text-rose-500 text-[10px] font-bold ml-1 mt-1">{fieldErrors.asset_id}</p>
                        )}
                    </div>

                    {/* Purchase Date */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            Purchase Date <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="date"
                            name="purchase_date"
                            value={formData.purchase_date}
                            onChange={handleChange}
                            required
                            className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm font-medium text-slate-700 outline-none transition-all ${fieldErrors.purchase_date ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20'}`}
                        />
                        {fieldErrors.purchase_date && (
                            <p className="text-rose-500 text-[10px] font-bold ml-1 mt-1">{fieldErrors.purchase_date}</p>
                        )}
                    </div>

                    {/* Supplier */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            Supplier <span className="text-slate-400 font-semibold normal-case text-[11px]">(Optional)</span>
                        </label>
                        <CustomSelect
                            value={formData.supplier_id || 0}
                            onChange={(val) => {
                                const sid = val ? Number(val) : 0;
                                const matched = suppliers.find((s: any) => Number(s.id) === sid);
                                setFormData(prev => ({
                                    ...prev,
                                    supplier_id: sid,
                                    vendor_name: matched ? (matched.name || matched.supplier_name || prev.vendor_name) : prev.vendor_name
                                }));
                                if (matched && fieldErrors.vendor_name) {
                                    setFieldErrors(prev => ({ ...prev, vendor_name: "" }));
                                }
                                if (fieldErrors.supplier_id) {
                                    setFieldErrors(prev => ({ ...prev, supplier_id: "" }));
                                }
                            }}
                            options={[
                                { id: 0, label: "Select Supplier..." },
                                ...suppliers.map((s: any) => ({
                                    id: s.id,
                                    label: s.name || s.supplier_name || `Supplier #${s.id}`
                                }))
                            ]}
                            placeholder="Select Supplier..."
                            searchable={suppliers.length > 5}
                            maxHeight="max-h-52"
                            error={!!fieldErrors.supplier_id}
                        />
                        {fieldErrors.supplier_id && (
                            <p className="text-rose-500 text-[10px] font-bold ml-1 mt-1">{fieldErrors.supplier_id}</p>
                        )}
                    </div>

                    {/* Vendor Name */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            Vendor Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="text"
                            name="vendor_name"
                            value={formData.vendor_name}
                            onChange={handleChange}
                            required
                            minLength={2}
                            className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm font-medium text-slate-700 outline-none transition-all ${fieldErrors.vendor_name ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20'}`}
                            placeholder="Enter vendor name"
                        />
                        {fieldErrors.vendor_name && (
                            <p className="text-rose-500 text-[10px] font-bold ml-1 mt-1">{fieldErrors.vendor_name}</p>
                        )}
                    </div>

                    {/* Invoice Number */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            Invoice Number <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="text"
                            name="invoice_number"
                            value={formData.invoice_number}
                            onChange={handleChange}
                            required
                            minLength={2}
                            className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm font-medium text-slate-700 outline-none transition-all ${fieldErrors.invoice_number ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20'}`}
                            placeholder="e.g. INV-004"
                        />
                        {fieldErrors.invoice_number && (
                            <p className="text-rose-500 text-[10px] font-bold ml-1 mt-1">{fieldErrors.invoice_number}</p>
                        )}
                    </div>

                    {/* Quantity */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            Quantity <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="number"
                            name="quantity"
                            value={formData.quantity}
                            onWheel={(e) => e.currentTarget.blur()}
                            onChange={(e) => {
                                if (fieldErrors.quantity) setFieldErrors(prev => ({ ...prev, quantity: "" }));
                                if (formError) setFormError(null);
                                setFormData(prev => ({ ...prev, quantity: parseNonNegativeInput(e) as any }));
                            }}
                            min="1"
                            required
                            placeholder="Enter quantity"
                            className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm font-medium text-slate-700 outline-none transition-all ${fieldErrors.quantity ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20'}`}
                        />
                        {fieldErrors.quantity && (
                            <p className="text-rose-500 text-[10px] font-bold ml-1 mt-1">{fieldErrors.quantity}</p>
                        )}
                    </div>

                    {/* Unit Price */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            Unit Price <span className="text-rose-500">*</span>
                        </label>
                        <input
                            type="number"
                            name="unit_price"
                            value={formData.unit_price}
                            onWheel={(e) => e.currentTarget.blur()}
                            onChange={(e) => {
                                if (fieldErrors.unit_price) setFieldErrors(prev => ({ ...prev, unit_price: "" }));
                                if (formError) setFormError(null);
                                setFormData(prev => ({ ...prev, unit_price: parseNonNegativeInput(e) as any }));
                            }}
                            required
                            min="0.01"
                            step="0.01"
                            placeholder="Enter unit price"
                            className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm font-medium text-slate-700 outline-none transition-all ${fieldErrors.unit_price ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20'}`}
                        />
                        {fieldErrors.unit_price && (
                            <p className="text-rose-500 text-[10px] font-bold ml-1 mt-1">{fieldErrors.unit_price}</p>
                        )}
                    </div>

                    {/* Total Amount */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            Total Amount (₹)
                        </label>
                        <input
                            type="number"
                            name="total_amount"
                            value={
                                Number(formData.quantity) > 0 && Number(formData.unit_price) > 0
                                    ? Number((Number(formData.quantity) * Number(formData.unit_price)).toFixed(2))
                                    : ""
                            }
                            readOnly
                            placeholder="0.00"
                            className="w-full px-4 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none cursor-not-allowed"
                        />
                    </div>

                    {formData.purchase_type === "RENT" && (
                        <>
                            <div>
                                <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                                    Rental Start Date
                                </label>
                                <input
                                    type="date"
                                    name="start_date"
                                    value={formData.start_date}
                                    onChange={handleChange}
                                    className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl text-sm font-medium text-slate-700 outline-none transition-all"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                                    Expected End Date
                                </label>
                                <input
                                    type="date"
                                    name="expected_end_date"
                                    value={formData.expected_end_date}
                                    onChange={handleChange}
                                    className="w-full px-4 py-2.5 bg-white border border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl text-sm font-medium text-slate-700 outline-none transition-all"
                                />
                            </div>
                        </>
                    )}

                    {/* Warranty End Date */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            {formData.purchase_type === "RENT" ? "Warranty End Date (Optional)" : "Warranty End Date"} {formData.purchase_type !== "RENT" && <span className="text-rose-500">*</span>}
                        </label>
                        <input
                            type="date"
                            name="warranty_end_date"
                            value={formData.warranty_end_date}
                            onChange={handleChange}
                            required={formData.purchase_type !== "RENT"}
                            className={`w-full px-4 py-2.5 bg-white border rounded-xl text-sm font-medium text-slate-700 outline-none transition-all ${fieldErrors.warranty_end_date ? 'border-rose-500 ring-2 ring-rose-500/20' : 'border-slate-200 focus:border-primary focus:ring-2 focus:ring-primary/20'}`}
                        />
                        {fieldErrors.warranty_end_date && (
                            <p className="text-rose-500 text-[10px] font-bold ml-1 mt-1">{fieldErrors.warranty_end_date}</p>
                        )}
                    </div>

                    {/* Project Name */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            Project Name <span className="text-rose-500">*</span>
                        </label>
                        <CustomSelect
                            value={formData.project_id || 0}
                            onChange={(val) => {
                                setFormData(prev => ({ ...prev, project_id: Number(val) }));
                                if (fieldErrors.project_id) setFieldErrors(prev => ({ ...prev, project_id: "" }));
                            }}
                            options={[
                                { id: 0, label: "Select Project..." },
                                ...(availableProjects.length > 0
                                    ? availableProjects.map((p) => ({
                                        id: p.id,
                                        label: p.project_name || p.name || `Project #${p.id}`
                                    }))
                                    : (projectName && projectName !== "Unknown Project" ? [{ id: formData.project_id || 1, label: projectName }] : [])
                                )
                            ]}
                            placeholder="Select Project..."
                            searchable={availableProjects.length > 5}
                            maxHeight="max-h-52"
                            error={!!fieldErrors.project_id}
                        />
                        {fieldErrors.project_id && (
                            <p className="text-rose-500 text-[10px] font-bold ml-1 mt-1">{fieldErrors.project_id}</p>
                        )}
                    </div>

                    {/* BOQ Item ID */}
                    <div>
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            BOQ Item (Optional)
                        </label>
                        <CustomSelect
                            value={formData.boq_item_id || 0}
                            onChange={(val) => {
                                setFormData(prev => ({ ...prev, boq_item_id: Number(val) }));
                            }}
                            options={[
                                { id: 0, label: "None" },
                                ...boqItems.map((boq) => ({
                                    id: boq.id,
                                    label: boq.item_name || `Item #${boq.id}`
                                }))
                            ]}
                            placeholder={!formData.project_id ? "Select a project first" : "None"}
                            searchable={false}
                            disabled={!formData.project_id || boqItems.length === 0}
                            maxHeight="max-h-52"
                        />
                    </div>

                    {/* Notes */}
                    <div className="md:col-span-2">
                        <label className="block text-xs font-bold text-slate-900 uppercase tracking-wider mb-1.5 ml-1">
                            Notes
                        </label>
                        <textarea
                            name="notes"
                            value={formData.notes}
                            onChange={handleChange}
                            rows={3}
                            className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all resize-none"
                            placeholder="Enter any additional notes..."
                        />
                    </div>
                </div>
            </form>
        </Modal>
    );
};

export default CreatePurchaseModal;
