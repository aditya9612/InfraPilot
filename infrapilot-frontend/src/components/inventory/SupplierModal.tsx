import { useState, useEffect } from "react";
import { masterService } from "../../services/masterService";
import { materialService } from "../../services/materialService";
import MaterialMasterMultiSelect from "./MaterialMasterMultiSelect";
import {
  extractSupplierFormValues,
  toSupplierRequestBody,
  validateSupplierFormValues,
  type SupplierFormValues,
} from "../../utils/supplierValidation";

interface SupplierModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => void | Promise<void>;
  initialData?: any | null;
  apiErrors?: Record<string, string>;
  masterMaterials?: any[];
}

export default function SupplierModal({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  apiErrors,
  masterMaterials = [],
}: SupplierModalProps) {
  const [formData, setFormData] = useState<SupplierFormValues>(() => extractSupplierFormValues(null));
  const [localMasters, setLocalMasters] = useState<any[]>([]);
  const [loadingMasters, setLoadingMasters] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleClose = () => {
    setErrors({});
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setFormData(extractSupplierFormValues(initialData));

    let active = true;
    if (masterMaterials.length === 0) {
      setLoadingMasters(true);
      masterService
        .getEntities("materials")
        .then((res: any) => {
          const list = Array.isArray(res) ? res : res?.items || res?.data || [];
          if (active) setLocalMasters(list);
        })
        .catch(() => {
          if (active) setLocalMasters([]);
        })
        .finally(() => {
          if (active) setLoadingMasters(false);
        });
    }

    if (initialData?.id) {
      materialService
        .getSupplier(Number(initialData.id))
        .then((fresh) => {
          if (!active || !fresh) return;
          setFormData((prev) => ({
            ...prev,
            material_master_ids:
              Array.isArray(fresh.material_master_ids) && fresh.material_master_ids.length > 0
                ? fresh.material_master_ids
                : prev.material_master_ids,
          }));
        })
        .catch(() => {
          // Keep initialData values
        });
    }

    return () => {
      active = false;
    };
  }, [initialData, isOpen, masterMaterials.length]);

  // Merge backend errors into form errors
  useEffect(() => {
    if (apiErrors && Object.keys(apiErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...apiErrors }));
    }
  }, [apiErrors]);

  useEffect(() => {
    if (isOpen) {
      document.body.classList.add("modal-open");
    } else {
      document.body.classList.remove("modal-open");
    }
    return () => {
      document.body.classList.remove("modal-open");
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const effectiveMasters = masterMaterials.length > 0 ? masterMaterials : localMasters;

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    let { name, value } = e.target;
    if (name === "contact_person") {
      value = value.replace(/[^a-zA-Z\s.]/g, "");
    } else if (name === "gst_number") {
      value = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors = validateSupplierFormValues(formData);
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit(toSupplierRequestBody(formData));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm transition-opacity font-inter">
      <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 border border-slate-100 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-100 bg-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-800 tracking-tight">
                {initialData ? "Edit Supplier" : "Create Supplier"}
              </h2>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-widest mt-0.5">
                Supplier Database Management
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-xl transition-colors"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.5"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6 custom-scrollbar">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-1 h-6 bg-primary rounded-full"></div>
              <h3 className="font-semibold text-gray-700">Supplier Information</h3>
            </div>

            {/* Request Body Fields in Exact Sequence */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. supplier_name */}
              <div className="space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Supplier Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="supplier_name"
                  maxLength={255}
                  value={formData.supplier_name}
                  onChange={handleChange}
                  placeholder="e.g. UltraTech Agency"
                  className={`w-full px-4 py-2.5 bg-white border rounded-xl focus:ring-4 transition-all text-sm outline-none text-slate-900 font-semibold placeholder:text-slate-400 ${errors.supplier_name
                    ? "border-rose-300 focus:ring-rose-500/10 focus:border-rose-500"
                    : "border-slate-300 focus:ring-primary/10 focus:border-primary"
                    }`}
                />
                {errors.supplier_name && <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.supplier_name}</p>}
              </div>

              {/* 2. contact_person */}
              <div className="space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Contact Person
                </label>
                <input
                  type="text"
                  name="contact_person"
                  maxLength={255}
                  value={formData.contact_person}
                  onChange={handleChange}
                  placeholder="e.g. Rahul Sharma"
                  className={`w-full px-4 py-2.5 bg-white border rounded-xl focus:ring-4 transition-all text-sm outline-none text-slate-900 font-semibold placeholder:text-slate-400 ${errors.contact_person
                    ? "border-rose-300 focus:ring-rose-500/10 focus:border-rose-500"
                    : "border-slate-300 focus:ring-primary/10 focus:border-primary"
                    }`}
                />
                {errors.contact_person && <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.contact_person}</p>}
              </div>

              {/* 3. phone_email */}
              <div className="space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Phone / Email
                </label>
                <input
                  type="text"
                  name="phone_email"
                  maxLength={100}
                  value={formData.phone_email}
                  onChange={handleChange}
                  placeholder="e.g. 9876543210 | supplier@domain.com"
                  className={`w-full px-4 py-2.5 bg-white border rounded-xl focus:ring-4 transition-all text-sm outline-none text-slate-900 font-semibold placeholder:text-slate-400 ${errors.phone_email
                    ? "border-rose-300 focus:ring-rose-500/10 focus:border-rose-500"
                    : "border-slate-300 focus:ring-primary/10 focus:border-primary"
                    }`}
                />
                {errors.phone_email && <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.phone_email}</p>}
              </div>

              {/* 4. gst_number */}
              <div className="space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  GST Number
                </label>
                <input
                  type="text"
                  name="gst_number"
                  maxLength={20}
                  value={formData.gst_number}
                  onChange={handleChange}
                  placeholder="e.g. 27AAAAA0000A1Z5"
                  className={`w-full px-4 py-2.5 bg-white border rounded-xl focus:ring-4 transition-all text-sm outline-none uppercase text-slate-900 font-semibold placeholder:text-slate-400 ${errors.gst_number
                    ? "border-rose-300 focus:ring-rose-500/10 focus:border-rose-500"
                    : "border-slate-300 focus:ring-primary/10 focus:border-primary"
                    }`}
                />
                {errors.gst_number && <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.gst_number}</p>}
              </div>

              {/* 5. address */}
              <div className="md:col-span-2 space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Address
                </label>
                <textarea
                  name="address"
                  maxLength={255}
                  value={formData.address}
                  onChange={handleChange}
                  placeholder="Enter full office or registered address"
                  rows={2}
                  className={`w-full px-4 py-2.5 bg-white border rounded-xl focus:ring-4 transition-all text-sm outline-none resize-none text-slate-900 font-semibold placeholder:text-slate-400 ${errors.address
                    ? "border-rose-300 focus:ring-rose-500/10 focus:border-rose-500"
                    : "border-slate-300 focus:ring-primary/10 focus:border-primary"
                    }`}
                />
                {errors.address && <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.address}</p>}
              </div>

              {/* 6. material_master_ids */}
              <div className="md:col-span-2 space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Material Masters
                </label>
                <MaterialMasterMultiSelect
                  masterMaterials={effectiveMasters}
                  selectedIds={formData.material_master_ids}
                  loading={loadingMasters}
                  error={errors.material_master_ids}
                  onChange={(nextIds) => {
                    setFormData((prev) => ({ ...prev, material_master_ids: nextIds }));
                    if (errors.material_master_ids) {
                      setErrors((prev) => ({ ...prev, material_master_ids: "" }));
                    }
                  }}
                />
                {errors.material_master_ids && (
                  <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.material_master_ids}</p>
                )}
              </div>
            </div>
          </div>

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 px-4 py-2.5 bg-gray-50 text-gray-600 rounded-xl text-sm font-semibold border border-gray-200 hover:bg-gray-100 transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 px-8 py-2.5 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 disabled:opacity-50 transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              {submitting ? "Saving..." : initialData ? "Save Changes" : "Create Supplier"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

