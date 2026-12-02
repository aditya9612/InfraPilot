import { useState, useEffect } from "react";

interface SupplierModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: any) => void;
  initialData?: any | null;
  apiErrors?: Record<string, string>;
}

export default function SupplierModal({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  apiErrors,
}: SupplierModalProps) {
  const [formData, setFormData] = useState({
    name: "",
    contactPerson: "",
    phone: "",
    email: "",
    gst: "",
    address: "",
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleClose = () => {
    setErrors({});
    onClose();
  };

  useEffect(() => {
    setErrors({});
    if (initialData) {
      const contactStr = initialData.contact || initialData.phone_email || "";
      const emailMatch = contactStr.match(/[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+/);
      const email = initialData.email || emailMatch?.[0] || (contactStr.includes("@") ? contactStr : "");
      const withoutEmail = contactStr.replace(/[^\s@|,;]+@[^\s@|,;]+\.[^\s@|,;]+/g, " ").trim();
      const phone = initialData.phone || withoutEmail.match(/\d{10,15}/)?.[0] || (!contactStr.includes("@") ? contactStr.replace(/\D/g, "").slice(0, 10) : "");
      setFormData({
        name: initialData.name || "",
        contactPerson: initialData.contactPerson || "",
        phone: phone || "",
        email: email || "",
        gst: initialData.gst || "",
        address: initialData.address || "",
      });
    } else {
      setFormData({
        name: "",
        contactPerson: "",
        phone: "",
        email: "",
        gst: "",
        address: "",
      });
    }
  }, [initialData, isOpen]);

  // Merge backend errors into form errors
  useEffect(() => {
    if (apiErrors && Object.keys(apiErrors).length > 0) {
      setErrors(prev => ({ ...prev, ...apiErrors }));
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

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    let { name, value } = e.target;
    if (name === "contactPerson") {
      value = value.replace(/[^a-zA-Z\s]/g, "");
    } else if (name === "phone") {
      value = value.replace(/\D/g, "").slice(0, 10);
    } else if (name === "gst") {
      value = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15);
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (!formData.name.trim()) newErrors.name = "Supplier name is required.";
    if (!formData.contactPerson.trim()) newErrors.contactPerson = "Contact person is required.";

    const phoneVal = formData.phone.trim();
    const emailVal = formData.email.trim();

    if (!phoneVal) {
      newErrors.phone = "Phone number is required.";
    } else if (!/^\d{10}$/.test(phoneVal)) {
      newErrors.phone = "Enter a valid 10-digit phone number.";
    }
    if (!emailVal) {
      newErrors.email = "Email ID is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      newErrors.email = "Enter a valid email address.";
    }

    if (!formData.gst.trim()) newErrors.gst = "GST Number is required.";
    else if (formData.gst.length !== 15) newErrors.gst = "GST Number must be 15 characters.";

    if (!formData.address.trim()) newErrors.address = "Office Address is required.";

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    const combinedContact = [phoneVal, emailVal].filter(Boolean).join(" | ");
    onSubmit({
      ...formData,
      contact: combinedContact,
      phone: phoneVal,
      email: emailVal,
    });
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm transition-opacity font-inter">
      <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 border border-slate-100 flex flex-col max-h-[90vh]">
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
                {initialData ? "Edit Supplier" : "Register New Supplier"}
              </h2>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-widest mt-0.5">
                Supplier Database Management
              </p>
            </div>
          </div>
          <button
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

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6 custom-scrollbar">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-1 h-6 bg-primary rounded-full"></div>
              <h3 className="font-semibold text-gray-700">Business Identity & Contact</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Supplier / Agency Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="e.g. Ultra Tech Agency"
                  className={`w-full px-4 py-2 bg-white border rounded-xl focus:ring-4 transition-all text-sm outline-none text-slate-900 font-semibold placeholder:text-slate-400 ${errors.name
                    ? "border-rose-300 focus:ring-rose-500/10 focus:border-rose-500"
                    : "border-slate-300 focus:ring-primary/10 focus:border-primary"
                    }`}
                />
                {errors.name && <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.name}</p>}
              </div>
              <div className="space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Contact Person <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="contactPerson"
                  value={formData.contactPerson}
                  onChange={handleChange}
                  placeholder="e.g. Rahul Sharma"
                  className={`w-full px-4 py-2 bg-white border rounded-xl focus:ring-4 transition-all text-sm outline-none text-slate-900 font-semibold placeholder:text-slate-400 ${errors.contactPerson
                    ? "border-rose-300 focus:ring-rose-500/10 focus:border-rose-500"
                    : "border-slate-300 focus:ring-primary/10 focus:border-primary"
                    }`}
                />
                {errors.contactPerson && <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.contactPerson}</p>}
              </div>

              <div className="space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="10-digit mobile number"
                  maxLength={10}
                  className={`w-full px-4 py-2 bg-white border rounded-xl focus:ring-4 transition-all text-sm outline-none text-slate-900 font-semibold placeholder:text-slate-400 ${errors.phone
                    ? "border-rose-300 focus:ring-rose-500/10 focus:border-rose-500"
                    : "border-slate-300 focus:ring-primary/10 focus:border-primary"
                    }`}
                />
                {errors.phone && <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.phone}</p>}
              </div>

              <div className="space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Email ID <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="e.g. supplier@domain.com"
                  className={`w-full px-4 py-2 bg-white border rounded-xl focus:ring-4 transition-all text-sm outline-none text-slate-900 font-semibold placeholder:text-slate-400 ${errors.email
                    ? "border-rose-300 focus:ring-rose-500/10 focus:border-rose-500"
                    : "border-slate-300 focus:ring-primary/10 focus:border-primary"
                    }`}
                />
                {errors.email && <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.email}</p>}
              </div>

              <div className="md:col-span-2 space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  GST Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="gst"
                  value={formData.gst}
                  onChange={handleChange}
                  className={`w-full px-4 py-2 bg-white border rounded-xl focus:ring-4 transition-all text-sm outline-none uppercase text-slate-900 font-semibold placeholder:text-slate-400 ${errors.gst
                    ? "border-rose-300 focus:ring-rose-500/10 focus:border-rose-500"
                    : "border-slate-300 focus:ring-primary/10 focus:border-primary"
                    }`}
                  maxLength={15}
                  placeholder="e.g. 27AAAAA0000A1Z5"
                />
                {!errors.gst && (
                  <p className="text-[10px] text-slate-500 font-medium ml-1 mt-1">
                    Format: 2 numbers, 5 alphabets, 4 numbers, 1 alphabet, 1 number, 1 alphabet, 1 number
                  </p>
                )}
                {errors.gst && <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.gst}</p>}
              </div>

              <div className="md:col-span-2 space-y-1">
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  Office Address <span className="text-rose-500">*</span>
                </label>
                <textarea
                  name="address"
                  value={formData.address}
                  onChange={handleChange}
                  placeholder="Enter full office or registered address"
                  rows={2}
                  className={`w-full px-4 py-2 bg-white border rounded-xl focus:ring-4 transition-all text-sm outline-none resize-none text-slate-900 font-semibold placeholder:text-slate-400 ${errors.address
                    ? "border-rose-300 focus:ring-rose-500/10 focus:border-rose-500"
                    : "border-slate-300 focus:ring-primary/10 focus:border-primary"
                    }`}
                />
                {errors.address && <p className="text-[11px] text-rose-500 font-medium ml-1 mt-1">{errors.address}</p>}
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
              className="flex-1 px-8 py-2.5 bg-primary text-white rounded-xl text-sm font-bold shadow-lg shadow-primary/20 hover:bg-blue-600 transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              {initialData ? "Update Supplier Info" : "Register Supplier"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

